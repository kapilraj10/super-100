import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import { uploadMedia, uploadMediaFile, deleteMedia } from "../utils/media";
import fs from "fs";
import {
  createCourse,
  getAllCoursesService,
  canAccessCourse,
  syncCourseResources,
  getCourseAccess,
  normalizeSubjectPrices,
  sumSubjectPrices,
  courseSubjectNames,
  authorizeVideoPlayback,
} from "../services/course.service";
import { canAccessCourseQuiz, effectiveCourseAccess, refreshCourseEntitlements } from "../services/access.service";
import {
  categoryError,
  getAllowedCategories,
  matchCategory,
} from "../utils/categories";
import { getMockStatus } from "../utils/quizSchedule";
import CourseModel, { IComment } from "../models/course.model";
import LiveClassModel from "../models/liveclass.model";
import QuizModel from "../models/quiz.model";
import { redis } from "../utils/redis";
import mongoose from "mongoose";
import path from "path";
import axios from "axios";
import ejs from "ejs";
import sendMail from "../utils/sendMail";
import NotificationModel from "../models/notification.Model";
import CourseProgressModel from "../models/progress.model";
import { recordStudyActivity } from "../services/study.service";
import userModel from "../models/user.model";
import { parseBatchSubjects } from "./subject.controller";
import SubjectModel from "../models/subject.model";
import {
  rebuildCourseMirror,
  syncSubjectLiveClassAudience,
  enrichMaterialHierarchy,
} from "../services/subject.service";
import {
  resolvePrivateMediaUrl,
  resolvePrivateMaterial,
  privateMediaObjectKeyFromValue,
  signPrivateMediaKey,
} from "../utils/privateMedia";

// subject-based batches: content is managed per subject, so the legacy
// curriculum / material / per-subject price fields are never written directly
const stripMirroredFields = (data: any) => {
  delete data.courseData;
  delete data.notes;
  delete data.slides;
  delete data.usesSubjects;
};

// subject-based batches are priced per batch only: one price + an optional
// original price (shown struck-through as the discount). Subjects carry no
// price of their own, so any stored per-subject prices are cleared.
const applyBatchPricing = (data: any) => {
  data.subjectPrices = [];
  if (data.price !== undefined) {
    data.price = Math.max(0, Math.round(Number(data.price) || 0));
  }
  if (data.estimatedPrice !== undefined) {
    const original = Math.round(Number(data.estimatedPrice));
    const price = data.price ?? 0;
    // null clears a previous discount ("" / not above the price = no discount)
    data.estimatedPrice = Number.isFinite(original) && original > price ? original : null;
  }
};

const parseValidity = (value: unknown) => {
  if (value === undefined) return undefined;
  if (value === null || value === "") return 0;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 3650) {
    throw new ErrorHandler("Validity must be between 0 and 3650 days (0 = lifetime)", 400);
  }
  return n;
};

// compute aggregate progress for a course from its saved lecture progress
export const buildCourseProgress = async (userId: string, courseId: string, totalLectures: number) => {
  const doc = await CourseProgressModel.findOne({ userId, courseId }).lean();
  const completed = (doc?.lectures ?? []).filter((l) => l.completed).length;
  return {
    lecturesCompleted: completed,
    totalLectures,
    percentage:
      totalLectures > 0
        ? Math.round((completed / totalLectures) * 100)
        : 0,
    completedLectureIds: (doc?.lectures ?? [])
      .filter((l) => l.completed)
      .map((l) => l.lectureId),
    lastPositionByLecture: Object.fromEntries(
      (doc?.lectures ?? []).map((l) => [l.lectureId, l.positionSeconds])
    ),
  };
};

const sanitizedCourseContent = async (
  course: any,
  access: { full: boolean; subjects: string[] }
) => {
  const unlocked = new Set(access.subjects);
  const items = access.full
    ? course.courseData ?? []
    : (course.courseData ?? []).filter((item: any) => unlocked.has(String(item.subject)));
  return Promise.all(items.map(async (item: any) => {
    const plain = item.toObject?.() ?? item;
    return {
      ...plain,
      videoUrl: await resolvePrivateMediaUrl(plain.videoUrl),
      questions: (plain.questions ?? []).map((question: any) => ({
        _id: question._id,
        question: question.question,
        questionReplies: (question.questionReplies ?? []).map((reply: any) => ({
          _id: reply._id,
          answer: reply.answer,
          createdAt: reply.createdAt,
        })),
      })),
    };
  }));
};

const publicCourseCacheKey = (courseId: string) => `course:public:${courseId}`;

const publicCourseDto = (course: any) => {
  const plain = course?.toObject?.() ?? { ...course };
  delete plain.slides;
  delete plain.notes;
  if (Array.isArray(plain.courseData)) {
    plain.courseData = plain.courseData.map((item: any) => {
      const content = item?.toObject?.() ?? { ...item };
      delete content.videoUrl;
      delete content.suggestion;
      delete content.questions;
      delete content.links;
      return content;
    });
  }
  return plain;
};

