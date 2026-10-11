import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import StudySessionModel from "../models/studySession.model";
import StudyActivityModel from "../models/studyActivity.model";
import userModel from "../models/user.model";
import { recordStudyActivity, todayKey } from "../services/study.service";

const MIN_SESSION_SECONDS = 60;
const MAX_SESSION_SECONDS = 16 * 60 * 60;
const MANUAL_BACKDATE_DAYS = 7;
// clock drift between phone and server when checking a timed session
const TIMER_SLACK_SECONDS = 5 * 60;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const daysAgoKey = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

interface LogStudySessionBody {
  mode?: "app" | "manual";
  durationSeconds?: number;
  subject?: string;
  note?: string;
  date?: string;
  startedAt?: string;
}

// save a self-study session — "learn with Super100" (stopwatch) or
// "learn without Super100" (entered by hand) — and add it to study time
export const logStudySession = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.user?._id);
      const { mode, subject, note, date, startedAt } =
        req.body as LogStudySessionBody;
      const durationSeconds = Math.round(Number(req.body?.durationSeconds));

      if (mode !== "app" && mode !== "manual") {
        return next(new ErrorHandler("Invalid study mode", 400));
      }
      if (!Number.isFinite(durationSeconds) || durationSeconds < MIN_SESSION_SECONDS) {
        return next(new ErrorHandler("Study time must be at least 1 minute", 400));
      }
      if (durationSeconds > MAX_SESSION_SECONDS) {
        return next(new ErrorHandler("Study time can be at most 16 hours", 400));
      }

      let sessionDate = todayKey();
      let started: Date | undefined;
      let ended: Date | undefined;

      if (mode === "manual") {
        if (date) {
          if (!DATE_KEY.test(date)) {
            return next(new ErrorHandler("Invalid date", 400));
          }
          // allow tomorrow's key too: the phone's local date can be ahead of UTC
          if (date > daysAgoKey(-1) || date < daysAgoKey(MANUAL_BACKDATE_DAYS)) {
            return next(
              new ErrorHandler(
                `You can add study time for the last ${MANUAL_BACKDATE_DAYS} days only`,
                400
              )
            );
          }
          sessionDate = date;
        }
      } else {
        started = startedAt ? new Date(startedAt) : undefined;
        ended = new Date();
        if (!started || Number.isNaN(started.getTime())) {
          return next(new ErrorHandler("Invalid timer start time", 400));
        }
        const wallSeconds = (ended.getTime() - started.getTime()) / 1000;
        if (durationSeconds > wallSeconds + TIMER_SLACK_SECONDS) {
          return next(
            new ErrorHandler("Timed study is longer than the timer ran", 400)
          );
        }
      }

      const session = await StudySessionModel.create({
        userId,
        mode,
        subject: (subject ?? "").trim().slice(0, 80),
        note: (note ?? "").trim().slice(0, 300),
        durationSeconds,
        date: sessionDate,
        startedAt: started,
        endedAt: ended,
      });

      await recordStudyActivity(
        userId,
        { selfStudySeconds: durationSeconds },
        sessionDate
      );

      res.status(201).json({ success: true, session });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// recent self-study sessions for the logged-in user
