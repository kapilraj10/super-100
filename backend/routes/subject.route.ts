import express from "express";
import multer from "multer";
import os from "os";
import { isAutheticated, optionalAuth } from "../middleware/auth";
import {
  requireAdminPanel,
  requireSuperAdmin,
  requireSubjectAccess,
  subjectFromParam,
  subjectFromChapter,
  subjectFromContent,
} from "../middleware/permissions";
import {
  adminGetSubjectContent,
  adminListSubjects,
  createChapter,
  createContent,
  createSubject,
  deleteChapter,
  deleteContent,
  deleteSubject,
  getBatchSubjectContent,
  getBatchSubjects,
  reorderSubject,
  updateChapter,
  updateContent,
  updateSubject,
  uploadSubjectFile,
} from "../controllers/subject.controller";
import {
  createSubjectAdmin,
  listSubjectAdmins,
  myAdminPermissions,
  removeSubjectAdmin,
  updateSubjectAdminSubjects,
} from "../controllers/subjectAdmin.controller";
import {
  adminSensitiveLimiter,
  uploadLimiter,
} from "../utils/rateLimit";
import ErrorHandler from "../utils/ErrorHandler";
import {
  cancelUpload,
  completeUpload,
  createUploadPartUrl,
  initiateSubjectMediaUpload,
} from "../controllers/r2Upload.controller";

const subjectRouter = express.Router();

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 10 * 1024 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith("video/") && file.mimetype !== "application/pdf") {
      callback(new ErrorHandler("Only video or PDF files can be uploaded", 400));
      return;
    }
    callback(null, true);
  },
});

const subjectParam = requireSubjectAccess(subjectFromParam("subjectId"));
const chapterParam = requireSubjectAccess(subjectFromChapter("chapterId"));
const contentParam = requireSubjectAccess(subjectFromContent("contentId"));

// --- who am I (admin panel menus) ---
subjectRouter.get(
  "/admin/me/permissions",
  isAutheticated,
  adminSensitiveLimiter,
  myAdminPermissions
);

// --- subjects: list is scoped; create/edit/delete is super admin only ---
subjectRouter.get(
  "/admin/subjects",
  isAutheticated,
  requireAdminPanel,
  adminSensitiveLimiter,
  adminListSubjects
);
subjectRouter.post(
  "/admin/subjects",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  createSubject
);
subjectRouter.put(
  "/admin/subjects/:subjectId",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  updateSubject
);
subjectRouter.delete(
  "/admin/subjects/:subjectId",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  deleteSubject
);

// --- subject content: super admin, or a subject admin assigned to it ---
subjectRouter.get(
  "/admin/subjects/:subjectId/content",
  isAutheticated,
  subjectParam,
  adminSensitiveLimiter,
  adminGetSubjectContent
);
subjectRouter.put(
  "/admin/subjects/:subjectId/reorder",
  isAutheticated,
  subjectParam,
  adminSensitiveLimiter,
  reorderSubject
);
subjectRouter.post(
  "/admin/subjects/:subjectId/upload",
  isAutheticated,
  subjectParam, // permission first so unauthorised uploads never hit disk
  adminSensitiveLimiter,
  uploadLimiter,
  upload.single("file"),
  uploadSubjectFile
);
subjectRouter.post(
  "/admin/subjects/:subjectId/upload/multipart/initiate",
  isAutheticated,
  subjectParam,
  adminSensitiveLimiter,
  uploadLimiter,
  initiateSubjectMediaUpload
);
subjectRouter.post(
  "/admin/media-uploads/:uploadSessionId/part-url",
  isAutheticated,
  requireAdminPanel,
  createUploadPartUrl
);
subjectRouter.post(
  "/admin/media-uploads/:uploadSessionId/complete",
  isAutheticated,
  requireAdminPanel,
  adminSensitiveLimiter,
  completeUpload
);
subjectRouter.delete(
  "/admin/media-uploads/:uploadSessionId",
  isAutheticated,
  requireAdminPanel,
  adminSensitiveLimiter,
  cancelUpload
);
subjectRouter.post(
  "/admin/subjects/:subjectId/chapters",
  isAutheticated,
  subjectParam,
  adminSensitiveLimiter,
  createChapter
);
subjectRouter.put(
  "/admin/chapters/:chapterId",
  isAutheticated,
  chapterParam,
  adminSensitiveLimiter,
  updateChapter
);
subjectRouter.delete(
  "/admin/chapters/:chapterId",
  isAutheticated,
  chapterParam,
  adminSensitiveLimiter,
  deleteChapter
);
subjectRouter.post(
  "/admin/chapters/:chapterId/contents",
  isAutheticated,
  chapterParam,
  adminSensitiveLimiter,
  createContent
);
subjectRouter.put(
  "/admin/contents/:contentId",
  isAutheticated,
  contentParam,
  adminSensitiveLimiter,
  updateContent
);
subjectRouter.delete(
  "/admin/contents/:contentId",
  isAutheticated,
  contentParam,
  adminSensitiveLimiter,
  deleteContent
);

// --- subject admins (teachers): super admin only ---
subjectRouter.get(
  "/admin/subject-admins",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  listSubjectAdmins
);
subjectRouter.post(
  "/admin/subject-admins",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  createSubjectAdmin
);
subjectRouter.put(
  "/admin/subject-admins/:userId/subjects",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  updateSubjectAdminSubjects
);
subjectRouter.delete(
  "/admin/subject-admins/:userId",
  isAutheticated,
  requireSuperAdmin,
  adminSensitiveLimiter,
  removeSubjectAdmin
);

// --- students: subject-wise browsing inside a batch ---
subjectRouter.get("/batches/:id/subjects", optionalAuth, getBatchSubjects);
subjectRouter.get("/batches/:id/subjects/:subjectId", optionalAuth, getBatchSubjectContent);

export default subjectRouter;
