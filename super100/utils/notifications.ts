import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { registerPushToken, removePushToken } from "@utils/api";

export const NOTIFICATION_CHANNEL_ID = "default";

// show the banner and play the sound even while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let currentPushToken: string | null = null;

// Android 13+ only shows the permission prompt once a channel exists, and
// the channel decides sound/vibration for every notification on it
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
    name: "Notifications",
    importance: Notifications.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#208AEF",
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

// Returns true when the server can push to this device. False means push is
// unavailable (simulator, permission denied, FCM not configured, offline).
export async function registerForPushNotifications(): Promise<boolean> {
  if (!(await ensureNotificationPermission())) return false;
  if (!Device.isDevice) return false;

  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    await registerPushToken(token);
    currentPushToken = token;
    return true;
  } catch (error) {
    console.warn("Push registration failed:", error);
    return false;
  }
}

// call before the session is cleared so the request is still authenticated
export async function unregisterPushNotifications(): Promise<void> {
  const token = currentPushToken;
  currentPushToken = null;
  if (!token) return;
  try {
    await removePushToken(token);
  } catch {
    // best-effort — the server drops dead tokens on its own
  }
}

export async function showLocalNotification(
  title: string,
  body: string,
  data: Record<string, unknown> = {},
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: "default" },
    trigger:
      Platform.OS === "android" ? { channelId: NOTIFICATION_CHANNEL_ID } : null,
  });
}
