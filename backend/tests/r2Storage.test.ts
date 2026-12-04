const mockState = {
  commands: [] as any[],
  uploadOptions: [] as any[],
  clientConfig: undefined as any,
  signedUrlOptions: [] as any[],
};

jest.mock("@aws-sdk/client-s3", () => {
  const command = (name: string) =>
    class {
      input: any;
      constructor(input: any) {
        this.input = input;
        Object.defineProperty(this, "__commandName", { value: name });
        mockState.commands.push({ name, input });
      }
    };

  return {
    AbortMultipartUploadCommand: command("AbortMultipartUploadCommand"),
    CompleteMultipartUploadCommand: command("CompleteMultipartUploadCommand"),
    CreateMultipartUploadCommand: command("CreateMultipartUploadCommand"),
    DeleteObjectCommand: command("DeleteObjectCommand"),
    GetObjectCommand: command("GetObjectCommand"),
    HeadObjectCommand: command("HeadObjectCommand"),
    UploadPartCommand: command("UploadPartCommand"),
    S3Client: class {
      constructor(configuration: any) {
        mockState.clientConfig = configuration;
      }
      async send(command: any) {
        if (command.__commandName === "HeadObjectCommand") {
          return {
            ContentLength: 123,
            ContentType: "video/mp4",
            ETag: '"etag"',
            LastModified: new Date("2025-01-01T00:00:00Z"),
          };
        }
        return { UploadId: "mock-upload-id" };
      }
    },
  };
});

jest.mock("@aws-sdk/lib-storage", () => ({
  Upload: class {
    constructor(options: any) {
      mockState.uploadOptions.push(options);
    }
    on() {
      return this;
    }
    async done() {
      return { ETag: '"multipart-etag"' };
    }
  },
}));

jest.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: jest.fn(async (_client: any, _command: any, options: any) => {
    mockState.signedUrlOptions.push(options);
    return "https://r2.example/signed";
  }),
}));

import { Readable } from "stream";
import {
  abortR2MultipartUpload,
  assertR2Config,
  completeR2MultipartUpload,
  createObjectKey,
  createR2DownloadUrl,
  createR2UploadPartUrl,
  deleteR2Object,
  getR2ObjectMetadata,
  initiateR2MultipartUpload,
  isR2ObjectKey,
  mediaUrlForKey,
  uploadR2Stream,
} from "../services/r2Storage.service";

describe("R2 storage service", () => {
  beforeEach(() => {
    mockState.commands.length = 0;
    mockState.uploadOptions.length = 0;
    mockState.signedUrlOptions.length = 0;
  });

  it("validates startup settings without printing secret values", () => {
    expect(() => assertR2Config()).not.toThrow();
    const secret = process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.R2_SECRET_ACCESS_KEY;
    expect(() => assertR2Config()).toThrow("R2_SECRET_ACCESS_KEY");
    process.env.R2_SECRET_ACCESS_KEY = secret;
  });

  it("generates unique safe object keys and stable backend URLs", () => {
    const first = createObjectKey(
      "videos",
      "../../lecture\\final.mp4",
      "physics/../chapter-1"
    );
    const second = createObjectKey("videos", "final.mp4", "physics/chapter-1");
    expect(first).toMatch(/^videos\/physics\/file\/chapter-1\//);
    expect(first).not.toContain("..");
    expect(first).not.toBe(second);
    expect(isR2ObjectKey(first)).toBe(true);
    expect(mediaUrlForKey("videos/physics/chapter-1/final.mp4")).toBe(
      "http://localhost:5000/api/v1/media/videos/physics/chapter-1/final.mp4"
    );
  });

  it("streams uploads and supports deletion and metadata reads", async () => {
    const body = Readable.from(Buffer.from("video"));
    const result = await uploadR2Stream("videos/a.mp4", body, {
      contentType: "video/mp4",
    });
    expect(result.etag).toBe('"multipart-etag"');
    expect(mockState.uploadOptions[0].params.Body).toBe(body);
    expect(mockState.uploadOptions[0].params.ContentType).toBe("video/mp4");
    expect(mockState.uploadOptions[0].leavePartsOnError).toBe(false);

    await deleteR2Object("videos/a.mp4");
    expect(mockState.commands[mockState.commands.length - 1]).toMatchObject({
      name: "DeleteObjectCommand",
      input: { Bucket: "test-media", Key: "videos/a.mp4" },
    });

    await expect(getR2ObjectMetadata("videos/a.mp4")).resolves.toMatchObject({
      size: 123,
      contentType: "video/mp4",
    });
  });

  it("creates multipart upload, part and download URLs and supports cleanup", async () => {
    await expect(initiateR2MultipartUpload("videos/a.mp4", "video/mp4")).resolves.toBe(
      "mock-upload-id"
    );
    await expect(
      createR2UploadPartUrl("videos/a.mp4", "mock-upload-id", 1)
    ).resolves.toBe("https://r2.example/signed");
    await expect(createR2DownloadUrl("pdf-notes/a.pdf", 5400)).resolves.toBe(
      "https://r2.example/signed"
    );
    expect(
      mockState.signedUrlOptions[mockState.signedUrlOptions.length - 1]
    ).toEqual({ expiresIn: 5400 });
    await createR2DownloadUrl("videos/a.mp4", 7200);
    expect(
      mockState.signedUrlOptions[mockState.signedUrlOptions.length - 1]
    ).toEqual({ expiresIn: 7200 });
    await createR2DownloadUrl("videos/a.mp4", 999999);
    expect(
      mockState.signedUrlOptions[mockState.signedUrlOptions.length - 1]
    ).toEqual({ expiresIn: 7200 });

    await completeR2MultipartUpload("videos/a.mp4", "mock-upload-id", [
      { ETag: '"etag"', PartNumber: 1 },
    ]);
    await abortR2MultipartUpload("videos/a.mp4", "mock-upload-id");
    expect(mockState.commands.map((entry) => entry.name)).toEqual(
      expect.arrayContaining([
        "CreateMultipartUploadCommand",
        "CompleteMultipartUploadCommand",
        "AbortMultipartUploadCommand",
      ])
    );
  });
});
