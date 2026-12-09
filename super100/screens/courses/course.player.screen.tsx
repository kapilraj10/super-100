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
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  useVideoPlayer,
  VideoView,
  VideoSource,
  type VideoTrack,
  type AudioTrack,
  type SubtitleTrack,
} from "expo-video";
import WebLessonPlayer, {
  type WebLessonPlayerHandle,
  type WebLessonCapabilities,
  type WebLessonSource,
} from "@components/courses/web.lesson.player";
import VideoSettingsSheet, {
  type VideoSettingOption,
} from "@components/courses/video.settings.sheet";
import {
  DEFAULT_PLAYBACK_PREFERENCES,
  PLAYBACK_RATES,
  type PlaybackPreferences,
  type PlaybackPreferencesResult,
  readLocalPlaybackPreferences,
  writeLocalPlaybackPreferences,
} from "@utils/playbackPreferences";

const SKIP_SECONDS = 10;

// loaded lazily so an older dev build without the native module still opens
// the player — fullscreen then just stays portrait instead of crashing
const lockOrientation = async (landscape: boolean) => {
  try {
    const SO = require("expo-screen-orientation") as typeof import("expo-screen-orientation");
    await SO.lockAsync(
      landscape
        ? SO.OrientationLock.LANDSCAPE
        : SO.OrientationLock.PORTRAIT_UP,
    );
  } catch {
    // native module missing — ignore
  }
};

import {
  CourseLecture,
  CourseMaterial,
  CourseProgressSummary,
  fetchCourseContent,
  fetchPlaybackPreferences,
  fetchVdoCipherPlayback,
  isPrivateR2PlaybackUrl,
  lessonVideoKind,
  refreshVideoPlaybackUrl,
  resolveVideoSource,
  youTubeVideoId,
  saveLectureProgress,
  savePlaybackPreferences,
} from "@utils/api";

const PROGRESS_SAVE_INTERVAL_MS = 15000;
type PlaybackRate = PlaybackPreferences["playbackRate"];
const isPlaybackRate = (rate: number): rate is PlaybackRate =>
  (PLAYBACK_RATES as readonly number[]).includes(rate);

const qualityPreferenceFromLabel = (label: string): PlaybackPreferences["preferredQuality"] => {
  const resolution = label.match(/(144|240|360|480|720|1080)p/i)?.[1];
  return resolution
    ? (`${resolution}p` as PlaybackPreferences["preferredQuality"])
    : "auto";
};

const sameTrack = (track: AudioTrack | SubtitleTrack, other: AudioTrack | SubtitleTrack) =>
  track.id && other.id
    ? track.id === other.id
    : track.language === other.language && track.label === other.label;

