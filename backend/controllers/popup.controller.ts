import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import PopupModel, { IPopup } from "../models/popup.model";
import NotificationModel from "../models/notification.Model";
import userModel from "../models/user.model";
import { sendPushToUsers } from "../utils/push";
import { deleteMedia, uploadMedia } from "../utils/media";

const isLink = (v: unknown) => typeof v === "string" && /^https?:\/\/\S+$/i.test(v.trim());

// in-app notification + phone push to every student. Best-effort and run in the
// background so the admin's request returns straight away.
const notifyAllStudents = async (popup: IPopup) => {
  try {
    const users = await userModel.find({ role: { $ne: "admin" } }).select("_id").lean();
    const userIds = users.map((u) => String(u._id));
    if (userIds.length === 0) return;
    const message = popup.message || popup.title;
    // insertMany skips the model's per-save push hook; pushes go out in bulk below
    await NotificationModel.insertMany(
      userIds.map((userId) => ({ title: popup.title, message, userId }))
    );
    await PopupModel.updateOne({ _id: popup._id }, { notifiedCount: userIds.length });
    await sendPushToUsers(userIds, popup.title, message, {
      type: "popup",
      popupId: String(popup._id),
    });
  } catch (error: any) {
    console.error("Popup notification failed:", error?.message ?? error);
  }
};

// create popup --- admin
export const createPopup = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { title, message, image, linkUrl, linkText, sendNotification } = req.body as {
        title?: string;
        message?: string;
        image?: string; // data URL
        linkUrl?: string;
        linkText?: string;
        sendNotification?: boolean;
      };
      if (!title?.trim()) {
        return next(new ErrorHandler("Please enter a title", 400));
      }
      if (linkUrl?.trim() && !isLink(linkUrl)) {
        return next(new ErrorHandler("Link must start with http:// or https://", 400));
      }

      let uploaded: IPopup["image"];
      if (typeof image === "string" && image.startsWith("data:image/")) {
        const media = await uploadMedia(image, { folder: "popups" });
        uploaded = { public_id: media.public_id, url: media.secure_url };
      }

      const popup = await PopupModel.create({
        title,
        message: message ?? "",
        image: uploaded,
        linkUrl: linkUrl?.trim() ?? "",
        linkText: linkText?.trim() ?? "",
      });

      if (sendNotification !== false) void notifyAllStudents(popup);

      res.status(201).json({ success: true, popup });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// all popups, newest first --- admin
export const getAdminPopups = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const popups = await PopupModel.find().sort({ createdAt: -1 });
      res.status(200).json({ success: true, popups });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// show / hide a popup on the homepage --- admin
export const updatePopupStatus = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const popup = await PopupModel.findByIdAndUpdate(
        req.params.id,
        { isActive: !!req.body.isActive },
        { new: true }
      );
      if (!popup) return next(new ErrorHandler("Popup not found", 404));
      res.status(200).json({ success: true, popup });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// delete popup --- admin
export const deletePopup = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const popup = await PopupModel.findById(req.params.id);
      if (!popup) return next(new ErrorHandler("Popup not found", 404));
      await deleteMedia(popup.image?.public_id);
      await popup.deleteOne();
      res.status(200).json({ success: true, message: "Popup deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// the newest active popup, for the homepage --- public
export const getActivePopup = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const popup = await PopupModel.findOne({ isActive: true })
        .sort({ createdAt: -1 })
        .select("title message image linkUrl linkText createdAt");
      res.status(200).json({ success: true, popup });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
