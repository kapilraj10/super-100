import request from "supertest";
import { startDb, stopDb, tokenFor } from "./helpers";

jest.mock("../utils/redis", () => ({ redis: require("./helpers").fakeRedis }));
jest.mock("node-cron", () => ({ schedule: () => ({ stop: () => undefined }) }));
jest.mock("../utils/push", () => ({
  isExpoPushToken: () => false,
  sendPushToUser: async () => undefined,
  sendPushToUsers: async () => undefined,
}));

import { app } from "../app";
import userModel from "../models/user.model";
import QuizModel from "../models/quiz.model";
import AttemptModel from "../models/attempt.model";
import LayoutModel from "../models/layout.model";
import { getMockStatus, isDateKey, nepalDateKey } from "../utils/quizSchedule";

const api = () => request(app);
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const DAY = 24 * 60 * 60 * 1000;
const dateOffset = (days: number) => nepalDateKey(new Date(Date.now() + days * DAY));

const body = (extra: object) => ({
  title: "T",
  description: "D",
  category: "Grand Test",
  questions: [{ questionText: "Q?", options: ["a", "b"], correctIndex: 0 }],
  ...extra,
});

let adminToken: string, studentToken: string, studentId: string;

const create = (extra: object) =>
  api().post("/api/v1/create-quiz").set(auth(adminToken)).send(body(extra));

beforeAll(async () => {
  await startDb();
  const mk = (email: string, role = "user") =>
    userModel.create({ name: email, email, password: "secret123", role, isVerified: true });
  adminToken = await tokenFor(await mk("admin@test.io", "admin"));
  const student = await mk("student@test.io");
  studentId = String(student._id);
  studentToken = await tokenFor(student);
  await LayoutModel.create({ type: "Categories", categories: [{ title: "Course Only" }] });
  await LayoutModel.create({ type: "QuizCategories", categories: [{ title: "Grand Test" }] });
}, 120000);

afterAll(stopDb);

describe("date helpers", () => {
  it("uses Nepal time for the date boundary", () => {
    expect(nepalDateKey(new Date("2026-11-10T18:14:00Z"))).toBe("2026-11-10");
    expect(nepalDateKey(new Date("2026-11-10T18:16:00Z"))).toBe("2026-11-11");
  });

  it("rejects impossible dates", () => {
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("2026-02-28")).toBe(true);
  });

  it("only schedules mocks that have a date", () => {
    expect(getMockStatus({ type: "Exam", mockDate: "2026-01-01" })).toBeNull();
    expect(getMockStatus({ type: "Mock", mockDate: "" })).toBeNull();
    expect(getMockStatus({ type: "Mock", mockDate: "2026-01-02" }, "2026-01-01")).toBe("upcoming");
    expect(getMockStatus({ type: "Mock", mockDate: "2026-01-02" }, "2026-01-02")).toBe("open");
    expect(getMockStatus({ type: "Mock", mockDate: "2026-01-02" }, "2026-01-03")).toBe("ended");
  });
});

describe("quiz categories", () => {
  it("accepts quiz categories and rejects course-only ones", async () => {
    expect((await create({ type: "Quiz" })).status).toBe(201);
    expect((await create({ type: "Quiz", category: "Course Only" })).status).toBe(400);
  });
});

