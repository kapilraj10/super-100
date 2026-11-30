import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "./catchAsyncErrors";
import CourseModel from "../models/course.model";
import { effectiveCourseAccess } from "../services/access.service";

export const requireCourseAccess =
  (source: "params" | "body" = "params") =>
  CatchAsyncError(
    async (req: Request, res: Response, next: NextFunction) => {
      const courseId =
        source === "params" ? req.params.id : (req.body as any)?.courseId;

      if (typeof courseId !== "string" || !mongoose.Types.ObjectId.isValid(courseId)) {
        return next(new ErrorHandler("Invalid course id", 400));
      }

      const course = await CourseModel.findById(courseId);
      if (!course) return next(new ErrorHandler("Course not found", 404));

      const access = await effectiveCourseAccess(req.user, course);
      if (!access.full && access.subjects.length === 0) {
        return next(
          new ErrorHandler("You are not eligible to access this course", 403)
        );
      }

      res.locals.course = course;
      res.locals.courseAccess = access;
      next();
    }
  );
