import { ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  BatchSubjectContent,
  SubjectContentItem,
  SubjectLiveClass,
  fetchBatchSubjectContent,
} from "@utils/api";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// one subject inside a batch: chapters → videos / notes, plus its live classes.
// What is unlocked is decided by the backend; locked items carry no URLs.
export default function BatchSubjectScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; subjectId: string }>();
  const batchId = first(params.id);
  const subjectId = first(params.subjectId);

  const [data, setData] = useState<BatchSubjectContent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!batchId || !subjectId) return;
    setError(null);
    try {
      setData(await fetchBatchSubjectContent(batchId, subjectId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this subject.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchId, subjectId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return undefined;
    }, [load])
  );

  if (loading) return <LoadingView label="Loading subject..." />;
  if (error || !data) {
    return <ErrorState message={error ?? "Subject not found."} onRetry={() => void load()} />;
  }

  const openItem = (item: SubjectContentItem) => {
    if (item.locked) return;
    if (item.type === "pdf") {
      if (!item.file?.url) return;
      router.push({
        pathname: "/(routes)/doc-viewer",
        params: { url: item.file.url, title: item.title },
      });
      return;
    }
    // videos play in the course player (resume position, progress, notes);
    // the lesson id is the same id the player uses
    if (data.unlocked) {
      router.push({
        pathname: "/(routes)/course-player/[id]",
        params: { id: data.batch._id, lectureId: item._id },
      });
    }
  };

  const openLive = (lc: SubjectLiveClass) => {
    if (lc.locked || !lc.hasMeeting || lc.status === "cancelled" || lc.status === "completed") return;
    router.push({ pathname: "/(routes)/meeting/[id]", params: { id: lc._id, title: lc.title } });
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={data.subject.name} subtitle={data.batch.name} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        {data.subject.description ? <Text style={styles.body}>{data.subject.description}</Text> : null}

        {!data.unlocked ? (
          <Pressable
            style={styles.lockBanner}
            onPress={() => router.push(`/(routes)/courses/${data.batch._id}`)}
          >
            <Ionicons name="lock-closed" size={16} color="#B45309" />
            <Text style={styles.lockText}>
              Part of {data.batch.name}. Get the batch (Rs. {data.batch.price}) to unlock every chapter.
            </Text>
            <Ionicons name="chevron-forward" size={16} color="#B45309" />
          </Pressable>
        ) : null}

        {data.chapters.length === 0 ? (
          <Text style={styles.body}>No chapters have been added yet.</Text>
        ) : null}

        {data.chapters.map((chapter) => (
          <View key={chapter._id} style={styles.card}>
            {chapter.unit ? <Text style={styles.unit}>{chapter.unit}</Text> : null}
            <Text style={styles.chapterTitle}>{chapter.title}</Text>
            {chapter.contents.length === 0 ? <Text style={styles.meta}>Coming soon</Text> : null}
            {chapter.contents.map((item) => {
              // free previews of a locked batch are visible but play only after purchase
              // on mobile (the preview video plays on the batch's demo instead)
              const disabled = item.locked || (item.type === "video" && !data.unlocked);
              return (
                <Pressable
                  key={item._id}
                  style={[styles.row, disabled && styles.rowDisabled]}
                  onPress={() => openItem(item)}
                  disabled={disabled}
                >
                  <View style={styles.icon}>
                    <Ionicons
                      name={item.locked ? "lock-closed" : item.type === "video" ? "play" : "document-text-outline"}
                      size={15}
                      color={item.locked ? "#94A3B8" : item.type === "video" ? Colors.primaryDark : Colors.success}
                    />
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.meta}>
                      {item.type === "video"
                        ? item.videoLength
                          ? `${item.videoLength} min video`
                          : "Video"
                        : item.materialKind === "slide"
                          ? "Slides (PDF)"
                          : "Notes (PDF)"}
                      {item.isPreview && !data.unlocked ? " · Free preview" : ""}
                    </Text>
                  </View>
                  {!disabled ? <Ionicons name="chevron-forward" size={15} color={Colors.primaryDark} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}

        {data.liveClasses.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.chapterTitle}>Live classes</Text>
            {data.liveClasses.map((lc) => {
              const joinable = !lc.locked && lc.hasMeeting && !["cancelled", "completed"].includes(lc.status);
              return (
                <Pressable
                  key={lc._id}
                  style={[styles.row, !joinable && styles.rowDisabled]}
                  disabled={!joinable}
                  onPress={() => openLive(lc)}
                >
                  <View style={styles.icon}>
                    <Ionicons
                      name={lc.locked ? "lock-closed" : "videocam"}
                      size={15}
                      color={lc.locked ? "#94A3B8" : Colors.primaryDark}
                    />
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle}>{lc.title}</Text>
                    <Text style={styles.meta}>
                      {formatWhen(lc.scheduledAt)} · {lc.durationMinutes} min · {lc.status}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.softBackground },
  content: { padding: 16, gap: 12 },
  body: { fontFamily: "Nunito_400Regular", fontSize: 13.5, lineHeight: 21, color: Colors.textMuted },
  lockBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderRadius: 12,
    padding: 12,
  },
  lockText: { flex: 1, fontFamily: "Nunito_600SemiBold", fontSize: 12.5, lineHeight: 18, color: "#B45309" },
  card: { backgroundColor: Colors.background, borderRadius: 16, padding: 14, gap: 8 },
  unit: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10.5,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: Colors.textMuted,
  },
  chapterTitle: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.softBackground,
    borderRadius: 12,
    padding: 11,
  },
  rowDisabled: { opacity: 0.65 },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.textPrimary },
  meta: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted },
});
