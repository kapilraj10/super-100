import { monitorEventLoopDelay } from "perf_hooks";

const eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });
eventLoopDelay.enable();

let previousCpuUsage = process.cpuUsage();
let previousSampleAt = process.hrtime.bigint();

const toMilliseconds = (nanoseconds: number): number =>
  Math.round((nanoseconds / 1_000_000) * 100) / 100;

const finiteOrNull = (value: number): number | null =>
  Number.isFinite(value) ? value : null;

export const getProcessMetrics = () => {
  const now = process.hrtime.bigint();
  const elapsedNanoseconds = Number(now - previousSampleAt);
  const cpuUsage = process.cpuUsage(previousCpuUsage);
  previousCpuUsage = process.cpuUsage();
  previousSampleAt = now;

  const cpuTimeMicros = cpuUsage.user + cpuUsage.system;
  const cpuUsagePercent =
    elapsedNanoseconds > 0
      ? Math.round((cpuTimeMicros / (elapsedNanoseconds / 1000)) * 10000) / 100
      : null;

  const hasLoopSamples = Number.isFinite(eventLoopDelay.mean);
  const loopDelayMs =
    hasLoopSamples
      ? {
          mean: finiteOrNull(toMilliseconds(eventLoopDelay.mean)),
          p95: finiteOrNull(toMilliseconds(eventLoopDelay.percentile(95))),
          p99: finiteOrNull(toMilliseconds(eventLoopDelay.percentile(99))),
          max: finiteOrNull(toMilliseconds(eventLoopDelay.max)),
        }
      : { mean: null, p95: null, p99: null, max: null };
  eventLoopDelay.reset();

  const memory = process.memoryUsage();
  return {
    scope: "current-worker",
    uptimeSeconds: Math.floor(process.uptime()),
    cpuUsagePercent,
    rssBytes: memory.rss,
    heapUsedBytes: memory.heapUsed,
    eventLoopDelayMs: loopDelayMs,
  };
};
