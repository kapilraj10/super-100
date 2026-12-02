import fs from "fs";
import path from "path";
import ErrorHandler from "./ErrorHandler";
import {
  createObjectKey,
  deleteR2Object,
  isR2ObjectKey,
  mediaUrlForKey,
  uploadR2Buffer,
  uploadR2File,
} from "../services/r2Storage.service";
import { timePerformance } from "./performanceDiagnostics";

export interface UploadedMedia {
  public_id: string;
  url: string;
  secure_url: string;
  thumbnail_url: string | null;
  media_type: string;
  provider: "cloudflare-r2";
  object_key: string;
}

const MIME_EXTENSIONS: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
  "application/pdf": [".pdf"],
  "video/mp4": [".mp4", ".m4v"],
  "video/quicktime": [".mov"],
  "video/webm": [".webm"],
  "video/x-matroska": [".mkv"],
  "text/vtt": [".vtt"],
  "application/x-subrip": [".srt"],
  "text/plain": [".txt"],
};

const normalizedMime = (mime: string): string => {
  const value = mime.split(";")[0].trim().toLowerCase();
  return value === "image/jpg" ? "image/jpeg" : value;
};

const extensionFor = (mime: string): string => {
  const extensions = MIME_EXTENSIONS[mime];
  if (!extensions) {
    throw new ErrorHandler(`Unsupported media type: ${mime || "unknown"}`, 400);
  }
  return extensions[0];
};

export const validateMediaType = (mime: string, fileName: string): string => {
  const extensions = MIME_EXTENSIONS[mime];
  if (!extensions) {
    throw new ErrorHandler(`Unsupported media type: ${mime || "unknown"}`, 400);
  }
  const extension = path.extname(fileName).toLowerCase();
  if (extension && !extensions.includes(extension)) {
    throw new ErrorHandler("File extension does not match its media type", 400);
  }
  return extension || extensionFor(mime);
};

const prefixFor = (mime: string, folder?: string) => {
  if (mime.startsWith("video/")) return "videos" as const;
  if (mime === "text/vtt" || mime === "application/x-subrip") {
    return "subtitles" as const;
  }
  if (folder === "courses/slides" || folder?.startsWith("courses/slides/")) {
    return "slides" as const;
  }
  if (folder === "courses/notes" || folder?.startsWith("courses/notes/")) {
    return "pdf-notes" as const;
  }
  if (mime === "text/plain") {
    return folder?.startsWith("courses/") ? "pdf-notes" as const : "images" as const;
  }
  if (mime === "application/pdf") {
    return folder === "courses" ||
      folder?.startsWith("courses/") ||
      folder === "slides"
      ? folder === "slides"
        ? ("slides" as const)
        : ("pdf-notes" as const)
      : ("images" as const);
  }
  if (folder === "courses" || folder?.startsWith("courses/")) {
    return "course-images" as const;
  }
  if (folder === "thumbnails" || folder?.startsWith("thumbnails/")) {
    return "thumbnails" as const;
  }
  return "images" as const;
};

const namespaceFor = (folder?: string): string =>
  folder?.replace(/\\/g, "/").split("/").filter(Boolean).join("/") || "";

export const createMediaObjectKey = (
  fileName: string,
  mimeType: string,
  folder = ""
): string => {
  const mime = normalizedMime(mimeType);
  validateMediaType(mime, fileName);
  return createObjectKey(
    prefixFor(mime, folder),
    fileName,
    namespaceFor(folder)
  );
};

const parseInput = async (
  input: string | Buffer,
  mimeHint?: string
): Promise<{ buffer: Buffer; mime: string; suggestedName: string }> => {
  if (Buffer.isBuffer(input)) {
    const mime = normalizedMime(mimeHint || "application/octet-stream");
    return { buffer: input, mime, suggestedName: "upload" };
  }

  const value = input.trim();
  if (/^https?:\/\//i.test(value)) {
    const { response, buffer } = await timePerformance(
      "external",
      "fetch.remote-media",
      async () => {
        const response = await fetch(value);
        if (!response.ok) {
          throw new Error(`Failed to fetch remote media (${response.status})`);
        }
        return {
          response,
          buffer: Buffer.from(await response.arrayBuffer()),
        };
      }
    );
    const mime = normalizedMime(
      response.headers.get("content-type") ||
        mimeHint ||
        "application/octet-stream"
    );
    return {
      buffer,
      mime,
      suggestedName: path.basename(new URL(value).pathname) || "upload",
    };
  }

  const match = value.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  const mime = normalizedMime(match?.[1] || mimeHint || "image/jpeg");
  const payload = match ? match[3] : value;
  const buffer =
    match && !match[2]
      ? Buffer.from(decodeURIComponent(payload))
      : Buffer.from(payload.replace(/\s/g, ""), "base64");
  if (!buffer.length) throw new ErrorHandler("Empty media payload", 400);
  return { buffer, mime, suggestedName: "upload" };
};

const asUploadedMedia = (
  key: string,
  mime: string
): UploadedMedia => {
  const url = mediaUrlForKey(key);
  return {
    public_id: key,
    object_key: key,
    url,
    secure_url: url,
    thumbnail_url: null,
    media_type: mime.split("/")[0],
    provider: "cloudflare-r2",
  };
};

export const uploadMedia = async (
  input: string | Buffer,
  options: { folder?: string; fileName?: string; mimeType?: string } = {}
): Promise<UploadedMedia> => {
  const { buffer, mime, suggestedName } = await parseInput(input, options.mimeType);
  const name = options.fileName || suggestedName;
  validateMediaType(mime, name);
  const extension = path.extname(name) || extensionFor(mime);
  const fileName = `${path.basename(name, path.extname(name))}${extension}`;
  const key = createMediaObjectKey(fileName, mime, options.folder);
  await uploadR2Buffer(buffer, key, mime);
  return asUploadedMedia(key, mime);
};

export const uploadMediaFile = async (
  filePath: string,
  options: {
    fileName: string;
    mimeType: string;
    folder?: string;
    onProgress?: (loaded: number) => void;
  }
): Promise<UploadedMedia> => {
  const mime = normalizedMime(options.mimeType);
  const key = createMediaObjectKey(options.fileName, mime, options.folder);
  await fs.promises.stat(filePath);
  await uploadR2File(filePath, key, mime, options.onProgress);
  return asUploadedMedia(key, mime);
};

// Old Drive IDs and URLs are intentionally left alone. New R2 IDs are object
// keys, so only those can be deleted through this adapter.
export const deleteMedia = async (publicId?: string | null): Promise<void> => {
  if (!publicId || !isR2ObjectKey(publicId)) return;
  await deleteR2Object(publicId);
};
