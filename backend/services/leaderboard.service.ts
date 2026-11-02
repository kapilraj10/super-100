import AttemptModel from "../models/attempt.model";
import QuizModel from "../models/quiz.model";
import userModel from "../models/user.model";
import { redis } from "../utils/redis";

// The ranked list is cached in Redis (per category) and rebuilt only when it
// changes: a submitted quiz attempt or a quiz edit bumps the version, which
// makes every cached leaderboard stale at once. The TTL is a safety net for
// things that don't bump it (e.g. a student renaming themselves).
const LEADERBOARD_TTL_SECONDS = 10 * 60;
const LEADERBOARD_VERSION_KEY = "leaderboard:cache:version";

export const invalidateLeaderboardCache = async () => {
  try {
    await redis.incr(LEADERBOARD_VERSION_KEY);
  } catch {
    // falls back to the TTL if Redis is briefly unavailable
  }
};

export interface LeaderboardEntry {
  rank?: number;
  userId: string;
  name: string;
  avatar?: { public_id: string; url: string };
  points: number;
  quizzesAttempted: number;
  accuracy: number;
}

// builds the global (or category-scoped) leaderboard.
// ranking rule: for each user we take their BEST score per quiz,
// sum those into "points", and sort descending.
export const computeLeaderboard = async (
  category?: string
): Promise<LeaderboardEntry[]> => {
  let key: string | null = null;
  try {
    const version = (await redis.get(LEADERBOARD_VERSION_KEY)) || "0";
    key = `leaderboard:cache:v${version}:${category || "__overall__"}`;
    const hit = await redis.get(key);
    if (hit) return JSON.parse(hit) as LeaderboardEntry[];
  } catch {
    key = null; // Redis down — compute from MongoDB
  }

  const ranked = await buildLeaderboard(category);

  if (key) {
    redis
      .set(key, JSON.stringify(ranked), "EX", LEADERBOARD_TTL_SECONDS)
      .catch(() => {});
  }
  return ranked;
};

const buildLeaderboard = async (
  category?: string
): Promise<LeaderboardEntry[]> => {
  const match: Record<string, unknown> = { status: "completed" };

  if (category) {
    const quizIds = await QuizModel.find({ category }).distinct("_id");
    match.quizId = { $in: quizIds.map(String) };
  }

  const [pointsRows, answerRows] = await Promise.all([
    AttemptModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: { user: "$userId", quiz: "$quizId" },
          bestScore: { $max: "$score" },
        },
      },
      {
        $group: {
          _id: "$_id.user",
          points: { $sum: "$bestScore" },
          quizzesAttempted: { $sum: 1 },
        },
      },
    ]),
    AttemptModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$userId",
          totalCorrect: { $sum: "$correctCount" },
          totalAnswered: {
            $sum: { $add: ["$correctCount", "$wrongCount", "$skippedCount"] },
          },
        },
      },
    ]),
  ]);

  const answersByUser = new Map(
    answerRows.map((row: any) => [
      String(row._id),
      { totalCorrect: row.totalCorrect || 0, totalAnswered: row.totalAnswered || 0 },
    ])
  );

  const entries: LeaderboardEntry[] = [];
  for (const row of pointsRows as any[]) {
    const userId = String(row._id);
    const answers = answersByUser.get(userId);
    const accuracy =
      answers && answers.totalAnswered > 0
        ? Math.round((answers.totalCorrect / answers.totalAnswered) * 10000) / 100
        : 0;

    entries.push({
      userId,
      name: "Unknown User",
      points: row.points || 0,
      quizzesAttempted: row.quizzesAttempted || 0,
      accuracy,
    });
  }

  // hydrate names/avatars
  const users = await userModel
    .find({ _id: { $in: entries.map((e) => e.userId) } })
    .select("name avatar");
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  for (const entry of entries) {
    const user = userMap.get(entry.userId);
    if (user) {
      entry.name = user.name;
      if (user.avatar?.url) entry.avatar = user.avatar;
    }
  }

  entries.sort((a, b) => b.points - a.points || b.accuracy - a.accuracy);

  return entries.map((entry, index) => ({ ...entry, rank: index + 1 }));
};
