jest.mock("../models/r2Upload.model", () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
    create: jest.fn(),
  },
}));

jest.mock("../middleware/permissions", () => ({
  canManageSubject: jest.fn().mockResolvedValue(true),
}));

jest.mock("../utils/media", () => ({
  createMediaObjectKey: jest.fn(() => "videos/courses/unique.mp4"),
  validateMediaType: jest.fn(),
}));

jest.mock("../services/r2Storage.service", () => ({
  abortR2MultipartUpload: jest.fn().mockResolvedValue(undefined),
  completeR2MultipartUpload: jest.fn().mockResolvedValue(undefined),
  createR2UploadPartUrl: jest.fn().mockResolvedValue("https://r2.example/part"),
  deleteR2Object: jest.fn().mockResolvedValue(undefined),
  getR2ObjectMetadata: jest.fn().mockResolvedValue({
    key: "videos/courses/unique.mp4",
    size: 12,
    contentType: "video/mp4",
  }),
  initiateR2MultipartUpload: jest.fn().mockResolvedValue("r2-upload-id"),
  mediaUrlForKey: jest.fn(() => "https://api.example/api/v1/media/videos/courses/unique.mp4"),
}));

import R2UploadModel from "../models/r2Upload.model";
import * as r2Storage from "../services/r2Storage.service";
import {
  completeUpload,
  createUploadPartUrl,
} from "../controllers/r2Upload.controller";

const session = {
  _id: "session-id",
  ownerId: "admin-id",
  objectKey: "videos/courses/unique.mp4",
  uploadId: "r2-upload-id",
  contentType: "video/mp4",
  fileName: "lecture.mp4",
  size: 12,
  purpose: "course-video",
  expiresAt: new Date(Date.now() + 60_000),
  deleteOne: jest.fn().mockResolvedValue(undefined),
};

const invoke = (handler: any, req: any) =>
  new Promise<{ status: number; body: any }>((resolve, reject) => {
    const response: any = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(body: any) {
        resolve({ status: this.statusCode, body });
      },
    };
    handler(req, response, reject);
  });

const request = (body: any, userId = "admin-id") =>
  ({
    params: { uploadSessionId: "session-id" },
    body,
    user: { _id: userId, role: "admin" },
  }) as any;

describe("R2 multipart upload API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (R2UploadModel.findById as jest.Mock).mockResolvedValue(session);
    (r2Storage.getR2ObjectMetadata as jest.Mock).mockResolvedValue({
      key: session.objectKey,
      size: session.size,
      contentType: session.contentType,
    });
  });

  it("rejects part URL requests from a different owner", async () => {
    const error = await invoke(
      createUploadPartUrl,
      request({ partNumber: 1 }, "another-user")
    ).catch((reason) => reason);
    expect(error).toMatchObject({ statusCode: 404 });
    expect(r2Storage.createR2UploadPartUrl).not.toHaveBeenCalled();
  });

  it("verifies the completed object before returning media metadata", async () => {
    const result = await invoke(
      completeUpload,
      request({ parts: [{ partNumber: 1, etag: '"part-etag"' }] })
    );
    expect(result).toMatchObject({
      status: 201,
      body: {
        success: true,
        video: {
          provider: "cloudflare-r2",
          object_key: session.objectKey,
          url: "https://api.example/api/v1/media/videos/courses/unique.mp4",
        },
      },
    });
    expect(r2Storage.completeR2MultipartUpload).toHaveBeenCalledWith(
      session.objectKey,
      session.uploadId,
      [{ ETag: '"part-etag"', PartNumber: 1 }]
    );
    expect(session.deleteOne).toHaveBeenCalled();
  });

  it("deletes an object whose size or content type fails verification", async () => {
    (r2Storage.getR2ObjectMetadata as jest.Mock).mockResolvedValueOnce({
      key: session.objectKey,
      size: session.size + 1,
      contentType: session.contentType,
    });
    const error = await invoke(
      completeUpload,
      request({ parts: [{ partNumber: 1, etag: '"part-etag"' }] })
    ).catch((reason) => reason);
    expect(error.message).toBe("Uploaded object verification failed");
    expect(r2Storage.deleteR2Object).toHaveBeenCalledWith(session.objectKey);
    expect(session.deleteOne).toHaveBeenCalled();
  });
});