// courseData items carry a subject → unit → chapter hierarchy. Trim the
// labels and mirror the deepest one into videoSection so clients that only
// know about flat sections still group lessons sensibly.
const normalizeCourseData = (items: any[]) =>
  items.map((item: any) => {
    const subject = String(item?.subject ?? "").trim();
    const unit = String(item?.unit ?? "").trim();
    const chapter = String(item?.chapter ?? "").trim();
    return {
      ...item,
      subject,
      unit,
      chapter,
      videoSection:
        chapter || unit || subject || String(item?.videoSection ?? "").trim(),
    };
  });

// subject-wise pricing: every priced subject can be bought alone and the course
// price is always the total of its subject prices. Courses saved without any
// subject prices keep the admin-entered course price (older courses).
const applySubjectPricing = (
  data: any,
  courseData: any[] | undefined,
  existingPrices?: any[]
) => {
  const source =
    data.subjectPrices !== undefined ? data.subjectPrices : existingPrices;
  if (source === undefined) return;
  data.subjectPrices = normalizeSubjectPrices(source, courseData);
  if (data.subjectPrices.length === 0) return;
  data.price = sumSubjectPrices(data.subjectPrices);
  // no course-level "original price" given → total of the subject originals
  if (!(Number(data.estimatedPrice) > 0)) {
    const estimated = data.subjectPrices.reduce(
      (sum: number, p: any) => sum + (Number(p.estimatedPrice) || Number(p.price) || 0),
      0
    );
    data.estimatedPrice = estimated > data.price ? estimated : undefined;
  }
};

// upload course
export const uploadCourse = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      const allowed = await getAllowedCategories();
      const category = matchCategory(data.categories, allowed);
      if (!category) {
        return next(new ErrorHandler(categoryError(allowed), 400));
      }
      data.categories = category;
      const validity = parseValidity(data.validityDays);
      if (validity !== undefined) data.validityDays = validity;
      const subjectIds = await parseBatchSubjects(data.subjects);
      if (subjectIds && subjectIds.length) {
        // new subject-based batch: price is set directly on the batch
        stripMirroredFields(data);
        data.subjects = subjectIds;
        data.usesSubjects = true;
        data.price = Math.max(0, Math.round(Number(data.price) || 0));
        applyBatchPricing(data);
      } else {
        delete data.subjects;
        if (Array.isArray(data.courseData)) {
          data.courseData = normalizeCourseData(data.courseData);
        }
        applySubjectPricing(data, data.courseData);
      }
      const thumbnail = data.thumbnail;
      if (thumbnail) {
        const myCloud = await uploadMedia(thumbnail, { folder: "courses" });

        data.thumbnail = {
          public_id: myCloud.public_id,
          url: myCloud.secure_url,
        };
      }

      // slides/notes arrive as base64 data-URLs from the admin — move each new
      // upload to media storage and store { title, public_id, url }
      if (Array.isArray(data.slides)) {
        data.slides = await Promise.all(
          data.slides.map((item: any) => uploadMaterial(item, "slide"))
        );
      }
      if (Array.isArray(data.notes)) {
        data.notes = await Promise.all(
          data.notes.map((item: any) => uploadMaterial(item, "note"))
        );
      }

      if (data.usesSubjects) {
        const course = await CourseModel.create(data);
        await rebuildCourseMirror(String(course._id));
        await syncSubjectLiveClassAudience(data.subjects);
        return res.status(201).json({
          success: true,
          course: await CourseModel.findById(course._id),
        });
      }
      createCourse(data, res, next);
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      console.error(
        "Course/media operation failed:",
        error instanceof Error ? error.name : "UnknownError"
      );
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// upload a single course material item (slide/note). already-hosted https urls
// are kept as-is (with their public_id); base64 data-URLs are uploaded to
// media storage and replaced with their hosted url + public_id.
const uploadMaterial = async (item: any, kind: "slide" | "note") => {
  const url = item?.url as string | undefined;
  if (url && typeof url === "string" && url.startsWith("data:")) {
    const myCloud = await uploadMedia(url, {
      folder: kind === "slide" ? "courses/slides" : "courses/notes",
      fileName: item?.fileName,
    });
    return {
      title: item?.title ?? "",
      public_id: myCloud.public_id,
      url: myCloud.secure_url,
    };
  }
  return {
    title: item?.title ?? "",
    public_id: item?.public_id ?? undefined,
    url: url ?? "",
  };
};

// delete media assets that were removed from a course via edit
const destroyRemovedMaterials = async (
  oldList: any[] | undefined,
  newList: any[] | undefined
) => {
  if (!Array.isArray(newList) || !Array.isArray(oldList)) return;
  const keep = new Set(
    newList.map((x: any) => x.public_id).filter((p: any) => typeof p === "string")
  );
  await Promise.all(
    oldList
      .filter(
        (x: any) =>
          typeof x.public_id === "string" && !keep.has(x.public_id)
      )
      .map((x: any) =>
        deleteMedia(x.public_id)
      )
  );
};

