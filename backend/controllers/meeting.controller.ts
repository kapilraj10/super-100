require("dotenv").config();
import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import LiveClassModel, { ILiveClass } from "../models/liveclass.model";
import userModel from "../models/user.model";
import CourseModel from "../models/course.model";
import ChapterModel from "../models/chapter.model";
import { redis } from "../utils/redis";
import { ownedCourseIds } from "../services/course.service";
import {
  canManageSubject,
  isSubjectAdmin,
  managedSubjectIds,
} from "../middleware/permissions";
import { batchesWithSubject } from "../services/subject.service";
import {
  createMeeting as createZoomMeeting,
  deleteMeeting as deleteZoomMeeting,
  generateSdkSignature,
  getSdkKey,
  getZakToken,
  ZOOM_DEFAULT_DURATION,
} from "../services/zoom.service";
import {
  liveClassCourseIds,
  notifyLiveClassAudience,
  REMINDER_MINUTES,
  sendStartedNotice,
} from "../services/liveclass.service";

// students may join from shortly before the start until a while after the
// scheduled end (classes overrun). admins can start any time.
const JOIN_OPENS_BEFORE_MS = 15 * 60 * 1000;
const JOIN_CLOSES_AFTER_END_MS = 60 * 60 * 1000;

const MOBILE_TOKEN_TTL_SECONDS = 120;
const mobileTokenKey = (token: string) => `zoom:mobile-token:${token}`;

const isAdmin = (req: Request) => req.user?.role === "admin";

// host = super admin, or the subject admin of a subject-tagged class
const isHost = async (user: any, lc: ILiveClass) => {
  if (user?.role === "admin") return true;
  return Boolean(
    isSubjectAdmin(user) && lc.subjectId && (await canManageSubject(user, String(lc.subjectId)))
  );
};

// PUT/DELETE guard: subject admins may only touch their subjects' classes
const assertCanManage = async (req: Request, lc: ILiveClass) => {
  if (isAdmin(req)) return;
  if (!(await isHost(req.user, lc))) {
    throw new ErrorHandler("You can only manage live classes of your own subjects", 403);
  }
};

const joinWindow = (lc: ILiveClass) => {
  const start = new Date(lc.scheduledAt).getTime();
  return {
    opensAt: new Date(start - JOIN_OPENS_BEFORE_MS),
    closesAt: new Date(
      start + lc.durationMinutes * 60 * 1000 + JOIN_CLOSES_AFTER_END_MS
    ),
  };
};

// course-restricted meetings are only visible to owners of any of their
// courses; free meetings are visible to every signed-in user
const canSeeMeeting = (user: any, lc: ILiveClass) => {
  if (user?.role === "admin") return true;
  const courseIds = liveClassCourseIds(lc);
  if (courseIds.length === 0) return true;
  const owned = ownedCourseIds(user);
  return courseIds.some((id) => owned.has(id));
};

// never leaks the passcode; Zoom ids only go to admins
const serializeMeeting = (lc: ILiveClass, admin: boolean) => {
  const { opensAt, closesAt } = joinWindow(lc);
  return {
    _id: lc._id,
    title: lc.title,
    description: lc.description,
    courseId: lc.courseId,
    audience: liveClassCourseIds(lc).length > 0 ? "courses" : "free",
    courseIds: liveClassCourseIds(lc),
    subjectId: lc.subjectId ?? null,
    chapterId: lc.chapterId ?? null,
    scheduledAt: lc.scheduledAt,
    durationMinutes: lc.durationMinutes,
    status: lc.status,
    hasMeeting: Boolean(lc.zoomMeetingId),
    joinOpensAt: opensAt,
    joinClosesAt: closesAt,
    ...(admin
      ? { zoomMeetingId: lc.zoomMeetingId, createdBy: lc.createdBy }
      : {}),
  };
};

const findMeeting = async (id: string, withPassword = false) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ErrorHandler("Invalid meeting id", 400);
  }
  const query = LiveClassModel.findById(id);
  if (withPassword) query.select("+zoomPassword");
  const meeting = await query;
  if (!meeting) throw new ErrorHandler("Meeting not found", 404);
  return meeting;
};

