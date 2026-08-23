import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  AppNotification,
  deleteNotification,
  fetchMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@utils/api";

export default function NotificationsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ refresh?: string }>();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchMyNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load notifications.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, params.refresh]);

  const handlePress = async (notification: AppNotification) => {
    if (notification.status === "unread") {
      setNotifications((prev) =>
        prev.map((n) =>
          n._id === notification._id ? { ...n, status: "read" } : n,
        ),
      );
      try {
        await markNotificationRead(notification._id);
      } catch {
        // non-blocking — list already updated optimistically
      }
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, status: "read" as const })),
      );
      setUnreadCount(0);
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not mark all as read.",
      );
    }
  };

  const handleDelete = (notification: AppNotification) => {
    setNotifications((prev) => prev.filter((n) => n._id !== notification._id));
    void deleteNotification(notification._id).catch(() => undefined);
  };

  const confirmDelete = (notification: AppNotification) => {
    Alert.alert("Delete Notification", "Remove this notification?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => handleDelete(notification),
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Notifications"
        subtitle={
          unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"
        }
        onBack={() => router.back()}
        right={
          unreadCount > 0 ? (
            <Pressable onPress={() => void handleMarkAll()} hitSlop={6}>
              <Text style={styles.markAll}>Read All</Text>
            </Pressable>
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <LoadingView label="Loading notifications..." />
        ) : error && notifications.length === 0 ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : notifications.length === 0 ? (
          <EmptyState
            emoji="🔔"
            title="No notifications"
            message="Important updates about your quizzes and subscription will appear here."
          />
        ) : (
          notifications.map((notification) => {
            const unread = notification.status === "unread";
            return (
              <View key={notification._id} style={styles.itemWrap}>
                <Pressable
                  style={[styles.card, unread && styles.cardUnread]}
                  onPress={() => void handlePress(notification)}
                >
                  <View style={styles.iconWrap}>
                    <Ionicons
                      name={unread ? "notifications" : "notifications-outline"}
                      size={18}
                      color={Colors.primaryDark}
                    />
                    {unread ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{notification.title}</Text>
                    <Text style={styles.message}>{notification.message}</Text>
                    <Text style={styles.time}>
                      {new Date(notification.createdAt).toLocaleString()}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  style={styles.deleteButton}
                  hitSlop={8}
                  onPress={() => confirmDelete(notification)}
                >
                  <Ionicons name="trash-outline" size={17} color="#D93025" />
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  content: {
    padding: 16,
    gap: 11,
  },
  itemWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  card: {
    flex: 1,
    flexDirection: "row",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardUnread: {
    backgroundColor: "#F3F9FF",
    borderColor: "#BFDDFB",
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  title: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  message: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.textMuted,
    marginTop: 2,
  },
  time: {
    fontFamily: "Nunito_400Regular",
    fontSize: 10.5,
    color: Colors.textMuted,
    marginTop: 5,
    opacity: 0.75,
  },
  deleteButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  markAll: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
});
