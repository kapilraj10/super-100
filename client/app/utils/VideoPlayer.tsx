"use client";
import React, { FC, useCallback, useEffect, useRef, useState } from "react";
import {
  FiCheck,
  FiChevronLeft,
  FiChevronRight,
  FiMaximize,
  FiMinimize,
  FiPause,
  FiPlay,
  FiRotateCcw,
  FiRotateCw,
  FiSettings,
  FiVolume2,
  FiVolumeX,
} from "react-icons/fi";
import { MdPictureInPictureAlt } from "react-icons/md";
import {
  DEFAULT_PLAYBACK_PREFERENCES,
  fetchPlaybackPreferences,
  PLAYBACK_RATES,
  readLocalPlaybackPreferences,
  savePlaybackPreferences,
  writeLocalPlaybackPreferences,
  type PlaybackPreferences,
} from "./playbackPreferences";
import { getCsrfToken } from "./csrf";

type PlaybackRefreshRequest = {
  courseId: string;
  contentId?: string;
  demo?: boolean;
  currentUrl: string;
};

type Props =
  | { kind: "html5"; src: string; title?: string; refreshRequest?: PlaybackRefreshRequest }
  | { kind: "youtube"; youtubeId: string; title?: string };

// browsers play files from 0.0625x to 16x; YouTube only allows what it reports
const HTML5_RATES = [...PLAYBACK_RATES];
const SKIP_SECONDS = 10;
const HIDE_CONTROLS_MS = 2500;

type TrackOption = { id: string; label: string };
type AudioTrackList = {
  length: number;
  [index: number]: { id?: string; label?: string; language?: string; enabled: boolean };
};
type VideoWithAudioTracks = HTMLVideoElement & { audioTracks?: AudioTrackList };

// a common surface over <video> and the YouTube iframe player so one set of
// controls drives both
interface Engine {
  play(): void;
  pause(): void;
  seek(t: number): void;
  setVolume(v: number): void; // 0..1
  setMuted(m: boolean): void;
  setRate(r: number): void;
  rates(): number[];
  qualities(): { id: string; label: string }[];
  quality(): string;
  setQuality(id: string): void;
  audioTracks(): TrackOption[];
  setAudioTrack(id: string): void;
  subtitleTracks(): TrackOption[];
  setSubtitleTrack(id: string | null): void;
}

const formatTime = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
};

const rateLabel = (r: number) => (r === 1 ? "Normal" : `${r}x`);

const heightLabel = (h: number) => {
  if (!h) return "Original";
  const steps = [2160, 1440, 1080, 720, 480, 360, 240, 144];
  const p = steps.find((s) => h >= s * 0.9) ?? h;
  return `${p}p`;
};

const YT_QUALITY_LABELS: Record<string, string> = {
  highres: "4K+",
  hd2160: "2160p",
  hd1440: "1440p",
  hd1080: "1080p",
  hd720: "720p",
  large: "480p",
  medium: "360p",
  small: "240p",
  tiny: "144p",
  auto: "Auto",
};

// loads the YouTube iframe API once for the whole page
let ytApiPromise: Promise<any> | null = null;
const loadYouTubeApi = () => {
  if (typeof window === "undefined") return Promise.reject();
  const w = window as any;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(w.YT);
      };
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    });
  }
  return ytApiPromise;
};

const qualityPreference = (
  option: TrackOption | undefined
): PlaybackPreferences["preferredQuality"] => {
  if (!option || option.id === "auto") return "auto";
  const resolution = option.label.match(/(144|240|360|480|720|1080)p/i)?.[1];
  return resolution
    ? (`${resolution}p` as PlaybackPreferences["preferredQuality"])
    : "auto";
};

const isPrivateR2VideoUrl = (url: string) =>
  /\/api\/v1\/media\/(videos|hls|subtitles)\//.test(url) ||
  /\.r2\.cloudflarestorage\.com\//.test(url);

const isProbablyDecoderError = (mediaError: MediaError | null, message = "") => {
  const code = mediaError?.code;
  const text = `${message} ${mediaError?.message ?? ""}`.toLowerCase();
  return (
    code === MediaError.MEDIA_ERR_DECODE ||
    code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ||
    /mediacodec|decoder|decode|unsupported|not supported|avc|hevc|mime/.test(text)
  );
};

