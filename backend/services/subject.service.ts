import mongoose from "mongoose";
import CourseModel from "../models/course.model";
import SubjectModel from "../models/subject.model";
import ChapterModel from "../models/chapter.model";
import ContentModel from "../models/content.model";
import LiveClassModel from "../models/liveclass.model";
import { redis } from "../utils/redis";

export const slugify = (value: string) =>
  String(value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "subject";

// a slug not used by another subject ("biology", "biology-2", ...)
export const uniqueSlug = async (base: string, excludeId?: string) => {
  const root = slugify(base);
  let slug = root;
  for (let i = 2; ; i++) {
    const clash = await SubjectModel.findOne({
      slug,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    }).select("_id").lean();
    if (!clash) return slug;
    slug = `${root}-${i}`;
  }
};

const byOrder = (a: any, b: any) =>
  (a.order ?? 0) - (b.order ?? 0) ||
  new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();

// ---------------------------------------------------------------------------
// Course mirror
// ---------------------------------------------------------------------------
// Batches that use subjects keep courseData / notes / slides as a derived copy
// of their subjects' content. Everything that already reads those fields
// (web player, older mobile builds, progress, Q&A, catalog counts) keeps
// working without change. Lesson questions live on the mirror and are carried
// over by _id on every rebuild.

export const rebuildCourseMirror = async (courseId: string): Promise<void> => {
  const course = await CourseModel.findById(courseId)
    .select("usesSubjects subjects courseData")
    .lean();
  if (!course || !course.usesSubjects) return;

  const subjectIds = (course.subjects ?? []).map(String);
  const [subjects, chapters, contents] = await Promise.all([
    SubjectModel.find({ _id: { $in: subjectIds }, isActive: true }).lean(),
    ChapterModel.find({ subjectId: { $in: subjectIds } }).lean(),
    ContentModel.find({ subjectId: { $in: subjectIds } }).lean(),
  ]);
  const subjectById = new Map(subjects.map((s) => [String(s._id), s]));
  const previous = new Map(
    (course.courseData ?? []).map((item: any) => [String(item._id), item])
  );

  const courseData: any[] = [];
  const notes: any[] = [];
  const slides: any[] = [];

  // subjects in the batch's own order (as the admin picked them)
  for (const sid of subjectIds) {
    const subject = subjectById.get(sid);
    if (!subject) continue;
    const subjectChapters = chapters
      .filter((c) => String(c.subjectId) === sid)
      .sort(byOrder);
    for (const chapter of subjectChapters) {
      const items = contents
        .filter((c) => String(c.chapterId) === String(chapter._id))
        .sort(byOrder);
      for (const item of items) {
        if (item.type === "video") {
          const prev: any = previous.get(String(item._id));
          courseData.push({
            _id: item._id,
            title: item.title,
            description: item.description ?? "",
            videoUrl: item.videoUrl ?? "",
            videoThumbnail: item.videoThumbnail ?? {},
            videoSection: chapter.title,
            subject: subject.name,
            unit: chapter.unit ?? "",
            chapter: chapter.title,
            videoLength: item.videoLength ?? 0,
            videoPlayer: item.videoPlayer ?? "",
            links: item.links ?? [],
            suggestion: item.suggestion ?? "",
            questions: prev?.questions ?? [],
          });
        } else if (item.type === "pdf" && item.file?.url) {
          const entry = {
            _id: item._id,
            title: item.title,
            public_id: item.file.public_id,
            url: item.file.url,
            subject: subject.name,
            unit: chapter.unit ?? "",
            chapter: chapter.title,
          };
          (item.materialKind === "slide" ? slides : notes).push(entry);
        }
      }
    }
  }

  await CourseModel.updateOne(
    { _id: courseId },
    { $set: { courseData, notes, slides } }
  );
  // public course detail is cached per id
  await redis.del(String(courseId)).catch(() => undefined);
};

// notes/slides mirrored before hierarchy was stored on materials lack
// subject/unit/chapter. Fill them in from the originating Content → Chapter →
// Subject so older batches also group chapter-wise, without a migration.
export const enrichMaterialHierarchy = async (materials: any[]): Promise<any[]> => {
  const list = (materials ?? []).map((m) => (m?.toObject ? m.toObject() : { ...m }));
  if (!list.length) return list;

  const ids = list
    .map((m) => m?._id)
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
  if (!ids.length) return list;

  const contents = await ContentModel.find({ _id: { $in: ids }, type: "pdf" })
    .select("chapterId")
    .lean();
  if (!contents.length) return list;

  const contentById = new Map(contents.map((c: any) => [String(c._id), c]));
  const chapterIds = [
    ...new Set(contents.map((c: any) => String(c.chapterId))),
  ].filter((id) => mongoose.Types.ObjectId.isValid(id));
  const chapters = await ChapterModel.find({ _id: { $in: chapterIds } }).lean();
  const chapterById = new Map(chapters.map((c: any) => [String(c._id), c]));

  const subjectIds = [
    ...new Set(chapters.map((c: any) => String(c.subjectId))),
  ].filter((id) => mongoose.Types.ObjectId.isValid(id));
  const subjects = await SubjectModel.find({ _id: { $in: subjectIds } })
    .select("name")
    .lean();
  const subjectById = new Map(subjects.map((s: any) => [String(s._id), s]));

  return list.map((material) => {
    if (material.subject || material.unit || material.chapter) return material;
    const content: any = contentById.get(String(material._id));
    if (!content) return material;
    const chapter: any = chapterById.get(String(content.chapterId));
    if (!chapter) return material;
    const subject: any = subjectById.get(String(chapter.subjectId));
    return {
      ...material,
      subject: subject?.name ?? "",
      unit: chapter.unit ?? "",
      chapter: chapter.title ?? "",
    };
  });
};

export const batchesWithSubject = async (subjectId: string) =>
  CourseModel.find({ subjects: subjectId }).select("_id usesSubjects").lean();

export const rebuildMirrorsForSubject = async (subjectId: string): Promise<void> => {
  if (!subjectId || !mongoose.Types.ObjectId.isValid(subjectId)) return;
  const batches = await batchesWithSubject(subjectId);
  for (const b of batches) {
    if (b.usesSubjects) await rebuildCourseMirror(String(b._id));
  }
};

// a subject-tagged live class is visible to every batch that includes the
// subject. Called on class creation and whenever a batch's subjects change.
export const syncSubjectLiveClassAudience = async (subjectIds: string[]) => {
  for (const sid of new Set(subjectIds.map(String))) {
    const batchIds = (await batchesWithSubject(sid)).map((b) => String(b._id));
    const classes = await LiveClassModel.find({ subjectId: sid }).select("_id");
    const classIds = classes.map((c) => c._id);
    await LiveClassModel.updateMany(
      { subjectId: sid },
      { $set: { courseIds: batchIds, audience: "courses" } }
    );
    if (classIds.length) {
      await CourseModel.updateMany(
        { _id: { $in: batchIds } },
        { $addToSet: { liveClasses: { $each: classIds } } }
      );
      await CourseModel.updateMany(
        { _id: { $nin: batchIds }, liveClasses: { $in: classIds } },
        { $pull: { liveClasses: { $in: classIds } } }
      );
    }
  }
};

// counts shown on subject cards
export const subjectStats = async (subjectIds: string[]) => {
  const ids = subjectIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  const [chapterCounts, contentCounts] = await Promise.all([
    ChapterModel.aggregate([
      { $match: { subjectId: { $in: ids } } },
      { $group: { _id: "$subjectId", n: { $sum: 1 } } },
    ]),
    ContentModel.aggregate([
      { $match: { subjectId: { $in: ids } } },
      { $group: { _id: { s: "$subjectId", t: "$type" }, n: { $sum: 1 } } },
    ]),
  ]);
  const stats = new Map<string, { chapters: number; videos: number; pdfs: number }>();
  ids.forEach((id) => stats.set(String(id), { chapters: 0, videos: 0, pdfs: 0 }));
  chapterCounts.forEach((r: any) => {
    const s = stats.get(String(r._id));
    if (s) s.chapters = r.n;
  });
  contentCounts.forEach((r: any) => {
    const s = stats.get(String(r._id.s));
    if (!s) return;
    if (r._id.t === "video") s.videos = r.n;
    if (r._id.t === "pdf") s.pdfs = r.n;
  });
  return stats;
};
