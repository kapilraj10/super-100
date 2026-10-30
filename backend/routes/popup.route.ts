import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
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
popupRouter.post("/create-popup", isAutheticated, authorizeRoles("admin"), createPopup);
popupRouter.get("/admin/popups", isAutheticated, authorizeRoles("admin"), getAdminPopups);
popupRouter.put("/popup-status/:id", isAutheticated, authorizeRoles("admin"), updatePopupStatus);
popupRouter.delete("/delete-popup/:id", isAutheticated, authorizeRoles("admin"), deletePopup);

export default popupRouter;
