import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import CeeRankerModel from "../models/ceeRanker.model";
import { deleteMedia, uploadMedia } from "../utils/media";

const IMAGE = /^data:image\/(png|jpe?g|webp);base64,/i;

interface RankerBody {
  name?: string;
  rank?: number | string;
  year?: number | string;
  score?: number | string | null;
  college?: string;
  district?: string;
  message?: string;
  isPublished?: boolean;
  // data URL of a new photo; null removes the current one
  photo?: string | null;
}

const uploadPhoto = async (dataUrl: string) => {
  if (!IMAGE.test(dataUrl)) {
    throw new ErrorHandler("Photo must be a PNG, JPG or WEBP image", 400);
  }
  const uploaded = await uploadMedia(dataUrl, { folder: "cee-rankers" });
  return { public_id: uploaded.public_id, url: uploaded.secure_url };
};

// validates and normalises the editable fields present in the body
const readFields = (body: RankerBody, requireAll: boolean) => {
  const fields: Record<string, unknown> = {};
  const thisYear = new Date().getFullYear();

  if (requireAll || body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (!name) throw new ErrorHandler("Name is required", 400);
    fields.name = name.slice(0, 80);
  }
  if (requireAll || body.rank !== undefined) {
    const rank = Number(body.rank);
    if (!Number.isInteger(rank) || rank < 1) {
      throw new ErrorHandler("Rank must be a whole number (1 or more)", 400);
    }
    fields.rank = rank;
  }
  if (requireAll || body.year !== undefined) {
    const year = Number(body.year);
    // CEE years are given in BS (e.g. 2081) or AD (e.g. 2024)
    if (!Number.isInteger(year) || year < 1990 || year > thisYear + 60) {
      throw new ErrorHandler("Enter a valid year", 400);
    }
    fields.year = year;
  }
  if (body.score !== undefined) {
    if (body.score === null || body.score === "") {
      fields.score = undefined;
    } else {
      const score = Number(body.score);
      if (!Number.isFinite(score) || score < 0) {
        throw new ErrorHandler("Score must be a positive number", 400);
      }
      fields.score = score;
    }
  }
  if (body.college !== undefined) fields.college = String(body.college).trim().slice(0, 120);
  if (body.district !== undefined) fields.district = String(body.district).trim().slice(0, 60);
  if (body.message !== undefined) fields.message = String(body.message).trim().slice(0, 300);
  if (body.isPublished !== undefined) fields.isPublished = Boolean(body.isPublished);
  return fields;
};

// published rankers for the app, newest year first then by rank
export const getCeeRankers = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const rankers = await CeeRankerModel.find({ isPublished: true })
        .sort({ year: -1, rank: 1 })
        .lean();
      const years = [...new Set(rankers.map((r) => r.year))];
      res.status(200).json({ success: true, years, rankers });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const getAdminCeeRankers = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const rankers = await CeeRankerModel.find().sort({ year: -1, rank: 1 }).lean();
      res.status(200).json({ success: true, rankers });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const createCeeRanker = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as RankerBody;
      const fields = readFields(body, true);
      const photo = body.photo ? await uploadPhoto(body.photo) : undefined;
      const ranker = await CeeRankerModel.create({ ...fields, photo });
      res.status(201).json({ success: true, ranker });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

export const updateCeeRanker = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ranker = await CeeRankerModel.findById(req.params.id);
      if (!ranker) return next(new ErrorHandler("Ranker not found", 404));

      const body = req.body as RankerBody;
      ranker.set(readFields(body, false));

      if (typeof body.photo === "string" && body.photo) {
        const uploaded = await uploadPhoto(body.photo);
        await deleteMedia(ranker.photo?.public_id);
        ranker.photo = uploaded;
      } else if (body.photo === null && ranker.photo) {
        await deleteMedia(ranker.photo.public_id);
        ranker.set("photo", undefined);
      }

      await ranker.save();
      res.status(200).json({ success: true, ranker });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

export const deleteCeeRanker = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ranker = await CeeRankerModel.findById(req.params.id);
      if (!ranker) return next(new ErrorHandler("Ranker not found", 404));
      await deleteMedia(ranker.photo?.public_id);
      await ranker.deleteOne();
      res.status(200).json({ success: true, message: "Ranker deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
