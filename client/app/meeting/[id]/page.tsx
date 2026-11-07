"use client";
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import Heading from "@/app/utils/Heading";
import ZoomMeetingClient from "@/app/components/LiveClass/ZoomMeetingClient";
import {
  apiErrorMessage,
  useJoinMeetingMutation,
} from "@/redux/features/liveclass/meetingApi";

// signed-in meeting page — students join, admins start as host
const MeetingPage = ({ params }: { params: { id: string } }) => {
  const router = useRouter();
  const { user } = useSelector((state: any) => state.auth);
  const [joinMeeting, { data, error, isLoading, isUninitialized }] =
    useJoinMeetingMutation();

  // once per mount — every call mints a new signature and would re-join
  const requested = useRef(false);
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    joinMeeting(params.id);
  }, [joinMeeting, params.id]);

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
            <p className="text-[14px] font-Poppins">Preparing the meeting…</p>
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center gap-4 text-white text-center px-6">
            <p className="text-[15px] font-Poppins max-w-md">
              {status === 401
                ? "Sign in to join this class."
                : apiErrorMessage(error, "Couldn't open this meeting.")}
            </p>
            <div className="flex gap-3">
              {status === 425 && (
                <button
                  onClick={() => joinMeeting(params.id)}
                  className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold"
                >
                  Try Again
                </button>
              )}
              <Link
                href={backHref}
                className="bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold"
              >
                Back to Live Classes
              </Link>
            </div>
          </div>
        ) : data ? (
          <ZoomMeetingClient join={data} onLeave={() => router.push(backHref)} />
        ) : null}
      </div>
    </div>
  );
};

export default MeetingPage;
