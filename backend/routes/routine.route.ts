import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { adminSensitiveLimiter } from "../utils/rateLimit";
import {
  createRoutine,
  deleteRoutine,
  getAdminRoutines,
  getRoutines,
  updateRoutine,
} from "../controllers/routine.controller";

const routineRouter = express.Router();

routineRouter.get("/routines", isAutheticated, getRoutines);

routineRouter.get(
  "/admin/routines",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminRoutines
);
routineRouter.post(
  "/admin/routine",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createRoutine
);
routineRouter.put(
  "/admin/routine/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updateRoutine
);
routineRouter.delete(
  "/admin/routine/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteRoutine
);

export default routineRouter;
