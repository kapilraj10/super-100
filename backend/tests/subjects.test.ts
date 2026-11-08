import request from "supertest";
import { fakeRedis, startDb, stopDb, tokenFor, redisStore } from "./helpers";

jest.mock("../utils/redis", () => ({ redis: require("./helpers").fakeRedis }));
jest.mock("node-cron", () => ({ schedule: () => ({ stop: () => undefined }) }));
jest.mock("../utils/push", () => ({
  isExpoPushToken: () => false,
  sendPushToUser: async () => undefined,
  sendPushToUsers: async () => undefined,
}));
jest.mock("../utils/media", () => ({
  uploadMedia: async () => ({ public_id: "m1", url: "https://cdn/x", secure_url: "https://cdn/x", thumbnail_url: null, media_type: "image" }),
  uploadMediaFile: async () => ({ public_id: "m2", url: "https://cdn/v.mp4", secure_url: "https://cdn/v.mp4", thumbnail_url: null, media_type: "video" }),
  deleteMedia: async () => undefined,
}));
jest.mock("../services/zoom.service", () => ({
  assertZoomConfig: () => undefined,
  ZOOM_DEFAULT_DURATION: () => 40,
  createMeeting: async () => ({ id: "999", password: "pw" }),
  deleteMeeting: async () => undefined,
  getZakToken: async () => "zak",
  generateSdkSignature: () => "sig",
  getSdkKey: () => "key",
}));

import { app } from "../app";
import userModel from "../models/user.model";
import CourseModel from "../models/course.model";
import SubjectModel from "../models/subject.model";
import ChapterModel from "../models/chapter.model";
import ContentModel from "../models/content.model";
import CourseProgressModel from "../models/progress.model";
import mongoose from "mongoose";

const api = () => request(app);
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

let superToken: string, bioToken: string, buyerToken: string, strangerToken: string, expiredToken: string;
let physics: any, biology: any, bioChapter: any, physChapter: any, physVideo: any, batch: any;
let bioAdmin: any;

beforeAll(async () => {
  await startDb();
  const mk = (email: string, role = "user", extra: any = {}) =>
    userModel.create({ name: email, email, password: "secret123", role, isVerified: true, ...extra });

  const superAdmin = await mk("super@test.io", "admin");
  superToken = await tokenFor(superAdmin);

  // super admin builds subjects + a batch through the API
  physics = (await api().post("/api/v1/admin/subjects").set(auth(superToken)).send({ name: "Physics" })).body.subject;
  biology = (await api().post("/api/v1/admin/subjects").set(auth(superToken)).send({ name: "Biology" })).body.subject;

  physChapter = (await api().post(`/api/v1/admin/subjects/${physics._id}/chapters`).set(auth(superToken)).send({ title: "Motion" })).body.chapter;
  bioChapter = (await api().post(`/api/v1/admin/subjects/${biology._id}/chapters`).set(auth(superToken)).send({ title: "Cell" })).body.chapter;
  physVideo = (await api().post(`/api/v1/admin/chapters/${physChapter._id}/contents`).set(auth(superToken))
    .send({ type: "video", title: "Velocity", videoUrl: "https://cdn/vel.mp4", videoLength: 10 })).body.content;

  const created = await api().post("/api/v1/create-course").set(auth(superToken)).send({
    name: "Super 100 – CEE", description: "d", categories: "Physics", price: 5000, estimatedPrice: 7000,
    tags: "cee", level: "all", demoUrl: "x", validityDays: 365,
    subjects: [physics._id, biology._id],
  });
  expect(created.status).toBe(201);
  batch = created.body.course;

  bioAdmin = await mk("bio@test.io");
  const promoted = await api().post("/api/v1/admin/subject-admins").set(auth(superToken))
    .send({ email: "bio@test.io", subjectIds: [biology._id] });
  expect(promoted.status).toBe(201);
  bioAdmin = await userModel.findById(bioAdmin._id);
  bioToken = await tokenFor(bioAdmin);

  const buyer = await mk("buyer@test.io", "user", { courses: [{ courseId: String(batch._id) }] });
  buyerToken = await tokenFor(buyer);
  const stranger = await mk("stranger@test.io");
  strangerToken = await tokenFor(stranger);
  const expired = await mk("expired@test.io", "user", {
    courses: [{ courseId: String(batch._id), expiresAt: new Date(Date.now() - 1000) }],
  });
  expiredToken = await tokenFor(expired);
});

afterAll(stopDb);

