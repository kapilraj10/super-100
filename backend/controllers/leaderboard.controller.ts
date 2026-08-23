import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel from "../models/quiz.model";
import { computeLeaderboard } from "../services/leaderboard.service";

// global or category leaderboard + current user's rank
export const getLeaderboard = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const category = (req.query.category as string) || undefined;

      const entries = await computeLeaderboard(category);

      const top = entries.slice(0, limit);
      const userId = String(req.user?._id);
      const me = entries.find((entry) => entry.userId === userId) ?? null;

      res.status(200).json({
        success: true,
        leaderboard: top,
        total: entries.length,
        me,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// available categories for the leaderboard filter
export const getLeaderboardCategories = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const categories = await QuizModel.distinct("category", { isActive: true });

      res.status(200).json({
        success: true,
        categories,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
