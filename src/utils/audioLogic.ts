export type RepeatMode = 'off' | 'all' | 'one';

export interface SongRecord {
  id: number;
  userId: number | null;
  title: string;
  audioUrl: string;
  coverUrl: string | null;
  coverTheme: string | null;
  duration: number;
  fileType: string;
  isFeatured: boolean;
  isSample: boolean;
  createdAt: string;
}

export interface PlaylistRecord {
  id: number;
  userId: number;
  name: string;
  coverUrl: string | null;
  createdAt: string;
  songCount: number;
  previewCovers: (string | null)[];
  songs?: SongRecord[];
}

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  authProvider: string;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatAddedDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function filterSongsByTitle<T extends { title: string }>(songs: T[], query: string): T[] {
  const safeSongs = Array.isArray(songs)
    ? songs.filter((song): song is T => Boolean(song && typeof song.title === 'string'))
    : [];
  const normalized = query.trim().toLowerCase();
  if (!normalized) return safeSongs;
  return safeSongs.filter((song) => song.title.toLowerCase().includes(normalized));
}

export function getNextTrackIndex(
  currentIndex: number,
  total: number,
  repeatMode: RepeatMode,
  shuffle: boolean,
  rng: () => number = Math.random,
): number {
  if (total <= 0) return -1;
  if (repeatMode === 'one') return Math.max(0, Math.min(currentIndex, total - 1));
  if (total === 1) return repeatMode === 'all' ? 0 : -1;

  if (shuffle) {
    let next = Math.floor(rng() * total);
    if (next === currentIndex) {
      next = (next + 1) % total;
    }
    return next;
  }

  const nextIndex = currentIndex + 1;
  if (nextIndex >= total) {
    return repeatMode === 'all' ? 0 : -1;
  }
  return nextIndex;
}

export function getPreviousTrackIndex(
  currentIndex: number,
  total: number,
  currentTime: number,
): number {
  if (total <= 0) return -1;
  if (currentTime > 3) return Math.max(0, Math.min(currentIndex, total - 1));
  if (currentIndex <= 0) return total - 1;
  return currentIndex - 1;
}

export const DUCKED_VOLUME_LEVEL = 0.05;

export function computeEffectiveVolume(
  volume: number,
  isMuted: boolean,
  isDucking: boolean,
): number {
  if (isMuted) return 0;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  if (isDucking) return Math.min(clamped, DUCKED_VOLUME_LEVEL);
  return clamped;
}

export interface AuthValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateAuthForm(
  mode: 'login' | 'register',
  fields: {
    username?: string;
    email: string;
    password: string;
    confirmPassword?: string;
  },
): AuthValidationResult {
  const errors: Record<string, string> = {};
  const email = fields.email.trim();
  const password = fields.password;

  if (mode === 'register') {
    const username = (fields.username ?? '').trim();
    if (!username) {
      errors.username = 'Username is required.';
    } else if (username.length < 2) {
      errors.username = 'Username must be at least 2 characters.';
    } else if (username.length > 40) {
      errors.username = 'Username must be 40 characters or fewer.';
    }
  }

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (mode === 'register' && password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }

  if (mode === 'register') {
    if (!fields.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (fields.confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateUploadInput(
  title: string,
  audioFileName: string,
  coverFileName?: string | null,
): AuthValidationResult {
  const errors: Record<string, string> = {};
  const trimmedTitle = title.trim();

  if (!trimmedTitle) {
    errors.title = 'Song title is required.';
  } else if (trimmedTitle.length > 100) {
    errors.title = 'Song title must be 100 characters or fewer.';
  }

  if (!audioFileName) {
    errors.audio = 'Please choose an MP3 or WAV audio file.';
  } else {
    const lowerAudio = audioFileName.toLowerCase();
    if (!lowerAudio.endsWith('.mp3') && !lowerAudio.endsWith('.wav')) {
      errors.audio = 'Only MP3 and WAV audio files are supported.';
    }
  }

  if (coverFileName) {
    const lowerCover = coverFileName.toLowerCase();
    const validCover =
      lowerCover.endsWith('.jpg') ||
      lowerCover.endsWith('.jpeg') ||
      lowerCover.endsWith('.png') ||
      lowerCover.endsWith('.webp');
    if (!validCover) {
      errors.cover = 'Cover image must be JPG, PNG, or WebP.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function parseWavDurationSeconds(buffer: Uint8Array): number {
  if (buffer.byteLength < 44) return 0;
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const riff =
    String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave =
    String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (riff !== 'RIFF' || wave !== 'WAVE') return 0;

  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= buffer.byteLength) {
    const chunkId = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3),
    );
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 'fmt ' && offset + 8 + 12 <= buffer.byteLength) {
      byteRate = view.getUint32(offset + 16, true);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (byteRate <= 0 || dataSize <= 0) return 0;
  return Math.max(1, Math.round(dataSize / byteRate));
}

export function buildPlaylistCoverSlots(songs: { coverUrl: string | null }[]): (string | null)[] {
  const unique: (string | null)[] = [];
  for (const song of songs) {
    if (song.coverUrl && !unique.includes(song.coverUrl)) {
      unique.push(song.coverUrl);
    }
    if (unique.length >= 4) break;
  }
  return unique;
}