describe("super admin", () => {
  it("sees every subject with batches and teachers", async () => {
    const res = await api().get("/api/v1/admin/subjects").set(auth(superToken));
    expect(res.status).toBe(200);
    expect(res.body.subjects.map((s: any) => s.name).sort()).toEqual(["Biology", "Physics"]);
    const bio = res.body.subjects.find((s: any) => s.name === "Biology");
    expect(bio.admins[0].email).toBe("bio@test.io");
    expect(bio.batches[0].name).toBe("Super 100 – CEE");
  });

  it("batch mirror contains subject videos under the content _id", async () => {
    const course = await CourseModel.findById(batch._id).lean();
    expect(course!.usesSubjects).toBe(true);
    expect(course!.courseData.map((c: any) => String(c._id))).toEqual([String(physVideo._id)]);
    expect((course!.courseData[0] as any).subject).toBe("Physics");
  });
});

describe("biology-only subject admin", () => {
  it("lists only Biology", async () => {
    const res = await api().get("/api/v1/admin/subjects").set(auth(bioToken));
    expect(res.status).toBe(200);
    expect(res.body.subjects.map((s: any) => s.name)).toEqual(["Biology"]);
    expect(res.body.subjects[0].batches).toBeUndefined();
  });

  it("can manage Biology content", async () => {
    const ch = await api().post(`/api/v1/admin/subjects/${biology._id}/chapters`).set(auth(bioToken)).send({ title: "Genetics" });
    expect(ch.status).toBe(201);
    const v = await api().post(`/api/v1/admin/chapters/${ch.body.chapter._id}/contents`).set(auth(bioToken))
      .send({ type: "video", title: "DNA", videoUrl: "https://cdn/dna.mp4" });
    expect(v.status).toBe(201);
    const pdf = await api().post(`/api/v1/admin/chapters/${ch.body.chapter._id}/contents`).set(auth(bioToken))
      .send({ type: "pdf", title: "DNA notes", file: { url: "https://cdn/dna.pdf" } });
    expect(pdf.status).toBe(201);
    const edit = await api().put(`/api/v1/admin/contents/${v.body.content._id}`).set(auth(bioToken)).send({ title: "DNA basics" });
    expect(edit.status).toBe(200);
    const mirror = await CourseModel.findById(batch._id).lean();
    expect(mirror!.courseData.some((c: any) => c.title === "DNA basics" && c.subject === "Biology")).toBe(true);
    expect(mirror!.notes.some((n: any) => n.title === "DNA notes")).toBe(true);
  });

  it("gets 403 on every Physics route", async () => {
    const calls = [
      api().get(`/api/v1/admin/subjects/${physics._id}/content`),
      api().post(`/api/v1/admin/subjects/${physics._id}/chapters`).send({ title: "Hack" }),
      api().put(`/api/v1/admin/chapters/${physChapter._id}`).send({ title: "Hack" }),
      api().delete(`/api/v1/admin/chapters/${physChapter._id}`),
      api().post(`/api/v1/admin/chapters/${physChapter._id}/contents`).send({ type: "video", title: "x", videoUrl: "https://x" }),
      api().put(`/api/v1/admin/contents/${physVideo._id}`).send({ title: "Hack" }),
      api().delete(`/api/v1/admin/contents/${physVideo._id}`),
      api().post(`/api/v1/admin/subjects/${physics._id}/upload`),
      api().put(`/api/v1/admin/subjects/${physics._id}/reorder`).send({ chapters: [] }),
      api().post("/api/v1/meetings").send({ topic: "Physics live", startTime: new Date(Date.now() + 864e5).toISOString(), subjectId: physics._id }),
    ];
    for (const call of calls) {
      const res = await call.set(auth(bioToken));
      expect(res.status).toBe(403);
    }
    expect((await ContentModel.findById(physVideo._id))!.title).toBe("Velocity");
    expect((await ChapterModel.findById(physChapter._id))!.title).toBe("Motion");
  });

  it("cannot move Biology content into a Physics chapter", async () => {
    const bioVideo = await ContentModel.findOne({ subjectId: biology._id, type: "video" });
    const res = await api().put(`/api/v1/admin/contents/${bioVideo!._id}`).set(auth(bioToken)).send({ chapterId: physChapter._id });
    expect(res.status).toBe(403);
  });

  it("gets 403 on super-admin areas (subjects CRUD, batches, prices, payments, users, permits, admins)", async () => {
    const calls = [
      api().post("/api/v1/admin/subjects").send({ name: "Chem" }),
      api().put(`/api/v1/admin/subjects/${biology._id}`).send({ name: "Bio2" }),
      api().delete(`/api/v1/admin/subjects/${biology._id}`),
      api().post("/api/v1/create-course").send({ name: "x" }),
      api().put(`/api/v1/edit-course/${batch._id}`).send({ price: 1 }),
      api().get("/api/v1/get-admin-courses"),
      api().get("/api/v1/admin/get-payments"),
      api().post(`/api/v1/admin/approve-payment/${new mongoose.Types.ObjectId()}`),
      api().get("/api/v1/get-users"),
      api().put("/api/v1/update-user").send({ email: "bio@test.io", role: "admin" }),
      api().get("/api/v1/admin/subject-admins"),
      api().post("/api/v1/admin/subject-admins").send({ email: "bio@test.io", subjectIds: [physics._id] }),
      api().post("/api/v1/upload-course-video"),
    ];
    for (const call of calls) {
      const res = await call.set(auth(bioToken));
      expect(res.status).toBe(403);
    }
  });

  it("can schedule and host a Biology live class, which reaches the batch", async () => {
    const res = await api().post("/api/v1/meetings").set(auth(bioToken))
      .send({ topic: "Cell live", startTime: new Date(Date.now() + 864e5).toISOString(), subjectId: biology._id });
    expect(res.status).toBe(201);
    expect(res.body.meeting.courseIds).toEqual([String(batch._id)]);
    const join = await api().post(`/api/v1/meetings/${res.body.meeting._id}/join`).set(auth(bioToken));
    expect(join.status).toBe(200);
    expect(join.body.role).toBe(1);
  });

  it("loses access immediately when unassigned", async () => {
    await api().put(`/api/v1/admin/subject-admins/${bioAdmin._id}/subjects`).set(auth(superToken)).send({ subjectIds: [] });
    const res = await api().get(`/api/v1/admin/subjects/${biology._id}/content`).set(auth(bioToken));
    expect(res.status).toBe(403);
    await api().put(`/api/v1/admin/subject-admins/${bioAdmin._id}/subjects`).set(auth(superToken)).send({ subjectIds: [biology._id] });
  });
});

