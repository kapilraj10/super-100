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
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@hooks/useAuth";

import { fetchLiveClasses, LiveClass } from "@utils/api";

// Google blocks OAuth in WebViews that identify as WebView — presenting a
// standard Chrome UA lets the in-meeting Google sign-in work
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

/** pre-identify the participant and strip any app-redirect fragments */
function buildJoinUrl(url: string, displayName?: string): string {
  const base = url.split("#")[0];
  if (!displayName) return base;
  return `${base}#userInfo.displayName=${encodeURIComponent(displayName)}`;
}

/** keep external-app handoffs (intent:// org.jitsi.meet etc.) inside our webview */
function shouldLoadInApp(requestUrl: string): boolean {
  const blocked = [
    "intent://",
    "mailto:",
    "tel:",
    "market://",
    "org.jitsi.meet://",
  ];
  return !blocked.some((scheme) => requestUrl.startsWith(scheme));
}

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
  const { user } = useAuth();
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeClass, setActiveClass] = useState<LiveClass | null>(null);
  const insets = useSafeAreaInsets();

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

  // full-screen in-app meeting view
  if (activeClass?.joinUrl) {
    return (
      <View style={styles.meetingScreen}>
        <View style={[styles.meetingBar, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.meetingTitle} numberOfLines={1}>
            {activeClass.title}
          </Text>
          <Pressable
            style={styles.leaveButton}
            onPress={() => setActiveClass(null)}
          >
            <Text style={styles.leaveText}>Leave</Text>
          </Pressable>
        </View>
        <WebView
          source={{
            uri: buildJoinUrl(activeClass.joinUrl, user?.name),
          }}
          userAgent={BROWSER_USER_AGENT}
          onShouldStartLoadWithRequest={(request) =>
            shouldLoadInApp(request.url)
          }
          style={styles.webview}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={styles.webviewLoading}>
              <Text style={styles.webviewLoadingText}>Connecting…</Text>
            </View>
          )}
        />
      </View>
    );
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
                  onPress={() => setActiveClass(item)}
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
  meetingScreen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  meetingBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: Colors.background,
  },
  meetingTitle: {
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
  leaveText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: "#FFFFFF",
  },
  webview: {
    flex: 1,
  },
  webviewLoading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  webviewLoadingText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    color: "#FFFFFF",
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
