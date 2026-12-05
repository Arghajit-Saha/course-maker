import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { formatTimestamp } from "../../lib/format";
import {
  ExitFullscreenIcon,
  ExternalIcon,
  ForwardIcon,
  FullscreenIcon,
  LoopIcon,
  PauseIcon,
  PlayIcon,
  RewindIcon,
  VolumeIcon,
  VolumeMuteIcon,
} from "../Icons";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        config: Record<string, unknown>
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  getPlayerState: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  getVideoLoadedFraction: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates: () => number[];
  loadModule?: (moduleName: string) => void;
  unloadModule?: (moduleName: string) => void;
  destroy: () => void;
}

export interface YouTubePlayerHandle {
  getCurrentTime: () => number;
  seekTo: (seconds: number) => void;
}

interface YouTubePlayerProps {
  videoId: string;
  isEmbeddable: boolean;
  startSeconds: number;
  nextLesson: { title: string; position: number } | null;
  onProgress: (
    currentSec: number,
    durationSec: number,
    forceSave: boolean
  ) => void;
  onEnded: () => void;
  onPlayNext: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const STORAGE_SPEED_KEY = "coursetube_playback_rate";
const STORAGE_VOL_KEY = "coursetube_volume";

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    document.head.appendChild(script);
  });

  return ytApiPromise;
}

export const YouTubePlayer = forwardRef<
  YouTubePlayerHandle,
  YouTubePlayerProps
