import { AsyncLocalStorage } from "async_hooks";
import { Request, RequestHandler } from "express";
import axios, { InternalAxiosRequestConfig } from "axios";
import mongoose from "mongoose";
import { Redis } from "ioredis";
import { performance } from "perf_hooks";

type SpanCategory = "middleware" | "mongo" | "redis" | "external";

type SpanMetric = {
  count: number;
  totalMs: number;
  maxMs: number;
  failures: number;
};

type RequestDiagnostics = {
  startedAt: number;
  spans: Map<string, SpanMetric>;
};

export const performanceDiagnosticsEnabled =
  process.env.PERFORMANCE_DIAGNOSTICS?.trim().toLowerCase() === "true";

const requestDiagnostics = new AsyncLocalStorage<RequestDiagnostics>();
let mongooseInstrumentationInstalled = false;
let axiosInstrumentationInstalled = false;

const roundMilliseconds = (value: number): number =>
  Math.round(value * 100) / 100;

export const recordPerformanceSpan = (
  category: SpanCategory,
  name: string,
  durationMs: number,
  failed = false
): void => {
  if (!performanceDiagnosticsEnabled || !Number.isFinite(durationMs)) return;
  const context = requestDiagnostics.getStore();
  if (!context) return;

  const key = `${category}:${name}`;
  const metric = context.spans.get(key) ?? {
    count: 0,
    totalMs: 0,
    maxMs: 0,
    failures: 0,
  };
  metric.count += 1;
  metric.totalMs += durationMs;
  metric.maxMs = Math.max(metric.maxMs, durationMs);
  if (failed) metric.failures += 1;
  context.spans.set(key, metric);
};

export const performanceDiagnosticsMiddleware: RequestHandler = (
  req,
  res,
  next
) => {
  if (!performanceDiagnosticsEnabled) {
    next();
    return;
  }
  if (!(req.originalUrl === "/api/v1" || req.originalUrl.startsWith("/api/v1/"))) {
    next();
    return;
  }

  const context: RequestDiagnostics = {
    startedAt: performance.now(),
    spans: new Map(),
  };

  requestDiagnostics.run(context, () => {
    res.once("finish", () => {
      setImmediate(() => {
        const route = routeForDiagnostics(req);
        const spans = [...context.spans.entries()].map(([key, metric]) => {
          const separator = key.indexOf(":");
          return {
            category: key.slice(0, separator),
            name: key.slice(separator + 1),
            count: metric.count,
            totalMs: roundMilliseconds(metric.totalMs),
            maxMs: roundMilliseconds(metric.maxMs),
            failures: metric.failures,
          };
        });

        console.info(
          JSON.stringify({
            event: "performance.request",
            method: req.method,
            route,
            statusCode: res.statusCode,
            totalMs: roundMilliseconds(performance.now() - context.startedAt),
            spans,
          })
        );
      });
    });

    next();
  });
};

export const timeMiddleware = (
  name: string,
  middleware: RequestHandler
): RequestHandler => {
  if (!performanceDiagnosticsEnabled) return middleware;

  return (req, res, next) => {
    const startedAt = performance.now();
    let recorded = false;
    const finish = (failed = false) => {
      if (recorded) return;
      recorded = true;
      res.off("finish", onResponseEnd);
      res.off("close", onResponseEnd);
      recordPerformanceSpan(
        "middleware",
        name,
        performance.now() - startedAt,
        failed
      );
    };
    const onResponseEnd = () => finish();
    res.once("finish", onResponseEnd);
    res.once("close", onResponseEnd);

    try {
      middleware(req, res, (error?: unknown) => {
        finish(error !== undefined);
        next(error);
      });
    } catch (error) {
      finish(true);
      next(error);
    }
  };
};

