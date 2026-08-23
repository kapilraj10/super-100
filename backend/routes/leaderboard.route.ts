import express from "express";
import { optionalAuth } from "../middleware/auth";
import {
  getLeaderboard,
  getLeaderboardCategories,
} from "../controllers/leaderboard.controller";

const leaderboardRouter = express.Router();

// public — personalises `me` only when a valid token is provided
leaderboardRouter.get("/leaderboard", optionalAuth, getLeaderboard);
leaderboardRouter.get(
  "/leaderboard-categories",
  getLeaderboardCategories
);

export default leaderboardRouter;
