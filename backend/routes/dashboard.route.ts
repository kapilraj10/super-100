import express from "express";
import { isAutheticated, authorizeRoles } from "../middleware/auth";
import {
  getUserDashboard,
  getMyAnalytics,
  getUserStudyAnalytics,
} from "../controllers/dashboard.controller";
import {
  getMyStudySessions,
  logStudySession,
} from "../controllers/study.controller";

const dashboardRouter = express.Router();

dashboardRouter.get("/my-dashboard", isAutheticated, getUserDashboard);
dashboardRouter.get("/my-analytics", isAutheticated, getMyAnalytics);
dashboardRouter.post("/study-session", isAutheticated, logStudySession);
dashboardRouter.get("/study-sessions", isAutheticated, getMyStudySessions);
dashboardRouter.get(
  "/user-study/:userId",
  isAutheticated,
  authorizeRoles("admin"),
  getUserStudyAnalytics
);

export default dashboardRouter;