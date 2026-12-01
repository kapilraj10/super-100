"use client";
import React, { FC, useEffect, useRef, useState } from "react";
import ZoomMtgEmbedded from "@zoom/meetingsdk/embedded";
import type { MeetingJoinPayload } from "@/redux/features/liveclass/meetingApi";
import {
  getZoomErrorCode,
  logZoomLive,
  withTimeout,
  ZOOM_INIT_TIMEOUT_MS,
  ZOOM_JOIN_TIMEOUT_MS,
  ZOOM_RECONNECT_TIMEOUT_MS,
} from "./zoomLifecycle";

// Zoom Meeting SDK "Component View": desktop meeting UI renders in this page.
// Load with next/dynamic and ssr:false because the SDK touches window.
type Props = {
  join: MeetingJoinPayload;
  onLeave: () => void;
  onRetry: () => void;
  retryCount: number;
  hideLeaveButton?: boolean;
};

type Status =
  | "initializing_sdk"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "leaving"
  | "ended"
  | "failed";

type ZoomClient = ReturnType<typeof ZoomMtgEmbedded.createClient>;
type ZoomOperationResult = string | { type?: string; reason?: string };

const assertZoomOperationSucceeded = (result: ZoomOperationResult) => {
  if (result && typeof result === "object" && result.type) {
    throw new Error(result.reason || "Zoom SDK operation failed");
  }
};

const describeJoinError = (error: unknown): string => {
  const code = getZoomErrorCode(error);
  const details =
    error && typeof error === "object"
      ? (error as { reason?: unknown; message?: unknown })
      : {};
  switch (code) {
    case 3008:
      return "The meeting has not started yet. Please wait for the host and try again.";
    case 3001:
      return "This meeting no longer exists.";
    case 3004:
      return "The meeting passcode is incorrect. Please contact your instructor.";
    case 3712:
    case 3713:
      return "Your join link has expired. Go back and join again.";
    case 3000:
    case 200:
      return "Couldn't reach Zoom. Check your connection and try again.";
    default:
      return typeof details.reason === "string"
        ? details.reason
        : typeof details.message === "string"
          ? details.message
          : "Couldn't join the meeting. Please try again.";
  }
};

const videoSize = (root: HTMLElement | null) => {
  const width = Math.max(
    280,
    Math.min(root?.clientWidth || window.innerWidth, 1280) - 16,
  );
  const maxHeight = Math.max(240, window.innerHeight - 160);
  return { width, height: Math.min(Math.round((width * 9) / 16), maxHeight) };
};

