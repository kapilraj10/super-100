import { clearCsrfToken, getCsrfToken } from "./csrf";

export type UploadTask = { abort: () => void };
type UploadedFile = {
  kind?: string;
  public_id: string;
  object_key?: string;
  provider?: string;
  url: string;
  thumbnail_url?: string | null;
};

const API_URL = String(process.env.NEXT_PUBLIC_SERVER_URI || "").replace(/\/+$/, "");
const PART_CONCURRENCY = 4;

const requestJson = async (
  path: string,
  csrfToken: string,
  body?: unknown,
  method = "POST"
) => {
  const response = await fetch(`${API_URL}/${path}`, {
    method,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 403 && data?.code === "CSRF_TOKEN_REJECTED") {
      clearCsrfToken();
    }
    throw new Error(data?.message || `Upload request failed (${response.status})`);
  }
  return data;
};

export const uploadViaR2Multipart = (
  file: File,
  initiatePath: string,
  onProgress: (percent: number) => void,
  initiateMetadata: Record<string, unknown> = {}
) => {
  let cancelled = false;
  let completing = false;
  let sessionId: string | undefined;
  const activeRequests = new Set<XMLHttpRequest>();
  const uploadedBytes = new Map<number, number>();
  let cancelPromise: Promise<void> | undefined;

  const cancelSession = () => {
    if (!sessionId || cancelPromise) return cancelPromise;
    const id = sessionId;
    cancelPromise = getCsrfToken()
      .then((csrf) =>
        requestJson(`admin/media-uploads/${encodeURIComponent(id)}`, csrf, undefined, "DELETE")
      )
      .then(() => {
        sessionId = undefined;
      });
    return cancelPromise;
  };

  const task: UploadTask = {
    abort: () => {
      if (cancelled || completing) return;
      cancelled = true;
      activeRequests.forEach((request) => request.abort());
      void cancelSession();
    },
  };

  const done = (async (): Promise<UploadedFile> => {
    const csrfToken = await getCsrfToken();
    if (cancelled) throw new Error("Upload cancelled");

    const initiated = await requestJson(`${initiatePath}/multipart/initiate`, csrfToken, {
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      ...initiateMetadata,
    });
    const upload = initiated?.upload;
    if (
      typeof upload?.sessionId !== "string" ||
      !Number.isSafeInteger(upload?.partSize) ||
      !Number.isSafeInteger(upload?.partCount) ||
      upload.partCount < 1
    ) {
      throw new Error("The server returned an invalid multipart upload session");
    }
    sessionId = upload.sessionId;
    if (cancelled) throw new Error("Upload cancelled");

    let nextPart = 1;
    const parts: { partNumber: number; etag: string }[] = [];
    const sendPart = async (partNumber: number) => {
      const start = (partNumber - 1) * upload.partSize;
      const end = Math.min(file.size, start + upload.partSize);
      const urlData = await requestJson(
        `admin/media-uploads/${encodeURIComponent(sessionId!)}/part-url`,
        csrfToken,
        { partNumber }
      );
      if (cancelled) throw new Error("Upload cancelled");
      const request = new XMLHttpRequest();
      activeRequests.add(request);
      const etag = await new Promise<string>((resolve, reject) => {
        request.open("PUT", urlData.url);
        request.upload.onprogress = (event) => {
          if (!event.lengthComputable) return;
          uploadedBytes.set(partNumber, Math.min(event.loaded, end - start));
          const loaded = Array.from(uploadedBytes.values()).reduce((a, b) => a + b, 0);
          onProgress(Math.min(99, Math.floor((loaded / file.size) * 100)));
        };
        request.onload = () => {
          const tag = request.getResponseHeader("ETag");
          if (request.status >= 200 && request.status < 300 && tag) {
            uploadedBytes.set(partNumber, end - start);
            resolve(tag);
          } else {
            reject(
              new Error(
                request.status >= 200 && request.status < 300
                  ? "R2 did not return the multipart ETag; check bucket CORS settings"
                  : `Part upload failed (${request.status})`
              )
            );
          }
        };
        request.onerror = () => reject(new Error("Network error while uploading a file part"));
        request.onabort = () => reject(new Error("Upload cancelled"));
        request.onloadend = () => activeRequests.delete(request);
        request.send(file.slice(start, end));
      });
      parts.push({ partNumber, etag });
    };

    const worker = async () => {
      while (!cancelled) {
        const partNumber = nextPart++;
        if (partNumber > upload.partCount) return;
        await sendPart(partNumber);
      }
      throw new Error("Upload cancelled");
    };
    await Promise.all(
      Array.from(
        { length: Math.min(PART_CONCURRENCY, upload.partCount) },
        () => worker()
      )
    );
    if (cancelled) throw new Error("Upload cancelled");

    completing = true;
    const completed = await requestJson(
      `admin/media-uploads/${encodeURIComponent(sessionId!)}/complete`,
      csrfToken,
      { parts: parts.sort((a, b) => a.partNumber - b.partNumber) }
    );
    sessionId = undefined;
    onProgress(100);
    const result = completed?.video ?? completed?.file;
    if (!result?.url || !result?.public_id) {
      throw new Error("The server did not return completed media metadata");
    }
    return result;
  })().catch(async (error: unknown) => {
    if (sessionId) {
      try {
        await (cancelPromise ?? cancelSession());
      } catch (cleanupError) {
        const message =
          cleanupError instanceof Error ? cleanupError.message : "unknown cleanup error";
        throw new Error(`Upload failed and multipart cleanup failed: ${message}`);
      }
    }
    if (cancelled) throw new Error("Upload cancelled");
    throw error;
  });

  return { xhr: task, done };
};
