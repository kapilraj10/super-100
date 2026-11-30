import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { adminSensitiveLimiter } from "../utils/rateLimit";
import { createLayout, editLayout, getLayoutByType } from "../controllers/layout.controller";
const layoutRouter = express.Router();

layoutRouter.post(
  "/create-layout",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createLayout
);

layoutRouter.put(
  "/edit-layout",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  editLayout
);

layoutRouter.get("/get-layout/:type",getLayoutByType);


export default layoutRouter;