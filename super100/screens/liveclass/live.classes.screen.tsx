import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Linking from "expo-linking";

import { fetchLiveClasses, LiveClass } from "@utils/api";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LiveClassesScreen() {
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setClasses(await fetchLiveClasses());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load live classes.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingView label="Loading live classes..." />;

  if (error) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Live Classes"
        subtitle="Join scheduled live sessions"
      />

      <FlatList
        data={classes}
        keyExtractor={(item) => item._id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            emoji="🎥"
            title="No live classes"
            message="Nothing scheduled right now — check back soon!"
          />
        }
        renderItem={({ item }) => {
          const upcoming =
            new Date(item.scheduledAt).getTime() > Date.now() &&
            item.status === "scheduled";
          const isLive = item.status === "live";
          const joinable = Boolean(item.joinUrl) && item.status !== "cancelled";
          return (
            <View style={styles.card}>
              <View style={styles.chipRow}>
                {isLive ? (
                  <View style={[styles.chip, styles.chipLive]}>
                    <Text style={styles.chipLiveText}>● LIVE NOW</Text>
                  </View>
                ) : upcoming ? (
                  <View style={styles.chipUpcoming}>
                    <Text style={styles.chipUpcomingText}>UPCOMING</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.title}>{item.title}</Text>
              {item.description ? (
                <Text style={styles.description} numberOfLines={2}>
                  {item.description}
                </Text>
              ) : null}
              <Text style={styles.meta}>
                🗓 {formatWhen(item.scheduledAt)} · ⏱ {item.durationMinutes} min
              </Text>
              {joinable ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.joinButton,
                    (!upcoming && !isLive) && styles.joinButtonMuted,
                    pressed && styles.joinPressed,
                  ]}
                  onPress={() =>
                    item.joinUrl && Linking.openURL(item.joinUrl)
                  }
                >
                  <Text style={styles.joinText}>
                    {isLive ? "Join Live" : "Join Class"}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 15,
    gap: 7,
  },
  chipRow: {
    flexDirection: "row",
    gap: 6,
    minHeight: 18,
  },
  chip: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  chipLive: {
    backgroundColor: "#FEE2E2",
  },
  chipLiveText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 9.5,
    color: "#DC2626",
  },
  chipUpcoming: {
    backgroundColor: "#DBEAFE",
  },
  chipUpcomingText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 9.5,
    color: Colors.primaryDark,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    lineHeight: 21,
    color: Colors.textPrimary,
  },
  description: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textMuted,
  },
  meta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
  },
  joinButton: {
    marginTop: 4,
    alignSelf: "flex-start",
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  joinButtonMuted: {
    backgroundColor: "#94A3B8",
  },
  joinPressed: {
    opacity: 0.85,
  },
  joinText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },
});
