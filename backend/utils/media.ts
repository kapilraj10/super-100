// Media storage backed by the self-hosted drive API.
// Every image/video upload in the project goes through here.

import fs from "fs";

const MEDIA_API_URL = (
  process.env.MEDIA_API_URL || "https://drive-api.kapilrajkc.com.np/api/v1/media"
).replace(/\/+$/, "");

const authHeader = () => {
  const key = process.env.MEDIA_API_KEY?.trim();
  if (!key) throw new Error("MEDIA_API_KEY is not configured");
  return { Authorization: `Bearer ${key}` };
};

export interface UploadedMedia {
  public_id: string;
  url: string;
  secure_url: string;
  thumbnail_url: string | null;
  media_type: string;
}

const extFromMime = (mime: string) => {
  const sub = mime.split("/")[1] || "bin";
  return sub.replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "") || "bin";
};

// Node Buffers are typed as possibly SharedArrayBuffer-backed, which newer TS
// lib typings reject as a BlobPart; view the same memory without copying.
const asBlobPart = (buf: Buffer): BlobPart =>
  new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) as unknown as BlobPart;

// accepts a data URL, raw base64 string, remote http(s) URL or a Buffer
const toBlob = async (
  input: string | Buffer,
  mimeHint?: string
): Promise<{ blob: Blob; mime: string }> => {
  if (Buffer.isBuffer(input)) {
    const mime = mimeHint || "application/octet-stream";
    return { blob: new Blob([asBlobPart(input)], { type: mime }), mime };
  }

  const value = input.trim();

  if (/^https?:\/\//i.test(value)) {
    const res = await fetch(value);
    if (!res.ok) throw new Error(`Failed to fetch media from ${value}`);
    const mime =
      res.headers.get("content-type")?.split(";")[0] ||
      mimeHint ||
      "application/octet-stream";
    return { blob: new Blob([await res.arrayBuffer()], { type: mime }), mime };
  }

  const match = value.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  const mime = match?.[1] || mimeHint || "image/jpeg";
  const payload = match ? match[3] : value;
  const buffer = match && !match[2]
    ? Buffer.from(decodeURIComponent(payload))
    : Buffer.from(payload.replace(/\s/g, ""), "base64");
  if (!buffer.length) throw new Error("Empty media payload");
  return { blob: new Blob([asBlobPart(buffer)], { type: mime }), mime };
};

export const uploadMedia = async (
  input: string | Buffer,
  options: { folder?: string; fileName?: string; mimeType?: string } = {}
): Promise<UploadedMedia> => {
  const { blob, mime } = await toBlob(input, options.mimeType);
  const fileName =
    options.fileName ||
    `${options.folder ? `${options.folder}-` : ""}${Date.now()}.${extFromMime(mime)}`;
  return sendToMediaApi(blob, fileName);
};

// uploads a file already on disk (e.g. a multer temp file). Large videos are
// read lazily via fs.openAsBlob where the runtime has it (node >= 19.8),
// otherwise the file is buffered.
export const uploadMediaFile = async (
  filePath: string,
  options: { fileName: string; mimeType: string }
): Promise<UploadedMedia> => {
  const openAsBlob = (fs as any).openAsBlob as
    | ((path: string, opts?: { type?: string }) => Promise<Blob>)
    | undefined;
  const blob = openAsBlob
    ? await openAsBlob(filePath, { type: options.mimeType })
    : new Blob([asBlobPart(await fs.promises.readFile(filePath))], {
        type: options.mimeType,
      });
  return sendToMediaApi(blob, options.fileName);
};

const sendToMediaApi = async (
  blob: Blob,
  fileName: string
): Promise<UploadedMedia> => {
  const form = new FormData();
  form.append("file", blob, fileName);

  const res = await fetch(`${MEDIA_API_URL}/upload`, {
    method: "POST",
    headers: authHeader(),
    body: form,
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.publicUrl) {
    const message = Array.isArray(data?.message)
      ? data.message.join(", ")
      : data?.message;
    throw new Error(message || `Media upload failed (${res.status})`);
  }

  return {
    public_id: data.id,
    url: data.publicUrl,
    secure_url: data.publicUrl,
    thumbnail_url: data.thumbnailUrl ?? null,
    media_type: data.mediaType,
  };
};

// best-effort delete; ignores legacy (e.g. cloudinary) ids and missing media
export const deleteMedia = async (publicId?: string | null) => {
  if (!publicId) return;
  // drive API ids are UUIDs; anything else is a legacy cloudinary public_id
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) return;
  try {
    await fetch(`${MEDIA_API_URL}/${encodeURIComponent(publicId)}`, {
      method: "DELETE",
      headers: authHeader(),
    });
  } catch {
    // cleanup failures should never break the request
  }
};
