import ExcelJS from "exceljs";
import mongoose from "mongoose";
import request from "supertest";
import { startDb, stopDb, tokenFor } from "./helpers";

jest.mock("../utils/redis", () => ({ redis: require("./helpers").fakeRedis }));
jest.mock("node-cron", () => ({ schedule: () => ({ stop: () => undefined }) }));

import { app } from "../app";
import Attempt from "../models/attempt.model";
import Layout from "../models/layout.model";
import Quiz from "../models/quiz.model";

const api = request(app);
let token: string;
let adminToken: string;
const userId = new mongoose.Types.ObjectId().toHexString();
const auth = () => ({ Authorization: `Bearer ${token}` });

const makeQuiz = () => Quiz.create({
  title: "Concurrency quiz", description: "Fixture", category: "Physics", durationMinutes: 2,
  negativeMarking: true,
  questions: [
    { questionText: "First?", options: ["a", "b"], correctIndex: 0, marks: 2, explanation: "First explanation" },
    { questionText: "Second?", options: ["a", "b"], correctIndex: 1, marks: 1 },
  ],
});

beforeAll(async () => {
  await startDb();
  await Attempt.init();
  await Layout.create({ type: "QuizCategories", categories: [{ title: "Physics" }] });
}, 120_000);
beforeEach(async () => {
  token = await tokenFor({ _id: userId, role: "user" });
  adminToken = await tokenFor({ _id: new mongoose.Types.ObjectId(), role: "admin" });
});
afterAll(stopDb);

const start = (quizId: string, resumeAttemptId?: string) =>
  api.post("/api/v1/start-attempt").set(auth()).send({ quizId, resumeAttemptId });
const submit = (attemptId: string, answers: unknown) =>
  api.post(`/api/v1/attempts/${attemptId}/submit`).set(auth()).send({ answers, timeTaken: 12345 });

it("returns one attempt and an unchanged deadline for concurrent starts and reconnects", async () => {
  const quiz = await makeQuiz();
  const id = quiz._id.toString();
  const starts = await Promise.all(Array.from({ length: 8 }, (_, i) => start(i % 2 ? id : id.toUpperCase())));
  expect(starts.map(({ status }) => status)).toEqual(Array(8).fill(201));
  const attempt = starts[0].body.attempt;
  expect(new Set(starts.map((r) => r.body.attempt._id))).toEqual(new Set([attempt._id]));
  expect(new Set(starts.map((r) => r.body.attempt.expiresAt))).toEqual(new Set([attempt.expiresAt]));
  expect(await Attempt.countDocuments({ quizId: id })).toBe(1);
  expect(starts[0].headers["cache-control"]).toBe("private, no-store");
  expect(starts[0].body.quiz.questions[0]).not.toHaveProperty("correctIndex");
  expect(starts[0].body.quiz.questions[0]).not.toHaveProperty("explanation");

  const summary = await api.get(`/api/v1/get-quiz/${id}?summary=true`).expect(200);
  expect(summary.body.quiz).toMatchObject({ totalMarks: 3, questionCount: 2 });
  expect(summary.body.quiz).not.toHaveProperty("questions");
  const openAttempt = await api.get(`/api/v1/attempts/${attempt._id}`).set(auth()).expect(200);
  expect(openAttempt.body.attempt).not.toHaveProperty("review");

  await Attempt.updateOne({ _id: attempt._id }, { $set: { expiresAt: new Date(Date.now() + 15_000) } });
  const resumed = await start(id, attempt._id).expect(201);
  expect(resumed.body.attempt._id).toBe(attempt._id);
  expect(resumed.body.attempt.timeRemaining).toBeLessThanOrEqual(15);
});

