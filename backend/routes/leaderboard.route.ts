import express from "express";
import { isAutheticated } from "../middleware/auth";
import {
  getLeaderboard,
  getLeaderboardCategories,
} from "../controllers/leaderboard.controller";

const leaderboardRouter = express.Router();

leaderboardRouter.get("/leaderboard", isAutheticated, getLeaderboard);
leaderboardRouter.get(
  "/leaderboard-categories",
  getLeaderboardCategories
);

export default leaderboardRouter;
