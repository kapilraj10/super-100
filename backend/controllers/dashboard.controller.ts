import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import AttemptModel from "../models/attempt.model";
import QuizModel from "../models/quiz.model";
import userModel from "../models/user.model";
import { computeLeaderboard } from "../services/leaderboard.service";
import {
  getActiveSubscription,
  getLatestSubscription,
} from "../services/subscription.service";
import { buildStudyAnalytics } from "../services/study.service";
import StudySessionModel from "../models/studySession.model";

// everything the user dashboard needs in a single request
export const getUserDashboard = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.user?._id);

      const [
        statsRows,
        recentAttempts,
        activeQuizzes,
        attemptedQuizIds,
        leaderboard,
        activeSubscription,
        latestSubscription,
      ] = await Promise.all([
        // aggregate totals over the user's completed attempts
        AttemptModel.aggregate([
          { $match: { userId, status: "completed" } },
          {
            $group: {
              _id: null,
              totalAttempts: { $sum: 1 },
              totalCorrect: { $sum: "$correctCount" },
              totalWrong: { $sum: "$wrongCount" },
              totalSkipped: { $sum: "$skippedCount" },
              totalScore: { $sum: "$score" },
              avgPercentage: { $avg: "$percentage" },
              bestPercentage: { $max: "$percentage" },
            },
          },
        ]),
        AttemptModel.find({ userId, status: "completed" })
          .sort({ createdAt: -1 })
          .limit(5),
        QuizModel.find({ isActive: true }).sort({ createdAt: -1 }),
        AttemptModel.distinct("quizId", { userId }),
        computeLeaderboard(),
        getActiveSubscription(userId),
        getLatestSubscription(userId),
      ]);

      const stats: any = statsRows[0] ?? {};

      const attemptedSet = new Set(attemptedQuizIds.map(String));

      // recommended: unattempted quizzes, user's exam type first
      const examType = (req.user as any)?.examType;
      const candidates = activeQuizzes.filter((q) => !attemptedSet.has(String(q._id)));
      const recommendedQuizzes = [
        ...candidates.filter((q) => examType && q.examType === examType),
        ...candidates.filter((q) => !examType || q.examType !== examType),
      ]
        .slice(0, 5)
        .map((q) => ({
          _id: q._id,
          title: q.title,
          category: q.category,
          difficulty: q.difficulty,
          durationMinutes: q.durationMinutes,
          questionCount: q.questions.length,
          isPremium: q.isPremium,
        }));

      const quizMap = new Map(activeQuizzes.map((q) => [String(q._id), q]));

      const myEntry = leaderboard.find((entry) => entry.userId === userId);

      res.status(200).json({
        success: true,
        dashboard: {
          stats: {
            totalAttempts: stats.totalAttempts ?? 0,
            quizzesAttempted: attemptedSet.size,
            availableQuizzes: activeQuizzes.length,
            totalCorrect: stats.totalCorrect ?? 0,
            totalWrong: stats.totalWrong ?? 0,
            totalSkipped: stats.totalSkipped ?? 0,
            accuracy:
              (stats.totalCorrect ?? 0) + (stats.totalWrong ?? 0) + (stats.totalSkipped ?? 0) > 0
                ? Math.round(
                    ((stats.totalCorrect ?? 0) /
                      ((stats.totalCorrect ?? 0) +
                        (stats.totalWrong ?? 0) +
                        (stats.totalSkipped ?? 0))) *
                      10000
                  ) / 100
                : 0,
            averagePercentage: Math.round((stats.avgPercentage ?? 0) * 100) / 100,
            bestPercentage: Math.round((stats.bestPercentage ?? 0) * 100) / 100,
            points: myEntry?.points ?? 0,
            rank: myEntry?.rank ?? null,
            totalRankedUsers: leaderboard.length,
          },
          subscription: {
            hasActive: Boolean(activeSubscription),
            planName: activeSubscription?.planName ?? latestSubscription?.planName ?? null,
            endDate: activeSubscription?.endDate ?? latestSubscription?.endDate ?? null,
            status: activeSubscription ? "active" : latestSubscription?.status ?? null,
          },
          recentAttempts: recentAttempts.map((a) => ({
            _id: a._id,
            quizId: a.quizId,
            quizTitle: quizMap.get(a.quizId)?.title ?? "Deleted quiz",
            score: a.score,
            totalMarks: a.totalMarks,
            percentage: a.percentage,
            submittedAt: a.submittedAt,
          })),
          recommendedQuizzes,
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// study analytics for the logged-in user: hours spent on videos & quizzes
// ("kati ghanta padyo") broken down per day, plus streak and completion counts
export const getMyAnalytics = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.user?._id);
      const analytics = await buildStudyAnalytics(userId);
      res.status(200).json({ success: true, analytics });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// admin-only: study analytics for an arbitrary user ("kati padyo" + quiz results)
export const getUserStudyAnalytics = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      const user = await userModel.findById(userId).select("name email avatar");
      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }
      const [analytics, sessions, modeTotals] = await Promise.all([
        buildStudyAnalytics(String(user._id)),
        StudySessionModel.find({ userId: String(user._id) })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
        StudySessionModel.aggregate([
          { $match: { userId: String(user._id) } },
          {
            $group: {
              _id: "$mode",
              seconds: { $sum: "$durationSeconds" },
              count: { $sum: 1 },
            },
          },
        ]),
      ]);
      const byMode = new Map(modeTotals.map((m) => [m._id, m]));
      const selfStudy = {
        appSeconds: byMode.get("app")?.seconds ?? 0,
        manualSeconds: byMode.get("manual")?.seconds ?? 0,
        sessions: modeTotals.reduce((n, m) => n + m.count, 0),
      };
      res.status(200).json({
        success: true,
        user: { _id: user._id, name: user.name, email: user.email },
        analytics,
        // self-study: stopwatch ("with Super100") vs manual ("without")
        selfStudy,
        sessions,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
