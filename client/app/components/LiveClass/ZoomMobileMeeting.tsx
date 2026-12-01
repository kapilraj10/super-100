"use client";
import React, { useEffect, useRef, useState } from "react";
import { ZoomMtg } from "@zoom/meetingsdk";
import type { MeetingJoinPayload } from "@/redux/features/liveclass/meetingApi";
import {
  getZoomErrorCode,
  logZoomLive,
  withTimeout,
  ZOOM_INIT_TIMEOUT_MS,
  ZOOM_JOIN_TIMEOUT_MS,
  ZOOM_RECONNECT_TIMEOUT_MS,
} from "./zoomLifecycle";

type Props = {
  join: MeetingJoinPayload;
  meetingId: string;
  onRetry: () => void;
  retryCount: number;
};

type Status =
  | "initializing_sdk"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "failed";

type ZoomCallbacks = {
  success: () => void;
  error: (error: unknown) => void;
};

let activeMeetingStatusHandler: ((status: number) => void) | null = null;
let meetingStatusListenerRegistered = false;

const notifyAppOfFailure = (message: string) => {
  const bridge = (
    window as Window & {
      ReactNativeWebView?: { postMessage: (message: string) => void };
    }
  ).ReactNativeWebView;
  bridge?.postMessage(
    JSON.stringify({
      source: "super100-meeting",
      type: "error",
      message,
    }),
  );
};

const runZoomCallback = (
  invoke: (callbacks: ZoomCallbacks) => void | Promise<unknown>,
  timeoutMs: number,
  label: string,
) =>
  withTimeout(
    new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (action: () => void) => {
        if (settled) return;
        settled = true;
        action();
      };
      const callbacks = {
        success: () => finish(resolve),
        error: (error: unknown) => finish(() => reject(error)),
      };
      try {
        const result = invoke(callbacks);
        if (result && typeof (result as PromiseLike<unknown>).then === "function") {
          Promise.resolve(result).then(
            () => finish(resolve),
            (error: unknown) => finish(() => reject(error)),
          );
        }
      } catch (error) {
        finish(() => reject(error));
      }
    }),
    timeoutMs,
    label,
  );

const errorMessage = (error: unknown) => {
  const code = getZoomErrorCode(error);
  if (code === 3008) {
    return "The meeting has not started yet. Please wait for the host and retry.";
  }
  if (code === 3001) return "This meeting no longer exists.";
  if (code === 3004) return "The meeting passcode is incorrect.";
  if (code === 3712 || code === 3713) {
    return "The meeting credentials expired. Retry to get fresh credentials.";
  }
  return "Could not connect to Zoom. Check your internet connection and retry.";
};

