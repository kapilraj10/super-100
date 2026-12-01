"use client";
import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const Loading = () => {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTimedOut(true);
      const bridge = (
        window as Window & {
          ReactNativeWebView?: { postMessage: (message: string) => void };
        }
      ).ReactNativeWebView;
      bridge?.postMessage(
        JSON.stringify({
          source: "super100-meeting",
          type: "error",
          message: "Zoom took too long to load. Tap Try again to rejoin.",
        }),
      );
    }, 30_000);
    return () => clearTimeout(timer);
  }, []);

  return timedOut ? (
    <div className="fixed inset-0 flex items-center justify-center bg-black px-6 text-center text-white">
      Zoom took too long to load. Go back and retry.
    </div>
  ) : (
    <div className="fixed inset-0 flex items-center justify-center bg-black">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
    </div>
  );
};

const ZoomMobileMeetingClientView = dynamic(
  () => import("./ZoomMobileMeeting"),
  {
    ssr: false,
    loading: Loading,
  },
);

export default ZoomMobileMeetingClientView;
