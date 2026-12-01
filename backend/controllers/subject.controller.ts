import { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import { uploadMedia, uploadMediaFile, deleteMedia } from "../utils/media";
import SubjectModel from "../models/subject.model";
import ChapterModel from "../models/chapter.model";
import ContentModel from "../models/content.model";
import CourseModel from "../models/course.model";
import LiveClassModel from "../models/liveclass.model";
import AdminSubjectModel from "../models/adminSubject.model";
import userModel from "../models/user.model";
import {
  isSuperAdmin,
  managedSubjectIds,
  canManageSubject,
} from "../middleware/permissions";
import {
  rebuildCourseMirror,
  rebuildMirrorsForSubject,
  subjectStats,
  uniqueSlug,
  slugify,
} from "../services/subject.service";
import { getCourseAccess, canAccessCourse } from "../services/course.service";
import { resolvePrivateMediaUrl } from "../utils/privateMedia";

const isId = (v: unknown): v is string =>
  typeof v === "string" && mongoose.Types.ObjectId.isValid(v);

const str = (v: unknown, max = 5000) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

// thumbnail from a data URL / remote URL → hosted media; "https…" kept as is
const resolveThumbnail = async (input: unknown, previous?: any) => {
  if (input === undefined) return undefined;
  if (input === null || input === "") {
    if (previous?.public_id) await deleteMedia(previous.public_id);
    return { public_id: undefined, url: undefined };
  }
  if (typeof input === "object" && (input as any).url) {
    return { public_id: (input as any).public_id, url: (input as any).url };
  }
  if (typeof input !== "string") return undefined;
  if (/^https?:\/\//i.test(input) && input === previous?.url) return previous;
  if (/^https?:\/\//i.test(input)) return { public_id: undefined, url: input };
  const media = await uploadMedia(input, { folder: "subjects" });
  if (previous?.public_id) await deleteMedia(previous.public_id);
  return { public_id: media.public_id, url: media.secure_url };
};

// ===========================================================================
// Admin: subjects
// ===========================================================================

// GET /admin/subjects — super admin: all; subject admin: only assigned
export const adminListSubjects = CatchAsyncError(
  async (req: Request, res: Response) => {
    const scope = await managedSubjectIds(req.user);
    const filter = scope === "all" ? {} : { _id: { $in: scope } };
    const subjects = await SubjectModel.find(filter).sort({ order: 1, name: 1 }).lean();
    const ids = subjects.map((s) => String(s._id));
    const stats = await subjectStats(ids);

    // batch names + teachers are super-admin information
    let batchesBySubject = new Map<string, { _id: string; name: string }[]>();
    let adminsBySubject = new Map<string, { _id: string; name: string; email: string }[]>();
    if (scope === "all") {
      const batches = await CourseModel.find({ subjects: { $in: ids } })
        .select("name subjects")
        .lean();
      batches.forEach((b: any) =>
        (b.subjects ?? []).forEach((sid: any) => {
          const key = String(sid);
          const list = batchesBySubject.get(key) ?? [];
          list.push({ _id: String(b._id), name: b.name });
          batchesBySubject.set(key, list);
        })
      );
      const rows = await AdminSubjectModel.find({ subjectId: { $in: ids } }).lean();
      const users = await userModel
        .find({ _id: { $in: rows.map((r) => r.userId) } })
        .select("name email")
        .lean();
      const userById = new Map(users.map((u: any) => [String(u._id), u]));
      rows.forEach((r) => {
        const u: any = userById.get(String(r.userId));
        if (!u) return;
        const key = String(r.subjectId);
        const list = adminsBySubject.get(key) ?? [];
        list.push({ _id: String(u._id), name: u.name, email: u.email });
        adminsBySubject.set(key, list);
      });
    }

    res.status(200).json({
      success: true,
      subjects: subjects.map((s) => ({
        ...s,
        stats: stats.get(String(s._id)),
        ...(scope === "all"
          ? {
              batches: batchesBySubject.get(String(s._id)) ?? [],
              admins: adminsBySubject.get(String(s._id)) ?? [],
            }
          : {}),
      })),
    });
  }
);

// POST /admin/subjects — super admin
export const createSubject = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const name = str(req.body?.name, 120);
    if (!name) return next(new ErrorHandler("Subject name is required", 400));
    const slug = await uniqueSlug(str(req.body?.slug, 80) || name);
    const thumbnail = await resolveThumbnail(req.body?.thumbnail);
    const subject = await SubjectModel.create({
      name,
      slug,
      description: str(req.body?.description),
      order: num(req.body?.order),
      isActive: req.body?.isActive === undefined ? true : Boolean(req.body.isActive),
      ...(thumbnail ? { thumbnail } : {}),
    });
    res.status(201).json({ success: true, subject });
  }
);

// PUT /admin/subjects/:subjectId — super admin
export const updateSubject = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const subject = await SubjectModel.findById(req.params.subjectId);
    if (!subject) return next(new ErrorHandler("Subject not found", 404));
    const oldName = subject.name;
    const body = req.body ?? {};

    if (body.name !== undefined) {
      const name = str(body.name, 120);
      if (!name) return next(new ErrorHandler("Subject name is required", 400));
      subject.name = name;
    }
    if (body.slug !== undefined && str(body.slug)) {
      subject.slug = await uniqueSlug(str(body.slug, 80), String(subject._id));
    }
    if (body.description !== undefined) subject.description = str(body.description);
    if (body.order !== undefined) subject.order = num(body.order);
    if (body.isActive !== undefined) subject.isActive = Boolean(body.isActive);
    const thumbnail = await resolveThumbnail(body.thumbnail, subject.thumbnail);
    if (thumbnail) subject.thumbnail = thumbnail as any;
    await subject.save();

    // subject names are what the course mirror, subject prices and legacy
    // single-subject purchases match on — carry a rename through
    if (oldName !== subject.name) {
      const batchIds = (await CourseModel.find({ subjects: subject._id }).select("_id").lean())
        .map((b) => String(b._id));
      if (batchIds.length) {
        await CourseModel.updateMany(
          { _id: { $in: batchIds } },
          { $set: { "subjectPrices.$[p].subject": subject.name } },
          { arrayFilters: [{ "p.subject": oldName }] }
        );
        await userModel.updateMany(
          { "subjects.courseId": { $in: batchIds }, "subjects.subject": oldName },
          { $set: { "subjects.$[s].subject": subject.name } },
          { arrayFilters: [{ "s.courseId": { $in: batchIds }, "s.subject": oldName }] }
        );
      }
    }
    await rebuildMirrorsForSubject(String(subject._id));
    res.status(200).json({ success: true, subject });
  }
);

