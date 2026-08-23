import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  deleteQuiz,
  editQuiz,
  getAdminQuizzes,
  getAllQuizzes,
  getQuizCategories,
  getSingleQuiz,
  uploadQuiz,
} from "../controllers/quiz.controller";

const quizRouter = express.Router();

// public
quizRouter.get("/get-quizzes", getAllQuizzes);
quizRouter.get("/get-quiz-categories", getQuizCategories);
quizRouter.get("/get-quiz/:id", getSingleQuiz);

// admin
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

export default quizRouter;
