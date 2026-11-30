import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { adminSensitiveLimiter } from "../utils/rateLimit";
import {
  createTeamMember,
  deleteTeamMember,
  getAboutPage,
  getAdminTeamMembers,
  updateAboutPage,
  updateTeamMember,
} from "../controllers/about.controller";

const aboutRouter = express.Router();

// public About page content + published team members
aboutRouter.get("/about", getAboutPage);

aboutRouter.put(
  "/admin/about",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updateAboutPage
);
aboutRouter.get(
  "/admin/team-members",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminTeamMembers
);
aboutRouter.post(
  "/admin/team-member",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createTeamMember
);
aboutRouter.put(
  "/admin/team-member/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updateTeamMember
);
aboutRouter.delete(
  "/admin/team-member/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteTeamMember
);

export default aboutRouter;