// DELETE /admin/subjects/:subjectId — super admin. Refuses while the subject
// still has chapters or belongs to a batch, so content is never lost by a
// misclick; deactivate it instead (isActive=false hides it from students).
export const deleteSubject = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const subject = await SubjectModel.findById(req.params.subjectId);
    if (!subject) return next(new ErrorHandler("Subject not found", 404));
    const [chapters, batches] = await Promise.all([
      ChapterModel.countDocuments({ subjectId: subject._id }),
      CourseModel.countDocuments({ subjects: subject._id }),
    ]);
    if (chapters > 0 || batches > 0) {
      return next(
        new ErrorHandler(
          `This subject still has ${chapters} chapter(s) and is used by ${batches} batch(es). Remove those first, or deactivate the subject.`,
          409
        )
      );
    }
    await AdminSubjectModel.deleteMany({ subjectId: subject._id });
    await LiveClassModel.updateMany({ subjectId: String(subject._id) }, { $unset: { subjectId: 1, chapterId: 1 } });
    if (subject.thumbnail?.public_id) await deleteMedia(subject.thumbnail.public_id);
    await subject.deleteOne();
    res.status(200).json({ success: true, message: "Subject deleted" });
  }
);

// ===========================================================================
// Admin: subject content (requireSubjectAccess has already run)
// ===========================================================================

const resolveContentMedia = async (content: any) => {
  const resolved = { ...content };
  if (resolved.videoUrl) {
    resolved.videoUrl = await resolvePrivateMediaUrl(resolved.videoUrl);
  }
  if (resolved.file?.url) {
    resolved.file = {
      ...resolved.file,
      url: await resolvePrivateMediaUrl(resolved.file.url),
    };
  }
  return resolved;
};

