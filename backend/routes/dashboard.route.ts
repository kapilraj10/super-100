import express from "express";
import { isAutheticated } from "../middleware/auth";
import { getUserDashboard } from "../controllers/dashboard.controller";

const dashboardRouter = express.Router();

dashboardRouter.get("/my-dashboard", isAutheticated, getUserDashboard);

export default dashboardRouter;
