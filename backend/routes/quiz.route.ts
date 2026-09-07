import express from "express";
import multer from "multer";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  bulkImportQuiz,
  deleteQuiz,
  downloadQuizTemplate,
  editQuiz,
  getAdminQuizzes,
  getAllQuizzes,
  getQuizCategories,
  getSingleQuiz,
  uploadQuiz,
} from "../controllers/quiz.controller";

const quizRouter = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// public
quizRouter.get("/get-quizzes", getAllQuizzes);
quizRouter.get("/get-quiz-categories", getQuizCategories);
quizRouter.get("/get-quiz/:id", getSingleQuiz);

// admin — single quiz CRUD
quizRouter.post("/create-quiz", isAutheticated, authorizeRoles("admin"), uploadQuiz);
quizRouter.put("/edit-quiz/:id", isAutheticated, authorizeRoles("admin"), editQuiz);
quizRouter.delete(
  "/delete-quiz/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deleteQuiz
);
quizRouter.get(
  "/get-admin-quizzes",
  isAutheticated,
  authorizeRoles("admin"),
  getAdminQuizzes
);

// admin — bulk import
quizRouter.get(
  "/quiz-template",
  isAutheticated,
  authorizeRoles("admin"),
  downloadQuizTemplate
);
quizRouter.post(
  "/bulk-import-quiz",
  isAutheticated,
  authorizeRoles("admin"),
  upload.single("file"),
  bulkImportQuiz
);

export default quizRouter;
