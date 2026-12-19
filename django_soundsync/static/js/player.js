(function () {
  'use strict';

  const DUCKED_VOLUME_LEVEL = 0.1;
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';
  const initialRaw = document.getElementById('soundsync-initial-state')?.textContent || '{}';
  let initial = {};
  try {
    initial = JSON.parse(initialRaw);
  } catch {
    initial = {};
  }

  const state = {
    user: initial.user || null,
    songs: Array.isArray(initial.songs) ? initial.songs : [],
    playlists: Array.isArray(initial.playlists) ? initial.playlists : [],
    section: initial.initialSection || 'home',
    activePlaylist: null,
    searchQuery: '',
    queue: Array.isArray(initial.songs) ? [...initial.songs] : [],
    currentSong: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.8,
    isMuted: false,
    isDucking: false,
    repeatMode: 'off',
    shuffle: false,
    songForPlaylist: null,
    confirmState: null,
    detectedDuration: 0,
    coverPreviewUrl: null,
  };

  // Elements
  const audio = document.getElementById('ss-audio');
  const mainEl = document.getElementById('dashboard-main');
  const toastStack = document.getElementById('toast-stack');
  const searchInput = document.getElementById('search-input');
  const searchClearBtn = document.getElementById('search-clear-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const sidebarPlaylistsWrap = document.getElementById('sidebar-playlists-wrap');
  const sidebarPlaylistsList = document.getElementById('sidebar-playlists-list');

  // Player elements
  const playerCover = document.getElementById('player-cover');
  const playerTitle = document.getElementById('player-title');
  const playerTimeCompact = document.getElementById('player-time-compact');
  const mobileProgressFill = document.getElementById('mobile-progress-fill');
  const progressFill = document.getElementById('progress-fill');
  const seekSlider = document.getElementById('seek-slider');
  const timeCurrent = document.getElementById('time-current');
  const timeDuration = document.getElementById('time-duration');
  const btnPrev = document.getElementById('btn-prev');
  const btnPlayPause = document.getElementById('btn-play-pause');
  const btnNext = document.getElementById('btn-next');
  const btnShuffle = document.getElementById('btn-shuffle');
  const btnRepeat = document.getElementById('btn-repeat');
  const iconPlay = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  const btnDuck = document.getElementById('btn-duck');
  const btnMute = document.getElementById('btn-mute');
  const iconVol = document.getElementById('icon-vol');
  const iconMuted = document.getElementById('icon-muted');
  const volumeSlider = document.getElementById('volume-slider');
  const volumeFill = document.getElementById('volume-fill');
  const volumePct = document.getElementById('volume-pct');

  // Safe helpers
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function safeUrl(url) {
    if (typeof url !== 'string' || !url) return null;
    if (url.startsWith('/')) return url;
    try {
      const parsed = new URL(url, window.location.origin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
    } catch {
      return null;
    }
    return null;
  }

  function staticSvg(markup) {
    const wrap = document.createElement('span');
    wrap.style.display = 'inline-flex';
    wrap.style.alignItems = 'center';
    wrap.style.justifyContent = 'center';
    wrap.innerHTML = markup; // Static icon literals only — never user data
    return wrap.firstChild || wrap;
  }

  const ICONS = {
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="margin-left:2px" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    listPlus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/></svg>',
    trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
    music: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" class="cover-icon" aria-hidden="true"><circle cx="8" cy="18" r="4"/><path d="M12 18V2l7 4"/></svg>',
    listMusic: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" class="cover-icon" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>',
    repeat: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    repeat1: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>',
  };

  function formatDuration(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function formatAddedDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Recently';
    const mins = Math.floor((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return mins + 'm ago';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    const days = Math.floor(hrs / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7) return days + 'd ago';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function computeEffectiveVolume() {
    if (state.isMuted) return 0;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(state.volume) ? state.volume : 0));
    return state.isDucking ? Math.min(clamped, DUCKED_VOLUME_LEVEL) : clamped;
  }

  function toast(type, message) {
    if (!toastStack) return;
    const item = el('div', 'toast-item ' + type);
    item.setAttribute('role', 'status');
    const body = el('div');
    const label = type === 'success' ? 'Done' : type === 'error' ? 'Error' : 'Notice';
    body.appendChild(el('p', 'toast-label', label));
    body.appendChild(el('p', 'toast-msg', message));
    const dismiss = el('button', 'toast-dismiss', '×');
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', 'Dismiss notification');
    dismiss.addEventListener('click', () => item.remove());
    item.append(body, dismiss);
    toastStack.appendChild(item);
    window.setTimeout(() => item.remove(), 4200);
  }

  function buildEqBars() {
    const wrap = el('span', 'eq-bars');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.append(el('span', 'eq-bar-1'), el('span', 'eq-bar-2'), el('span', 'eq-bar-3'));
    return wrap;
  }

  function buildCoverNode(song, isSmall) {
    const valid = safeUrl(song?.coverUrl);
    if (valid) {
      const img = el('img', 'cover-img');
      img.src = valid;
      img.alt = 'Cover artwork for ' + (song?.title || 'track');
      img.addEventListener('error', () => {
        const fb = buildCoverFallback(song?.coverTheme, isSmall, false);
        img.replaceWith(fb);
      });
      return img;
    }
    return buildCoverFallback(song?.coverTheme, isSmall, false);
  }

  function buildCoverFallback(theme, isSmall, isPlaylist) {
    const allowedThemes = new Set([
      'violet-obsidian', 'cobalt-midnight', 'indigo-slate',
      'obsidian-blue', 'violet', 'indigo', 'cobalt', 'slate', 'pearl',
    ]);
    const t = allowedThemes.has(theme) ? theme : 'violet-obsidian';
    const box = el('div', 'cover-fallback theme-' + t);
    const icon = staticSvg(isPlaylist ? ICONS.listMusic : ICONS.music);
    if (isSmall) {
      icon.setAttribute('width', '16');
      icon.setAttribute('height', '16');
    }
    box.appendChild(icon);
    return box;
  }

  function buildPlaylistCover(pl) {
    const direct = safeUrl(pl?.coverUrl);
    if (direct) {
      const img = el('img', 'cover-img');
      img.src = direct;
      img.alt = 'Playlist cover for ' + pl.name;
      return img;
    }
    const previews = Array.isArray(pl?.previewCovers)
      ? pl.previewCovers.map(safeUrl).filter(Boolean)
      : [];
    if (previews.length >= 4) {
      const grid = el('div', 'collage-grid');
      previews.slice(0, 4).forEach((src) => {
        const img = el('img');
        img.src = src;
        img.alt = '';
        grid.appendChild(img);
      });
      return grid;
    }
    if (previews.length > 0) {
      const img = el('img', 'cover-img');
      img.src = previews[0];
      img.alt = 'Playlist cover for ' + pl.name;
      return img;
    }
    return buildCoverFallback('indigo-slate', false, true);
  }

  function openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  // API requests with CSRF header
  async function apiFetch(url, options) {
    const opts = Object.assign({ credentials: 'same-origin' }, options || {});
    opts.headers = Object.assign({ 'X-CSRFToken': csrfToken, 'X-Requested-With': 'XMLHttpRequest' }, opts.headers || {});
    const res = await fetch(url, opts);
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json() : {};
    if (!res.ok) {
      throw new Error(data.error || 'Request failed.');
    }
    return data;
  }

  function syncVolumeUI() {
    const eff = computeEffectiveVolume();
    const pct = Math.round(eff * 100);
    if (audio) audio.volume = eff;
    if (volumeSlider) volumeSlider.value = String(eff);
    if (volumeFill) {
      volumeFill.style.width = pct + '%';
      volumeFill.classList.toggle('ducking', state.isDucking);
    }
    if (volumePct) volumePct.textContent = pct + '%';
    if (iconVol && iconMuted) {
      const muted = state.isMuted || state.volume === 0;
      iconVol.classList.toggle('hidden', muted);
      iconMuted.classList.toggle('hidden', !muted);
    }
    if (btnDuck) {
      btnDuck.classList.toggle('ducking', state.isDucking);
      btnDuck.setAttribute('aria-pressed', state.isDucking ? 'true' : 'false');
      btnDuck.textContent = state.isDucking ? '10%' : "Let's Go";
    }
  }

  function syncPlayerUI() {
    const song = state.currentSong;
    const effDur = state.duration > 0 ? state.duration : (song?.duration || 0);
    const pct = effDur > 0 ? Math.min(100, Math.max(0, (state.currentTime / effDur) * 100)) : 0;

    if (playerTitle) playerTitle.textContent = song ? song.title : 'Select a song to play';
    if (playerTimeCompact) {
      playerTimeCompact.classList.toggle('hidden', !song);
      playerTimeCompact.textContent = formatDuration(state.currentTime) + ' / ' + formatDuration(effDur);
    }
    if (playerCover) {
      playerCover.textContent = '';
      if (song) {
        playerCover.appendChild(buildCoverNode(song, true));
      } else {
        playerCover.appendChild(el('div', 'player-cover-placeholder', '--'));
      }
    }

    if (mobileProgressFill) mobileProgressFill.style.width = pct + '%';
    if (progressFill) progressFill.style.width = pct + '%';
    if (seekSlider) {
      seekSlider.disabled = !song || effDur <= 0;
      seekSlider.max = String(effDur || 100);
      seekSlider.value = String(Math.min(state.currentTime, effDur || 100));
    }
    if (timeCurrent) timeCurrent.textContent = formatDuration(state.currentTime);
    if (timeDuration) timeDuration.textContent = formatDuration(effDur);

    if (btnPrev) btnPrev.disabled = !song;
    if (btnPlayPause) {
      btnPlayPause.disabled = !song;
      btnPlayPause.setAttribute('aria-label', state.isPlaying ? 'Pause' : 'Play');
    }
    if (btnNext) btnNext.disabled = !song;
    if (iconPlay && iconPause) {
      iconPlay.classList.toggle('hidden', state.isPlaying);
      iconPause.classList.toggle('hidden', !state.isPlaying);
    }

    if (btnShuffle) {
      btnShuffle.classList.toggle('active', state.shuffle);
      btnShuffle.setAttribute('aria-pressed', state.shuffle ? 'true' : 'false');
    }
    if (btnRepeat) {
      btnRepeat.classList.toggle('active', state.repeatMode !== 'off');
      btnRepeat.setAttribute('aria-label', 'Repeat mode: ' + state.repeatMode);
      btnRepeat.textContent = '';
      btnRepeat.appendChild(staticSvg(state.repeatMode === 'one' ? ICONS.repeat1 : ICONS.repeat));
    }
    syncVolumeUI();
  }

  function resetPlaybackState() {
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    state.currentSong = null;
    state.queue = [];
    state.isPlaying = false;
    state.currentTime = 0;
    state.duration = 0;
    state.isDucking = false;
    syncPlayerUI();
  }

  function playSong(song, sourceQueue) {
    if (!song || !song.audioUrl) return;
    if (Array.isArray(sourceQueue) && sourceQueue.length > 0) {
      state.queue = [...sourceQueue];
    } else if (!state.queue.some((s) => s.id === song.id)) {
      state.queue = [song, ...state.queue];
    }

    if (state.currentSong && state.currentSong.id === song.id) {
      if (audio.paused) {
        audio.play().catch(() => toast('error', 'Playback could not start. Click play again.'));
      } else {
        audio.pause();
      }
      return;
    }

    const src = safeUrl(song.audioUrl);
    if (!src) return;
    state.currentSong = song;
    state.currentTime = 0;
    state.duration = song.duration || 0;
    audio.src = src;
    audio.currentTime = 0;
    audio.volume = computeEffectiveVolume();
    audio.play().catch(() => toast('error', 'Could not start playback.'));
    syncPlayerUI();
    render();
  }

  function handleNext() {
    const list = state.queue.length > 0 ? state.queue : state.songs;
    if (!state.currentSong || list.length === 0) return;
    const idx = list.findIndex((s) => s.id === state.currentSong.id);
    let nextIdx = -1;
    if (state.repeatMode === 'one') {
      nextIdx = Math.max(0, idx);
    } else if (list.length === 1) {
      nextIdx = state.repeatMode === 'all' ? 0 : -1;
    } else if (state.shuffle) {
      nextIdx = Math.floor(Math.random() * list.length);
      if (nextIdx === idx) nextIdx = (nextIdx + 1) % list.length;
    } else if (idx + 1 < list.length) {
      nextIdx = idx + 1;
    } else if (state.repeatMode === 'all') {
      nextIdx = 0;
    }

    if (nextIdx === -1) {
      state.isPlaying = false;
      syncPlayerUI();
      render();
      return;
    }
    const nextSong = list[nextIdx];
    const src = safeUrl(nextSong.audioUrl);
    if (!src) return;
    state.currentSong = nextSong;
    state.currentTime = 0;
    state.duration = nextSong.duration || 0;
    audio.src = src;
    audio.currentTime = 0;
    audio.play().catch(() => { state.isPlaying = false; syncPlayerUI(); });
    syncPlayerUI();
    render();
  }

  function handlePrev() {
    const list = state.queue.length > 0 ? state.queue : state.songs;
    if (!state.currentSong || list.length === 0) return;
    if (state.currentTime > 3) {
      audio.currentTime = 0;
      state.currentTime = 0;
      syncPlayerUI();
      return;
    }
    const idx = list.findIndex((s) => s.id === state.currentSong.id);
    const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
    const prevSong = list[prevIdx];
    const src = safeUrl(prevSong.audioUrl);
    if (!src) return;
    state.currentSong = prevSong;
    state.currentTime = 0;
    state.duration = prevSong.duration || 0;
    audio.src = src;
    audio.currentTime = 0;
    audio.play().catch(() => { state.isPlaying = false; syncPlayerUI(); });
    syncPlayerUI();
    render();
  }

  function setDucking(active) {
    if (state.isDucking === active) return;
    state.isDucking = active;
    syncVolumeUI();
  }

  // Let's Go hold-to-duck button (pointer capture + window release safety)
  if (btnDuck) {
    btnDuck.addEventListener('pointerdown', (e) => {
      try { btnDuck.setPointerCapture?.(e.pointerId); } catch {}
      setDucking(true);
    });
    btnDuck.addEventListener('pointerup', () => setDucking(false));
    btnDuck.addEventListener('pointercancel', () => setDucking(false));
    btnDuck.addEventListener('lostpointercapture', () => setDucking(false));
    btnDuck.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        setDucking(true);
      }
    });
    btnDuck.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setDucking(false);
      }
    });
    btnDuck.addEventListener('blur', () => setDucking(false));
    btnDuck.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  window.addEventListener('pointerup', () => { if (state.isDucking) setDucking(false); });
  window.addEventListener('pointercancel', () => { if (state.isDucking) setDucking(false); });
  window.addEventListener('blur', () => { if (state.isDucking) setDucking(false); });

  // Audio events
  audio?.addEventListener('timeupdate', () => {
    state.currentTime = audio.currentTime;
    syncPlayerUI();
  });
  audio?.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      state.duration = audio.duration;
      syncPlayerUI();
    }
  });
  audio?.addEventListener('play', () => {
    state.isPlaying = true;
    syncPlayerUI();
    render();
  });
  audio?.addEventListener('pause', () => {
    state.isPlaying = false;
    syncPlayerUI();
    render();
  });
  audio?.addEventListener('ended', handleNext);
  audio?.addEventListener('error', () => {
    if (audio.getAttribute('src') && state.currentSong) {
      state.isPlaying = false;
      syncPlayerUI();
      toast('error', 'Could not play "' + state.currentSong.title + '".');
    }
  });

  // Control wiring
  btnPlayPause?.addEventListener('click', () => {
    if (!state.currentSong) return;
    if (audio.paused) audio.play().catch(() => toast('error', 'Playback could not start.'));
    else audio.pause();
  });
  btnNext?.addEventListener('click', handleNext);
  btnPrev?.addEventListener('click', handlePrev);
  seekSlider?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    audio.currentTime = val;
    state.currentTime = val;
    syncPlayerUI();
  });
  volumeSlider?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.volume = val;
    if (val > 0 && state.isMuted) state.isMuted = false;
    syncVolumeUI();
  });
  btnMute?.addEventListener('click', () => {
    state.isMuted = !state.isMuted;
    syncVolumeUI();
  });
  btnShuffle?.addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    syncPlayerUI();
  });
  btnRepeat?.addEventListener('click', () => {
    state.repeatMode = state.repeatMode === 'off' ? 'all' : state.repeatMode === 'all' ? 'one' : 'off';
    syncPlayerUI();
  });

  // Navigation & Drawer
  function setSection(next) {
    state.section = next;
    if (next === 'playlists') state.activePlaylist = null;
    document.querySelectorAll('.js-nav-btn[data-section]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === next);
    });
    mobileDrawer?.classList.add('hidden');
    render();
  }
  document.querySelectorAll('.js-nav-btn[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => setSection(btn.dataset.section));
  });
  document.getElementById('open-drawer-btn')?.addEventListener('click', () => mobileDrawer?.classList.remove('hidden'));
  document.getElementById('close-drawer-btn')?.addEventListener('click', () => mobileDrawer?.classList.add('hidden'));
  mobileDrawer?.addEventListener('click', (e) => { if (e.target === mobileDrawer) mobileDrawer.classList.add('hidden'); });

  // Logout: always stop audio and unload src BEFORE submitting logout
  document.querySelectorAll('.js-logout-form').forEach((form) => {
    form.addEventListener('submit', () => {
      resetPlaybackState();
      state.songs = [];
      state.playlists = [];
      state.activePlaylist = null;
      state.searchQuery = '';
    });
  });

  // Search
  searchInput?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    searchClearBtn?.classList.toggle('hidden', !state.searchQuery);
    render();
  });
  searchClearBtn?.addEventListener('click', () => {
    state.searchQuery = '';
    searchInput.value = '';
    searchClearBtn.classList.add('hidden');
    render();
  });

  // Modals close
  document.querySelectorAll('.js-close-modal').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.modal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  function requireAuth(msg) {
    if (state.user) return true;
    toast('info', msg || 'Please sign in first.');
    window.location.href = '/login/';
    return false;
  }

  document.querySelectorAll('.js-open-upload').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (requireAuth('Please sign in to upload music.')) openModal('upload-modal');
    });
  });
  document.querySelectorAll('.js-open-create-playlist').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (requireAuth('Please sign in to create playlists.')) openModal('create-playlist-modal');
    });
  });

  // Upload Form
  const uploadAudioInput = document.getElementById('upload-audio-input');
  const uploadCoverInput = document.getElementById('upload-cover-input');
  const uploadTitleInput = document.getElementById('upload-song-title');
  const uploadCoverPreview = document.getElementById('upload-cover-preview');
  const uploadForm = document.getElementById('upload-form');

  uploadAudioInput?.addEventListener('change', () => {
    const file = uploadAudioInput.files?.[0];
    state.detectedDuration = 0;
    document.getElementById('upload-audio-label').textContent = file ? file.name : 'Choose MP3 or WAV';
    document.getElementById('upload-audio-hint').textContent = 'Max 25 MB';
    if (!file) return;
    if (!uploadTitleInput.value.trim()) {
      uploadTitleInput.value = file.name.replace(/\.(mp3|wav)$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 80);
    }
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        state.detectedDuration = Math.round(probe.duration);
        document.getElementById('upload-audio-hint').textContent = 'Duration ' + formatDuration(state.detectedDuration);
      }
      URL.revokeObjectURL(url);
    };
    probe.onerror = () => URL.revokeObjectURL(url);
  });

  uploadCoverInput?.addEventListener('change', () => {
    const file = uploadCoverInput.files?.[0];
    if (state.coverPreviewUrl) URL.revokeObjectURL(state.coverPreviewUrl);
    state.coverPreviewUrl = null;
    document.getElementById('upload-cover-label').textContent = file ? file.name : 'Choose image';
    if (file) {
      state.coverPreviewUrl = URL.createObjectURL(file);
      uploadCoverPreview.src = state.coverPreviewUrl;
      uploadCoverPreview.classList.remove('hidden');
    } else {
      uploadCoverPreview.classList.add('hidden');
    }
  });

  uploadForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('upload-error');
    const submitBtn = document.getElementById('upload-submit-btn');
    errEl.classList.add('hidden');

    const title = uploadTitleInput.value.trim();
    const audioFile = uploadAudioInput.files?.[0];
    const coverFile = uploadCoverInput.files?.[0];
    if (!title) {
      errEl.textContent = 'Song title is required.';
      errEl.classList.remove('hidden');
      return;
    }
    if (!audioFile) {
      errEl.textContent = 'Please choose an MP3 or WAV audio file.';
      errEl.classList.remove('hidden');
      return;
    }

    const fd = new FormData();
    fd.append('title', title);
    fd.append('audio', audioFile);
    if (coverFile) fd.append('cover', coverFile);
    if (state.detectedDuration > 0) fd.append('duration', String(state.detectedDuration));

    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading...';
    try {
      const data = await apiFetch('/api/songs/upload/', { method: 'POST', body: fd });
      if (data.song) {
        state.songs = [data.song, ...state.songs.filter((s) => s.id !== data.song.id)];
        toast('success', '"' + data.song.title + '" was uploaded to your library.');
      }
      uploadForm.reset();
      state.detectedDuration = 0;
      document.getElementById('upload-audio-label').textContent = 'Choose MP3 or WAV';
      document.getElementById('upload-audio-hint').textContent = 'Max 25 MB';
      document.getElementById('upload-cover-label').textContent = 'Choose image';
      uploadCoverPreview.classList.add('hidden');
      closeModal('upload-modal');
      render();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Upload Song';
    }
  });

  // Create Playlist Form
  document.getElementById('create-playlist-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('create-pl-error');
    const nameInput = document.getElementById('playlist-name-input');
    const coverInput = document.getElementById('playlist-cover-input');
    const submitBtn = document.getElementById('create-pl-submit-btn');
    errEl.classList.add('hidden');

    const name = nameInput.value.trim();
    if (!name) {
      errEl.textContent = 'Enter a playlist name.';
      errEl.classList.remove('hidden');
      return;
    }

    const fd = new FormData();
    fd.append('name', name);
    if (coverInput.files?.[0]) fd.append('cover', coverInput.files[0]);

    submitBtn.disabled = true;
    try {
      const data = await apiFetch('/api/playlists/', { method: 'POST', body: fd });
      if (data.playlist) {
        state.playlists = [data.playlist, ...state.playlists];
        toast('success', 'Playlist "' + data.playlist.name + '" created.');
      }
      e.target.reset();
      closeModal('create-playlist-modal');
      renderSidebarPlaylists();
      render();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Add to Playlist Modal
  function openAddToPlaylistModal(song) {
    if (!requireAuth('Please sign in to add songs to playlists.')) return;
    state.songForPlaylist = song;
    document.getElementById('add-to-pl-desc').textContent = 'Choose a playlist for "' + song.title + '".';
    const body = document.getElementById('add-to-pl-body');
    body.textContent = '';

    if (state.playlists.length === 0) {
      const box = el('div', 'empty-box');
      box.appendChild(el('p', 'empty-sub', 'You have no playlists yet.'));
      const btn = el('button', 'btn-violet empty-cta', 'Create Playlist');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        closeModal('add-to-playlist-modal');
        openModal('create-playlist-modal');
      });
      box.appendChild(btn);
      body.appendChild(box);
    } else {
      const list = el('div', 'picker-list');
      state.playlists.forEach((pl) => {
        const row = el('button', 'picker-row');
        row.type = 'button';
        const thumb = el('div', 'picker-thumb');
        thumb.appendChild(buildPlaylistCover(pl));
        const meta = el('div', 'row-meta');
        meta.appendChild(el('p', 'row-title', pl.name));
        meta.appendChild(el('p', 'row-sub mono tabular', pl.songCount + (pl.songCount === 1 ? ' song' : ' songs')));
        row.append(thumb, meta, el('span', '', '+'));
        row.addEventListener('click', async () => {
          try {
            const data = await apiFetch('/api/playlists/' + pl.id + '/songs/', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ songId: song.id }),
            });
            if (state.activePlaylist?.id === pl.id) state.activePlaylist = data.playlist;
            await refreshPlaylists();
            toast('success', 'Song added to playlist.');
            closeModal('add-to-playlist-modal');
            render();
          } catch (err) {
            toast('error', err.message);
          }
        });
        list.appendChild(row);
      });
      body.appendChild(list);
    }
    openModal('add-to-playlist-modal');
  }

  // Add Songs Picker Modal
  const pickerSearch = document.getElementById('picker-search-input');
  function renderPickerList() {
    if (!state.activePlaylist) return;
    document.getElementById('picker-heading').textContent = 'Add songs to ' + state.activePlaylist.name;
    const container = document.getElementById('picker-song-list');
    container.textContent = '';
    const existing = new Set((state.activePlaylist.songs || []).map((s) => s.id));
    const q = (pickerSearch.value || '').trim().toLowerCase();
    const matches = state.songs.filter((s) => !q || s.title.toLowerCase().includes(q));
    if (matches.length === 0) {
      container.appendChild(el('p', 'empty-sub', 'No matching songs found.'));
      return;
    }
    matches.forEach((song) => {
      const row = el('div', 'picker-row');
      const thumb = el('div', 'picker-thumb');
      thumb.appendChild(buildCoverNode(song, true));
      const meta = el('div', 'row-meta');
      meta.appendChild(el('p', 'row-title', song.title));
      meta.appendChild(el('p', 'row-sub mono tabular', formatDuration(song.duration)));
      const already = existing.has(song.id);
      const btn = el('button', already ? 'btn-soft-pill' : 'btn-violet', already ? 'Added' : 'Add');
      btn.type = 'button';
      btn.disabled = already;
      btn.style.padding = '6px 14px';
      btn.style.fontSize = '12px';
      btn.addEventListener('click', async () => {
        try {
          const data = await apiFetch('/api/playlists/' + state.activePlaylist.id + '/songs/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ songId: song.id }),
          });
          state.activePlaylist = data.playlist;
          await refreshPlaylists();
          renderPickerList();
          render();
          toast('success', 'Song added to playlist.');
        } catch (err) {
          toast('error', err.message);
        }
      });
      row.append(thumb, meta, btn);
      container.appendChild(row);
    });
  }
  pickerSearch?.addEventListener('input', renderPickerList);

  // Confirm Delete Modal
  function openConfirm(kind, id, label) {
    state.confirmState = { kind, id, label };
    document.getElementById('confirm-heading').textContent =
      kind === 'playlist' ? 'Delete playlist?' : 'Delete uploaded song?';
    document.getElementById('confirm-message').textContent =
      kind === 'playlist'
        ? 'Are you sure you want to delete "' + label + '"? Songs inside it will stay in your library.'
        : 'Are you sure you want to permanently delete "' + label + '"? This cannot be undone.';
    openModal('confirm-modal');
  }
  document.getElementById('confirm-delete-btn')?.addEventListener('click', async () => {
    const target = state.confirmState;
    if (!target) return;
    try {
      if (target.kind === 'song') {
        await apiFetch('/api/songs/' + target.id + '/', { method: 'DELETE' });
        state.songs = state.songs.filter((s) => s.id !== target.id);
        state.queue = state.queue.filter((s) => s.id !== target.id);
        if (state.currentSong?.id === target.id) resetPlaybackState();
        if (state.activePlaylist) {
          state.activePlaylist.songs = (state.activePlaylist.songs || []).filter((s) => s.id !== target.id);
          state.activePlaylist.songCount = state.activePlaylist.songs.length;
        }
        await refreshPlaylists();
        toast('success', 'Deleted "' + target.label + '".');
      } else {
        await apiFetch('/api/playlists/' + target.id + '/', { method: 'DELETE' });
        state.playlists = state.playlists.filter((p) => p.id !== target.id);
        if (state.activePlaylist?.id === target.id) state.activePlaylist = null;
        renderSidebarPlaylists();
        toast('success', 'Deleted playlist "' + target.label + '".');
      }
      closeModal('confirm-modal');
      state.confirmState = null;
      render();
    } catch (err) {
      toast('error', err.message);
    }
  });

  async function refreshPlaylists() {
    if (!state.user) return;
    try {
      const data = await apiFetch('/api/playlists/');
      state.playlists = Array.isArray(data.playlists) ? data.playlists : [];
      renderSidebarPlaylists();
    } catch {
      state.playlists = [];
    }
  }

  async function selectPlaylist(playlistId) {
    state.section = 'playlists';
    document.querySelectorAll('.js-nav-btn[data-section]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === 'playlists');
    });
    try {
      const data = await apiFetch('/api/playlists/' + playlistId + '/');
      state.activePlaylist = data.playlist;
      renderSidebarPlaylists();
      render();
    } catch (err) {
      toast('error', err.message);
    }
  }

  function renderSidebarPlaylists() {
    if (!sidebarPlaylistsWrap || !sidebarPlaylistsList) return;
    if (!state.user || state.playlists.length === 0) {
      sidebarPlaylistsWrap.classList.add('hidden');
      return;
    }
    sidebarPlaylistsWrap.classList.remove('hidden');
    sidebarPlaylistsList.textContent = '';
    state.playlists.forEach((pl) => {
      const btn = el(
        'button',
        'sidebar-pl-btn' + (state.section === 'playlists' && state.activePlaylist?.id === pl.id ? ' active' : ''),
        pl.name
      );
      btn.type = 'button';
      btn.addEventListener('click', () => selectPlaylist(pl.id));
      sidebarPlaylistsList.appendChild(btn);
    });
  }

  function buildSongCard(song, queueList, allowDelete) {
    const active = state.currentSong?.id === song.id;
    const card = el('div', 'song-card' + (active ? ' active' : ''));
    const coverWrap = el('div', 'song-cover-wrap');
    coverWrap.appendChild(buildCoverNode(song, false));
    coverWrap.appendChild(el('div', 'song-cover-dim'));

    const playBtn = el('button', 'card-play-btn');
    playBtn.type = 'button';
    playBtn.setAttribute('aria-label', (active && state.isPlaying ? 'Pause ' : 'Play ') + song.title);
    playBtn.appendChild(staticSvg(active && state.isPlaying ? ICONS.pause : ICONS.play));
    playBtn.addEventListener('click', () => playSong(song, queueList));
    coverWrap.appendChild(playBtn);

    const bottom = el('div', 'song-card-bottom');
    const meta = el('div', 'song-card-meta');
    const titleP = el('p', 'song-card-title');
    if (active && state.isPlaying) titleP.appendChild(buildEqBars());
    titleP.appendChild(el('span', '', song.title));
    meta.appendChild(titleP);
    meta.appendChild(el('p', 'song-card-sub mono tabular', formatDuration(song.duration) + ' · ' + song.fileType.toUpperCase()));

    const actions = el('div', 'card-actions');
    const addBtn = el('button', 'action-icon-btn');
    addBtn.type = 'button';
    addBtn.setAttribute('aria-label', 'Add ' + song.title + ' to playlist');
    addBtn.appendChild(staticSvg(ICONS.listPlus));
    addBtn.addEventListener('click', () => openAddToPlaylistModal(song));
    actions.appendChild(addBtn);

    if (allowDelete && state.user && song.userId === state.user.id) {
      const delBtn = el('button', 'action-icon-btn danger');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'Delete ' + song.title);
      delBtn.appendChild(staticSvg(ICONS.trash));
      delBtn.addEventListener('click', () => openConfirm('song', song.id, song.title));
      actions.appendChild(delBtn);
    }

    bottom.append(meta, actions);
    card.append(coverWrap, bottom);
    return card;
  }

  function buildSongRow(song, idx, queueList, opts) {
    const active = state.currentSong?.id === song.id;
    const row = el('div', 'song-row' + (active ? ' active' : ''));

    const idxBtn = el('button', 'row-index-btn');
    idxBtn.type = 'button';
    idxBtn.setAttribute('aria-label', (active && state.isPlaying ? 'Pause ' : 'Play ') + song.title);
    if (active && state.isPlaying) {
      idxBtn.appendChild(buildEqBars());
    } else {
      idxBtn.appendChild(el('span', 'row-num mono tabular', String(idx + 1)));
      const pi = el('span', 'row-play-icon');
      pi.appendChild(staticSvg(ICONS.play));
      idxBtn.appendChild(pi);
    }
    idxBtn.addEventListener('click', () => playSong(song, queueList));

    const mainBtn = el('button', 'row-main-btn');
    mainBtn.type = 'button';
    const thumb = el('div', 'row-thumb');
    thumb.appendChild(buildCoverNode(song, true));
    const meta = el('div', 'row-meta');
    meta.appendChild(el('p', 'row-title', song.title));
    meta.appendChild(
      el('p', 'row-sub', (song.isSample ? 'Featured track' : 'Uploaded track') + ' · ' + formatAddedDate(song.createdAt))
    );
    mainBtn.append(thumb, meta);
    mainBtn.addEventListener('click', () => playSong(song, queueList));

    const typeSpan = el('span', 'row-type mono', song.fileType.toUpperCase());
    const durSpan = el('span', 'row-dur mono tabular', formatDuration(song.duration));

    const actions = el('div', 'card-actions');
    if (opts?.showAdd !== false) {
      const addBtn = el('button', 'action-icon-btn');
      addBtn.type = 'button';
      addBtn.setAttribute('aria-label', 'Add ' + song.title + ' to playlist');
      addBtn.appendChild(staticSvg(ICONS.listPlus));
      addBtn.addEventListener('click', () => openAddToPlaylistModal(song));
      actions.appendChild(addBtn);
    }
    if (opts?.onRemove) {
      const delBtn = el('button', 'action-icon-btn danger');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', opts.removeLabel || 'Remove ' + song.title);
      delBtn.appendChild(staticSvg(ICONS.trash));
      delBtn.addEventListener('click', () => opts.onRemove(song));
      actions.appendChild(delBtn);
    }

    row.append(idxBtn, mainBtn, typeSpan, durSpan, actions);
    return row;
  }

  function render() {
    if (!mainEl) return;
    mainEl.textContent = '';

    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      const matches = state.songs.filter((s) => s.title.toLowerCase().includes(q));
      const wrap = el('section', 'section-stack');
      const head = el('div');
      head.appendChild(el('h1', 'page-title', 'Search Results'));
      head.appendChild(el('p', 'section-subtitle', matches.length + (matches.length === 1 ? ' match' : ' matches') + ' for "' + state.searchQuery.trim() + '"'));
      wrap.appendChild(head);

      if (matches.length === 0) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-title', 'No songs found'));
        empty.appendChild(el('p', 'empty-sub', 'Try searching with a different song title or clear your search filter.'));
        const clr = el('button', 'btn-soft-pill empty-cta', 'Clear search');
        clr.type = 'button';
        clr.addEventListener('click', () => {
          state.searchQuery = '';
          searchInput.value = '';
          searchClearBtn.classList.add('hidden');
          render();
        });
        empty.appendChild(clr);
        wrap.appendChild(empty);
      } else {
        const grid = el('div', 'card-grid');
        matches.forEach((s) => grid.appendChild(buildSongCard(s, matches, true)));
        wrap.appendChild(grid);
      }
      mainEl.appendChild(wrap);
      return;
    }

    if (state.section === 'home') {
      const stack = el('div', 'section-stack');
      const hero = el('div');
      hero.appendChild(el('h1', 'page-title', state.user ? 'Welcome back, ' + state.user.username : 'Welcome to SoundSync'));
      hero.appendChild(el('p', 'section-subtitle', 'Stream your tracks, upload your own audio, and organize playlists effortlessly.'));
      stack.appendChild(hero);

      // Recently Added
      const recentSec = el('section');
      const rHead = el('div', 'section-head');
      rHead.appendChild(el('h2', 'section-title', 'Recently Added'));
      const viewAll = el('button', 'link-violet-xs', 'View all');
      viewAll.type = 'button';
      viewAll.addEventListener('click', () => setSection('recent'));
      rHead.appendChild(viewAll);
      recentSec.appendChild(rHead);

      if (state.songs.length === 0) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-sub', 'No songs in your library yet. Upload an MP3 or WAV track to start listening.'));
        const cta = el('button', 'btn-gradient-pill empty-cta', state.user ? 'Upload Music' : 'Login to Upload');
        cta.type = 'button';
        cta.addEventListener('click', () => {
          if (requireAuth('Please sign in to upload music.')) openModal('upload-modal');
        });
        empty.appendChild(cta);
        recentSec.appendChild(empty);
      } else {
        const grid = el('div', 'card-grid');
        state.songs.slice(0, 5).forEach((s) => grid.appendChild(buildSongCard(s, state.songs, true)));
        recentSec.appendChild(grid);
      }
      stack.appendChild(recentSec);

      // My Playlists preview
      if (state.user) {
        const plSec = el('section');
        const plHead = el('div', 'section-head');
        plHead.appendChild(el('h2', 'section-title', 'My Playlists'));
        const newBtn = el('button', 'link-violet-xs', '+ New playlist');
        newBtn.type = 'button';
        newBtn.addEventListener('click', () => openModal('create-playlist-modal'));
        plHead.appendChild(newBtn);
        plSec.appendChild(plHead);

        if (state.playlists.length === 0) {
          const empty = el('div', 'empty-box');
          empty.appendChild(el('p', 'empty-sub', 'Create your first playlist to organize favourite tracks together.'));
          const cta = el('button', 'btn-soft-pill empty-cta', 'Create Playlist');
          cta.type = 'button';
          cta.addEventListener('click', () => openModal('create-playlist-modal'));
          empty.appendChild(cta);
          plSec.appendChild(empty);
        } else {
          const grid = el('div', 'card-grid');
          state.playlists.slice(0, 5).forEach((pl) => {
            const card = el('button', 'song-card');
            card.type = 'button';
            card.style.textAlign = 'left';
            const cw = el('div', 'song-cover-wrap');
            cw.appendChild(buildPlaylistCover(pl));
            const meta = el('div', 'song-card-meta');
            meta.appendChild(el('p', 'song-card-title', pl.name));
            meta.appendChild(el('p', 'song-card-sub mono tabular', pl.songCount + (pl.songCount === 1 ? ' song' : ' songs')));
            card.append(cw, meta);
            card.addEventListener('click', () => selectPlaylist(pl.id));
            grid.appendChild(card);
          });
          plSec.appendChild(grid);
        }
        stack.appendChild(plSec);
      }

      // All Songs
      const allSec = el('section');
      const aHead = el('div', 'section-head');
      aHead.appendChild(el('h2', 'section-title', 'All Songs'));
      aHead.appendChild(el('span', 'mono tabular', state.songs.length + ' tracks'));
      allSec.appendChild(aHead);
      if (state.songs.length === 0) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-sub', 'No songs available yet. Upload your first track to begin listening.'));
        allSec.appendChild(empty);
      } else {
        const list = el('div', 'song-list');
        state.songs.forEach((s, idx) =>
          list.appendChild(
            buildSongRow(s, idx, state.songs, {
              onRemove: state.user && s.userId === state.user.id ? (song) => openConfirm('song', song.id, song.title) : null,
              removeLabel: 'Delete ' + s.title,
            })
          )
        );
        allSec.appendChild(list);
      }
      stack.appendChild(allSec);
      mainEl.appendChild(stack);
      return;
    }

    if (state.section === 'library') {
      const stack = el('div', 'section-stack');
      const head = el('div', 'section-head');
      const left = el('div');
      left.appendChild(el('h1', 'page-title', 'My Music'));
      left.appendChild(el('p', 'section-subtitle', 'Manage your uploaded MP3 and WAV tracks with custom cover art.'));
      const upBtn = el('button', 'btn-gradient-pill', 'Upload Music');
      upBtn.type = 'button';
      upBtn.addEventListener('click', () => {
        if (requireAuth('Please sign in to upload music.')) openModal('upload-modal');
      });
      head.append(left, upBtn);
      stack.appendChild(head);

      const mine = state.user ? state.songs.filter((s) => s.userId === state.user.id && !s.isSample) : [];
      if (!state.user) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-title', 'Sign in to upload your personal tracks'));
        empty.appendChild(el('p', 'empty-sub', 'Uploaded MP3 and WAV files stay securely saved to your SoundSync account.'));
        const loginLink = el('a', 'btn-white-pill empty-cta', 'Login or Register');
        loginLink.href = '/login/';
        empty.appendChild(loginLink);
        stack.appendChild(empty);
      } else if (mine.length === 0) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-title', 'No uploaded songs yet'));
        empty.appendChild(el('p', 'empty-sub', 'Upload an MP3 or WAV audio file to grow your personal collection.'));
        const cta = el('button', 'btn-violet empty-cta', 'Upload First Song');
        cta.type = 'button';
        cta.addEventListener('click', () => openModal('upload-modal'));
        empty.appendChild(cta);
        stack.appendChild(empty);
      } else {
        const grid = el('div', 'card-grid');
        mine.forEach((s) => grid.appendChild(buildSongCard(s, mine, true)));
        stack.appendChild(grid);
      }
      mainEl.appendChild(stack);
      return;
    }

    if (state.section === 'playlists') {
      const stack = el('div', 'section-stack');
      if (!state.user) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-title', 'Sign in to build your playlists'));
        empty.appendChild(el('p', 'empty-sub', 'Create an account or log in to save personal playlists, add songs, and play curated sequences anytime.'));
        const loginLink = el('a', 'btn-gradient-pill empty-cta', 'Login or Register');
        loginLink.href = '/login/';
        empty.appendChild(loginLink);
        stack.appendChild(empty);
        mainEl.appendChild(stack);
        return;
      }

      if (state.activePlaylist) {
        const pl = state.activePlaylist;
        const plSongs = Array.isArray(pl.songs) ? pl.songs : [];
        const totalDur = plSongs.reduce((acc, s) => acc + (s.duration || 0), 0);

        const backBtn = el('button', 'back-link', '← Back to My Playlists');
        backBtn.type = 'button';
        backBtn.style.background = 'transparent';
        backBtn.style.border = '0';
        backBtn.style.alignSelf = 'flex-start';
        backBtn.addEventListener('click', () => {
          state.activePlaylist = null;
          renderSidebarPlaylists();
          render();
        });
        stack.appendChild(backBtn);

        const hero = el('div', 'playlist-hero');
        const cover = el('div', 'playlist-hero-cover');
        cover.appendChild(buildPlaylistCover(pl));
        const info = el('div');
        info.appendChild(el('p', 'song-card-sub', 'Playlist'));
        info.appendChild(el('h1', 'page-title', pl.name));
        info.appendChild(el('p', 'section-subtitle mono tabular', plSongs.length + (plSongs.length === 1 ? ' song · ' : ' songs · ') + formatDuration(totalDur)));

        const actions = el('div', 'playlist-hero-actions');
        const playAll = el('button', 'btn-gradient-pill', 'Play All');
        playAll.type = 'button';
        playAll.disabled = plSongs.length === 0;
        playAll.addEventListener('click', () => {
          if (plSongs[0]) playSong(plSongs[0], plSongs);
        });
        const addSongsBtn = el('button', 'btn-soft-pill', '+ Add Songs');
        addSongsBtn.type = 'button';
        addSongsBtn.addEventListener('click', () => {
          pickerSearch.value = '';
          renderPickerList();
          openModal('add-songs-picker-modal');
        });
        const delPlBtn = el('button', 'btn-danger-ghost', 'Delete Playlist');
        delPlBtn.type = 'button';
        delPlBtn.addEventListener('click', () => openConfirm('playlist', pl.id, pl.name));
        actions.append(playAll, addSongsBtn, delPlBtn);
        info.appendChild(actions);
        hero.append(cover, info);
        stack.appendChild(hero);

        if (plSongs.length === 0) {
          const empty = el('div', 'empty-box');
          empty.appendChild(el('p', 'empty-sub', 'This playlist has no songs yet.'));
          stack.appendChild(empty);
        } else {
          const list = el('div', 'song-list');
          plSongs.forEach((s, idx) =>
            list.appendChild(
              buildSongRow(s, idx, plSongs, {
                showAdd: false,
                onRemove: async (song) => {
                  try {
                    const data = await apiFetch('/api/playlists/' + pl.id + '/songs/' + song.id + '/', { method: 'DELETE' });
                    state.activePlaylist = data.playlist;
                    await refreshPlaylists();
                    render();
                    toast('success', 'Song removed from playlist.');
                  } catch (err) {
                    toast('error', err.message);
                  }
                },
                removeLabel: 'Remove ' + s.title + ' from ' + pl.name,
              })
            )
          );
          stack.appendChild(list);
        }
        mainEl.appendChild(stack);
        return;
      }

      const head = el('div', 'section-head');
      const left = el('div');
      left.appendChild(el('h1', 'page-title', 'My Playlists'));
      left.appendChild(el('p', 'section-subtitle', 'Organize your songs into custom listening sequences.'));
      const newBtn = el('button', 'btn-gradient-pill', '+ New Playlist');
      newBtn.type = 'button';
      newBtn.addEventListener('click', () => openModal('create-playlist-modal'));
      head.append(left, newBtn);
      stack.appendChild(head);

      if (state.playlists.length === 0) {
        const empty = el('div', 'empty-box');
        empty.appendChild(el('p', 'empty-title', 'No playlists yet'));
        empty.appendChild(el('p', 'empty-sub', 'Create your first playlist to start organizing music.'));
        const cta = el('button', 'btn-white-pill empty-cta', 'Create Playlist');
        cta.type = 'button';
        cta.addEventListener('click', () => openModal('create-playlist-modal'));
        empty.appendChild(cta);
        stack.appendChild(empty);
      } else {
        const grid = el('div', 'card-grid');
        state.playlists.forEach((pl) => {
          const card = el('div', 'song-card');
          const openBtn = el('button', '');
          openBtn.type = 'button';
          openBtn.style.cssText = 'width:100%;border:0;background:transparent;padding:0;text-align:left;color:inherit;';
          const cw = el('div', 'song-cover-wrap');
          cw.appendChild(buildPlaylistCover(pl));
          openBtn.appendChild(cw);
          openBtn.appendChild(el('p', 'song-card-title', pl.name));
          openBtn.lastChild.style.marginTop = '12px';
          openBtn.addEventListener('click', () => selectPlaylist(pl.id));

          const row = el('div', 'song-card-bottom');
          row.style.marginTop = '4px';
          row.appendChild(el('span', 'song-card-sub mono tabular', pl.songCount + (pl.songCount === 1 ? ' song' : ' songs')));
          const delBtn = el('button', 'action-icon-btn danger');
          delBtn.type = 'button';
          delBtn.setAttribute('aria-label', 'Delete playlist ' + pl.name);
          delBtn.appendChild(staticSvg(ICONS.trash));
          delBtn.addEventListener('click', () => openConfirm('playlist', pl.id, pl.name));
          row.appendChild(delBtn);

          card.append(openBtn, row);
          grid.appendChild(card);
        });
        stack.appendChild(grid);
      }
      mainEl.appendChild(stack);
      return;
    }

    // Recently Added
    const stack = el('div', 'section-stack');
    const head = el('div');
    head.appendChild(el('h1', 'page-title', 'Recently Added'));
    head.appendChild(el('p', 'section-subtitle', 'Newest tracks added to SoundSync, sorted chronologically.'));
    stack.appendChild(head);

    if (state.songs.length === 0) {
      const empty = el('div', 'empty-box');
      empty.appendChild(el('p', 'empty-sub', 'No songs added yet. Upload an MP3 or WAV track to see it here.'));
      stack.appendChild(empty);
    } else {
      const list = el('div', 'song-list');
      state.songs.forEach((s, idx) =>
        list.appendChild(
          buildSongRow(s, idx, state.songs, {
            onRemove: state.user && s.userId === state.user.id ? (song) => openConfirm('song', song.id, song.title) : null,
            removeLabel: 'Delete ' + s.title,
          })
        )
      );
      stack.appendChild(list);
    }
    mainEl.appendChild(stack);
  }

  // Initial boot
  renderSidebarPlaylists();
  syncPlayerUI();
  setSection(state.section);

  if (initial.initialPlayId) {
    const match = state.songs.find((s) => s.id === initial.initialPlayId);
    if (match) playSong(match, state.songs);
  }
})();
