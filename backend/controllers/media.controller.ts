import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import {
  createR2DownloadUrl,
  isR2ObjectKey,
} from "../services/r2Storage.service";

const publicPrefixes = ["course-images/", "images/", "thumbnails/"];

export const redirectPublicMedia = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const key = String(req.params[0] || "");
    if (!isR2ObjectKey(key)) {
      return next(new ErrorHandler("Media not found", 404));
    }

    if (!publicPrefixes.some((prefix) => key.startsWith(prefix))) {
      return next(new ErrorHandler("Private media requires authorized playback", 403));
    }

    try {
      const url = await createR2DownloadUrl(key, 300);
      res.setHeader("Cache-Control", "private, no-store");
      res.redirect(302, url);
    } catch (error) {
      return next(error);
    }
  }
);
