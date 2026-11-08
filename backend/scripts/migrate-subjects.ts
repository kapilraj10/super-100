require("dotenv").config();
import mongoose from "mongoose";
import CourseModel from "../models/course.model";
import SubjectModel from "../models/subject.model";
import ChapterModel from "../models/chapter.model";
import ContentModel from "../models/content.model";
import { rebuildCourseMirror, uniqueSlug } from "../services/subject.service";

// Course curriculum → Subject / Chapter / Content migration.
//
//  * One Subject per (course, subject label) — courses never share content
//    by accident. Subjects can be added to more batches afterwards.
//  * Lessons keep their _id as the Content _id, so lesson progress
//    (CourseProgress.lectures.lectureId) and Q&A keep working.
//  * Lessons without a subject label go to a "General" subject; course-wide
//    slides/notes go to a "Study Material" chapter of the first subject.
//  * Before a course is touched its original courseData/notes/slides are copied
//    to the `course_migration_backups` collection. After rebuilding the mirror
//    the lesson ids are compared; any mismatch restores the backup.
//  * Idempotent: courses with usesSubjects=true are skipped.
//
//   npm run migrate:subjects -- --dry-run     # print the plan, write nothing
//   npm run migrate:subjects                  # migrate
//   npm run migrate:subjects -- --rollback    # undo using the backups

const DRY = process.argv.includes("--dry-run");
const ROLLBACK = process.argv.includes("--rollback");
const backups = () => mongoose.connection.collection("course_migration_backups");

const clean = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");

type Plan = {
  subjects: {
    name: string;
    chapters: { title: string; unit: string; items: any[] }[];
  }[];
  materials: { kind: "note" | "slide"; item: any }[];
};

export const planCourse = (course: any): Plan => {
  const subjects: Plan["subjects"] = [];
  const subjectByName = new Map<string, Plan["subjects"][number]>();
  for (const lesson of course.courseData ?? []) {
    const subjectName = clean(lesson.subject) || "General";
    const unit = clean(lesson.unit);
    let chapterTitle = clean(lesson.chapter) || clean(lesson.videoSection) || unit || "Lessons";
    const chapterUnit = unit && unit !== chapterTitle ? unit : "";
    let subject = subjectByName.get(subjectName);
    if (!subject) {
      subject = { name: subjectName, chapters: [] };
      subjectByName.set(subjectName, subject);
      subjects.push(subject);
    }
    let chapter = subject.chapters.find((c) => c.title === chapterTitle && c.unit === chapterUnit);
    if (!chapter) {
      chapter = { title: chapterTitle, unit: chapterUnit, items: [] };
      subject.chapters.push(chapter);
    }
    chapter.items.push(lesson);
  }
  const materials: Plan["materials"] = [
    ...(course.notes ?? []).map((item: any) => ({ kind: "note" as const, item })),
    ...(course.slides ?? []).map((item: any) => ({ kind: "slide" as const, item })),
  ].filter((m) => m.item?.url);
  if (materials.length && subjects.length === 0) {
    subjects.push({ name: "General", chapters: [] });
  }
  return { subjects, materials };
};

