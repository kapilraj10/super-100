import express from "express";
import multer from "multer";
import os from "os";
import {
  addAnwser,
  addQuestion,
  addReplyToReview,
  addReview,
  deleteCourse,
  editCourse,
  generateVideoUrl,
  getAdminAllCourses,
  getAllCourses,
  getAllSubjects,
  getCourseByUser,
  getCourseProgress,
  getCourseResources,
  getMyCourses,
  getSingleCourse,
  refreshVideoPlaybackUrl,
  resolveDirectVideo,
  updateCourseProgress,
  uploadCourse,
  uploadCourseVideo,
} from "../controllers/course.controller";
import { authorizeRoles, isAutheticated, optionalAuth } from "../middleware/auth";
import { requireCourseAccess } from "../middleware/courseAccess";
import {
  adminSensitiveLimiter,
  uploadLimiter,
  videoLimiter,
} from "../utils/rateLimit";
import ErrorHandler from "../utils/ErrorHandler";
import {
  initiateCourseMaterialUpload,
  initiateCourseVideoUpload,
} from "../controllers/r2Upload.controller";
const courseRouter = express.Router();

// lesson videos are streamed to a temp file on disk (not memory) before being
// forwarded to media storage
const MAX_VIDEO_BYTES = 10 * 1024 * 1024 * 1024;
const videoUpload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith("video/")) {
      callback(new ErrorHandler("Only video files can be uploaded", 400));
      return;
    }
    callback(null, true);
  },
});

courseRouter.post(
  "/create-course",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  uploadCourse
);

courseRouter.post(
  "/upload-course-video",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  videoUpload.single("video"),
  uploadCourseVideo
);

courseRouter.post(
  "/upload-course-video/multipart/initiate",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  initiateCourseVideoUpload
);

courseRouter.post(
  "/upload-course-material/multipart/initiate",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  initiateCourseMaterialUpload
);

courseRouter.put(
  "/edit-course/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  editCourse
);

courseRouter.get("/get-course/:id", getSingleCourse);

courseRouter.get("/get-courses", getAllCourses);

// subject-wise listing (each individually purchasable subject)
courseRouter.get("/get-subjects", getAllSubjects);

courseRouter.get(
  "/get-admin-courses",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminAllCourses
);

courseRouter.get(
  "/get-course-content/:id",
  isAutheticated,
  requireCourseAccess(),
  getCourseByUser
);

// linked live classes + quizzes for a course (unlocked for owners/free/admin)
courseRouter.get("/get-course-resources/:id", optionalAuth, getCourseResources);

// enrolled courses + progress tracking
courseRouter.get("/my-courses", isAutheticated, getMyCourses);
courseRouter.get(
  "/get-course-progress/:id",
  isAutheticated,
  requireCourseAccess(),
  getCourseProgress
);
courseRouter.put(
  "/update-course-progress/:id",
  isAutheticated,
  requireCourseAccess(),
  updateCourseProgress
);

courseRouter.put(
  "/add-question",
  isAutheticated,
  requireCourseAccess("body"),
  addQuestion
);

courseRouter.put(
  "/add-answer",
  isAutheticated,
  requireCourseAccess("body"),
  addAnwser
);

courseRouter.put(
  "/add-review/:id",
  isAutheticated,
  requireCourseAccess(),
  addReview
);

courseRouter.put(
  "/add-reply",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  addReplyToReview
);

courseRouter.post(
  "/getVdoCipherOTP",
  isAutheticated,
  videoLimiter,
  generateVideoUrl
);

courseRouter.post(
  "/resolve-video-url",
  isAutheticated,
  videoLimiter,
  resolveDirectVideo
);

courseRouter.post(
  "/refresh-video-playback-url",
  isAutheticated,
  videoLimiter,
  refreshVideoPlaybackUrl
);

courseRouter.delete(
  "/delete-course/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteCourse
);

export default courseRouter;
