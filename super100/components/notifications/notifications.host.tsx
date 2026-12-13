import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { AppState } from "react-native";

import { useAuth } from "@hooks/useAuth";
import { ApiError, fetchMyNotifications } from "@utils/api";
import {
  notificationsSupported,
  onNotificationOpened,
  registerForPushNotifications,
  showLocalNotification,
} from "@utils/notifications";

const POLL_INTERVAL_MS = 30000;

// Wires app notifications to the phone's notification tray (with sound):
// - registers this device for server push once the user is signed in
// - if push isn't available, polls while the app is open and raises a local
//   notification for each new one
// - tapping a notification opens the notifications screen (live class
//   notices open Live Classes, chat messages open that conversation)
export function NotificationsHost({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // wait for the session so a cold start doesn't race the index redirect
    if (status !== "authenticated") return;
    return onNotificationOpened((data) => {
      if (data.type === "chat" && typeof data.conversationId === "string") {
        router.push(`/(routes)/chat/${data.conversationId}`);
      } else if (data.type === "liveclass") {
        router.push("/(routes)/live-classes");
      } else {
        router.push("/notifications");
      }
    });
  }, [status, router]);

  useEffect(() => {
    if (status !== "authenticated" || !notificationsSupported) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let seen: Set<string> | null = null;
    let polling = false;
    let retryAt = 0;

    const poll = async () => {
      if (cancelled || polling || Date.now() < retryAt) return;
      polling = true;
      try {
        const { notifications } = await fetchMyNotifications();
        if (cancelled) return;
        if (seen === null) {
          // first load: only notifications that arrive from now on are new
          seen = new Set(notifications.map((n) => n._id));
          return;
        }
        for (const n of notifications) {
          if (seen.has(n._id)) continue;
          seen.add(n._id);
          if (n.status === "unread") {
            await showLocalNotification(n.title, n.message, {
              type: "notification",
              notificationId: n._id,
            });
          }
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 429) {
          retryAt = error.retryAt ?? Date.now() + POLL_INTERVAL_MS;
        }
      } finally {
        polling = false;
      }
    };

    const startPolling = () => {
      if (timer || cancelled) return;
      void poll();
      timer = setInterval(() => void poll(), POLL_INTERVAL_MS);
    };
    const stopPolling = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    let appStateSub: { remove: () => void } | null = null;

    void registerForPushNotifications().then((pushReady) => {
      if (cancelled || pushReady) return;
      if (AppState.currentState === "active") startPolling();
      appStateSub = AppState.addEventListener("change", (state) => {
        if (state === "active") startPolling();
        else stopPolling();
      });
    });

    return () => {
      cancelled = true;
      stopPolling();
      appStateSub?.remove();
    };
  }, [status]);

  return <>{children}</>;
}
