import { createR2DownloadUrl, isR2ObjectKey } from "../services/r2Storage.service";

const PRIVATE_PREFIXES = ["videos/", "hls/", "pdf-notes/", "slides/", "subtitles/"];
const VIDEO_PREFIXES = ["videos/", "hls/", "subtitles/"];
const PRIVATE_VIDEO_URL_TTL_SECONDS = 2 * 60 * 60;
const PRIVATE_DOCUMENT_URL_TTL_SECONDS = 90 * 60;

export const privateMediaObjectKeyFromValue = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;

  // Stored key form.
  if (isR2ObjectKey(raw) && PRIVATE_PREFIXES.some((prefix) => raw.startsWith(prefix))) {
    return raw;
  }

  try {
    const url = new URL(raw);
    const marker = "/api/v1/media/";
    const index = url.pathname.indexOf(marker);
    if (index >= 0) {
      const key = url.pathname
        .slice(index + marker.length)
        .split("/")
        .map((segment) => decodeURIComponent(segment))
        .join("/");
      return isR2ObjectKey(key) && PRIVATE_PREFIXES.some((prefix) => key.startsWith(prefix))
        ? key
        : null;
    }

    // Direct presigned R2/object URL form (path-style bucket/key).
    const pathKey = url.pathname.replace(/^\/+/, "").split("/").map((segment) => decodeURIComponent(segment));
    const withoutBucket = pathKey.length > 1 ? pathKey.slice(1).join("/") : pathKey.join("/");
    const candidate = isR2ObjectKey(withoutBucket) ? withoutBucket : pathKey.join("/");
    return isR2ObjectKey(candidate) && PRIVATE_PREFIXES.some((prefix) => candidate.startsWith(prefix))
      ? candidate
      : null;
  } catch {
    return null;
  }
};

const objectKeyFromUrl = (value: unknown): string | null =>
  privateMediaObjectKeyFromValue(value);

export const signedUrlTtlForKey = (key: string): number =>
  VIDEO_PREFIXES.some((prefix) => key.startsWith(prefix))
    ? PRIVATE_VIDEO_URL_TTL_SECONDS
    : PRIVATE_DOCUMENT_URL_TTL_SECONDS;

export const signPrivateMediaKey = async (key: string): Promise<string> =>
  createR2DownloadUrl(key, signedUrlTtlForKey(key));

export const resolvePrivateMediaUrl = async (value: unknown): Promise<unknown> => {
  const key = objectKeyFromUrl(value);
  if (!key) return value;
  return signPrivateMediaKey(key);
};

export const resolvePrivateMaterial = async (item: any) => {
  const plain = item?.toObject?.() ?? { ...item };
  if (plain?.url) plain.url = await resolvePrivateMediaUrl(plain.url);
  return plain;
};
