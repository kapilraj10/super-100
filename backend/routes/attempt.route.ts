import express from "express";
import { isAutheticated } from "../middleware/auth";
import {
  getAttemptById,
  getMyAttempts,
  startAttempt,
  submitAttempt,
} from "../controllers/attempt.controller";

const attemptRouter = express.Router();

attemptRouter.post("/start-attempt", isAutheticated, startAttempt);
attemptRouter.post("/attempts/:id/submit", isAutheticated, submitAttempt);
attemptRouter.get("/attempts/:id", isAutheticated, getAttemptById);
attemptRouter.get("/my-attempts", isAutheticated, getMyAttempts);

export default attemptRouter;
