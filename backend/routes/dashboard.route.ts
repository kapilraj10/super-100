import express from "express";
import { isAutheticated, authorizeRoles } from "../middleware/auth";
import {
  getUserDashboard,
  getMyAnalytics,
  getUserStudyAnalytics,
} from "../controllers/dashboard.controller";

const dashboardRouter = express.Router();

dashboardRouter.get("/my-dashboard", isAutheticated, getUserDashboard);
dashboardRouter.get("/my-analytics", isAutheticated, getMyAnalytics);
dashboardRouter.get(
  "/user-study/:userId",
  isAutheticated,
  authorizeRoles("admin"),
  getUserStudyAnalytics
);

export default dashboardRouter;