const ZoomMobileMeeting = ({
  join,
  meetingId,
  onRetry,
  retryCount,
}: Props) => {
  const statusRef = useRef<Status>("initializing_sdk");
  const activeRef = useRef(true);
  const [status, setStatus] = useState<Status>("initializing_sdk");
  const [error, setError] = useState("");

  useEffect(() => {
    activeRef.current = true;
    statusRef.current = "initializing_sdk";
    const startedAt = performance.now();
    let connectionStartedAt = startedAt;
    let operationDeadlineAt = 0;
    let reconnectDeadlineAt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const setLifecycleStatus = (next: Status) => {
      statusRef.current = next;
      setStatus(next);
    };
    const registerStatusListener = () => {
      if (meetingStatusListenerRegistered) return;
      ZoomMtg.inMeetingServiceListener("onMeetingStatus", (event: unknown) => {
        const sdkStatus =
          event && typeof event === "object"
            ? Number((event as { status?: unknown }).status)
            : Number.NaN;
        activeMeetingStatusHandler?.(sdkStatus);
      });
      meetingStatusListenerRegistered = true;
    };

    activeMeetingStatusHandler = (sdkStatus) => {
      if (!activeRef.current || statusRef.current === "failed") return;
      if (sdkStatus === 2) {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        operationDeadlineAt = 0;
        reconnectDeadlineAt = 0;
        setLifecycleStatus("connected");
        logZoomLive("CONNECTED", meetingId, {
          durationMs: Math.round(performance.now() - connectionStartedAt),
          retryCount,
        });
      } else if (sdkStatus === 3 || sdkStatus === 4) {
        setLifecycleStatus("reconnecting");
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectDeadlineAt = Date.now() + ZOOM_RECONNECT_TIMEOUT_MS;
        reconnectTimer = setTimeout(() => {
          failConnection(
            "The meeting connection could not be restored. Retry to rejoin.",
          );
        }, ZOOM_RECONNECT_TIMEOUT_MS);
        logZoomLive("RECONNECTING", meetingId, { retryCount });
      } else if (sdkStatus === 1) {
        setLifecycleStatus("connecting");
      }
    };
    const failConnection = (message: string, errorCode?: number) => {
      if (!activeRef.current || statusRef.current === "failed") return;
      operationDeadlineAt = 0;
      reconnectDeadlineAt = 0;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      setError(message);
      setLifecycleStatus("failed");
      notifyAppOfFailure(message);
      logZoomLive("CONNECTION_FAILED", meetingId, {
        errorCode,
        message: "Zoom connection failed",
        durationMs: Math.round(performance.now() - startedAt),
        retryCount,
      });
    };
    const checkDeadline = () => {
      if (!activeRef.current || document.visibilityState !== "visible") return;
      const now = Date.now();
      if (
        statusRef.current === "initializing_sdk" ||
        statusRef.current === "connecting"
      ) {
        if (operationDeadlineAt && now >= operationDeadlineAt) {
          failConnection("Zoom took too long to connect. Retry to rejoin.");
        }
      } else if (
        statusRef.current === "reconnecting" &&
        reconnectDeadlineAt &&
        now >= reconnectDeadlineAt
      ) {
        failConnection("The meeting connection could not be restored. Retry to rejoin.");
      }
    };

    const start = async () => {
      try {
        setLifecycleStatus("initializing_sdk");
        logZoomLive("SDK_INITIALIZING", meetingId, { retryCount });
        ZoomMtg.preLoadWasm();
        ZoomMtg.prepareWebSDK();
        operationDeadlineAt = Date.now() + ZOOM_INIT_TIMEOUT_MS;
        await runZoomCallback(
          (callbacks) =>
            ZoomMtg.init({
              leaveUrl: (() => {
                const url = new URL(window.location.href);
                url.searchParams.set("left", "1");
                return url.toString();
              })(),
              patchJsMedia: true,
              isSupportAV: true,
              ...callbacks,
            }),
          ZOOM_INIT_TIMEOUT_MS,
          "Zoom initialization",
        );
        operationDeadlineAt = 0;
        if (!activeRef.current) return;
        logZoomLive("SDK_INITIALIZED", meetingId, {
          durationMs: Math.round(performance.now() - startedAt),
          retryCount,
        });
        registerStatusListener();

        setLifecycleStatus("connecting");
        connectionStartedAt = performance.now();
        operationDeadlineAt = connectionStartedAt + ZOOM_JOIN_TIMEOUT_MS;
        logZoomLive("CONNECTING", meetingId, { retryCount });
        await runZoomCallback(
          (callbacks) =>
            ZoomMtg.join({
              signature: join.signature,
              meetingNumber: join.meetingNumber,
              passWord: join.password,
              userName: join.userName,
              ...(join.userEmail ? { userEmail: join.userEmail } : {}),
              ...(join.zak ? { zak: join.zak } : {}),
              ...callbacks,
            }),
          ZOOM_JOIN_TIMEOUT_MS,
          "Zoom meeting connection",
        );
        operationDeadlineAt = 0;
        if (activeRef.current) {
          if (statusRef.current !== "reconnecting") {
            if (statusRef.current !== "connected") {
              setLifecycleStatus("connected");
              logZoomLive("CONNECTED", meetingId, {
                durationMs: Math.round(performance.now() - connectionStartedAt),
                retryCount,
              });
            }
          }
        }
      } catch (error) {
        if (!activeRef.current) return;
        failConnection(errorMessage(error), getZoomErrorCode(error));
      }
    };

    window.addEventListener("focus", checkDeadline);
    document.addEventListener("visibilitychange", checkDeadline);
    void start();
    return () => {
      activeRef.current = false;
      activeMeetingStatusHandler = null;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener("focus", checkDeadline);
      document.removeEventListener("visibilitychange", checkDeadline);
      logZoomLive("SESSION_CLEANED", meetingId);
    };
  }, [join, meetingId, retryCount]);

  const retry = () => {
    logZoomLive("RETRY_REQUESTED", meetingId, { retryCount });
    onRetry();
  };

  return (
    <>
      {status === "initializing_sdk" && (
        <div className="fixed inset-0 z-[110] flex flex-col items-center justify-center gap-3 bg-black text-center text-white">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          <p className="px-6 text-[14px] font-Poppins">Starting Zoom…</p>
        </div>
      )}
      {status === "reconnecting" && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[110] bg-black/80 px-4 py-3 text-center text-[14px] text-white">
          Reconnecting to the meeting…
        </div>
      )}
      {status === "failed" && (
        <div className="fixed inset-0 z-[110] flex flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
          <p className="max-w-md text-[15px] font-Poppins">{error}</p>
          <button
            onClick={retry}
            className="rounded-xl bg-brand-600 px-5 py-2.5 text-[14px] font-semibold"
          >
            Retry
          </button>
        </div>
      )}
    </>
  );
};

export default ZoomMobileMeeting;