const sortedChapterTree = async (subjectId: string, includePrivate: boolean) => {
  const [chapters, contents] = await Promise.all([
    ChapterModel.find({ subjectId }).sort({ order: 1, createdAt: 1 }).lean(),
    ContentModel.find({ subjectId }).sort({ order: 1, createdAt: 1 }).lean(),
  ]);
  return Promise.all(chapters.map(async (ch) => ({
    ...ch,
    contents: await Promise.all(contents
      .filter((c) => String(c.chapterId) === String(ch._id))
      .map(async (c) =>
        includePrivate ? resolveContentMedia(c) : stripLocked(c)
      )),
  })));
};

// GET /admin/subjects/:subjectId/content
export const adminGetSubjectContent = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const subjectId = res.locals.subjectId as string;
    const subject = await SubjectModel.findById(subjectId).lean();
    if (!subject) return next(new ErrorHandler("Subject not found", 404));
    const [chapters, liveClasses] = await Promise.all([
      sortedChapterTree(subjectId, true),
      LiveClassModel.find({ subjectId }).sort({ scheduledAt: -1 }).limit(200).lean(),
    ]);
    res.status(200).json({ success: true, subject, chapters, liveClasses });
  }
);

// POST /admin/subjects/:subjectId/chapters
export const createChapter = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const subjectId = res.locals.subjectId as string;
    const title = str(req.body?.title, 200);
    if (!title) return next(new ErrorHandler("Chapter title is required", 400));
    const order =
      req.body?.order !== undefined
        ? num(req.body.order)
        : await ChapterModel.countDocuments({ subjectId });
    const chapter = await ChapterModel.create({
      subjectId,
      title,
      unit: str(req.body?.unit, 200),
      description: str(req.body?.description),
      order,
    });
    res.status(201).json({ success: true, chapter });
  }
);

// PUT /admin/chapters/:chapterId
export const updateChapter = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const chapter = await ChapterModel.findById(req.params.chapterId);
    if (!chapter) return next(new ErrorHandler("Chapter not found", 404));
    const body = req.body ?? {};
    if (body.title !== undefined) {
      const title = str(body.title, 200);
      if (!title) return next(new ErrorHandler("Chapter title is required", 400));
      chapter.title = title;
    }
    if (body.unit !== undefined) chapter.unit = str(body.unit, 200);
    if (body.description !== undefined) chapter.description = str(body.description);
    if (body.order !== undefined) chapter.order = num(body.order);
    // subjectId is never changed here — moving between subjects would bypass
    // the destination subject's permission check
    await chapter.save();
    await rebuildMirrorsForSubject(String(chapter.subjectId));
    res.status(200).json({ success: true, chapter });
  }
);

// DELETE /admin/chapters/:chapterId — removes its content (and hosted files)
export const deleteChapter = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const chapter = await ChapterModel.findById(req.params.chapterId);
    if (!chapter) return next(new ErrorHandler("Chapter not found", 404));
    const contents = await ContentModel.find({ chapterId: chapter._id }).lean();
    await Promise.all(contents.map(deleteContentMedia));
    await ContentModel.deleteMany({ chapterId: chapter._id });
    await LiveClassModel.updateMany({ chapterId: String(chapter._id) }, { $unset: { chapterId: 1 } });
    await chapter.deleteOne();
    await rebuildMirrorsForSubject(String(chapter.subjectId));
    res.status(200).json({ success: true, message: "Chapter deleted" });
  }
);

// PUT /admin/subjects/:subjectId/reorder { chapters: [ids], contents: { chapterId: [ids] } }
export const reorderSubject = CatchAsyncError(
  async (req: Request, res: Response) => {
    const subjectId = res.locals.subjectId as string;
    const chapters: unknown[] = Array.isArray(req.body?.chapters) ? req.body.chapters : [];
    await Promise.all(
      chapters.filter(isId).map((id, i) =>
        ChapterModel.updateOne({ _id: id, subjectId }, { $set: { order: i } })
      )
    );
    const contents = req.body?.contents && typeof req.body.contents === "object" ? req.body.contents : {};
    for (const [chapterId, ids] of Object.entries(contents)) {
      if (!isId(chapterId) || !Array.isArray(ids)) continue;
      await Promise.all(
        (ids as unknown[]).filter(isId).map((id, i) =>
          ContentModel.updateOne({ _id: id, subjectId, chapterId }, { $set: { order: i } })
        )
      );
    }
    await rebuildMirrorsForSubject(subjectId);
    res.status(200).json({ success: true });
  }
);

