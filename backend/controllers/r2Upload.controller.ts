import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import R2UploadModel, { IR2Upload, R2UploadPurpose } from "../models/r2Upload.model";
import {
  abortR2MultipartUpload,
  completeR2MultipartUpload,
  createR2UploadPartUrl,
  getR2ObjectMetadata,
  initiateR2MultipartUpload,
  mediaUrlForKey,
  deleteR2Object,
} from "../services/r2Storage.service";
import { canManageSubject } from "../middleware/permissions";
import { createMediaObjectKey, validateMediaType } from "../utils/media";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024;
const PART_SIZE = 16 * 1024 * 1024;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const ownerId = (req: Request): string => String(req.user?._id ?? "");

const ensureSessionAccess = async (
  req: Request,
  session: IR2Upload
): Promise<void> => {
  if (!ownerId(req) || session.ownerId !== ownerId(req)) {
    throw new ErrorHandler("Upload session not found", 404);
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    throw new ErrorHandler("Upload session has expired", 410);
  }
  if (
    session.purpose !== "subject-media" &&
    req.user?.role !== "admin"
  ) {
    throw new ErrorHandler("Only a super admin can manage this upload", 403);
  }
  if (
    session.purpose === "subject-media" &&
    !(await canManageSubject(req.user, String(session.subjectId)))
  ) {
    throw new ErrorHandler("You do not have permission to manage this subject", 403);
  }
};

const createUploadSession = async (
  req: Request,
  purpose: R2UploadPurpose,
  subjectId?: string
) => {
  const fileName = String(req.body?.fileName ?? "").trim();
  const contentType = String(req.body?.contentType ?? "").trim().toLowerCase();
  const size = Number(req.body?.size);
  if (!fileName || fileName.length > 255) {
    throw new ErrorHandler("A valid file name is required", 400);
  }
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
    throw new ErrorHandler("File size must be between 1 byte and 10 GB", 413);
  }
  try {
    validateMediaType(contentType, fileName);
  } catch (error) {
    throw new ErrorHandler(
      error instanceof Error ? error.message : "Unsupported media type",
      400
    );
  }
  const materialKind =
    purpose === "course-material" && req.body?.materialKind === "slide"
      ? "slide"
      : purpose === "course-material" && req.body?.materialKind === "note"
        ? "note"
        : undefined;
  if (purpose === "course-material" && !materialKind) {
    throw new ErrorHandler("materialKind must be slide or note", 400);
  }
  if (
    (purpose === "course-video" && !contentType.startsWith("video/")) ||
    (purpose === "subject-media" &&
      !contentType.startsWith("video/") &&
      contentType !== "application/pdf") ||
    (purpose === "course-material" &&
      (materialKind === "slide"
        ? !contentType.startsWith("image/") && contentType !== "application/pdf"
        : contentType !== "application/pdf" &&
          contentType !== "text/plain" &&
          !contentType.startsWith("image/")))
  ) {
    throw new ErrorHandler("This upload type is not allowed for the selected media", 400);
  }

  const folder =
    purpose === "course-video"
      ? "courses"
      : purpose === "subject-media"
        ? `courses/subjects/${subjectId}`
        : materialKind === "slide"
          ? "courses/slides"
          : "courses/notes";
  const key = createMediaObjectKey(fileName, contentType, folder);
  const uploadId = await initiateR2MultipartUpload(key, contentType);
  try {
    const session = await R2UploadModel.create({
      ownerId: ownerId(req),
      objectKey: key,
      uploadId,
      contentType,
      fileName,
      size,
      purpose,
      subjectId,
      materialKind,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });
    return {
      sessionId: String(session._id),
      key,
      partSize: PART_SIZE,
      partCount: Math.ceil(size / PART_SIZE),
      expiresAt: session.expiresAt,
    };
  } catch (error) {
    await abortR2MultipartUpload(key, uploadId);
    throw error;
  }
};

