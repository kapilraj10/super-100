import http from "http";
import connectDB from "./utils/db";
import { getIO, initSocketServer } from "./socketServer";
import { app } from "./app";
import cluster, { Worker } from "cluster";
import os from "os";
import mongoose from "mongoose";
import { redis } from "./utils/redis";
import {
  beginShutdown,
  isShuttingDown,
  withTimeout,
} from "./utils/lifecycle";
import { startR2MultipartCleanup } from "./utils/r2Cleanup";
require("dotenv").config();

const DEFAULT_WEB_CONCURRENCY = 2;
const MAX_WEB_CONCURRENCY = 64;
const MAX_RESPAWN_DELAY_MS = 30_000;
const STABLE_WORKER_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = (() => {
  const value = Number(process.env.SHUTDOWN_TIMEOUT_MS);
  return Number.isFinite(value) && value >= 1_000 && value <= 120_000
    ? value
    : 30_000;
})();

const readBoundedInt = (name: string, fallback: number, min: number, max: number): number => {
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

const availableParallelism = (): number => {
  try {
    return typeof os.availableParallelism === "function"
      ? os.availableParallelism()
      : os.cpus().length;
  } catch {
    return os.cpus().length;
  }
};

const resolvedWorkerCount = (): number => {
  const fallback = Math.max(1, Math.min(DEFAULT_WEB_CONCURRENCY, availableParallelism()));
  return readBoundedInt("WEB_CONCURRENCY", fallback, 1, MAX_WEB_CONCURRENCY);
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const requestTimeoutMs = readBoundedInt(
  "HTTP_REQUEST_TIMEOUT_MS",
  60 * 60 * 1000,
  5_000,
  24 * 60 * 60 * 1000
);
const keepAliveTimeoutMs = readBoundedInt(
  "HTTP_KEEP_ALIVE_TIMEOUT_MS",
  65_000,
  1_000,
  10 * 60 * 1000
);
// headersTimeout must stay above keepAliveTimeout or Node can close a socket
// while a proxy is still reusing it.
const headersTimeoutMs = readBoundedInt(
  "HTTP_HEADERS_TIMEOUT_MS",
  Math.max(66_000, keepAliveTimeoutMs + 1_000),
  1_000,
  10 * 60 * 1000
);
const maxConnections = readBoundedInt("MAX_CONNECTIONS", 0, 0, 1_000_000);

const closeRedis = async (): Promise<void> => {
  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  }
};

const closeMongo = async (): Promise<void> => {
  try {
    await mongoose.disconnect();
  } catch {
    // best effort during shutdown
  }
};

// --- worker lifecycle -------------------------------------------------------

const workerShutdown = async (server: http.Server, exitCode: number): Promise<void> => {
  if (isShuttingDown()) return;
  beginShutdown();
  console.log(`Worker ${process.pid} draining`);

  const io = getIO();
  const finish = async () => {
    if (io) {
      try {
        io.close();
      } catch {
        // ignore
      }
    }
    await Promise.all([closeMongo(), closeRedis()]);
    process.exit(exitCode);
  };

  const forced = new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      console.error(`Worker ${process.pid} shutdown timed out; forcing exit`);
      server.closeAllConnections?.();
      resolve();
    }, SHUTDOWN_TIMEOUT_MS);
    timer.unref?.();
  });

  const graceful = new Promise<void>((resolve) => {
    server.close(() => resolve());
    // Disconnect Socket.IO clients early; otherwise long-lived WebSockets keep
    // the HTTP server open until the forced-close timer.
    if (io) {
      try {
        io.close();
      } catch {
        // ignore
      }
    }
    // keep-alive and idle sockets would otherwise hold close() open
    server.closeIdleConnections?.();
    setTimeout(() => server.closeAllConnections?.(), Math.min(SHUTDOWN_TIMEOUT_MS, 10_000)).unref?.();
  });

  await Promise.race([graceful, forced]);
  try {
    await withTimeout(finish(), 5_000);
  } finally {
    // Even if a close step hangs, the worker must exit; Docker/LB will start a
    // replacement and the primary will reap it.
    process.exit(exitCode);
  }
};

