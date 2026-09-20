import express from "express";
import {
  createLiveClass,
  deleteLiveClass,
  getAdminLiveClasses,
  getLiveClasses,
  updateLiveClass,
} from "../controllers/liveclass.controller";
import { authorizeRoles, isAutheticated, optionalAuth } from "../middleware/auth";

const liveClassRouter = express.Router();

liveClassRouter.post(
  "/admin/create-live-class",
  isAutheticated,
  authorizeRoles("admin"),
  createLiveClass
);

liveClassRouter.get(
  "/admin/get-live-classes",
  isAutheticated,
  authorizeRoles("admin"),
  getAdminLiveClasses
);

liveClassRouter.put(
  "/admin/update-live-class/:id",
  isAutheticated,
  authorizeRoles("admin"),
  updateLiveClass
);

liveClassRouter.delete(
  "/admin/delete-live-class/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deleteLiveClass
);

liveClassRouter.get("/get-live-classes", optionalAuth, getLiveClasses);

export default liveClassRouter;