export const getMyStudySessions = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sessions = await StudySessionModel.find({
        userId: String(req.user?._id),
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
      res.status(200).json({ success: true, sessions });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// ---------------------------------------------------------------------------
// Admin monitoring
// ---------------------------------------------------------------------------

const RANGE_DAYS: Record<string, number | null> = {
  today: 1,
  "7": 7,
  "30": 30,
  all: null,
};

const hours = (seconds: number) => Math.round((seconds / 3600) * 100) / 100;

// every student's study time for a range (today / 7 / 30 days / all time),
// split into video, quiz, stopwatch and manual time, plus totals and a daily trend
export const getStudyOverview = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = String(req.query.range ?? "7");
      if (!(range in RANGE_DAYS)) {
        return next(new ErrorHandler("Invalid range", 400));
      }
      const days = RANGE_DAYS[range];
      const fromKey = days ? daysAgoKey(days - 1) : null;
      const dateMatch = fromKey ? { date: { $gte: fromKey } } : {};

      const [students, activityRows, sessionRows, dailyRows] = await Promise.all([
        userModel
          .find({ role: { $ne: "admin" } })
          .select("name email avatar createdAt")
          .lean(),
        StudyActivityModel.aggregate([
          { $match: dateMatch },
          {
            $group: {
              _id: "$userId",
              quizSeconds: { $sum: "$quizSeconds" },
              videoSeconds: { $sum: "$videoSeconds" },
              selfStudySeconds: { $sum: { $ifNull: ["$selfStudySeconds", 0] } },
              activeDays: {
                $sum: {
                  $cond: [
                    {
                      $gt: [
                        {
                          $add: [
                            "$quizSeconds",
                            "$videoSeconds",
                            { $ifNull: ["$selfStudySeconds", 0] },
                          ],
                        },
                        0,
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              lastActive: { $max: "$date" },
            },
          },
        ]),
        StudySessionModel.aggregate([
          { $match: dateMatch },
          {
            $group: {
              _id: "$userId",
              appSeconds: {
                $sum: { $cond: [{ $eq: ["$mode", "app"] }, "$durationSeconds", 0] },
              },
              manualSeconds: {
                $sum: { $cond: [{ $eq: ["$mode", "manual"] }, "$durationSeconds", 0] },
              },
              sessions: { $sum: 1 },
            },
          },
        ]),
        StudyActivityModel.aggregate([
          { $match: fromKey ? dateMatch : { date: { $gte: daysAgoKey(29) } } },
          {
            $group: {
              _id: "$date",
              quizSeconds: { $sum: "$quizSeconds" },
              videoSeconds: { $sum: "$videoSeconds" },
              selfStudySeconds: { $sum: { $ifNull: ["$selfStudySeconds", 0] } },
              students: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]),
      ]);

      const activityBy = new Map(activityRows.map((r) => [String(r._id), r]));
      const sessionBy = new Map(sessionRows.map((r) => [String(r._id), r]));

      const rows = students
        .map((s: any) => {
          const id = String(s._id);
          const a = activityBy.get(id);
          const ss = sessionBy.get(id);
          const quizSeconds = a?.quizSeconds ?? 0;
          const videoSeconds = a?.videoSeconds ?? 0;
          const selfStudySeconds = a?.selfStudySeconds ?? 0;
          const totalSeconds = quizSeconds + videoSeconds + selfStudySeconds;
          return {
            _id: id,
            name: s.name,
            email: s.email,
            avatar: s.avatar?.url ?? null,
            quizSeconds,
            videoSeconds,
            appSeconds: ss?.appSeconds ?? 0,
            manualSeconds: ss?.manualSeconds ?? 0,
            selfStudySeconds,
            totalSeconds,
            totalHours: hours(totalSeconds),
            sessions: ss?.sessions ?? 0,
            activeDays: a?.activeDays ?? 0,
            lastActive: a?.lastActive ?? null,
          };
        })
        .sort((x, y) => y.totalSeconds - x.totalSeconds);

      const sum = (key: "quizSeconds" | "videoSeconds" | "appSeconds" | "manualSeconds" | "totalSeconds") =>
        rows.reduce((acc, r) => acc + r[key], 0);

      res.status(200).json({
        success: true,
        range,
        summary: {
          totalStudents: rows.length,
          activeStudents: rows.filter((r) => r.totalSeconds > 0).length,
          totalSeconds: sum("totalSeconds"),
          videoSeconds: sum("videoSeconds"),
          quizSeconds: sum("quizSeconds"),
          appSeconds: sum("appSeconds"),
          manualSeconds: sum("manualSeconds"),
          averageSecondsPerActiveStudent: (() => {
            const active = rows.filter((r) => r.totalSeconds > 0).length;
            return active ? Math.round(sum("totalSeconds") / active) : 0;
          })(),
        },
        daily: dailyRows.map((d) => ({
          date: d._id,
          quizSeconds: d.quizSeconds,
          videoSeconds: d.videoSeconds,
          selfStudySeconds: d.selfStudySeconds,
          totalSeconds: d.quizSeconds + d.videoSeconds + d.selfStudySeconds,
          students: d.students,
        })),
        students: rows,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// all self-study sessions across students, newest first (admin feed)
export const getAllStudySessions = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const filter: Record<string, unknown> = {};
      if (req.query.userId) filter.userId = String(req.query.userId);
      if (req.query.mode === "app" || req.query.mode === "manual") {
        filter.mode = req.query.mode;
      }

      const [sessions, total] = await Promise.all([
        StudySessionModel.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        StudySessionModel.countDocuments(filter),
      ]);

      const users = await userModel
        .find({ _id: { $in: [...new Set(sessions.map((s) => s.userId))] } })
        .select("name email")
        .lean();
      const userBy = new Map(users.map((u: any) => [String(u._id), u]));

      res.status(200).json({
        success: true,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
        total,
        sessions: sessions.map((s) => {
          const u: any = userBy.get(s.userId);
          return {
            ...s,
            userName: u?.name ?? "Deleted user",
            userEmail: u?.email ?? "",
          };
        }),
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
