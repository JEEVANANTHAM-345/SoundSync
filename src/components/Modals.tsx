import { useEffect, useState, type FormEvent } from 'react';
import { Check, FileAudio, ImagePlus, Loader2, Plus, Search } from 'lucide-react';
import { CoverArt, PlaylistCoverArt } from './CoverArt';
import { ModalDialog } from './Overlays';
import {
  filterSongsByTitle,
  formatDuration,
  validateUploadInput,
  type PlaylistRecord,
  type SongRecord,
} from '../utils/audioLogic';

interface UploadSongModalProps {
  open: boolean;
  onClose: () => void;
  onUpload: (formData: FormData) => Promise<void>;
}

export function UploadSongModal({ open, onClose, onUpload }: UploadSongModalProps) {
  const [title, setTitle] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const reset = () => {
    setTitle('');
    setAudioFile(null);
    setCoverFile(null);
    setDetectedDuration(0);
    setErrors({});
  };

  const handleClose = () => {
    if (uploading) return;
    reset();
    onClose();
  };

  const handleAudioChange = (file: File | null) => {
    setAudioFile(file);
    setDetectedDuration(0);
    if (!file) return;
    if (!title.trim()) {
      const base = file.name.replace(/\.(mp3|wav)$/i, '').replace(/[_-]+/g, ' ').trim();
      setTitle(base.slice(0, 80));
    }
    const objectUrl = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.src = objectUrl;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setDetectedDuration(Math.round(probe.duration));
      }
      URL.revokeObjectURL(objectUrl);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateUploadInput(title, audioFile?.name || '', coverFile?.name || null);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      if (audioFile) formData.append('audio', audioFile);
      if (coverFile) formData.append('cover', coverFile);
      if (detectedDuration > 0) formData.append('duration', String(detectedDuration));
      await onUpload(formData);
      reset();
      onClose();
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title="Upload Music"
      description="Add an MP3 or WAV track and an optional cover image to your SoundSync library."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {errors.submit && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {errors.submit}
          </div>
        )}

        <div>
          <label htmlFor="upload-title" className="mb-1.5 block text-xs font-medium text-white/75">
            Song title
          </label>
          <input
            id="upload-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Evening Static"
            maxLength={100}
            className="w-full rounded-xl border border-white/10 bg-[#171A24] px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
          />
          {errors.title && <p className="mt-1 text-xs text-rose-400">{errors.title}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="upload-audio"
              className="mb-1.5 block text-xs font-medium text-white/75"
            >
              Audio file (MP3 or WAV)
            </label>
            <label
              htmlFor="upload-audio"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#171A24]/70 px-4 py-6 text-center transition-colors hover:border-violet-400/50 hover:bg-[#1A1E2B]"
            >
              <FileAudio className="h-6 w-6 text-violet-400" strokeWidth={1.7} />
              <span className="mt-2 max-w-full truncate text-xs font-medium text-white/85">
                {audioFile ? audioFile.name : 'Choose MP3 or WAV'}
              </span>
              <span className="mt-1 text-[11px] text-white/45 font-mono tabular-nums">
                {detectedDuration > 0 ? `Duration ${formatDuration(detectedDuration)}` : 'Max 25 MB'}
              </span>
              <input
                id="upload-audio"
                type="file"
                accept=".mp3,.wav,audio/mpeg,audio/wav"
                onChange={(e) => handleAudioChange(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
            {errors.audio && <p className="mt-1 text-xs text-rose-400">{errors.audio}</p>}
          </div>

          <div>
            <label
              htmlFor="upload-cover"
              className="mb-1.5 block text-xs font-medium text-white/75"
            >
              Cover image (optional)
            </label>
            <label
              htmlFor="upload-cover"
              className="relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/15 bg-[#171A24]/70 px-4 py-6 text-center transition-colors hover:border-indigo-400/50 hover:bg-[#1A1E2B]"
            >
              {coverPreview ? (
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
              ) : null}
              <div className="relative z-10 flex flex-col items-center">
                <ImagePlus className="h-6 w-6 text-indigo-300" strokeWidth={1.7} />
                <span className="mt-2 max-w-full truncate text-xs font-medium text-white/90">
                  {coverFile ? coverFile.name : 'Choose image'}
                </span>
                <span className="mt-1 text-[11px] text-white/50">JPG, PNG, or WebP</span>
              </div>
              <input
                id="upload-cover"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
            {errors.cover && <p className="mt-1 text-xs text-rose-400">{errors.cover}</p>}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={uploading}
            className="rounded-xl px-4 py-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-60"
          >
            {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{uploading ? 'Uploading...' : 'Upload Song'}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

interface CreatePlaylistModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, coverFile: File | null) => Promise<void>;
}

export function CreatePlaylistModal({ open, onClose, onCreate }: CreatePlaylistModalProps) {
  const [name, setName] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleClose = () => {
    if (saving) return;
    setName('');
    setCoverFile(null);
    setError('');
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a playlist name.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onCreate(name.trim(), coverFile);
      setName('');
      setCoverFile(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title="New Playlist"
      description="Create a playlist to group your favourite songs together."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <div>
          <label
            htmlFor="playlist-name-input"
            className="mb-1.5 block text-xs font-medium text-white/75"
          >
            Playlist name
          </label>
          <input
            id="playlist-name-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Late Night Focus"
            maxLength={80}
            className="w-full rounded-xl border border-white/10 bg-[#171A24] px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
          />
        </div>
        <div>
          <label
            htmlFor="playlist-cover-input"
            className="mb-1.5 block text-xs font-medium text-white/75"
          >
            Cover image (optional)
          </label>
          <input
            id="playlist-cover-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-white/60 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-medium file:text-white hover:file:bg-white/15"
          />
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="rounded-xl px-4 py-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Create Playlist</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

interface AddToPlaylistModalProps {
  song: SongRecord | null;
  playlists: PlaylistRecord[];
  onClose: () => void;
  onSelectPlaylist: (playlistId: number, songId: number) => Promise<void>;
  onOpenCreatePlaylist: () => void;
}

export function AddToPlaylistModal({
  song,
  playlists,
  onClose,
  onSelectPlaylist,
  onOpenCreatePlaylist,
}: AddToPlaylistModalProps) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const handlePick = async (playlistId: number) => {
    if (!song) return;
    setBusyId(playlistId);
    try {
      await onSelectPlaylist(playlistId, song.id);
      onClose();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ModalDialog
      open={Boolean(song)}
      onClose={onClose}
      title="Add to playlist"
      description={song ? `Choose a playlist for "${song.title}".` : ''}
    >
      {playlists.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/12 py-8 text-center">
          <p className="text-sm text-white/60">You have no playlists yet.</p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCreatePlaylist();
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Create Playlist</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              disabled={busyId !== null}
              onClick={() => handlePick(pl.id)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.07] disabled:opacity-60"
            >
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                <PlaylistCoverArt
                  name={pl.name}
                  coverUrl={pl.coverUrl}
                  previewCovers={pl.previewCovers}
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{pl.name}</p>
                <p className="text-xs text-white/45 font-mono tabular-nums">
                  {pl.songCount} {pl.songCount === 1 ? 'song' : 'songs'}
                </p>
              </div>
              {busyId === pl.id ? (
                <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              ) : (
                <Plus className="h-4 w-4 text-white/45" />
              )}
            </button>
          ))}
        </div>
      )}
    </ModalDialog>
  );
}

interface AddSongsPickerModalProps {
  open: boolean;
  playlistName: string;
  allSongs: SongRecord[];
  existingSongIds: Set<number>;
  onClose: () => void;
  onAddSong: (songId: number) => Promise<void>;
}

export function AddSongsPickerModal({
  open,
  playlistName,
  allSongs,
  existingSongIds,
  onClose,
  onAddSong,
}: AddSongsPickerModalProps) {
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const filtered = filterSongsByTitle(allSongs, query);

  const handleAdd = async (songId: number) => {
    setBusyId(songId);
    try {
      await onAddSong(songId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Add songs to ${playlistName}`}
      maxWidth="max-w-lg"
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search songs by title..."
          aria-label="Search songs to add"
          className="w-full rounded-xl border border-white/10 bg-[#171A24] py-2.5 pl-10 pr-4 text-sm text-white placeholder-white/35 focus:border-violet-500 focus:outline-none"
        />
      </div>

      <div className="mt-4 max-h-80 space-y-1 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/50">No matching songs found.</p>
        ) : (
          filtered.map((song) => {
            const added = existingSongIds.has(song.id);
            return (
              <div
                key={song.id}
                className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.05]"
              >
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                  <CoverArt
                    src={song.coverUrl}
                    title={song.title}
                    theme={song.coverTheme}
                    size="sm"
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{song.title}</p>
                  <p className="text-xs text-white/45 font-mono tabular-nums">
                    {formatDuration(song.duration)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={added || busyId === song.id}
                  onClick={() => handleAdd(song.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    added
                      ? 'bg-white/[0.06] text-white/50 cursor-default'
                      : 'bg-violet-600 text-white hover:bg-violet-500'
                  }`}
                >
                  {busyId === song.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : added ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>{added ? 'Added' : 'Add'}</span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </ModalDialog>
  );
}
