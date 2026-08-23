import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import NotificationModel from "../models/notification.Model";

// current user's notifications
export const getMyNotifications = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.user?._id);
      const limit = Math.min(Number(req.query.limit) || 50, 100);

      const [notifications, unreadCount] = await Promise.all([
        NotificationModel.find({ userId })
          .sort({ createdAt: -1 })
          .limit(limit),
        NotificationModel.countDocuments({ userId, status: "unread" }),
      ]);

      res.status(200).json({
        success: true,
        notifications,
        unreadCount,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// mark one of my notifications as read — ownership enforced
export const updateMyNotification = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const notification = await NotificationModel.findOneAndUpdate(
        { _id: id, userId: String(req.user?._id) },
        { status: "read" },
        { new: true }
      );

      if (!notification) {
        return next(new ErrorHandler("Notification not found", 404));
      }

      res.status(200).json({
        success: true,
        notification,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// mark all my notifications as read
export const markAllMyNotificationsRead = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await NotificationModel.updateMany(
        { userId: String(req.user?._id), status: "unread" },
        { status: "read" }
      );

      res.status(200).json({
        success: true,
        message: "All notifications marked as read",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// delete one of my notifications — ownership enforced
export const deleteMyNotification = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const result = await NotificationModel.deleteOne({
        _id: id,
        userId: String(req.user?._id),
      });

      if (result.deletedCount === 0) {
        return next(new ErrorHandler("Notification not found", 404));
      }

      res.status(200).json({
        success: true,
        message: "Notification deleted",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
