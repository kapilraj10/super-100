import express from "express";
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
  getCourseByUser,
  getCourseProgress,
  getCourseResources,
  getMyCourses,
  getSingleCourse,
  resolveDirectVideo,
  updateCourseProgress,
  uploadCourse,
} from "../controllers/course.controller";
import { authorizeRoles, isAutheticated, optionalAuth } from "../middleware/auth";
const courseRouter = express.Router();

courseRouter.post(
  "/create-course",
  isAutheticated,
  authorizeRoles("admin"),
  uploadCourse
);

courseRouter.put(
  "/edit-course/:id",
  isAutheticated,
  authorizeRoles("admin"),
  editCourse
);

courseRouter.get("/get-course/:id", getSingleCourse);

courseRouter.get("/get-courses", getAllCourses);

courseRouter.get(
  "/get-admin-courses",
  isAutheticated,
  authorizeRoles("admin"),
  getAdminAllCourses
);

courseRouter.get("/get-course-content/:id", isAutheticated, getCourseByUser);

// linked live classes + quizzes for a course (unlocked for owners/free/admin)
courseRouter.get("/get-course-resources/:id", optionalAuth, getCourseResources);

// enrolled courses + progress tracking
courseRouter.get("/my-courses", isAutheticated, getMyCourses);
courseRouter.get("/get-course-progress/:id", isAutheticated, getCourseProgress);
courseRouter.put(
  "/update-course-progress/:id",
  isAutheticated,
  updateCourseProgress
);

courseRouter.put("/add-question", isAutheticated, addQuestion);

courseRouter.put("/add-answer", isAutheticated, addAnwser);

courseRouter.put("/add-review/:id", isAutheticated, addReview);

courseRouter.put(
  "/add-reply",
  isAutheticated,
  authorizeRoles("admin"),
  addReplyToReview
);

courseRouter.post("/getVdoCipherOTP", generateVideoUrl);

// exchange a VdoCipher video ID for a directly playable stream URL (native apps).
// optionalAuth so the demo/preview video can be previewed before login+purchase;
// the VdoCipher secret stays server-side and an id is required either way.
courseRouter.post("/resolve-video-url", optionalAuth, resolveDirectVideo);

courseRouter.delete(
  "/delete-course/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deleteCourse
);

export default courseRouter;
