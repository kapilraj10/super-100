"use client";
import React, { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import ZoomMobileMeetingClientView from "@/app/components/LiveClass/ZoomMobileMeetingClientView";
import {
  apiErrorMessage,
  useJoinMeetingWithMobileTokenMutation,
} from "@/redux/features/liveclass/meetingApi";
import {
  logZoomLive,
  ZOOM_CREDENTIALS_TIMEOUT_MS,
} from "@/app/components/LiveClass/zoomLifecycle";

// Opened by the mobile app's WebView fallback. Authenticated only by the
// short-lived, single-use `token` query param — never by a user session.
// The app watches for the "super100-meeting:" messages below to close itself.
const postToApp = (type: "ready" | "left" | "error", message?: string) => {
  const bridge = (
    window as Window & {
      ReactNativeWebView?: { postMessage: (message: string) => void };
    }
  ).ReactNativeWebView;
  bridge?.postMessage(JSON.stringify({ source: "super100-meeting", type, message }));
};

const MobileMeetingPage = ({ params }: { params: { id: string } }) => {
  const searchParams = useSearchParams();
  const token = searchParams?.get("token") ?? "";
  const left = searchParams?.get("left") === "1";
  const retryCount = Math.max(
    0,
    Number.parseInt(searchParams?.get("retryCount") ?? "0", 10) || 0,
  );
  const [joinMeeting, { data, error, isLoading, isUninitialized }] =
    useJoinMeetingWithMobileTokenMutation();
  const requested = useRef(false);

  useEffect(() => {
    postToApp("ready");
  }, []);

  useEffect(() => {
    if (left) {
      logZoomLive("LEAVING", params.id, { retryCount });
      postToApp("left");
      return;
    }
    // the token is single-use: request exactly once, even under StrictMode
    if (requested.current || !token) return;
    requested.current = true;
    const startedAt = performance.now();
    logZoomLive("CREDENTIALS_REQUESTED", params.id, { retryCount });
    const request = joinMeeting({ id: params.id, mobileToken: token });
    const timeout = window.setTimeout(
      () => request.abort(),
      ZOOM_CREDENTIALS_TIMEOUT_MS,
    );
    void request
      .unwrap()
      .then(() =>
        logZoomLive("CREDENTIALS_RECEIVED", params.id, {
          durationMs: Math.round(performance.now() - startedAt),
          retryCount,
        }),
      )
      .catch((requestError: unknown) =>
        logZoomLive("CREDENTIALS_FAILED", params.id, {
          durationMs: Math.round(performance.now() - startedAt),
          message: "Mobile meeting credential request failed",
          errorCode:
            requestError && typeof requestError === "object"
              ? Number((requestError as { status?: unknown }).status) || undefined
              : undefined,
          retryCount,
        }),
      )
      .finally(() => window.clearTimeout(timeout));
  }, [joinMeeting, left, params.id, retryCount, token]);

  useEffect(() => {
    if (error) postToApp("error", apiErrorMessage(error, "Couldn't open this meeting."));
  }, [error]);

  return (
    <div className="min-h-[100dvh] h-[100dvh] bg-black flex flex-col p-1">
      {left ? (
        <p className="m-auto text-white text-center px-6 font-Poppins text-[15px]">
          You left the live class.
        </p>
      ) : !token ? (
        <p className="m-auto text-white text-center px-6 font-Poppins text-[15px]">
          This meeting link is incomplete. Go back and tap Join again.
        </p>
      ) : isLoading || isUninitialized ? (
        <div className="m-auto flex flex-col items-center gap-3 text-white">
          <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="text-[14px] font-Poppins">Preparing the meeting…</p>
        </div>
      ) : error ? (
        <p className="m-auto text-white text-center px-6 font-Poppins text-[15px]">
          {apiErrorMessage(error, "Couldn't open this meeting.")}
        </p>
      ) : data ? (
        <ZoomMobileMeetingClientView
          join={data}
          meetingId={params.id}
          retryCount={retryCount}
          onRetry={() =>
            postToApp("error", "Could not connect to Zoom. Tap Try again to rejoin.")
          }
        />
      ) : null}
    </div>
  );
};

export default MobileMeetingPage;
