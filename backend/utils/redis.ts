import { Redis } from 'ioredis';
import { instrumentRedisCommands } from './performanceDiagnostics';
require('dotenv').config();

const redisClient = () => {
    if (process.env.REDIS_URL) {
        console.log(`Redis connected`);
        return process.env.REDIS_URL;
    }
    throw new Error('Redis connection failed');
};

const readBoundedInt = (name: string, fallback: number, min: number, max: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    console.warn(`${name} must be an integer between ${min} and ${max}; using ${fallback}`);
    return fallback;
  }
  return value;
};

export const redis = new Redis(redisClient(), {
  connectTimeout: readBoundedInt('REDIS_CONNECT_TIMEOUT_MS', 5_000, 500, 60_000),
  // One retry keeps security limiters fail-closed instead of queueing requests
  // behind a dead Redis for a long time.
  commandTimeout: readBoundedInt('REDIS_COMMAND_TIMEOUT_MS', 5_000, 500, 60_000),
  maxRetriesPerRequest: readBoundedInt('REDIS_MAX_RETRIES_PER_REQUEST', 1, 0, 20),
  enableReadyCheck: true,
  retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
});

let lastErrorLogAt = 0;
const logRedisError = (error: unknown) => {
  const now = Date.now();
  if (now - lastErrorLogAt < 10_000) return;
  lastErrorLogAt = now;
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Redis error: ${message}`);
};

redis.on('error', logRedisError);
redis.on('reconnecting', (delay: number) => {
  console.error(`Redis reconnecting in ${delay}ms`);
});
redis.on('end', () => {
  console.error('Redis connection closed');
});

instrumentRedisCommands(redis);
