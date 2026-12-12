import mongoose from 'mongoose';
import { installMongoosePerformanceInstrumentation } from './performanceDiagnostics';
require('dotenv').config();

const readBoundedInt = (
  name: string,
  fallback: number,
  min: number,
  max: number
): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    console.warn(`${name} must be an integer between ${min} and ${max}; using ${fallback}`);
    return fallback;
  }
  return value;
};

const readBoolean = (name: string, fallback: boolean): boolean => {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === undefined || raw === '') return fallback;
  if (['1', 'true', 'yes', 'on'].includes(raw)) return true;
  if (['0', 'false', 'no', 'off'].includes(raw)) return false;
  console.warn(`${name} must be a boolean; using ${fallback}`);
  return fallback;
};

// Budget: maxPoolSize x workers x instances must stay below the MongoDB
// connection limit. Keep the default conservative; scale with instances.
export const mongoPoolConfig = {
  maxPoolSize: readBoundedInt('MONGO_MAX_POOL_SIZE', 30, 1, 500),
  minPoolSize: readBoundedInt('MONGO_MIN_POOL_SIZE', 2, 0, 500),
  waitQueueTimeoutMS: readBoundedInt('MONGO_WAIT_QUEUE_TIMEOUT_MS', 5_000, 500, 60_000),
  serverSelectionTimeoutMS: readBoundedInt(
    'MONGO_SERVER_SELECTION_TIMEOUT_MS',
    10_000,
    1_000,
    120_000
  ),
  socketTimeoutMS: readBoundedInt('MONGO_SOCKET_TIMEOUT_MS', 45_000, 0, 600_000),
  connectTimeoutMS: readBoundedInt('MONGO_CONNECT_TIMEOUT_MS', 10_000, 1_000, 120_000),
  // Safe default is true. Disable after indexes have been built by a migration
  // in multi-worker/multi-instance deployments to avoid duplicate index builds.
  autoIndex: readBoolean('MONGO_AUTO_INDEX', true),
};

const connectRetryMs = readBoundedInt('MONGO_CONNECT_RETRY_MS', 5_000, 500, 60_000);

if (mongoPoolConfig.minPoolSize > mongoPoolConfig.maxPoolSize) {
  mongoPoolConfig.minPoolSize = mongoPoolConfig.maxPoolSize;
}

const dbUrl: string = process.env.DB_URL || '';

const connectDB = async (): Promise<void> => {
  installMongoosePerformanceInstrumentation();
  if (!dbUrl) {
    console.error('DB_URL is not configured; retrying in', connectRetryMs, 'ms');
    setTimeout(connectDB, connectRetryMs);
    return;
  }

  try {
    const data = await mongoose.connect(dbUrl, mongoPoolConfig);
    console.log(`Database connected with ${data.connection.host}`);
  } catch (error: any) {
    console.error('Database connection failed:', error?.message ?? error);
    setTimeout(connectDB, connectRetryMs);
  }
};

export default connectDB;
