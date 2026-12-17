import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconAlertTriangle,
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconExternalLink,
  IconMaximize,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconRefresh,
  IconRewindBackward10,
  IconRewindForward10,
  IconStar,
  IconStarFilled,
  IconVolume,
  IconVolumeOff,
  IconX,
} from '@tabler/icons-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { createRafThrottle, getTransition, normalizeRefreshRate } from '@/lib/motion';
import { isAppleNativeVideoSupported } from '@/lib/videoSupport';
import { usePrefsStore } from '@/stores/prefsStore';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title: string;
  mimeType?: string | null;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onClose?: () => void;
  onDownload?: () => void;
  onOpenExternal?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  onMetadata?: (meta: { duration: number; width: number; height: number }) => void;
}

const SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Custom Liko touch-first UI over Apple's native <video playsInline> (AVFoundation / WebKit) engine.
 * Never exposes Apple's default controls chrome.
 */
export function VideoPlayer({
  src,
  poster,
  title,
  mimeType,
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onDownload,
  onOpenExternal,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  onMetadata,
}: VideoPlayerProps) {
  const refreshRate = normalizeRefreshRate(usePrefsStore((s) => s.prefs.refresh_rate));
  const reduced = useReducedMotion();
  const transition = getTransition(refreshRate, 'snappy', reduced);

  const support = useMemo(
    () => isAppleNativeVideoSupported(title, mimeType),
    [title, mimeType],
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' | 'center' }>({
    time: 0,
    side: 'center',
  });

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const [seekFeedback, setSeekFeedback] = useState<'-10s' | '+10s' | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current != null) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setHudVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    setRuntimeError(null);
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    setHudVisible(true);
  }, [src]);

  useEffect(() => {
    return () => {
      if (hideTimer.current != null) window.clearTimeout(hideTimer.current);
    };
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
      scheduleHide();
    } else {
      v.pause();
      setHudVisible(true);
    }
  }, [scheduleHide]);

  const jumpBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      const next = Math.max(0, Math.min(v.duration || duration || 0, v.currentTime + delta));
      v.currentTime = next;
      setCurrentTime(next);
      setSeekFeedback(delta < 0 ? '-10s' : '+10s');
      window.setTimeout(() => setSeekFeedback(null), 550);
    },
    [duration],
  );

  const throttledSeek = useMemo(
    () =>
      createRafThrottle(refreshRate, (val: number) => {
        const v = videoRef.current;
        if (v) v.currentTime = val;
        setCurrentTime(val);
      }),
    [refreshRate],
  );

  const cycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (videoRef.current) videoRef.current.playbackRate = SPEEDS[nextIdx];
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen?.();
    }
  };

  const handleSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const side = relX < 0.3 ? 'left' : relX > 0.7 ? 'right' : 'center';
    const now = Date.now();

    if (now - lastTapRef.current.time < 280 && lastTapRef.current.side === side && side !== 'center') {
      jumpBy(side === 'left' ? -10 : 10);
      lastTapRef.current = { time: 0, side: 'center' };
      return;
    }

    lastTapRef.current = { time: now, side };
    const nextHudVisible = !hudVisible;
    setHudVisible(nextHudVisible);
    if (nextHudVisible && playing) scheduleHide();
  };

  const unsupportedReason = !support.supported ? support.reason : runtimeError;

  const retryPlayback = () => {
    setRuntimeError(null);
    setPlaying(false);
    setCurrentTime(0);
    setReloadNonce((nonce) => nonce + 1);
  };

  return (
    <div
      ref={containerRef}
      data-testid="liko-video-player"
      className="relative flex size-full flex-col items-center justify-center bg-media text-media-ink select-none overflow-hidden"
    >
      {unsupportedReason ? (
        <div
          data-testid="video-unsupported-fallback"
          className="mx-5 flex max-w-[330px] flex-col items-center gap-3 rounded-xl border border-white/12 bg-code p-6 text-center shadow-[var(--shadow-popover)]"
        >
          <div className="flex size-12 items-center justify-center rounded-squircle bg-[var(--badge-amber-bg)]/15 text-star-media">
            <IconAlertTriangle size={24} />
          </div>
          <Badge variant="amber">
            {support.supported
              ? 'Lecture interrompue'
              : `Format .${support.ext || 'vidéo'} non natif iOS`}
          </Badge>
          <p className="text-[15px] font-semibold tracking-[-0.02em] text-white truncate max-w-full">
            {title}
          </p>
          <p className="text-[12.5px] leading-relaxed text-media-ink/70">{unsupportedReason}</p>
          <div className="mt-2 flex w-full flex-col gap-2">
            {support.supported && (
              <Button variant="accent" className="w-full" onClick={retryPlayback}>
                <IconRefresh size={16} />
                Réessayer
              </Button>
            )}
            {onOpenExternal && (
              <Button
                variant={support.supported ? 'secondary' : 'accent'}
                className="w-full"
                onClick={onOpenExternal}
              >
                <IconExternalLink size={16} />
                Ouvrir dans VLC / app externe
              </Button>
            )}
            {onDownload && (
              <Button variant="secondary" className="w-full" onClick={onDownload}>
                <IconDownload size={16} />
                Télécharger la vidéo
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="relative flex size-full items-center justify-center" onClick={handleSurfaceTap}>
          <video
            key={reloadNonce}
            ref={videoRef}
            src={src}
            poster={poster}
            playsInline
            preload="metadata"
            controls={false}
            muted={muted}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              const nextDuration = Number.isFinite(v.duration) ? v.duration : 0;
              setDuration(nextDuration);
              onMetadata?.({
                duration: nextDuration,
                width: v.videoWidth,
                height: v.videoHeight,
              });
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onError={(e) => {
              const v = e.currentTarget;
              if (!v.duration || Number.isNaN(v.duration) || v.duration === 0) {
                setRuntimeError(
                  'Impossible de charger cette vidéo depuis kDrive (erreur réseau ou accès au fichier).',
                );
              } else {
                setRuntimeError(
                  'Ce codec audio/vidéo n’est pas pris en charge par le décodeur natif Apple.',
                );
              }
            }}
            className="max-h-full max-w-full object-contain"
          />

          <AnimatePresence>
            {seekFeedback && (
              <motion.div
                key={seekFeedback}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                transition={transition}
                className="pointer-events-none absolute rounded-full bg-black/65 px-4 py-2 text-[15px] font-semibold text-white backdrop-blur-md tabular-data"
              >
                {seekFeedback}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Top Custom HUD */}
      <AnimatePresence>
        {(hudVisible || unsupportedReason) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={transition}
            className="pointer-events-auto absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 to-transparent px-3 pt-3 pb-6 safe-top"
          >
            <button
              type="button"
              aria-label="Fermer"
              onClick={onClose}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md active:scale-90 transition-transform cursor-pointer"
            >
              <IconX size={19} />
            </button>
            <span className="min-w-0 flex-1 truncate text-center text-[13.5px] font-medium text-white">
              {title}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {onToggleFavorite && (
                <button
                  type="button"
                  aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  onClick={onToggleFavorite}
                  className="flex size-10 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md active:scale-90 transition-transform cursor-pointer"
                >
                  {isFavorite ? (
                    <IconStarFilled size={18} className="text-star-media" />
                  ) : (
                    <IconStar size={18} />
                  )}
                </button>
              )}
              {onDownload && (
                <button
                  type="button"
                  aria-label="Télécharger"
                  onClick={onDownload}
                  className="flex size-10 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md active:scale-90 transition-transform cursor-pointer"
                >
                  <IconDownload size={18} />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Custom Liko Video HUD */}
      <AnimatePresence>
        {hudVisible && !unsupportedReason && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={transition}
            className="pointer-events-auto absolute inset-x-3 bottom-4 z-20 rounded-xl border border-white/12 bg-black/65 p-3.5 backdrop-blur-xl safe-bottom"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-10 text-[11px] font-medium text-white/80 tabular-data">
                {fmtTime(currentTime)}
              </span>
              <Slider
                aria-label="Position de lecture"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={[Math.min(currentTime, Math.max(1, duration))]}
                onValueChange={([v]) => throttledSeek(v)}
                className="flex-1"
              />
              <span className="w-10 text-right text-[11px] font-medium text-white/70 tabular-data">
                {fmtTime(duration)}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Vitesse de lecture"
                  onClick={cycleSpeed}
                  className="h-9 min-w-[44px] rounded-full bg-white/12 px-2.5 text-[12px] font-semibold text-white tabular-data active:scale-95 transition-transform duration-[90ms] cursor-pointer focus-ring"
                >
                  {SPEEDS[speedIdx]}×
                </button>
                <button
                  type="button"
                  aria-label={muted ? 'Activer le son' : 'Couper le son'}
                  onClick={toggleMute}
                  className="hit-target focus-ring flex size-9 items-center justify-center rounded-full bg-white/12 text-white active:scale-95 transition-transform duration-[90ms] cursor-pointer"
                >
                  {muted ? <IconVolumeOff size={17} /> : <IconVolume size={17} />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {hasPrev && onPrev && (
                  <button
                    type="button"
                    aria-label="Média précédent"
                    onClick={onPrev}
                    className="hit-target focus-ring flex size-9 items-center justify-center rounded-full text-white/80 active:scale-90 transition-transform duration-[90ms] cursor-pointer"
                  >
                    <IconChevronLeft size={20} />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Reculer de 10 secondes"
                  onClick={() => jumpBy(-10)}
                  className="hit-target focus-ring flex size-10 items-center justify-center rounded-full text-white active:scale-90 transition-transform duration-[90ms] cursor-pointer"
                >
                  <IconRewindBackward10 size={20} />
                </button>
                <button
                  type="button"
                  aria-label={playing ? 'Pause' : 'Lecture'}
                  onClick={togglePlay}
                  className="focus-ring flex size-12 items-center justify-center rounded-full bg-[var(--user-accent)] text-[var(--user-accent-ink)] shadow-md active:scale-92 transition-transform duration-[90ms] cursor-pointer"
                >
                  {playing ? <IconPlayerPauseFilled size={22} /> : <IconPlayerPlayFilled size={22} />}
                </button>
                <button
                  type="button"
                  aria-label="Avancer de 10 secondes"
                  onClick={() => jumpBy(10)}
                  className="hit-target focus-ring flex size-10 items-center justify-center rounded-full text-white active:scale-90 transition-transform duration-[90ms] cursor-pointer"
                >
                  <IconRewindForward10 size={20} />
                </button>
                {hasNext && onNext && (
                  <button
                    type="button"
                    aria-label="Média suivant"
                    onClick={onNext}
                    className="hit-target focus-ring flex size-9 items-center justify-center rounded-full text-white/80 active:scale-90 transition-transform duration-[90ms] cursor-pointer"
                  >
                    <IconChevronRight size={20} />
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-label="Plein écran"
                onClick={toggleFullscreen}
                className="hit-target focus-ring flex size-9 items-center justify-center rounded-full bg-white/12 text-white active:scale-95 transition-transform duration-[90ms] cursor-pointer"
              >
                <IconMaximize size={17} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
