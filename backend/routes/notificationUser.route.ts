import express from "express";
import { isAutheticated } from "../middleware/auth";
import {
  deleteMyNotification,
  getMyNotifications,
  markAllMyNotificationsRead,
  updateMyNotification,
} from "../controllers/userNotification.controller";

const myNotificationRouter = express.Router();

myNotificationRouter.get(
  "/get-my-notifications",
  isAutheticated,
  getMyNotifications
);
myNotificationRouter.put(
  "/update-my-notification/:id",
  isAutheticated,
  updateMyNotification
);
myNotificationRouter.put(
  "/mark-all-notifications-read",
  isAutheticated,
  markAllMyNotificationsRead
);
myNotificationRouter.delete(
  "/delete-my-notification/:id",
  isAutheticated,
  deleteMyNotification
);

export default myNotificationRouter;
