import { ArrowLeft, ListMusic, Play, Plus, Trash2 } from 'lucide-react';
import { PlaylistCoverArt } from './CoverArt';
import { SongRow } from './SongCard';
import { formatDuration, type PlaylistRecord, type SongRecord } from '../utils/audioLogic';

interface PlaylistsViewProps {
  isAuthenticated: boolean;
  playlists: PlaylistRecord[];
  activePlaylist: (PlaylistRecord & { songs: SongRecord[] }) | null;
  loadingDetail: boolean;
  currentSongId: number | null;
  isPlaying: boolean;
  onRequireAuth: () => void;
  onOpenCreate: () => void;
  onSelectPlaylist: (id: number) => void;
  onBackToGrid: () => void;
  onPlayPlaylist: (songs: SongRecord[], startIndex?: number) => void;
  onPlayToggleSong: (song: SongRecord, queue: SongRecord[]) => void;
  onOpenAddSongs: () => void;
  onRemoveSong: (playlistId: number, songId: number) => void;
  onRequestDeletePlaylist: (playlist: PlaylistRecord) => void;
}

export function PlaylistsView({
  isAuthenticated,
  playlists,
  activePlaylist,
  loadingDetail,
  currentSongId,
  isPlaying,
  onRequireAuth,
  onOpenCreate,
  onSelectPlaylist,
  onBackToGrid,
  onPlayPlaylist,
  onPlayToggleSong,
  onOpenAddSongs,
  onRemoveSong,
  onRequestDeletePlaylist,
}: PlaylistsViewProps) {
  if (!isAuthenticated) {
    return (
      <div className="rounded-2xl border border-dashed border-white/12 bg-[#101218]/60 px-6 py-16 text-center">
        <ListMusic className="mx-auto h-10 w-10 text-violet-400/80" strokeWidth={1.6} />
        <h2 className="mt-4 font-display text-xl font-semibold text-white">
          Sign in to build your playlists
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
          Create an account or log in to save personal playlists, add songs, and play curated sequences anytime.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-6 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:brightness-110 transition-all"
        >
          Login or Register
        </button>
      </div>
    );
  }

  if (loadingDetail) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-2xl bg-white/[0.04]" />
        <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
        <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
      </div>
    );
  }

  if (activePlaylist) {
    const totalDuration = activePlaylist.songs.reduce((acc, s) => acc + (s.duration || 0), 0);

    return (
      <div className="space-y-8">
        <button
          type="button"
          onClick={onBackToGrid}
          className="inline-flex items-center gap-2 text-sm font-medium text-white/60 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Playlists</span>
        </button>

        <div className="flex flex-col gap-6 rounded-2xl border border-white/[0.07] bg-gradient-to-br from-[#191B2C] via-[#12141E] to-[#0D0F16] p-6 sm:flex-row sm:items-end">
          <div className="h-40 w-40 shrink-0 overflow-hidden rounded-2xl border border-white/10 shadow-2xl">
            <PlaylistCoverArt
              name={activePlaylist.name}
              coverUrl={activePlaylist.coverUrl}
              previewCovers={activePlaylist.previewCovers}
              className="h-full w-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-white/55">Playlist</p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white truncate">
              {activePlaylist.name}
            </h1>
            <p className="mt-2 text-sm text-white/55 font-mono tabular-nums">
              {activePlaylist.songs.length} {activePlaylist.songs.length === 1 ? 'song' : 'songs'} ·{' '}
              {formatDuration(totalDuration)}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={activePlaylist.songs.length === 0}
                onClick={() => onPlayPlaylist(activePlaylist.songs, 0)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play All</span>
              </button>
              <button
                type="button"
                onClick={onOpenAddSongs}
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-5 py-2.5 text-sm font-medium text-white hover:bg-white/[0.1] transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>Add Songs</span>
              </button>
              <button
                type="button"
                onClick={() => onRequestDeletePlaylist(activePlaylist)}
                className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-rose-400 hover:bg-rose-500/12 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete Playlist</span>
              </button>
            </div>
          </div>
        </div>

        {activePlaylist.songs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/12 py-14 text-center">
            <p className="text-sm text-white/60">This playlist has no songs yet.</p>
            <button
              type="button"
              onClick={onOpenAddSongs}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#08090C] hover:bg-white/90 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Add Songs</span>
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            {activePlaylist.songs.map((song, idx) => (
              <SongRow
                key={song.id}
                index={idx}
                song={song}
                isCurrent={currentSongId === song.id}
                isPlaying={isPlaying}
                onPlayToggle={(s) => onPlayToggleSong(s, activePlaylist.songs)}
                onRemove={(s) => onRemoveSong(activePlaylist.id, s.id)}
                removeLabel={`Remove ${song.title} from ${activePlaylist.name}`}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            My Playlists
          </h1>
          <p className="mt-1 text-sm text-white/55">
            Organize your songs into custom listening sequences.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {playlists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-[#101218]/60 px-6 py-16 text-center">
          <ListMusic className="mx-auto h-10 w-10 text-white/35" strokeWidth={1.6} />
          <p className="mt-4 text-base font-medium text-white">No playlists yet</p>
          <p className="mt-1 text-sm text-white/55">
            Create your first playlist to start organizing music.
          </p>
          <button
            type="button"
            onClick={onOpenCreate}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#08090C] hover:bg-white/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Create Playlist</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {playlists.map((pl) => (
            <div
              key={pl.id}
              className="group rounded-2xl border border-white/[0.06] bg-[#101218] p-3.5 transition-all hover:border-white/[0.12] hover:bg-[#151822]"
            >
              <button
                type="button"
                onClick={() => onSelectPlaylist(pl.id)}
                className="w-full text-left"
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl border border-white/[0.06]">
                  <PlaylistCoverArt
                    name={pl.name}
                    coverUrl={pl.coverUrl}
                    previewCovers={pl.previewCovers}
                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <p className="mt-3 truncate font-display text-[15px] font-semibold text-white">
                  {pl.name}
                </p>
              </button>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-xs text-white/50 font-mono tabular-nums">
                  {pl.songCount} {pl.songCount === 1 ? 'song' : 'songs'}
                </span>
                <button
                  type="button"
                  onClick={() => onRequestDeletePlaylist(pl)}
                  aria-label={`Delete playlist ${pl.name}`}
                  className="rounded-lg p-1.5 text-white/40 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
