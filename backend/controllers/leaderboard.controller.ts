import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel from "../models/quiz.model";
import { computeLeaderboard } from "../services/leaderboard.service";

// global or category leaderboard + current user's rank
export const getLeaderboard = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = (req.query.category as string) || undefined;
      // ?page=N switches to paged mode (10 per page by default, as the app
      // uses); without it the old "top N" response is kept for the website
      const paged = req.query.page !== undefined;
      const limit = Math.min(
        Math.max(Number(req.query.limit) || (paged ? 10 : 50), 1),
        100
      );

      const entries = await computeLeaderboard(category);

      const totalPages = Math.max(1, Math.ceil(entries.length / limit));
      const page = paged
        ? Math.min(Math.max(Math.floor(Number(req.query.page)) || 1, 1), totalPages)
        : 1;
      const start = (page - 1) * limit;

      const userId = String(req.user?._id);
      const me = entries.find((entry) => entry.userId === userId) ?? null;
      // the student one place above me, so the app can show "N pts to #X"
      // even when they are on a different page
      const ahead = me && me.rank! > 1 ? entries[me.rank! - 2] ?? null : null;

      res.status(200).json({
        success: true,
        leaderboard: entries.slice(start, start + limit),
        total: entries.length,
        page,
        limit,
        totalPages,
        me,
        ahead,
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
