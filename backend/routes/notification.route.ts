import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { getNotifications, updateNotification } from "../controllers/notification.controller";
import { adminSensitiveLimiter } from "../utils/rateLimit";
const notificationRoute = express.Router();

notificationRoute.get(
  "/get-all-notifications",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getNotifications
);
notificationRoute.put(
  "/update-notification/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updateNotification
);

export default notificationRoute;
