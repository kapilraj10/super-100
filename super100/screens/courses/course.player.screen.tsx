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
  Image,
  Linking,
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
import { useVideoPlayer, VideoView, VideoSource, VideoTrack } from "expo-video";

import {
  CourseLecture,
  CourseMaterial,
  CourseProgressSummary,
  fetchCourseContent,
  resolveVideoSource,
  saveLectureProgress,
} from "@utils/api";

const PROGRESS_SAVE_INTERVAL_MS = 15000;
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

// derive alternative-resolution URLs for Cloudinary-hosted videos so the user
// can actually switch quality. Returns null for any non-Cloudinary source.
function cloudinaryQualities(
  url: string,
): Array<{ label: string; url: string }> | null {
  if (!/res\.cloudinary\.com/i.test(url)) return null;
  const marker = "/video/upload/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const prefix = url.slice(0, idx + marker.length);
  const rest = url.slice(idx + marker.length);

  const options: Array<{ label: string; w?: number }> = [
    { label: "Auto" },
    { label: "1080p", w: 1920 },
    { label: "720p", w: 1280 },
    { label: "480p", w: 854 },
    { label: "360p", w: 640 },
  ];

  return options.map((o) => ({
    label: o.label,
    url: o.w ? `${prefix}w_${o.w},q_auto/${rest}` : url,
  }));
}

