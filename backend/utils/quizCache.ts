import { redis } from "./redis";
import { invalidateLeaderboardCache } from "../services/leaderboard.service";

// Student-facing quiz reads are cached in Redis for 4 hours: the first request
// loads from MongoDB and stores the response, everything after that within the
// window is served from Redis.
//
// Every key embeds a version number. Any admin change (create / edit / delete /
// bulk import) bumps the version, so all cached quiz data is dropped at once
// and students never see a stale quiz for up to 4 hours.

export const QUIZ_CACHE_TTL_SECONDS = 4 * 60 * 60;
const VERSION_KEY = "quiz:cache:version";

const currentVersion = async () => (await redis.get(VERSION_KEY)) || "0";

// returns the cached value, or runs `load`, caches its result and returns it.
// Redis being down never breaks the endpoint — it just falls back to MongoDB.
export const cachedQuizData = async <T>(
  key: string,
  load: () => Promise<T>,
): Promise<T> => {
  let fullKey: string | null = null;
  try {
    fullKey = `quiz:cache:v${await currentVersion()}:${key}`;
    const hit = await redis.get(fullKey);
    if (hit) return JSON.parse(hit) as T;
  } catch {
    fullKey = null;
  }

  const value = await load();

  // don't cache "not found" so a quiz created/activated later shows up
  if (fullKey && value !== null && value !== undefined) {
    redis
      .set(fullKey, JSON.stringify(value), "EX", QUIZ_CACHE_TTL_SECONDS)
      .catch(() => {});
  }
  return value;
};

// call after any write to quizzes; old-version keys expire on their own TTL
export const invalidateQuizCache = async () => {
  try {
    await redis.incr(VERSION_KEY);
  } catch {
    // cache stays until TTL — acceptable if Redis is briefly unavailable
  }
  // category leaderboards depend on which quizzes exist / their category
  await invalidateLeaderboardCache();
};