describe("student with batch access", () => {
  it("sees all batch subjects unlocked", async () => {
    const res = await api().get(`/api/v1/batches/${batch._id}/subjects`).set(auth(buyerToken));
    expect(res.status).toBe(200);
    expect(res.body.subjects.map((s: any) => [s.name, s.locked])).toEqual([["Physics", false], ["Biology", false]]);
  });
  it("gets video URLs and notes", async () => {
    const res = await api().get(`/api/v1/batches/${batch._id}/subjects/${physics._id}`).set(auth(buyerToken));
    expect(res.body.unlocked).toBe(true);
    expect(res.body.chapters[0].contents[0].videoUrl).toBe("https://cdn/vel.mp4");
  });
  it("legacy course-content endpoint still works", async () => {
    const res = await api().get(`/api/v1/get-course-content/${batch._id}`).set(auth(buyerToken));
    expect(res.status).toBe(200);
    expect(res.body.content.length).toBe(2);
    expect(res.body.notes.length).toBe(1);
  });
  it("can save lesson progress against the content id", async () => {
    const res = await api().put(`/api/v1/update-course-progress/${batch._id}`).set(auth(buyerToken))
      .send({ lectureId: String(physVideo._id), completed: true });
    expect(res.status).toBe(200);
    expect(await CourseProgressModel.countDocuments()).toBe(1);
  });
});

describe("student without access", () => {
  for (const who of ["stranger", "expired"]) {
    it(`${who}: subjects locked, no URLs, legacy endpoint 403`, async () => {
      const token = who === "stranger" ? strangerToken : expiredToken;
      const list = await api().get(`/api/v1/batches/${batch._id}/subjects`).set(auth(token));
      expect(list.body.subjects.every((s: any) => s.locked)).toBe(true);
      const detail = await api().get(`/api/v1/batches/${batch._id}/subjects/${physics._id}`).set(auth(token));
      expect(detail.body.unlocked).toBe(false);
      expect(detail.body.chapters[0].contents[0].title).toBe("Velocity");
      expect(detail.body.chapters[0].contents[0].videoUrl).toBeUndefined();
      const legacy = await api().get(`/api/v1/get-course-content/${batch._id}`).set(auth(token));
      expect(legacy.status).toBe(403);
    });
  }
  it("cannot join a batch-only live class", async () => {
    const lc = (await api().get("/api/v1/meetings").set(auth(superToken))).body.meetings[0];
    const res = await api().post(`/api/v1/meetings/${lc._id}/join`).set(auth(strangerToken));
    expect(res.status).toBe(403);
  });
  it("anonymous visitor sees the outline only", async () => {
    const res = await api().get(`/api/v1/batches/${batch._id}/subjects/${physics._id}`);
    expect(res.status).toBe(200);
    expect(res.body.chapters[0].contents[0].videoUrl).toBeUndefined();
  });
});

