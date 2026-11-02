import { Response } from "express";
import CourseModel from "../models/course.model";
import LiveClassModel from "../models/liveclass.model";
import QuizModel from "../models/quiz.model";
import { invalidateQuizCache } from "../utils/quizCache";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";

// a user can open course content when enrolled/purchased, the course is free,
// or they are an admin.
export const canAccessCourse = (user: any, course: any): boolean => {
  if (!user) return false;
  if (user.role === "admin") return true;
  const isEnrolled = (user.courses ?? []).some(
    (c: any) =>
      c.courseId?.toString?.() === String(course?._id) ||
      c._id?.toString?.() === String(course?._id)
  );
  return isEnrolled || Number(course?.price) === 0;
};

// set of course ObjectIds the user currently owns (enrolled). admins and
// anonymous visitors own nothing by default — callers treat them separately.
export const ownedCourseIds = (user: any): Set<string> => {
  const ids = new Set<string>();
  if (!user) return ids;
  (user.courses ?? []).forEach((c: any) => {
    const id = c.courseId?.toString?.() || c._id?.toString?.();
    if (id) ids.add(id);
  });
  return ids;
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
  