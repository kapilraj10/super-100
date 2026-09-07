import StudyActivityModel from "../models/studyActivity.model";
import AttemptModel from "../models/attempt.model";
import CourseProgressModel from "../models/progress.model";

export const todayKey = (): string => new Date().toISOString().slice(0, 10);

// increment today's per-(user, day) study bucket. Supports both quiz and video.
export const recordStudyActivity = async (
  userId: string,
  delta: { quizSeconds?: number; videoSeconds?: number }
): Promise<void> => {
  const quizSeconds = Math.max(0, Math.round(delta.quizSeconds ?? 0));
  const videoSeconds = Math.max(0, Math.round(delta.videoSeconds ?? 0));

  if (quizSeconds === 0 && videoSeconds === 0) return;

  await StudyActivityModel.updateOne(
    { userId, date: todayKey() },
    { $inc: { quizSeconds, videoSeconds } },
    { upsert: true }
  );
};

// last N days (most recent first) including empty days as zeros
export const recentDailyStudy = async (
  userId: string,
  days: number
): Promise<Array<{ date: string; quizSeconds: number; videoSeconds: number }>> => {
  const keys: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() - i);
    keys.push(d.toISOString().slice(0, 10));
  }

  const rows = await StudyActivityModel.find({
    userId,
    date: { $in: keys },
  }).lean();

  const byDate = new Map(rows.map((r) => [r.date, r]));

  return keys.map((date) => {
    const row = byDate.get(date);
    return {
      date,
      quizSeconds: row?.quizSeconds ?? 0,
      videoSeconds: row?.videoSeconds ?? 0,
    };
  });
};

// consecutive days with any recorded study activity, counting back from today
export const computeStudyStreak = async (userId: string): Promise<number> => {
  const rows = await StudyActivityModel.find({
    userId,
    $or: [{ quizSeconds: { $gt: 0 } }, { videoSeconds: { $gt: 0 } }],
  })
    .select("date")
    .lean();

  const activeDays = new Set(rows.map((r) => r.date));

  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 366; i++) {
    if (i === 0 && !activeDays.has(cursor.toISOString().slice(0, 10))) {
      // today not studied yet — allow the streak to start from yesterday
      cursor.setUTCDate(cursor.getUTCDate() - 1);
      i = 1;
      continue;
    }
    if (activeDays.has(cursor.toISOString().slice(0, 10))) {
      streak++;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else {
      break;
    }
  }
  return streak;
};

// aggregate lifetime totals from the study activity buckets
export const lifetimeStudyTotals = async (userId: string): Promise<{
  quizSeconds: number;
  videoSeconds: number;
  totalSeconds: number;
}> => {
  const rows = await StudyActivityModel.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        quizSeconds: { $sum: "$quizSeconds" },
        videoSeconds: { $sum: "$videoSeconds" },
      },
    },
  ]);

  const row = rows[0];
  const quizSeconds = row?.quizSeconds ?? 0;
  const videoSeconds = row?.videoSeconds ?? 0;
  return {
    quizSeconds,
    videoSeconds,
    totalSeconds: quizSeconds + videoSeconds,
  };
};

// count completed quizzes and completed lectures
export const studyCounts = async (userId: string): Promise<{
  quizzesTaken: number;
  lecturesCompleted: number;
  coursesStarted: number;
}> => {
  const [quizzesTaken, progressDocs] = await Promise.all([
    AttemptModel.countDocuments({ userId, status: "completed" }),
    CourseProgressModel.find({ userId }).select("lectures").lean(),
  ]);

  let lecturesCompleted = 0;
  for (const doc of progressDocs) {
    lecturesCompleted += (doc.lectures ?? []).filter((l) => l.completed).length;
  }

  return {
    quizzesTaken,
    lecturesCompleted,
    coursesStarted: progressDocs.length,
  };
};