describe("quiz types", () => {
  it("lets Quiz and Exam start anytime and clears any stray date", async () => {
    for (const type of ["Quiz", "Exam"]) {
      const made = await create({ type, mockDate: dateOffset(5) });
      expect(made.body.quiz.mockDate).toBe("");
      const started = await api().post("/api/v1/start-attempt").set(auth(studentToken))
        .send({ quizId: made.body.quiz._id });
      expect(started.status).toBe(201);
    }
  });

  it("requires a date for a Mock", async () => {
    expect((await create({ type: "Mock" })).status).toBe(400);
    expect((await create({ type: "Mock", mockDate: "2026-02-30" })).status).toBe(400);
  });

  it("opens a Mock on its date only and hides questions otherwise", async () => {
    const cases: Array<[number, number, string]> = [
      [0, 201, "open"],
      [2, 403, "upcoming"],
      [-2, 403, "ended"],
    ];
    for (const [offset, code, status] of cases) {
      const made = await create({ type: "Mock", mockDate: dateOffset(offset) });
      const id = made.body.quiz._id;
      const detail = await api().get(`/api/v1/get-quiz/${id}`);
      expect(detail.body.quiz.mockStatus).toBe(status);
      expect(detail.body.quiz.questions).toHaveLength(status === "open" ? 1 : 0);
      const started = await api().post("/api/v1/start-attempt").set(auth(studentToken)).send({ quizId: id });
      expect(started.status).toBe(code);
      const asAdmin = await api().post("/api/v1/start-attempt").set(auth(adminToken)).send({ quizId: id });
      expect(asAdmin.status).toBe(201);
    }
  });

  it("lets a running attempt resume past the date, but not an expired one", async () => {
    const made = await create({ type: "Mock", mockDate: dateOffset(-1), durationMinutes: 15 });
    const id = made.body.quiz._id;
    const attempt = await AttemptModel.create({
      userId: studentId, quizId: id, totalMarks: 1, startedAt: new Date(Date.now() - 5 * 60 * 1000),
    });
    const resume = () => api().post("/api/v1/start-attempt").set(auth(studentToken)).send({ quizId: id });
    expect((await resume()).status).toBe(201);
    attempt.startedAt = new Date(Date.now() - 60 * 60 * 1000);
    await attempt.save();
    expect((await resume()).status).toBe(403);
  });

  it("keeps undated older mocks open and toggleable", async () => {
    const legacy = await QuizModel.create(body({ type: "Mock" }));
    const id = String(legacy._id);
    const toggled = await api().put(`/api/v1/edit-quiz/${id}`).set(auth(adminToken)).send({ isPremium: false });
    expect(toggled.status).toBe(200);
    const started = await api().post("/api/v1/start-attempt").set(auth(studentToken)).send({ quizId: id });
    expect(started.status).toBe(201);
  });
});

describe("admin quiz list", () => {
  const createQuizWithQuestions = () =>
    create({
      questions: [
        {
          questionText: "First question",
          options: ["a", "b"],
          correctIndex: 0,
          explanation: "Private explanation",
          marks: 3,
        },
        {
          questionText: "Second question",
          options: ["a", "b"],
          correctIndex: 1,
          marks: 2,
        },
      ],
    });

  it("returns student quiz summaries without question bodies", async () => {
    const made = await createQuizWithQuestions();
    const response = await api().get("/api/v1/get-quizzes").expect(200);
    const quiz = response.body.quizzes.find(
      (item: { _id: string }) => item._id === made.body.quiz._id,
    );

    expect(quiz).toMatchObject({ questionCount: 2, totalMarks: 5 });
    expect(quiz).not.toHaveProperty("questions");
  });

  it("returns admin quiz summaries without question bodies", async () => {
    const made = await createQuizWithQuestions();

    const response = await api()
      .get("/api/v1/get-admin-quizzes")
      .set(auth(adminToken))
      .expect(200);
    const quiz = response.body.quizzes.find(
      (item: { _id: string }) => item._id === made.body.quiz._id,
    );

    expect(quiz).toMatchObject({ questionCount: 2, totalMarks: 5 });
    expect(quiz).not.toHaveProperty("questions");
  });

  it("keeps full quiz questions available to the admin editor", async () => {
    const made = await createQuizWithQuestions();
    const response = await api()
      .get(`/api/v1/get-admin-quiz/${made.body.quiz._id}`)
      .set(auth(adminToken))
      .expect(200);

    expect(response.body.quiz.questions).toHaveLength(2);
    expect(response.body.quiz.questions[0]).toMatchObject({
      correctIndex: 0,
      explanation: "Private explanation",
    });
  });

  it("does not allow students to read admin quiz details", async () => {
    const made = await createQuizWithQuestions();
    await api()
      .get(`/api/v1/get-admin-quiz/${made.body.quiz._id}`)
      .set(auth(studentToken))
      .expect(403);
  });

  it("validates admin quiz ids", async () => {
    await api()
      .get("/api/v1/get-admin-quiz/not-an-id")
      .set(auth(adminToken))
      .expect(404);
  });
});
