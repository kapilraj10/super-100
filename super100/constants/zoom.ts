import { NativeModules, Platform } from "react-native";

// how the mobile app opens Zoom meetings:
//  - "native":  official Zoom Meeting SDK (needs a development/production
//               build — it does NOT run in Expo Go)
//  - "webview": the web app's /mobile-meeting page inside react-native-webview
export type ZoomMobileMode = "native" | "webview";

const configuredMode = process.env.EXPO_PUBLIC_ZOOM_MOBILE_MODE;

// defaults to the WebView: the native SDK is no longer bundled (app size)
export const ZOOM_MOBILE_MODE: ZoomMobileMode =
  configuredMode === "native" ? "native" : "webview";

// the web app that serves /mobile-meeting/[id] for the WebView fallback
export const WEB_APP_URL = (
  (process.env.EXPO_PUBLIC_WEB_URL as string | undefined) ??
  "https://super100.online"
).replace(/\/+$/, "");

// the native module is missing in Expo Go / web — fall back to the WebView
// there instead of crashing
export const isNativeZoomAvailable = () =>
  Platform.OS !== "web" && Boolean(NativeModules.RNZoomSDK);

export const effectiveZoomMode = (): ZoomMobileMode =>
  ZOOM_MOBILE_MODE === "native" && isNativeZoomAvailable() ? "native" : "webview";
