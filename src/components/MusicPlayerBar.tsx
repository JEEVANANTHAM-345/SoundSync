import { useEffect } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoverArt } from './CoverArt';
import {
  computeEffectiveVolume,
  formatDuration,
  type RepeatMode,
  type SongRecord,
} from '../utils/audioLogic';

interface MusicPlayerBarProps {
  currentSong: SongRecord | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isDucking: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onDuckChange: (ducking: boolean) => void;
  onCycleRepeat: () => void;
  onToggleShuffle: () => void;
}

export function MusicPlayerBar({
  currentSong,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isDucking,
  repeatMode,
  shuffle,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onDuckChange,
  onCycleRepeat,
  onToggleShuffle,
}: MusicPlayerBarProps) {
  const effectiveDuration = duration > 0 ? duration : currentSong?.duration ?? 0;
  const progressPct =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;
  const effectiveVolume = computeEffectiveVolume(volume, isMuted, isDucking);
  const volumePct = Math.round(effectiveVolume * 100);

  // Release duck safely even if the pointer moves off the button before releasing
  useEffect(() => {
    if (!isDucking) return;
    const release = () => onDuckChange(false);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, [isDucking, onDuckChange]);

  const duckButtonHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable for synthetic events
      }
      onDuckChange(true);
    },
    onPointerUp: () => onDuckChange(false),
    onPointerCancel: () => onDuckChange(false),
    onLostPointerCapture: () => onDuckChange(false),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        onDuckChange(true);
      }
    },
    onKeyUp: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onDuckChange(false);
      }
    },
    onBlur: () => onDuckChange(false),
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  };

  return (
    <footer
      aria-label="Audio player"
      data-testid="music-player-bar"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-[#0E1016]/95 backdrop-blur-2xl"
    >
      {/* Mobile interactive touch-friendly seek bar along top edge */}
      <div className="relative h-4 w-full md:hidden flex items-center bg-[#0E1016]/90">
        <div className="h-[4px] w-full bg-white/[0.14]">
          <div
            className="h-full bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500 transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={effectiveDuration || 100}
          step={0.1}
          value={Math.min(currentTime, effectiveDuration || 100)}
          onChange={(e) => onSeek(Number(e.target.value))}
          disabled={!currentSong || effectiveDuration <= 0}
          aria-label="Seek song position"
          data-testid="mobile-seek-slider"
          className="soundsync-range absolute -inset-y-2 inset-x-0 h-8 w-full touch-none disabled:opacity-0 disabled:cursor-not-allowed"
        />
      </div>

      <div className="mx-auto flex h-[74px] md:h-[86px] max-w-[1600px] items-center justify-between gap-2 md:gap-3 px-3 md:px-6">
        {/* Left: Track Info */}
        <div className="flex min-w-0 flex-1 md:flex-none md:w-[260px] items-center gap-2.5 md:gap-3">
          {currentSong ? (
            <>
              <div className="h-10 w-10 md:h-12 md:w-12 shrink-0 overflow-hidden rounded-lg border border-white/[0.08]">
                <CoverArt
                  src={currentSong.coverUrl}
                  title={currentSong.title}
                  theme={currentSong.coverTheme}
                  size="sm"
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0">
                <p
                  data-testid="player-song-title"
                  className="truncate font-display text-sm font-semibold text-white"
                >
                  {currentSong.title}
                </p>
                <p className="mt-0.5 text-xs text-white/50 font-mono tabular-nums">
                  {formatDuration(currentTime)} / {formatDuration(effectiveDuration)}
                </p>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5 md:gap-3 text-white/40">
              <div className="flex h-10 w-10 md:h-11 md:w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/15 bg-white/[0.02] text-xs">
                --
              </div>
              <p className="truncate text-xs sm:text-sm">Select a song to play</p>
            </div>
          )}
        </div>

        {/* Center: Playback Controls & Progress Bar */}
        <div className="flex flex-col items-center justify-center gap-1.5 md:flex-1 md:max-w-[540px]">
          <div className="flex items-center gap-1 md:gap-4">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={shuffle}
              className={`hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                shuffle
                  ? 'text-violet-400 bg-violet-500/15'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onPrevious}
              disabled={!currentSong}
              aria-label="Previous song"
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-35"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!currentSong}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#08090C] shadow-lg transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-35 disabled:hover:scale-100"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!currentSong}
              aria-label="Next song"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-35"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={`hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                repeatMode !== 'off'
                  ? 'text-violet-400 bg-violet-500/15'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="hidden md:flex w-full items-center gap-3">
            <span className="w-10 text-right font-mono text-[11px] text-white/50 tabular-nums">
              {formatDuration(currentTime)}
            </span>
            <div className="relative flex flex-1 items-center">
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.12]">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={effectiveDuration || 100}
                step={0.1}
                value={Math.min(currentTime, effectiveDuration || 100)}
                onChange={(e) => onSeek(Number(e.target.value))}
                disabled={!currentSong || effectiveDuration <= 0}
                aria-label="Playback progress"
                className="soundsync-range absolute inset-0 h-4 w-full -top-1.5 opacity-100 disabled:opacity-0 disabled:cursor-not-allowed"
              />
            </div>
            <span className="w-10 font-mono text-[11px] text-white/50 tabular-nums">
              {formatDuration(effectiveDuration)}
            </span>
          </div>
        </div>

        {/* Right: Let's Go (hold to duck volume to 5%) & Volume Controls */}
        <div className="flex items-center justify-end gap-2 md:gap-3 md:w-[320px] shrink-0">
          <button
            type="button"
            aria-label="Let's Go — hold to reduce volume to 5%"
            aria-pressed={isDucking}
            data-testid="lets-go-duck-button"
            {...duckButtonHandlers}
            className={`select-none touch-none min-w-[96px] md:min-w-[104px] h-11 text-center whitespace-nowrap shrink-0 rounded-full px-4 md:px-5 text-sm font-bold tracking-wide transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
              isDucking
                ? 'scale-95 bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-900/50 ring-2 ring-violet-400/50'
                : 'border border-white/15 bg-white/[0.08] text-white hover:bg-white/[0.14] hover:border-violet-400/50'
            }`}
          >
            {isDucking ? '5%' : "Let's Go"}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
            className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full text-white/65 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className={`h-4 w-4 ${isDucking ? 'text-violet-400' : ''}`} />
            )}
          </button>

          <div className="hidden md:flex relative w-24 items-center">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.14]">
              <div
                className={`h-full transition-colors ${
                  isDucking ? 'bg-violet-400' : 'bg-white/85'
                }`}
                style={{ width: `${volumePct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              data-testid="volume-slider"
              className="soundsync-range absolute inset-0 h-4 w-full -top-1.5"
            />
          </div>
          <span
            data-testid="volume-percent"
            className="hidden md:inline-block w-8 text-right font-mono text-[11px] tabular-nums text-white/50"
          >
            {volumePct}%
          </span>
        </div>
      </div>
    </footer>
  );
}
