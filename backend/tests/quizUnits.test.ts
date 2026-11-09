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

const api = () => request(app);
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

let adminToken: string;

const saveTree = (type: string, categories: object[]) =>
  api().put("/api/v1/edit-layout").set(auth(adminToken)).send({ type, categories });

const create = (extra: object) =>
  api().post("/api/v1/create-quiz").set(auth(adminToken)).send({
    title: "T",
    description: "D",
    category: "Physics",
    type: "Quiz",
    questions: [{ questionText: "Q?", options: ["a", "b"], correctIndex: 0 }],
    ...extra,
  });

beforeAll(async () => {
  await startDb();
  adminToken = await tokenFor(
    await userModel.create({
      name: "a", email: "admin@test.io", password: "secret123", role: "admin", isVerified: true,
    }),
  );
  await saveTree("QuizCategories", [
    { title: "Physics", units: ["Mechanics", " Heat ", "mechanics", ""] },
    { title: "Chemistry", units: ["Organic"] },
  ]);
}, 120000);

afterAll(stopDb);

it("stores cleaned units on quiz categories", async () => {
  const res = await api().get("/api/v1/get-layout/QuizCategories");
  expect(res.body.layout.categories[0].units).toEqual(["Mechanics", "Heat"]);
});

it("does not add units to course categories", async () => {
  await saveTree("Categories", [{ title: "Physics", units: ["Mechanics"] }]);
  const res = await api().get("/api/v1/get-layout/Categories");
  expect(res.body.layout.categories[0].units).toEqual([]);
});

it("matches a unit to its category and returns it to students", async () => {
  const made = await create({ unit: "mechanics" });
  expect(made.status).toBe(201);
  expect(made.body.quiz.unit).toBe("Mechanics");
  const detail = await api().get(`/api/v1/get-quiz/${made.body.quiz._id}`);
  expect(detail.body.quiz.unit).toBe("Mechanics");
});

it("allows a full-subject test with no unit", async () => {
  const made = await create({});
  expect(made.status).toBe(201);
  expect(made.body.quiz.unit).toBe("");
});

it("rejects a unit from another category", async () => {
  expect((await create({ unit: "Organic" })).status).toBe(400);
});

it("revalidates the unit when the category changes on edit", async () => {
  const made = await create({ unit: "Heat" });
  const edit = (data: object) =>
    api().put(`/api/v1/edit-quiz/${made.body.quiz._id}`).set(auth(adminToken)).send(data);
  expect((await edit({ category: "Chemistry" })).status).toBe(400);
  const moved = await edit({ category: "Chemistry", unit: "Organic" });
  expect(moved.status).toBe(200);
  expect(moved.body.quiz.unit).toBe("Organic");
  expect((await edit({ isActive: false })).status).toBe(200);
});