// give ExoPlayer/Media3 an explicit hint for HLS manifests so it doesn't fall
// back to content sniffing (which produced "NoDeclaredBrand" for live streams)
function toVideoSource(url: string): VideoSource {
  if (/\.m3u8(\?|#|$)/i.test(url)) {
    return { uri: url, contentType: "hls" };
  }
  return url;
}

function trackLabel(track: VideoTrack): string {
  const { width, height } = track.size ?? {};
  if (height) return `${height}${width && height % 2 ? "p" : "p"}`;
  if (track.averageBitrate) return `${Math.round(track.averageBitrate / 1000)}k`;
  return "Adaptive";
}

function formatMinutes(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  return `${mins} min`;
}

// a slide that points to an image can be thumbnailed and viewed in-app; pdfs
// and other documents are opened in the system browser instead
function isSlideImage(url: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/i.test(url);
}

// the wizard's "Untitled Section" placeholders should not reach students —
// present them as numbered sections instead of the raw placeholder
const UNTITLED_SECTION_RE = /^Untitled Section( \d+)?$/;
const isUntitledSection = (v: string): boolean =>
  v === "" || v === "Untitled Section" || UNTITLED_SECTION_RE.test(v.trim());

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
  const [playbackErrorMsg, setPlaybackErrorMsg] = useState<string | null>(null);
  const [playerStatus, setPlayerStatus] = useState<string>("idle");
  const [speed, setSpeed] = useState(1);
  const [qualityVisible, setQualityVisible] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [selectedQualityLabel, setSelectedQualityLabel] = useState("Auto");
  const [qualityOptions, setQualityOptions] = useState<
    Array<{ label: string; url: string }> | null
  >(null);
  const [adaptiveTracks, setAdaptiveTracks] = useState<VideoTrack[]>([]);
  const [slides, setSlides] = useState<CourseMaterial[]>([]);
  const [notes, setNotes] = useState<CourseMaterial[]>([]);
  const [viewingSlide, setViewingSlide] = useState<CourseMaterial | null>(
    null,
  );

  // refs mirroring state for use inside player listeners without re-subscribing
  const activeRef = useRef<{ id: string | null; completed: boolean }>({
    id: null,
    completed: false,
  });
  const lastSavedAtRef = useRef(0);
  const lastWatchPositionRef = useRef(0);
  const watchedAccumulatorRef = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);
  const playOnReadyRef = useRef(false);
  // the actual URL handed to the player, so playback errors can be diagnosed
  const sourceUrlRef = useRef<string | null>(null);

  const activeLecture =
    content.find((l) => l._id === activeLectureId) ?? null;

  const sections = useMemo(() => {
    const map = new Map<string, CourseLecture[]>();
    const fallbackByRaw = new Map<string, string>();
    let placeholderCount = 0;
    for (const lecture of content) {
      const raw = (lecture.videoSection ?? "").trim();
      let key = raw;
      if (isUntitledSection(raw)) {
        if (!fallbackByRaw.has(raw)) {
          placeholderCount += 1;
          fallbackByRaw.set(raw, `Section ${placeholderCount}`);
        }
        key = fallbackByRaw.get(raw)!;
      }
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(lecture);
    }
    return Array.from(map.entries());
  }, [content]);

  const persistProgress = useCallback(
    async (
      lectureId: string,
      payload: {
        completed?: boolean;
        positionSeconds?: number;
        watchedSeconds?: number;
      },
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

  // one player instance for the whole screen; source managed via replace()
  const player = useVideoPlayer(null, (p) => {
    p.loop = false;
    // the default 0 means NO timeUpdate events fire at all — this made
    // periodic progress saves, resume positions and watch-time tracking fail
    p.timeUpdateEventInterval = 5;
  });

  const startLecture = useCallback(
    async (lecture: CourseLecture) => {
      if (!lecture.videoUrl) {
        setPlaybackFailed(true);
        setPlaybackErrorMsg("This lesson has no video attached.");
        return;
      }
      setPlaybackFailed(false);
      setPlaybackErrorMsg(null);
      setActiveLectureId(lecture._id);
      activeRef.current = {
        id: lecture._id,
        completed:
          progress?.completedLectureIds.includes(lecture._id) ?? false,
      };

      // reset watch-time tracking for the new segment
      lastWatchPositionRef.current = 0;
      watchedAccumulatorRef.current = 0;
      setSelectedQualityLabel("Auto");

      // videoUrl may be an mp4/m3u8 URL, a YouTube link, or — most commonly — a
      // VdoCipher video ID. Only the first is directly playable; the ID must be
      // exchanged for a real stream URL via the backend first.
      let sourceUrl: string | null;
      try {
        sourceUrl = await resolveVideoSource(lecture.videoUrl);
      } catch (err) {
        setPlaybackFailed(true);
        setPlaybackErrorMsg(
          err instanceof Error
            ? `Could not load video source: ${err.message}`
            : "Could not load video source.",
        );
        return;
      }

      if (!sourceUrl) {
        setPlaybackFailed(true);
        setPlaybackErrorMsg(
          "Could not resolve a playable video source for this lesson. " +
            (lecture.videoUrl && /youtu\.?be/i.test(lecture.videoUrl)
              ? "YouTube lessons are not natively supported on mobile."
              : "Check that the video URL in this lesson is a direct mp4/m3u8 or Cloudinary link."),
        );
        return;
      }

      sourceUrlRef.current = sourceUrl;
      console.log("[course-player] starting lecture", {
        lectureId: lecture._id,
        kind: /\.m3u8(\?|#|$)/i.test(sourceUrl) ? "hls" : "mp4",
        storedType: /^https?:\/\//i.test(lecture.videoUrl)
          ? "url"
          : "vdocipher-id",
        sourceIsStoredUrl: sourceUrl === lecture.videoUrl,
      });

      const resumeAt = progress?.lastPositionByLecture[lecture._id] ?? 0;
      pendingSeekRef.current = Math.max(0, resumeAt - 3); // small rewind for context
      playOnReadyRef.current = true;

      player.playbackRate = speed;
      if (player.playing) player.pause();
      await player.replaceAsync(toVideoSource(sourceUrl));

      void persistProgress(lecture._id, {});
    },
    [player, progress, persistProgress, speed],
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
        setSlides(result.slides);
        setNotes(result.notes);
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

  // detect load errors + apply pending seek/play once the source is ready
  useEffect(() => {
    const statusSub = player.addListener("statusChange", ({ status, error }) => {
      setPlayerStatus(status);
      if (status === "error") {
        setPlaybackFailed(true);
        setPlaybackErrorMsg(
          error?.message || "This video could not be played. Please retry.",
        );
        console.log("[course-player] playback error", {
          lectureId: activeRef.current.id,
          source: sourceUrlRef.current,
          message: error?.message,
        });
        return;
      }
      if (status === "readyToPlay") {
        if (pendingSeekRef.current != null) {
          player.currentTime = Math.max(0, pendingSeekRef.current);
          pendingSeekRef.current = null;
        }
        if (playOnReadyRef.current) {
          playOnReadyRef.current = false;
          player.play();
        }
      }
    });

    const loadedSub = player.addListener("sourceLoad", ({ availableVideoTracks }) => {
      setAdaptiveTracks(availableVideoTracks ?? []);
    });

    return () => {
      statusSub.remove();
      loadedSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  // time tracking → periodic saves + watch-time + end-of-video completion
  useEffect(() => {
    const timeSub = player.addListener("timeUpdate", (event) => {
      const lectureId = activeRef.current.id;
      if (!lectureId) return;

      const now = Date.now();
      const currentTime = event.currentTime;

      // accumulate monotonic playback (skips seeks/rewinds and jumps)
      const prev = lastWatchPositionRef.current;
      lastWatchPositionRef.current = currentTime;
      const delta = currentTime - prev;
      if (prev > 0 && delta > 0 && delta < 10) {
        watchedAccumulatorRef.current += delta;
      }

      if (now - lastSavedAtRef.current >= PROGRESS_SAVE_INTERVAL_MS) {
        const watched = Math.max(1, Math.floor(watchedAccumulatorRef.current));
        watchedAccumulatorRef.current = 0;
        void persistProgress(lectureId, {
          positionSeconds: Math.floor(currentTime),
          watchedSeconds: watched,
        });
      }
    });

    const endSub = player.addListener("playToEnd", () => {
      const lectureId = activeRef.current.id;
      if (!lectureId || activeRef.current.completed) return;
      activeRef.current.completed = true;
      const watched = Math.max(1, Math.floor(watchedAccumulatorRef.current));
      watchedAccumulatorRef.current = 0;
      void persistProgress(lectureId, { completed: true, watchedSeconds: watched });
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

  // flush final position + watch-time when leaving the screen or switching lectures
  useEffect(() => {
    return () => {
      const lectureId = activeRef.current.id;
      if (lectureId && player) {
        void saveLectureProgress(courseId!, {
          lectureId,
          positionSeconds: Math.floor(player.currentTime || 0),
          watchedSeconds: Math.max(
            1,
            Math.floor(watchedAccumulatorRef.current),
          ),
        }).catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLectureId]);

  const handleSpeedChange = (rate: number) => {
    setSpeed(rate);
    player.playbackRate = rate;
  };

  const openQualityMenu = () => {
    const cloudinary = activeLecture?.videoUrl
      ? cloudinaryQualities(activeLecture.videoUrl)
      : null;
    setQualityOptions(cloudinary);
    setQualityVisible(true);
  };

  const applyQuality = (label: string, url: string) => {
    setQualityVisible(false);
    if (!url || url === activeLecture?.videoUrl) {
      setSelectedQualityLabel(label);
      return;
    }
    setSelectedQualityLabel(label);
    sourceUrlRef.current = url;
    pendingSeekRef.current = player.currentTime || 0;
    playOnReadyRef.current = player.playing;
    void player.replaceAsync(toVideoSource(url));
  };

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

  const currentQualityLabel =
    qualityOptions !== null
      ? selectedQualityLabel
      : adaptiveTracks.length > 0
        ? trackLabel(adaptiveTracks[adaptiveTracks.length - 1])
        : "Auto";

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

        {/* playback controls bar — speed + quality */}
        <View style={styles.controlsRow}>
          <View style={styles.controlGroup}>
            <Ionicons name="speedometer-outline" size={15} color={Colors.primaryDark} />
            {PLAYBACK_RATES.map((rate) => {
              const activeRate = Math.abs(rate - speed) < 0.001;
              return (
                <Pressable
                  key={rate}
                  onPress={() => handleSpeedChange(rate)}
                  style={[styles.chipBtn, activeRate && styles.chipBtnActive]}
                >
                  <Text
                    style={[
                      styles.chipBtnText,
                      activeRate && styles.chipBtnTextActive,
                    ]}
                  >
                    {rate === 1 ? "1x" : `${rate}x`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable style={styles.controlGroup} onPress={openQualityMenu}>
            <Ionicons name="settings-outline" size={15} color={Colors.primaryDark} />
            <Text style={styles.qualityLabel}>{currentQualityLabel}</Text>
            <Ionicons name="chevron-down" size={12} color={Colors.textMuted} />
          </Pressable>
        </View>

        {playbackFailed ? (
          <View style={styles.playbackErrorWrap}>
            <Text style={styles.playbackError}>
              {playbackErrorMsg ??
                "This video could not be played. Please try another lesson."}
            </Text>
            {activeLecture ? (
              <Pressable
                style={styles.retryBtn}
                onPress={() => void startLecture(activeLecture)}
              >
                <Ionicons name="refresh" size={14} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {playerStatus === "loading" ? (
          <Text style={styles.buffering}>Buffering video…</Text>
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
                    {Number(lecture.videoLength) > 0 ? (
                      <Text style={styles.lectureLength}>
                        {formatMinutes(Number(lecture.videoLength) * 60)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        {(notes.length > 0 || slides.length > 0) ? (
          <View style={styles.materialSection}>
            {notes.length > 0 ? (
              <View style={styles.materialBlock}>
                <Text style={styles.materialTitle}>Course notes</Text>
                {notes.map((note, index) => (
                  <Pressable
                    key={index}
                    style={styles.docRow}
                    onPress={() =>
                      void Linking.openURL(note.url).catch(() => undefined)
                    }
                  >
                    <View style={styles.docIcon}>
                      <Ionicons
                        name="document-text"
                        size={16}
                        color={Colors.primaryDark}
                      />
                    </View>
                    <Text style={styles.docTitle} numberOfLines={2}>
                      {note.title || `Note ${index + 1}`}
                    </Text>
                    <Ionicons
                      name="open-outline"
                      size={16}
                      color={Colors.textMuted}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}

            {slides.length > 0 ? (
              <View style={styles.materialBlock}>
                <Text style={styles.materialTitle}>Slides</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.slideRow}
                >
                  {slides.map((slide, index) => (
                    <Pressable
                      key={index}
                      style={styles.slideCard}
                      onPress={() => {
                        if (isSlideImage(slide.url)) setViewingSlide(slide);
                        else
                          void Linking.openURL(slide.url).catch(() => undefined);
                      }}
                    >
                      {isSlideImage(slide.url) ? (
                        <Image
                          source={{ uri: slide.url }}
                          style={styles.slideThumb}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={[styles.slideThumb, styles.slideThumbDoc]}>
                          <Ionicons
                            name="document-text"
                            size={22}
                            color={Colors.primaryDark}
                          />
                        </View>
                      )}
                      <Text style={styles.slideLabel} numberOfLines={2}>
                        {slide.title || `Slide ${index + 1}`}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </View>
        ) : null}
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

      {/* quality picker */}
      <Modal visible={qualityVisible} transparent animationType="fade">
        <Pressable
          style={styles.qualityBackdrop}
          onPress={() => setQualityVisible(false)}
        >
          <Pressable style={styles.qualityCard} onPress={() => undefined}>
            <Text style={styles.qualityTitle}>Video quality</Text>
            {(qualityOptions ?? []).map((option) => {
              const isCurrent = option.label === selectedQualityLabel;
              return (
                <Pressable
                  key={option.label}
                  style={styles.qualityRow}
                  onPress={() => applyQuality(option.label, option.url)}
                >
                  <Text
                    style={[
                      styles.qualityRowText,
                      isCurrent && styles.qualityRowTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isCurrent ? (
                    <Ionicons name="checkmark" size={16} color={Colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}

            {qualityOptions === null ? (
              <View style={styles.adaptiveNote}>
                <Ionicons
                  name="sparkles-outline"
                  size={15}
                  color={Colors.textMuted}
                />
                <Text style={styles.adaptiveNoteText}>
                  This video uses adaptive quality — the device picks the best
                  resolution automatically (up to {currentQualityLabel}).
                  {adaptiveTracks.length > 0
                    ? ` Available: ${adaptiveTracks
                        .map(trackLabel)
                        .join(", ")}.`
                    : ""}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* full-screen slide viewer */}
      <Modal
        visible={viewingSlide !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingSlide(null)}
      >
        <View style={styles.slideViewer}>
          <Pressable
            style={styles.slideClose}
            onPress={() => setViewingSlide(null)}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          {viewingSlide && isSlideImage(viewingSlide.url) ? (
            <Image
              source={{ uri: viewingSlide.url }}
              style={styles.slideFull}
              resizeMode="contain"
            />
          ) : null}
          {viewingSlide ? (
            <Text style={styles.slideViewerTitle}>
              {viewingSlide.title || "Slide"}
            </Text>
          ) : null}
        </View>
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
  controlsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  controlGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chipBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: Colors.chipBackground,
  },
  chipBtnActive: {
    backgroundColor: Colors.primary,
  },
  chipBtnText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  chipBtnTextActive: {
    color: "#FFFFFF",
  },
  qualityLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.primaryDark,
  },
  playbackErrorWrap: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  playbackError: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: "#D93025",
    textAlign: "center",
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  retryBtnText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: "#FFFFFF",
  },
  buffering: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    color: Colors.textMuted,
    textAlign: "center",
    paddingVertical: 6,
  },
  nowCard: {
    marginHorizontal: 16,
    marginTop: 12,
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
  qualityBackdrop: {
    flex: 1,
    backgroundColor: "rgba(11,31,58,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  qualityCard: {
    width: "100%",
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 16,
    gap: 4,
  },
  qualityTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  qualityRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  qualityRowText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  qualityRowTextActive: {
    color: Colors.primaryDark,
    fontFamily: "Nunito_700Bold",
  },
  adaptiveNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    backgroundColor: Colors.chipBackground,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  adaptiveNoteText: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textMuted,
  },
  materialSection: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 16,
  },
  materialBlock: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  materialTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  docRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.softBackground,
    borderRadius: 12,
    padding: 11,
  },
  docIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  docTitle: {
    flex: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  slideRow: {
    gap: 10,
    paddingBottom: 2,
  },
  slideCard: {
    width: 150,
    gap: 6,
  },
  slideThumb: {
    width: 150,
    height: 94,
    borderRadius: 12,
    backgroundColor: Colors.chipBackground,
  },
  slideThumbDoc: {
    alignItems: "center",
    justifyContent: "center",
  },
  slideLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    lineHeight: 15,
    color: Colors.textMuted,
  },
  slideViewer: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
  slideClose: {
    position: "absolute",
    top: 50,
    right: 18,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  slideFull: {
    width: "100%",
    height: "80%",
  },
  slideViewerTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
    marginTop: 14,
    marginHorizontal: 24,
    textAlign: "center",
  },
});