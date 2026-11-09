import StudyActivityModel from "../models/studyActivity.model";
import AttemptModel from "../models/attempt.model";
import CourseProgressModel from "../models/progress.model";
import CourseModel from "../models/course.model";
import QuizModel from "../models/quiz.model";

export const todayKey = (): string => new Date().toISOString().slice(0, 10);

// increment a per-(user, day) study bucket (today unless a date is given).
// Supports quiz, video and self-study time.
export const recordStudyActivity = async (
  userId: string,
  delta: { quizSeconds?: number; videoSeconds?: number; selfStudySeconds?: number },
  date: string = todayKey()
): Promise<void> => {
  const quizSeconds = Math.max(0, Math.round(delta.quizSeconds ?? 0));
  const videoSeconds = Math.max(0, Math.round(delta.videoSeconds ?? 0));
  const selfStudySeconds = Math.max(0, Math.round(delta.selfStudySeconds ?? 0));

  if (quizSeconds === 0 && videoSeconds === 0 && selfStudySeconds === 0) return;

  await StudyActivityModel.updateOne(
    { userId, date },
    { $inc: { quizSeconds, videoSeconds, selfStudySeconds } },
    { upsert: true }
  );
};

// last N days (most recent first) including empty days as zeros
export const recentDailyStudy = async (
  userId: string,
  days: number
): Promise<
  Array<{
    date: string;
    quizSeconds: number;
    videoSeconds: number;
    selfStudySeconds: number;
    totalSeconds: number;
  }>
> => {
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
    const quizSeconds = row?.quizSeconds ?? 0;
    const videoSeconds = row?.videoSeconds ?? 0;
    const selfStudySeconds = row?.selfStudySeconds ?? 0;
    return {
      date,
      quizSeconds,
      videoSeconds,
      selfStudySeconds,
      totalSeconds: quizSeconds + videoSeconds + selfStudySeconds,
    };
  });
};