const startWorker = (): void => {
  const server = http.createServer(app);

  // Timeouts are deliberately proxy-aware. Node must keep idle sockets alive
  // longer than Cloudflare does, and headersTimeout must exceed keepAliveTimeout.
  server.requestTimeout = requestTimeoutMs;
  server.keepAliveTimeout = keepAliveTimeoutMs;
  server.headersTimeout = headersTimeoutMs;
  if (maxConnections > 0) server.maxConnections = maxConnections;

  const shutdown = (code: number) => {
    void workerShutdown(server, code);
  };

  process.on("SIGTERM", () => shutdown(0));
  process.on("SIGINT", () => shutdown(0));
  process.on("uncaughtException", (error) => {
    console.error("Uncaught Exception:", error);
    shutdown(1);
  });
  process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection at:", promise, "reason:", reason);
    shutdown(1);
  });

  try {
    initSocketServer(server);

    server.on("error", (error) => {
      console.error("HTTP listener error", { code: (error as NodeJS.ErrnoException).code });
      shutdown(1);
    });

    server.listen(process.env.PORT, () => {
      console.log(
        `Worker ${process.pid} started - Server is connected with port ${process.env.PORT}`
      );
      connectDB().catch((err) => {
        console.error("Database connection error:", err);
      });
    });
  } catch (error) {
    console.error("Server initialization error:", error);
    process.exit(1);
  }
};

// --- cluster primary lifecycle ---------------------------------------------

if (cluster.isPrimary) {
  connectDB().catch((err) => {
    console.error("Database connection error (jobs):", err);
  });

  const workerCount = resolvedWorkerCount();
  const workerStartedAt = new Map<number, number>();
  let respawnDelay = 1_000;
  let shuttingDownPrimary = false;

  const fork = () => {
    const worker = cluster.fork();
    workerStartedAt.set(worker.id, Date.now());
  };

  for (let index = 0; index < workerCount; index += 1) fork();
  console.log(`Primary ${process.pid} started ${workerCount} worker(s)`);
  // One Redis-locked cleaner across all instances; safe with multiple replicas.
  startR2MultipartCleanup();

  const primaryShutdown = async (exitCode: number): Promise<void> => {
    if (shuttingDownPrimary) return;
    shuttingDownPrimary = true;
    beginShutdown();
    console.log(`Primary ${process.pid} shutting down`);

    const workers = Object.values(cluster.workers ?? {}).filter(
      (worker): worker is Worker => Boolean(worker)
    );
    for (const worker of workers) worker.process.kill("SIGTERM");

    const deadline = Date.now() + SHUTDOWN_TIMEOUT_MS;
    while (
      Object.values(cluster.workers ?? {}).some(
        (worker) => worker && !worker.isDead()
      ) &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    for (const worker of Object.values(cluster.workers ?? {})) {
      if (worker && !worker.isDead()) worker.process.kill("SIGKILL");
    }

    try {
      await withTimeout(
        Promise.all([closeMongo(), closeRedis()]).then(() => undefined),
        5_000
      );
    } finally {
      process.exit(exitCode);
    }
  };

  process.on("SIGTERM", () => void primaryShutdown(0));
  process.on("SIGINT", () => void primaryShutdown(0));
  process.on("uncaughtException", (error) => {
    console.error("Uncaught Exception (primary):", error);
    void primaryShutdown(1);
  });
  process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection (primary) at:", promise, "reason:", reason);
    void primaryShutdown(1);
  });

  cluster.on("exit", (worker, code, signal) => {
    const startedAt = workerStartedAt.get(worker.id) ?? 0;
    workerStartedAt.delete(worker.id);

    if (startedAt && Date.now() - startedAt > STABLE_WORKER_MS) {
      respawnDelay = 1_000;
    }

    if (shuttingDownPrimary || isShuttingDown()) {
      console.log(`Worker ${worker.process.pid} exited during shutdown`);
      return;
    }

    const delay = respawnDelay;
    respawnDelay = clamp(respawnDelay * 2, 1_000, MAX_RESPAWN_DELAY_MS);
    console.log(
      `Worker ${worker.process.pid} died (code ${code}, signal ${signal}); respawning in ${delay}ms`
    );
    const timer = setTimeout(fork, delay);
    timer.unref?.();
  });
} else {
  startWorker();
}
