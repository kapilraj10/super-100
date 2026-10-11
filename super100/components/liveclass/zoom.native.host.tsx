import {
  addZoomEventListener,
  useZoom,
  ZoomSDKProvider,
  type MobileRTCMeetingState,
} from "@zoom/meetingsdk-react-native";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { isNativeZoomAvailable } from "@constants/zoom";
import type { MeetingJoinPayload } from "@utils/api";

type ZoomSDKContext = ReturnType<typeof useZoom>;

// Owns the native Zoom Meeting SDK for the whole app.
//
// The SDK is initialised with the meeting's SDK JWT (from POST
// /meetings/:id/join), so it is initialised lazily on the first join and then
// reused. It is only re-initialised when switching to a different meeting or
// when the JWT is close to expiry. The SDK provider is rendered as a SIBLING
// of the app, so (re)initialising never remounts the navigation tree.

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

const ZoomNativeContext = createContext<ZoomNativeContextValue | null>(null);

const AUTH_TIMEOUT_MS = 20000;
// the backend signs JWTs for 2h — re-initialise a bit before that
const SDK_SESSION_MAX_AGE_MS = 100 * 60 * 1000;

const AUTH_SUCCESS = new Set(["MobileRTCAuthError_Success", "ZOOM_ERROR_SUCCESS"]);
const MEET_SUCCESS = new Set(["MobileRTCMeetError_Success", "MEETING_ERROR_SUCCESS"]);

// iOS and Android report states with different names
const toPhase = (state: MobileRTCMeetingState): NativeMeetingPhase | null => {
  const s = String(state).replace("MobileRTCMeetingState_", "").toLowerCase();
  if (s === "connecting" || s === "reconnecting") return "connecting";
  if (s === "waitingforhost" || s === "inwaitingroom") return "waiting-for-host";
  if (s === "inmeeting") return "in-meeting";
  if (s === "ended" || s === "idle" || s === "disconnecting") return "ended";
  if (s === "failed") return "failed";
  return null;
};

const describeMeetError = (error: string): string => {
  const e = error.toLowerCase();
  if (e.includes("notstart") || e.includes("not_start")) {
    return "The meeting has not started yet. Please wait for the host.";
  }
  if (e.includes("password")) return "The meeting passcode was rejected.";
  if (e.includes("notexist") || e.includes("not_exist")) {
    return "This meeting no longer exists.";
  }
  if (e.includes("meetingover") || e.includes("over")) return "This meeting has ended.";
  if (e.includes("network") || e.includes("connection") || e.includes("timeout")) {
    return "Network error — check your connection and try again.";
  }
  return `Could not join the meeting (${error}).`;
};

const describeAuthError = (error: string): string => {
  const e = error.toLowerCase();
  if (e.includes("network")) return "Network error — could not reach Zoom.";
  if (e.includes("token") || e.includes("key") || e.includes("secret")) {
    return "Zoom rejected the app credentials. Please contact support.";
  }
  return `Could not start Zoom (${error}).`;
};

// captures the provider's API so the host (outside the provider) can use it
function ZoomBridge({ zoomRef }: { zoomRef: React.MutableRefObject<ZoomSDKContext | null> }) {
  const zoom = useZoom();
  useEffect(() => {
    zoomRef.current = zoom;
    return () => {
      zoomRef.current = null;
    };
  }, [zoom, zoomRef]);
  return null;
}

interface SdkSession {
  key: number;
  meetingNumber: string;
  startedAt: number;
  config: { jwtToken: string; domain: string; enableLog: boolean };
}