// consecutive days with any recorded study activity, counting back from today
export const computeStudyStreak = async (userId: string): Promise<number> => {
  const rows = await StudyActivityModel.find({
    userId,
    $or: [
      { quizSeconds: { $gt: 0 } },
      { videoSeconds: { $gt: 0 } },
      { selfStudySeconds: { $gt: 0 } },
    ],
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
  selfStudySeconds: number;
  totalSeconds: number;
}> => {
  const rows = await StudyActivityModel.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        quizSeconds: { $sum: "$quizSeconds" },
        videoSeconds: { $sum: "$videoSeconds" },
        selfStudySeconds: { $sum: "$selfStudySeconds" },
      },
    },
  ]);

  const row = rows[0];
  const quizSeconds = row?.quizSeconds ?? 0;
  const videoSeconds = row?.videoSeconds ?? 0;
  const selfStudySeconds = row?.selfStudySeconds ?? 0;
  return {
    quizSeconds,
    videoSeconds,
    selfStudySeconds,
    totalSeconds: quizSeconds + videoSeconds + selfStudySeconds,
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

// quiz performance grouped by quiz type (Weekly / Course / Mock), plus "Other"
// for quizzes created before the type field was introduced (defaults to "Mock")
export const quizPerformanceByType = async (userId: string): Promise<
  Array<{
    type: string;
    attempts: number;
    averagePercentage: number;
    bestPercentage: number;
  }>
> => {
  const completed = await AttemptModel.find({
    userId,
    status: "completed",
  }).select("quizId percentage");

  const quizIds = [...new Set(completed.map((a) => a.quizId))];
  const quizzes = await QuizModel.find({ _id: { $in: quizIds } }).select(
    "type"
  );
  const typeByQuiz = new Map(quizzes.map((q) => [String(q._id), q.type]));

  const buckets = new Map<string, { attempts: number; sum: number; best: number }>();
  for (const attempt of completed) {
    const type = typeByQuiz.get(String(attempt.quizId)) ?? "Mock";
    const bucket = buckets.get(type) ?? { attempts: 0, sum: 0, best: 0 };
    bucket.attempts += 1;
    bucket.sum += attempt.percentage ?? 0;
    bucket.best = Math.max(bucket.best, attempt.percentage ?? 0);
    buckets.set(type, bucket);
  }

  return ["Quiz", "Exam", "Weekly", "Course", "Mock"]
    .map((type) => {
      const bucket = buckets.get(type);
      return {
        type,
        attempts: bucket?.attempts ?? 0,
        averagePercentage:
          bucket && bucket.attempts > 0
            ? Math.round((bucket.sum / bucket.attempts) * 100) / 100
            : 0,
        bestPercentage: bucket?.best ?? 0,
      };
    })
    .filter((row) => row.attempts > 0);
};

// how long a user has studied in each course, plus lecture-progress summaries
export const courseStudyBreakdown = async (userId: string): Promise<
  Array<{
    courseId: string;
    courseName: string;
    watchedSeconds: number;
    watchedHours: number;
    lecturesCompleted: number;
    totalLectures: number;
    percentage: number;
  }>
> => {
  const progressDocs = await CourseProgressModel.find({ userId }).lean();

  const courseIds = progressDocs.map((doc) => doc.courseId);
  const courses = await CourseModel.find({ _id: { $in: courseIds } }).select(
    "name courseData"
  );
  const courseMap = new Map(courses.map((c: any) => [String(c._id), c]));

  return progressDocs
    .map((doc) => {
      let watchedSeconds = 0;
      let lecturesCompleted = 0;
      for (const lecture of doc.lectures ?? []) {
        watchedSeconds += lecture.watchedSeconds ?? 0;
        if (lecture.completed) lecturesCompleted += 1;
      }
      const dbCourse: any = courseMap.get(String(doc.courseId));
      const total = Array.isArray(dbCourse?.courseData)
        ? dbCourse.courseData.length
        : 0;
      return {
        courseId: doc.courseId,
        courseName: dbCourse?.name ?? "Deleted course",
        watchedSeconds,
        watchedHours: Math.round((watchedSeconds / 3600) * 100) / 100,
        lecturesCompleted,
        totalLectures: total,
        percentage:
          total > 0 ? Math.round((lecturesCompleted / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.watchedSeconds - a.watchedSeconds);
};

// full per-user study analytics, shared by the user's own dashboard and the
// admin's per-user detail view
export const buildStudyAnalytics = async (userId: string) => {
  const [totals, daily, streakDays, counts, quizRows, quizByType, courseStudy] =
    await Promise.all([
      lifetimeStudyTotals(userId),
      recentDailyStudy(userId, 7),
      computeStudyStreak(userId),
      studyCounts(userId),
      AttemptModel.aggregate([
        { $match: { userId, status: "completed" } },
        {
          $group: {
            _id: null,
            avgPercentage: { $avg: "$percentage" },
            bestPercentage: { $max: "$percentage" },
          },
        },
      ]),
      quizPerformanceByType(userId),
      courseStudyBreakdown(userId),
    ]);

  const quizStats = quizRows[0] ?? {};

  return {
    totals: {
      quizSeconds: totals.quizSeconds,
      videoSeconds: totals.videoSeconds,
      selfStudySeconds: totals.selfStudySeconds,
      totalSeconds: totals.totalSeconds,
      quizHours: Math.round((totals.quizSeconds / 3600) * 100) / 100,
      videoHours: Math.round((totals.videoSeconds / 3600) * 100) / 100,
      selfStudyHours: Math.round((totals.selfStudySeconds / 3600) * 100) / 100,
      totalHours: Math.round((totals.totalSeconds / 3600) * 100) / 100,
    },
    counts,
    quiz: {
      averagePercentage: Math.round((quizStats.avgPercentage ?? 0) * 100) / 100,
      bestPercentage: Math.round((quizStats.bestPercentage ?? 0) * 100) / 100,
    },
    quizByType,
    courseStudy,
    streakDays,
    daily,
  };
};