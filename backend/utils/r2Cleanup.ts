import { randomUUID } from "crypto";
import { redis } from "./redis";
import {
  abortR2MultipartUpload,
  listR2MultipartUploads,
} from "../services/r2Storage.service";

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

const cleanupIntervalMs = readBoundedInt(
  "R2_CLEANUP_INTERVAL_MS",
  6 * 60 * 60 * 1000,
  60 * 1000,
  24 * 60 * 60 * 1000
);
const multipartMaxAgeMs = readBoundedInt(
  "R2_MULTIPART_MAX_AGE_MS",
  24 * 60 * 60 * 1000,
  60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000
);
const lockTtlMs = readBoundedInt(
  "R2_CLEANUP_LOCK_TTL_MS",
  10 * 60 * 1000,
  30 * 1000,
  60 * 60 * 1000
);
const cleanupLockKey = "super100:r2:multipart-cleanup:v1";

export type R2CleanupResult = {
  skipped: boolean;
  scanned: number;
  aborted: number;
  failed: number;
};

const releaseLock = async (token: string): Promise<void> => {
  try {
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      cleanupLockKey,
      token
    );
  } catch {
    // The TTL releases the lock if this fails.
  }
};

const acquireLock = async (): Promise<string | null> => {
  const token = randomUUID();
  const result = await redis.set(cleanupLockKey, token, "PX", lockTtlMs, "NX");
  return result === "OK" ? token : null;
};

export const cleanupExpiredR2MultipartUploads = async (
  now: number = Date.now()
): Promise<R2CleanupResult> => {
  const result: R2CleanupResult = {
    skipped: false,
    scanned: 0,
    aborted: 0,
    failed: 0,
  };

  let token: string | null = null;
  try {
    token = await acquireLock();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`R2 multipart cleanup lock failed: ${message}`);
    result.skipped = true;
    return result;
  }
  if (!token) {
    result.skipped = true;
    return result;
  }

  try {
    const uploads = await listR2MultipartUploads();
    result.scanned = uploads.length;
    for (const upload of uploads) {
      if (!upload.initiated) continue;
      if (now - upload.initiated.getTime() < multipartMaxAgeMs) continue;
      try {
        await abortR2MultipartUpload(upload.key, upload.uploadId);
        result.aborted += 1;
      } catch (error) {
        result.failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        console.error(
          `R2 multipart abort failed for one upload (${message})`
        );
      }
    }
    if (result.aborted || result.failed) {
      console.log(
        `R2 multipart cleanup: scanned=${result.scanned} aborted=${result.aborted} failed=${result.failed}`
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`R2 multipart cleanup skipped: ${message}`);
  } finally {
    await releaseLock(token);
  }

  return result;
};

export const startR2MultipartCleanup = (): (() => void) => {
  if (process.env.R2_CLEANUP_ENABLED?.trim().toLowerCase() === "false") {
    return () => undefined;
  }
  const timer = setInterval(() => {
    void cleanupExpiredR2MultipartUploads();
  }, cleanupIntervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
};
