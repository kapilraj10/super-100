jest.mock("../services/r2Storage.service", () => ({
  createR2DownloadUrl: jest.fn().mockResolvedValue("https://r2.example/signed-image"),
  isR2ObjectKey: jest.fn((key: string) =>
    /^(course-images|videos|hls|images|pdf-notes|slides|subtitles|thumbnails)\//.test(key)
  ),
}));

import * as r2Storage from "../services/r2Storage.service";
import { redirectPublicMedia } from "../controllers/media.controller";

const invoke = (key: string) =>
  new Promise<{ status: number; headers: Record<string, string>; body?: any }>(
    (resolve, reject) => {
      const headers: Record<string, string> = {};
      const response: any = {
        statusCode: 200,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        setHeader(name: string, value: string) {
          headers[name] = value;
        },
        redirect(code: number, url: string) {
          this.statusCode = code;
          headers.location = url;
          resolve({ status: code, headers });
        },
      };
      redirectPublicMedia({ params: { 0: key } } as any, response, reject);
    }
  );

describe("R2 media delivery", () => {
  beforeEach(() => jest.clearAllMocks());

  it("only redirects public image prefixes to short-lived signed URLs", async () => {
    const result = await invoke("course-images/courses/thumbnail.jpg");
    expect(result).toMatchObject({
      status: 302,
      headers: {
        location: "https://r2.example/signed-image",
        "Cache-Control": "private, no-store",
      },
    });
    expect(r2Storage.createR2DownloadUrl).toHaveBeenCalledWith(
      "course-images/courses/thumbnail.jpg",
      300
    );
  });

  it("does not grant direct access to private premium media", async () => {
    const error = await invoke("videos/physics/lesson.mp4").catch((reason) => reason);
    expect(error).toMatchObject({ statusCode: 403 });
    expect(r2Storage.createR2DownloadUrl).not.toHaveBeenCalled();
  });
});
