import cluster from "cluster";
import cron from "node-cron";
import { createHash, randomUUID } from "crypto";
import { redis } from "./redis";

const readBoundedInt = (
  name: string,
  fallback: number,
  min: number,
  max: number
): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    console.warn(
      `${name} must be an integer between ${min} and ${max}; using ${fallback}`
    );
    return fallback;
  }
  return value;
};

const lockTtlMs = readBoundedInt(
  "CRON_LOCK_TTL_MS",
  30 * 60 * 1000,
  10_000,
  24 * 60 * 60 * 1000
);
const lockPrefix = "super100:cron:v1:";

const jobLockKey = (expression: string, job: () => Promise<void> | void): string =>
  `${lockPrefix}${createHash("sha1")
    .update(`${expression}:${job.toString()}`)
    .digest("hex")}`;

const releaseLock = async (key: string, token: string): Promise<void> => {
  try {
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      key,
      token
    );
  } catch {
    // The TTL releases the lock if this fails.
  }
};

// Runs a cron job only when this instance wins the Redis lock, so multiple
// containers/instances (or a restarted primary) never execute it twice.
export const runCronJobWithLock = async (
  expression: string,
  job: () => Promise<void> | void
): Promise<boolean> => {
  const key = jobLockKey(expression, job);
  const token = randomUUID();
  let acquired = false;
  try {
    const result = await redis.set(key, token, "PX", lockTtlMs, "NX");
    acquired = result === "OK";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Cron lock acquisition failed (${message}); skipping run`);
    return false;
  }
  if (!acquired) return false;

  try {
    await job();
    return true;
  } catch (error) {
    console.error("Cron job failed:", error);
    return false;
  } finally {
    await releaseLock(key, token);
  }
};

// server.ts forks one HTTP worker per CPU and every process loads the app,
// so a plain cron.schedule() at import time would run once per process:
// duplicate reminders from the workers, and "buffering timed out" errors from
// the primary when it has no DB connection. Jobs therefore run only in the
// primary process (which connects to MongoDB for them; see server.ts), and the
// Redis lock covers multiple deployed instances.
export const scheduleJob = (expression: string, job: () => Promise<void> | void) => {
  if (!cluster.isPrimary) return undefined;
  return cron.schedule(expression, () => {
    void runCronJobWithLock(expression, job);
  });
};
