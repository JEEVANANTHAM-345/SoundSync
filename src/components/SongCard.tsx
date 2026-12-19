import { ListPlus, Pause, Play, Trash2 } from 'lucide-react';
import { CoverArt } from './CoverArt';
import { formatAddedDate, formatDuration, type SongRecord } from '../utils/audioLogic';

function PlayingBars() {
  return (
    <span className="inline-flex h-3.5 items-end gap-[2px]" aria-hidden="true">
      <span className="eq-bar-1 h-full w-[2.5px] rounded-full bg-violet-400" />
      <span className="eq-bar-2 h-full w-[2.5px] rounded-full bg-indigo-400" />
      <span className="eq-bar-3 h-full w-[2.5px] rounded-full bg-blue-400" />
    </span>
  );
}

interface SongCardProps {
  song: SongRecord;
  isCurrent: boolean;
  isPlaying: boolean;
  onPlayToggle: (song: SongRecord) => void;
  onAddToPlaylist: (song: SongRecord) => void;
  onDelete?: (song: SongRecord) => void;
}

export function SongCard({
  song,
  isCurrent,
  isPlaying,
  onPlayToggle,
  onAddToPlaylist,
  onDelete,
}: SongCardProps) {
  return (
    <div
      className={`group rounded-2xl border p-3 transition-all duration-150 ${
        isCurrent
          ? 'border-violet-500/40 bg-[#171926]'
          : 'border-white/[0.06] bg-[#101218] hover:border-white/[0.12] hover:bg-[#151822]'
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-xl">
        <CoverArt
          src={song.coverUrl}
          title={song.title}
          theme={song.coverTheme}
          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
        />
        <div
          className={`absolute inset-0 bg-black/30 transition-opacity duration-150 ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        />
        <button
          type="button"
          onClick={() => onPlayToggle(song)}
          aria-label={isCurrent && isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
          className={`absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-xl transition-all duration-150 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            isCurrent
              ? 'translate-y-0 opacity-100'
              : 'translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <div className="mt-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p
            className={`truncate font-display text-[15px] font-semibold flex items-center gap-2 ${
              isCurrent ? 'text-violet-300' : 'text-white'
            }`}
          >
            {isCurrent && isPlaying && <PlayingBars />}
            <span className="truncate">{song.title}</span>
          </p>
          <p className="mt-0.5 text-xs text-white/50 font-mono tabular-nums">
            {formatDuration(song.duration)} · {song.fileType.toUpperCase()}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => onAddToPlaylist(song)}
            aria-label={`Add ${song.title} to playlist`}
            className="rounded-lg p-1.5 text-white/45 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <ListPlus className="h-4 w-4" />
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(song)}
              aria-label={`Delete ${song.title}`}
              className="rounded-lg p-1.5 text-white/45 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SongRowProps {
  index: number;
  song: SongRecord;
  isCurrent: boolean;
  isPlaying: boolean;
  onPlayToggle: (song: SongRecord) => void;
  onAddToPlaylist?: (song: SongRecord) => void;
  onRemove?: (song: SongRecord) => void;
  removeLabel?: string;
}

export function SongRow({
  index,
  song,
  isCurrent,
  isPlaying,
  onPlayToggle,
  onAddToPlaylist,
  onRemove,
  removeLabel,
}: SongRowProps) {
  return (
    <div
      className={`group flex items-center gap-4 rounded-xl px-3 py-2.5 transition-colors ${
        isCurrent ? 'bg-violet-500/10' : 'hover:bg-white/[0.05]'
      }`}
    >
      <div className="flex w-7 shrink-0 items-center justify-center">
        <button
          type="button"
          onClick={() => onPlayToggle(song)}
          aria-label={isCurrent && isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
          className="flex h-7 w-7 items-center justify-center rounded-full text-white/60 hover:text-white transition-colors"
        >
          {isCurrent && isPlaying ? (
            <PlayingBars />
          ) : (
            <>
              <span className="font-mono text-xs tabular-nums group-hover:hidden">
                {index + 1}
              </span>
              <Play className="hidden h-3.5 w-3.5 fill-current text-white group-hover:block" />
            </>
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={() => onPlayToggle(song)}
        className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
      >
        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/[0.07]">
          <CoverArt
            src={song.coverUrl}
            title={song.title}
            theme={song.coverTheme}
            size="sm"
            className="h-full w-full"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={`truncate font-display text-sm font-semibold ${
              isCurrent ? 'text-violet-300' : 'text-white'
            }`}
          >
            {song.title}
          </p>
          <p className="mt-0.5 text-xs text-white/45">
            {song.isSample ? 'Featured sample' : 'Uploaded track'} · {formatAddedDate(song.createdAt)}
          </p>
        </div>
      </button>

      <span className="hidden sm:inline font-mono text-xs text-white/45 uppercase">
        {song.fileType}
      </span>

      <span className="w-12 text-right font-mono text-xs text-white/55 tabular-nums">
        {formatDuration(song.duration)}
      </span>

      <div className="flex shrink-0 items-center gap-1">
        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(song)}
            aria-label={`Add ${song.title} to playlist`}
            className="rounded-lg p-2 text-white/45 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <ListPlus className="h-4 w-4" />
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(song)}
            aria-label={removeLabel || `Remove ${song.title}`}
            className="rounded-lg p-2 text-white/45 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
