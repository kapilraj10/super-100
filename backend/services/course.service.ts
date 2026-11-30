import { Response } from "express";
import CourseModel from "../models/course.model";
import LiveClassModel from "../models/liveclass.model";
import QuizModel from "../models/quiz.model";
import { invalidateQuizCache } from "../utils/quizCache";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import { hasActiveSubscription } from "./subscription.service";

// a user.courses entry still grants access (no expiry = lifetime)
export const isCourseEntryActive = (entry: any, now = Date.now()): boolean => {
  const exp = entry?.expiresAt;
  if (!exp) return true;
  const t = new Date(exp).getTime();
  return Number.isNaN(t) || t > now;
};

const entryMatches = (c: any, courseId: string) =>
  c?.courseId?.toString?.() === courseId || c?._id?.toString?.() === courseId;

// the user's active (non-expired) enrollment in a course, if any
export const activeCourseEntry = (user: any, courseId: string) =>
  (user?.courses ?? []).find(
    (c: any) => entryMatches(c, String(courseId)) && isCourseEntryActive(c)
  );

// a user can open course content when enrolled/purchased (and not expired),
// the course is free, or they are a super admin.
export const canAccessCourse = (user: any, course: any): boolean => {
  if (!user) return false;
  if (user.role === "admin") return true;
  return Boolean(activeCourseEntry(user, String(course?._id))) || Number(course?.price) === 0;
};

export type VideoPlaybackAuthorization = {
  allowed: boolean;
  reason?: "authentication_required" | "video_not_found" | "forbidden";
  course?: any;
  lesson?: any;
  preview?: boolean;
};

