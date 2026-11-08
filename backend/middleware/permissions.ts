import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import ErrorHandler from "../utils/ErrorHandler";
import AdminSubjectModel from "../models/adminSubject.model";
import ChapterModel from "../models/chapter.model";
import ContentModel from "../models/content.model";
import LiveClassModel from "../models/liveclass.model";

// stored role values. "admin" is kept for SUPER_ADMIN so every existing
// authorizeRoles("admin") route, web client and installed app keeps working.
export const ROLES = {
  SUPER_ADMIN: "admin",
  SUBJECT_ADMIN: "subject_admin",
  STUDENT: "user",
} as const;

export const isSuperAdmin = (user: any) => user?.role === ROLES.SUPER_ADMIN;
export const isSubjectAdmin = (user: any) => user?.role === ROLES.SUBJECT_ADMIN;

// subject ids a subject admin may manage, straight from the DB (never cached)
export const assignedSubjectIds = async (userId: string): Promise<string[]> => {
  const rows = await AdminSubjectModel.find({ userId: String(userId) })
    .select("subjectId")
    .lean();
  return rows.map((r) => String(r.subjectId));
};

// "all" for a super admin, the assigned ids for a subject admin, [] otherwise
export const managedSubjectIds = async (user: any): Promise<"all" | string[]> => {
  if (isSuperAdmin(user)) return "all";
  if (isSubjectAdmin(user) && user?._id) return assignedSubjectIds(String(user._id));
  return [];
};

export const canManageSubject = async (user: any, subjectId: string): Promise<boolean> => {
  if (isSuperAdmin(user)) return true;
  if (!subjectId || !mongoose.Types.ObjectId.isValid(subjectId)) return false;
  if (!isSubjectAdmin(user) || !user?._id) return false;
  return Boolean(
    await AdminSubjectModel.exists({ userId: String(user._id), subjectId })
  );
};

const forbidden = () =>
  new ErrorHandler("You do not have permission to manage this subject", 403);

// only SUPER_ADMIN — prices, batches, payments, students, permits, admins
export const requireSuperAdmin = (req: Request, _res: Response, next: NextFunction) => {
  if (!isSuperAdmin(req.user)) {
    return next(new ErrorHandler("Only a super admin can do this", 403));
  }
  next();
};

// SUPER_ADMIN or SUBJECT_ADMIN — the handler must still scope by subject
export const requireAdminPanel = (req: Request, _res: Response, next: NextFunction) => {
  if (!isSuperAdmin(req.user) && !isSubjectAdmin(req.user)) {
    return next(new ErrorHandler("Admin access required", 403));
  }
  next();
};

export type SubjectResolver = (req: Request) => Promise<string | null | undefined>;

// resolve the subject a request touches and 403 unless the user manages it.
// The subject is always derived from the stored record (chapter/content/live
// class) when one is addressed, so a teacher can't pass their own subjectId
// alongside another subject's chapterId. The resolved id is put in
// res.locals.subjectId for the handler.
export const requireSubjectAccess = (resolver: SubjectResolver) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!isSuperAdmin(req.user) && !isSubjectAdmin(req.user)) {
        return next(new ErrorHandler("Admin access required", 403));
      }
      const subjectId = await resolver(req);
      if (subjectId === null) {
        return next(new ErrorHandler("Not found", 404));
      }
      if (!subjectId) {
        return next(new ErrorHandler("subjectId is required", 400));
      }
      if (!(await canManageSubject(req.user, String(subjectId)))) {
        return next(forbidden());
      }
      res.locals.subjectId = String(subjectId);
      next();
    } catch (error: any) {
      next(new ErrorHandler(error?.message || "Permission check failed", 500));
    }
  };

const validId = (id: unknown): id is string =>
  typeof id === "string" && mongoose.Types.ObjectId.isValid(id);

// --- resolvers -------------------------------------------------------------
// null = the addressed record does not exist (404); undefined = not supplied

export const subjectFromParam = (name = "subjectId"): SubjectResolver => async (req) => {
  const id = req.params[name];
  return validId(id) ? id : null;
};

export const subjectFromBody = (name = "subjectId"): SubjectResolver => async (req) => {
  const id = req.body?.[name];
  if (id === undefined || id === "") return undefined;
  return validId(id) ? id : null;
};

export const subjectFromChapter = (param = "chapterId", from: "params" | "body" = "params"): SubjectResolver =>
  async (req) => {
    const id = from === "params" ? req.params[param] : req.body?.[param];
    if (!validId(id)) return from === "body" && id === undefined ? undefined : null;
    const chapter = await ChapterModel.findById(id).select("subjectId").lean();
    return chapter ? String(chapter.subjectId) : null;
  };

export const subjectFromContent = (param = "contentId"): SubjectResolver => async (req) => {
  const id = req.params[param];
  if (!validId(id)) return null;
  const content = await ContentModel.findById(id).select("subjectId").lean();
  return content ? String(content.subjectId) : null;
};

export const subjectFromLiveClass = (param = "id"): SubjectResolver => async (req) => {
  const id = req.params[param];
  if (!validId(id)) return null;
  const lc = await LiveClassModel.findById(id).select("subjectId").lean();
  if (!lc) return null;
  // untagged (course/free) classes belong to the super admin only
  return lc.subjectId ? String(lc.subjectId) : "__untagged__";
};
