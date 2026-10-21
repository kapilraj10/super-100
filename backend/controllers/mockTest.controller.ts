import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import MockTestModel from "../models/mockTest.model";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TOTAL_MARKS = 1000;

const daysAgoKey = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

// add a mock test result. body: { date, marks, totalMarks, title? }
export const addMockTest = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { date, title } = req.body as { date?: string; title?: string };
      const marks = Number(req.body?.marks);
      const totalMarks = Number(req.body?.totalMarks);

      if (!date || !DATE_KEY.test(date) || Number.isNaN(new Date(date).getTime())) {
        return next(new ErrorHandler("Pick a valid test date", 400));
      }
      // allow tomorrow's key too: the phone's local date can be ahead of UTC
      if (date > daysAgoKey(-1)) {
        return next(new ErrorHandler("The test date can't be in the future", 400));
      }
      if (!Number.isFinite(totalMarks) || totalMarks <= 0 || totalMarks > MAX_TOTAL_MARKS) {
        return next(new ErrorHandler(`Full marks must be between 1 and ${MAX_TOTAL_MARKS}`, 400));
      }
      if (!Number.isFinite(marks) || marks < 0 || marks > totalMarks) {
        return next(new ErrorHandler("Marks must be between 0 and the full marks", 400));
      }

      const test = await MockTestModel.create({
        userId: String(req.user?._id),
        title: (title ?? "").trim().slice(0, 80),
        date,
        marks: Math.round(marks * 100) / 100,
        totalMarks: Math.round(totalMarks * 100) / 100,
      });

      res.status(201).json({ success: true, test });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// my mock tests from the last year, oldest first (the app filters by range)
export const getMyMockTests = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tests = await MockTestModel.find({
        userId: String(req.user?._id),
        date: { $gte: daysAgoKey(366) },
      })
        .sort({ date: 1, createdAt: 1 })
        .limit(1000)
        .lean();
      res.status(200).json({ success: true, tests });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// delete one of my mock tests — ownership enforced
export const deleteMockTest = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return next(new ErrorHandler("Invalid test id", 400));
      }
      const deleted = await MockTestModel.findOneAndDelete({
        _id: id,
        userId: String(req.user?._id),
      });
      if (!deleted) return next(new ErrorHandler("Mock test not found", 404));
      res.status(200).json({ success: true });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
