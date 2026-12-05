import express from "express";
import multer from "multer";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  adminSensitiveLimiter,
  uploadLimiter,
} from "../utils/rateLimit";
import {
  bulkImportQuiz,
  deleteQuiz,
  downloadQuizTemplate,
  getAdminQuiz,
  editQuiz,
  getAdminQuizzes,
  getAllQuizzes,
  getQuizCategories,
  getSingleQuiz,
  uploadQuiz,
  uploadQuizImage,
} from "../controllers/quiz.controller";

const quizRouter = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// public
quizRouter.get("/get-quizzes", getAllQuizzes);
quizRouter.get("/get-quiz-categories", getQuizCategories);
quizRouter.get("/get-quiz/:id", getSingleQuiz);

// admin — single quiz CRUD
quizRouter.post(
  "/create-quiz",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadQuiz
);
quizRouter.put(
  "/edit-quiz/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  editQuiz
);
quizRouter.delete(
  "/delete-quiz/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteQuiz
);
quizRouter.get(
  "/get-admin-quizzes",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminQuizzes
);
quizRouter.get(
  "/get-admin-quiz/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminQuiz
);

// admin — question/option images
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});
quizRouter.post(
  "/upload-quiz-image",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  imageUpload.single("image"),
  uploadQuizImage
);

// admin — bulk import
quizRouter.get(
  "/quiz-template",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  downloadQuizTemplate
);
quizRouter.post(
  "/bulk-import-quiz",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  uploadLimiter,
  upload.single("file"),
  bulkImportQuiz
);

export default quizRouter;