// shared by /join and /mobile-token so both fail the same way, early
const assertCanJoin = (user: any, lc: ILiveClass, host = false) => {
  if (!lc.zoomMeetingId) {
    throw new ErrorHandler(
      "This class has no Zoom meeting (it was created before the Zoom upgrade). Ask an admin to recreate it.",
      409
    );
  }
  if (lc.status === "cancelled") {
    throw new ErrorHandler("This class was cancelled", 410);
  }
  if (host) return;

  if (!canSeeMeeting(user, lc)) {
    throw new ErrorHandler("Buy this course to join its live classes", 403);
  }
  if (lc.status === "completed") {
    throw new ErrorHandler("This class has already ended", 410);
  }
  const { opensAt, closesAt } = joinWindow(lc);
  const now = Date.now();
  if (now < opensAt.getTime()) {
    throw new ErrorHandler(
      `This class has not started yet. Joining opens 15 minutes before the start time.`,
      425
    );
  }
  if (now > closesAt.getTime()) {
    throw new ErrorHandler("This class has already ended", 410);
  }
};

// POST /meetings — admin creates the Zoom meeting, then stores it
export const createMeeting = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const { title, topic, description, courseId, audience, courseIds, startTime, scheduledAt, duration, durationMinutes, subjectId, chapterId } =
      req.body as {
        subjectId?: string;
        chapterId?: string;
        title?: string;
        topic?: string;
        description?: string;
        courseId?: string;
        audience?: "free" | "courses";
        courseIds?: string[];
        startTime?: string;
        scheduledAt?: string;
        duration?: number;
        durationMinutes?: number;
      };

    const name = String(topic ?? title ?? "").trim();
    const when = new Date(String(startTime ?? scheduledAt ?? ""));
    if (!name || Number.isNaN(when.getTime())) {
      return next(new ErrorHandler("Topic and a valid start time are required", 400));
    }
    const minutes = Math.round(
      Number(duration ?? durationMinutes) || ZOOM_DEFAULT_DURATION()
    );
    if (minutes < 5 || minutes > 24 * 60) {
      return next(new ErrorHandler("Duration must be between 5 and 1440 minutes", 400));
    }

    // "free" = every student; "courses" = only buyers of the picked courses.
    // a bare legacy courseId still means that one course.
    const requested = [
      ...(Array.isArray(courseIds) ? courseIds : []),
      ...(courseId ? [courseId] : []),
    ].map(String);
    let restricted = audience === "courses" || (audience === undefined && requested.length > 0);
    let targetCourseIds: string[] = [];

    // subject-tagged class: required for subject admins, optional for super
    // admins. Its audience is every batch that includes the subject.
    let tagSubjectId: string | undefined;
    let tagChapterId: string | undefined;
    if (subjectId || !isAdmin(req)) {
      if (!subjectId || !(await canManageSubject(req.user, String(subjectId)))) {
        return next(new ErrorHandler("You can only schedule live classes for your own subjects", 403));
      }
      tagSubjectId = String(subjectId);
      if (chapterId) {
        const chapter = mongoose.Types.ObjectId.isValid(String(chapterId))
          ? await ChapterModel.findById(chapterId).select("subjectId").lean()
          : null;
        if (!chapter || String(chapter.subjectId) !== tagSubjectId) {
          return next(new ErrorHandler("Chapter does not belong to this subject", 400));
        }
        tagChapterId = String(chapterId);
      }
      targetCourseIds = (await batchesWithSubject(tagSubjectId)).map((b) => String(b._id));
      restricted = true;
    } else if (restricted) {
      const unique = [...new Set(requested)].filter((id) => mongoose.Types.ObjectId.isValid(id));
      const found = await CourseModel.find({ _id: { $in: unique } }).select("_id");
      targetCourseIds = found.map((c) => String(c._id));
      if (targetCourseIds.length === 0) {
        return next(new ErrorHandler("Pick at least one course, or make the class free", 400));
      }
    }

    const zoom = await createZoomMeeting({
      topic: name,
      startTime: when,
      duration: minutes,
    });

    let meeting: ILiveClass;
    try {
      meeting = await LiveClassModel.create({
        title: name,
        description: description?.trim() || undefined,
        audience: restricted ? "courses" : "free",
        courseIds: targetCourseIds,
        ...(tagSubjectId ? { subjectId: tagSubjectId } : {}),
        ...(tagChapterId ? { chapterId: tagChapterId } : {}),
        scheduledAt: when,
        durationMinutes: minutes,
        zoomMeetingId: zoom.id,
        zoomPassword: zoom.password,
        createdBy: String(req.user?._id),
      });
    } catch (error) {
      // don't leave an orphaned meeting in Zoom when the DB write fails
      deleteZoomMeeting(zoom.id).catch(() => undefined);
      throw error;
    }

    // show it on each course's page too
    if (targetCourseIds.length > 0) {
      await CourseModel.updateMany(
        { _id: { $in: targetCourseIds } },
        { $addToSet: { liveClasses: meeting._id } }
      );
    }

    // announce it. a class starting within the reminder window gets a single
    // "starts in N minutes" notice instead of an announcement + a reminder.
    const startsInMinutes = Math.round((when.getTime() - Date.now()) / 60000);
    const startsSoon = startsInMinutes <= REMINDER_MINUTES;
    if (startsSoon) {
      meeting.reminderSentAt = new Date();
      await meeting.save();
    }
    const whenText = when.toLocaleString("en-US", {
      timeZone: "Asia/Kathmandu",
      dateStyle: "medium",
      timeStyle: "short",
    });
    void notifyLiveClassAudience(
      meeting,
      "New live class scheduled",
      startsSoon && startsInMinutes > 0
        ? `"${name}" starts in ${startsInMinutes} minute${startsInMinutes === 1 ? "" : "s"}.`
        : `"${name}" is scheduled for ${whenText}.`
    );

    res.status(201).json({
      success: true,
      meeting: serializeMeeting(meeting, true),
    });
  }
);

