import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { adminSensitiveLimiter, quizSubmissionLimiter } from "../utils/rateLimit";
import { getAdminMockResults } from "../controllers/adminMockResults.controller";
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
attemptRouter.get(
  "/admin/mock-tests/:id/results",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminMockResults
);

export default attemptRouter;
