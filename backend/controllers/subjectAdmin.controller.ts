import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import userModel from "../models/user.model";
import SubjectModel from "../models/subject.model";
import AdminSubjectModel from "../models/adminSubject.model";
import { ROLES, assignedSubjectIds } from "../middleware/permissions";
import { redis } from "../utils/redis";
import { setCachedUser } from "../utils/session";

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// the auth middleware reads the user (incl. role) from redis — refresh it so a
// promotion/demotion applies on the user's next request, without re-login
const refreshCachedUser = async (userId: string) => {
  const user = await userModel.findById(userId);
  if (!user) return;
  const cached = await redis.get(String(userId)).catch(() => null);
  await setCachedUser(userId, user);
  if (cached) await redis.set(String(userId), JSON.stringify(user));
};

const validSubjectIds = async (input: unknown): Promise<string[]> => {
  if (!Array.isArray(input)) throw new ErrorHandler("subjectIds must be a list", 400);
  const ids = Array.from(new Set(input.map(String)));
  if (ids.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    throw new ErrorHandler("Invalid subject id", 400);
  }
  const found = await SubjectModel.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) throw new ErrorHandler("One or more subjects do not exist", 400);
  return ids;
};

const setAssignments = async (userId: string, subjectIds: string[], by: string) => {
  await AdminSubjectModel.deleteMany({ userId, subjectId: { $nin: subjectIds } });
  await Promise.all(
    subjectIds.map((subjectId) =>
      AdminSubjectModel.updateOne(
        { userId, subjectId },
        { $setOnInsert: { userId, subjectId, assignedBy: by } },
        { upsert: true }
      )
    )
  );
};

const serialize = async (users: any[]) => {
  const rows = await AdminSubjectModel.find({
    userId: { $in: users.map((u) => String(u._id)) },
  }).lean();
  const subjects = await SubjectModel.find({
    _id: { $in: rows.map((r) => r.subjectId) },
  })
    .select("name slug isActive")
    .lean();
  const subjectById = new Map(subjects.map((s) => [String(s._id), s]));
  return users.map((u) => ({
    _id: u._id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    avatar: u.avatar,
    role: u.role,
    createdAt: u.createdAt,
    subjects: rows
      .filter((r) => String(r.userId) === String(u._id))
      .map((r) => subjectById.get(String(r.subjectId)))
      .filter(Boolean),
  }));
};

// GET /admin/subject-admins
export const listSubjectAdmins = CatchAsyncError(async (_req: Request, res: Response) => {
  const users = await userModel
    .find({ role: ROLES.SUBJECT_ADMIN })
    .select("name email phone avatar role createdAt")
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({ success: true, admins: await serialize(users) });
});

// POST /admin/subject-admins { email, subjectIds, name?, password? }
// promotes an existing account, or creates a new verified one when name +
// password are given. Never touches a super admin.
export const createSubjectAdmin = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    if (!emailRe.test(email)) return next(new ErrorHandler("A valid email is required", 400));
    const subjectIds = await validSubjectIds(req.body?.subjectIds ?? []);
    if (subjectIds.length === 0) return next(new ErrorHandler("Assign at least one subject", 400));

    const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    let user = await userModel.findOne({ email: new RegExp(`^${escaped}$`, "i") });
    if (user && user.role === ROLES.SUPER_ADMIN) {
      return next(new ErrorHandler("This user is a super admin and already has full access", 409));
    }
    if (!user) {
      const name = String(req.body?.name ?? "").trim();
      const password = String(req.body?.password ?? "");
      if (!name || password.length < 6) {
        return next(
          new ErrorHandler(
            "No account uses this email. Enter a name and a password (min 6 characters) to create one.",
            404
          )
        );
      }
      user = await userModel.create({
        name,
        email,
        password,
        phone: String(req.body?.phone ?? "").trim(),
        role: ROLES.SUBJECT_ADMIN,
        isVerified: true,
      });
    } else {
      user.role = ROLES.SUBJECT_ADMIN;
      await user.save();
    }

    await setAssignments(String(user._id), subjectIds, String(req.user?._id));
    await refreshCachedUser(String(user._id));
    const [admin] = await serialize([user.toObject()]);
    res.status(201).json({ success: true, admin });
  }
);

// PUT /admin/subject-admins/:userId/subjects { subjectIds } — replaces the set
export const updateSubjectAdminSubjects = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return next(new ErrorHandler("Invalid user id", 400));
    const user = await userModel.findById(userId);
    if (!user || user.role !== ROLES.SUBJECT_ADMIN) {
      return next(new ErrorHandler("Subject admin not found", 404));
    }
    const subjectIds = await validSubjectIds(req.body?.subjectIds ?? []);
    await setAssignments(userId, subjectIds, String(req.user?._id));
    const [admin] = await serialize([user.toObject()]);
    res.status(200).json({ success: true, admin });
  }
);

// DELETE /admin/subject-admins/:userId — demote to student, drop assignments
export const removeSubjectAdmin = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return next(new ErrorHandler("Invalid user id", 400));
    const user = await userModel.findById(userId);
    if (!user || user.role !== ROLES.SUBJECT_ADMIN) {
      return next(new ErrorHandler("Subject admin not found", 404));
    }
    user.role = ROLES.STUDENT;
    await user.save();
    await AdminSubjectModel.deleteMany({ userId });
    await refreshCachedUser(userId);
    res.status(200).json({ success: true, message: "Subject admin removed" });
  }
);

// GET /admin/me/permissions — what the logged-in admin may use (drives the
// admin panel menus; the backend still enforces every route)
export const myAdminPermissions = CatchAsyncError(async (req: Request, res: Response) => {
  const role = req.user?.role;
  if (role === ROLES.SUPER_ADMIN) {
    return res.status(200).json({ success: true, role, superAdmin: true, subjects: "all" });
  }
  const ids = role === ROLES.SUBJECT_ADMIN ? await assignedSubjectIds(String(req.user?._id)) : [];
  const subjects = await SubjectModel.find({ _id: { $in: ids } }).select("name slug isActive").lean();
  res.status(200).json({ success: true, role, superAdmin: false, subjects });
});