// give ExoPlayer/Media3 an explicit hint for HLS manifests so it doesn't fall
// back to content sniffing (which produced "NoDeclaredBrand" for live streams)
function toVideoSource(url: string): VideoSource {
  if (/\.m3u8(\?|#|$)/i.test(url)) {
    return { uri: url, contentType: "hls" };
  }
  return url;
}

function trackLabel(track: VideoTrack): string {
  const { height } = track.size ?? {};
  if (height) return `${height}p`;
  if (track.averageBitrate) return `${Math.round(track.averageBitrate / 1000)}k`;
  return "Adaptive";
}

function formatMinutes(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  return `${mins} min`;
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
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [quality, setQuality] = useState("auto");
  const [adaptiveTracks, setAdaptiveTracks] = useState<VideoTrack[]>([]);
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const [selectedAudio, setSelectedAudio] = useState<string | null>(null);
  const [selectedSubtitle, setSelectedSubtitle] = useState<string | null>(null);
  const [webCapabilities, setWebCapabilities] = useState<WebLessonCapabilities | null>(null);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [preferences, setPreferences] = useState(DEFAULT_PLAYBACK_PREFERENCES);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [preferencesStatus, setPreferencesStatus] = useState("Loading preferences");
  const [slides, setSlides] = useState<CourseMaterial[]>([]);
  const [notes, setNotes] = useState<CourseMaterial[]>([]);
  // VdoCipher / YouTube lessons play in a WebView instead of expo-video
  const [webSource, setWebSource] = useState<WebLessonSource | null>(null);
  const [webStartAt, setWebStartAt] = useState(0);
  const usingWebRef = useRef(false);
  const preferencesRef = useRef<PlaybackPreferences>(DEFAULT_PLAYBACK_PREFERENCES);
  const preferenceSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const webPlayerRef = useRef<WebLessonPlayerHandle>(null);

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
  const sourceKindRef = useRef<"native" | "youtube" | "vdocipher" | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);
  const lastRefreshAtRef = useRef(0);

  const activeLecture =
    content.find((l) => l._id === activeLectureId) ?? null;
  const activeLectureRef = useRef<CourseLecture | null>(null);
  useEffect(() => {
    activeLectureRef.current = activeLecture;
  }, [activeLecture]);

  // lessons grouped as Subject → (Unit · Chapter) sections. Older courses
  // without a subject fall back to their flat videoSection.
  const subjects = useMemo(() => {
    const result: Array<{
      name: string;
      sections: Array<{ key: string; unit: string; name: string; lectures: CourseLecture[] }>;
    }> = [];
    const fallbackByRaw = new Map<string, string>();
    let placeholderCount = 0;
    for (const lecture of content) {
      const subjectName = (lecture.subject ?? "").trim();
      const unitName = (lecture.unit ?? "").trim();
      const chapterName = (lecture.chapter ?? "").trim();

      let sectionName = chapterName;
      if (!sectionName) {
        const raw = (lecture.videoSection ?? "").trim();
        sectionName = raw;
        if (isUntitledSection(raw)) {
          if (!fallbackByRaw.has(raw)) {
            placeholderCount += 1;
            fallbackByRaw.set(raw, `Section ${placeholderCount}`);
          }
          sectionName = fallbackByRaw.get(raw)!;
        }
      }

      let subject = result.find((x) => x.name === subjectName);
      if (!subject) {
        subject = { name: subjectName, sections: [] };
        result.push(subject);
      }
      const key = `${subjectName}\u0000${unitName}\u0000${sectionName}`;
      let section = subject.sections.find((x) => x.key === key);
      if (!section) {
        section = { key, unit: chapterName ? unitName : "", name: sectionName, lectures: [] };
        subject.sections.push(section);
      }
      section.lectures.push(lecture);
    }
    return result;
  }, [content]);

  // courses with several subjects open on a subject picker; tapping one shows
  // only that subject's chapters and videos
  const hasSubjectPicker =
    subjects.length >= 2 && subjects.some((x) => x.name);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const visibleSubjects = useMemo(
    () =>
      hasSubjectPicker
        ? subjects.filter((x) => x.name === selectedSubject)
        : subjects,
    [subjects, hasSubjectPicker, selectedSubject],
  );
  const showingPicker = hasSubjectPicker && selectedSubject === null;

  // flat (section, lectures) list for the bottom sheet
  const sections = useMemo(
    () =>
      visibleSubjects.flatMap((subject) =>
        subject.sections.map(
          (section) =>
            [
              section.key,
              [subject.name, section.unit, section.name].filter(Boolean).join(" › "),
              section.lectures,
            ] as const,
        ),
      ),
    [visibleSubjects],
  );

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
    p.preservesPitch = true;
    // the default 0 means NO timeUpdate events fire at all — this made
    // periodic progress saves, resume positions and watch-time tracking fail
    p.timeUpdateEventInterval = 5;
  });
  const playerRef = useRef(player);

  const persistPreferences = useCallback(
    (next: PlaybackPreferences, syncPreferenceChange = false) => {
      preferencesRef.current = next;
      setPreferences(next);
      void writeLocalPlaybackPreferences(next).catch(() => {
        setPreferencesStatus("Could not save preferences on this device");
      });

      if (!next.syncAcrossDevices && !syncPreferenceChange) {
        setPreferencesStatus("Saved on this device");
        return;
      }

      preferenceSaveQueue.current = preferenceSaveQueue.current
        .catch(() => undefined)
        .then(async () => {
          await savePlaybackPreferences(next);
          setPreferencesStatus("Synced to your account");
        })
        .catch(() => {
          setPreferencesStatus("Could not sync account preferences");
        });
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const loadPreferences = async () => {
      let local: PlaybackPreferencesResult | null = null;
      let remote: PlaybackPreferencesResult | null = null;
      let remoteUnavailable = false;
      try {
        local = await readLocalPlaybackPreferences();
      } catch {
        if (active) setPreferencesStatus("Could not read device preferences");
      }
      try {
        remote = await fetchPlaybackPreferences();
      } catch {
        remoteUnavailable = true;
      }
      if (!active) return;

      let next = local?.preferences ?? DEFAULT_PLAYBACK_PREFERENCES;
      if (remote?.configured && remote.preferences.syncAcrossDevices) {
        next = remote.preferences;
        try {
          await writeLocalPlaybackPreferences(next);
        } catch {
          setPreferencesStatus("Using account preferences; local storage unavailable");
        }
        setPreferencesStatus("Synced to your account");
      } else if (remote?.configured) {
        next = {
          ...(local?.configured ? local.preferences : remote.preferences),
          syncAcrossDevices: false,
        };
        setPreferencesStatus("Saved on this device");
      } else if (
        remote &&
        local?.configured &&
        local.preferences.syncAcrossDevices
      ) {
        try {
          await savePlaybackPreferences(local.preferences);
          setPreferencesStatus("Synced to your account");
        } catch {
          setPreferencesStatus("Could not sync account preferences");
        }
      } else {
        setPreferencesStatus(
          remoteUnavailable
            ? "Could not sync account preferences"
            : next.syncAcrossDevices
            ? "Sign in to sync preferences"
            : "Saved on this device",
        );
      }

      preferencesRef.current = next;
      setPreferences(next);
      setSpeed(next.playbackRate);
      setPreferencesReady(true);
    };

    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!preferencesReady) return;
    playerRef.current.playbackRate = preferences.playbackRate;
    if (usingWebRef.current) {
      webPlayerRef.current?.setPlaybackRate(preferences.playbackRate);
    }
  }, [player, preferences.playbackRate, preferencesReady]);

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
      setQuality("auto");
      setWebCapabilities(null);
      setAudioTracks([]);
      setSubtitleTracks([]);
      setSelectedAudio(null);
      setSelectedSubtitle(null);
      setAdaptiveTracks([]);

      const resumeAt = progress?.lastPositionByLecture[lecture._id] ?? 0;
      const kind = lessonVideoKind(lecture.videoUrl);

      if (kind !== "native") {
        if (player.playing) player.pause();
        let source: WebLessonSource;
        try {
          if (kind === "youtube") {
            const videoId = youTubeVideoId(lecture.videoUrl);
            if (!videoId) throw new Error("Invalid YouTube link.");
            source = { kind: "youtube", videoId };
          } else {
            const playback = await fetchVdoCipherPlayback(lecture.videoUrl);
            source = { kind: "vdocipher", ...playback };
          }
        } catch (err) {
          setWebSource(null);
          usingWebRef.current = false;
          setPlaybackFailed(true);
          const msg = err instanceof Error ? err.message : "Could not load video.";
          setPlaybackErrorMsg(
            /decoder|mediacodec|format|unsupported|not supported|avc|hevc/i.test(msg)
              ? "This video format is not supported on this device. Use an H.264/AAC MP4 (Main/Baseline, yuv420p, faststart)."
              : `Could not load video: ${msg}`,
          );
          return;
        }
        usingWebRef.current = true;
        sourceKindRef.current = kind;
        setWebStartAt(Math.max(0, resumeAt - 3));
        setWebSource(source);
        void persistProgress(lecture._id, {});
        return;
      }

      usingWebRef.current = false;
      setWebSource(null);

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
      sourceKindRef.current = "native";
      console.log("[course-player] starting lecture", {
        lectureId: lecture._id,
        kind: /\.m3u8(\?|#|$)/i.test(sourceUrl) ? "hls" : "mp4",
        storedType: /^https?:\/\//i.test(lecture.videoUrl)
          ? "url"
          : "vdocipher-id",
        sourceIsStoredUrl: sourceUrl === lecture.videoUrl,
      });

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
        // a deep link to a lesson (history, progress) skips the subject
        // picker and opens that lesson's subject
        const linked = result.content.find(
          (l) => l._id === (params.lectureId as string),
        );
        if (linked) setSelectedSubject((linked.subject ?? "").trim());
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

  // auto-select the first lecture of what is on screen (whole course, or the
  // chosen subject) once content loads / a subject is picked
  useEffect(() => {
    if (loading || showingPicker || activeLectureId) return;
    const lectures = visibleSubjects.flatMap((x) =>
      x.sections.flatMap((sec) => sec.lectures),
    );
    if (lectures.length === 0) return;
    const target =
      lectures.find((l) => l._id === (params.lectureId as string)) ??
      lectures.find((l) => l.videoUrl) ??
      lectures[0];
    if (target?.videoUrl) void startLecture(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, content, showingPicker, visibleSubjects]);

  // leave the current subject: stop playback and go back to the subject list
  const backToSubjects = useCallback(() => {
    if (player.playing) player.pause();
    usingWebRef.current = false;
    setWebSource(null);
    setPlaybackFailed(false);
    setPlaybackErrorMsg(null);
    setActiveLectureId(null);
    setSheetVisible(false);
    setSelectedSubject(null);
  }, [player]);

  // ---- fullscreen + ±10s ---------------------------------------------------
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const { width: winW, height: winH } = useWindowDimensions();

  const seekBy = useCallback(
    (seconds: number) => {
      if (usingWebRef.current) {
        webPlayerRef.current?.seekBy(seconds);
        return;
      }
      const duration = player.duration || Infinity;
      player.currentTime = Math.min(
        Math.max((player.currentTime || 0) + seconds, 0),
        duration,
      );
    },
    [player],
  );

  const toggleFullscreen = useCallback(() => {
    setFullscreen((fs) => {
      const next = !fs;
      if (next) scrollRef.current?.scrollTo({ y: 0, animated: false });
      void lockOrientation(next);
      return next;
    });
  }, []);

  // always leave the screen in portrait
  useEffect(() => () => void lockOrientation(false), []);

  // Android back exits fullscreen first
  useEffect(() => {
    if (!fullscreen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      toggleFullscreen();
      return true;
    });
    return () => sub.remove();
  }, [fullscreen, toggleFullscreen]);

  // Android back button returns to the subject list before leaving the screen
  useEffect(() => {
    if (!hasSubjectPicker || selectedSubject === null) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backToSubjects();
      return true;
    });
    return () => sub.remove();
  }, [hasSubjectPicker, selectedSubject, backToSubjects]);

  // detect load errors + apply pending seek/play once the source is ready
  useEffect(() => {
    const statusSub = player.addListener("statusChange", ({ status, error }) => {
      setPlayerStatus(status);
      if (status === "error") {
        const message = error?.message || "This video could not be played. Please retry.";
        const source = sourceUrlRef.current;
        const maybeExpired = isPrivateR2PlaybackUrl(source) && /403|401|forbidden|unauthor|source|network/i.test(message);
        const decoderLike = /decoder|mediacodec|format|unsupported|not supported|avc|hevc/i.test(message);
        if (maybeExpired && !decoderLike) {
          const resume = player.currentTime || lastWatchPositionRef.current || 0;
          void (async () => {
            try {
              const refreshed = await refreshCurrentPlaybackUrl("status_error");
              if (!refreshed) throw new Error("refresh unavailable");
              setPlaybackFailed(false);
              setPlaybackErrorMsg(null);
              pendingSeekRef.current = Math.max(0, resume - 2);
              playOnReadyRef.current = true;
              sourceUrlRef.current = refreshed;
              await player.replaceAsync(toVideoSource(refreshed));
              return;
            } catch (refreshErr) {
              setPlaybackFailed(true);
              setPlaybackErrorMsg("The secure video link expired. Tap retry to load a fresh link.");
              console.log("[course-player] refresh failed", {
                lectureId: activeRef.current.id,
                source,
                error: refreshErr instanceof Error ? refreshErr.message : String(refreshErr),
              });
            }
          })();
          return;
        }

        setPlaybackFailed(true);
        setPlaybackErrorMsg(
          decoderLike
            ? "This video format is not supported on this device. Use an H.264/AAC MP4 (Main/Baseline, yuv420p, faststart)."
            : message,
        );
        console.log("[course-player] playback error", {
          lectureId: activeRef.current.id,
          source,
          message,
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

    const loadedSub = player.addListener(
      "sourceLoad",
      ({
        availableVideoTracks,
        availableAudioTracks,
        availableSubtitleTracks,
      }) => {
      setAdaptiveTracks(availableVideoTracks ?? []);
      const audios = availableAudioTracks ?? [];
      const subtitles = availableSubtitleTracks ?? [];
      setAudioTracks(audios);
      setSubtitleTracks(subtitles);
      const selectedAudioIndex = player.audioTrack
        ? audios.findIndex((track) => sameTrack(track, player.audioTrack!))
        : -1;
      const selectedSubtitleIndex = player.subtitleTrack
        ? subtitles.findIndex((track) => sameTrack(track, player.subtitleTrack!))
        : -1;
      setSelectedAudio(
        selectedAudioIndex >= 0 ? String(selectedAudioIndex) : null,
      );
      setSelectedSubtitle(
        selectedSubtitleIndex >= 0 ? String(selectedSubtitleIndex) : null,
      );
    });

    return () => {
      statusSub.remove();
      loadedSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  // time tracking → periodic saves + watch-time + end-of-video completion.
  // Shared by expo-video and the WebView (VdoCipher/YouTube) player.
  const onPlaybackTime = useCallback(
    (currentTime: number) => {
      const lectureId = activeRef.current.id;
      if (!lectureId) return;

      const now = Date.now();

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
    },
    [persistProgress],
  );

  const refreshCurrentPlaybackUrl = useCallback(async (reason: string) => {
    const lecture = activeLectureRef.current;
    const currentUrl = sourceUrlRef.current;
    if (!lecture || !currentUrl || !isPrivateR2PlaybackUrl(currentUrl)) return null;
    if (refreshPromiseRef.current) return refreshPromiseRef.current;
    const now = Date.now();
    if (now - lastRefreshAtRef.current < 3000) return null;
    lastRefreshAtRef.current = now;

    const run = (async () => {
      const refreshed = await refreshVideoPlaybackUrl({
        url: currentUrl,
        courseId,
        contentId: lecture._id,
      });
      return refreshed;
    })();
    refreshPromiseRef.current = run;
    try {
      return await run;
    } finally {
      refreshPromiseRef.current = null;
    }
  }, [courseId]);

  const onPlaybackEnded = useCallback(() => {
      const lectureId = activeRef.current.id;
      if (!lectureId || activeRef.current.completed) return;
      activeRef.current.completed = true;
      const watched = Math.max(1, Math.floor(watchedAccumulatorRef.current));
      watchedAccumulatorRef.current = 0;
      void persistProgress(lectureId, { completed: true, watchedSeconds: watched });
      // advance to the next unfinished lecture
      const lectures = visibleSubjects.flatMap((x) =>
        x.sections.flatMap((sec) => sec.lectures),
      );
      const currentIndex = lectures.findIndex((l) => l._id === lectureId);
      const next = lectures
        .slice(currentIndex + 1)
        .find((l) => l.videoUrl);
      if (next) void startLecture(next);
  }, [visibleSubjects, persistProgress, startLecture]);

  useEffect(() => {
    const timeSub = player.addListener("timeUpdate", (event) =>
      onPlaybackTime(event.currentTime),
    );
    const endSub = player.addListener("playToEnd", onPlaybackEnded);
    return () => {
      timeSub.remove();
      endSub.remove();
    };
  }, [player, onPlaybackTime, onPlaybackEnded]);

  // flush final position + watch-time when leaving the screen or switching lectures
  useEffect(() => {
    return () => {
      const lectureId = activeRef.current.id;
      if (lectureId && player) {
        void saveLectureProgress(courseId!, {
          lectureId,
          positionSeconds: Math.floor(
            (usingWebRef.current
              ? lastWatchPositionRef.current
              : player.currentTime) || 0,
          ),
          watchedSeconds: Math.max(
            1,
            Math.floor(watchedAccumulatorRef.current),
          ),
        }).catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLectureId]);

  const qualityOptions: VideoSettingOption[] =
    webSource && webCapabilities?.qualities.length
      ? webCapabilities.qualities
      : [{ id: "auto", label: "Auto" }];
  const audioOptions: VideoSettingOption[] = webSource
    ? webCapabilities?.audioTracks ?? []
    : audioTracks.map((track, index) => ({
        id: String(index),
        label: track.label || track.language || `Audio ${index + 1}`,
      }));
  const subtitleOptions: VideoSettingOption[] = webSource
    ? webCapabilities?.subtitles ?? []
    : subtitleTracks.map((track, index) => ({
        id: String(index),
        label: track.label || track.language || `Subtitle ${index + 1}`,
      }));
  const playbackRates: PlaybackRate[] = webSource
    ? webCapabilities?.rates.length
      ? webCapabilities.rates.filter(isPlaybackRate)
      : [1]
    : [...PLAYBACK_RATES];
  const adaptiveQuality = webSource
    ? webCapabilities?.adaptiveQuality ?? false
    : adaptiveTracks.length > 1;
  const availableVideoTracks = adaptiveTracks.map(trackLabel).join(", ");

  const handleSpeedChange = (rate: PlaybackRate) => {
    setSpeed(rate);
    playerRef.current.playbackRate = rate;
    if (usingWebRef.current) webPlayerRef.current?.setPlaybackRate(rate);
    persistPreferences({ ...preferencesRef.current, playbackRate: rate });
  };

  const handleQualityChange = (id: string) => {
    const option = qualityOptions.find((item) => item.id === id);
    if (!option) return;
    setQuality(id);
    if (usingWebRef.current) webPlayerRef.current?.setQuality(id);
    persistPreferences({
      ...preferencesRef.current,
      preferredQuality: qualityPreferenceFromLabel(option.label),
    });
  };

  const handleAutoQualityChange = () => {
    const next = quality === "auto"
      ? qualityOptions.find((item) => item.id !== "auto")?.id ?? "auto"
      : "auto";
    handleQualityChange(next);
  };

  const handleAudioChange = (id: string) => {
    setSelectedAudio(id);
    if (usingWebRef.current) {
      webPlayerRef.current?.setAudioTrack(id);
      return;
    }
    const track = audioTracks[Number(id)];
    if (track) playerRef.current.audioTrack = track;
  };

  const handleSubtitleChange = (id: string | null) => {
    setSelectedSubtitle(id);
    if (usingWebRef.current) {
      webPlayerRef.current?.setSubtitleTrack(id);
      return;
    }
    playerRef.current.subtitleTrack =
      id === null ? null : subtitleTracks[Number(id)] ?? null;
  };

  const handleVolumeChange = (nextVolume: number) => {
    const next = Math.min(1, Math.max(0, nextVolume));
    setVolume(next);
    playerRef.current.volume = next;
    if (usingWebRef.current) webPlayerRef.current?.setVolume(next);
  };

  const handleMutedChange = (nextMuted: boolean) => {
    setMuted(nextMuted);
    playerRef.current.muted = nextMuted;
    if (usingWebRef.current) webPlayerRef.current?.setMuted(nextMuted);
  };

  const handleSyncChange = () => {
    persistPreferences(
      {
        ...preferencesRef.current,
        syncAcrossDevices: !preferencesRef.current.syncAcrossDevices,
      },
      true,
    );
  };

  const handleWebCapabilities = useCallback((capabilities: WebLessonCapabilities) => {
    setWebCapabilities(capabilities);
    const preferredRate = preferencesRef.current.playbackRate;
    const rate = capabilities.rates.includes(preferredRate)
      ? preferredRate
      : 1;
    setSpeed(rate);
    webPlayerRef.current?.setPlaybackRate(rate);

    const preferredQuality = preferencesRef.current.preferredQuality;
    const preferredOption =
      preferredQuality === "auto"
        ? null
        : capabilities.qualities.find(
            (item) => qualityPreferenceFromLabel(item.label) === preferredQuality,
          );
    const nextQuality = preferredOption?.id ?? "auto";
    setQuality(nextQuality);
    webPlayerRef.current?.setQuality(nextQuality);
  }, []);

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

  if (showingPicker) {
    const done = new Set(progress?.completedLectureIds ?? []);
    return (
      <View style={styles.screen}>
        <ScreenHeader
          title="Subjects"
          subtitle={progress ? `${progress.percentage}% complete` : "Course"}
          onBack={() => router.back()}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.subjectGrid,
            { paddingBottom: insets.bottom + 24 },
          ]}
        >
          {subjects.map((subject) => {
            const lectures = subject.sections.flatMap((sec) => sec.lectures);
            const completed = lectures.filter((l) => done.has(l._id)).length;
            const pct = lectures.length
              ? Math.round((completed / lectures.length) * 100)
              : 0;
            return (
              <Pressable
                key={subject.name || "_"}
                style={styles.subjectCard}
                onPress={() => setSelectedSubject(subject.name)}
              >
                <View style={styles.subjectIcon}>
                  <Ionicons name="book-outline" size={22} color={Colors.primary} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.subjectCardTitle} numberOfLines={2}>
                    {subject.name || "General"}
                  </Text>
                  <Text style={styles.subjectCardMeta}>
                    {subject.sections.length}{" "}
                    {subject.sections.length === 1 ? "chapter" : "chapters"} ·{" "}
                    {lectures.length} {lectures.length === 1 ? "video" : "videos"}
                  </Text>
                  <View style={styles.progressRow}>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${pct}%` }]} />
                    </View>
                    <Text style={styles.pct}>{pct}%</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.screen, fullscreen && styles.screenFullscreen]}>
      <StatusBar hidden={fullscreen} />
      {fullscreen ? null : (
      <ScreenHeader
        title={hasSubjectPicker ? selectedSubject || "General" : "Now Learning"}
        subtitle={progress ? `${progress.percentage}% complete` : "Course"}
        onBack={hasSubjectPicker ? backToSubjects : () => router.back()}
        right={
          notes.length > 0 || slides.length > 0 ? (
            <Pressable
              style={styles.headerBtn}
              hitSlop={6}
              accessibilityLabel="Notes and slides"
              onPress={() =>
                router.push({
                  pathname: "/(routes)/course-materials/[id]",
                  params: { id: courseId! },
                })
              }
            >
              <Ionicons name="library-outline" size={19} color={Colors.primaryDark} />
            </Pressable>
          ) : undefined
        }
      />
      )}

      <ScrollView
        ref={scrollRef}
        scrollEnabled={!fullscreen}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
      >
        <View
          style={[
            styles.playerWrap,
            fullscreen && [styles.playerWrapFullscreen, { width: winW, height: winH }],
          ]}
        >
          {webSource ? (
            <View style={fullscreen ? styles.playerFullscreen : styles.player}>
              <WebLessonPlayer
                ref={webPlayerRef}
                key={activeLectureId ?? "web"}
                source={webSource}
                startAt={webStartAt}
                playbackRate={speed}
                volume={volume}
                muted={muted}
                onTime={onPlaybackTime}
                onEnded={onPlaybackEnded}
                onCapabilities={handleWebCapabilities}
                onError={(message) => {
                  setPlaybackFailed(true);
                  setPlaybackErrorMsg(message);
                }}
              />
            </View>
          ) : (
            <VideoView
              player={player}
              style={fullscreen ? styles.playerFullscreen : styles.player}
              // our own button below handles fullscreen (landscape + ±10s)
              fullscreenOptions={{ enable: false }}
              allowsPictureInPicture
              contentFit="contain"
            />
          )}

          {/* ±10s + fullscreen — top-right so it stays clear of the
              player's own bottom control bar */}
          <View
            style={[styles.overlayBar, fullscreen && { top: 14, right: 18 }]}
            pointerEvents="box-none"
          >
            <Pressable
              style={styles.overlayBtn}
              hitSlop={6}
              onPress={() => seekBy(-SKIP_SECONDS)}
              accessibilityLabel={`Back ${SKIP_SECONDS} seconds`}
            >
              <Ionicons name="play-back" size={15} color="#FFFFFF" />
              <Text style={styles.overlayBtnText}>{SKIP_SECONDS}</Text>
            </Pressable>
            <Pressable
              style={styles.overlayBtn}
              hitSlop={6}
              onPress={() => seekBy(SKIP_SECONDS)}
              accessibilityLabel={`Forward ${SKIP_SECONDS} seconds`}
            >
              <Text style={styles.overlayBtnText}>{SKIP_SECONDS}</Text>
              <Ionicons name="play-forward" size={15} color="#FFFFFF" />
            </Pressable>
            <Pressable
              style={styles.overlayBtn}
              hitSlop={6}
              onPress={() => setSettingsVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Video settings"
            >
              <Ionicons name="settings-outline" size={17} color="#FFFFFF" />
            </Pressable>
            <Pressable
              style={styles.overlayBtn}
              hitSlop={6}
              onPress={toggleFullscreen}
              accessibilityLabel={fullscreen ? "Exit full screen" : "Full screen"}
            >
              <Ionicons
                name={fullscreen ? "contract" : "expand"}
                size={17}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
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

        {!webSource && playerStatus === "loading" ? (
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
          {visibleSubjects.map((subject) => (
          <View key={subject.name || "_"}>
          {subject.name && !hasSubjectPicker ? (
            <Text style={styles.subjectName}>{subject.name}</Text>
          ) : null}
          {subject.sections.map(({ key, unit, name: sectionName, lectures }) => (
            <View key={key} style={styles.sectionBlock}>
              {unit ? <Text style={styles.unitName}>{unit}</Text> : null}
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
                              ? "#059669"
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
          ))}
        </View>

        {notes.length > 0 || slides.length > 0 ? (
          <View style={styles.materialSection}>
            <View style={styles.materialBlock}>
              <View style={styles.materialHead}>
                <Text style={styles.materialTitle}>Study materials</Text>
                <Pressable
                  hitSlop={6}
                  onPress={() =>
                    router.push({
                      pathname: "/(routes)/course-materials/[id]",
                      params: { id: courseId! },
                    })
                  }
                >
                  <Text style={styles.materialAction}>Open all</Text>
                </Pressable>
              </View>
              <View style={styles.materialTiles}>
                {([
                  { tab: "notes", label: "Notes", icon: "document-text", count: notes.length, tint: "#D93025", bg: "#FDECEC" },
                  { tab: "slides", label: "Slides", icon: "easel", count: slides.length, tint: "#7C3AED", bg: "#F1EAFE" },
                ] as const).map((tile) => (
                  <Pressable
                    key={tile.tab}
                    style={styles.materialTile}
                    onPress={() =>
                      router.push({
                        pathname: "/(routes)/course-materials/[id]",
                        params: { id: courseId!, tab: tile.tab },
                      })
                    }
                  >
                    <View style={[styles.materialTileIcon, { backgroundColor: tile.bg }]}>
                      <Ionicons name={tile.icon} size={20} color={tile.tint} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.materialTileLabel}>{tile.label}</Text>
                      <Text style={styles.materialTileCount}>
                        {tile.count} {tile.count === 1 ? "file" : "files"}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            </View>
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
            <Text style={styles.sheetTitle}>
              {hasSubjectPicker ? `${selectedSubject || "General"} lessons` : "All lessons"}
            </Text>
            <ScrollView style={{ maxHeight: 420 }}>
              {sections.map(([key, sectionName, lectures]) => (
                <View key={key}>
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
                          color={isDone ? "#059669" : Colors.primaryDark}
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

      <VideoSettingsSheet
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        playbackRate={speed}
        playbackRates={playbackRates}
        onPlaybackRateChange={handleSpeedChange}
        quality={quality}
        qualityOptions={qualityOptions}
        adaptiveQuality={adaptiveQuality}
        onQualityChange={handleQualityChange}
        onAutoQualityChange={handleAutoQualityChange}
        audioOptions={audioOptions}
        selectedAudio={selectedAudio}
        onAudioChange={handleAudioChange}
        volume={volume}
        muted={muted}
        onVolumeChange={handleVolumeChange}
        onMutedChange={handleMutedChange}
        subtitles={subtitleOptions}
        selectedSubtitle={selectedSubtitle}
        onSubtitleChange={handleSubtitleChange}
        syncAcrossDevices={preferences.syncAcrossDevices}
        onSyncChange={handleSyncChange}
        preferencesStatus={preferencesStatus}
        availableVideoTracks={availableVideoTracks}
      />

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
  screenFullscreen: {
    backgroundColor: "#000000",
  },
  playerWrapFullscreen: {
    position: "absolute",
    top: 0,
    left: 0,
    zIndex: 50,
    elevation: 50,
  },
  playerFullscreen: {
    flex: 1,
  },
  overlayBar: {
    position: "absolute",
    top: 8,
    right: 8,
    flexDirection: "row",
    gap: 8,
  },
  overlayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 32,
    minWidth: 32,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
  },
  overlayBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  player: {
    width: "100%",
    aspectRatio: 16 / 9,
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
  subjectGrid: {
    padding: 16,
    gap: 12,
  },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  subjectIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  subjectCardTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 16.5,
    color: Colors.textPrimary,
  },
  subjectCardMeta: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  sectionBlock: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 8,
    gap: 2,
  },
  subjectName: {
    fontFamily: "Nunito_700Bold",
    fontSize: 17,
    color: Colors.primaryDark,
    paddingHorizontal: 8,
    paddingTop: 14,
    paddingBottom: 4,
  },
  unitName: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: Colors.primary,
    paddingHorizontal: 8,
    paddingTop: 4,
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
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  materialHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  materialAction: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
  materialTiles: {
    flexDirection: "row",
    gap: 10,
  },
  materialTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: Colors.softBackground,
    borderRadius: 14,
    padding: 10,
  },
  materialTileIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  materialTileLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  materialTileCount: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
});