export function ZoomNativeHost({ children }: { children: React.ReactNode }) {
  const available = useMemo(() => isNativeZoomAvailable(), []);
  const zoomRef = useRef<ZoomSDKContext | null>(null);
  const sessionRef = useRef<SdkSession | null>(null);
  const authedRef = useRef(false);
  const [session, setSession] = useState<SdkSession | null>(null);
  const [phase, setPhase] = useState<NativeMeetingPhase>("idle");
  const [lastError, setLastError] = useState<string | null>(null);

  useEffect(() => {
    if (!available) return;
    const subscriptions = [
      addZoomEventListener("onMeetingStateChange", ({ state }) => {
        const next = toPhase(state);
        if (next) setPhase(next);
      }),
      addZoomEventListener("onMeetingError", ({ error }) => {
        setLastError(describeMeetError(String(error)));
        setPhase("failed");
      }),
      addZoomEventListener("onAuthIdentityExpired", () => {
        authedRef.current = false;
      }),
    ];
    return () => subscriptions.forEach((s) => s.remove());
  }, [available]);

  // (re)initialise the SDK with this JWT and wait for Zoom's auth result
  const initialise = useCallback((payload: MeetingJoinPayload) => {
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        sub.remove();
        reject(new Error("Zoom took too long to start. Check your connection and try again."));
      }, AUTH_TIMEOUT_MS);

      const sub = addZoomEventListener("onAuthReturn", ({ error }) => {
        clearTimeout(timer);
        sub.remove();
        if (AUTH_SUCCESS.has(String(error))) {
          authedRef.current = true;
          resolve();
        } else {
          authedRef.current = false;
          reject(new Error(describeAuthError(String(error))));
        }
      });

      // tear the old SDK instance down first (cleanup never resolves on
      // Android, so don't await it — native calls run in order anyway)
      if (sessionRef.current && zoomRef.current) {
        try {
          void zoomRef.current.cleanup();
        } catch {
          /* already torn down */
        }
      }

      const next: SdkSession = {
        key: (sessionRef.current?.key ?? 0) + 1,
        meetingNumber: payload.meetingNumber,
        startedAt: Date.now(),
        config: { jwtToken: payload.signature, domain: "zoom.us", enableLog: __DEV__ },
      };
      authedRef.current = false;
      sessionRef.current = next;
      setSession(next);
    });
  }, []);

  const waitForBridge = async () => {
    for (let i = 0; i < 50 && !zoomRef.current; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!zoomRef.current) throw new Error("Zoom could not be loaded on this device.");
    return zoomRef.current;
  };

  const launch = useCallback(
    async (payload: MeetingJoinPayload) => {
      if (!available) {
        throw new Error("The Zoom SDK is not available in this build.");
      }
      setLastError(null);
      setPhase("connecting");

      try {
        const current = sessionRef.current;
        const reusable =
          current &&
          authedRef.current &&
          current.meetingNumber === payload.meetingNumber &&
          Date.now() - current.startedAt < SDK_SESSION_MAX_AGE_MS;
        if (!reusable) await initialise(payload);

        const zoom = await waitForBridge();
        const result =
          payload.role === 1 && payload.zak
            ? await zoom.startMeeting({
                userName: payload.userName,
                meetingNumber: payload.meetingNumber,
                zoomAccessToken: payload.zak,
                noInvite: true,
              })
            : await zoom.joinMeeting({
                userName: payload.userName,
                meetingNumber: payload.meetingNumber,
                password: payload.password,
                noInvite: true,
              });

        if (!MEET_SUCCESS.has(String(result))) {
          throw new Error(describeMeetError(String(result)));
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Could not open the meeting.";
        setLastError(message);
        setPhase("failed");
        throw new Error(message);
      }
    },
    [available, initialise],
  );

  const value = useMemo(
    () => ({ phase, lastError, launch }),
    [phase, lastError, launch],
  );

  return (
    <ZoomNativeContext.Provider value={value}>
      {children}
      {available && session ? (
        <ZoomSDKProvider key={session.key} config={session.config}>
          <ZoomBridge zoomRef={zoomRef} />
        </ZoomSDKProvider>
      ) : null}
    </ZoomNativeContext.Provider>
  );
}

export function useZoomNative(): ZoomNativeContextValue {
  const value = useContext(ZoomNativeContext);
  if (!value) throw new Error("useZoomNative must be used inside ZoomNativeHost");
  return value;
}
