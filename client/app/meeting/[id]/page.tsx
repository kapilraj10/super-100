"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import useAuthState from "@/app/hooks/useAuthState";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Heading from "@/app/utils/Heading";
import ZoomMeetingClient from "@/app/components/LiveClass/ZoomMeetingClient";
import {
  apiErrorMessage,
  useJoinMeetingMutation,
} from "@/redux/features/liveclass/meetingApi";
import {
  logZoomLive,
  ZOOM_CREDENTIALS_TIMEOUT_MS,
  type ZoomStage,
} from "@/app/components/LiveClass/zoomLifecycle";

// signed-in meeting page — students join, admins start as host
const MeetingPage = ({ params }: { params: { id: string } }) => {
  const router = useRouter();
  const { user } = useAuthState();
  const [joinMeeting, { data, error, isLoading, isUninitialized }] =
    useJoinMeetingMutation();
  const requestedIdRef = useRef<string | null>(null);
  const requestInFlightRef = useRef(false);
  const [joinAttempt, setJoinAttempt] = useState(0);
  const [joinStage, setJoinStage] = useState<ZoomStage>("idle");

  const requestJoin = useCallback(() => {
    if (requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    const attempt = joinAttempt + 1;
    setJoinAttempt(attempt);
    setJoinStage("validating");
    logZoomLive("JOIN_CLICKED", params.id, { retryCount: attempt - 1 });
    setJoinStage("fetching_credentials");
    const startedAt = performance.now();
    logZoomLive("CREDENTIALS_REQUESTED", params.id, { retryCount: attempt - 1 });
    const request = joinMeeting(params.id);
    const timeout = window.setTimeout(
      () => request.abort(),
      ZOOM_CREDENTIALS_TIMEOUT_MS,
    );
    void request
      .unwrap()
      .then(() => {
        setJoinStage("initializing_sdk");
        logZoomLive("AUTH_VALIDATED", params.id, {
          durationMs: Math.round(performance.now() - startedAt),
          retryCount: attempt - 1,
        });
        logZoomLive("CREDENTIALS_RECEIVED", params.id, {
          durationMs: Math.round(performance.now() - startedAt),
          retryCount: attempt - 1,
        });
      })
      .catch((requestError: unknown) => {
        setJoinStage("failed");
        logZoomLive("CREDENTIALS_FAILED", params.id, {
          durationMs: Math.round(performance.now() - startedAt),
          message: "Meeting credential request failed",
          errorCode:
            requestError && typeof requestError === "object"
              ? Number((requestError as { status?: unknown }).status) || undefined
              : undefined,
          retryCount: attempt - 1,
        });
      })
      .finally(() => {
        window.clearTimeout(timeout);
        requestInFlightRef.current = false;
      });
  }, [joinMeeting, joinAttempt, params.id]);

  useEffect(() => {
    if (requestedIdRef.current === params.id) return;
    requestedIdRef.current = params.id;
    requestJoin();
  }, [params.id, requestJoin]);

  const backHref = user?.role === "admin" || user?.role === "subject_admin" ? "/admin/live-classes" : "/live-classes";
  const status = (error as { status?: number })?.status;

  return (
    <div className="min-h-[100dvh] h-[100dvh] bg-black flex flex-col">
      <Heading
        title={data?.title ?? "Live class"}
        description="Join your Super 100 live class."
        keywords="Live class,Zoom,Super 100"
      />
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-black/80 border-b border-white/10">
        <p className="text-white font-Poppins font-semibold text-[15px] truncate">
          {data?.title ?? "Live class"}
        </p>
        <Link href={backHref} className="text-white/70 hover:text-white text-[13px] shrink-0">
          ← Back
        </Link>
      </div>

      <div className="flex-1 min-h-0 p-2 sm:p-4 overflow-auto">
        {isLoading || isUninitialized ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <p className="text-[14px] font-Poppins">
              {joinStage === "validating"
                ? "Checking access…"
                : "Preparing the meeting…"}
            </p>
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center gap-4 text-white text-center px-6">
            <p className="text-[15px] font-Poppins max-w-md">
              {status === 401
                ? "Sign in to join this class."
                : apiErrorMessage(error, "Couldn't open this meeting.")}
            </p>
            <div className="flex gap-3">
              <button
                onClick={requestJoin}
                className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold"
              >
                Try Again
              </button>
              <Link
                href={backHref}
                className="bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold"
              >
                Back to Live Classes
              </Link>
            </div>
          </div>
        ) : data ? (
          <ZoomMeetingClient
            key={joinAttempt}
            join={data}
            onLeave={() => router.push(backHref)}
            onRetry={requestJoin}
            retryCount={joinAttempt - 1}
          />
        ) : null}
      </div>
    </div>
  );
};

export default MeetingPage;
