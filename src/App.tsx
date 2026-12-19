import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Home,
  Library,
  ListMusic,
  LogIn,
  LogOut,
  Menu,
  Pause,
  Play,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BrandMark } from './components/BrandMark';
import { CoverArt, PlaylistCoverArt } from './components/CoverArt';
import { LandingPage } from './components/LandingPage';
import {
  AddSongsPickerModal,
  AddToPlaylistModal,
  CreatePlaylistModal,
  UploadSongModal,
} from './components/Modals';
import { MusicPlayerBar } from './components/MusicPlayerBar';
import { ConfirmDialog, ToastStack, type ToastMessage } from './components/Overlays';
import { PlaylistsView } from './components/PlaylistsView';
import { SongCard, SongRow } from './components/SongCard';
import {
  apiAddSongToPlaylist,
  apiCreatePlaylist,
  apiDeletePlaylist,
  apiDeleteSong,
  apiFetchMe,
  apiFetchPlaylistDetail,
  apiFetchPlaylists,
  apiFetchSongs,
  apiLogout,
  apiRemoveSongFromPlaylist,
  apiUploadSong,
  setAuthToken,
} from './lib/api';
import { signOutFirebase } from './lib/firebase';
import {
  computeEffectiveVolume,
  filterSongsByTitle,
  formatDuration,
  getNextTrackIndex,
  getPreviousTrackIndex,
  type PlaylistRecord,
  type RepeatMode,
  type SongRecord,
  type UserProfile,
} from './utils/audioLogic';

type Screen = 'landing' | 'auth' | 'dashboard';
type DashboardSection = 'home' | 'library' | 'playlists' | 'recent';