const ZoomMeeting: FC<Props> = ({
  join,
  onLeave,
  onRetry,
  retryCount,
  hideLeaveButton,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const clientRef = useRef<ZoomClient | null>(null);
  const cleanupQueueRef = useRef<Promise<void>>(Promise.resolve());
  const statusRef = useRef<Status>("initializing_sdk");
  const [status, setStatus] = useState<Status>("initializing_sdk");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let client: ZoomClient | null = null;
    let teardownStarted = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let initDeadlineAt = 0;
    let joinDeadlineAt = 0;
    let reconnectDeadlineAt = 0;
    let onConnectionChange = (_payload: {
      state?: string;
      errorCode?: number;
    }) => {};
    const startedAt = performance.now();

    const updateStatus = (next: Status) => {
      statusRef.current = next;
      setStatus(next);
    };

    const failConnection = (message: string, errorCode?: number) => {
      if (
        cancelled ||
        statusRef.current === "ended" ||
        statusRef.current === "failed"
      ) {
        return;
      }
      if (reconnectTimer) clearTimeout(reconnectTimer);
      initDeadlineAt = 0;
      joinDeadlineAt = 0;
      reconnectDeadlineAt = 0;
      setError(message);
      updateStatus("failed");
      logZoomLive("CONNECTION_FAILED", join.meetingNumber, {
        errorCode,
        message: "Zoom connection failed",
        durationMs: Math.round(performance.now() - startedAt),
        retryCount,
      });
      if (!client || teardownStarted) return;
      teardownStarted = true;
      const failedClient = client;
      failedClient.off("connection-change", onConnectionChange);
      void withTimeout(
        Promise.resolve(failedClient.leaveMeeting()),
        8_000,
        "Zoom failure cleanup",
      )
        .catch((cleanupError: unknown) => {
          logZoomLive("SESSION_CLEANUP_FAILED", join.meetingNumber, {
            errorCode: getZoomErrorCode(cleanupError),
          });
        })
        .finally(() => {
          if (clientRef.current === failedClient) {
            ZoomMtgEmbedded.destroyClient();
            clientRef.current = null;
          }
          logZoomLive("SESSION_CLEANED", join.meetingNumber);
        })
        .catch((cleanupError: unknown) => {
          logZoomLive("SESSION_CLEANUP_FAILED", join.meetingNumber, {
            errorCode: getZoomErrorCode(cleanupError),
          });
        });
    };

    const scheduleReconnectTimeout = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectDeadlineAt = Date.now() + ZOOM_RECONNECT_TIMEOUT_MS;
      reconnectTimer = setTimeout(
        () =>
          failConnection(
            "The meeting connection could not be restored. Check your internet and retry.",
          ),
        ZOOM_RECONNECT_TIMEOUT_MS,
      );
    };

    onConnectionChange = (payload: {
      state?: string;
      errorCode?: number;
    }) => {
      if (cancelled || statusRef.current === "failed") return;
      if (payload?.state === "Connected") {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        joinDeadlineAt = 0;
        reconnectDeadlineAt = 0;
        updateStatus("connected");
        logZoomLive("CONNECTED", join.meetingNumber, {
          durationMs: Math.round(performance.now() - startedAt),
          retryCount,
        });
      } else if (payload?.state === "Reconnecting") {
        updateStatus("reconnecting");
        scheduleReconnectTimeout();
        logZoomLive("RECONNECTING", join.meetingNumber);
      } else if (payload?.state === "Closed") {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        joinDeadlineAt = 0;
        reconnectDeadlineAt = 0;
        updateStatus("ended");
        logZoomLive("SESSION_CLEANED", join.meetingNumber, {
          durationMs: Math.round(performance.now() - startedAt),
        });
      } else if (payload?.state === "Fail") {
        failConnection("The connection to the meeting was lost.", payload.errorCode);
      }
    };

    const onOffline = () => {
      if (cancelled || statusRef.current === "ended") return;
      updateStatus("reconnecting");
      scheduleReconnectTimeout();
      logZoomLive("RECONNECTING", join.meetingNumber);
    };
    const checkDeadline = () => {
      if (cancelled || document.visibilityState !== "visible") return;
      const now = Date.now();
      if (statusRef.current === "initializing_sdk" && now >= initDeadlineAt) {
        failConnection("Zoom took too long to initialize.");
      } else if (
        statusRef.current === "connecting" &&
        joinDeadlineAt &&
        now >= joinDeadlineAt
      ) {
        failConnection("Zoom took too long to connect.");
      } else if (
        statusRef.current === "reconnecting" &&
        reconnectDeadlineAt &&
        now >= reconnectDeadlineAt
      ) {
        failConnection(
          "The meeting connection could not be restored. Check your internet and retry.",
        );
      }
    };
    const onVisibilityChange = () => checkDeadline();

    const start = async () => {
      await cleanupQueueRef.current;
      if (cancelled) return;
      client = ZoomMtgEmbedded.createClient();
      clientRef.current = client;

      try {
        updateStatus("initializing_sdk");
        logZoomLive("SDK_INITIALIZING", join.meetingNumber, {
          retryCount,
        });
        const initStartedAt = performance.now();
        initDeadlineAt = Date.now() + ZOOM_INIT_TIMEOUT_MS;
        const initResult = await withTimeout(
          client.init({
            zoomAppRoot: rootRef.current ?? undefined,
            language: "en-US",
            patchJsMedia: true,
            leaveOnPageUnload: true,
            customize: {
              video: {
                isResizable: true,
                popper: { disableDraggable: true },
                viewSizes: { default: videoSize(rootRef.current) },
              },
            },
          }),
          ZOOM_INIT_TIMEOUT_MS,
          "Zoom initialization",
        );
        assertZoomOperationSucceeded(initResult as ZoomOperationResult);
        initDeadlineAt = 0;
        if (cancelled) return;
        logZoomLive("SDK_INITIALIZED", join.meetingNumber, {
          durationMs: Math.round(performance.now() - initStartedAt),
        });

        client.on("connection-change", onConnectionChange);
        window.addEventListener("offline", onOffline);
        window.addEventListener("focus", checkDeadline);
        document.addEventListener("visibilitychange", onVisibilityChange);

        updateStatus("connecting");
        const connectStartedAt = performance.now();
        joinDeadlineAt = Date.now() + ZOOM_JOIN_TIMEOUT_MS;
        logZoomLive("CONNECTING", join.meetingNumber, {
          retryCount,
        });
        const joinResult = await withTimeout(
          client.join({
            signature: join.signature,
            meetingNumber: join.meetingNumber,
            password: join.password,
            userName: join.userName,
            userEmail: join.userEmail || undefined,
            ...(join.zak ? { zak: join.zak } : {}),
          }),
          ZOOM_JOIN_TIMEOUT_MS,
          "Zoom meeting connection",
        );
        assertZoomOperationSucceeded(joinResult as ZoomOperationResult);
        joinDeadlineAt = 0;
        if (
          !cancelled &&
          statusRef.current !== "ended" &&
          statusRef.current !== "failed"
        ) {
          if (reconnectTimer) clearTimeout(reconnectTimer);
          updateStatus("connected");
          logZoomLive("CONNECTED", join.meetingNumber, {
            durationMs: Math.round(performance.now() - connectStartedAt),
            retryCount,
          });
        }
      } catch (err) {
        if (!cancelled && statusRef.current !== "failed") {
          failConnection(describeJoinError(err), getZoomErrorCode(err));
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", checkDeadline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (!client || teardownStarted) return;
      teardownStarted = true;
      client.off("connection-change", onConnectionChange);

      const currentClient = client;
      cleanupQueueRef.current = cleanupQueueRef.current
        .then(async () => {
          try {
            await withTimeout(
              Promise.resolve(currentClient.leaveMeeting()),
              8_000,
              "Zoom cleanup",
            );
          } catch (err) {
            logZoomLive("SESSION_CLEANUP_FAILED", join.meetingNumber, {
              errorCode: getZoomErrorCode(err),
            });
          } finally {
            if (clientRef.current === currentClient) {
              ZoomMtgEmbedded.destroyClient();
              clientRef.current = null;
            }
            logZoomLive("SESSION_CLEANED", join.meetingNumber);
          }
        })
        .catch((err: unknown) => {
          logZoomLive("SESSION_CLEANUP_FAILED", join.meetingNumber, {
            errorCode: getZoomErrorCode(err),
          });
        });
    };
  }, [join, retryCount]);

  const leave = async () => {
    statusRef.current = "leaving";
    setStatus("leaving");
    logZoomLive("LEAVING", join.meetingNumber);
    try {
      if (clientRef.current) {
        await withTimeout(
          Promise.resolve(clientRef.current.leaveMeeting()),
          8_000,
          "Leaving Zoom meeting",
        );
      }
    } catch (err) {
      logZoomLive("LEAVE_FAILED", join.meetingNumber, {
        errorCode: getZoomErrorCode(err),
      });
    } finally {
      onLeave();
    }
  };

  return (
    <div className="relative flex h-full min-h-[320px] w-full flex-col">
      {!hideLeaveButton &&
        status !== "failed" &&
        status !== "ended" &&
        status !== "leaving" && (
          <div className="flex justify-end pb-2">
            <button
              onClick={leave}
              className="bg-red-500 hover:bg-red-600 text-white px-4 py-1.5 rounded-lg text-[14px] font-Poppins"
            >
              Leave
            </button>
          </div>
        )}

      <div ref={rootRef} className="zoom-meeting-root w-full flex-1 min-h-0" />

      {(status === "initializing_sdk" ||
        status === "connecting" ||
        status === "reconnecting") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
          <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="text-[14px] font-Poppins">
            {status === "initializing_sdk"
              ? "Starting Zoom…"
              : status === "reconnecting"
                ? "Reconnecting to the meeting…"
                : join.role === 1
                  ? "Starting the meeting…"
                  : "Joining the meeting…"}
          </p>
        </div>
      )}

      {(status === "failed" || status === "ended") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-white px-6 text-center">
          <p className="text-[15px] font-Poppins max-w-md">
            {status === "ended" ? "The meeting has ended." : error}
          </p>
          <div className="flex gap-3">
            {status === "failed" && (
              <button
                onClick={() => {
                  onRetry();
                }}
                className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold font-Poppins"
              >
                Retry
              </button>
            )}
            <button
              onClick={onLeave}
              className="bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold font-Poppins"
            >
              Back
            </button>
          </div>
        </div>
      )}
      {status === "leaving" && (
        <div className="absolute inset-0 flex items-center justify-center text-white">
          Leaving the meeting…
        </div>
      )}
    </div>
  );
};

export default ZoomMeeting;
