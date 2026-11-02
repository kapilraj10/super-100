import React, { createContext, useContext } from "react";

import type { MeetingJoinPayload } from "@utils/api";

// The native Zoom Meeting SDK (@zoom/meetingsdk-react-native) was removed to
// keep the app download small — its native libraries alone added ~275 MB.
// Live classes now always open the web app's /mobile-meeting page in a
// WebView (see constants/zoom.ts). This file keeps the old API so the meeting
// screen is unchanged; to bring the native SDK back, restore this file from
// git history and re-add the package, the withSecureZoomActivities plugin
// and patches/@zoom+meetingsdk-react-native+7.0.5.patch (its Gradle fix).

export type NativeMeetingPhase =
  | "idle"
  | "connecting"
  | "waiting-for-host"
  | "in-meeting"
  | "ended"
  | "failed";

interface ZoomNativeContextValue {
  phase: NativeMeetingPhase;
  lastError: string | null;
  launch: (payload: MeetingJoinPayload) => Promise<void>;
}

const unavailable: ZoomNativeContextValue = {
  phase: "idle",
  lastError: null,
  launch: async () => {
    throw new Error("Native Zoom is not included in this app build.");
  },
};

const ZoomNativeContext = createContext<ZoomNativeContextValue>(unavailable);

export function ZoomNativeHost({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useZoomNative(): ZoomNativeContextValue {
  return useContext(ZoomNativeContext);
}