export const timePerformance = <T>(
  category: SpanCategory,
  name: string,
  operation: () => Promise<T>
): Promise<T> => {
  if (!performanceDiagnosticsEnabled) return operation();

  const startedAt = performance.now();
  return operation().then(
    (result) => {
      recordPerformanceSpan(category, name, performance.now() - startedAt);
      return result;
    },
    (error: unknown) => {
      recordPerformanceSpan(
        category,
        name,
        performance.now() - startedAt,
        true
      );
      throw error;
    }
  );
};

const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
  (typeof value === "object" || typeof value === "function") &&
  value !== null &&
  "then" in value &&
  typeof value.then === "function";

export const instrumentRedisCommands = (client: Redis): void => {
  if (!performanceDiagnosticsEnabled) return;

  const originalSendCommand = client.sendCommand;
  client.sendCommand = function (command, stream) {
    const startedAt = performance.now();
    let result: unknown;
    try {
      result = originalSendCommand.call(this, command, stream);
    } catch (error) {
      recordPerformanceSpan(
        "redis",
        command.name.toLowerCase(),
        performance.now() - startedAt,
        true
      );
      throw error;
    }

    if (!isPromiseLike(result)) {
      recordPerformanceSpan(
        "redis",
        command.name.toLowerCase(),
        performance.now() - startedAt
      );
      return result;
    }

    return result.then(
      (value) => {
        recordPerformanceSpan(
          "redis",
          command.name.toLowerCase(),
          performance.now() - startedAt
        );
        return value;
      },
      (error: unknown) => {
        recordPerformanceSpan(
          "redis",
          command.name.toLowerCase(),
          performance.now() - startedAt,
          true
        );
        throw error;
      }
    );
  };
};

export const installMongoosePerformanceInstrumentation = (): void => {
  if (!performanceDiagnosticsEnabled || mongooseInstrumentationInstalled) return;
  mongooseInstrumentationInstalled = true;

  const originalQueryExec = mongoose.Query.prototype.exec;
  mongoose.Query.prototype.exec = function (...args) {
    const model = this.model as
      | { collection?: { name?: string } }
      | undefined;
    const operation = `${model?.collection?.name ?? "unknown"}.${this.op ?? "query"}`;
    return timePerformance("mongo", operation, () =>
      Reflect.apply(originalQueryExec, this, args)
    );
  };

  const originalAggregateExec = mongoose.Aggregate.prototype.exec;
  mongoose.Aggregate.prototype.exec = function (...args) {
    const model = this._model as
      | { collection?: { name?: string } }
      | undefined;
    const operation = `${model?.collection?.name ?? "unknown"}.aggregate`;
    return timePerformance("mongo", operation, () =>
      Reflect.apply(originalAggregateExec, this, args)
    );
  };
};

const installAxiosPerformanceInstrumentation = (): void => {
  if (!performanceDiagnosticsEnabled || axiosInstrumentationInstalled) return;
  axiosInstrumentationInstalled = true;

  const startedAtByConfig = new WeakMap<InternalAxiosRequestConfig, number>();
  const finish = (
    config: InternalAxiosRequestConfig | undefined,
    failed: boolean
  ) => {
    if (!config) return;
    const startedAt = startedAtByConfig.get(config);
    if (startedAt === undefined) return;
    startedAtByConfig.delete(config);
    recordPerformanceSpan(
      "external",
      `axios.${(config.method ?? "get").toLowerCase()}`,
      performance.now() - startedAt,
      failed
    );
  };

  axios.interceptors.request.use((config) => {
    startedAtByConfig.set(config, performance.now());
    return config;
  });
  axios.interceptors.response.use(
    (response) => {
      finish(response.config, false);
      return response;
    },
    (error: unknown) => {
      if (axios.isAxiosError(error)) finish(error.config, true);
      return Promise.reject(error);
    }
  );
};

installAxiosPerformanceInstrumentation();

export const routeForDiagnostics = (req: Request): string =>
  typeof req.route?.path === "string"
    ? `${req.method} ${req.baseUrl}${req.route.path}`
    : "unmatched";