const deleteContentMedia = async (c: any) => {
  if (c?.videoPublicId) await deleteMedia(c.videoPublicId);
  if (c?.file?.public_id) await deleteMedia(c.file.public_id);
  if (c?.videoThumbnail?.public_id) await deleteMedia(c.videoThumbnail.public_id);
};

const parseLinks = (input: unknown) =>
  Array.isArray(input)
    ? input
        .map((l: any) => ({ title: str(l?.title, 200), url: str(l?.url, 2000) }))
        .filter((l) => l.url)
    : [];

// file for a pdf item: an already-uploaded {public_id,url}, or a data URL
const resolveFile = async (input: any) => {
  if (!input) return undefined;
  if (typeof input === "object" && input.url) {
    if (String(input.url).startsWith("data:")) {
      const media = await uploadMedia(input.url, { folder: "courses/subjects", mimeType: "application/pdf" });
      return { public_id: media.public_id, url: media.secure_url };
    }
    return { public_id: input.public_id, url: String(input.url) };
  }
  if (typeof input === "string" && input.startsWith("data:")) {
    const media = await uploadMedia(input, { folder: "courses/subjects", mimeType: "application/pdf" });
    return { public_id: media.public_id, url: media.secure_url };
  }
  if (typeof input === "string" && /^https?:\/\//i.test(input)) return { url: input };
  return undefined;
};

const applyContentFields = async (target: any, body: any) => {
  if (body.title !== undefined) target.title = str(body.title, 300);
  if (body.description !== undefined) target.description = str(body.description, 20000);
  if (body.order !== undefined) target.order = num(body.order);
  if (body.isPreview !== undefined) target.isPreview = Boolean(body.isPreview);
  if (target.type === "video") {
    if (body.videoUrl !== undefined) target.videoUrl = str(body.videoUrl, 2000);
    if (body.videoPlayer !== undefined) target.videoPlayer = str(body.videoPlayer, 50);
    if (body.videoLength !== undefined) target.videoLength = Math.max(0, num(body.videoLength));
    if (body.videoPublicId !== undefined) target.videoPublicId = str(body.videoPublicId, 200) || undefined;
    if (body.videoThumbnail !== undefined) {
      target.videoThumbnail = await resolveThumbnail(body.videoThumbnail, target.videoThumbnail);
    }
    if (body.links !== undefined) target.links = parseLinks(body.links);
    if (body.suggestion !== undefined) target.suggestion = str(body.suggestion, 5000);
  } else {
    if (body.materialKind !== undefined) {
      target.materialKind = body.materialKind === "slide" ? "slide" : "note";
    }
    if (body.file !== undefined) {
      const file = await resolveFile(body.file);
      if (file) {
        if (target.file?.public_id && target.file.public_id !== file.public_id) {
          await deleteMedia(target.file.public_id);
        }
        target.file = file;
      }
    }
  }
};

// POST /admin/chapters/:chapterId/contents
export const createContent = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const chapter = await ChapterModel.findById(req.params.chapterId).lean();
    if (!chapter) return next(new ErrorHandler("Chapter not found", 404));
    const body = req.body ?? {};
    const type = body.type === "pdf" ? "pdf" : body.type === "video" ? "video" : null;
    if (!type) return next(new ErrorHandler("type must be video or pdf", 400));
    if (!str(body.title)) return next(new ErrorHandler("Title is required", 400));

    const content: any = new ContentModel({
      subjectId: chapter.subjectId,
      chapterId: chapter._id,
      type,
      title: "",
      createdBy: String(req.user?._id),
      order:
        body.order !== undefined
          ? num(body.order)
          : await ContentModel.countDocuments({ chapterId: chapter._id }),
    });
    await applyContentFields(content, { ...body, order: undefined });
    if (type === "video" && !content.videoUrl) {
      return next(new ErrorHandler("A video URL or upload is required", 400));
    }
    if (type === "pdf" && !content.file?.url) {
      return next(new ErrorHandler("A PDF file is required", 400));
    }
    await content.save();
    await rebuildMirrorsForSubject(String(chapter.subjectId));
    res.status(201).json({ success: true, content });
  }
);