describe("demotion", () => {
  it("removed subject admin is a student again", async () => {
    await api().delete(`/api/v1/admin/subject-admins/${bioAdmin._id}`).set(auth(superToken)).expect(200);
    expect(JSON.parse(redisStore.get(String(bioAdmin._id))!).role).toBe("user");
    const res = await api().get("/api/v1/admin/subjects").set(auth(bioToken));
    expect(res.status).toBe(403);
  });
});

void fakeRedis;
void SubjectModel;

describe("batch pricing", () => {
  it("uses one course-wise price + original price and ignores per-subject prices", async () => {
    const res = await api().post("/api/v1/create-course").set(auth(superToken)).send({
      name: "Priced batch", description: "d", categories: "Physics", tags: "t", level: "l", demoUrl: "x",
      subjects: [physics._id, biology._id],
      price: 4999,
      estimatedPrice: 7999,
      subjectPrices: [{ subjectId: physics._id, price: 0 }],
    });
    expect(res.status).toBe(201);
    expect(res.body.course.price).toBe(4999);
    expect(res.body.course.estimatedPrice).toBe(7999);
    expect(res.body.course.subjectPrices).toEqual([]);
  });
  it("drops an original price that is not above the price", async () => {
    const res = await api().post("/api/v1/create-course").set(auth(superToken)).send({
      name: "No discount", description: "d", categories: "Physics", tags: "t", level: "l", demoUrl: "x",
      subjects: [physics._id],
      price: 3000,
      estimatedPrice: 2000,
    });
    expect(res.status).toBe(201);
    expect(res.body.course.price).toBe(3000);
    expect(res.body.course.estimatedPrice ?? null).toBeNull();
  });
});

describe("admin payments", () => {
  it("lists the course a payment is for and lets only a super admin delete it", async () => {
    const PaymentModel = (await import("../models/payment.model")).default;
    const payment = await PaymentModel.create({
      userId: String(new mongoose.Types.ObjectId()),
      type: "COURSE",
      courseId: String(batch._id),
      methodId: String(new mongoose.Types.ObjectId()),
      amount: 5000,
      transactionCode: "TXN-DEL-1",
    });

    const list = await api().get("/api/v1/admin/get-payments").set(auth(superToken));
    expect(list.status).toBe(200);
    const row = list.body.payments.find((p: any) => p._id === String(payment._id));
    expect(row.itemName).toBe(batch.name);
    expect(row.itemType).toBe("COURSE");
    expect(typeof row.itemPrice).toBe("number");

    const denied = await api().delete(`/api/v1/admin/delete-payment/${payment._id}`).set(auth(bioToken));
    expect(denied.status).toBe(403);
    const ok = await api().delete(`/api/v1/admin/delete-payment/${payment._id}`).set(auth(superToken));
    expect(ok.status).toBe(200);
    expect(await PaymentModel.findById(payment._id)).toBeNull();
  });
});

describe("admin removes a stuck login session", () => {
  it("lists a user's sessions and logs them out so they can log in again", async () => {
    const { createUserSession } = await import("../utils/session");
    const student = await userModel.create({ name: "Stuck", email: "stuck@test.io", password: "secret123", role: "user", isVerified: true });
    const sid = String(student._id);
    await createUserSession(sid, "phone-session", "phone-device", "1.2.3.4", "Expo/Android");
    await createUserSession(sid, "web-session", "web-device", "5.6.7.8", "Chrome");

    const list = await api().get(`/api/v1/admin/users/${sid}/sessions`).set(auth(superToken));
    expect(list.status).toBe(200);
    expect(list.body.sessions.map((s: any) => s.sessionId).sort()).toEqual(["phone-session", "web-session"]);

    expect((await api().get(`/api/v1/admin/users/${sid}/sessions`).set(auth(bioToken))).status).toBe(403);

    const one = await api().delete(`/api/v1/admin/users/${sid}/sessions/phone-session`).set(auth(superToken));
    expect(one.status).toBe(200);
    const after = await api().get(`/api/v1/admin/users/${sid}/sessions`).set(auth(superToken));
    expect(after.body.sessions.map((s: any) => s.sessionId)).toEqual(["web-session"]);

    const all = await api().delete(`/api/v1/admin/users/${sid}/sessions`).set(auth(superToken));
    expect(all.status).toBe(200);
    const none = await api().get(`/api/v1/admin/users/${sid}/sessions`).set(auth(superToken));
    expect(none.body.sessions).toEqual([]);
  });
});
