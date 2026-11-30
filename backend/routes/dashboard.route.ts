import express from "express";
import { isAutheticated, authorizeRoles } from "../middleware/auth";
import {
  getUserDashboard,
  getMyAnalytics,
  getUserStudyAnalytics,
} from "../controllers/dashboard.controller";
import {
  getAllStudySessions,
  getMyStudySessions,
  getStudyOverview,
  logStudySession,
} from "../controllers/study.controller";
import {
  addMockTest,
  deleteMockTest,
  getMyMockTests,
} from "../controllers/mockTest.controller";
import { adminSensitiveLimiter } from "../utils/rateLimit";

const dashboardRouter = express.Router();

dashboardRouter.get("/my-dashboard", isAutheticated, getUserDashboard);
dashboardRouter.get("/my-analytics", isAutheticated, getMyAnalytics);
dashboardRouter.post("/study-session", isAutheticated, logStudySession);
dashboardRouter.get("/study-sessions", isAutheticated, getMyStudySessions);
dashboardRouter.get("/mock-tests", isAutheticated, getMyMockTests);
dashboardRouter.post("/mock-tests", isAutheticated, addMockTest);
dashboardRouter.delete("/mock-tests/:id", isAutheticated, deleteMockTest);
dashboardRouter.get(
  "/user-study/:userId",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getUserStudyAnalytics
);

dashboardRouter.get(
  "/admin/study-overview",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getStudyOverview
);
dashboardRouter.get(
  "/admin/study-sessions",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAllStudySessions
);

export default dashboardRouter;