// PUT /admin/contents/:contentId — may move to another chapter of the SAME subject
export const updateContent = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const content: any = await ContentModel.findById(req.params.contentId);
    if (!content) return next(new ErrorHandler("Content not found", 404));
    const body = req.body ?? {};
    if (body.chapterId !== undefined && String(body.chapterId) !== String(content.chapterId)) {
      if (!isId(body.chapterId)) return next(new ErrorHandler("Invalid chapter", 400));
      const target = await ChapterModel.findById(body.chapterId).select("subjectId").lean();
      if (!target) return next(new ErrorHandler("Chapter not found", 404));
      if (String(target.subjectId) !== String(content.subjectId)) {
        return next(new ErrorHandler("Content can only move within its own subject", 403));
      }
      content.chapterId = target._id;
    }
    await applyContentFields(content, body);
    if (!content.title) return next(new ErrorHandler("Title is required", 400));
    await content.save();
    await rebuildMirrorsForSubject(String(content.subjectId));
    res.status(200).json({ success: true, content });
  }
);

// DELETE /admin/contents/:contentId
export const deleteContent = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const content = await ContentModel.findById(req.params.contentId);
    if (!content) return next(new ErrorHandler("Content not found", 404));
    await deleteContentMedia(content);
    await content.deleteOne();
    await rebuildMirrorsForSubject(String(content.subjectId));
    res.status(200).json({ success: true, message: "Content deleted" });
  }
);

// POST /admin/subjects/:subjectId/upload (multipart "file") — video or PDF,
// streamed from a multer temp file to the drive-api like course videos are
export const uploadSubjectFile = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const file = req.file;
    if (!file) return next(new ErrorHandler("Please choose a file to upload", 400));
    try {
      const isVideo = file.mimetype.startsWith("video/");
      const isPdf = file.mimetype === "application/pdf";
      if (!isVideo && !isPdf) {
        return next(new ErrorHandler("Only video or PDF files can be uploaded", 400));
      }
      const ext = path.extname(file.originalname) || (isVideo ? ".mp4" : ".pdf");
      const media = await uploadMediaFile(file.path, {
        fileName: `subject-${slugify(res.locals.subjectId)}-${isVideo ? "video" : "pdf"}-${Date.now()}${ext}`,
        mimeType: file.mimetype,
        folder: "courses/subjects",
      });
      res.status(201).json({
        success: true,
        file: {
          kind: isVideo ? "video" : "pdf",
          public_id: media.public_id,
          url: media.secure_url,
          thumbnail_url: media.thumbnail_url,
          provider: media.provider,
          object_key: media.object_key,
        },
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 500));
    } finally {
      fs.promises.unlink(file.path).catch(() => {});
    }
  }
);

// ===========================================================================
// Student: subject-wise browsing inside a batch
// ===========================================================================

// what a viewer without access may see of a content item
const stripLocked = (c: any) => {
  const { videoUrl, file, links, suggestion, videoPublicId, ...rest } = c;
  return { ...rest, locked: true };
};

const loadBatch = async (id: string) => {
  if (!isId(id)) throw new ErrorHandler("Invalid batch id", 400);
  const course = await CourseModel.findById(id)
    .select("name description price estimatedPrice thumbnail subjects usesSubjects validityDays subjectPrices courseData.subject courseData._id categories level")
    .lean();
  if (!course) throw new ErrorHandler("Batch not found", 404);
  return course;
};

// which subjects of this batch the viewer may open
const unlockedSubjectNames = async (user: any, course: any, subjects: any[]) => {
  const access = getCourseAccess(user, course);
  const names = new Set<string>(access.full ? subjects.map((s) => s.name) : access.subjects);
  // a teacher may preview their own subjects
  if (user && !access.full) {
    for (const s of subjects) {
      if (!names.has(s.name) && (await canManageSubject(user, String(s._id)))) names.add(s.name);
    }
  }
  return { full: access.full, names };
};

const accessExpiry = (user: any, courseId: string) => {
  const entry = (user?.courses ?? []).find(
    (c: any) => String(c?.courseId ?? c?._id) === String(courseId)
  );
  return entry?.expiresAt ?? null;
};