export default function App() {
  const [screen, setScreen] = useState<Screen>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'dashboard';
    }
    return 'landing';
  });
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [section, setSection] = useState<DashboardSection>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Auth & User state (session persists across refresh via HttpOnly server cookie)
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  // Data state
  const [songs, setSongs] = useState<SongRecord[]>([]);
  const [loadingSongs, setLoadingSongs] = useState(true);
  const [songsError, setSongsError] = useState<string | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [activePlaylist, setActivePlaylist] = useState<
    (PlaylistRecord & { songs: SongRecord[] }) | null
  >(null);
  const [loadingPlaylistDetail, setLoadingPlaylistDetail] = useState(false);

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [songForPlaylist, setSongForPlaylist] = useState<SongRecord | null>(null);
  const [addSongsPickerOpen, setAddSongsPickerOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    kind: 'song' | 'playlist';
    id: number;
    label: string;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Persistent HTML5 Audio Player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentSongRef = useRef<SongRecord | null>(null);
  const [queue, setQueue] = useState<SongRecord[]>([]);
  const [currentSong, setCurrentSong] = useState<SongRecord | null>(null);
  currentSongRef.current = currentSong;
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [isDucking, setIsDucking] = useState(false);
  const volumeRef = useRef(0.8);
  const isMutedRef = useRef(false);
  const isDuckingRef = useRef(false);
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  isDuckingRef.current = isDucking;
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const loadSongs = useCallback(async () => {
    setLoadingSongs(true);
    setSongsError(null);
    try {
      const res = await apiFetchSongs();
      const validSongs = Array.isArray(res?.songs)
        ? res.songs.filter((s): s is SongRecord => Boolean(s && typeof s.id === 'number'))
        : [];
      setSongs(validSongs);
      setQueue((prev) => (prev.length === 0 ? validSongs : prev));
    } catch (err) {
      setSongsError(err instanceof Error ? err.message : 'Unable to load music library.');
    } finally {
      setLoadingSongs(false);
    }
  }, []);

  const loadPlaylists = useCallback(async () => {
    try {
      const res = await apiFetchPlaylists();
      setPlaylists(res.playlists);
    } catch {
      setPlaylists([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      try {
        const me = await apiFetchMe();
        if (active && me?.user) {
          setUser(me.user);
          setScreen('dashboard');
        }
      } catch {
        // Not signed in — stay on current screen
      } finally {
        if (active) {
          setAuthChecking(false);
          void loadSongs();
        }
      }
    };
    void bootstrapSession();
    return () => {
      active = false;
    };
  }, [loadSongs]);

  useEffect(() => {
    if (user) {
      void loadPlaylists();
    } else {
      setPlaylists([]);
      setActivePlaylist(null);
    }
  }, [user, loadPlaylists]);

  useEffect(() => {
    if (!user) return;
    const syncLibrary = () => {
      if (document.visibilityState === 'visible') {
        void loadSongs();
        void loadPlaylists();
      }
    };
    window.addEventListener('focus', syncLibrary);
    document.addEventListener('visibilitychange', syncLibrary);
    return () => {
      window.removeEventListener('focus', syncLibrary);
      document.removeEventListener('visibilitychange', syncLibrary);
    };
  }, [user, loadSongs, loadPlaylists]);

  // Sync audio element volume including temporary 5% duck while Let's Go is held
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = computeEffectiveVolume(volume, isMuted, isDucking);
    }
  }, [volume, isMuted, isDucking]);

  const handleDuckChange = useCallback((ducking: boolean) => {
    if (isDuckingRef.current === ducking) return;
    isDuckingRef.current = ducking;
    if (audioRef.current) {
      audioRef.current.volume = computeEffectiveVolume(
        volumeRef.current,
        isMutedRef.current,
        ducking,
      );
    }
    setIsDucking(ducking);
  }, []);

  const handleVolumeChange = useCallback((nextVolume: number) => {
    const nextMuted = nextVolume > 0 && isMutedRef.current ? false : isMutedRef.current;
    volumeRef.current = nextVolume;
    isMutedRef.current = nextMuted;
    if (audioRef.current) {
      audioRef.current.volume = computeEffectiveVolume(
        nextVolume,
        nextMuted,
        isDuckingRef.current,
      );
    }
    setVolume(nextVolume);
    if (nextVolume > 0 && isMuted) setIsMuted(false);
  }, [isMuted]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    if (audioRef.current) {
      audioRef.current.volume = computeEffectiveVolume(
        volumeRef.current,
        nextMuted,
        isDuckingRef.current,
      );
    }
    setIsMuted(nextMuted);
  }, []);

  const playSongFromQueue = useCallback(
    (song: SongRecord, sourceQueue?: SongRecord[]) => {
      if (sourceQueue && sourceQueue.length > 0) {
        setQueue(sourceQueue);
      } else {
        setQueue((prev) => (prev.some((s) => s.id === song.id) ? prev : [song, ...prev]));
      }

      const audio = audioRef.current;
      const activeSong = currentSongRef.current;

      if (activeSong && activeSong.id === song.id && audio) {
        if (audio.paused) {
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              setIsPlaying(false);
              pushToast(
                'error',
                `Could not play "${song.title}". If this song was uploaded earlier, please re-upload it.`,
              );
            });
        } else {
          audio.pause();
          setIsPlaying(false);
        }
        return;
      }

      currentSongRef.current = song;
      setCurrentSong(song);
      setCurrentTime(0);
      setDuration(song.duration || 0);

      if (audio) {
        audio.src = song.audioUrl;
        audio.load();
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    },
    [pushToast],
  );

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentSong) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          pushToast(
            'error',
            `Could not play "${currentSong.title}". If this song was uploaded earlier, please re-upload it.`,
          );
        });
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentSong, pushToast]);

  const handleNext = useCallback(() => {
    const list = queue.length > 0 ? queue : songs;
    if (!currentSong || list.length === 0) return;
    const idx = list.findIndex((s) => s.id === currentSong.id);
    const nextIdx = getNextTrackIndex(idx, list.length, repeatMode, shuffle);
    if (nextIdx === -1) {
      setIsPlaying(false);
      return;
    }
    const nextSong = list[nextIdx];
    const audio = audioRef.current;
    if (audio) {
      audio.src = nextSong.audioUrl;
      audio.currentTime = 0;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
    setCurrentSong(nextSong);
    setCurrentTime(0);
    setDuration(nextSong.duration || 0);
  }, [currentSong, queue, repeatMode, shuffle, songs]);

  const handlePrevious = useCallback(() => {
    const list = queue.length > 0 ? queue : songs;
    if (!currentSong || list.length === 0) return;
    const idx = list.findIndex((s) => s.id === currentSong.id);
    const prevIdx = getPreviousTrackIndex(idx, list.length, currentTime);
    if (prevIdx === -1) return;
    const prevSong = list[prevIdx];
    const audio = audioRef.current;
    if (audio) {
      if (prevSong.id === currentSong.id) {
        audio.currentTime = 0;
        setCurrentTime(0);
      } else {
        audio.src = prevSong.audioUrl;
        audio.currentTime = 0;
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
        setCurrentSong(prevSong);
        setCurrentTime(0);
        setDuration(prevSong.duration || 0);
      }
    }
  }, [currentSong, currentTime, queue, songs]);

  const handleSeek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = time;
    setCurrentTime(time);
  }, []);

  const handleCycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const resetPlaybackState = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    currentSongRef.current = null;
    setCurrentSong(null);
    setQueue([]);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    isDuckingRef.current = false;
    setIsDucking(false);
  }, []);

  const clearAccountViewState = useCallback(() => {
    resetPlaybackState();
    setSongs([]);
    setPlaylists([]);
    setActivePlaylist(null);
    setSearchQuery('');
    setUploadOpen(false);
    setCreatePlaylistOpen(false);
    setSongForPlaylist(null);
    setAddSongsPickerOpen(false);
    setConfirmState(null);
    setSection('home');
  }, [resetPlaybackState]);

  // Auth actions
  const handleAuthSuccess = useCallback(
    async (profile: UserProfile, _token: string, message: string) => {
      clearAccountViewState();
      setUser(profile);
      setScreen('dashboard');
      pushToast('success', message);
      await Promise.all([loadSongs(), loadPlaylists()]);
    },
    [clearAccountViewState, loadPlaylists, loadSongs, pushToast],
  );

  const handleLogout = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    clearAccountViewState();
    try {
      await apiLogout();
    } catch {
      // Ignore network errors while clearing cookie
    }
    try {
      await signOutFirebase();
    } catch {
      // Ignore if signed in with email/password only
    }
    pushToast('info', 'You have been logged out.');
    setScreen('landing');
    await loadSongs();
  }, [clearAccountViewState, loadSongs, pushToast]);

  const requireAuthPrompt = useCallback(() => {
    setAuthMode('login');
    setScreen('auth');
  }, []);

  // Upload & Delete Song
  const handleUploadSong = useCallback(
    async (formData: FormData) => {
      const res = await apiUploadSong(formData);
      if (!res?.song || typeof res.song.id !== 'number') {
        throw new Error('Upload succeeded but server returned an unexpected response.');
      }
      setSongs((prev) => [
        res.song,
        ...prev.filter((s): s is SongRecord => Boolean(s && typeof s.id === 'number' && s.id !== res.song.id)),
      ]);
      pushToast('success', `"${res.song.title}" was uploaded to your library.`);
    },
    [pushToast],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      if (confirmState.kind === 'song') {
        await apiDeleteSong(confirmState.id);
        setSongs((prev) => prev.filter((s) => s.id !== confirmState.id));
        setQueue((prev) => prev.filter((s) => s.id !== confirmState.id));
        if (currentSong?.id === confirmState.id) {
          const audio = audioRef.current;
          if (audio) {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
          }
          currentSongRef.current = null;
          setCurrentSong(null);
          setIsPlaying(false);
        }
        if (activePlaylist) {
          setActivePlaylist((prev) =>
            prev
              ? {
                  ...prev,
                  songs: prev.songs.filter((s) => s.id !== confirmState.id),
                  songCount: Math.max(0, prev.songCount - 1),
                }
              : null,
          );
        }
        await loadPlaylists();
        pushToast('success', `Deleted "${confirmState.label}".`);
      } else {
        await apiDeletePlaylist(confirmState.id);
        setPlaylists((prev) => prev.filter((p) => p.id !== confirmState.id));
        if (activePlaylist?.id === confirmState.id) {
          setActivePlaylist(null);
        }
        pushToast('success', `Deleted playlist "${confirmState.label}".`);
      }
      setConfirmState(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setConfirmLoading(false);
    }
  }, [activePlaylist, confirmState, currentSong, loadPlaylists, pushToast]);

  // Playlists CRUD
  const handleCreatePlaylist = useCallback(
    async (name: string, coverFile: File | null) => {
      const res = await apiCreatePlaylist(name, coverFile);
      setPlaylists((prev) => [res.playlist, ...prev]);
      pushToast('success', `Playlist "${res.playlist.name}" created.`);
    },
    [pushToast],
  );

  const handleSelectPlaylist = useCallback(
    async (playlistId: number) => {
      setSection('playlists');
      setLoadingPlaylistDetail(true);
      try {
        const res = await apiFetchPlaylistDetail(playlistId);
        setActivePlaylist(res.playlist);
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Failed to open playlist.');
      } finally {
        setLoadingPlaylistDetail(false);
      }
    },
    [pushToast],
  );

  const handleAddSongToPlaylist = useCallback(
    async (playlistId: number, songId: number) => {
      try {
        const res = await apiAddSongToPlaylist(playlistId, songId);
        if (activePlaylist?.id === playlistId) {
          setActivePlaylist(res.playlist);
        }
        await loadPlaylists();
        pushToast('success', 'Song added to playlist.');
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Could not add song.');
      }
    },
    [activePlaylist, loadPlaylists, pushToast],
  );

  const handleRemoveSongFromPlaylist = useCallback(
    async (playlistId: number, songId: number) => {
      try {
        const res = await apiRemoveSongFromPlaylist(playlistId, songId);
        setActivePlaylist(res.playlist);
        await loadPlaylists();
        pushToast('success', 'Song removed from playlist.');
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Could not remove song.');
      }
    },
    [loadPlaylists, pushToast],
  );

  // Derived collections
  const safeSongs = useMemo(
    () =>
      Array.isArray(songs)
        ? songs.filter((s): s is SongRecord => Boolean(s && typeof s.id === 'number'))
        : [],
    [songs],
  );
  const filteredSongs = useMemo(
    () => filterSongsByTitle(safeSongs, searchQuery),
    [safeSongs, searchQuery],
  );
  const uploadedSongs = useMemo(
    () => safeSongs.filter((s) => !s.isSample && user && s.userId === user.id),
    [safeSongs, user],
  );
  const filteredUploadedSongs = useMemo(
    () => filterSongsByTitle(uploadedSongs, searchQuery),
    [uploadedSongs, searchQuery],
  );
  const featuredSongs = useMemo(() => {
    const f = safeSongs.filter((s) => s.isFeatured);
    return f.length > 0 ? f : safeSongs.slice(0, 3);
  }, [safeSongs]);
  const recentSongs = useMemo(() => {
    const withArt = safeSongs.filter((s) => Boolean(s.coverUrl));
    const withoutArt = safeSongs.filter((s) => !s.coverUrl);
    return [...withArt, ...withoutArt].slice(0, 6);
  }, [safeSongs]);

  const greetingName = user?.username || null;
  const navItems: { id: DashboardSection; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'library', label: 'My Music', icon: Library },
    { id: 'playlists', label: 'My Playlists', icon: ListMusic },
    { id: 'recent', label: 'Recently Added', icon: Clock },
  ];

  const handleOpenAddToPlaylist = (song: SongRecord) => {
    if (!user) {
      pushToast('info', 'Please sign in to add songs to playlists.');
      requireAuthPrompt();
      return;
    }
    setSongForPlaylist(song);
  };

  return (
    <>
      {/* Persistent HTML5 audio element mounted once so playback continues across every view */}
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => handleNext()}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onError={(e) => {
          const active = currentSongRef.current;
          if (e.currentTarget.getAttribute('src') && active) {
            setIsPlaying(false);
            pushToast(
              'error',
              `Audio file unavailable for "${active.title}". Please delete and re-upload it.`,
            );
          }
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {authChecking && (
        <div className="min-h-screen bg-[#08090C] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      )}

      {!authChecking && screen === 'landing' && (
        <LandingPage
          sampleSongs={songs}
          onEnterDashboard={(initialSection) => {
            setSection(initialSection || 'home');
            setScreen('dashboard');
          }}
          onPlaySongAndEnter={(song) => {
            setSection('home');
            setScreen('dashboard');
            playSongFromQueue(song, songs);
          }}
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setScreen('auth');
          }}
        />
      )}

      {!authChecking && screen === 'auth' && (
        <AuthScreen
          mode={authMode}
          onSwitchMode={setAuthMode}
          onSuccess={handleAuthSuccess}
          onBackToLanding={() => setScreen('landing')}
          onContinueGuest={() => {
            setSection('home');
            setScreen('dashboard');
          }}
        />
      )}

      {!authChecking && screen === 'dashboard' && (
        <div className="min-h-screen bg-[#08090C] text-[#F4F5F8] flex">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-white/[0.07] bg-[#0D0F15] pb-24">
            <div className="flex h-16 items-center px-6">
              <BrandMark onClick={() => setSection('home')} />
            </div>

            <nav className="mt-3 flex-1 space-y-1 px-3" aria-label="Primary navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      if (item.id === 'playlists') setActivePlaylist(null);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-violet-600/20 to-blue-600/10 text-white'
                        : 'text-white/60 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-[18px] w-[18px] ${active ? 'text-violet-400' : 'text-white/50'}`}
                      strokeWidth={1.8}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              {user && playlists.length > 0 && (
                <div className="pt-6">
                  <div className="mb-2 flex items-center justify-between px-3.5">
                    <span className="text-xs font-medium text-white/40">Your Playlists</span>
                    <button
                      type="button"
                      onClick={() => setCreatePlaylistOpen(true)}
                      aria-label="Create playlist"
                      className="rounded-md p-1 text-white/40 hover:bg-white/[0.08] hover:text-white transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-0.5 max-h-48 overflow-y-auto">
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => void handleSelectPlaylist(pl.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-1.5 text-left text-xs transition-colors ${
                          section === 'playlists' && activePlaylist?.id === pl.id
                            ? 'bg-white/[0.08] text-white'
                            : 'text-white/55 hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{pl.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </nav>

            <div className="border-t border-white/[0.07] p-3">
              {user ? (
                <div className="space-y-2">
                  <div className="px-3 py-1.5">
                    <p className="truncate text-sm font-semibold text-white">{user.username}</p>
                    <p className="truncate text-xs text-white/45">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-white/65 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={requireAuthPrompt}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#08090C] hover:bg-white/90 transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Login / Register</span>
                </button>
              )}
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileNavOpen && (
            <div
              className="fixed inset-0 z-50 bg-black/70 lg:hidden backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
              role="presentation"
            >
              <aside
                onClick={(e) => e.stopPropagation()}
                className="flex h-full w-64 flex-col bg-[#0D0F15] p-4 shadow-2xl"
              >
                <div className="flex items-center justify-between pb-4 border-b border-white/[0.07]">
                  <BrandMark
                    onClick={() => {
                      setSection('home');
                      setMobileNavOpen(false);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    aria-label="Close navigation menu"
                    className="rounded-lg p-1.5 text-white/60 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="mt-4 flex-1 space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSection(item.id);
                          if (item.id === 'playlists') setActivePlaylist(null);
                          setMobileNavOpen(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-violet-600/20 text-white'
                            : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="border-t border-white/[0.07] pt-3">
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        void handleLogout();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/70 hover:bg-white/[0.06] hover:text-white"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Logout</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        requireAuthPrompt();
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#08090C]"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>Login / Register</span>
                    </button>
                  )}
                </div>
              </aside>
            </div>
          )}

          {/* Main Content Area */}
          <div className="flex flex-1 flex-col min-w-0 lg:pl-64 pb-28">
            {/* Top Bar */}
            <header className="sticky top-0 z-20 flex h-14 md:h-16 items-center justify-between gap-4 border-b border-white/[0.06] bg-[#08090C]/85 px-4 sm:px-6 lg:px-8 backdrop-blur-xl">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden rounded-lg p-2 text-white/70 hover:bg-white/[0.08] hover:text-white"
                >
                  <Menu className="h-5 w-5" />
                </button>

                <div className="relative w-full max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search songs by title..."
                    aria-label="Search songs by title"
                    className="w-full rounded-full border border-white/[0.09] bg-[#12151E] py-2 pl-10 pr-9 text-sm text-white placeholder-white/40 focus:border-violet-500/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/45 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      pushToast('info', 'Please sign in to upload music.');
                      requireAuthPrompt();
                      return;
                    }
                    setUploadOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-all hover:brightness-110"
                >
                  <Upload className="h-4 w-4" />
                  <span className="hidden sm:inline">Upload</span>
                </button>
              </div>
            </header>

            <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 max-w-[1400px] w-full mx-auto">
              {songsError && (
                <div
                  role="alert"
                  className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                >
                  <span>{songsError}</span>
                  <button
                    type="button"
                    onClick={() => void loadSongs()}
                    className="shrink-0 rounded-lg bg-rose-500/20 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500/30"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Search results take priority when typing */}
              {searchQuery.trim() ? (
                <section className="space-y-5">
                  <div className="flex items-end justify-between gap-4 border-b border-white/[0.07] pb-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                        Search Results
                      </h1>
                      <p className="mt-1 text-sm text-white/55">
                        {filteredSongs.length}{' '}
                        {filteredSongs.length === 1 ? 'match' : 'matches'} for &ldquo;
                        {searchQuery.trim()}&rdquo;
                      </p>
                    </div>
                  </div>

                  {filteredSongs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/12 py-16 text-center">
                      <Search className="mx-auto h-9 w-9 text-white/30" strokeWidth={1.6} />
                      <p className="mt-4 text-base font-medium text-white">No songs found</p>
                      <p className="mt-1 text-sm text-white/55">
                        Try searching with a different song title or clear your search filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="mt-5 rounded-full bg-white/10 px-5 py-2 text-sm font-medium text-white hover:bg-white/15 transition-colors"
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                      {filteredSongs.map((song) => (
                        <SongCard
                          key={song.id}
                          song={song}
                          isCurrent={currentSong?.id === song.id}
                          isPlaying={isPlaying}
                          onPlayToggle={(s) => playSongFromQueue(s, filteredSongs)}
                          onAddToPlaylist={handleOpenAddToPlaylist}
                          onDelete={
                            user && song.userId === user.id
                              ? (s) => setConfirmState({ kind: 'song', id: s.id, label: s.title })
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>
              ) : section === 'home' ? (
                <div className="space-y-10">
                  {/* Welcome Header */}
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        {greetingName ? `Welcome back, ${greetingName}` : 'Welcome to SoundSync'}
                      </h1>
                      <p className="mt-1 text-sm text-white/55">
                        Stream curated tracks, upload your own audio, and organize playlists effortlessly.
                      </p>
                    </div>
                  </div>

                  {/* Featured Spotlight Card */}
                  {featuredSongs.length > 0 && (
                    <section>
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="font-display text-lg font-semibold text-white">
                          Featured Music
                        </h2>
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        {featuredSongs.slice(0, 3).map((song) => {
                          const active = currentSong?.id === song.id;
                          return (
                            <button
                              key={song.id}
                              type="button"
                              onClick={() => playSongFromQueue(song, songs)}
                              aria-label={active && isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
                              className={`group relative flex items-center gap-4 overflow-hidden rounded-2xl border p-3 text-left transition-all ${
                                active
                                  ? 'border-violet-500/55 bg-gradient-to-br from-[#201e38] to-[#131524]'
                                  : 'border-white/[0.08] bg-gradient-to-br from-[#171928] to-[#101219] hover:border-violet-500/40'
                              }`}
                            >
                              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/[0.07]">
                                <CoverArt
                                  src={song.coverUrl}
                                  title={song.title}
                                  theme={song.coverTheme}
                                  className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-display text-base font-semibold text-white">
                                  {song.title}
                                </p>
                                <p className="mt-1 text-xs text-white/50 font-mono tabular-nums">
                                  {formatDuration(song.duration)} · {song.fileType.toUpperCase()}
                                </p>
                              </div>
                              <span
                                className={`mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg transition-transform group-hover:scale-105 ${
                                  active ? 'opacity-100' : 'opacity-90'
                                }`}
                              >
                                {active && isPlaying ? (
                                  <Pause className="h-4 w-4 fill-current" />
                                ) : (
                                  <Play className="h-4 w-4 fill-current ml-0.5" />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Recently Added */}
                  <section>
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-display text-lg font-semibold text-white">
                        Recently Added
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSection('recent')}
                        className="text-xs font-medium text-violet-400 hover:text-violet-300 transition-colors"
                      >
                        View all
                      </button>
                    </div>
                    {loadingSongs ? (
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <div
                            key={i}
                            className="aspect-[4/5] animate-pulse rounded-2xl bg-white/[0.04]"
                          />
                        ))}
                      </div>
                    ) : recentSongs.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/12 bg-[#101218]/60 py-10 px-6 text-center">
                        <p className="text-sm text-white/60">
                          No songs in your library yet. Upload an MP3 or WAV track to start listening.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              requireAuthPrompt();
                              return;
                            }
                            setUploadOpen(true);
                          }}
                          className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{user ? 'Upload Music' : 'Login to Upload'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                        {recentSongs.slice(0, 5).map((song) => (
                          <SongCard
                            key={song.id}
                            song={song}
                            isCurrent={currentSong?.id === song.id}
                            isPlaying={isPlaying}
                            onPlayToggle={(s) => playSongFromQueue(s, songs)}
                            onAddToPlaylist={handleOpenAddToPlaylist}
                            onDelete={
                              user && song.userId === user.id
                                ? (s) =>
                                    setConfirmState({ kind: 'song', id: s.id, label: s.title })
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* My Playlists Preview */}
                  {user && (
                    <section>
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="font-display text-lg font-semibold text-white">
                          My Playlists
                        </h2>
                        <button
                          type="button"
                          onClick={() => setCreatePlaylistOpen(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 hover:text-violet-300 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>New playlist</span>
                        </button>
                      </div>
                      {playlists.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-white/10 bg-[#101218]/60 p-6 flex flex-wrap items-center justify-between gap-4">
                          <p className="text-sm text-white/60">
                            Create your first playlist to organize favourite tracks together.
                          </p>
                          <button
                            type="button"
                            onClick={() => setCreatePlaylistOpen(true)}
                            className="rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors"
                          >
                            Create Playlist
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                          {playlists.slice(0, 5).map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => void handleSelectPlaylist(pl.id)}
                              className="group rounded-2xl border border-white/[0.06] bg-[#101218] p-3 text-left transition-all hover:border-white/[0.12] hover:bg-[#151822]"
                            >
                              <div className="aspect-square w-full overflow-hidden rounded-xl">
                                <PlaylistCoverArt
                                  name={pl.name}
                                  coverUrl={pl.coverUrl}
                                  previewCovers={pl.previewCovers}
                                  className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                                />
                              </div>
                              <p className="mt-3 truncate font-display text-sm font-semibold text-white">
                                {pl.name}
                              </p>
                              <p className="mt-0.5 text-xs text-white/45 font-mono tabular-nums">
                                {pl.songCount} {pl.songCount === 1 ? 'song' : 'songs'}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* All Songs */}
                  <section>
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-display text-lg font-semibold text-white">All Songs</h2>
                      <span className="text-xs text-white/45 font-mono tabular-nums">
                        {songs.length} tracks
                      </span>
                    </div>
                    {songs.length === 0 && !loadingSongs ? (
                      <div className="rounded-2xl border border-dashed border-white/12 py-12 text-center text-sm text-white/55">
                        No songs available yet. Upload your first track to begin listening.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {songs.map((song, idx) => (
                          <SongRow
                            key={song.id}
                            index={idx}
                            song={song}
                            isCurrent={currentSong?.id === song.id}
                            isPlaying={isPlaying}
                            onPlayToggle={(s) => playSongFromQueue(s, songs)}
                            onAddToPlaylist={handleOpenAddToPlaylist}
                            onRemove={
                              user && song.userId === user.id
                                ? (s) =>
                                    setConfirmState({ kind: 'song', id: s.id, label: s.title })
                                : undefined
                            }
                            removeLabel={`Delete ${song.title}`}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              ) : section === 'library' ? (
                <div className="space-y-8">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        My Music
                      </h1>
                      <p className="mt-1 text-sm text-white/55">
                        Manage your uploaded MP3 and WAV tracks with custom cover art.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          pushToast('info', 'Please sign in to upload music.');
                          requireAuthPrompt();
                          return;
                        }
                        setUploadOpen(true);
                      }}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Upload Music</span>
                    </button>
                  </div>

                  {!user ? (
                    <div className="rounded-2xl border border-dashed border-white/12 bg-[#101218]/60 px-6 py-16 text-center">
                      <Upload className="mx-auto h-10 w-10 text-violet-400/80" strokeWidth={1.6} />
                      <h2 className="mt-4 font-display text-xl font-semibold text-white">
                        Sign in to upload your personal tracks
                      </h2>
                      <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
                        Uploaded MP3 and WAV files stay securely saved to your SoundSync account.
                      </p>
                      <button
                        type="button"
                        onClick={requireAuthPrompt}
                        className="mt-6 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-[#08090C] hover:bg-white/90 transition-colors"
                      >
                        Login or Register
                      </button>
                    </div>
                  ) : filteredUploadedSongs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/12 bg-[#101218]/60 px-6 py-16 text-center">
                      <Upload className="mx-auto h-10 w-10 text-white/35" strokeWidth={1.6} />
                      <p className="mt-4 text-base font-medium text-white">No uploaded songs yet</p>
                      <p className="mt-1 text-sm text-white/55">
                        Upload an MP3 or WAV audio file to grow your personal collection.
                      </p>
                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="mt-5 inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
                      >
                        <Upload className="h-4 w-4" />
                        <span>Upload First Song</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                      {filteredUploadedSongs.map((song) => (
                        <SongCard
                          key={song.id}
                          song={song}
                          isCurrent={currentSong?.id === song.id}
                          isPlaying={isPlaying}
                          onPlayToggle={(s) => playSongFromQueue(s, filteredUploadedSongs)}
                          onAddToPlaylist={handleOpenAddToPlaylist}
                          onDelete={(s) =>
                            setConfirmState({ kind: 'song', id: s.id, label: s.title })
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : section === 'playlists' ? (
                <PlaylistsView
                  isAuthenticated={Boolean(user)}
                  playlists={playlists}
                  activePlaylist={activePlaylist}
                  loadingDetail={loadingPlaylistDetail}
                  currentSongId={currentSong?.id ?? null}
                  isPlaying={isPlaying}
                  onRequireAuth={requireAuthPrompt}
                  onOpenCreate={() => setCreatePlaylistOpen(true)}
                  onSelectPlaylist={(id) => void handleSelectPlaylist(id)}
                  onBackToGrid={() => setActivePlaylist(null)}
                  onPlayPlaylist={(list, startIndex = 0) => {
                    if (list[startIndex]) playSongFromQueue(list[startIndex], list);
                  }}
                  onPlayToggleSong={(song, list) => playSongFromQueue(song, list)}
                  onOpenAddSongs={() => setAddSongsPickerOpen(true)}
                  onRemoveSong={(plId, songId) => void handleRemoveSongFromPlaylist(plId, songId)}
                  onRequestDeletePlaylist={(pl) =>
                    setConfirmState({ kind: 'playlist', id: pl.id, label: pl.name })
                  }
                />
              ) : (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      Recently Added
                    </h1>
                    <p className="mt-1 text-sm text-white/55">
                      Newest tracks added to SoundSync, sorted chronologically.
                    </p>
                  </div>
                  {songs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/12 bg-[#101218]/60 py-14 px-6 text-center text-sm text-white/55">
                      No songs added yet. Upload an MP3 or WAV track to see it here.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {songs.map((song, idx) => (
                        <SongRow
                          key={song.id}
                          index={idx}
                          song={song}
                          isCurrent={currentSong?.id === song.id}
                          isPlaying={isPlaying}
                          onPlayToggle={(s) => playSongFromQueue(s, songs)}
                          onAddToPlaylist={handleOpenAddToPlaylist}
                          onRemove={
                            user && song.userId === user.id
                              ? (s) => setConfirmState({ kind: 'song', id: s.id, label: s.title })
                              : undefined
                          }
                          removeLabel={`Delete ${song.title}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </main>
          </div>

          {/* Fixed Bottom Persistent Player */}
          <MusicPlayerBar
            currentSong={currentSong}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            isMuted={isMuted}
            isDucking={isDucking}
            repeatMode={repeatMode}
            shuffle={shuffle}
            onTogglePlay={handleTogglePlay}
            onNext={handleNext}
            onPrevious={handlePrevious}
            onSeek={handleSeek}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onDuckChange={handleDuckChange}
            onCycleRepeat={handleCycleRepeat}
            onToggleShuffle={() => setShuffle((prev) => !prev)}
          />
        </div>
      )}

      {/* Modals */}
      <UploadSongModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={handleUploadSong}
      />
      <CreatePlaylistModal
        open={createPlaylistOpen}
        onClose={() => setCreatePlaylistOpen(false)}
        onCreate={handleCreatePlaylist}
      />
      <AddToPlaylistModal
        song={songForPlaylist}
        playlists={playlists}
        onClose={() => setSongForPlaylist(null)}
        onSelectPlaylist={handleAddSongToPlaylist}
        onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
      />
      {activePlaylist && (
        <AddSongsPickerModal
          open={addSongsPickerOpen}
          playlistName={activePlaylist.name}
          allSongs={songs}
          existingSongIds={new Set(activePlaylist.songs.map((s) => s.id))}
          onClose={() => setAddSongsPickerOpen(false)}
          onAddSong={(songId) => handleAddSongToPlaylist(activePlaylist.id, songId)}
        />
      )}
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'playlist' ? 'Delete playlist?' : 'Delete uploaded song?'
        }
        message={
          confirmState?.kind === 'playlist'
            ? `Are you sure you want to delete "${confirmState.label}"? Songs inside it will stay in your library.`
            : `Are you sure you want to permanently delete "${confirmState?.label}"? This cannot be undone.`
        }
        confirmLabel="Delete"
        loading={confirmLoading}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!confirmLoading) setConfirmState(null);
        }}
      />
    </>
  );
}