export const migrateCourse = async (course: any) => {
  const plan = planCourse(course);
  const lessonCount = (course.courseData ?? []).length;
  console.log(`\n• ${course.name} (${course._id}) — ${lessonCount} lessons, ${plan.materials.length} notes/slides`);
  plan.subjects.forEach((s) => {
    console.log(`    subject "${s.name}"`);
    s.chapters.forEach((c) =>
      console.log(`      chapter "${c.unit ? `${c.unit} › ` : ""}${c.title}" — ${c.items.length} video(s)`)
    );
  });
  if (plan.materials.length) {
    console.log(`      chapter "Study Material" (in "${plan.subjects[0].name}") — ${plan.materials.length} pdf(s)`);
  }
  if (DRY) return { ok: true };

  const original = await CourseModel.collection.findOne({ _id: course._id });
  await backups().updateOne(
    { courseId: course._id },
    {
      $setOnInsert: {
        courseId: course._id,
        courseData: original?.courseData ?? [],
        notes: original?.notes ?? [],
        slides: original?.slides ?? [],
        createdSubjectIds: [],
        migratedAt: new Date(),
      },
    },
    { upsert: true }
  );

  const createdSubjectIds: mongoose.Types.ObjectId[] = [];
  try {
    for (const [sIdx, s] of plan.subjects.entries()) {
      const subject = await SubjectModel.create({
        name: s.name,
        slug: await uniqueSlug(`${s.name}-${course.name}`),
        description: "",
        order: sIdx,
        isActive: true,
      });
      createdSubjectIds.push(subject._id as mongoose.Types.ObjectId);
      await backups().updateOne({ courseId: course._id }, { $set: { createdSubjectIds } });

      for (const [cIdx, ch] of s.chapters.entries()) {
        const chapter = await ChapterModel.create({
          subjectId: subject._id,
          title: ch.title,
          unit: ch.unit,
          order: cIdx,
        });
        await ContentModel.insertMany(
          ch.items.map((lesson: any, i: number) => ({
            _id: lesson._id, // keep the lesson id → progress & Q&A survive
            subjectId: subject._id,
            chapterId: chapter._id,
            type: "video",
            title: clean(lesson.title) || "Untitled lesson",
            description: lesson.description ?? "",
            order: i,
            videoUrl: lesson.videoUrl ?? "",
            videoPlayer: lesson.videoPlayer ?? "",
            videoLength: Number(lesson.videoLength) || 0,
            videoThumbnail: lesson.videoThumbnail ?? {},
            links: (lesson.links ?? []).map((l: any) => ({ title: l.title, url: l.url })),
            suggestion: lesson.suggestion ?? "",
          }))
        );
      }

      if (sIdx === 0 && plan.materials.length) {
        const chapter = await ChapterModel.create({
          subjectId: subject._id,
          title: "Study Material",
          order: s.chapters.length,
        });
        await ContentModel.insertMany(
          plan.materials.map((m, i) => ({
            ...(m.item._id ? { _id: m.item._id } : {}),
            subjectId: subject._id,
            chapterId: chapter._id,
            type: "pdf",
            title: clean(m.item.title) || (m.kind === "slide" ? "Slides" : "Notes"),
            order: i,
            materialKind: m.kind,
            file: { public_id: m.item.public_id, url: m.item.url },
          }))
        );
      }
    }

    await CourseModel.updateOne(
      { _id: course._id },
      { $set: { subjects: createdSubjectIds, usesSubjects: true } }
    );
    await rebuildCourseMirror(String(course._id));

    // verify: every original lesson id is still in the mirror
    const after = await CourseModel.collection.findOne({ _id: course._id });
    const before = new Set((original?.courseData ?? []).map((l: any) => String(l._id)));
    const now = new Set((after?.courseData ?? []).map((l: any) => String(l._id)));
    const missing = [...before].filter((id) => !now.has(id));
    const materialsBefore = (original?.notes?.length ?? 0) + (original?.slides?.length ?? 0);
    const materialsAfter = (after?.notes?.length ?? 0) + (after?.slides?.length ?? 0);
    if (missing.length || now.size !== before.size || materialsAfter < plan.materials.length) {
      throw new Error(
        `verification failed: ${missing.length} lesson(s) missing, ${before.size}→${now.size} lessons, ${materialsBefore}→${materialsAfter} materials`
      );
    }
    console.log(`    ✓ migrated — ${now.size} lessons, ${materialsAfter} materials verified`);
    return { ok: true };
  } catch (error: any) {
    console.error(`    ✗ ${error.message} — restoring this course`);
    await restoreCourse(course._id);
    return { ok: false };
  }
};

export const restoreCourse = async (courseId: any) => {
  const backup = await backups().findOne({ courseId });
  if (!backup) return false;
  const ids = backup.createdSubjectIds ?? [];
  await ContentModel.deleteMany({ subjectId: { $in: ids } });
  await ChapterModel.deleteMany({ subjectId: { $in: ids } });
  await SubjectModel.deleteMany({ _id: { $in: ids } });
  await CourseModel.collection.updateOne(
    { _id: courseId },
    {
      $set: { courseData: backup.courseData, notes: backup.notes, slides: backup.slides, usesSubjects: false },
      $unset: { subjects: "" },
    }
  );
  await backups().deleteOne({ courseId });
  return true;
};

const run = async () => {
  await mongoose.connect(process.env.DB_URL as string);
  console.log(`Connected to database${DRY ? " (dry run — nothing will be written)" : ""}`);

  if (ROLLBACK) {
    const all = await backups().find({}).toArray();
    console.log(`Rolling back ${all.length} course(s)…`);
    for (const b of all) {
      await restoreCourse(b.courseId);
      console.log(`  restored ${b.courseId}`);
    }
    console.log("Note: content added after the migration to these subjects was removed too.");
    return;
  }

  const courses = await CourseModel.find({ usesSubjects: { $ne: true } }).lean();
  console.log(`Courses to migrate: ${courses.length}`);
  let failed = 0;
  for (const course of courses) {
    const { ok } = await migrateCourse(course);
    if (!ok) failed++;
  }
  console.log(
    `\nDone. ${courses.length - failed} migrated${failed ? `, ${failed} failed and were restored` : ""}.` +
      (DRY ? " (dry run)" : "")
  );
  if (failed) process.exitCode = 1;
};

if (require.main === module) {
  run()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect().then(() => process.exit()));
}
