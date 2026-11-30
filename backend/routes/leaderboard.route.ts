import express from "express";
import { authorizeRoles, isAutheticated, optionalAuth } from "../middleware/auth";
import {
  getLeaderboard,
  getLeaderboardCategories,
} from "../controllers/leaderboard.controller";
import {
  createCeeRanker,
  deleteCeeRanker,
  getAdminCeeRankers,
  getCeeRankers,
  updateCeeRanker,
} from "../controllers/ceeRanker.controller";
import { adminSensitiveLimiter } from "../utils/rateLimit";

const leaderboardRouter = express.Router();

// public — personalises `me` only when a valid token is provided
leaderboardRouter.get("/leaderboard", optionalAuth, getLeaderboard);
leaderboardRouter.get(
  "/leaderboard-categories",
  getLeaderboardCategories
);

// CEE toppers ("CEE rankers") — managed by the admin, public to read
leaderboardRouter.get("/cee-rankers", getCeeRankers);
leaderboardRouter.get(
  "/admin/cee-rankers",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminCeeRankers
);
leaderboardRouter.post(
  "/admin/cee-ranker",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createCeeRanker
);
leaderboardRouter.put(
  "/admin/cee-ranker/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updateCeeRanker
);
leaderboardRouter.delete(
  "/admin/cee-ranker/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteCeeRanker
);

export default leaderboardRouter;
