import { Colors } from "@constants/Colors";
import { effectiveZoomMode, WEB_APP_URL } from "@constants/zoom";
import { useZoomNative } from "@components/liveclass/zoom.native.host";
import { router } from "expo-router";
import { usePreventScreenCapture } from "expo-screen-capture";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type Permission,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import {
  ApiError,
  fetchMobileMeetingToken,
  joinLiveClass,
} from "@utils/api";

const logZoomLive = (
  event: string,
  meetingId: string,
  detail: Record<string, number | string | undefined> = {},
) =>
  console.info("[ZOOM_LIVE]", {
    event,
    meetingId: meetingId.length > 4 ? `…${meetingId.slice(-4)}` : "****",
    ...detail,
  });

type Stage =
  | { kind: "permissions" }
  | { kind: "loading"; label: string }
  | { kind: "native" }
  | { kind: "webview"; uri: string }
  | { kind: "error"; message: string; retryable: boolean; openSettings?: boolean };

// microphone is required to take part; camera is optional (video is off by
// default for students), so a denied camera does not block joining
async function requestMeetingPermissions(): Promise<"granted" | "denied" | "blocked"> {
  if (Platform.OS !== "android") return "granted"; // iOS prompts on first use
  const wanted: Permission[] = [
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    PermissionsAndroid.PERMISSIONS.CAMERA,
  ];
  if (Number(Platform.Version) >= 31) {
    wanted.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  }
  const result = await PermissionsAndroid.requestMultiple(wanted);
  const mic = result[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (mic === PermissionsAndroid.RESULTS.GRANTED) return "granted";
  return mic === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? "blocked" : "denied";
}

const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message;
  if (
    error &&
    typeof error === "object" &&
    (error as { name?: unknown }).name === "AbortError"
  ) {
    return "The request timed out. Check your internet connection and try again.";
  }
  if (error instanceof TypeError) {
    return "Network error — check your internet connection and try again.";
  }
  return error instanceof Error ? error.message : fallback;
};

const NATIVE_PHASE_LABEL: Record<string, string> = {
  idle: "Opening Zoom…",
  connecting: "Connecting to the meeting…",
  "waiting-for-host": "Waiting for the host to start the class…",
  "in-meeting": "You are in the meeting.",
  ended: "The meeting has ended.",
  failed: "Could not join the meeting.",
};