const configuredSubscriptionCourseIds = (): string[] =>
  (process.env.SUBSCRIPTION_VIDEO_COURSE_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

export const authorizeVideoPlayback = async (
  user: any,
  videoId: string
): Promise<VideoPlaybackAuthorization> => {
  if (!user) return { allowed: false, reason: "authentication_required" };
  if (typeof videoId !== "string" || !videoId.trim()) {
    return { allowed: false, reason: "video_not_found" };
  }

  const course = await CourseModel.findOne({
    $or: [{ "courseData.videoUrl": videoId }, { demoUrl: videoId }],
  });
  if (!course) return { allowed: false, reason: "video_not_found" };

  const lesson =
    (course.courseData ?? []).find(
      (item: any) => String(item.videoUrl) === videoId
    ) ??
    (String(course.demoUrl ?? "").trim() === videoId
      ? { videoUrl: videoId, subject: "", title: "Demo" }
      : null);
  if (!lesson) return { allowed: false, reason: "video_not_found" };

  const access = getCourseAccess(user, course);
  const subject = String(lesson.subject ?? "").trim();
  const unlockedByCourse =
    access.full || Boolean(subject && access.subjects.includes(subject));
  const preview = String(course.demoUrl ?? "").trim() === videoId;
  const subscriptionCourseIds = configuredSubscriptionCourseIds();
  const unlockedBySubscription =
    subscriptionCourseIds.includes(String(course._id)) &&
    Boolean(await hasActiveSubscription(String(user._id)));

  if (!unlockedByCourse && !preview && !unlockedBySubscription) {
    return { allowed: false, reason: "forbidden" };
  }

  return {
    allowed: true,
    course,
    lesson,
    preview: preview && !unlockedByCourse && !unlockedBySubscription,
  };
};

// grant (or renew) batch access after an approved payment / manual permit.
// validityDays on the course sets expiresAt; renewing an active entry extends
// it from its current expiry. Returns true when the user had no active access.
export const grantCourseToUser = (user: any, course: any): boolean => {
  const courseId = String(course._id);
  if (!Array.isArray(user.courses)) user.courses = [];
  const days = Number(course?.validityDays) || 0;
  const existing = user.courses.find((c: any) => entryMatches(c, courseId));
  const wasActive = existing ? isCourseEntryActive(existing) : false;
  const computeExpiry = (from: number) =>
    days > 0 ? new Date(from + days * 24 * 60 * 60 * 1000) : null;
  if (!existing) {
    user.courses.push({ courseId, grantedAt: new Date(), expiresAt: computeExpiry(Date.now()) });
    return true;
  }
  if (wasActive && !existing.expiresAt) return false; // already lifetime
  const base = wasActive && existing.expiresAt
    ? new Date(existing.expiresAt).getTime()
    : Date.now();
  existing.expiresAt = computeExpiry(base);
  existing.grantedAt = existing.grantedAt || new Date();
  if (typeof user.markModified === "function") user.markModified("courses");
  return !wasActive;
};

// grant a single subject (idempotent). If that completes every priced subject
// the user is enrolled in the whole course. Returns what was granted.
export const grantSubjectToUser = (
  user: any,
  course: any,
  subject: string
): { subjectAdded: boolean; courseUnlocked: boolean } => {
  const courseId = String(course._id);
  if (!Array.isArray(user.subjects)) user.subjects = [];
  const has = user.subjects.some(
    (s: any) => String(s.courseId) === courseId && s.subject === subject
  );
  if (!has) user.subjects.push({ courseId, subject });
  let courseUnlocked = false;
  const ownsCourse = Boolean(activeCourseEntry(user, courseId));
  if (!ownsCourse && ownsAllSubjects(user, course)) {
    courseUnlocked = grantCourseToUser(user, course);
  }
  return { subjectAdded: !has, courseUnlocked };
};

// set of course ObjectIds the user currently owns (enrolled). admins and
// anonymous visitors own nothing by default — callers treat them separately.
export const ownedCourseIds = (user: any): Set<string> => {
  const ids = new Set<string>();
  if (!user) return ids;
  (user.courses ?? []).forEach((c: any) => {
    if (!isCourseEntryActive(c)) return;
    const id = c.courseId?.toString?.() || c._id?.toString?.();
    if (id) ids.add(id);
  });
  return ids;
};

// ---------------------------------------------------------------------------
// Subject-wise pricing & access
// ---------------------------------------------------------------------------

export type SubjectPriceInfo = {
  subject: string;
  price: number;
  estimatedPrice?: number;
};

// distinct subjects of a course in curriculum order
export const courseSubjectNames = (courseData: any[] | undefined): string[] => {
  const names: string[] = [];
  (courseData ?? []).forEach((item: any) => {
    const name = String(item?.subject ?? "").trim();
    if (name && !names.includes(name)) names.push(name);
  });
  return names;
};

// clean admin-entered subject prices: keep one entry per subject that actually
// exists in the curriculum, in curriculum order, with non-negative numbers.
export const normalizeSubjectPrices = (
  input: any,
  courseData: any[] | undefined
): SubjectPriceInfo[] => {
  if (!Array.isArray(input)) return [];
  const byName = new Map<string, any>();
  input.forEach((entry: any) => {
    const name = String(entry?.subject ?? "").trim();
    if (name) byName.set(name, entry);
  });
  return courseSubjectNames(courseData)
    .filter((name) => byName.has(name))
    .map((name) => {
      const entry = byName.get(name);
      const price = Math.max(0, Math.round(Number(entry?.price) || 0));
      const estimated = Number(entry?.estimatedPrice);
      return {
        subject: name,
        price,
        ...(Number.isFinite(estimated) && estimated > 0
          ? { estimatedPrice: Math.round(estimated) }
          : {}),
      };
    });
};

export const sumSubjectPrices = (prices: SubjectPriceInfo[]): number =>
  prices.reduce((sum, p) => sum + (Number(p.price) || 0), 0);

// subjects of this course the user bought individually
export const ownedSubjectNames = (user: any, courseId: string): Set<string> => {
  const names = new Set<string>();
  (user?.subjects ?? []).forEach((s: any) => {
    if (String(s?.courseId) === String(courseId) && s?.subject) {
      names.add(String(s.subject));
    }
  });
  return names;
};

// which parts of a course the user may open. `full` = whole course (enrolled,
// free course or admin); otherwise `subjects` lists the unlocked subjects —
// bought individually, or priced at 0 by the admin.
export const getCourseAccess = (
  user: any,
  course: any
): { full: boolean; subjects: string[] } => {
  if (canAccessCourse(user, course)) {
    return { full: true, subjects: courseSubjectNames(course?.courseData) };
  }
  const unlocked = new Set<string>(
    user ? ownedSubjectNames(user, String(course?._id)) : []
  );
  (course?.subjectPrices ?? []).forEach((p: any) => {
    if (Number(p?.price) === 0 && p?.subject) unlocked.add(String(p.subject));
  });
  // only subjects that still exist in the curriculum
  const existing = courseSubjectNames(course?.courseData);
  return { full: false, subjects: existing.filter((s) => unlocked.has(s)) };
};

// what the user still has to pay for the whole course: subjects they already
// bought are deducted so upgrading to the full course never double-charges.
export const payableCoursePrice = (user: any, course: any): number => {
  const price = Number(course?.price) || 0;
  const owned = ownedSubjectNames(user, String(course?._id));
  if (!owned.size) return price;
  const paid = (course?.subjectPrices ?? [])
    .filter((p: any) => owned.has(String(p.subject)))
    .reduce((sum: number, p: any) => sum + (Number(p.price) || 0), 0);
  return Math.max(0, price - paid);
};

// true when every paid subject of the course is owned (free ones need no
// purchase) → grant the full course
export const ownsAllSubjects = (user: any, course: any): boolean => {
  const priced = (course?.subjectPrices ?? [])
    .filter((p: any) => Number(p.price) > 0)
    .map((p: any) => String(p.subject));
  if (!priced.length) return false;
  const owned = ownedSubjectNames(user, String(course?._id));
  return priced.every((s: string) => owned.has(s));
};

// keep the reverse `courseId` field on live classes & quizzes in sync with the
// links stored ON the course. that way both list endpoints (`getCourseResources`
// via course.liveClasses/quizzes and the quiz/liveclass access gates via their
// own courseId) agree on ownership everywhere.
// pass undefined for a category to leave its links untouched.
export const syncCourseResources = async (
  courseId: string,
  liveClassIds?: string[],
  quizIds?: string[]
): Promise<void> => {
  const ops: Promise<unknown>[] = [];
  if (Array.isArray(liveClassIds)) {
    ops.push(
      LiveClassModel.updateMany(
        { _id: { $in: liveClassIds } },
        { $set: { courseId, audience: "courses" }, $addToSet: { courseIds: courseId } }
      ),
      LiveClassModel.updateMany(
        { courseId, _id: { $nin: liveClassIds } },
        { $set: { courseId: null } }
      ),
      LiveClassModel.updateMany(
        { courseIds: courseId, _id: { $nin: liveClassIds } },
        { $pull: { courseIds: courseId } }
      )
    );
  }
  if (Array.isArray(quizIds)) {
    ops.push(
      QuizModel.updateMany(
        { _id: { $in: quizIds } },
        { $set: { courseId } }
      ),
      QuizModel.updateMany(
        { courseId, _id: { $nin: quizIds } },
        { $set: { courseId: null } }
      )
    );
  }
  await Promise.all(ops);
  // public quiz payloads include courseId
  if (Array.isArray(quizIds)) await invalidateQuizCache();
};

// create course
export const createCourse = CatchAsyncError(async(data:any,res:Response)=>{
    const course = await CourseModel.create(data);
    const liveClassIds = Array.isArray(data.liveClasses) ? data.liveClasses : [];
    const quizIds = Array.isArray(data.quizzes) ? data.quizzes : [];
    await syncCourseResources(String(course._id), liveClassIds, quizIds);
    res.status(201).json({
        success:true,
        course
    });
})

// Get All Courses
export const getAllCoursesService = async (res: Response) => {
    const courses = await CourseModel.find().sort({ createdAt: -1 });
  
    res.status(201).json({
      success: true,
      courses,
    });
  };
  