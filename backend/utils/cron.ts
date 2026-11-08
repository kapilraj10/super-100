import cluster from "cluster";
import cron from "node-cron";

// server.ts forks one HTTP worker per CPU and every process loads the app,
// so a plain cron.schedule() at import time would run once per process:
// duplicate reminders from the workers, and "buffering timed out" errors from
// the primary when it has no DB connection. Jobs therefore run only in the
// primary process (which connects to MongoDB for them; see server.ts).
export const scheduleJob = (expression: string, job: () => Promise<void> | void) => {
  if (!cluster.isPrimary) return undefined;
  return cron.schedule(expression, job);
};
