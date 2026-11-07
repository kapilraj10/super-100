import request from "supertest";
import mongoose from "mongoose";
import { startDb, stopDb, tokenFor } from "./helpers";

jest.mock("../utils/redis", () => ({ redis: require("./helpers").fakeRedis }));
jest.mock("node-cron", () => ({ schedule: () => ({ stop: () => undefined }) }));
jest.mock("../utils/push", () => ({ isExpoPushToken: () => false, sendPushToUser: async () => undefined, sendPushToUsers: async () => undefined }));
jest.mock("../services/zoom.service", () => ({ assertZoomConfig: () => undefined, ZOOM_DEFAULT_DURATION: () => 40 }));

import { app } from "../app";
import CourseModel from "../models/course.model";
import SubjectModel from "../models/subject.model";
import ChapterModel from "../models/chapter.model";
import ContentModel from "../models/content.model";
import userModel from "../models/user.model";
import { migrateCourse, restoreCourse } from "../scripts/migrate-subjects";

beforeAll(startDb);
afterAll(stopDb);

const legacy = () => ({
  name: "CEE Old", description: "d", categories: "Physics", price: 3000, tags: "t", level: "l", demoUrl: "x",
  subjectPrices: [{ subject: "Biology", price: 1500 }, { subject: "Physics", price: 1500 }],
  courseData: [
    { title: "Cell 1", subject: "Biology", unit: "Unit 1", chapter: "Cell", videoUrl: "v1", videoSection: "Cell",
      questions: [{ user: { name: "s" }, question: "why?", questionReplies: [] }] },
    { title: "Motion 1", subject: "Physics", chapter: "Motion", videoUrl: "v2", videoSection: "Motion" },
    { title: "Cell 2", subject: "Biology", unit: "Unit 1", chapter: "Cell", videoUrl: "v3", videoSection: "Cell" },
    { title: "Intro", videoUrl: "v4", videoSection: "Welcome" },
  ],
  notes: [{ title: "Formula sheet", public_id: "p", url: "https://cdn/f.pdf" }],
});

it("migrates a legacy course without losing lessons, ids, questions, materials or subject buyers", async () => {
  const course = await CourseModel.create(legacy());
  const ids = course.courseData.map((c: any) => String(c._id));
  const buyer = await userModel.create({
    name: "b", email: "b@t.io", password: "secret123", isVerified: true,
    subjects: [{ courseId: String(course._id), subject: "Biology" }],
  });

  const result = await migrateCourse(course.toObject());
  expect(result.ok).toBe(true);

  const after: any = await CourseModel.findById(course._id).lean();
  expect(after.usesSubjects).toBe(true);
  expect(after.courseData.map((c: any) => String(c._id)).sort()).toEqual([...ids].sort());
  expect(after.courseData.find((c: any) => c.title === "Cell 1").questions[0].question).toBe("why?");
  expect(after.notes[0].url).toBe("https://cdn/f.pdf");
  expect(after.price).toBe(3000);

  const subjects = await SubjectModel.find({ _id: { $in: after.subjects } }).lean();
  expect(subjects.map((s) => s.name).sort()).toEqual(["Biology", "General", "Physics"]);
  expect(await ContentModel.countDocuments({ type: "video" })).toBe(4);
  const bioChapters = await ChapterModel.find({ subjectId: subjects.find((s) => s.name === "Biology")!._id }).lean();
  expect(bioChapters.map((c) => [c.unit, c.title])).toContainEqual(["Unit 1", "Cell"]);

  // a buyer of only Biology still gets exactly Biology
  const token = await tokenFor(buyer);
  const res = await request(app).get(`/api/v1/get-course-content/${course._id}`).set({ Authorization: `Bearer ${token}` });
  expect(res.status).toBe(200);
  expect(res.body.content.map((c: any) => c.title).sort()).toEqual(["Cell 1", "Cell 2"]);
  const subjectsRes = await request(app).get(`/api/v1/batches/${course._id}/subjects`).set({ Authorization: `Bearer ${token}` });
  expect(subjectsRes.body.subjects.filter((s: any) => !s.locked).map((s: any) => s.name)).toEqual(["Biology"]);
});

it("rollback restores the original course", async () => {
  const course = await CourseModel.create({ ...legacy(), name: "To rollback" });
  const before: any = await CourseModel.collection.findOne({ _id: course._id });
  await migrateCourse(course.toObject());
  await restoreCourse(course._id);
  const after: any = await CourseModel.collection.findOne({ _id: course._id });
  expect(after.usesSubjects).toBe(false);
  expect(after.subjects).toBeUndefined();
  expect(after.courseData.map((c: any) => String(c._id))).toEqual(before.courseData.map((c: any) => String(c._id)));
  expect(await SubjectModel.countDocuments({ slug: /to-rollback/ })).toBe(0);
});

void mongoose;
