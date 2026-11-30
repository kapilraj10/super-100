import express from "express";
import { isAutheticated } from "../middleware/auth";
import { quizSubmissionLimiter } from "../utils/rateLimit";
import {
  getAttemptById,
  getMyAttempts,
  startAttempt,
  submitAttempt,
} from "../controllers/attempt.controller";

const attemptRouter = express.Router();

attemptRouter.post(
  "/start-attempt",
  isAutheticated,
  quizSubmissionLimiter,
  startAttempt
);
attemptRouter.post(
  "/attempts/:id/submit",
  isAutheticated,
  quizSubmissionLimiter,
  submitAttempt
);
attemptRouter.get("/attempts/:id", isAutheticated, getAttemptById);
attemptRouter.get("/my-attempts", isAutheticated, getMyAttempts);

export default attemptRouter;