export default function MeetingScreen({ id, title }: { id: string; title?: string }) {
  const insets = useSafeAreaInsets();
  const native = useZoomNative();
  const [stage, setStage] = useState<Stage>({ kind: "permissions" });
  const [mode] = useState(effectiveZoomMode);
  const launchedRef = useRef(false);
  const webViewLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startInFlightRef = useRef(false);
  const retryCountRef = useRef(0);

  const { launch } = native;

  // students must not screenshot / screen-record a live class. This sets
  // FLAG_SECURE on Android (and hides content from recordings on iOS) while
  // this screen is mounted — covers the WebView meeting. The native Zoom SDK
  // opens its own activities; those are secured by the withSecureZoomActivities
  // config plugin.
  usePreventScreenCapture("live-meeting");

  // every setStage happens after an await, so this is safe to kick off from
  // an effect; `retry` resets the screen first
  const start = useCallback(async () => {
    if (startInFlightRef.current) return;
    startInFlightRef.current = true;
    try {
      logZoomLive("JOIN_CLICKED", id, { retryCount: retryCountRef.current });
      const permission = await requestMeetingPermissions();
      if (permission !== "granted") {
        setStage({
          kind: "error",
          message:
            "Microphone permission is needed to join the class. Allow it and try again.",
          retryable: permission === "denied",
          openSettings: permission === "blocked",
        });
        return;
      }

      if (mode === "native") {
        setStage({ kind: "loading", label: "Preparing the meeting…" });
        const requestStartedAt = Date.now();
        logZoomLive("CREDENTIALS_REQUESTED", id, {
          retryCount: retryCountRef.current,
        });
        const payload = await joinLiveClass(id);
        logZoomLive("AUTH_VALIDATED", id, {
          durationMs: Date.now() - requestStartedAt,
          retryCount: retryCountRef.current,
        });
        logZoomLive("CREDENTIALS_RECEIVED", id, {
          durationMs: Date.now() - requestStartedAt,
          retryCount: retryCountRef.current,
        });
        setStage({ kind: "native" });
        launchedRef.current = true;
        await launch(payload);
      } else {
        setStage({ kind: "loading", label: "Preparing the meeting…" });
        const requestStartedAt = Date.now();
        logZoomLive("CREDENTIALS_REQUESTED", id, {
          retryCount: retryCountRef.current,
        });
        const token = await fetchMobileMeetingToken(id);
        logZoomLive("AUTH_VALIDATED", id, {
          durationMs: Date.now() - requestStartedAt,
          retryCount: retryCountRef.current,
        });
        logZoomLive("CREDENTIALS_RECEIVED", id, {
          durationMs: Date.now() - requestStartedAt,
          retryCount: retryCountRef.current,
        });
        setStage({
          kind: "webview",
          uri: `${WEB_APP_URL}/mobile-meeting/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}&retryCount=${retryCountRef.current}`,
        });
      }
    } catch (error) {
      logZoomLive("CREDENTIALS_FAILED", id, {
        message: "Meeting credential request failed",
        retryCount: retryCountRef.current,
      });
      setStage({
        kind: "error",
        message: errorMessage(error, "Could not open the meeting."),
        retryable: true,
      });
    } finally {
      startInFlightRef.current = false;
    }
  }, [id, mode, launch]);

  const retry = useCallback(() => {
    retryCountRef.current += 1;
    logZoomLive("RETRY_REQUESTED", id, { retryCount: retryCountRef.current });
    setStage({ kind: "permissions" });
    void start();
  }, [id, start]);

  // run once on open — retries are explicit
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void start();
  }, [start]);

  // native: the Zoom UI sits on top of this screen; once the meeting ends,
  // close our screen too
  useEffect(() => {
    if (stage.kind === "native" && launchedRef.current && native.phase === "ended") {
      router.back();
    }
  }, [native.phase, stage.kind]);

  // the WebView may be killed by the OS while the app is in the background;
  // on return, rebuild it with a fresh one-time token (the old one is spent)
  const webviewDiedRef = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && webviewDiedRef.current) {
        webviewDiedRef.current = false;
        retry();
      }
    });
    return () => sub.remove();
  }, [retry]);

  const onWebMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as {
        source?: string;
        type?: string;
        message?: string;
      };
      if (data.source !== "super100-meeting") return;
      if (data.type === "left") logZoomLive("LEAVING", id);
      if (data.type === "ready") {
        if (webViewLoadTimerRef.current) {
          clearTimeout(webViewLoadTimerRef.current);
          webViewLoadTimerRef.current = null;
        }
        return;
      }
      if (data.type === "left" && stage.kind === "webview") router.back();
      if (data.type === "error") {
        if (webViewLoadTimerRef.current) {
          clearTimeout(webViewLoadTimerRef.current);
          webViewLoadTimerRef.current = null;
        }
        setStage({
          kind: "error",
          message: data.message || "Could not open the meeting.",
          retryable: true,
        });
      }
    } catch {
      /* not ours */
    }
  };

  const onWebViewGone = () => {
    if (AppState.currentState === "active") {
      retry();
    } else {
      webviewDiedRef.current = true;
    }
  };

  const onWebViewLoadStart = () => {
    if (webViewLoadTimerRef.current) clearTimeout(webViewLoadTimerRef.current);
    webViewLoadTimerRef.current = setTimeout(() => {
      webViewLoadTimerRef.current = null;
      setStage((current) =>
        current.kind === "webview"
          ? {
              kind: "error",
              message: "The meeting page took too long to load. Check your connection and retry.",
              retryable: true,
            }
          : current,
      );
    }, 45_000);
  };
  useEffect(
    () => () => {
      if (webViewLoadTimerRef.current) clearTimeout(webViewLoadTimerRef.current);
    },
    [],
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title} numberOfLines={1}>
          {title || "Live class"}
        </Text>
        <Pressable style={styles.leaveButton} onPress={() => router.back()}>
          <Text style={styles.leaveText}>
            {stage.kind === "webview" ? "Leave" : "Close"}
          </Text>
        </Pressable>
      </View>

      {stage.kind === "webview" ? (
        <WebView
          source={{ uri: stage.uri }}
          style={styles.webview}
          originWhitelist={["https://*", "http://*"]}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grant"
          onMessage={onWebMessage}
          onLoadStart={onWebViewLoadStart}
          onContentProcessDidTerminate={onWebViewGone}
          onRenderProcessGone={onWebViewGone}
          onError={() => {
            if (webViewLoadTimerRef.current) {
              clearTimeout(webViewLoadTimerRef.current);
              webViewLoadTimerRef.current = null;
            }
            logZoomLive("CONNECTION_FAILED", id, {
              message: "Meeting page failed to load",
              retryCount: retryCountRef.current,
            });
            setStage({
              kind: "error",
              message: "Network error — the meeting page could not be loaded.",
              retryable: true,
            });
          }}
          onHttpError={(event) => {
            if (event.nativeEvent.statusCode >= 400) {
              if (webViewLoadTimerRef.current) {
                clearTimeout(webViewLoadTimerRef.current);
                webViewLoadTimerRef.current = null;
              }
              setStage({
                kind: "error",
                message: "The meeting page could not be opened. Please retry.",
                retryable: true,
              });
            }
          }}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.overlay}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.overlayText}>Connecting…</Text>
            </View>
          )}
        />
      ) : stage.kind === "error" ? (
        <View style={styles.center}>
          <Text style={styles.message}>{stage.message}</Text>
          <View style={styles.actions}>
            {stage.openSettings ? (
              <Pressable style={styles.primary} onPress={() => void Linking.openSettings()}>
                <Text style={styles.primaryText}>Open settings</Text>
              </Pressable>
            ) : stage.retryable ? (
              <Pressable style={styles.primary} onPress={retry}>
                <Text style={styles.primaryText}>Try again</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.secondary} onPress={() => router.back()}>
              <Text style={styles.secondaryText}>Back</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.center}>
          {stage.kind === "native" && native.phase === "failed" ? (
            <>
              <Text style={styles.message}>
                {native.lastError || NATIVE_PHASE_LABEL.failed}
              </Text>
              <View style={styles.actions}>
                <Pressable style={styles.primary} onPress={retry}>
                  <Text style={styles.primaryText}>Try again</Text>
                </Pressable>
                <Pressable style={styles.secondary} onPress={() => router.back()}>
                  <Text style={styles.secondaryText}>Back</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text style={styles.overlayText}>
                {stage.kind === "native"
                  ? NATIVE_PHASE_LABEL[native.phase] ?? "Connecting…"
                  : stage.kind === "loading"
                    ? stage.label
                    : "Checking permissions…"}
              </Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: Colors.background,
  },
  title: {
    flex: 1,
    marginRight: 10,
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  leaveButton: {
    backgroundColor: "#DC2626",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  leaveText: { fontFamily: "Nunito_700Bold", fontSize: 13, color: "#FFFFFF" },
  webview: { flex: 1, backgroundColor: "#000000" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  overlayText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    color: "#FFFFFF",
    textAlign: "center",
    paddingHorizontal: 24,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 28,
  },
  message: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 15,
    lineHeight: 21,
    color: "#FFFFFF",
    textAlign: "center",
  },
  actions: { flexDirection: "row", gap: 10 },
  primary: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  primaryText: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: "#FFFFFF" },
  secondary: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  secondaryText: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: "#FFFFFF" },
});