// GET /meetings — admins see everything, students only what they may join
export const getMeetings = CatchAsyncError(
  async (req: Request, res: Response) => {
    const admin = isAdmin(req);
    if (!admin && isSubjectAdmin(req.user)) {
      const scope = await managedSubjectIds(req.user);
      const mine = await LiveClassModel.find({
        subjectId: { $in: scope === "all" ? [] : scope },
      })
        .sort({ scheduledAt: -1 })
        .limit(500);
      return res.status(200).json({
        success: true,
        meetings: mine.map((lc) => serializeMeeting(lc, true)),
      });
    }
    const meetings = await LiveClassModel.find(
      admin ? {} : { status: { $ne: "cancelled" } }
    )
      .sort({ scheduledAt: -1 })
      .limit(admin ? 500 : 50);

    res.status(200).json({
      success: true,
      meetings: meetings
        .filter((lc) => canSeeMeeting(req.user, lc))
        .map((lc) => serializeMeeting(lc, admin)),
    });
  }
);

// PUT /meetings/:id — admin updates status/description (Zoom details are
// fixed once created; delete and recreate to reschedule)
export const updateMeeting = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const meeting = await findMeeting(req.params.id);
    await assertCanManage(req, meeting);
    const { status, description } = req.body as {
      status?: ILiveClass["status"];
      description?: string;
    };

    const previousStatus = meeting.status;
    if (status !== undefined) {
      if (!["scheduled", "live", "completed", "cancelled"].includes(status)) {
        return next(new ErrorHandler("Invalid status", 400));
      }
      meeting.status = status;
    }
    if (description !== undefined) meeting.description = description;

    await meeting.save();
    const changed = status !== undefined && status !== previousStatus;
    if (changed && status === "live") void sendStartedNotice(meeting);
    if (changed && status === "cancelled") {
      void notifyLiveClassAudience(
        meeting,
        "Live class cancelled",
        `"${meeting.title}" has been cancelled.`
      );
    }
    res.status(200).json({ success: true, meeting: serializeMeeting(meeting, true) });
  }
);

