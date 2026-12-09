import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream } from "fs";
import { randomUUID } from "crypto";
import path from "path";
import { Readable } from "stream";

export type StorageProvider = "google-drive" | "cloudflare-r2";
export type MediaPrefix =
  | "course-images"
  | "videos"
  | "hls"
  | "images"
  | "pdf-notes"
  | "slides"
  | "subtitles"
  | "thumbnails";

export type R2ObjectMetadata = {
  key: string;
  size?: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
};

const config = () => {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const region = process.env.R2_REGION?.trim() || "auto";
  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    (accountId
      ? `https://${accountId}.r2.cloudflarestorage.com`
      : undefined);

  const missing = [
    ["R2_ACCOUNT_ID", accountId],
    ["R2_ACCESS_KEY_ID", accessKeyId],
    ["R2_SECRET_ACCESS_KEY", secretAccessKey],
    ["R2_BUCKET_NAME", bucket],
    ["R2_ENDPOINT", endpoint],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length) {
    throw new Error(`Missing required R2 configuration: ${missing.join(", ")}`);
  }
  if (!/^[a-f\d]{32}$/i.test(accountId!)) {
    throw new Error("R2_ACCOUNT_ID must be a 32-character hexadecimal ID");
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket!)) {
    throw new Error("R2_BUCKET_NAME is invalid");
  }
  if (region !== "auto") {
    throw new Error("R2_REGION must be auto for Cloudflare R2");
  }
  try {
    const parsedEndpoint = new URL(endpoint!);
    if (
      parsedEndpoint.protocol !== "https:" ||
      parsedEndpoint.hostname !== `${accountId}.r2.cloudflarestorage.com`
    ) {
      throw new Error();
    }
  } catch {
    throw new Error("R2_ENDPOINT must be the HTTPS endpoint for R2_ACCOUNT_ID");
  }

  return {
    accountId: accountId!,
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
    bucket: bucket!,
    region,
    endpoint: endpoint!,
  };
};