// edit course
export const editCourse = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      if (data.categories !== undefined) {
        const allowed = await getAllowedCategories();
        const category = matchCategory(data.categories, allowed);
        if (!category) {
          return next(new ErrorHandler(categoryError(allowed), 400));
        }
        data.categories = category;
      }
      const thumbnail = data.thumbnail;

      const courseId = req.params.id;

      const courseData = await CourseModel.findById(courseId) as any;
      if (!courseData) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const validity = parseValidity(data.validityDays);
      if (validity !== undefined) data.validityDays = validity;
      const previousSubjects: string[] = (courseData.subjects ?? []).map(String);
      const subjectIds = await parseBatchSubjects(data.subjects);
      const becomesSubjectBased =
        courseData.usesSubjects || Boolean(subjectIds && subjectIds.length);
      if (becomesSubjectBased) {
        stripMirroredFields(data);
        if (subjectIds) data.subjects = subjectIds;
        if (!courseData.usesSubjects) data.usesSubjects = true;
        if (data.estimatedPrice !== undefined && data.price === undefined) {
          data.price = courseData.price;
        }
        applyBatchPricing(data);
      } else {
        delete data.subjects;
      }

      if (Array.isArray(data.courseData)) {
        data.courseData = normalizeCourseData(data.courseData);
      }

      // re-price whenever subjects or their prices change (a renamed/removed
      // subject drops out of the price list)
      if (!becomesSubjectBased && (data.subjectPrices !== undefined || Array.isArray(data.courseData))) {
        applySubjectPricing(
          data,
          Array.isArray(data.courseData) ? data.courseData : courseData.courseData,
          courseData.subjectPrices?.map((p: any) => p.toObject?.() ?? p)
        );
      }

      if (typeof thumbnail === "string" && thumbnail && !thumbnail.startsWith("https")) {
        await deleteMedia(courseData.thumbnail.public_id);

        const myCloud = await uploadMedia(thumbnail, { folder: "courses" });

        data.thumbnail = {
          public_id: myCloud.public_id,
          url: myCloud.secure_url,
        };
      }

      if (typeof thumbnail === "string" && thumbnail.startsWith("https")) {
        data.thumbnail = {
          public_id: courseData?.thumbnail.public_id,
          url: courseData?.thumbnail.url,
        };
      }

      // slides/notes: upload any new base64 items, keep hosted urls, then
      // garbage-collect assets no longer linked to the course
      if (Array.isArray(data.slides)) {
        data.slides = await Promise.all(
          data.slides.map((item: any) => uploadMaterial(item, "slide"))
        );
      }
      if (Array.isArray(data.notes)) {
        data.notes = await Promise.all(
          data.notes.map((item: any) => uploadMaterial(item, "note"))
        );
      }
      await destroyRemovedMaterials(courseData?.slides, data.slides);
      await destroyRemovedMaterials(courseData?.notes, data.notes);

      let course = await CourseModel.findByIdAndUpdate(
        courseId,
        {
          $set: data,
        },
        { new: true }
      );
      if (becomesSubjectBased) {
        await rebuildCourseMirror(courseId);
        if (subjectIds) {
          await syncSubjectLiveClassAudience([...previousSubjects, ...subjectIds]);
        }
        course = await CourseModel.findById(courseId);
      }
      await redis.set(
        publicCourseCacheKey(courseId),
        JSON.stringify(publicCourseDto(course)),
        "EX",
        604800
      );

      // keep the reverse courseId field in sync on linked live classes/quizzes
      if (Array.isArray(data.liveClasses) || Array.isArray(data.quizzes)) {
        await syncCourseResources(
          courseId,
          Array.isArray(data.liveClasses) ? data.liveClasses : undefined,
          Array.isArray(data.quizzes) ? data.quizzes : undefined
        );
      }

      res.status(201).json({
        success: true,
        course,
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get single course --- without purchasing
export const getSingleCourse = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courseId = req.params.id;
      if (!mongoose.Types.ObjectId.isValid(courseId)) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const cacheKey = publicCourseCacheKey(courseId);
      const isCacheExist = await redis.get(cacheKey);
      // an older version cached "null" for missing courses — treat as a miss
      const cached = isCacheExist ? JSON.parse(isCacheExist) : null;

      if (cached) {
        const course = publicCourseDto(cached);
        course.demoUrl = await resolvePrivateMediaUrl(course.demoUrl);
        res.status(200).json({
          success: true,
          course,
        });
      } else {
        const course = await CourseModel.findById(req.params.id).select(
          "-courseData.videoUrl -courseData.suggestion -courseData.questions -courseData.links -slides -notes"
        );
        if (!course) {
          return next(new ErrorHandler("Course not found", 404));
        }

        const publicCourse = publicCourseDto(course);
        await redis.set(cacheKey, JSON.stringify(publicCourse), "EX", 604800);
        publicCourse.demoUrl = await resolvePrivateMediaUrl(publicCourse.demoUrl);

        res.status(200).json({
          success: true,
          course: publicCourse,
        });
      }
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get all courses --- without purchasing
export const getAllCourses = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courses = await CourseModel.find().select(
        "-courseData.videoUrl -courseData.suggestion -courseData.questions -courseData.links -slides -notes"
      );

      res.status(200).json({
        success: true,
        courses,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// subject-wise catalog: every individually priced subject across all courses
export const getAllSubjects = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // subjects are now sold only as part of a batch; previously bought
      // subjects stay unlocked (see getCourseAccess). Older clients get an
      // empty catalog instead of buy buttons that would be rejected.
      if (process.env.ALLOW_SUBJECT_PURCHASE !== "true") {
        return res.status(200).json({ success: true, subjects: [] });
      }
      const courses = await CourseModel.find({
        "subjectPrices.0": { $exists: true },
      })
        .select(
          "name categories level thumbnail ratings purchased subjectPrices courseData.subject courseData.unit courseData.chapter courseData.videoLength"
        )
        .sort({ createdAt: -1 })
        .lean();

      const subjects = courses.flatMap((course: any) =>
        (course.subjectPrices ?? []).map((p: any) => {
          const lessons = (course.courseData ?? []).filter(
            (l: any) => l.subject === p.subject
          );
          const chapters = new Set(
            lessons.map((l: any) => `${l.unit ?? ""}\u0000${l.chapter ?? ""}`)
          );
          return {
            courseId: course._id,
            courseName: course.name,
            categories: course.categories,
            level: course.level,
            thumbnail: course.thumbnail,
            ratings: course.ratings,
            subject: p.subject,
            price: p.price,
            estimatedPrice: p.estimatedPrice,
            lectureCount: lessons.length,
            chapterCount: chapters.size,
            totalMinutes: lessons.reduce(
              (sum: number, l: any) => sum + (Number(l.videoLength) || 0),
              0
            ),
          };
        })
      );

      res.status(200).json({ success: true, subjects });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get course content -- enrolled/purchased users, free courses, or admin
export const getCourseByUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courseId = req.params.id;

      if (!mongoose.Types.ObjectId.isValid(courseId)) {
        return next(new ErrorHandler("Invalid course id", 400));
      }

      const course = res.locals.course ?? (await CourseModel.findById(courseId));

      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const access = res.locals.courseAccess ?? (await effectiveCourseAccess(req.user, course));
      if (!access.full && access.subjects.length === 0) {
        return next(
          new ErrorHandler("You are not eligible to access this course", 403)
        );
      }

      const unlocked = new Set(access.subjects);
      const content = await sanitizedCourseContent(course, access);
      const progress = await buildCourseProgress(
        String(req.user?._id),
        courseId,
        content?.length ?? 0
      );
      if (!access.full) {
        // only count completions inside the unlocked subjects
        const ids = new Set(content.map((c: any) => String(c._id)));
        progress.completedLectureIds = progress.completedLectureIds.filter(
          (id: string) => ids.has(String(id))
        );
        progress.lecturesCompleted = progress.completedLectureIds.length;
        progress.percentage = content.length
          ? Math.round((progress.lecturesCompleted / content.length) * 100)
          : 0;
      }

      const [slides, notes] = await Promise.all([
        enrichMaterialHierarchy(course.slides ?? []),
        enrichMaterialHierarchy(course.notes ?? []),
      ]);
      // subject-wise buyers see the material for the subjects they own; a
      // full-access buyer sees everything
      const canSeeMaterial = (item: any) =>
        access.full ||
        Boolean(item.subject && access.subjects.includes(item.subject));
      const visibleSlides = slides.filter(canSeeMaterial);
      const visibleNotes = notes.filter(canSeeMaterial);

      res.status(200).json({
        success: true,
        content,
        progress,
        slides: await Promise.all(visibleSlides.map(resolvePrivateMaterial)),
        notes: await Promise.all(visibleNotes.map(resolvePrivateMaterial)),
        access: {
          full: access.full,
          subjects: access.subjects,
          lockedSubjects: courseSubjectNames(course.courseData).filter(
            (s) => !unlocked.has(s)
          ),
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// linked live classes + quizzes for a course, with per-user unlock gating.
// live classes never carry Zoom credentials here (they come from /meetings/:id/join); locked quizzes never leak
// their questions — the client only shows titles/counts until unlocked.
export const getCourseResources = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courseId = req.params.id;

      if (!mongoose.Types.ObjectId.isValid(courseId)) {
        return next(new ErrorHandler("Invalid course id", 400));
      }

      const course = await CourseModel.findById(courseId);
      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const access = await effectiveCourseAccess(req.user, course);
      const quizAccess = req.user && !access.full && course.quizzes?.length
        ? await effectiveCourseAccess(await refreshCourseEntitlements(req.user), course)
        : access;
      const owned = access.full || access.subjects.length > 0;

      const [liveClasses, quizzes] = await Promise.all([
        LiveClassModel.find({ _id: { $in: course.liveClasses ?? [] } }),
        QuizModel.find({ _id: { $in: course.quizzes ?? [] } }),
      ]);

      const liveClassList = liveClasses.map((lc: any) => ({
        _id: lc._id,
        title: lc.title,
        description: lc.description,
        scheduledAt: lc.scheduledAt,
        durationMinutes: lc.durationMinutes,
        status: lc.status,
        courseId: lc.courseId,
        unlocked: owned,
        hasMeeting: Boolean(lc.zoomMeetingId),
      }));

      const quizList = quizzes
        .filter((q: any) => q.isActive || req.user?.role === "admin")
        .map((q: any) => {
          const obj = q.toObject({ virtuals: true });
          return {
            _id: obj._id,
            title: obj.title,
            description: obj.description,
            category: obj.category,
            unit: obj.unit ?? "",
            type: obj.type,
            mockDate: obj.mockDate ?? "",
            mockStatus: getMockStatus(obj),
            examType: obj.examType,
            difficulty: obj.difficulty,
            durationMinutes: obj.durationMinutes,
            isPremium: obj.isPremium,
            negativeMarking: obj.negativeMarking,
            totalMarks: obj.totalMarks,
            questionCount: obj.questionCount,
            courseId: obj.courseId,
            unlocked: canAccessCourseQuiz(quizAccess, obj.category),
          };
        });

      res.status(200).json({
        success: true,
        owned,
        liveClasses: liveClassList,
        quizzes: quizList,
        totals: {
          liveClasses: liveClassList.length,
          quizzes: quizList.length,
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// list of courses the logged-in user is enrolled in, with progress summary
export const getMyCourses = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // user.courses entries are { courseId } stored as plain strings,
      // so resolve the full documents manually instead of relying on populate
      const user = await userModel
        .findById(req.user?._id)
        .select("courses subjects role");

      const fullIds = (user?.courses ?? [])
        .map((c: any) => c.courseId?.toString())
        .filter(Boolean);
      // courses where only some subjects were bought are listed too
      const courseIds: string[] = Array.from(
        new Set([
          ...fullIds,
          ...((user as any)?.subjects ?? [])
            .map((s: any) => s.courseId?.toString())
            .filter(Boolean),
        ])
      );

      const enrolledCourses = courseIds.length
        ? await CourseModel.find({ _id: { $in: courseIds } }).select(
            "-courseData.videoUrl -courseData.suggestion -courseData.questions -courseData.links -slides -notes"
          )
        : [];

      const byId = new Map(enrolledCourses.map((c: any) => [String(c._id), c]));

      // preserve enrollment order
      const courses = courseIds
        .map((id: string) => byId.get(id))
        .filter(Boolean)
        .map((course: any) => {
          const access = getCourseAccess(user, course);
          const unlocked = new Set(access.subjects);
          const lectures = access.full
            ? course.courseData ?? []
            : (course.courseData ?? []).filter((l: any) => unlocked.has(l.subject));
          return {
            _id: course._id,
            name: course.name,
            description: course.description,
            categories: course.categories,
            price: course.price,
            thumbnail: course.thumbnail,
            level: course.level,
            ratings: course.ratings,
            purchased: course.purchased,
            lectureCount: lectures.length,
            fullAccess: access.full,
            ownedSubjects: access.subjects,
            lectureIds: lectures.map((l: any) => String(l._id)),
          };
        })
        .filter((course: any) => course.fullAccess || course.ownedSubjects.length);

      // one aggregate progress lookup per course
      const progressDocs = await CourseProgressModel.find({
        userId: String(req.user?._id),
        courseId: { $in: courseIds },
      }).lean();

      const progressByCourse = new Map(
        progressDocs.map((doc: any) => [
          String(doc.courseId),
          doc.lectures ?? [],
        ])
      );

      for (const course of courses as any[]) {
        const lectures = progressByCourse.get(String(course._id)) ?? [];
        const accessible = new Set<string>(course.lectureIds);
        delete course.lectureIds;
        const completedLectures = lectures.filter(
          (l: any) => l.completed && accessible.has(String(l.lectureId))
        );
        course.progress = {
          lecturesCompleted: completedLectures.length,
          totalLectures: course.lectureCount,
          percentage:
            course.lectureCount > 0
              ? Math.round(
                  (completedLectures.length / course.lectureCount) * 100
                )
              : 0,
          completedLectureIds: completedLectures.map((l: any) => l.lectureId),
          lastPositionByLecture: Object.fromEntries(
            lectures.map((l: any) => [l.lectureId, l.positionSeconds])
          ),
        };
      }

      res.status(200).json({
        success: true,
        courses,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// saved progress for one course (resume positions + completed lectures)
export const getCourseProgress = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courseId = req.params.id;

      const course = res.locals.course ?? (await CourseModel.findById(courseId));
      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const access = res.locals.courseAccess ?? (await effectiveCourseAccess(req.user, course));
      const visibleLectures = access.full
        ? course.courseData ?? []
        : (course.courseData ?? []).filter((lecture: any) =>
            access.subjects.includes(String(lecture.subject))
          );

      const progress = await buildCourseProgress(
        String(req.user?._id),
        courseId,
        visibleLectures.length
      );
      if (!access.full) {
        const visibleIds = new Set(
          visibleLectures.map((lecture: any) => String(lecture._id))
        );
        progress.completedLectureIds = progress.completedLectureIds.filter((id: string) =>
          visibleIds.has(String(id))
        );
        progress.lecturesCompleted = progress.completedLectureIds.length;
        progress.percentage = visibleLectures.length
          ? Math.round((progress.lecturesCompleted / visibleLectures.length) * 100)
          : 0;
        for (const lectureId of Object.keys(progress.lastPositionByLecture)) {
          if (!visibleIds.has(lectureId)) delete progress.lastPositionByLecture[lectureId];
        }
      }

      res.status(200).json({
        success: true,
        progress,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// save playback position and/or mark a lecture complete
export const updateCourseProgress = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courseId = req.params.id;
      const { lectureId, completed, positionSeconds, watchedSeconds } = req.body as {
        lectureId?: string;
        completed?: boolean;
        positionSeconds?: number;
        watchedSeconds?: number;
      };

      if (!lectureId) {
        return next(new ErrorHandler("lectureId is required", 400));
      }

      const course = res.locals.course ?? (await CourseModel.findById(courseId));
      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const access = res.locals.courseAccess ?? (await effectiveCourseAccess(req.user, course));
      const lecture = (course.courseData ?? []).find(
        (item: any) => String(item._id) === String(lectureId)
      );
      if (!lecture) {
        return next(new ErrorHandler("Lecture not found in this course", 404));
      }
      if (!access.full && !access.subjects.includes(String(lecture.subject))) {
        return next(new ErrorHandler("You are not eligible to access this lecture", 403));
      }

      const userId = String(req.user?._id);

      const doc = await CourseProgressModel.findOne({
        userId,
        courseId,
      });

      // incremental seconds of actual playback (not position jumps)
      const deltaWatch =
        typeof watchedSeconds === "number" && watchedSeconds > 0
          ? Math.min(Math.round(watchedSeconds), 30 * 60)
          : 0;

      if (!doc) {
        await CourseProgressModel.create({
          userId,
          courseId,
          lectures: [
            {
              lectureId,
              completed: Boolean(completed),
              positionSeconds: Math.max(0, Number(positionSeconds) || 0),
              watchedSeconds: deltaWatch,
              updatedAt: new Date(),
            },
          ],
        });
      } else {
        const lecture =
          doc.lectures.find(
            (l) => String(l.lectureId) === String(lectureId)
          ) ?? undefined;

        if (lecture) {
          if (completed !== undefined) lecture.completed = Boolean(completed);
          if (positionSeconds !== undefined)
            lecture.positionSeconds = Math.max(
              0,
              Math.min(Number(positionSeconds) || 0, 24 * 60 * 60)
            );
          if (deltaWatch > 0) lecture.watchedSeconds += deltaWatch;
          lecture.updatedAt = new Date();
        } else {
          doc.lectures.push({
            lectureId,
            completed: Boolean(completed),
            positionSeconds: Math.max(0, Number(positionSeconds) || 0),
            watchedSeconds: deltaWatch,
            updatedAt: new Date(),
          });
        }
        await doc.save();
      }

      // count playback time toward today's study analytics
      if (deltaWatch > 0) {
        await recordStudyActivity(userId, { videoSeconds: deltaWatch });
      }

      const progress = await buildCourseProgress(
        userId,
        courseId,
        course.courseData?.length ?? 0
      );

      res.status(200).json({
        success: true,
        message: "Progress updated",
        progress,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// add question in course
interface IAddQuestionData {
  question: string;
  courseId: string;
  contentId: string;
}

export const addQuestion = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { question, contentId }: IAddQuestionData = req.body;
      const course = res.locals.course;
      const access = res.locals.courseAccess;

      if (!mongoose.Types.ObjectId.isValid(contentId)) {
        return next(new ErrorHandler("Invalid content id", 400));
      }

      const couseContent = course?.courseData?.find((item: any) =>
        String(item._id) === String(contentId)
      );

      if (!couseContent) {
        return next(new ErrorHandler("Invalid content id", 400));
      }
      if (!access.full && !access.subjects.includes(String(couseContent.subject))) {
        return next(new ErrorHandler("You are not eligible to access this content", 403));
      }

      // create a new question object
      const newQuestion: any = {
        user: req.user,
        question,
        questionReplies: [],
      };

      // add this question to our course content
      couseContent.questions.push(newQuestion);

      await NotificationModel.create({
        user: req.user?._id,
        title: "New Question Received",
        message: `You have a new question in ${couseContent.title}`,
      });

      // save the updated course
      await course?.save();

      res.status(200).json({
        success: true,
        content: await sanitizedCourseContent(course, access),
        access,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// add answer in course question
interface IAddAnswerData {
  answer: string;
  courseId: string;
  contentId: string;
  questionId: string;
}

export const addAnwser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { answer, contentId, questionId }: IAddAnswerData = req.body;

      const course = res.locals.course;
      const access = res.locals.courseAccess;

      if (!mongoose.Types.ObjectId.isValid(contentId)) {
        return next(new ErrorHandler("Invalid content id", 400));
      }

      const couseContent = course?.courseData?.find((item: any) =>
        String(item._id) === String(contentId)
      );

      if (!couseContent) {
        return next(new ErrorHandler("Invalid content id", 400));
      }
      if (!access.full && !access.subjects.includes(String(couseContent.subject))) {
        return next(new ErrorHandler("You are not eligible to access this content", 403));
      }

      const question = couseContent?.questions?.find((item: any) =>
        item._id.equals(questionId)
      );

      if (!question) {
        return next(new ErrorHandler("Invalid question id", 400));
      }

      // create a new answer object
      const newAnswer: any = {
        user: req.user,
        answer,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // add this answer to our course content
      question.questionReplies.push(newAnswer);

      await course?.save();

      if (req.user?._id === question.user._id) {
        // create a notification
        await NotificationModel.create({
          user: req.user?._id,
          title: "New Question Reply Received",
          message: `You have a new question reply in ${couseContent.title}`,
        });
      } else {
        const data = {
          name: question.user.name,
          title: couseContent.title,
        };

        const html = await ejs.renderFile(
          path.join(__dirname, "../mails/question-reply.ejs"),
          data
        );

        try {
          await sendMail({
            email: question.user.email,
            subject: "Question Reply",
            template: "question-reply.ejs",
            data,
          });
        } catch (error: any) {
          return next(new ErrorHandler(error.message, 500));
        }
      }

      res.status(200).json({
        success: true,
        content: await sanitizedCourseContent(course, access),
        access,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// add review in course
interface IAddReviewData {
  review: string;
  rating: number;
  userId: string;
}

export const addReview = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const course = res.locals.course;
      const access = res.locals.courseAccess;

      if (!access.full && access.subjects.length === 0) {
        return next(
          new ErrorHandler("You are not eligible to access this course", 403)
        );
      }

      const { review, rating } = req.body as IAddReviewData;

      const reviewData: any = {
        user: req.user,
        rating,
        comment: review,
      };

      course?.reviews.push(reviewData);

      let avg = 0;

      course?.reviews.forEach((rev: any) => {
        avg += rev.rating;
      });

      if (course) {
        course.ratings = avg / course.reviews.length; // one example we have 2 reviews one is 5 another one is 4 so math working like this = 9 / 2  = 4.5 ratings
      }

      await course?.save();

      await redis.set(
        publicCourseCacheKey(String(course?._id)),
        JSON.stringify(publicCourseDto(course)),
        "EX",
        604800
      );

      await NotificationModel.create({
        user: req.user?._id,
        title: "New Review Received",
        message: `${req.user?.name} has given a review in ${course?.name}`,
      });

      res.status(200).json({
        success: true,
        reviews: course?.reviews ?? [],
        ratings: course?.ratings ?? 0,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// add reply in review
interface IAddReviewData {
  comment: string;
  courseId: string;
  reviewId: string;
}
export const addReplyToReview = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { comment, courseId, reviewId } = req.body as IAddReviewData;

      const course = await CourseModel.findById(courseId);

      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const review = course?.reviews?.find(
        (rev: any) => rev._id.toString() === reviewId
      );

      if (!review) {
        return next(new ErrorHandler("Review not found", 404));
      }

      const replyData: any = {
        user: req.user,
        comment,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (!review.commentReplies) {
        review.commentReplies = [];
      }

      review.commentReplies?.push(replyData);

      await course?.save();

      await redis.set(
        publicCourseCacheKey(courseId),
        JSON.stringify(publicCourseDto(course)),
        "EX",
        604800
      );

      res.status(200).json({
        success: true,
        course,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get all courses --- only for admin
export const getAdminAllCourses = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      getAllCoursesService(res);
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// Delete Course --- only for admin
export const deleteCourse = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const course = await CourseModel.findById(id);

      if (!course) {
        return next(new ErrorHandler("course not found", 404));
      }

      await course.deleteOne({ id });

      await redis.del(id);

      res.status(200).json({
        success: true,
        message: "course deleted successfully",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// upload a lesson video file (admin). multer has already written it to a temp
// file; it is pushed to media storage and the hosted url is returned for the
// wizard to store as the lesson's videoUrl.
export const uploadCourseVideo = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const file = req.file;
    if (!file) {
      return next(new ErrorHandler("Please choose a video file to upload", 400));
    }
    try {
      if (!file.mimetype.startsWith("video/")) {
        return next(new ErrorHandler("Only video files can be uploaded", 400));
      }
      const ext = path.extname(file.originalname) || ".mp4";
      const media = await uploadMediaFile(file.path, {
        fileName: `courses-video-${Date.now()}${ext}`,
        mimeType: file.mimetype,
        folder: "courses",
      });
      res.status(201).json({
        success: true,
        video: {
          public_id: media.public_id,
          url: media.secure_url,
          thumbnail_url: media.thumbnail_url,
          provider: media.provider,
          object_key: media.object_key,
        },
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 500));
    } finally {
      fs.promises.unlink(file.path).catch(() => {});
    }
  }
);

// generate video url
export const generateVideoUrl = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { videoId } = req.body as { videoId?: string };
      const authorization = await authorizeVideoPlayback(req.user, String(videoId ?? ""));
      if (!authorization.allowed) {
        return next(
          new ErrorHandler(
            authorization.reason === "forbidden"
              ? "You are not eligible to access this video"
              : "Video not found",
            authorization.reason === "video_not_found" ? 404 : 403
          )
        );
      }

      const response = await axios.post(
        `https://dev.vdocipher.com/api/videos/${encodeURIComponent(videoId as string)}/otp`,
        { ttl: 300 },
        {
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Apisecret ${process.env.VDOCIPHER_API_SECRET?.trim()}`,
          },
        }
      );
      res.json({ success: true, preview: Boolean(authorization.preview), ...response.data });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

const VDOPLAYER_API = "https://dev.vdocipher.com/api";

// Refresh a private R2 playback URL that may have expired during a long watch
// or seek. The client sends the expired signed URL plus course/content identity;
// we re-authorize access and mint a fresh signed URL for the same R2 object.
export const refreshVideoPlaybackUrl = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const raw = req.body?.url ?? req.body?.videoUrl ?? req.body?.key;
    const key = privateMediaObjectKeyFromValue(raw);
    if (!key || (!key.startsWith("videos/") && !key.startsWith("hls/") && !key.startsWith("subtitles/"))) {
      return next(new ErrorHandler("A valid private video URL is required", 400));
    }

    const courseId = String(req.body?.courseId ?? "");
    const contentId = String(req.body?.contentId ?? "");
    const demo = req.body?.demo === true;

    let allowed = false;
    if (demo && courseId && mongoose.Types.ObjectId.isValid(courseId)) {
      const course = await CourseModel.findById(courseId).select("demoUrl");
      const demoKey = privateMediaObjectKeyFromValue(course?.demoUrl);
      allowed = Boolean(course && demoKey === key);
    } else if (courseId && contentId && mongoose.Types.ObjectId.isValid(courseId) && mongoose.Types.ObjectId.isValid(contentId)) {
      const course = await CourseModel.findById(courseId).select("courseData");
      const lesson = (course?.courseData ?? []).find((item: any) => String(item._id) === contentId);
      const lessonKey = privateMediaObjectKeyFromValue(lesson?.videoUrl);
      if (course && lesson && lessonKey === key) {
        const access = await effectiveCourseAccess(req.user, course);
        const subject = String((lesson as any).subject ?? "").trim();
        allowed = access.full || Boolean(subject && access.subjects.includes(subject));
      }
    }

    if (!allowed) {
      return next(new ErrorHandler("You are not eligible to access this video", 403));
    }

    const url = await signPrivateMediaKey(key);
    res.status(200).json({ success: true, video: { url, key } });
  }
);

// Resolve a VdoCipher video ID into a directly playable stream URL for native
// players (ExoPlayer/Media3 on Android). The web app plays VdoCipher through an
// iframe, but React Native has no iframe — so the ID must be exchanged for a
// real HLS/MP4 URL. Two-step exchange keeps VDOCIPHER_API_SECRET server-side.
export const resolveDirectVideo = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { videoId } = req.body as { videoId?: string };

      if (!videoId || typeof videoId !== "string") {
        return next(new ErrorHandler("videoId is required", 400));
      }

      const authorization = await authorizeVideoPlayback(req.user, videoId);
      if (!authorization.allowed) {
        return next(
          new ErrorHandler(
            authorization.reason === "forbidden"
              ? "You are not eligible to access this video"
              : "Video not found",
            authorization.reason === "video_not_found" ? 404 : 403
          )
        );
      }

      if (!process.env.VDOCIPHER_API_SECRET) {
        return next(
          new ErrorHandler("VDOCIPHER_API_SECRET is not configured", 500)
        );
      }

      // step 1: obtain a short-lived otp + opaque playbackInfo
      const otpRes = await axios.post(
        `${VDOPLAYER_API}/videos/${encodeURIComponent(videoId)}/otp`,
        { ttl: 900 },
        {
          timeout: 15000,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Apisecret ${process.env.VDOCIPHER_API_SECRET.trim()}`,
          },
        }
      );

      const otp = otpRes.data?.otp as string | undefined;
      const playbackInfo = otpRes.data?.playbackInfo as string | undefined;

      if (!otp || !playbackInfo) {
        console.error("[video] VdoCipher OTP response missing otp/playbackInfo", {
          status: otpRes.status,
          videoId,
        });
        return next(
          new ErrorHandler("Could not obtain a video access token", 502)
        );
      }

      // step 2: exchange otp for the actual stream manifest (hls) / mp4 tracks
      const metaRes = await axios.post(
        `${VDOPLAYER_API}/meta/${encodeURIComponent(videoId)}/tokens/otp`,
        { otp, playbackInfo },
        {
          timeout: 15000,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Apisecret ${process.env.VDOCIPHER_API_SECRET.trim()}`,
          },
        }
      );

      const media = metaRes.data?.playbackInfo?.media ?? {};

      // collect candidate stream URLs in preferred order (mp4 progressive first)
      const sources: string[] = [];
      let preferredUrl: string | null = null;

      if (Array.isArray(media.videos)) {
        const tracks = media.videos
          .map((v: any) => ({ w: Number(v?.width) || 0, url: v?.src?.[0]?.url as string | undefined }))
          .filter((t: any) => typeof t.url === "string" && t.url.startsWith("http"))
          .sort((a: any, b: any) => b.w - a.w);
        for (const t of tracks) {
          sources.push(t.url);
          if (!preferredUrl) preferredUrl = t.url;
        }
      }

      const hls = media.hls?.url as string | undefined;
      if (typeof hls === "string" && hls.startsWith("http")) {
        if (!preferredUrl) preferredUrl = hls;
        sources.push(hls);
      }

      const dash = media.dash?.url as string | undefined;
      if (typeof dash === "string" && dash.startsWith("http")) {
        sources.push(dash);
      }

      if (!preferredUrl) {
        console.error("[video] VdoCipher returned no playable streams", {
          videoId,
          metaStatus: metaRes.status,
          mediaKeys: Object.keys(media),
        });
        return next(
          new ErrorHandler("VdoCipher did not return a playable stream", 502)
        );
      }

      console.log("[video] resolved VdoCipher source", {
        videoId,
        type: preferredUrl.includes(".m3u8") ? "hls" : "mp4",
        sourceCount: sources.length,
      });

      res.status(200).json({
        success: true,
        video: {
          url: preferredUrl,
          sources: Array.from(new Set(sources)),
        },
      });
    } catch (error: any) {
      console.error("[video] VdoCipher resolution failed", {
        videoId: req.body?.videoId,
        message: error?.message,
        status: error?.response?.status,
        responseBody: error?.response?.data ?? null,
      });
      return next(
        new ErrorHandler(
          `Video source resolution failed: ${error?.message ?? "unknown error"}`,
          502
        )
      );
    }
  }
);