const VideoPlayer: FC<Props> = (props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>();

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMutedState] = useState(false);
  const [rate, setRateState] = useState(1);
  const [quality, setQualityState] = useState("auto");
  const [qualityOptions, setQualityOptions] = useState<TrackOption[]>([]);
  const [rateOptions, setRateOptions] = useState<number[]>(HTML5_RATES);
  const [audioOptions, setAudioOptions] = useState<TrackOption[]>([]);
  const [subtitleOptions, setSubtitleOptions] = useState<TrackOption[]>([]);
  const [selectedAudio, setSelectedAudio] = useState<string | null>(null);
  const [selectedSubtitle, setSelectedSubtitle] = useState<string | null>(null);
  const [menu, setMenu] = useState<
    null | "main" | "speed" | "quality" | "audio" | "subtitles" | "preferences"
  >(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [preferences, setPreferences] = useState(DEFAULT_PLAYBACK_PREFERENCES);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [preferencesStatus, setPreferencesStatus] = useState("Loading preferences");
  const preferencesRef = useRef<PlaybackPreferences>(DEFAULT_PLAYBACK_PREFERENCES);
  const preferenceSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const qualityAppliedForSource = useRef<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [refreshingUrl, setRefreshingUrl] = useState(false);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);
  const lastRefreshAtRef = useRef(0);
  const resumeAfterRefreshRef = useRef<{ time: number; shouldPlay: boolean } | null>(null);
  // YouTube shows its own thumbnail + red play button before the first play
  // and a related-videos grid at the end — keep our own cover over both
  const [ytStarted, setYtStarted] = useState(false);
  const [ytEnded, setYtEnded] = useState(false);

  const sourceKey = props.kind === "html5" ? props.src : props.youtubeId;
  const [htmlSrc, setHtmlSrc] = useState(props.kind === "html5" ? props.src : "");

  useEffect(() => {
    if (props.kind === "html5") {
      setHtmlSrc(props.src);
      setPlaybackError(null);
    }
  }, [props.kind, props.kind === "html5" ? props.src : ""]);

  const refreshPlaybackUrl = useCallback(async (reason: string) => {
    if (props.kind !== "html5" || !props.refreshRequest) return null;
    const refreshRequest = props.refreshRequest;
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const now = Date.now();
    if (now - lastRefreshAtRef.current < 3000) return null;
    lastRefreshAtRef.current = now;
    setRefreshingUrl(true);
    setPlaybackError(null);

    const run = (async () => {
      const csrfToken = await getCsrfToken().catch(() => null);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/refresh-video-playback-url`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
          },
          body: JSON.stringify({
            ...refreshRequest,
            url: htmlSrc || refreshRequest.currentUrl,
            reason,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.video?.url) {
        throw new Error(data?.message || "Could not refresh video URL");
      }
      return String(data.video.url);
    })();

    refreshPromiseRef.current = run;
    try {
      const nextUrl = await run;
      if (nextUrl) {
        setHtmlSrc(nextUrl);
        return nextUrl;
      }
      return null;
    } finally {
      refreshPromiseRef.current = null;
      setRefreshingUrl(false);
    }
  }, [props, htmlSrc]);

  useEffect(() => {
    let active = true;
    const loadPreferences = async () => {
      let local = {
        preferences: DEFAULT_PLAYBACK_PREFERENCES,
        configured: false,
      };
      let remoteUnavailable = false;
      try {
        local = readLocalPlaybackPreferences();
      } catch {
        if (active) setPreferencesStatus("Browser storage is unavailable");
      }

      let remote;
      try {
        remote = await fetchPlaybackPreferences();
      } catch {
        remoteUnavailable = true;
      }
      if (!active) return;

      let next = local.preferences;
      if (remote?.configured && remote.preferences.syncAcrossDevices) {
        next = remote.preferences;
        try {
          writeLocalPlaybackPreferences(next);
        } catch {
          setPreferencesStatus("Using account preferences; local storage unavailable");
        }
        setPreferencesStatus("Synced to your account");
      } else if (remote?.configured) {
        next = {
          ...(local.configured ? local.preferences : remote.preferences),
          syncAcrossDevices: false,
        };
        setPreferencesStatus("Saved on this device");
      } else if (remote && local.configured && local.preferences.syncAcrossDevices) {
        try {
          const saved = await savePlaybackPreferences(local.preferences);
          setPreferencesStatus(saved ? "Synced to your account" : "Saved on this device");
        } catch {
          setPreferencesStatus("Could not sync account preferences");
        }
      } else {
        setPreferencesStatus(
          remoteUnavailable
            ? "Could not sync account preferences"
            : local.preferences.syncAcrossDevices
            ? "Sign in to sync preferences"
            : "Saved on this device"
        );
      }

      preferencesRef.current = next;
      setPreferences(next);
      setPreferencesReady(true);
    };

    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  const persistPreferences = useCallback(
    (next: PlaybackPreferences, syncPreferenceChange = false) => {
      preferencesRef.current = next;
      setPreferences(next);
      try {
        writeLocalPlaybackPreferences(next);
      } catch {
        setPreferencesStatus("Could not save preferences on this device");
      }

      if (!next.syncAcrossDevices && !syncPreferenceChange) {
        setPreferencesStatus("Saved on this device");
        return;
      }

      preferenceSaveQueue.current = preferenceSaveQueue.current
        .catch(() => undefined)
        .then(async () => {
          const saved = await savePlaybackPreferences(next);
          setPreferencesStatus(
            saved
              ? "Synced to your account"
              : "Sign in to sync preferences"
          );
        })
        .catch(() => {
          setPreferencesStatus("Could not sync account preferences");
        });
    },
    []
  );

  // ---- engines -------------------------------------------------------------

  useEffect(() => {
    setReady(false);
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setBuffered(0);
    setMenu(null);
    setQualityOptions([]);
    setQualityState("auto");
    setRateOptions(HTML5_RATES);
    setAudioOptions([]);
    setSubtitleOptions([]);
    setSelectedAudio(null);
    setSelectedSubtitle(null);
    setYtStarted(false);
    setYtEnded(false);
    qualityAppliedForSource.current = null;

    if (props.kind === "html5") {
      const v = videoRef.current;
      if (!v) return;
      const engine: Engine = {
        play: () => void v.play().catch(() => {}),
        pause: () => v.pause(),
        seek: (t) => (v.currentTime = t),
        setVolume: (val) => (v.volume = val),
        setMuted: (m) => (v.muted = m),
        setRate: (r) => (v.playbackRate = r),
        rates: () => HTML5_RATES,
        qualities: () => [{
          id: "auto",
          label: /\.m3u8(\?|#|$)/i.test(v.currentSrc)
            ? `Auto (adaptive${v.videoHeight ? ` · ${heightLabel(v.videoHeight)}` : ""})`
            : `${heightLabel(v.videoHeight)} (original)`,
        }],
        quality: () => "auto",
        setQuality: () => {},
        audioTracks: () => {
          const tracks = (v as VideoWithAudioTracks).audioTracks;
          if (!tracks) return [];
          return Array.from({ length: tracks.length }, (_, index) => {
            const track = tracks[index];
            return {
              id: String(index),
              label: track.label || track.language || `Audio ${index + 1}`,
            };
          });
        },
        setAudioTrack: (id) => {
          const tracks = (v as VideoWithAudioTracks).audioTracks;
          if (!tracks) return;
          for (let index = 0; index < tracks.length; index += 1) {
            tracks[index].enabled = String(index) === id;
          }
        },
        subtitleTracks: () =>
          Array.from(v.textTracks, (track, index) => ({
            id: String(index),
            label: track.label || track.language || `Caption ${index + 1}`,
          })),
        setSubtitleTrack: (id) => {
          Array.from(v.textTracks).forEach((track, index) => {
            track.mode = id === String(index) ? "showing" : "disabled";
          });
        },
      };
      engineRef.current = engine;

      const onMeta = () => {
        setDuration(v.duration);
        setQualityOptions(engine.qualities());
        setAudioOptions(engine.audioTracks());
        setSubtitleOptions(engine.subtitleTracks());
        const savedRate = preferencesRef.current.playbackRate;
        v.playbackRate = HTML5_RATES.includes(savedRate) ? savedRate : 1;
        setRateState(v.playbackRate);
        setReady(true);
      };
      const onTime = () => setCurrent(v.currentTime);
      const onProgress = () => {
        if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
      };
      const onPlay = () => setPlaying(true);
      const onPause = () => setPlaying(false);
      const onWaiting = () => setWaiting(true);
      const onPlaying = () => {
        setWaiting(false);
        setPlaybackError(null);
      };
      const onVolume = () => {
        setVolumeState(v.volume);
        setMutedState(v.muted);
      };
      const onRate = () => setRateState(v.playbackRate);
      const onError = async () => {
        const mediaError = v.error;
        const src = v.currentSrc || htmlSrc;
        const wasPlaying = !v.paused;
        const resumeTime = Number.isFinite(v.currentTime) ? v.currentTime : 0;
        const decoderLike = isProbablyDecoderError(mediaError);
        const maybeExpiredSignedUrl =
          isPrivateR2VideoUrl(src) && (mediaError?.code === MediaError.MEDIA_ERR_NETWORK || mediaError?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED || mediaError?.code === MediaError.MEDIA_ERR_DECODE);

        if (maybeExpiredSignedUrl && props.refreshRequest && !decoderLike) {
          try {
            resumeAfterRefreshRef.current = { time: resumeTime, shouldPlay: wasPlaying };
            const refreshed = await refreshPlaybackUrl(`media_error_${mediaError?.code ?? "unknown"}`);
            if (refreshed) {
              setFlash("Refreshing video link…");
              return;
            }
          } catch {
            // fall through to visible error
          }
        }

        if (decoderLike) {
          setPlaybackError(
            "This video format is not compatible with this device. Please use a re-encoded H.264/AAC MP4 (Main/Baseline, yuv420p, faststart)."
          );
          return;
        }

        if (mediaError?.code === MediaError.MEDIA_ERR_NETWORK && isPrivateR2VideoUrl(src)) {
          setPlaybackError("The secure video link expired or the network dropped. Please retry.");
          return;
        }

        setPlaybackError("This video could not be played. Please try again.");
      };

      v.addEventListener("loadedmetadata", onMeta);
      v.addEventListener("timeupdate", onTime);
      v.addEventListener("progress", onProgress);
      v.addEventListener("play", onPlay);
      v.addEventListener("pause", onPause);
      v.addEventListener("ended", onPause);
      v.addEventListener("waiting", onWaiting);
      v.addEventListener("playing", onPlaying);
      v.addEventListener("canplay", onPlaying);
      v.addEventListener("volumechange", onVolume);
      v.addEventListener("ratechange", onRate);
      v.addEventListener("error", onError);
      if (v.readyState >= 1) onMeta();
      return () => {
        v.removeEventListener("loadedmetadata", onMeta);
        v.removeEventListener("timeupdate", onTime);
        v.removeEventListener("progress", onProgress);
        v.removeEventListener("play", onPlay);
        v.removeEventListener("pause", onPause);
        v.removeEventListener("ended", onPause);
        v.removeEventListener("waiting", onWaiting);
        v.removeEventListener("playing", onPlaying);
        v.removeEventListener("canplay", onPlaying);
        v.removeEventListener("volumechange", onVolume);
        v.removeEventListener("ratechange", onRate);
        v.removeEventListener("error", onError);
        engineRef.current = null;
      };
    }

    // YouTube: the iframe is driven through the API with YouTube's own UI turned
    // off, and a transparent layer above it keeps clicks from opening youtube.com
    let cancelled = false;
    let player: any = null;
    let poll: ReturnType<typeof setInterval> | undefined;
    const host = ytHostRef.current;
    if (!host) return;
    const mount = document.createElement("div");
    host.appendChild(mount);

    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      player = new YT.Player(mount, {
        videoId: props.youtubeId,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: {
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          playsinline: 1,
          cc_load_policy: 0,
          showinfo: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (cancelled) return;
            const engine: Engine = {
              play: () => player.playVideo(),
              pause: () => player.pauseVideo(),
              seek: (t) => {
                player.seekTo(t, true);
                setCurrent(t);
              },
              setVolume: (val) => {
                player.setVolume(Math.round(val * 100));
                setVolumeState(val);
              },
              setMuted: (m) => {
                m ? player.mute() : player.unMute();
                setMutedState(m);
              },
              setRate: (r) => {
                player.setPlaybackRate(r);
                setRateState(r);
              },
              rates: () => {
                const available: number[] = player.getAvailablePlaybackRates?.() ?? [1];
                return available.filter((r) =>
                  PLAYBACK_RATES.includes(r as PlaybackPreferences["playbackRate"])
                );
              },
              qualities: () => {
                const levels: string[] = player.getAvailableQualityLevels?.() ?? [];
                const list = levels.filter((q) => q !== "auto");
                return [
                  { id: "auto", label: "Auto" },
                  ...list.map((q) => ({ id: q, label: YT_QUALITY_LABELS[q] ?? q })),
                ];
              },
              quality: () => player.getPlaybackQuality?.() ?? "auto",
              // YouTube treats this as a hint and may still adapt to bandwidth
              setQuality: (q) => {
                player.setPlaybackQuality?.(q);
                setQualityState(q);
              },
              audioTracks: () => [],
              setAudioTrack: () => {},
              subtitleTracks: () => {
                try {
                  const tracks = player.getOption?.("captions", "tracklist") ?? [];
                  return tracks.map((track: any, index: number) => ({
                    id: String(index),
                    label: track.languageName || track.languageCode || `Caption ${index + 1}`,
                  }));
                } catch {
                  return [];
                }
              },
              setSubtitleTrack: (id) => {
                player.loadModule?.("captions");
                const track = id === null
                  ? {}
                  : player.getOption?.("captions", "tracklist")?.[Number(id)];
                if (id === null || track) {
                  player.setOption?.("captions", "track", track);
                }
              },
            };
            engineRef.current = engine;
            const rates = engine.rates();
            setRateOptions(rates);
            const savedRate = preferencesRef.current.playbackRate;
            const r = rates.includes(savedRate) ? savedRate : 1;
            player.setPlaybackRate(r);
            setRateState(r);
            setDuration(player.getDuration());
            setVolumeState(player.getVolume() / 100);
            setMutedState(player.isMuted());
            setQualityOptions(engine.qualities());
            setAudioOptions(engine.audioTracks());
            player.loadModule?.("captions");
            window.setTimeout(() => {
              if (!cancelled) setSubtitleOptions(engine.subtitleTracks());
            }, 500);
            setReady(true);
            poll = setInterval(() => {
              setCurrent(player.getCurrentTime?.() ?? 0);
              const d = player.getDuration?.() ?? 0;
              if (d) setDuration(d);
              setBuffered((player.getVideoLoadedFraction?.() ?? 0) * d);
            }, 250);
          },
          onStateChange: (e: any) => {
            const S = YT.PlayerState;
            setPlaying(e.data === S.PLAYING);
            setWaiting(e.data === S.BUFFERING);
            if (e.data === S.PLAYING) {
              setYtStarted(true);
              setYtEnded(false);
            }
            if (e.data === S.ENDED) {
              setYtEnded(true);
              // rewind so pressing play again restarts instead of showing the grid
              player.seekTo(0, true);
              player.pauseVideo();
            }
            if (e.data === S.PLAYING) {
              setQualityOptions(engineRef.current?.qualities() ?? []);
              setSubtitleOptions(engineRef.current?.subtitleTracks() ?? []);
            }
          },
          onPlaybackQualityChange: (e: any) => {
            setQualityState((q) => (q === "auto" ? "auto" : e.data));
          },
          onPlaybackRateChange: (e: any) => setRateState(e.data),
        },
      });
    });

    return () => {
      cancelled = true;
      if (poll) clearInterval(poll);
      try {
        player?.destroy();
      } catch {}
      host.innerHTML = "";
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.kind, sourceKey]);

  useEffect(() => {
    if (!preferencesReady) return;
    const engine = engineRef.current;
    if (!engine) return;
    const availableRates = engine.rates();
    const preferredRate = preferences.playbackRate;
    const nextRate = availableRates.includes(preferredRate) ? preferredRate : 1;
    engine.setRate(nextRate);
    setRateState(nextRate);
  }, [preferencesReady, preferences.playbackRate, sourceKey]);

  useEffect(() => {
    if (!preferencesReady || qualityOptions.length === 0) return;
    const key = `${sourceKey}:${qualityOptions.map((option) => option.id).join(",")}`;
    if (qualityAppliedForSource.current === key) return;
    qualityAppliedForSource.current = key;
    const preferred = qualityOptions.find(
      (option) =>
        option.id !== "auto" &&
        qualityPreference(option) === preferences.preferredQuality
    );
    const selected = preferences.preferredQuality === "auto" ? undefined : preferred;
    const qualityId = selected?.id ?? "auto";
    engineRef.current?.setQuality(qualityId);
    setQualityState(qualityId);
  }, [preferencesReady, preferences.preferredQuality, qualityOptions, sourceKey]);

  // ---- actions -------------------------------------------------------------

  const showFlash = (text: string) => {
    setFlash(text);
    setTimeout(() => setFlash((f) => (f === text ? null : f)), 600);
  };

  const togglePlay = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    if (playing) e.pause();
    else e.play();
  }, [playing]);

  const seekBy = useCallback(
    (delta: number) => {
      const e = engineRef.current;
      if (!e || !duration) return;
      e.seek(Math.min(Math.max(current + delta, 0), duration));
      showFlash(delta > 0 ? `+${delta}s` : `${delta}s`);
    },
    [current, duration]
  );

  const changeVolume = useCallback(
    (v: number) => {
      const e = engineRef.current;
      if (!e) return;
      const val = Math.min(Math.max(v, 0), 1);
      e.setVolume(val);
      if (muted && val > 0) e.setMuted(false);
    },
    [muted]
  );

  const toggleMute = useCallback(() => {
    engineRef.current?.setMuted(!muted);
  }, [muted]);

  const changeRate = (r: number) => {
    engineRef.current?.setRate(r);
    persistPreferences({ ...preferencesRef.current, playbackRate: r as PlaybackPreferences["playbackRate"] });
    setMenu(null);
    showFlash(`${r}x`);
  };

  const changeQuality = (q: string) => {
    engineRef.current?.setQuality(q);
    const selected = qualityOptions.find((option) => option.id === q);
    setQualityState(q);
    persistPreferences({
      ...preferencesRef.current,
      preferredQuality: qualityPreference(selected),
    });
    setMenu(null);
  };

  const toggleAutoQuality = () => {
    if (quality !== "auto") {
      engineRef.current?.setQuality("auto");
      setQualityState("auto");
      persistPreferences({
        ...preferencesRef.current,
        preferredQuality: "auto",
      });
      return;
    }
    const manual = qualityOptions.find((option) => option.id !== "auto");
    if (!manual) return;
    engineRef.current?.setQuality(manual.id);
    setQualityState(manual.id);
    persistPreferences({
      ...preferencesRef.current,
      preferredQuality: qualityPreference(manual),
    });
  };

  const changeAudio = (id: string) => {
    engineRef.current?.setAudioTrack(id);
    setSelectedAudio(id);
    setMenu(null);
  };

  const changeSubtitle = (id: string | null) => {
    engineRef.current?.setSubtitleTrack(id);
    setSelectedSubtitle(id);
    setMenu(null);
  };

  const togglePreferenceSync = () => {
    persistPreferences(
      {
        ...preferencesRef.current,
        syncAcrossDevices: !preferencesRef.current.syncAcrossDevices,
      },
      true
    );
  };

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current as any;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (el.requestFullscreen) {
      void el.requestFullscreen();
    } else if (videoRef.current && (videoRef.current as any).webkitEnterFullscreen) {
      // iOS Safari only fullscreens the <video> itself
      (videoRef.current as any).webkitEnterFullscreen();
    }
  }, []);

  const togglePip = async () => {
    const v = videoRef.current as any;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {}
  };

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // controls fade out while playing and come back on any pointer movement
  const poke = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_MS);
  }, []);

  useEffect(() => {
    if (!playing) {
      setControlsVisible(true);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    } else {
      poke();
    }
  }, [playing, poke]);

  useEffect(() => () => hideTimer.current && clearTimeout(hideTimer.current), []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" && e.key !== " " && e.key !== "k") return;
    switch (e.key) {
      case " ":
      case "k":
        e.preventDefault();
        togglePlay();
        break;
      case "ArrowRight":
      case "l":
        e.preventDefault();
        seekBy(e.key === "l" ? SKIP_SECONDS : 5);
        break;
      case "ArrowLeft":
      case "j":
        e.preventDefault();
        seekBy(e.key === "j" ? -SKIP_SECONDS : -5);
        break;
      case "ArrowUp":
        e.preventDefault();
        changeVolume(volume + 0.1);
        break;
      case "ArrowDown":
        e.preventDefault();
        changeVolume(volume - 0.1);
        break;
      case "m":
        toggleMute();
        break;
      case "f":
        toggleFullscreen();
        break;
      case "Escape":
        setMenu(null);
        break;
      default:
        return;
    }
    poke();
  };

  const progress = duration ? (current / duration) * 100 : 0;
  const bufferedPct = duration ? (buffered / duration) * 100 : 0;
  const effectiveVolume = muted ? 0 : volume;
  const qualityLabel =
    qualityOptions.find((q) => q.id === quality)?.label ?? qualityOptions[0]?.label ?? "Auto";
  const showControls = controlsVisible || !playing || menu !== null;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseMove={poke}
      onTouchStart={poke}
      onMouseLeave={() => playing && setControlsVisible(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`group absolute inset-0 bg-black select-none outline-none overflow-hidden ${
        showControls ? "" : "cursor-none"
      }`}
      aria-label={props.title ? `Video player: ${props.title}` : "Video player"}
    >
      {props.kind === "html5" ? (
        <video
          ref={videoRef}
          src={htmlSrc}
          playsInline
          preload="metadata"
          controlsList="nodownload"
          className="absolute inset-0 w-full h-full object-contain"
          onLoadedMetadata={() => {
            const resume = resumeAfterRefreshRef.current;
            const v = videoRef.current;
            if (!resume || !v) return;
            resumeAfterRefreshRef.current = null;
            try {
              if (Number.isFinite(resume.time) && resume.time > 0) {
                v.currentTime = Math.min(resume.time, Math.max(0, v.duration - 1));
              }
              if (resume.shouldPlay) void v.play().catch(() => {});
            } catch {
              // ignore seek restore failures
            }
          }}
        />
      ) : (
        <>
          {/* the iframe is 3x taller than the frame and centred: the 16:9 video
              stays the same size in the middle, while YouTube's title bar,
              channel avatar, "Watch on YouTube" logo and pause "More videos"
              strip sit in the letterbox above/below and get clipped */}
          <div
            ref={ytHostRef}
            className="pointer-events-none absolute inset-x-0 top-[-100%] h-[300%] [&>iframe]:w-full [&>iframe]:h-full"
          />
          {(!ytStarted || ytEnded) && (
            <div className="pointer-events-none absolute inset-0 bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://i.ytimg.com/vi/${props.youtubeId}/hqdefault.jpg`}
                alt=""
                className="w-full h-full object-cover opacity-80"
              />
            </div>
          )}
        </>
      )}

      {/* click layer: play/pause on click, fullscreen on double-click; also stops
          clicks from reaching the YouTube iframe */}
      <div
        className="absolute inset-0"
        onClick={() => {
          if (menu) setMenu(null);
          else togglePlay();
        }}
        onDoubleClick={toggleFullscreen}
      />

      {/* center indicators */}
      {(!ready || waiting || refreshingUrl) && !playbackError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border-4 border-white/30 border-t-white animate-spin" />
        </div>
      )}
      {playbackError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 px-4">
          <div className="max-w-lg rounded-2xl bg-black/70 p-5 text-center text-white ring-1 ring-white/10">
            <p className="text-sm font-Poppins leading-relaxed">{playbackError}</p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium hover:bg-brand-700"
                onClick={() => {
                  setPlaybackError(null);
                  const v = videoRef.current;
                  if (v) {
                    const src = v.currentSrc || htmlSrc;
                    if (isPrivateR2VideoUrl(src) && props.kind === "html5" && props.refreshRequest) {
                      void refreshPlaybackUrl("manual_retry").catch(() => {
                        v.load();
                        void v.play().catch(() => {});
                      });
                      return;
                    }
                    v.load();
                    void v.play().catch(() => {});
                  }
                }}
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      )}
      {ready && !playing && !waiting && (
        <button
          onClick={togglePlay}
          aria-label="Play"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-brand-600/90 hover:bg-brand-600 text-white flex items-center justify-center shadow-xl transition-transform hover:scale-105"
        >
          <FiPlay size={32} className="ml-1" />
        </button>
      )}
      {flash && (
        <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-black/70 text-white text-sm font-Poppins">
          {flash}
        </div>
      )}

      {/* settings menu */}
      {menu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Video settings"
          className="fixed inset-x-0 bottom-0 z-30 w-full max-h-[72dvh] overflow-y-auto rounded-t-2xl bg-black/95 text-white text-sm font-Poppins shadow-2xl py-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:absolute sm:inset-x-auto sm:right-3 sm:bottom-16 sm:w-72 sm:max-h-[70%] sm:rounded-xl"
          onClick={(e) => e.stopPropagation()}
        >
          {menu === "main" && (
            <>
              <MenuRow label="Playback speed" value={rateLabel(rate)} onClick={() => setMenu("speed")} />
              <MenuRow label="Quality" value={qualityLabel} onClick={() => setMenu("quality")} />
              <MenuToggle
                label="Auto quality"
                value={quality === "auto"}
                disabled={!qualityOptions.some((option) => option.id !== "auto")}
                onClick={toggleAutoQuality}
              />
              <MenuRow
                label="Audio settings"
                value={selectedAudio ? audioOptions.find((option) => option.id === selectedAudio)?.label ?? "Track" : muted ? "Muted" : "Default"}
                onClick={() => setMenu("audio")}
              />
              <MenuRow
                label="Subtitles / captions"
                value={selectedSubtitle ? subtitleOptions.find((option) => option.id === selectedSubtitle)?.label ?? "On" : "Off"}
                onClick={() => setMenu("subtitles")}
              />
              <MenuRow
                label="Playback preferences"
                value={preferences.syncAcrossDevices ? "Account sync" : "This device"}
                onClick={() => setMenu("preferences")}
              />
            </>
          )}
          {menu === "speed" && (
            <>
              <MenuHeader title="Playback speed" onBack={() => setMenu("main")} />
              {rateOptions.map((r) => (
                <MenuOption key={r} active={r === rate} label={rateLabel(r)} onClick={() => changeRate(r)} />
              ))}
            </>
          )}
          {menu === "quality" && (
            <>
              <MenuHeader title="Quality" onBack={() => setMenu("main")} />
              {qualityOptions.map((q) => (
                <MenuOption
                  key={q.id}
                  active={q.id === quality}
                  label={q.label}
                  onClick={() => changeQuality(q.id)}
                />
              ))}
            </>
          )}
          {menu === "audio" && (
            <>
              <MenuHeader title="Audio settings" onBack={() => setMenu("main")} />
              <div className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span>Volume</span>
                  <button
                    type="button"
                    className="rounded px-2 py-1 hover:bg-white/10"
                    onClick={() => engineRef.current?.setMuted(!muted)}
                  >
                    {muted ? "Unmute" : "Mute"}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={effectiveVolume}
                  onChange={(event) => changeVolume(Number(event.target.value))}
                  aria-label="Audio volume"
                  className="mt-3 w-full accent-white"
                />
              </div>
              {audioOptions.length ? audioOptions.map((option) => (
                <MenuOption
                  key={option.id}
                  active={option.id === selectedAudio}
                  label={option.label}
                  onClick={() => changeAudio(option.id)}
                />
              )) : <MenuMessage>No alternate audio tracks are available for this video.</MenuMessage>}
            </>
          )}
          {menu === "subtitles" && (
            <>
              <MenuHeader title="Subtitles / captions" onBack={() => setMenu("main")} />
              <MenuOption
                active={selectedSubtitle === null}
                label="Off"
                onClick={() => changeSubtitle(null)}
              />
              {subtitleOptions.length ? subtitleOptions.map((option) => (
                <MenuOption
                  key={option.id}
                  active={option.id === selectedSubtitle}
                  label={option.label}
                  onClick={() => changeSubtitle(option.id)}
                />
              )) : <MenuMessage>No subtitles or captions are available for this video.</MenuMessage>}
            </>
          )}
          {menu === "preferences" && (
            <>
              <MenuHeader title="Playback preferences" onBack={() => setMenu("main")} />
              <MenuToggle
                label="Sync across devices"
                value={preferences.syncAcrossDevices}
                onClick={togglePreferenceSync}
              />
              <MenuMessage>{preferencesStatus}</MenuMessage>
            </>
          )}
        </div>
      )}

      {/* bottom control bar */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-10 px-3 pb-2 transition-opacity duration-200 ${
          showControls ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* seek bar */}
        <div className="relative h-4 flex items-center group/seek">
          <div className="absolute inset-x-0 h-1 group-hover/seek:h-1.5 transition-all rounded-full bg-white/25 overflow-hidden">
            <div className="absolute inset-y-0 left-0 bg-white/40" style={{ width: `${bufferedPct}%` }} />
            <div className="absolute inset-y-0 left-0 bg-brand-500" style={{ width: `${progress}%` }} />
          </div>
          <div
            className="pointer-events-none absolute w-3 h-3 rounded-full bg-brand-500 shadow -translate-x-1/2 scale-0 group-hover/seek:scale-100 transition-transform"
            style={{ left: `${progress}%` }}
          />
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={current}
            onChange={(e) => {
              const t = Number(e.target.value);
              setCurrent(t);
              engineRef.current?.seek(t);
            }}
            aria-label="Seek"
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>

        <div className="flex items-center gap-1 sm:gap-2 text-white">
          <CtrlButton label={playing ? "Pause (k)" : "Play (k)"} onClick={togglePlay}>
            {playing ? <FiPause size={20} /> : <FiPlay size={20} />}
          </CtrlButton>
          <CtrlButton label={`Back ${SKIP_SECONDS}s (j)`} onClick={() => seekBy(-SKIP_SECONDS)}>
            <FiRotateCcw size={18} />
          </CtrlButton>
          <CtrlButton label={`Forward ${SKIP_SECONDS}s (l)`} onClick={() => seekBy(SKIP_SECONDS)}>
            <FiRotateCw size={18} />
          </CtrlButton>

          <div className="flex items-center group/vol">
            <CtrlButton label={muted ? "Unmute (m)" : "Mute (m)"} onClick={toggleMute}>
              {effectiveVolume === 0 ? <FiVolumeX size={19} /> : <FiVolume2 size={19} />}
            </CtrlButton>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={effectiveVolume}
              onChange={(e) => changeVolume(Number(e.target.value))}
              aria-label="Volume"
              className="w-0 group-hover/vol:w-20 focus:w-20 transition-all duration-200 accent-white cursor-pointer hidden sm:block"
            />
          </div>

          <span className="ml-1 text-xs sm:text-[13px] font-Poppins tabular-nums text-white/90 whitespace-nowrap">
            {formatTime(current)} / {formatTime(duration)}
          </span>

          <div className="flex-1" />

          <CtrlButton label="Settings" onClick={() => setMenu(menu ? null : "main")}>
            <FiSettings size={18} className={`transition-transform ${menu ? "rotate-45" : ""}`} />
          </CtrlButton>
          {props.kind === "html5" &&
            typeof document !== "undefined" &&
            (document as any).pictureInPictureEnabled && (
              <CtrlButton label="Picture in picture" onClick={togglePip}>
                <MdPictureInPictureAlt size={18} />
              </CtrlButton>
            )}
          <CtrlButton label={fullscreen ? "Exit full screen (f)" : "Full screen (f)"} onClick={toggleFullscreen}>
            {fullscreen ? <FiMinimize size={18} /> : <FiMaximize size={18} />}
          </CtrlButton>
        </div>
      </div>
    </div>
  );
};

