import express from "express";
import { isAutheticated } from "../middleware/auth";
import { getUserDashboard, getMyAnalytics } from "../controllers/dashboard.controller";

const dashboardRouter = express.Router();

dashboardRouter.get("/my-dashboard", isAutheticated, getUserDashboard);
dashboardRouter.get("/my-analytics", isAutheticated, getMyAnalytics);

export default dashboardRouter;
