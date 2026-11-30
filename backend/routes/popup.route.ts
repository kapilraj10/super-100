import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { adminSensitiveLimiter } from "../utils/rateLimit";
import {
  createPopup,
  deletePopup,
  getActivePopup,
  getAdminPopups,
  updatePopupStatus,
} from "../controllers/popup.controller";

const popupRouter = express.Router();

// public
popupRouter.get("/active-popup", getActivePopup);

// admin
popupRouter.post(
  "/create-popup",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createPopup
);
popupRouter.get(
  "/admin/popups",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminPopups
);
popupRouter.put(
  "/popup-status/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updatePopupStatus
);
popupRouter.delete(
  "/delete-popup/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deletePopup
);

export default popupRouter;