export const initiateCourseVideoUpload = CatchAsyncError(
  async (req: Request, res: Response) => {
    const upload = await createUploadSession(req, "course-video");
    res.status(201).json({ success: true, upload });
  }
);

export const initiateSubjectMediaUpload = CatchAsyncError(
  async (req: Request, res: Response) => {
    const subjectId = String(res.locals.subjectId);
    const upload = await createUploadSession(req, "subject-media", subjectId);
    res.status(201).json({ success: true, upload });
  }
);

export const initiateCourseMaterialUpload = CatchAsyncError(
  async (req: Request, res: Response) => {
    const upload = await createUploadSession(req, "course-material");
    res.status(201).json({ success: true, upload });
  }
);

const findAuthorizedSession = async (req: Request): Promise<IR2Upload> => {
  const session = await R2UploadModel.findById(req.params.uploadSessionId);
  if (!session) throw new ErrorHandler("Upload session not found", 404);
  await ensureSessionAccess(req, session);
  return session;
};

export const createUploadPartUrl = CatchAsyncError(
  async (req: Request, res: Response) => {
    const session = await findAuthorizedSession(req);
    const partNumber = Number(req.body?.partNumber);
    const partCount = Math.ceil(session.size / PART_SIZE);
    if (
      !Number.isSafeInteger(partNumber) ||
      partNumber < 1 ||
      partNumber > partCount
    ) {
      throw new ErrorHandler("Invalid multipart part number", 400);
    }
    const url = await createR2UploadPartUrl(
      session.objectKey,
      session.uploadId,
      partNumber,
      900
    );
    res.status(200).json({ success: true, url, expiresIn: 900 });
  }
);

export const completeUpload = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const session = await findAuthorizedSession(req);
    const input = req.body?.parts;
    const expectedCount = Math.ceil(session.size / PART_SIZE);
    if (!Array.isArray(input) || input.length !== expectedCount) {
      return next(new ErrorHandler("Multipart upload is missing parts", 400));
    }
    const parts: { ETag: string; PartNumber: number }[] = [];
    for (let index = 0; index < input.length; index += 1) {
      const part = input[index];
      if (
        Number(part?.partNumber) !== index + 1 ||
        typeof part?.etag !== "string" ||
        part.etag.length > 256 ||
        /[\r\n]/.test(part.etag)
      ) {
        return next(new ErrorHandler("Invalid multipart part list", 400));
      }
      parts.push({ ETag: part.etag, PartNumber: index + 1 });
    }

    await completeR2MultipartUpload(session.objectKey, session.uploadId, parts);
    let metadata;
    try {
      metadata = await getR2ObjectMetadata(session.objectKey);
      if (
        metadata.size !== session.size ||
        metadata.contentType?.toLowerCase() !== session.contentType
      ) {
        throw new ErrorHandler("Uploaded object verification failed", 400);
      }
    } catch (error) {
      await deleteR2Object(session.objectKey);
      await session.deleteOne();
      throw error;
    }

    const media = {
      public_id: session.objectKey,
      object_key: session.objectKey,
      provider: "cloudflare-r2" as const,
      url: mediaUrlForKey(session.objectKey),
      thumbnail_url: null,
    };
    const response =
      session.purpose === "course-video"
        ? { video: media }
        : {
            file: {
              ...media,
              kind: session.contentType.startsWith("video/")
                ? "video"
                : session.contentType.startsWith("image/")
                  ? "image"
                  : "pdf",
              ...(session.materialKind ? { materialKind: session.materialKind } : {}),
            },
          };
    await session.deleteOne();
    res.status(201).json({ success: true, ...response });
  }
);

export const cancelUpload = CatchAsyncError(
  async (req: Request, res: Response) => {
    const session = await findAuthorizedSession(req);
    await abortR2MultipartUpload(session.objectKey, session.uploadId);
    await session.deleteOne();
    res.status(200).json({ success: true });
  }
);