>(function YouTubePlayer(
  {
    videoId,
    isEmbeddable,
    startSeconds,
    nextLesson,
    onProgress,
    onEnded,
    onPlayNext,
  },
  ref
) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const iframeHostRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const uiTickRef = useRef<number | null>(null);
  const progressTickRef = useRef<number | null>(null);
  const hudTimeoutRef = useRef<number | null>(null);

  const callbacksRef = useRef({ onProgress, onEnded });
  callbacksRef.current = { onProgress, onEnded };

  const [ready, setReady] = useState(false);
  const [embedError, setEmbedError] = useState(!isEmbeddable);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [hasEnded, setHasEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(Math.floor(startSeconds));
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);

  const [volume, setVolumeState] = useState<number>(() => {
    const saved = Number(localStorage.getItem(STORAGE_VOL_KEY));
    return Number.isFinite(saved) && saved >= 0 && saved <= 100 ? saved : 100;
  });
  const [isMuted, setIsMuted] = useState(false);

  const [playbackRate, setPlaybackRateState] = useState<number>(() => {
    const saved = Number(localStorage.getItem(STORAGE_SPEED_KEY));
    return SPEED_OPTIONS.includes(saved) ? saved : 1;
  });
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [availablePlaybackRates, setAvailablePlaybackRates] =
    useState<number[]>(SPEED_OPTIONS);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const loopRef = useRef<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  });
  loopRef.current = { a: loopA, b: loopB };

  const [isScrubbing, setIsScrubbing] = useState(false);
  const isScrubbingRef = useRef(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [hudBadge, setHudBadge] = useState<string | null>(null);

  useEffect(() => {
    if (!speedMenuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !speedMenuRef.current?.contains(event.target)
      ) {
        setSpeedMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSpeedMenuOpen(false);
        wrapperRef.current
          ?.querySelector<HTMLButtonElement>(".player-speed-trigger")
          ?.focus();
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [speedMenuOpen]);

  const flashHud = useCallback((label: string) => {
    setHudBadge(label);
    if (hudTimeoutRef.current !== null) {
      window.clearTimeout(hudTimeoutRef.current);
    }
    hudTimeoutRef.current = window.setTimeout(() => {
      setHudBadge(null);
    }, 900);
  }, []);

  const stopTimers = useCallback(() => {
    if (uiTickRef.current !== null) {
      window.clearInterval(uiTickRef.current);
      uiTickRef.current = null;
    }
    if (progressTickRef.current !== null) {
      window.clearInterval(progressTickRef.current);
      progressTickRef.current = null;
    }
  }, []);

  const startTimers = useCallback(() => {
    stopTimers();
    uiTickRef.current = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const cur = p.getCurrentTime() || 0;
      const dur = p.getDuration() || 0;
      const frac = p.getVideoLoadedFraction ? p.getVideoLoadedFraction() : 0;

      if (!isScrubbingRef.current) {
        setCurrentTime(cur);
      }
      if (dur > 0) setDuration(dur);
      setBuffered(Math.min(1, Math.max(0, frac)));

      const { a, b } = loopRef.current;
      if (a !== null && b !== null && cur >= b) {
        p.seekTo(a, true);
        setCurrentTime(a);
      }
    }, 250);

    progressTickRef.current = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      callbacksRef.current.onProgress(
        Math.floor(p.getCurrentTime() || 0),
        Math.floor(p.getDuration() || 0),
        false
      );
    }, 3000);
  }, [stopTimers]);

  const seekToTime = useCallback(
    (seconds: number) => {
      const p = playerRef.current;
      if (!p) return;
      const dur = p.getDuration() || duration;
      const clamped = Math.max(0, dur > 0 ? Math.min(dur, seconds) : seconds);
      p.seekTo(clamped, true);
      setCurrentTime(clamped);
    },
    [duration]
  );

  useImperativeHandle(ref, () => ({
    getCurrentTime: () => {
      try {
        return Math.floor(playerRef.current?.getCurrentTime() ?? 0);
      } catch {
        return 0;
      }
    },
    seekTo: (seconds: number) => {
      seekToTime(seconds);
    },
  }));

  const togglePlay = useCallback(() => {
    const p = playerRef.current;
    if (!p || !ready) return;
    const state = p.getPlayerState();
    if (state === window.YT?.PlayerState.PLAYING) {
      p.pauseVideo();
      flashHud("PAUSED");
    } else {
      p.playVideo();
      flashHud("PLAYING");
    }
  }, [ready, flashHud]);

  const replay = useCallback(() => {
    const player = playerRef.current;
    if (!player || !ready) return;
    setHasEnded(false);
    player.seekTo(0, true);
    player.playVideo();
  }, [ready]);

  const skipBy = useCallback(
    (delta: number) => {
      const p = playerRef.current;
      if (!p || !ready) return;
      const cur = p.getCurrentTime() || 0;
      seekToTime(cur + delta);
      flashHud((delta > 0 ? "+" : "") + delta + "S");
    },
    [ready, seekToTime, flashHud]
  );

  const applyVolume = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
      setVolumeState(clamped);
      localStorage.setItem(STORAGE_VOL_KEY, String(clamped));
      const p = playerRef.current;
      if (!p || !ready) return;
      p.setVolume(clamped);
      if (clamped === 0) {
        p.mute();
        setIsMuted(true);
      } else {
        p.unMute();
        setIsMuted(false);
      }
    },
    [ready]
  );

  const toggleMute = useCallback(() => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (isMuted || volume === 0) {
      const restore = volume === 0 ? 70 : volume;
      p.unMute();
      p.setVolume(restore);
      setVolumeState(restore);
      setIsMuted(false);
      flashHud("UNMUTED");
    } else {
      p.mute();
      setIsMuted(true);
      flashHud("MUTED");
    }
  }, [ready, isMuted, volume, flashHud]);

  const applySpeed = useCallback(
    (rate: number) => {
      if (!availablePlaybackRates.includes(rate)) return;
      setPlaybackRateState(rate);
      localStorage.setItem(STORAGE_SPEED_KEY, String(rate));
      setSpeedMenuOpen(false);
      const p = playerRef.current;
      if (p && ready) {
        p.setPlaybackRate(rate);
      }
      flashHud(rate + "X");
    },
    [ready, availablePlaybackRates, flashHud]
  );

  const toggleCaptions = useCallback(() => {
    const p = playerRef.current;
    if (!p || !ready) return;
    try {
      if (captionsOn) {
        p.unloadModule?.("captions");
        setCaptionsOn(false);
        flashHud("CC OFF");
      } else {
        p.loadModule?.("captions");
        setCaptionsOn(true);
        flashHud("CC ON");
      }
    } catch {
      // captions module not supported on this video
    }
  }, [ready, captionsOn, flashHud]);

  const cycleLoop = useCallback(() => {
    const p = playerRef.current;
    if (!p || !ready) return;
    const now = Math.floor(p.getCurrentTime() || 0);
    if (loopA === null) {
      setLoopA(now);
      setLoopB(null);
      flashHud("LOOP A @ " + formatTimestamp(now));
    } else if (loopB === null) {
      if (now <= loopA + 1) {
        setLoopA(null);
        flashHud("LOOP CLEARED");
      } else {
        setLoopB(now);
        p.seekTo(loopA, true);
        flashHud(
          "LOOP " + formatTimestamp(loopA) + " - " + formatTimestamp(now)
        );
      }
    } else {
      setLoopA(null);
      setLoopB(null);
      flashHud("LOOP OFF");
    }
  }, [ready, loopA, loopB, flashHud]);

  const toggleFullscreen = useCallback(async () => {
    if (!wrapperRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await wrapperRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // fullscreen blocked by browser
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    setEmbedError(!isEmbeddable);
    setLoopA(null);
    setLoopB(null);
    setHasEnded(false);
    setCurrentTime(Math.floor(startSeconds));
    setBuffered(0);

    if (!isEmbeddable) {
      stopTimers();
      setIsPlaying(false);
      setIsBuffering(false);
      return;
    }

    let cancelled = false;
    setIsBuffering(true);

    loadYouTubeIframeAPI().then(() => {
      if (cancelled || !iframeHostRef.current || !window.YT?.Player) return;

      if (playerRef.current) {
        if (loadedVideoIdRef.current !== videoId) {
          loadedVideoIdRef.current = videoId;
          playerRef.current.loadVideoById({
            videoId,
            startSeconds: Math.floor(startSeconds),
          });
          playerRef.current.setPlaybackRate(playbackRate);
        }
        return;
      }

      loadedVideoIdRef.current = videoId;
      playerRef.current = new window.YT.Player(iframeHostRef.current, {
        host: "https://www.youtube-nocookie.com",
        videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          enablejsapi: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1,
          origin: window.location.origin,
          start: Math.floor(startSeconds),
        },
        events: {
          onReady: (event: { target: YTPlayerInstance }) => {
            if (cancelled) return;
            const p = event.target;
            setReady(true);
            setIsBuffering(false);
            setDuration(p.getDuration() || 0);
            let selectedRate = playbackRate;
            const supportedRates = p.getAvailablePlaybackRates();
            if (supportedRates.length > 0) {
              setAvailablePlaybackRates(supportedRates);
              if (!supportedRates.includes(playbackRate)) {
                selectedRate = supportedRates.includes(1)
                  ? 1
                  : supportedRates[0];
                setPlaybackRateState(selectedRate);
                localStorage.setItem(STORAGE_SPEED_KEY, String(selectedRate));
              }
            }
            p.setVolume(volume);
            p.setPlaybackRate(selectedRate);
          },
          onStateChange: (event: { data: number }) => {
            const state = event.data;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;

            if (state === YTState.PLAYING) {
              setHasEnded(false);
              setIsPlaying(true);
              setIsBuffering(false);
              const p = playerRef.current;
              if (p) {
                const dur = p.getDuration() || 0;
                if (dur > 0) setDuration(dur);
                const supportedRates = p.getAvailablePlaybackRates();
                if (supportedRates.length > 0) {
                  setAvailablePlaybackRates(supportedRates);
                }
              }
              startTimers();
            } else if (state === YTState.PAUSED) {
              setIsPlaying(false);
              setIsBuffering(false);
              stopTimers();
              const p = playerRef.current;
              if (p) {
                const cur = Math.floor(p.getCurrentTime() || 0);
                setCurrentTime(cur);
                callbacksRef.current.onProgress(
                  cur,
                  Math.floor(p.getDuration() || 0),
                  true
                );
              }
            } else if (state === YTState.BUFFERING) {
              setIsBuffering(true);
            } else if (state === YTState.ENDED) {
              setIsPlaying(false);
              setIsBuffering(false);
              setHasEnded(true);
              stopTimers();
              callbacksRef.current.onEnded();
            }
          },
          onError: (event: { data: number }) => {
            stopTimers();
            setIsBuffering(false);
            setIsPlaying(false);
            if ([100, 101, 150].includes(event.data)) {
              setEmbedError(true);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [videoId, isEmbeddable]);

  useEffect(() => {
    return () => {
      stopTimers();
      if (hudTimeoutRef.current !== null) {
        window.clearTimeout(hudTimeoutRef.current);
      }
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore cleanup error
      }
      playerRef.current = null;
      loadedVideoIdRef.current = null;
    };
  }, [stopTimers]);

  useEffect(() => {
    if (embedError) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === "Space" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "j" || e.key === "J") {
        e.preventDefault();
        skipBy(-10);
      } else if (e.key === "l" || e.key === "L") {
        e.preventDefault();
        skipBy(10);
      } else if (!e.shiftKey && e.key === "ArrowLeft") {
        e.preventDefault();
        skipBy(-5);
      } else if (!e.shiftKey && e.key === "ArrowRight") {
        e.preventDefault();
        skipBy(5);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        applyVolume(volume + 10);
        flashHud("VOL " + Math.min(100, volume + 10) + "%");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        applyVolume(volume - 10);
        flashHud("VOL " + Math.max(0, volume - 10) + "%");
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        toggleCaptions();
      } else if (e.key === ">") {
        e.preventDefault();
        const idx = availablePlaybackRates.indexOf(playbackRate);
        if (idx >= 0 && idx < availablePlaybackRates.length - 1) {
          applySpeed(availablePlaybackRates[idx + 1]);
        }
      } else if (e.key === "<") {
        e.preventDefault();
        const idx = availablePlaybackRates.indexOf(playbackRate);
        if (idx > 0) {
          applySpeed(availablePlaybackRates[idx - 1]);
        }
      } else if (/^[0-9]$/.test(e.key) && duration > 0) {
        e.preventDefault();
        const pct = Number(e.key) / 10;
        seekToTime(duration * pct);
        flashHud(Number(e.key) * 10 + "%");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    embedError,
    togglePlay,
    skipBy,
    applyVolume,
    volume,
    toggleMute,
    toggleFullscreen,
    toggleCaptions,
    playbackRate,
    availablePlaybackRates,
    applySpeed,
    duration,
    seekToTime,
    flashHud,
  ]);

  const calcTimeFromClientX = (clientX: number) => {
    const bar = timelineRef.current;
    if (!bar || duration <= 0) return { time: 0, pct: 0 };
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { time: pct * duration, pct: pct * 100 };
  };

  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    const { time } = calcTimeFromClientX(e.clientX);
    setCurrentTime(time);
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { time, pct } = calcTimeFromClientX(e.clientX);
    setHoverTime(time);
    setHoverPct(pct);
    if (isScrubbingRef.current) {
      setCurrentTime(time);
    }
  };

  const handleTimelinePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    const { time } = calcTimeFromClientX(e.clientX);
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    seekToTime(time);
  };

  if (embedError) {
    return (
      <div className="aspect-video w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col items-center justify-center p-6 text-center">
        <p className="font-sans text-xs uppercase tracking-[0.14em] text-[var(--accent)] mb-2">
          Playback Notice
        </p>
        <h3 className="font-serif-display text-lg font-medium text-[var(--text-primary)] mb-1">
          Embedding Disabled by Creator
        </h3>
        <p className="text-xs text-[var(--text-muted)] max-w-md mb-5">
          This lesson cannot play inside an embedded player. Watch it on YouTube and mark it complete here to keep your progress synced.
        </p>
        <a
          href={"https://www.youtube.com/watch?v=" + videoId}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-md bg-[var(--strong-bg)] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--strong-fg)] hover:bg-[var(--strong-hover)]"
        >
          Watch on YouTube
          <ExternalIcon className="h-3.5 w-3.5" />
        </a>
      </div>
    );
  }

  const playedPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = Math.min(100, buffered * 100);
  const loopAPct =
    loopA !== null && duration > 0 ? (loopA / duration) * 100 : null;
  const loopBPct =
    loopB !== null && duration > 0 ? (loopB / duration) * 100 : null;

  return (
    <div
      ref={wrapperRef}
      className={
        "youtube-player-shell select-none flex flex-col overflow-hidden " +
        (isFullscreen
          ? "h-screen w-screen rounded-none"
          : "mx-auto w-full max-w-[1080px] rounded-lg")
      }
    >
      <div
        className={
          "relative w-full bg-[#0D0C0B] overflow-hidden " +
          (isFullscreen ? "flex-1" : "aspect-video")
        }
      >
        <div ref={iframeHostRef} className="h-full w-full pointer-events-none" />

        <div
          onClick={togglePlay}
          onDoubleClick={toggleFullscreen}
          className={
            "youtube-player-overlay absolute inset-0 z-10 flex items-center justify-center " +
            (hasEnded ? "pointer-events-none" : "cursor-pointer")
          }
        >
          {!isPlaying && ready && !isBuffering && (
            <button
              type="button"
              aria-label="Play video"
              onClick={(event) => {
                event.stopPropagation();
                togglePlay();
              }}
              className="youtube-play-button flex h-16 w-16 items-center justify-center rounded-full border border-[#F8F6F1] bg-[#141312]/90 text-[#F8F6F1]"
            >
              <PlayIcon className="h-6 w-6 ml-0.5" />
            </button>
          )}

          {isBuffering && (
            <div
              className="player-loading-indicator"
              role="status"
              aria-label={ready ? "Buffering video" : "Loading video"}
            >
              <span className="loading-spinner" aria-hidden="true" />
              <span className="sr-only">
                {ready ? "Buffering video" : "Loading video"}
              </span>
            </div>
          )}

          {hudBadge && (
            <div className="absolute top-4 left-4 rounded-md border border-[#3A3733] bg-[#141312] px-2.5 py-1 font-sans text-xs uppercase tracking-wider text-[#F8F6F1]">
              {hudBadge}
            </div>
          )}
        </div>

        {hasEnded && (
          <div className="youtube-end-screen absolute inset-0 z-20 flex items-end p-4 sm:p-6">
            <div className="youtube-end-card pointer-events-auto w-full max-w-md rounded-xl border border-white/15 p-4 sm:p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/65">
                Lesson complete
              </p>
              {nextLesson ? (
                <>
                  <p className="mt-2 text-sm font-medium text-white/75">
                    Up next · Lesson {nextLesson.position}
                  </p>
                  <h3 className="mt-1 line-clamp-2 text-base font-semibold leading-snug text-white sm:text-lg">
                    {nextLesson.title}
                  </h3>
                  <button
                    type="button"
                    onClick={onPlayNext}
                    className="youtube-next-button mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                  >
                    <PlayIcon className="h-4 w-4" />
                    Play next lesson
                  </button>
                </>
              ) : (
                <>
                  <h3 className="mt-2 text-base font-semibold text-white sm:text-lg">
                    You’ve reached the end of this course
                  </h3>
                  <button
                    type="button"
                    onClick={replay}
                    className="youtube-next-button mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                  >
                    <PlayIcon className="h-4 w-4" />
                    Replay lesson
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Control Deck */}
      <div className="player-control-deck bg-[#141312] text-[#F2EFE9] border-t border-[#2B2825] px-3 sm:px-4 pt-2.5 pb-3 space-y-2.5">
        <div
          ref={timelineRef}
          onPointerDown={handleTimelinePointerDown}
          onPointerMove={handleTimelinePointerMove}
          onPointerUp={handleTimelinePointerUp}
          onPointerLeave={() => setHoverTime(null)}
          className="relative h-4 flex items-center cursor-pointer touch-none"
        >
          {hoverTime !== null && duration > 0 && (
            <div
              className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded border border-[#3A3733] bg-[#141312] px-1.5 py-0.5 font-sans text-xs text-[#F8F6F1]"
              style={{ left: Math.max(4, Math.min(96, hoverPct)) + "%" }}
            >
              {formatTimestamp(hoverTime)}
            </div>
          )}

          <div className="player-timeline relative h-1.5 w-full rounded-sm bg-[#2E2B28]">
            <div
              className="player-timeline-buffer absolute inset-y-0 left-0 rounded-sm bg-[#524E47]"
              style={{ width: bufferedPct + "%" }}
            />

            {loopAPct !== null && loopBPct !== null && (
              <div
                className="absolute inset-y-0 bg-[#234E3F]"
                style={{
                  left: loopAPct + "%",
                  width: Math.max(0.5, loopBPct - loopAPct) + "%",
                }}
              />
            )}

            <div
              className="player-timeline-played absolute inset-y-0 left-0 rounded-sm bg-[#B84A27]"
              style={{ width: playedPct + "%" }}
            />

            {loopAPct !== null && (
              <div
                className="absolute -top-1 h-3.5 w-0.5 bg-[#E3EDE9]"
                style={{ left: loopAPct + "%" }}
              />
            )}
            {loopBPct !== null && (
              <div
                className="absolute -top-1 h-3.5 w-0.5 bg-[#E3EDE9]"
                style={{ left: loopBPct + "%" }}
              />
            )}

            <div
              className={
                "player-timeline-thumb absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-sm bg-[#F8F6F1] " +
                (isScrubbing ? "h-4 w-2" : "h-3 w-1.5")
              }
              style={{ left: playedPct + "%" }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!ready}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              className="player-icon-button flex h-7 w-7 items-center justify-center rounded-md border border-[#3A3733] bg-[#1F1D1B] text-[#F8F6F1] hover:border-[#F8F6F1] disabled:opacity-40 cursor-pointer"
            >
              {isPlaying ? (
                <PauseIcon className="h-3.5 w-3.5" />
              ) : (
                <PlayIcon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => skipBy(-10)}
              disabled={!ready}
              title="Back 10s (J)"
              className="flex items-center gap-1 rounded-md px-1.5 py-1 font-sans text-xs text-[#C9C3B8] hover:text-[#F8F6F1] disabled:opacity-40 cursor-pointer"
            >
              <RewindIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">10s</span>
            </button>

            <button
              type="button"
              onClick={() => skipBy(10)}
              disabled={!ready}
              title="Forward 10s (L)"
              className="flex items-center gap-1 rounded-md px-1.5 py-1 font-sans text-xs text-[#C9C3B8] hover:text-[#F8F6F1] disabled:opacity-40 cursor-pointer"
            >
              <ForwardIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">10s</span>
            </button>

            <div className="font-sans text-xs text-[#D8D3C8] pl-1">
              <span>{formatTimestamp(currentTime)}</span>
              <span className="text-[#6B665E] mx-1">/</span>
              <span className="text-[#9C9588]">{formatTimestamp(duration)}</span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-[#2B2825]">
              <button
                type="button"
                onClick={toggleMute}
                title="Mute / Unmute (M)"
                className="player-icon-button rounded p-1 text-[#C9C3B8] hover:text-[#F8F6F1] cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeMuteIcon className="h-4 w-4" />
                ) : (
                  <VolumeIcon className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={(e) => applyVolume(Number(e.target.value))}
                aria-label="Volume"
                className="w-16 h-1 accent-[#F8F6F1] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={cycleLoop}
              disabled={!ready}
              title="Set A-B Loop for repeating a segment"
              className={
                "inline-flex items-center gap-1 rounded-md border px-2 py-1 font-sans text-xs uppercase tracking-wider cursor-pointer " +
                (loopA !== null
                  ? "border-[#234E3F] bg-[#234E3F] text-[#F8F6F1]"
                  : "border-[#3A3733] bg-[#1F1D1B] text-[#C9C3B8] hover:border-[#F8F6F1]")
              }
            >
              <LoopIcon className="h-3 w-3" />
              {loopA === null
                ? "A-B"
                : loopB === null
                ? "A " + formatTimestamp(loopA)
                : formatTimestamp(loopA) + "-" + formatTimestamp(loopB)}
            </button>

            <button
              type="button"
              onClick={toggleCaptions}
              disabled={!ready}
              title="Toggle Captions (C)"
              className={
                "rounded-md border px-2 py-1 font-sans text-xs uppercase cursor-pointer " +
                (captionsOn
                  ? "border-[#F8F6F1] bg-[#F8F6F1] text-[#141312]"
                  : "border-[#3A3733] bg-[#1F1D1B] text-[#C9C3B8] hover:border-[#F8F6F1]")
              }
            >
              CC
            </button>

            <div className="relative" ref={speedMenuRef}>
              <button
                type="button"
                onClick={() => setSpeedMenuOpen((v) => !v)}
                title="Playback Speed (< / >)"
                disabled={!ready}
                aria-label="Playback speed"
                aria-haspopup="true"
                aria-expanded={speedMenuOpen}
                aria-controls="player-speed-menu"
                className="player-speed-trigger min-w-[54px] rounded-md border px-2.5 py-1.5 font-sans text-xs font-medium cursor-pointer"
              >
                {playbackRate}x
              </button>

              {speedMenuOpen && (
                <div
                  id="player-speed-menu"
                  className="player-speed-menu absolute left-0 bottom-[calc(100%+10px)] z-30 w-56 rounded-xl border p-2 shadow-xl"
                  role="group"
                  aria-label="Playback speed options"
                >
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Playback speed
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {availablePlaybackRates.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        aria-pressed={rate === playbackRate}
                        onClick={() => applySpeed(rate)}
                        className={
                          "player-speed-option rounded-lg px-2.5 py-2 text-left text-xs font-medium " +
                          (rate === playbackRate ? "is-selected" : "")
                        }
                      >
                        <span>{rate}x</span>
                        {rate === 1 && (
                          <span className="font-normal opacity-70">Normal</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <a
              href={"https://www.youtube.com/watch?v=" + videoId}
              target="_blank"
              rel="noreferrer"
              title="Open on YouTube"
              className="player-icon-link hidden sm:flex h-7 w-7 items-center justify-center rounded-md border border-[#3A3733] bg-[#1F1D1B] text-[#C9C3B8] hover:border-[#F8F6F1] hover:text-[#F8F6F1]"
            >
              <ExternalIcon className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Fullscreen (F)"
              className="player-icon-button flex h-7 w-7 items-center justify-center rounded-md border border-[#3A3733] bg-[#1F1D1B] text-[#F8F6F1] hover:border-[#F8F6F1] cursor-pointer"
            >
              {isFullscreen ? (
                <ExitFullscreenIcon className="h-3.5 w-3.5" />
              ) : (
                <FullscreenIcon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
