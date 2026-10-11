import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import StudySessionModel from "../models/studySession.model";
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
