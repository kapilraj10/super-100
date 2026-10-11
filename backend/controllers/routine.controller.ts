import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import RoutineModel, { IRoutineEntry } from "../models/routine.model";
import { deleteMedia, uploadMedia } from "../utils/media";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_ENTRIES = 200;
const ALLOWED_FILE = /^data:(image\/(png|jpe?g|webp)|application\/pdf);base64,/i;

interface RoutineBody {
  type?: string;
  title?: string;
  description?: string;
  entries?: unknown;
  isPublished?: boolean;
  // data URL of a new image/PDF; null removes the current file
  file?: string | null;
  fileName?: string;
}

const parseEntries = (raw: unknown): IRoutineEntry[] => {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new ErrorHandler("Entries must be a list", 400);
  if (raw.length > MAX_ENTRIES) {
    throw new ErrorHandler(`A routine can have at most ${MAX_ENTRIES} rows`, 400);
  }
  return raw.map((e: any, i) => {
    const row = i + 1;
    const day = Number(e?.day);
    const startTime = String(e?.startTime ?? "");
    const endTime = String(e?.endTime ?? "");
    const subject = String(e?.subject ?? "").trim();
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new ErrorHandler(`Row ${row}: choose a day`, 400);
    }
    if (!TIME.test(startTime) || !TIME.test(endTime)) {
      throw new ErrorHandler(`Row ${row}: enter start and end time`, 400);
    }
    if (endTime <= startTime) {
      throw new ErrorHandler(`Row ${row}: end time must be after start time`, 400);
    }
    if (!subject) throw new ErrorHandler(`Row ${row}: subject is required`, 400);
    return {
      day,
      startTime,
      endTime,
      subject: subject.slice(0, 80),
      teacher: String(e?.teacher ?? "").trim().slice(0, 80),
      note: String(e?.note ?? "").trim().slice(0, 200),
    };
  });
};

const sortEntries = (entries: IRoutineEntry[]) =>
  [...entries].sort((a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime));

const uploadRoutineFile = async (dataUrl: string, fileName?: string) => {
  if (!ALLOWED_FILE.test(dataUrl)) {
    throw new ErrorHandler("Upload a PNG, JPG, WEBP image or a PDF", 400);
  }
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(";"));
  const uploaded = await uploadMedia(dataUrl, { folder: "routine", mimeType });
  return {
    public_id: uploaded.public_id,
    url: uploaded.secure_url,
    mimeType,
    name: (fileName || "routine").slice(0, 120),
  };
};

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------

// published class + study routines for the app
export const getRoutines = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const routines = await RoutineModel.find({ isPublished: true })
        .sort({ updatedAt: -1 })
        .lean();
      res.status(200).json({ success: true, routines });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const getAdminRoutines = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const routines = await RoutineModel.find().sort({ updatedAt: -1 }).lean();
      res.status(200).json({ success: true, routines });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const createRoutine = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as RoutineBody;
      if (body.type !== "class" && body.type !== "study") {
        return next(new ErrorHandler("Choose class routine or study routine", 400));
      }
      if (!body.title?.trim()) {
        return next(new ErrorHandler("Title is required", 400));
      }
      const entries = sortEntries(parseEntries(body.entries));
      if (entries.length === 0 && !body.file) {
        return next(
          new ErrorHandler("Add at least one timetable row or upload a routine file", 400)
        );
      }

      const file = body.file ? await uploadRoutineFile(body.file, body.fileName) : undefined;

      const routine = await RoutineModel.create({
        type: body.type,
        title: body.title.trim(),
        description: body.description?.trim() ?? "",
        entries,
        file,
        isPublished: body.isPublished ?? true,
      });

      res.status(201).json({ success: true, routine });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

export const updateRoutine = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const routine = await RoutineModel.findById(req.params.id);
      if (!routine) return next(new ErrorHandler("Routine not found", 404));

      const body = req.body as RoutineBody;
      if (body.type !== undefined) {
        if (body.type !== "class" && body.type !== "study") {
          return next(new ErrorHandler("Invalid routine type", 400));
        }
        routine.type = body.type;
      }
      if (body.title !== undefined) {
        if (!body.title.trim()) return next(new ErrorHandler("Title is required", 400));
        routine.title = body.title.trim();
      }
      if (body.description !== undefined) routine.description = body.description.trim();
      if (body.isPublished !== undefined) routine.isPublished = Boolean(body.isPublished);
      if (body.entries !== undefined) {
        routine.entries = sortEntries(parseEntries(body.entries));
      }

      const willHaveFile =
        typeof body.file === "string" && body.file
          ? true
          : body.file === null
            ? false
            : Boolean(routine.file?.url);
      if (routine.entries.length === 0 && !willHaveFile) {
        return next(
          new ErrorHandler("Add at least one timetable row or upload a routine file", 400)
        );
      }

      if (body.file === null && routine.file) {
        await deleteMedia(routine.file.public_id);
        routine.file = undefined;
      } else if (typeof body.file === "string" && body.file) {
        const uploaded = await uploadRoutineFile(body.file, body.fileName);
        await deleteMedia(routine.file?.public_id);
        routine.file = uploaded;
      }

      await routine.save();
      res.status(200).json({ success: true, routine });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

export const deleteRoutine = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const routine = await RoutineModel.findById(req.params.id);
      if (!routine) return next(new ErrorHandler("Routine not found", 404));
      await deleteMedia(routine.file?.public_id);
      await routine.deleteOne();
      res.status(200).json({ success: true, message: "Routine deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