// DELETE /meetings/:id — removes it from Zoom, then from the DB
export const deleteMeeting = CatchAsyncError(
  async (req: Request, res: Response) => {
    const meeting = await findMeeting(req.params.id);
    await assertCanManage(req, meeting);

    if (meeting.zoomMeetingId) {
      try {
        await deleteZoomMeeting(meeting.zoomMeetingId);
      } catch (error) {
        // already gone in Zoom (deleted there / expired) — still clean up ours
        if (!(error instanceof ErrorHandler && error.statusCode === 404)) {
          throw error;
        }
      }
    }

    await CourseModel.updateMany(
      { liveClasses: meeting._id },
      { $pull: { liveClasses: meeting._id } }
    );
    await meeting.deleteOne();
    res.status(200).json({ success: true, message: "Meeting deleted" });
  }
);

// POST /meetings/:id/join — SDK credentials. the role is derived from the
// authenticated user, never from the request.
export const joinMeeting = CatchAsyncError(
  async (req: Request, res: Response) => {
    const meeting = await findMeeting(req.params.id, true);
    const admin = await isHost(req.user, meeting);
    assertCanJoin(req.user, meeting, admin);

    const meetingNumber = String(meeting.zoomMeetingId);
    const zak = admin ? await getZakToken() : undefined;

    if (admin && meeting.status === "scheduled") {
      meeting.status = "live";
      await meeting.save();
      // host started (possibly early) — tell students right away
      void sendStartedNotice(meeting);
    }

    res.status(200).json({
      success: true,
      title: meeting.title,
      role: admin ? 1 : 0,
      signature: generateSdkSignature(meetingNumber, admin ? 1 : 0),
      meetingNumber,
      password: meeting.zoomPassword || "",
      sdkKey: getSdkKey(),
      userName: req.user?.name || "Super100 user",
      userEmail: req.user?.email || "",
      ...(zak ? { zak } : {}),
    });
  }
);

// POST /meetings/:id/mobile-token — short-lived, single-use token that lets
// the mobile WebView fallback page call /join without the user's session
export const createMobileMeetingToken = CatchAsyncError(
  async (req: Request, res: Response) => {
    const meeting = await findMeeting(req.params.id);
    assertCanJoin(req.user, meeting, await isHost(req.user, meeting));

    const token = crypto.randomBytes(32).toString("base64url");
    await redis.set(
      mobileTokenKey(token),
      JSON.stringify({ userId: String(req.user?._id), meetingId: String(meeting._id) }),
      "EX",
      MOBILE_TOKEN_TTL_SECONDS
    );

    res.status(201).json({
      success: true,
      token,
      expiresIn: MOBILE_TOKEN_TTL_SECONDS,
    });
  }
);

// middleware for /join: a `mobileToken` in the body authenticates as the user
// it was issued to (consumed atomically, so it works once); otherwise the
// regular session auth runs.
export const authenticateMobileMeetingToken = CatchAsyncError(
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = (req.body as { mobileToken?: unknown })?.mobileToken;
    if (typeof token !== "string" || !token) {
      return next(new ErrorHandler("Meeting link is missing its token", 401));
    }

    const raw = await redis.getdel(mobileTokenKey(token));
    if (!raw) {
      return next(
        new ErrorHandler("This meeting link has expired. Go back and tap Join again.", 401)
      );
    }

    const { userId, meetingId } = JSON.parse(raw) as {
      userId: string;
      meetingId: string;
    };
    if (meetingId !== req.params.id) {
      return next(new ErrorHandler("This meeting link is not valid for this class", 401));
    }

    const cached = await redis.get(userId);
    const user = cached ? JSON.parse(cached) : await userModel.findById(userId).lean();
    if (!user) {
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    req.user = user;
    next();
  }
);