it("commits one answer batch and returns the same persisted result to every retry", async () => {
  const quiz = await makeQuiz();
  const started = await start(quiz._id.toString()).expect(201);
  const id = started.body.attempt._id;
  await submit(id, {}).expect(400);
  await submit(id, [{ questionIndex: 1, selectedIndex: 9 }]).expect(400);

  const correct = [{ questionIndex: 0, selectedIndex: 0 }, { questionIndex: 0, selectedIndex: 1 }];
  const wrong = [{ questionIndex: 0, selectedIndex: 1 }];
  const results = await Promise.all([submit(id, correct), submit(id, wrong), submit(id, correct)]);
  expect(results.map(({ status }) => status)).toEqual([200, 200, 200]);
  const result = results[0].body.result;
  expect(results.map((res) => res.body.result)).toEqual(Array(3).fill(result));
  expect([2, -2]).toContain(result.score);
  expect(result.timeTaken).toBeLessThan(120);
  expect(result.correctCount + result.wrongCount).toBe(1);
  const saved = await Attempt.findById(id).lean();
  expect(saved?.answers).toHaveLength(2);
  expect(saved?.score).toBe(result.score);

  const replayed = await start(quiz._id.toString(), id).expect(200);
  expect(replayed.body.completedAttemptId).toBe(id);
  const detail = await api.get(`/api/v1/attempts/${id}`).set(auth()).expect(200);
  expect(detail.body.attempt.review).toHaveLength(2);
  expect(detail.body.attempt.score).toBe(result.score);
  const summary = await api.get(`/api/v1/attempts/${id}?summary=true`).set(auth()).expect(200);
  expect(summary.body.attempt).not.toHaveProperty("review");
});

it("rejects late answers and retains expired data when a student starts again", async () => {
  const quiz = await makeQuiz();
  const id = quiz._id.toString();
  const started = await start(id).expect(201);
  const old = started.body.attempt._id;
  await Attempt.updateOne({ _id: old }, { expiresAt: new Date(Date.now() - 30_000) });

  await submit(old, [{ questionIndex: 0, selectedIndex: 0 }]).expect(409);
  const [first, second] = await Promise.all([start(id, old), start(id, old)]);
  expect(first.status).toBe(201);
  expect(second.status).toBe(201);
  expect(first.body.attempt._id).toBe(second.body.attempt._id);
  expect(first.body.attempt._id).not.toBe(old);
  expect((await Attempt.findById(old))?.status).toBe("expired");
  expect(await Attempt.countDocuments({ quizId: id, status: "in-progress" })).toBe(1);
});

it("does not score selections against a question revision edited after start", async () => {
  const quiz = await makeQuiz();
  const id = quiz._id.toString();
  const started = await start(id).expect(201);
  const old = started.body.attempt._id;
  await api.put(`/api/v1/edit-quiz/${id}`).set("Authorization", `Bearer ${adminToken}`).send({
    questions: [{ questionText: "Updated", options: ["a", "b"], correctIndex: 1, marks: 2 }],
  }).expect(200);

  await submit(old, [{ questionIndex: 0, selectedIndex: 0 }]).expect(409);
  const replacement = await start(id, old).expect(201);
  expect(replacement.body.quiz.questions[0].questionText).toBe("Updated");
  expect(replacement.body.attempt._id).not.toBe(old);
});

it("preserves stored legacy quiz defaults when scoring lean documents", async () => {
  const quiz = await Quiz.collection.insertOne({
    title: "Legacy defaults",
    questions: [{ questionText: "Q?", options: ["a", "b"], correctIndex: 0 }],
  });
  const id = quiz.insertedId.toString();
  const summary = await api.get(`/api/v1/get-quiz/${id}?summary=true`).expect(200);
  expect(summary.body.quiz.totalMarks).toBe(1);
  const started = await start(id).expect(201);
  expect(started.body.quiz).toMatchObject({ durationMinutes: 15, negativeMarking: false });
  const scored = await submit(started.body.attempt._id, [{ questionIndex: 0, selectedIndex: 0 }]).expect(200);
  expect(scored.body.result).toMatchObject({ score: 1, totalMarks: 1, correctCount: 1 });
});

it("imports a multipart Excel workbook from its uploaded bytes", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Quiz Import");
  sheet.addRow(["Quiz Title"]);
  sheet.addRow(["Excel fixture", "Description", "Physics", "CEE", "medium", 5, "no", "no", "Q?", "a", "b", "", "", "A"]);
  const file = Buffer.from(await workbook.xlsx.writeBuffer());
  const response = await api.post("/api/v1/bulk-import-quiz")
    .set("Authorization", `Bearer ${adminToken}`).attach("file", file, "quiz.xlsx");
  expect(response.status).toBe(201);
  expect(await Quiz.exists({ title: "Excel fixture", "questions.correctIndex": 0 })).toBeTruthy();
});
