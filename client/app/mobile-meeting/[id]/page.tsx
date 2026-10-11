"use client";
import React, { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import ZoomMeetingClient from "@/app/components/LiveClass/ZoomMeetingClient";
import {
  apiErrorMessage,
  useJoinMeetingWithMobileTokenMutation,
} from "@/redux/features/liveclass/meetingApi";

// Opened by the mobile app's WebView fallback. Authenticated only by the
// short-lived, single-use `token` query param — never by a user session.
// The app watches for the "super100-meeting:" messages below to close itself.
const postToApp = (type: "left" | "error", message?: string) => {
  const bridge = (window as any).ReactNativeWebView;
  bridge?.postMessage(JSON.stringify({ source: "super100-meeting", type, message }));
};

const MobileMeetingPage = ({ params }: { params: { id: string } }) => {
  const token = useSearchParams()?.get("token") ?? "";
  const [joinMeeting, { data, error, isLoading, isUninitialized }] =
    useJoinMeetingWithMobileTokenMutation();
  const requested = useRef(false);

  useEffect(() => {
    // the token is single-use: request exactly once, even under StrictMode
    if (requested.current || !token) return;
    requested.current = true;
    joinMeeting({ id: params.id, mobileToken: token });
  }, [joinMeeting, params.id, token]);

  useEffect(() => {
    if (error) postToApp("error", apiErrorMessage(error, "Could not open this meeting."));
  }, [error]);

  return (
    <div className="min-h-[100dvh] h-[100dvh] bg-black flex flex-col p-1">
      {!token ? (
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
          {apiErrorMessage(error, "Could not open this meeting.")}
        </p>
      ) : data ? (
        <ZoomMeetingClient join={data} onLeave={() => postToApp("left")} />
      ) : null}
    </div>
  );
};

export default MobileMeetingPage;
