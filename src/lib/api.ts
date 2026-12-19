import type { PlaylistRecord, SongRecord, UserProfile } from '../utils/audioLogic';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...init, headers, credentials: 'include' });
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const raw = isJson ? await response.json().catch(() => null) : null;
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  if (!response.ok) {
    const message =
      typeof data.error === 'string' ? data.error : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  if (!isJson || raw === null) {
    throw new ApiError('Unexpected server response. Please refresh and try again.', 502);
  }
  return data as T;
}

export async function apiRegister(payload: {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ token: string; user: UserProfile }> {
  return requestJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiLogin(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserProfile }> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiExchangeGoogleToken(
  firebaseIdToken: string,
): Promise<{ user: UserProfile }> {
  return requestJson('/api/auth/google', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${firebaseIdToken}`,
    },
  });
}

export async function apiFetchMe(): Promise<{ user: UserProfile | null }> {
  return requestJson('/api/auth/session');
}

export async function apiLogout(): Promise<{ ok: boolean }> {
  return requestJson('/api/auth/logout', { method: 'POST' });
}

export async function apiForgotPassword(email: string): Promise<{ message: string }> {
  return requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function apiFetchSongs(params?: {
  search?: string;
  scope?: 'all' | 'mine';
}): Promise<{ songs: SongRecord[] }> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.scope === 'mine') qs.set('scope', 'mine');
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson(`/api/songs${query}`);
}

export async function apiUploadSong(formData: FormData): Promise<{ song: SongRecord }> {
  return requestJson('/api/songs', {
    method: 'POST',
    body: formData,
  });
}

export async function apiDeleteSong(songId: number): Promise<{ deletedId: number }> {
  return requestJson(`/api/songs/${songId}`, {
    method: 'DELETE',
  });
}

export async function apiFetchPlaylists(): Promise<{ playlists: PlaylistRecord[] }> {
  return requestJson('/api/playlists');
}

export async function apiCreatePlaylist(
  name: string,
  coverFile?: File | null,
): Promise<{ playlist: PlaylistRecord }> {
  if (coverFile) {
    const formData = new FormData();
    formData.append('name', name);
    formData.append('cover', coverFile);
    return requestJson('/api/playlists', {
      method: 'POST',
      body: formData,
    });
  }
  return requestJson('/api/playlists', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function apiFetchPlaylistDetail(
  playlistId: number,
): Promise<{ playlist: PlaylistRecord & { songs: SongRecord[] } }> {
  return requestJson(`/api/playlists/${playlistId}`);
}

export async function apiDeletePlaylist(playlistId: number): Promise<{ deletedId: number }> {
  return requestJson(`/api/playlists/${playlistId}`, {
    method: 'DELETE',
  });
}

export async function apiAddSongToPlaylist(
  playlistId: number,
  songId: number,
): Promise<{ playlist: PlaylistRecord & { songs: SongRecord[] } }> {
  return requestJson(`/api/playlists/${playlistId}/songs`, {
    method: 'POST',
    body: JSON.stringify({ songId }),
  });
}

export async function apiRemoveSongFromPlaylist(
  playlistId: number,
  songId: number,
): Promise<{ playlist: PlaylistRecord & { songs: SongRecord[] } }> {
  return requestJson(`/api/playlists/${playlistId}/songs/${songId}`, {
    method: 'DELETE',
  });
}