export const assertR2Config = (): void => {
  config();
  const apiUrl = process.env.API_PUBLIC_URL?.trim();
  if (!apiUrl) throw new Error("API_PUBLIC_URL must be configured");
  try {
    const parsed = new URL(apiUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
  } catch {
    throw new Error("API_PUBLIC_URL must be an absolute HTTP(S) URL");
  }
};

export const assertR2UploadsEnabled = (): void => {
  if (process.env.R2_UPLOADS_ENABLED?.trim().toLowerCase() === "false") {
    throw new Error("R2 uploads are disabled by server configuration");
  }
};

let client: S3Client | undefined;
const getClient = (): S3Client => {
  if (!client) {
    const settings = config();
    client = new S3Client({
      region: settings.region,
      endpoint: settings.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
    });
  }
  return client;
};

const bucketName = () => config().bucket;

const sanitizeSegment = (input: string): string => {
  const normalized = input
    .normalize("NFKC")
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/\.\.+/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return normalized && normalized !== "." ? normalized : "file";
};

export const createObjectKey = (
  prefix: MediaPrefix,
  fileName: string,
  namespace = ""
): string => {
  const safeNamespace = namespace
    .split("/")
    .map(sanitizeSegment)
    .filter(Boolean)
    .join("/");
  const ext = path.extname(sanitizeSegment(fileName)).toLowerCase();
  const stem = path
    .basename(sanitizeSegment(fileName), ext)
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "file";
  return [
    prefix,
    safeNamespace,
    `${Date.now()}-${randomUUID()}-${stem}${ext}`,
  ]
    .filter(Boolean)
    .join("/");
};

export const mediaUrlForKey = (key: string): string => {
  const base = process.env.API_PUBLIC_URL?.trim();
  if (!base) throw new Error("API_PUBLIC_URL must be configured");
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/+$/, "")}/api/v1/media/${encoded}`;
};

export const isR2ObjectKey = (value: string): boolean =>
  /^(course-images|videos|hls|images|pdf-notes|slides|subtitles|thumbnails)\//.test(
    value
  );

export const uploadR2Stream = async (
  key: string,
  body: Readable,
  options: { contentType: string; contentLength?: number; onProgress?: (loaded: number) => void }
): Promise<R2ObjectMetadata> => {
  assertR2UploadsEnabled();
  const upload = new Upload({
    client: getClient(),
    params: {
      Bucket: bucketName(),
      Key: key,
      Body: body,
      ContentType: options.contentType,
    },
    queueSize: 4,
    partSize: 16 * 1024 * 1024,
    leavePartsOnError: false,
  });
  if (options.onProgress) {
    upload.on("httpUploadProgress", (progress) => {
      if (typeof progress.loaded === "number") options.onProgress!(progress.loaded);
    });
  }
  const result = await upload.done();
  return { key, etag: result.ETag };
};

export const uploadR2File = async (
  filePath: string,
  key: string,
  contentType: string,
  onProgress?: (loaded: number) => void
): Promise<R2ObjectMetadata> =>
  uploadR2Stream(key, createReadStream(filePath), {
    contentType,
    onProgress,
  });

export const uploadR2Buffer = async (
  body: Buffer,
  key: string,
  contentType: string
): Promise<R2ObjectMetadata> =>
  uploadR2Stream(key, Readable.from([body]), {
    contentType,
    contentLength: body.length,
  });

export const deleteR2Object = async (key: string): Promise<void> => {
  await getClient().send(
    new DeleteObjectCommand({ Bucket: bucketName(), Key: key })
  );
};

export const getR2ObjectMetadata = async (
  key: string
): Promise<R2ObjectMetadata> => {
  const result = await getClient().send(
    new HeadObjectCommand({ Bucket: bucketName(), Key: key })
  );
  return {
    key,
    size: result.ContentLength,
    contentType: result.ContentType,
    etag: result.ETag,
    lastModified: result.LastModified,
  };
};

export const createR2DownloadUrl = async (
  key: string,
  expiresIn = 300
): Promise<string> => {
  const safeExpiry = Math.max(30, Math.min(7200, Math.floor(expiresIn)));
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: bucketName(), Key: key }),
    { expiresIn: safeExpiry }
  );
};

export const createR2UploadPartUrl = async (
  key: string,
  uploadId: string,
  partNumber: number,
  expiresIn = 900
): Promise<string> =>
  getSignedUrl(
    getClient(),
    new UploadPartCommand({
      Bucket: bucketName(),
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    }),
    { expiresIn: Math.max(60, Math.min(3600, expiresIn)) }
  );

export const initiateR2MultipartUpload = async (
  key: string,
  contentType: string
): Promise<string> => {
  assertR2UploadsEnabled();
  const result = await getClient().send(
    new CreateMultipartUploadCommand({
      Bucket: bucketName(),
      Key: key,
      ContentType: contentType,
    })
  );
  if (!result.UploadId) throw new Error("R2 did not return a multipart upload ID");
  return result.UploadId;
};

export const completeR2MultipartUpload = async (
  key: string,
  uploadId: string,
  parts: { ETag: string; PartNumber: number }[]
): Promise<void> => {
  await getClient().send(
    new CompleteMultipartUploadCommand({
      Bucket: bucketName(),
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts },
    })
  );
};

export const abortR2MultipartUpload = async (
  key: string,
  uploadId: string
): Promise<void> => {
  await getClient().send(
    new AbortMultipartUploadCommand({
      Bucket: bucketName(),
      Key: key,
      UploadId: uploadId,
    })
  );
};

export type R2MultipartUploadInfo = {
  key: string;
  uploadId: string;
  initiated?: Date;
};

// Lists in-progress multipart uploads so abandoned sessions can be aborted
// before they accumulate unbounded storage on the R2 bucket.
export const listR2MultipartUploads = async (): Promise<
  R2MultipartUploadInfo[]
> => {
  const uploads: R2MultipartUploadInfo[] = [];
  let keyMarker: string | undefined;
  let uploadIdMarker: string | undefined;

  for (let page = 0; page < 100; page += 1) {
    const response = await getClient().send(
      new ListMultipartUploadsCommand({
        Bucket: bucketName(),
        KeyMarker: keyMarker,
        UploadIdMarker: uploadIdMarker,
      })
    );
    for (const upload of response.Uploads ?? []) {
      if (upload.Key && upload.UploadId) {
        uploads.push({
          key: upload.Key,
          uploadId: upload.UploadId,
          initiated: upload.Initiated,
        });
      }
    }
    if (!response.IsTruncated) break;
    keyMarker = response.NextKeyMarker;
    uploadIdMarker = response.NextUploadIdMarker;
    if (!keyMarker && !uploadIdMarker) break;
  }

  return uploads;
};
