/* Starts the compiled Express app against dedicated loopback services. */
const cluster = require("node:cluster");
const { randomUUID } = require("node:crypto");
const { writeFileSync } = require("node:fs");
const mongoose = require("mongoose");

const output = process.argv[2];
if (!output) throw new Error("Pass a private path for the session fixture");
const dbPort = Number(process.env.QUIZ_LOAD_MONGO_PORT || 27187);
const redisPort = Number(process.env.QUIZ_LOAD_REDIS_PORT || 16487);
const port = Number(process.env.QUIZ_LOAD_API_PORT || 15087);
const workers = Number(process.env.QUIZ_LOAD_WORKERS || 1);
if (![1, 2].includes(workers)) throw new Error("QUIZ_LOAD_WORKERS must be 1 or 2");
const runId = process.env.QUIZ_LOAD_RUN_ID || randomUUID().replaceAll("-", "");
Object.assign(process.env, {
  NODE_ENV: "production",
  ZOOM_ACCOUNT_ID: "test", ZOOM_CLIENT_ID: "test", ZOOM_CLIENT_SECRET: "test",
  ZOOM_SDK_KEY: "test", ZOOM_SDK_SECRET: "test",
  R2_ACCOUNT_ID: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", R2_ACCESS_KEY_ID: "test",
  R2_SECRET_ACCESS_KEY: "test", R2_BUCKET_NAME: "test",
  R2_ENDPOINT: "https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com",
  API_PUBLIC_URL: "http://127.0.0.1:15087",
});
Object.assign(process.env, {
  DB_URL: `mongodb://127.0.0.1:${dbPort}/super100_quiz_load_${runId}`,
  REDIS_URL: `redis://127.0.0.1:${redisPort}`,
  ACCESS_TOKEN: cluster.isPrimary ? randomUUID() : process.env.ACCESS_TOKEN,
  REFRESH_TOKEN: cluster.isPrimary ? randomUUID() : process.env.REFRESH_TOKEN,
  ACCESS_TOKEN_EXPIRE: "120",
});

const express = require("express");
const { app } = require("../build/app");
const { redis } = require("../build/utils/redis");
const { mongoPoolConfig } = require("../build/utils/db");
const Quiz = require("../build/models/quiz.model").default;
const Attempt = require("../build/models/attempt.model").default;
const Course = require("../build/models/course.model").default;
const User = require("../build/models/user.model").default;
const Study = require("../build/models/studyActivity.model").default;
const { createUserSession, setCachedUser } = require("../build/utils/session");
const { signAccessToken } = require("../build/utils/token");

function listen(onReady) {
  const listener = express();
  listener.use((_req, res, next) => {
    res.set("X-Quiz-Load-Worker", String(cluster.worker?.id ?? 1));
    next();
  });
  listener.use(app);
  const server = listener.listen(port, "127.0.0.1", onReady);
  process.on("SIGTERM", () => server.close(() => {
    void Promise.allSettled([mongoose.disconnect(), redis.quit()]).then(() => process.exit(0));
  }));
}

function mongoStages(node) {
  if (!node || typeof node !== "object") return [];
  return [...(node.stage ? [node.stage] : []), ...Object.values(node).flatMap(mongoStages)];
}

async function main() {
  await mongoose.connect(process.env.DB_URL, mongoPoolConfig);
  await redis.ping();
  await Promise.all([Quiz, Attempt, Course, Study].map((model) => model.init()));
  if (cluster.isWorker) {
    listen(() => process.send("ready"));
    return;
  }

  const users = await User.collection.insertMany(Array.from({ length: 400 }, (_, i) => ({
    name: `Synthetic Student ${i}`, email: `student${i}@example.invalid`,
    role: "user", isVerified: true, courses: [],
  })));
  const tokens = await Promise.all(Object.values(users.insertedIds).map(async (_id) => {
    const id = String(_id);
    const session = randomUUID();
    await Promise.all([
      createUserSession(id, session, "quiz-load", "127.0.0.1", "quiz-load"),
      setCachedUser(id, { _id, role: "user", courses: [] }, 7200),
    ]);
    return signAccessToken(id, session);
  }));
  const quiz = await Quiz.create({
    title: "Synthetic classroom quiz", description: "Local load fixture", category: "Physics",
    durationMinutes: 10,
    questions: Array.from({ length: 40 }, (_, i) => ({
      questionText: `Question ${i + 1}. Choose the best answer based on the information provided. `.repeat(3),
      options: ["Correct option", "Distractor one", "Distractor two", "Distractor three"],
      correctIndex: 0, explanation: "Synthetic explanation.".repeat(25), marks: 1,
    })),
  });
  // Representative background collections for the negative course lookup and attempt history.
  await Course.collection.insertMany(Array.from({ length: 1500 }, () => ({
    quizzes: [new mongoose.Types.ObjectId()],
  })));
  await Attempt.collection.insertMany(Array.from({ length: 8000 }, (_, i) => ({
    userId: String(users.insertedIds[i % 400]), quizId: String(quiz._id),
    status: "completed", startedAt: new Date(0), createdAt: new Date(i),
  })));

  const plans = {
    course: (await Course.findOne({ quizzes: quiz._id }).explain("executionStats")).executionStats,
    resume: (await Attempt.findOne({ userId: String(users.insertedIds[0]), quizId: String(quiz._id),
      status: "in-progress" }).sort({ createdAt: -1 }).explain("executionStats")).executionStats,
  };
  for (const [name, plan] of Object.entries(plans)) {
    console.log(JSON.stringify({ name, keys: plan.totalKeysExamined, docs: plan.totalDocsExamined, stages: mongoStages(plan.executionStages) }));
  }
  const fixture = {
    url: `http://127.0.0.1:${port}`, quizId: String(quiz._id), tokens,
    mongoPort: dbPort, database: mongoose.connection.name, createdAt: new Date(),
  };
  const ready = () => {
    writeFileSync(output, JSON.stringify(fixture), { mode: 0o600, flag: "wx" });
    console.log(`Quiz fixture ready on ${workers} worker(s). Mongo database super100_quiz_load_${runId}`);
  };
  if (workers === 1) {
    listen(ready);
    return;
  }

  cluster.schedulingPolicy = cluster.SCHED_RR;
  let readyWorkers = 0;
  let stopping = false;
  const shutdown = (exitCode) => {
    if (stopping) return;
    stopping = true;
    for (const worker of Object.values(cluster.workers)) worker.process.kill("SIGTERM");
    cluster.disconnect(() => process.exit(exitCode));
  };
  for (let i = 0; i < workers; i++) {
    const worker = cluster.fork({ QUIZ_LOAD_RUN_ID: runId });
    worker.on("message", (message) => {
      if (message === "ready" && ++readyWorkers === workers) ready();
    });
    worker.on("exit", () => {
      if (stopping) return;
      console.error(`Quiz fixture worker ${worker.id} stopped unexpectedly`);
      shutdown(1);
    });
  }
  process.on("SIGTERM", () => shutdown(0));
  await Promise.all([mongoose.disconnect(), redis.quit()]);
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
