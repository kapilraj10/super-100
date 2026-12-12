import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import AttemptModel from "../models/attempt.model";
import QuizModel from "../models/quiz.model";
import UserModel from "../models/user.model";
import ErrorHandler from "../utils/ErrorHandler";

const RESULTS_QUERY_TIMEOUT_MS = 5000;

export const getAdminMockResults = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    res.set("Cache-Control", "private, no-store");
    const { id } = req.params;
    if (!mongoose.isObjectIdOrHexString(id)) {
      return next(new ErrorHandler("Mock test not found", 404));
    }
    if (mongoose.connection.readyState !== 1) {
      return next(new ErrorHandler("Could not load mock test results. Please retry.", 503));
    }

    try {
      const quiz = await QuizModel.findOne({ _id: id, type: "Mock" })
        .select("title").lean().maxTimeMS(RESULTS_QUERY_TIMEOUT_MS);
      if (!quiz) return next(new ErrorHandler("Mock test not found", 404));

      const requestedPage = typeof req.query.page === "string" ? Number(req.query.page) : NaN;
      const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000
        ? requestedPage
        : 1;
      const limit = 25;
      const [results] = await AttemptModel.aggregate([
        { $match: { quizId: String(quiz._id), status: "completed" } },
        {
          $project: {
            studentId: { $convert: { input: "$userId", to: "objectId", onError: null, onNull: null } },
            score: 1, totalMarks: 1, percentage: 1, submittedAt: 1,
          },
        },
        {
          $lookup: {
            from: UserModel.collection.name,
            localField: "studentId",
            foreignField: "_id",
            pipeline: [{ $match: { role: "user" } }, { $project: { _id: 0, name: 1, email: 1 } }],
            as: "student",
          },
        },
        { $unwind: "$student" },
        {
          $facet: {
            rows: [
              { $sort: { submittedAt: -1, _id: -1 } },
              { $skip: (page - 1) * limit },
              { $limit: limit },
              { $project: { studentId: 0 } },
            ],
            totals: [{ $count: "count" }],
          },
        },
      ]).option({ maxTimeMS: RESULTS_QUERY_TIMEOUT_MS });

      const total = results?.totals[0]?.count ?? 0;
      return res.json({
        success: true,
        results: results?.rows ?? [],
        page,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      console.error("Could not load mock test results", error instanceof Error ? error.name : "UnknownError");
      return next(new ErrorHandler("Could not load mock test results. Please retry.", 503));
    }
  }
);
