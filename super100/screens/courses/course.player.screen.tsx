import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView } from "expo-video";

import {
  CourseLecture,
  CourseProgressSummary,
  fetchCourseContent,
  saveLectureProgress,
} from "@utils/api";

const PROGRESS_SAVE_INTERVAL_MS = 15000;

export default function CoursePlayerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; lectureId?: string }>();
  const courseId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [content, setContent] = useState<CourseLecture[]>([]);
  const [progress, setProgress] = useState<CourseProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeLectureId, setActiveLectureId] = useState<string | null>(null);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);

  // refs mirroring state for use inside player listeners without re-subscribing
  const activeRef = useRef<{ id: string | null; completed: boolean }>({
    id: null,
    completed: false,
  });
  const lastSavedAtRef = useRef(0);

  const activeLecture =
    content.find((l) => l._id === activeLectureId) ?? null;

  const sections = useMemo(() => {
    const map = new Map<string, CourseLecture[]>();
    for (const lecture of content) {
      const key = lecture.videoSection?.trim() || "Content";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(lecture);
    }
    return Array.from(map.entries());
  }, [content]);

  const persistProgress = useCallback(
    async (
      lectureId: string,
      payload: { completed?: boolean; positionSeconds?: number },
    ) => {
      try {
        const updated = await saveLectureProgress(courseId!, {
          lectureId,
          ...payload,
        });
        setProgress(updated);
        lastSavedAtRef.current = Date.now();
      } catch {
        // non-fatal — progress sync retries on the next tick
      }
    },
    [courseId],
  );

  const player = useVideoPlayer(activeLecture?.videoUrl ?? null, (p) => {
    p.loop = false;
  });

  const startLecture = useCallback(
    async (lecture: CourseLecture) => {
      if (!lecture.videoUrl) {
        setPlaybackFailed(true);
        return;
      }
      setPlaybackFailed(false);
      setActiveLectureId(lecture._id);
      activeRef.current = {
        id: lecture._id,
        completed:
          progress?.completedLectureIds.includes(lecture._id) ?? false,
      };

      const resumeAt =
        progress?.lastPositionByLecture[lecture._id] ?? 0;

      player.replace(lecture.videoUrl as any);
      player.currentTime = Math.max(0, resumeAt - 3); // small rewind for context
      player.play();

      void persistProgress(lecture._id, {});
    },
    [player, progress, persistProgress],
  );

  // initial load
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await fetchCourseContent(courseId!);
        if (cancelled) return;
        setContent(result.content);
        setProgress(result.progress);
        const first =
          result.content.find((l) => l.videoUrl && !result.progress.completedLectureIds.includes(l._id)) ??
          result.content.find((l) => l.videoUrl) ??
          result.content[0];
        if (!first) {
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not open this course.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  // auto-select first lecture once content loads
  useEffect(() => {
    if (!loading && content.length > 0 && !activeLectureId) {
      const target =
        content.find((l) => l._id === (params.lectureId as string)) ??
        content.find((l) => l.videoUrl) ??
        content[0];
      if (target?.videoUrl) void startLecture(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, content]);

  // time tracking → periodic saves + end-of-video completion
  useEffect(() => {
    const timeSub = player.addListener("timeUpdate", (event) => {
      const lectureId = activeRef.current.id;
      if (!lectureId) return;
      const now = Date.now();
      if (now - lastSavedAtRef.current >= PROGRESS_SAVE_INTERVAL_MS) {
        void persistProgress(lectureId, {
          positionSeconds: Math.floor(event.currentTime),
        });
      }
    });

    const endSub = player.addListener("playToEnd", () => {
      const lectureId = activeRef.current.id;
      if (!lectureId || activeRef.current.completed) return;
      activeRef.current.completed = true;
      void persistProgress(lectureId, { completed: true });
      // advance to the next unfinished lecture
      const currentIndex = content.findIndex((l) => l._id === lectureId);
      const next = content
        .slice(currentIndex + 1)
        .find((l) => l.videoUrl);
      if (next) void startLecture(next);
    });

    return () => {
      timeSub.remove();
      endSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, content, persistProgress, startLecture]);

  // flush final position when leaving the screen or switching lectures
  useEffect(() => {
    return () => {
      const lectureId = activeRef.current.id;
      if (lectureId && player) {
        void saveLectureProgress(courseId!, {
          lectureId,
          positionSeconds: Math.floor(player.currentTime || 0),
        }).catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLectureId]);

  if (loading) return <LoadingView label="Opening course..." />;

  if (error) {
    return <ErrorState message={error} onRetry={() => router.back()} />;
  }

  if (content.length === 0) {
    return (
      <EmptyState
        emoji="🎬"
        title="No lessons yet"
        message="This course doesn't have any published lectures."
      />
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Now Learning"
        subtitle={progress ? `${progress.percentage}% complete` : "Course"}
        onBack={() => router.back()}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
      >
        <View style={styles.playerWrap}>
          <VideoView
            player={player}
            style={styles.player}
            fullscreenOptions={{ enable: true }}
            allowsPictureInPicture
            contentFit="contain"
          />
        </View>

        {playbackFailed ? (
          <Text style={styles.playbackError}>
            This video could not be played. Please try another lesson.
          </Text>
        ) : null}

        {/* current lecture info */}
        <View style={styles.nowCard}>
          <Text style={styles.nowLabel}>NOW PLAYING</Text>
          <Text style={styles.nowTitle}>
            {activeLecture?.title ?? "Select a lesson"}
          </Text>
          <View style={styles.progressRow}>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  { width: `${progress?.percentage ?? 0}%` },
                ]}
              />
            </View>
            <Text style={styles.pct}>{progress?.percentage ?? 0}%</Text>
          </View>
        </View>

        {/* lecture sections */}
        <View style={styles.sectionList}>
          {sections.map(([sectionName, lectures]) => (
            <View key={sectionName} style={styles.sectionBlock}>
              <Text style={styles.sectionName}>{sectionName}</Text>
              {lectures.map((lecture) => {
                const isActive = lecture._id === activeLectureId;
                const isDone =
                  progress?.completedLectureIds.includes(lecture._id) ??
                  false;
                const locked = !lecture.videoUrl;
                return (
                  <Pressable
                    key={lecture._id}
                    style={[styles.lectureRow, isActive && styles.lectureActive]}
                    onPress={() =>
                      locked
                        ? undefined
                        : void startLecture(lecture)
                    }
                    disabled={locked}
                  >
                    <Ionicons
                      name={
                        locked
                          ? "lock-closed"
                          : isActive
                            ? "play-circle"
                            : isDone
                              ? "checkmark-circle"
                              : "play-circle-outline"
                      }
                      size={20}
                      color={
                        locked
                          ? Colors.textMuted
                          : isActive
                            ? Colors.primary
                            : isDone
                              ? "#1B7F4D"
                              : Colors.primaryDark
                      }
                    />
                    <Text
                      style={[
                        styles.lectureTitle,
                        isActive && styles.lectureTitleActive,
                        locked && styles.lectureLocked,
                      ]}
                      numberOfLines={2}
                    >
                      {lecture.title}
                    </Text>
                    {lecture.videoLength ? (
                      <Text style={styles.lectureLength}>
                        {lecture.videoLength} min
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      {/* floating lecture sheet trigger */}
      <Pressable
        style={[styles.fab, { bottom: insets.bottom + 18 }]}
        onPress={() => setSheetVisible(true)}
      >
        <Ionicons name="list" size={20} color="#FFFFFF" />
      </Pressable>

      <Modal visible={sheetVisible} transparent animationType="slide">
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheetVisible(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetTitle}>All lessons</Text>
            <ScrollView style={{ maxHeight: 420 }}>
              {sections.map(([sectionName, lectures]) => (
                <View key={sectionName}>
                  <Text style={styles.sheetSection}>{sectionName}</Text>
                  {lectures.map((lecture) => {
                    const isDone =
                      progress?.completedLectureIds.includes(lecture._id) ??
                      false;
                    return (
                      <Pressable
                        key={lecture._id}
                        style={styles.sheetRow}
                        onPress={() => {
                          setSheetVisible(false);
                          if (lecture.videoUrl) void startLecture(lecture);
                        }}
                      >
                        <Ionicons
                          name={isDone ? "checkmark-circle" : "play-circle-outline"}
                          size={18}
                          color={isDone ? "#1B7F4D" : Colors.primaryDark}
                        />
                        <Text style={styles.sheetRowText} numberOfLines={1}>
                          {lecture.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  playerWrap: {
    backgroundColor: "#000000",
  },
  player: {
    width: "100%",
    aspectRatio: 16 / 9,
  },
  playbackError: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: "#D93025",
    textAlign: "center",
    paddingVertical: 8,
  },
  nowCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 14,
    gap: 7,
  },
  nowLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 9.5,
    letterSpacing: 1.2,
    color: Colors.primaryDark,
  },
  nowTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    lineHeight: 21,
    color: Colors.textPrimary,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.chipBackground,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  pct: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.primaryDark,
  },
  sectionList: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 16,
  },
  sectionBlock: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 8,
    gap: 2,
  },
  sectionName: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  lectureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 12,
  },
  lectureActive: {
    backgroundColor: Colors.chipBackground,
  },
  lectureTitle: {
    flex: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  lectureTitleActive: {
    color: Colors.primaryDark,
  },
  lectureLocked: {
    color: Colors.textMuted,
  },
  lectureLength: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  fab: {
    position: "absolute",
    right: 18,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(11,31,58,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 30,
  },
  sheetTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 17,
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  sheetSection: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: Colors.textMuted,
    marginTop: 12,
    marginBottom: 4,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 9,
  },
  sheetRowText: {
    flex: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
});
