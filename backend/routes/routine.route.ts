import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  createRoutine,
  deleteRoutine,
  getAdminRoutines,
  getRoutines,
  updateRoutine,
} from "../controllers/routine.controller";

const routineRouter = express.Router();

routineRouter.get("/routines", isAutheticated, getRoutines);

routineRouter.get("/admin/routines", isAutheticated, authorizeRoles("admin"), getAdminRoutines);
routineRouter.post("/admin/routine", isAutheticated, authorizeRoles("admin"), createRoutine);
routineRouter.put("/admin/routine/:id", isAutheticated, authorizeRoles("admin"), updateRoutine);
routineRouter.delete("/admin/routine/:id", isAutheticated, authorizeRoles("admin"), deleteRoutine);

export default routineRouter;
