import { ArrowRight, ListMusic, Play, Upload, Waves } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { CoverArt } from './CoverArt';
import { formatDuration, type SongRecord } from '../utils/audioLogic';

const HERO_IMAGE = '/src/assets/images/hero_soundsync_studio_1797667907471.jpg';

interface LandingPageProps {
  sampleSongs: SongRecord[];
  onEnterDashboard: (initialSection?: 'home' | 'library' | 'playlists') => void;
  onPlaySongAndEnter: (song: SongRecord) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function LandingPage({
  sampleSongs,
  onEnterDashboard,
  onPlaySongAndEnter,
  onOpenAuth,
}: LandingPageProps) {
  const showcaseSongs = [...sampleSongs]
    .sort((a, b) => {
      const aScore = (a.isFeatured ? 2 : 0) + (a.coverUrl ? 1 : 0);
      const bScore = (b.isFeatured ? 2 : 0) + (b.coverUrl ? 1 : 0);
      return bScore - aScore;
    })
    .slice(0, 4);

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F4F5F8] flex flex-col">
      {/* Top Bar Contract: 3 zones (Brand — concise nav links — 1 primary action) */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#08090C]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
          <BrandMark onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-white/70">
            <button
              type="button"
              onClick={() => onEnterDashboard('home')}
              className="whitespace-nowrap shrink-0 hover:text-white transition-colors"
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard('library')}
              className="whitespace-nowrap shrink-0 hover:text-white transition-colors"
            >
              My Music
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard('playlists')}
              className="whitespace-nowrap shrink-0 hover:text-white transition-colors"
            >
              Playlists
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="whitespace-nowrap shrink-0 hover:text-white transition-colors"
            >
              Login
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="md:hidden whitespace-nowrap shrink-0 px-3 py-2 text-sm font-medium text-white/80 hover:text-white transition-colors"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="whitespace-nowrap shrink-0 rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#08090C] hover:bg-white/90 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              Register
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0">
            <img
              src={HERO_IMAGE}
              alt="Dark architectural music listening room with subtle violet and blue studio lighting"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center opacity-60"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/70 to-[#08090C]/45" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#08090C]/92 via-[#08090C]/55 to-transparent" />
          </div>

          <div className="relative mx-auto max-w-7xl px-6 py-24 sm:py-32 lg:px-8 lg:py-40">
            <div className="max-w-2xl">
              <h1
                className="font-display font-bold tracking-tight text-white"
                style={{
                  fontSize: 'clamp(2.5rem, 5vw, 4.25rem)',
                  lineHeight: 1.06,
                  textWrap: 'balance',
                }}
              >
                Your Music. Your World.
              </h1>
              <p className="mt-6 max-w-xl text-base sm:text-lg leading-relaxed text-white/75">
                Discover, play and organize your favourite music with SoundSync.
              </p>

              <div className="mt-10 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onEnterDashboard('home')}
                  className="group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 px-8 py-4 text-sm font-bold tracking-wide text-white shadow-xl shadow-indigo-950/60 transition-transform duration-150 hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <span>LET&apos;S GO</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/[0.1]"
                >
                  Sign In
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Featured Tracks Preview */}
        {showcaseSongs.length > 0 && (
          <section className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
            <div className="flex items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                  Featured Listening
                </h2>
                <p className="mt-1 text-sm text-white/55">
                  Press play on any track to launch the SoundSync player immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterDashboard('home')}
                className="whitespace-nowrap shrink-0 text-sm font-medium text-violet-400 hover:text-violet-300 transition-colors"
              >
                Explore all songs
              </button>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-5 lg:grid-cols-4">
              {showcaseSongs.map((song) => (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => onPlaySongAndEnter(song)}
                  className="group text-left rounded-2xl bg-[#101218] p-3.5 border border-white/[0.06] transition-all duration-150 hover:bg-[#161923] hover:border-white/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl">
                    <CoverArt
                      src={song.coverUrl}
                      title={song.title}
                      theme={song.coverTheme}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-black/25 opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                    <span className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg translate-y-2 opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="mt-3.5 min-w-0">
                    <p className="truncate font-display text-[15px] font-semibold text-white">
                      {song.title}
                    </p>
                    <p className="mt-0.5 text-xs text-white/50 font-mono tabular-nums">
                      {formatDuration(song.duration)} · {song.fileType.toUpperCase()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Quiet Editorial Pillars */}
        <section className="border-t border-white/[0.06] bg-[#0B0D12]">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-16 md:grid-cols-3 lg:px-8">
            <div>
              <Waves className="h-5 w-5 text-violet-400" strokeWidth={1.8} />
              <h3 className="mt-4 font-display text-lg font-semibold text-white">
                Continuous Playback
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">
                Keep listening without interruption as you search your library, upload new audio, or organize playlists.
              </p>
            </div>
            <div>
              <Upload className="h-5 w-5 text-indigo-400" strokeWidth={1.8} />
              <h3 className="mt-4 font-display text-lg font-semibold text-white">
                Personal Audio Uploads
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">
                Add MP3 and WAV tracks with custom cover art directly to your private cloud-backed library.
              </p>
            </div>
            <div>
              <ListMusic className="h-5 w-5 text-blue-400" strokeWidth={1.8} />
              <h3 className="mt-4 font-display text-lg font-semibold text-white">
                Curated Playlists
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">
                Build focused listening collections, reorder tracks with one click, and play entire sequences back-to-back.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06] bg-[#08090C]">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-6 py-6 text-xs text-white/45 lg:px-8">
          <span>SoundSync Music Streaming</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onEnterDashboard('home')}
              className="hover:text-white/80 transition-colors"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-white/80 transition-colors"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="hover:text-white/80 transition-colors"
            >
              Create Account
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
