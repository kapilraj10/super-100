import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";

import { registerPushToken, removePushToken } from "@utils/api";
import { getActiveConversation } from "@utils/socket";

type NotificationsModule = typeof import("expo-notifications");

// Expo Go (SDK 53+) throws as soon as expo-notifications is imported on
// Android, so the module is only loaded in development/production builds.
// In Expo Go notifications are simply disabled.
export const notificationsSupported =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const Notifications: NotificationsModule | null = notificationsSupported
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("expo-notifications") as NotificationsModule)
  : null;

export const NOTIFICATION_CHANNEL_ID = "default";

// show the banner and play the sound even while the app is open — except for
// chat messages in the conversation that's already on screen
Notifications?.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = (notification.request.content.data ?? {}) as Record<string, unknown>;
    const visible =
      data.type === "chat" &&
      !!data.conversationId &&
      data.conversationId === getActiveConversation();
    return {
      shouldShowBanner: !visible,
      shouldShowList: !visible,
      shouldPlaySound: !visible,
      shouldSetBadge: !visible,
    };
  },
});

let currentPushToken: string | null = null;

// Android 13+ only shows the permission prompt once a channel exists, and
// the channel decides sound/vibration for every notification on it
async function ensureChannel(): Promise<void> {
  if (!Notifications || Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
    name: "Notifications",
    importance: Notifications.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#1597D4",
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!Notifications) return false;
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

// Returns true when the server can push to this device. False means push is
// unavailable (Expo Go, simulator, permission denied, FCM not configured, offline).
export async function registerForPushNotifications(): Promise<boolean> {
  if (!Notifications) return false;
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
  if (!Notifications) return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: "default" },
    trigger:
      Platform.OS === "android" ? { channelId: NOTIFICATION_CHANNEL_ID } : null,
  });
}

// Calls onOpen when the user taps a notification — including the one that
// launched the app from a killed state. Returns an unsubscribe function.
export function onNotificationOpened(
  onOpen: (data: Record<string, unknown>) => void,
): () => void {
  if (!Notifications) return () => {};
  const mod = Notifications;
  const dataOf = (response: { notification: { request: { content: { data?: unknown } } } }) =>
    (response.notification.request.content.data ?? {}) as Record<string, unknown>;

  void mod.getLastNotificationResponseAsync().then((response) => {
    if (!response) return;
    onOpen(dataOf(response));
    void mod.clearLastNotificationResponseAsync();
  });

  const subscription = mod.addNotificationResponseReceivedListener((response) => {
    onOpen(dataOf(response));
    void mod.clearLastNotificationResponseAsync();
  });
  return () => subscription.remove();
}
