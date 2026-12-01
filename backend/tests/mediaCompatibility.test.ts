jest.mock("../services/r2Storage.service", () => {
  const actual = jest.requireActual("../services/r2Storage.service");
  return {
    ...actual,
    deleteR2Object: jest.fn().mockResolvedValue(undefined),
    createR2DownloadUrl: jest.fn().mockResolvedValue("https://r2.example/private"),
  };
});

import * as r2Storage from "../services/r2Storage.service";
import { deleteMedia } from "../utils/media";
import { resolvePrivateMediaUrl } from "../utils/privateMedia";

describe("media compatibility", () => {
  beforeEach(() => jest.clearAllMocks());

  it("does not delete legacy Google Drive IDs", async () => {
    await deleteMedia("0c99b1c1-8d52-4c72-9d8c-5f75fdcaa110");
    expect(r2Storage.deleteR2Object).not.toHaveBeenCalled();
  });

  it("leaves existing Drive URLs unchanged", async () => {
    const driveUrl = "https://drive-api.example/files/legacy-video.mp4";
    await expect(resolvePrivateMediaUrl(driveUrl)).resolves.toBe(driveUrl);
    expect(r2Storage.createR2DownloadUrl).not.toHaveBeenCalled();
  });

  it("signs a private R2 object only when its API response is authorized", async () => {
    const storedUrl =
      "https://api.example/api/v1/media/videos/physics/lesson.mp4";
    await expect(resolvePrivateMediaUrl(storedUrl)).resolves.toBe(
      "https://r2.example/private"
    );
    expect(r2Storage.createR2DownloadUrl).toHaveBeenCalledWith(
      "videos/physics/lesson.mp4",
      300
    );
  });
});
