import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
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

aboutRouter.put("/admin/about", isAutheticated, authorizeRoles("admin"), updateAboutPage);
aboutRouter.get("/admin/team-members", isAutheticated, authorizeRoles("admin"), getAdminTeamMembers);
aboutRouter.post("/admin/team-member", isAutheticated, authorizeRoles("admin"), createTeamMember);
aboutRouter.put("/admin/team-member/:id", isAutheticated, authorizeRoles("admin"), updateTeamMember);
aboutRouter.delete("/admin/team-member/:id", isAutheticated, authorizeRoles("admin"), deleteTeamMember);

export default aboutRouter;
