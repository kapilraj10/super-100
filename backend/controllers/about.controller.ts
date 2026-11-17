import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import TeamMemberModel from "../models/teamMember.model";
import AboutPageModel from "../models/aboutPage.model";
import { deleteMedia, uploadMedia } from "../utils/media";

const IMAGE = /^data:image\/(png|jpe?g|webp);base64,/i;

const uploadImage = async (dataUrl: string, folder: string) => {
  if (!IMAGE.test(dataUrl)) {
    throw new ErrorHandler("Image must be a PNG, JPG or WEBP file", 400);
  }
  const uploaded = await uploadMedia(dataUrl, { folder });
  return { public_id: uploaded.public_id, url: uploaded.secure_url };
};

/* ---------------------------- About page ---------------------------- */

interface AboutBody {
  heading?: string;
  intro?: string;
  storyTitle?: string;
  story?: string;
  // data URL of a new image; null removes the current one
  image?: string | null;
}

// public: the saved About content (null fields fall back to defaults on the client)
export const getAboutPage = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [about, team] = await Promise.all([
        AboutPageModel.findOne({ key: "about" }).lean(),
        TeamMemberModel.find({ isPublished: true }).sort({ order: 1, createdAt: 1 }).lean(),
      ]);
      res.status(200).json({ success: true, about, team });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const updateAboutPage = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as AboutBody;
      const about =
        (await AboutPageModel.findOne({ key: "about" })) ||
        new AboutPageModel({ key: "about" });

      if (body.heading !== undefined) about.heading = String(body.heading).trim().slice(0, 120);
      if (body.intro !== undefined) about.intro = String(body.intro).trim().slice(0, 1000);
      if (body.storyTitle !== undefined) about.storyTitle = String(body.storyTitle).trim().slice(0, 120);
      if (body.story !== undefined) about.story = String(body.story).trim().slice(0, 5000);

      if (typeof body.image === "string" && body.image) {
        const uploaded = await uploadImage(body.image, "about");
        await deleteMedia(about.image?.public_id);
        about.image = uploaded;
      } else if (body.image === null && about.image) {
        await deleteMedia(about.image.public_id);
        about.set("image", undefined);
      }

      await about.save();
      res.status(200).json({ success: true, about });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

/* ---------------------------- Team members ---------------------------- */

interface MemberBody {
  name?: string;
  role?: string;
  bio?: string;
  order?: number | string;
  isPublished?: boolean;
  photo?: string | null;
}

const readMember = (body: MemberBody, requireAll: boolean) => {
  const fields: Record<string, unknown> = {};
  if (requireAll || body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (!name) throw new ErrorHandler("Name is required", 400);
    fields.name = name.slice(0, 80);
  }
  if (body.role !== undefined) fields.role = String(body.role).trim().slice(0, 80);
  if (body.bio !== undefined) fields.bio = String(body.bio).trim().slice(0, 400);
  if (body.order !== undefined && body.order !== "") {
    const order = Number(body.order);
    if (!Number.isFinite(order)) throw new ErrorHandler("Order must be a number", 400);
    fields.order = order;
  }
  if (body.isPublished !== undefined) fields.isPublished = Boolean(body.isPublished);
  return fields;
};

export const getAdminTeamMembers = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const members = await TeamMemberModel.find().sort({ order: 1, createdAt: 1 }).lean();
      res.status(200).json({ success: true, members });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const createTeamMember = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as MemberBody;
      const fields = readMember(body, true);
      const photo = body.photo ? await uploadImage(body.photo, "team") : undefined;
      const member = await TeamMemberModel.create({ ...fields, photo });
      res.status(201).json({ success: true, member });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

export const updateTeamMember = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const member = await TeamMemberModel.findById(req.params.id);
      if (!member) return next(new ErrorHandler("Team member not found", 404));

      const body = req.body as MemberBody;
      member.set(readMember(body, false));

      if (typeof body.photo === "string" && body.photo) {
        const uploaded = await uploadImage(body.photo, "team");
        await deleteMedia(member.photo?.public_id);
        member.photo = uploaded;
      } else if (body.photo === null && member.photo) {
        await deleteMedia(member.photo.public_id);
        member.set("photo", undefined);
      }

      await member.save();
      res.status(200).json({ success: true, member });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

export const deleteTeamMember = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const member = await TeamMemberModel.findById(req.params.id);
      if (!member) return next(new ErrorHandler("Team member not found", 404));
      await deleteMedia(member.photo?.public_id);
      await member.deleteOne();
      res.status(200).json({ success: true, message: "Team member deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
