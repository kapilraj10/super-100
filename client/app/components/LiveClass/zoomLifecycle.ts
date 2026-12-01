export type ZoomStage =
  | "idle"
  | "validating"
  | "fetching_credentials"
  | "initializing_sdk"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "failed"
  | "leaving";

export const ZOOM_CREDENTIALS_TIMEOUT_MS = 20_000;
export const ZOOM_INIT_TIMEOUT_MS = 30_000;
export const ZOOM_JOIN_TIMEOUT_MS = 60_000;
export const ZOOM_RECONNECT_TIMEOUT_MS = 45_000;

export const withTimeout = <T>(
  operation: PromiseLike<T>,
  timeoutMs: number,
  label: string,
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out`)),
      timeoutMs,
    );
    Promise.resolve(operation).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

export const logZoomLive = (
  event: string,
  meetingId: string,
  detail: Record<string, string | number | undefined> = {},
) => {
  const maskedMeetingId =
    meetingId.length > 4 ? `…${meetingId.slice(-4)}` : "****";
  console.info("[ZOOM_LIVE]", {
    event,
    meetingId: maskedMeetingId,
    ...detail,
  });
};

export const getZoomErrorCode = (error: unknown): number | undefined => {
  if (!error || typeof error !== "object") return undefined;
  const candidate = error as { errorCode?: unknown; code?: unknown };
  const code = Number(candidate.errorCode ?? candidate.code);
  return Number.isFinite(code) ? code : undefined;
};
