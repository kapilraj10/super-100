"use client";
import dynamic from "next/dynamic";

// the Zoom SDK needs `window` — never render it on the server
const ZoomMeetingClient = dynamic(() => import("./ZoomMeeting"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[320px] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
    </div>
  ),
});

export default ZoomMeetingClient;