const CtrlButton: FC<{ label: string; onClick: () => void; children: React.ReactNode }> = ({
  label,
  onClick,
  children,
}) => (
  <button
    onClick={onClick}
    aria-label={label}
    title={label}
    className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/15 transition-colors"
  >
    {children}
  </button>
);

const MenuRow: FC<{ label: string; value: string; onClick: () => void }> = ({ label, value, onClick }) => (
  <button onClick={onClick} className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10">
    <span>{label}</span>
    <span className="flex items-center gap-1 text-white/70">
      {value} <FiChevronRight size={14} />
    </span>
  </button>
);

const MenuHeader: FC<{ title: string; onBack: () => void }> = ({ title, onBack }) => (
  <button
    onClick={onBack}
    className="w-full flex items-center gap-2 px-3 py-2.5 mb-1 border-b border-white/10 font-medium hover:bg-white/10"
  >
    <FiChevronLeft size={16} /> {title}
  </button>
);

const MenuOption: FC<{ label: string; active: boolean; onClick: () => void }> = ({ label, active, onClick }) => (
  <button onClick={onClick} className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/10">
    <span className="w-4">{active && <FiCheck size={15} />}</span>
    <span>{label}</span>
  </button>
);

const MenuToggle: FC<{
  label: string;
  value: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ label, value, disabled = false, onClick }) => (
  <button
    type="button"
    aria-pressed={value}
    disabled={disabled}
    onClick={onClick}
    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/10 disabled:opacity-50"
  >
    <span>{label}</span>
    <span className="text-xs text-white/70">{disabled ? "Auto only" : value ? "On" : "Off"}</span>
  </button>
);

const MenuMessage: FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="px-4 py-3 text-xs leading-relaxed text-white/60">{children}</p>
);

export default VideoPlayer;
