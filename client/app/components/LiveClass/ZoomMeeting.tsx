"use client";
import React, { FC, useEffect, useRef, useState } from "react";
import ZoomMtgEmbedded from "@zoom/meetingsdk/embedded";
import type { MeetingJoinPayload } from "@/redux/features/liveclass/meetingApi";

// Zoom Meeting SDK "Component View": the meeting renders inside our page.
// The SDK touches `window` on import, so pages must load this component via
// next/dynamic with { ssr: false }.

type Props = {
  join: MeetingJoinPayload;
  /** called after the user leaves or the meeting ends */
  onLeave: () => void;
  /** hide our own Leave button (e.g. a page that has one in its header) */
  hideLeaveButton?: boolean;
};

type Status = "connecting" | "joined" | "ended" | "error";

type ZoomClient = ReturnType<typeof ZoomMtgEmbedded.createClient>;

// map the SDK's join failures to something a student can act on
const describeJoinError = (error: any): string => {
  const code = Number(error?.errorCode ?? error?.code);
  switch (code) {
    case 3008:
      return "The meeting has not started yet. Please wait for the host and try again.";
    case 3001:
      return "This meeting no longer exists.";
    case 3004:
      return "The meeting passcode is wrong. Ask the admin to recreate the class.";
    case 3712:
    case 3713:
      return "Your join link expired. Please go back and join again.";
    case 3000:
    case 200:
      return "Could not reach Zoom. Check your connection and try again.";
    default:
      return (
        error?.reason ||
        error?.message ||
        "Could not join the meeting. Please try again."
      );
  }
};

// fit the Zoom video panel to the space we have (phones included)
const videoSize = (root: HTMLElement | null) => {
  const width = Math.max(
    280,
    Math.min(root?.clientWidth || window.innerWidth, 1280) - 16
  );
  const maxHeight = Math.max(240, window.innerHeight - 160);
  return { width, height: Math.min(Math.round((width * 9) / 16), maxHeight) };
};

const ZoomMeeting: FC<Props> = ({ join, onLeave, hideLeaveButton }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const clientRef = useRef<ZoomClient | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    const client = ZoomMtgEmbedded.createClient();
    clientRef.current = client;

    const start = async () => {
      try {
        await client.init({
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
        });
        if (cancelled) return;

        client.on("connection-change", (payload: { state?: string }) => {
          if (cancelled) return;
          if (payload?.state === "Connected") setStatus("joined");
          if (payload?.state === "Closed") setStatus("ended");
          if (payload?.state === "Fail") {
            setError("The connection to the meeting was lost.");
            setStatus("error");
          }
        });

        await client.join({
          signature: join.signature,
          meetingNumber: join.meetingNumber,
          password: join.password,
          userName: join.userName,
          userEmail: join.userEmail || undefined,
          ...(join.zak ? { zak: join.zak } : {}),
        });
        if (!cancelled) setStatus("joined");
      } catch (err) {
        if (cancelled) return;
        console.error("Zoom join failed:", err);
        setError(describeJoinError(err));
        setStatus("error");
      }
    };

    void start();

    return () => {
      cancelled = true;
      // leave + tear down synchronously so a re-mount (or a later join)
      // gets a fresh client instead of one destroyed under its feet
      try {
        Promise.resolve(client.leaveMeeting()).catch(() => undefined);
      } catch {
        /* not in a meeting */
      }
      try {
        ZoomMtgEmbedded.destroyClient();
      } catch {
        /* already destroyed */
      }
    };
  }, [join]);

  const leave = async () => {
    try {
      await clientRef.current?.leaveMeeting();
    } catch {
      /* not in a meeting (yet) — leaving the page is enough */
    }
    onLeave();
  };

  return (
    <div className="relative w-full h-full min-h-[320px] flex flex-col">
      {!hideLeaveButton && status !== "error" && status !== "ended" && (
        <div className="flex justify-end pb-2">
          <button
            onClick={leave}
            className="bg-red-500 hover:bg-red-600 text-white px-4 py-1.5 rounded-lg text-[14px] font-Poppins"
          >
            Leave
          </button>
        </div>
      )}

      {/* Zoom renders its UI into this element */}
      <div ref={rootRef} className="zoom-meeting-root w-full flex-1 min-h-0" />

      {status === "connecting" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
          <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="text-[14px] font-Poppins">
            {join.role === 1 ? "Starting the meeting…" : "Joining the meeting…"}
          </p>
        </div>
      )}

      {(status === "error" || status === "ended") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-white px-6 text-center">
          <p className="text-[15px] font-Poppins max-w-md">
            {status === "ended" ? "The meeting has ended." : error}
          </p>
          <button
            onClick={onLeave}
            className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold font-Poppins"
          >
            Back
          </button>
        </div>
      )}
    </div>
  );
};

export default ZoomMeeting;
