import ScreenHeader from "@components/common/screen.header";
import { ErrorState } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";

import { embeddableUrl, materialBadge, materialKind } from "@utils/materials";

// in-app reader for course notes (PDF / Office docs / web pages)
export default function DocumentViewerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ url: string; title?: string }>();
  const url = Array.isArray(params.url) ? params.url[0] : params.url;
  const title = (Array.isArray(params.title) ? params.title[0] : params.title) || "Notes";

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  if (!url) {
    return <ErrorState message="This document link is missing." onRetry={() => router.back()} />;
  }

  const openExternally = () => {
    void WebBrowser.openBrowserAsync(url).catch(() => undefined);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={title}
        subtitle={`${materialBadge(materialKind(url))} · Study material`}
        onBack={() => router.back()}
        right={
          <>
            <Pressable
              style={styles.headerBtn}
              hitSlop={6}
              onPress={() => void Share.share({ message: `${title}\n${url}` })}
              accessibilityLabel="Share"
            >
              <Ionicons name="share-social-outline" size={19} color={Colors.primaryDark} />
            </Pressable>
            <Pressable
              style={styles.headerBtn}
              hitSlop={6}
              onPress={openExternally}
              accessibilityLabel="Open in browser"
            >
              <Ionicons name="open-outline" size={19} color={Colors.primaryDark} />
            </Pressable>
          </>
        }
      />

      {failed ? (
        <View style={styles.failWrap}>
          <ErrorState
            message="We couldn't display this document inside the app."
            onRetry={() => {
              setFailed(false);
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
          />
          <Pressable style={styles.externalBtn} onPress={openExternally}>
            <Ionicons name="open-outline" size={16} color="#FFFFFF" />
            <Text style={styles.externalText}>Open in browser</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.flex}>
          <WebView
            key={reloadKey}
            source={{ uri: embeddableUrl(url) }}
            style={styles.flex}
            onLoadEnd={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
            onHttpError={(event) => {
              if (event.nativeEvent.statusCode >= 400) {
                setLoading(false);
                setFailed(true);
              }
            }}
            startInLoadingState={false}
            allowsInlineMediaPlayback
            setSupportMultipleWindows={false}
          />
          {loading ? (
            <View style={styles.loading} pointerEvents="none">
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>Opening document…</Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: Colors.background,
  },
  loadingText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  failWrap: {
    flex: 1,
    alignItems: "center",
    paddingBottom: 60,
  },
  externalBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.primaryDark,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  externalText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
});