// GET /batches/:id/subjects — batch overview with lock state per subject
export const getBatchSubjects = CatchAsyncError(
  async (req: Request, res: Response) => {
    const course: any = await loadBatch(req.params.id);
    const subjectIds = (course.subjects ?? []).map(String);
    const subjects = await SubjectModel.find({ _id: { $in: subjectIds }, isActive: true }).lean();
    const ordered = subjectIds
      .map((id: string) => subjects.find((s) => String(s._id) === id))
      .filter(Boolean) as any[];
    const stats = await subjectStats(ordered.map((s) => String(s._id)));
    const { full, names } = await unlockedSubjectNames(req.user, course, ordered);
    const expiresAt = accessExpiry(req.user, String(course._id));

    res.status(200).json({
      success: true,
      batch: {
        _id: course._id,
        name: course.name,
        description: course.description,
        price: course.price,
        estimatedPrice: course.estimatedPrice,
        thumbnail: course.thumbnail,
        validityDays: course.validityDays ?? null,
      },
      access: {
        full,
        owned: canAccessCourse(req.user, course),
        expiresAt,
        expired: Boolean(expiresAt && new Date(expiresAt).getTime() <= Date.now()),
      },
      subjects: ordered.map((s) => ({
        _id: s._id,
        name: s.name,
        slug: s.slug,
        description: s.description,
        thumbnail: s.thumbnail,
        stats: stats.get(String(s._id)),
        locked: !names.has(s.name),
      })),
    });
  }
);

// GET /batches/:id/subjects/:subjectId — chapters → videos/notes/live classes.
// Locked viewers get the outline only (no video/file URLs) except preview items.
export const getBatchSubjectContent = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const course: any = await loadBatch(req.params.id);
    const subjectId = req.params.subjectId;
    if (!isId(subjectId) || !(course.subjects ?? []).map(String).includes(subjectId)) {
      return next(new ErrorHandler("This subject is not part of this batch", 404));
    }
    const subject = await SubjectModel.findOne({ _id: subjectId, isActive: true }).lean();
    if (!subject) return next(new ErrorHandler("Subject not found", 404));

    const { names } = await unlockedSubjectNames(req.user, course, [subject]);
    const unlocked = names.has(subject.name);

    const [chapters, contents, liveClasses] = await Promise.all([
      ChapterModel.find({ subjectId }).sort({ order: 1, createdAt: 1 }).lean(),
      ContentModel.find({ subjectId }).sort({ order: 1, createdAt: 1 }).lean(),
      LiveClassModel.find({ subjectId, status: { $ne: "cancelled" } })
        .sort({ scheduledAt: -1 })
        .limit(100)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      batch: { _id: course._id, name: course.name, price: course.price },
      subject: {
        _id: subject._id,
        name: subject.name,
        slug: subject.slug,
        description: subject.description,
        thumbnail: subject.thumbnail,
      },
      unlocked,
      chapters: await Promise.all(chapters.map(async (ch) => ({
        _id: ch._id,
        title: ch.title,
        unit: ch.unit,
        description: ch.description,
        contents: await Promise.all(contents
          .filter((c) => String(c.chapterId) === String(ch._id))
          .map(async (c) => {
            const { videoPublicId, createdBy, ...pub } = c as any;
            return unlocked || c.isPreview
              ? { ...(await resolveContentMedia(pub)), locked: false }
              : stripLocked(c);
          })),
      }))),
      liveClasses: liveClasses.map((lc) => ({
        _id: lc._id,
        title: lc.title,
        description: lc.description,
        chapterId: lc.chapterId,
        scheduledAt: lc.scheduledAt,
        durationMinutes: lc.durationMinutes,
        status: lc.status,
        hasMeeting: Boolean(lc.zoomMeetingId),
        locked: !unlocked,
      })),
    });
  }
);

// ===========================================================================
// Batches: subject selection helpers used by course create/edit
// ===========================================================================

// validated, de-duplicated subject ids in the admin's chosen order
export const parseBatchSubjects = async (input: unknown): Promise<string[] | null> => {
  if (input === undefined) return null;
  if (!Array.isArray(input)) throw new ErrorHandler("subjects must be a list of subject ids", 400);
  const ids = Array.from(new Set(input.map((x: any) => String(x?._id ?? x))));
  if (ids.some((id) => !isId(id))) throw new ErrorHandler("Invalid subject id", 400);
  const found = await SubjectModel.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) throw new ErrorHandler("One or more subjects do not exist", 400);
  return ids;
};

export { rebuildCourseMirror, isSuperAdmin };
