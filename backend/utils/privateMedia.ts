import { createR2DownloadUrl, isR2ObjectKey } from "../services/r2Storage.service";

const PRIVATE_PREFIXES = ["videos/", "hls/", "pdf-notes/", "slides/", "subtitles/"];
const VIDEO_PREFIXES = ["videos/", "hls/", "subtitles/"];
const PRIVATE_VIDEO_URL_TTL_SECONDS = 2 * 60 * 60;
const PRIVATE_DOCUMENT_URL_TTL_SECONDS = 30 * 60;

const objectKeyFromUrl = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const marker = "/api/v1/media/";
    const index = url.pathname.indexOf(marker);
    if (index < 0) return null;
    const key = url.pathname.slice(index + marker.length)
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
    return isR2ObjectKey(key) ? key : null;
  } catch {
    return null;
  }
};

export const resolvePrivateMediaUrl = async (value: unknown): Promise<unknown> => {
  const key = objectKeyFromUrl(value);
  if (!key || !PRIVATE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
    return value;
  }
  const expiresIn = VIDEO_PREFIXES.some((prefix) => key.startsWith(prefix))
    ? PRIVATE_VIDEO_URL_TTL_SECONDS
    : PRIVATE_DOCUMENT_URL_TTL_SECONDS;
  return createR2DownloadUrl(key, expiresIn);
};

export const resolvePrivateMaterial = async (item: any) => {
  const plain = item?.toObject?.() ?? { ...item };
  if (plain?.url) plain.url = await resolvePrivateMediaUrl(plain.url);
  return plain;
};
