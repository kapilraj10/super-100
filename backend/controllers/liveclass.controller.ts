require("dotenv").config();
import { NextFunction, Request, Response } from "express";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import LiveClassModel from "../models/liveclass.model";
import { createJitsiMeeting } from "../services/jitsi.service";
import { ownedCourseIds } from "../services/course.service";

// admin — create a live class with a Jitsi Meet room
export const createLiveClass = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        title,
        description,
        courseId,
        scheduledAt,
        durationMinutes,
        joinUrl,
      } = req.body as {
        title?: string;
        description?: string;
        courseId?: string;
        scheduledAt?: string;
        durationMinutes?: number;
        joinUrl?: string;
      };

      if (!title || !scheduledAt) {
        return next(new ErrorHandler("Title and schedule time are required", 400));
      }

      const when = new Date(scheduledAt);
      if (Number.isNaN(when.getTime())) {
        return next(new ErrorHandler("Invalid schedule time", 400));
      }

      const duration = Math.max(5, Number(durationMinutes) || 60);

      let jitsiRoom: string | undefined;
      let meetingJoinUrl: string | undefined;

      if (joinUrl && joinUrl.trim()) {
        // admin provided a custom room link
        meetingJoinUrl = joinUrl.trim();
      } else {
        const meeting = createJitsiMeeting(title);
        jitsiRoom = meeting.room;
        meetingJoinUrl = meeting.joinUrl;
      }

      const liveClass = await LiveClassModel.create({
        title,
        description,
        courseId,
        scheduledAt: when,
        durationMinutes: duration,
        jitsiRoom,
        joinUrl: meetingJoinUrl,
        createdBy: String(req.user?._id),
      });

      res.status(201).json({
        success: true,
        liveClass,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// admin — list every live class
export const getAdminLiveClasses = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const liveClasses = await LiveClassModel.find().sort({ scheduledAt: -1 });
      res.status(200).json({ success: true, liveClasses });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// public/authenticated — upcoming then recent classes for users.
// course-linked classes only appear for users who own the linked course
// (admin always sees them); standalone classes are public for everyone.
export const getLiveClasses = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const liveClasses = await LiveClassModel.find({
        status: { $ne: "cancelled" },
      })
        .select("-createdBy")
        .sort({ scheduledAt: -1 })
        .limit(50);

      const owned = ownedCourseIds(req.user);
      const isAdmin = req.user?.role === "admin";

      const visible = liveClasses.filter((lc: any) => {
        if (!lc.courseId) return true;
        if (isAdmin) return true;
        return owned.has(String(lc.courseId));
      });

      res.status(200).json({ success: true, liveClasses: visible });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// admin — update status/details
export const updateLiveClass = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const liveClass = await LiveClassModel.findById(req.params.id);
      if (!liveClass) {
        return next(new ErrorHandler("Live class not found", 404));
      }

      type ILiveStatus = "scheduled" | "live" | "completed" | "cancelled";

      const { title, description, scheduledAt, durationMinutes, status, joinUrl } =
        req.body as {
          title?: string;
          description?: string;
          scheduledAt?: string;
          durationMinutes?: number;
          status?: ILiveStatus;
          joinUrl?: string;
        };

      if (title !== undefined) liveClass.title = title;
      if (description !== undefined) liveClass.description = description;
      if (
        durationMinutes !== undefined &&
        Number(durationMinutes) >= 5
      ) {
        liveClass.durationMinutes = Number(durationMinutes);
      }
      if (
        status &&
        ["scheduled", "live", "completed", "cancelled"].includes(status)
      ) {
        liveClass.status = status;
      }
      if (joinUrl !== undefined && joinUrl.trim()) {
        liveClass.joinUrl = joinUrl.trim();
      }

      if (scheduledAt) {
        const when = new Date(scheduledAt);
        if (Number.isNaN(when.getTime())) {
          return next(new ErrorHandler("Invalid schedule time", 400));
        }
        liveClass.scheduledAt = when;
      }

      await liveClass.save();
      res.status(200).json({ success: true, liveClass });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// admin — delete a live class
export const deleteLiveClass = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const liveClass = await LiveClassModel.findById(req.params.id);
      if (!liveClass) {
        return next(new ErrorHandler("Live class not found", 404));
      }

      await liveClass.deleteOne();
      res.status(200).json({ success: true, message: "Live class deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
