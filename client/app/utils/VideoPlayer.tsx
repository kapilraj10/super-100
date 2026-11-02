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

type Props =
  | { kind: "html5"; src: string; title?: string }
  | { kind: "youtube"; youtubeId: string; title?: string };

// browsers play files from 0.0625x to 16x; YouTube only allows what it reports
const HTML5_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 5];
const RATE_KEY = "super100:playbackRate";
const SKIP_SECONDS = 10;
const HIDE_CONTROLS_MS = 2500;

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

const readSavedRate = () => {
  try {
    const r = Number(localStorage.getItem(RATE_KEY));
    return r > 0 ? r : 1;
  } catch {
    return 1;
  }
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
  const [qualityOptions, setQualityOptions] = useState<{ id: string; label: string }[]>([]);
  const [rateOptions, setRateOptions] = useState<number[]>(HTML5_RATES);
  const [menu, setMenu] = useState<null | "main" | "speed" | "quality">(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  // YouTube shows its own thumbnail + red play button before the first play
  // and a related-videos grid at the end — keep our own cover over both
  const [ytStarted, setYtStarted] = useState(false);
  const [ytEnded, setYtEnded] = useState(false);

  const sourceKey = props.kind === "html5" ? props.src : props.youtubeId;

  // ---- engines -------------------------------------------------------------

  useEffect(() => {
    setReady(false);
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setBuffered(0);
    setMenu(null);
    setYtStarted(false);
    setYtEnded(false);
    const savedRate = readSavedRate();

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
        // a single uploaded file has one rendition; show what it actually is
        qualities: () => [{ id: "auto", label: `${heightLabel(v.videoHeight)} (original)` }],
        quality: () => "auto",
        setQuality: () => {},
      };
      engineRef.current = engine;

      const onMeta = () => {
        setDuration(v.duration);
        setQualityOptions(engine.qualities());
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
      const onPlaying = () => setWaiting(false);
      const onVolume = () => {
        setVolumeState(v.volume);
        setMutedState(v.muted);
      };
      const onRate = () => setRateState(v.playbackRate);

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
              rates: () => player.getAvailablePlaybackRates?.() ?? [1],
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
            };
            engineRef.current = engine;
            const rates = engine.rates();
            setRateOptions(rates);
            const r = rates.includes(savedRate) ? savedRate : 1;
            player.setPlaybackRate(r);
            setRateState(r);
            setDuration(player.getDuration());
            setVolumeState(player.getVolume() / 100);
            setMutedState(player.isMuted());
            setQualityOptions(engine.qualities());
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
            if (e.data === S.PLAYING) setQualityOptions(engineRef.current?.qualities() ?? []);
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
    try {
      localStorage.setItem(RATE_KEY, String(r));
    } catch {}
    setMenu(null);
    showFlash(`${r}x`);
  };

  const changeQuality = (q: string) => {
    engineRef.current?.setQuality(q);
    setMenu(null);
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
          src={props.src}
          playsInline
          preload="metadata"
          controlsList="nodownload"
          className="absolute inset-0 w-full h-full object-contain"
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
      {(!ready || waiting) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border-4 border-white/30 border-t-white animate-spin" />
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
          className="absolute right-3 bottom-16 z-20 w-56 max-h-[70%] overflow-y-auto rounded-xl bg-black/90 text-white text-sm font-Poppins shadow-2xl py-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {menu === "main" && (
            <>
              <MenuRow label="Playback speed" value={rateLabel(rate)} onClick={() => setMenu("speed")} />
              <MenuRow label="Quality" value={qualityLabel} onClick={() => setMenu("quality")} />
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

          {/* quick speed chip */}
          <button
            onClick={() => setMenu(menu === "speed" ? null : "speed")}
            className="px-2 h-7 rounded-md text-xs font-Poppins font-semibold bg-white/15 hover:bg-white/25"
            aria-label="Playback speed"
            title="Playback speed"
          >
            {rate}x
          </button>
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

export default VideoPlayer;
