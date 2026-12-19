import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  addSongToPlaylist,
  createPasswordUser,
  createPlaylist,
  createSong,
  deleteMediaFile,
  deleteUserPlaylist,
  deleteUserSong,
  getMediaFileMeta,
  getMediaFileSlice,
  getPlaylistWithSongs,
  getUserByEmail,
  listSongs,
  listUserPlaylists,
  removeSongFromPlaylist,
  saveMediaFile,
} from './src/db/queries.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/auth-security.ts';
import {
  clearSessionCookie,
  optionalAuth,
  requireAuth,
  setSessionCookie,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { parseWavDurationSeconds } from './src/utils/audioLogic.ts';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const AUDIO_DIR = path.resolve(UPLOADS_ROOT, 'audio');
const COVER_DIR = path.resolve(UPLOADS_ROOT, 'covers');

fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(COVER_DIR, { recursive: true });

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

function resolveConfinedPath(baseDir: string, fileName: string): string | null {
  if (!fileName || !SAFE_FILENAME_RE.test(fileName)) return null;
  const resolved = path.resolve(baseDir, fileName);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function safeUnlink(baseDir: string, mediaUrl: string | null | undefined, urlPrefix: string) {
  if (!mediaUrl || !mediaUrl.startsWith(urlPrefix)) return;
  const fileName = mediaUrl.slice(urlPrefix.length);
  const fullPath = resolveConfinedPath(baseDir, fileName);
  if (fullPath && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

const AUDIO_EXT_MAP: Record<string, string> = {
  '.mp3': '.mp3',
  '.wav': '.wav',
};
const COVER_EXT_MAP: Record<string, string> = {
  '.jpg': '.jpg',
  '.jpeg': '.jpg',
  '.png': '.png',
  '.webp': '.webp',
};

const COVER_THEMES = ['violet-obsidian', 'cobalt-midnight', 'indigo-slate', 'obsidian-blue'];

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'audio') {
      const allowedAudio =
        Boolean(AUDIO_EXT_MAP[ext]) &&
        [
          'audio/mpeg',
          'audio/mp3',
          'audio/mpeg3',
          'audio/x-mpeg-3',
          'audio/x-mpeg',
          'audio/wav',
          'audio/x-wav',
          'audio/wave',
          'audio/vnd.wave',
          'application/octet-stream',
          '',
        ].includes(file.mimetype);
      if (!allowedAudio) {
        cb(new Error('Only MP3 and WAV audio files are supported.'));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === 'cover') {
      const allowedImage =
        Boolean(COVER_EXT_MAP[ext]) &&
        ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
      if (!allowedImage) {
        cb(new Error('Cover image must be JPG, PNG, or WebP.'));
        return;
      }
      cb(null, true);
      return;
    }
    cb(new Error('Unexpected upload field.'));
  },
});

const registerSchema = z.object({
  username: z.string().trim().min(2, 'Username must be at least 2 characters.').max(40),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  confirmPassword: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.').max(128),
});

const playlistNameSchema = z.object({
  name: z.string().trim().min(1, 'Playlist name is required.').max(80),
});

// Media streaming with HTTP Range support backed by PostgreSQL (with local disk fallback)
const MAX_RANGE_CHUNK_BYTES = 2 * 1024 * 1024;

app.get('/api/media/audio/:filename', async (req: Request, res: Response) => {
  try {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }

    const filePath = resolveConfinedPath(AUDIO_DIR, filename);
    const hasDiskFile = Boolean(filePath && fs.existsSync(filePath));
    const meta = hasDiskFile ? null : await getMediaFileMeta(filename, 'audio');

    if (!hasDiskFile && !meta) {
      res.status(404).json({ error: 'Audio file not found.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = meta?.contentType || (ext === '.mp3' ? 'audio/mpeg' : 'audio/wav');
    const totalSize = hasDiskFile && filePath ? fs.statSync(filePath).size : meta!.sizeBytes;
    const range = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(totalSize));
      res.status(200).end();
      return;
    }

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (!match) {
        res.status(416).end();
        return;
      }
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;
      if (
        Number.isNaN(start) ||
        Number.isNaN(requestedEnd) ||
        start > requestedEnd ||
        start >= totalSize
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const boundedEnd = match[2]
        ? Math.min(requestedEnd, totalSize - 1)
        : Math.min(start + MAX_RANGE_CHUNK_BYTES - 1, totalSize - 1);
      const length = boundedEnd - start + 1;

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${boundedEnd}/${totalSize}`);
      res.setHeader('Content-Length', String(length));

      if (hasDiskFile && filePath) {
        fs.createReadStream(filePath, { start, end: boundedEnd }).pipe(res);
        return;
      }
      const chunk = await getMediaFileSlice(filename, 'audio', start, length);
      if (!chunk) {
        res.status(404).end();
        return;
      }
      res.end(chunk);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    if (hasDiskFile && filePath) {
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    const fullBuffer = await getMediaFileSlice(filename, 'audio', 0, totalSize);
    if (!fullBuffer) {
      res.status(404).end();
      return;
    }
    res.end(fullBuffer);
  } catch (error) {
    console.error('GET /api/media/audio error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to stream audio.' });
    }
  }
});

app.get('/api/media/covers/:filename', async (req: Request, res: Response) => {
  try {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }

    const filePath = resolveConfinedPath(COVER_DIR, filename);
    const hasDiskFile = Boolean(filePath && fs.existsSync(filePath));
    const meta = hasDiskFile ? null : await getMediaFileMeta(filename, 'covers');

    if (!hasDiskFile && !meta) {
      res.status(404).json({ error: 'Cover image not found.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType =
      meta?.contentType ||
      (ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (hasDiskFile && filePath) {
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    const fullBuffer = await getMediaFileSlice(filename, 'covers', 0, meta!.sizeBytes);
    if (!fullBuffer) {
      res.status(404).end();
      return;
    }
    res.end(fullBuffer);
  } catch (error) {
    console.error('GET /api/media/covers error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to load cover image.' });
    }
  }
});

// Auth routes
app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
      return;
    }
    const { username, email, password, confirmPassword } = parsed.data;
    if (confirmPassword !== undefined && confirmPassword !== password) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = await getUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const user = await createPasswordUser(username, email, passwordHash);
    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      username: user.username,
    });
    setSessionCookie(res, token);

    res.status(201).json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        authProvider: user.authProvider,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Could not create account. Please try again.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }
    const { email, password } = parsed.data;
    const user = await getUserByEmail(email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      username: user.username,
    });
    setSessionCookie(res, token);

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        authProvider: user.authProvider,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

app.post('/api/auth/google', requireAuth, (req: AuthRequest, res: Response) => {
  const user = req.authUser!;
  const sessionToken = signSessionToken({
    userId: user.id,
    uid: user.uid,
    email: user.email,
    username: user.username,
  });
  setSessionCookie(res, sessionToken);
  res.json({
    token: sessionToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      authProvider: user.authProvider,
    },
  });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/session', optionalAuth, (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = req.authUser;
  res.json({
    user: user
      ? {
          id: user.id,
          username: user.username,
          email: user.email,
          authProvider: user.authProvider,
        }
      : null,
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = req.authUser!;
  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      authProvider: user.authProvider,
    },
  });
});

app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  const email = z.string().trim().email().safeParse(req.body?.email);
  if (!email.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  res.json({
    message:
      'If an account exists for that email address, password reset instructions have been queued.',
  });
});

// Song routes
app.get('/api/songs', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const onlyMine = req.query.scope === 'mine';
    if (onlyMine && !req.authUser) {
      res.json({ songs: [] });
      return;
    }
    const items = await listSongs({
      userId: req.authUser?.id,
      search,
      onlyMine,
    });
    res.json({ songs: items });
  } catch (error) {
    console.error('GET /api/songs error:', error);
    res.status(500).json({ error: 'Failed to load songs.' });
  }
});

app.post(
  '/api/songs',
  requireAuth,
  (req: AuthRequest, res: Response, next: NextFunction) => {
    uploadMiddleware.fields([
      { name: 'audio', maxCount: 1 },
      { name: 'cover', maxCount: 1 },
    ])(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res: Response) => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const audioFile = files?.audio?.[0];
    const coverFile = files?.cover?.[0];
    let savedAudioUrl: string | null = null;
    let savedCoverUrl: string | null = null;

    try {
      const titleRaw = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!titleRaw || titleRaw.length > 100) {
        res.status(400).json({ error: 'Song title is required (1 to 100 characters).' });
        return;
      }
      if (!audioFile || !audioFile.buffer) {
        res.status(400).json({ error: 'Please upload an MP3 or WAV audio file.' });
        return;
      }

      const safeAudioExt = AUDIO_EXT_MAP[path.extname(audioFile.originalname).toLowerCase()];
      if (!safeAudioExt) {
        res.status(400).json({ error: 'Only MP3 and WAV audio files are allowed.' });
        return;
      }
      const fileType: 'mp3' | 'wav' = safeAudioExt === '.mp3' ? 'mp3' : 'wav';
      const audioFilename = `${crypto.randomUUID()}${safeAudioExt}`;
      const audioContentType = fileType === 'mp3' ? 'audio/mpeg' : 'audio/wav';

      let duration = 0;
      if (fileType === 'wav') {
        duration = parseWavDurationSeconds(
          new Uint8Array(
            audioFile.buffer.buffer,
            audioFile.buffer.byteOffset,
            audioFile.buffer.byteLength,
          ),
        );
      }
      if (duration <= 0) {
        const clientDuration = Number(req.body?.duration);
        if (Number.isFinite(clientDuration) && clientDuration > 0 && clientDuration < 86400) {
          duration = Math.round(clientDuration);
        }
      }

      await saveMediaFile({
        filename: audioFilename,
        kind: 'audio',
        contentType: audioContentType,
        buffer: audioFile.buffer,
      });
      savedAudioUrl = `/api/media/audio/${audioFilename}`;

      if (coverFile && coverFile.buffer) {
        const safeCoverExt = COVER_EXT_MAP[path.extname(coverFile.originalname).toLowerCase()];
        if (!safeCoverExt) {
          await deleteMediaFile(savedAudioUrl, '/api/media/audio/');
          res.status(400).json({ error: 'Cover image must be JPG, PNG, or WebP.' });
          return;
        }
        const coverFilename = `${crypto.randomUUID()}${safeCoverExt}`;
        const coverContentType =
          safeCoverExt === '.png'
            ? 'image/png'
            : safeCoverExt === '.webp'
              ? 'image/webp'
              : 'image/jpeg';
        await saveMediaFile({
          filename: coverFilename,
          kind: 'covers',
          contentType: coverContentType,
          buffer: coverFile.buffer,
        });
        savedCoverUrl = `/api/media/covers/${coverFilename}`;
      }

      const theme = COVER_THEMES[crypto.randomInt(COVER_THEMES.length)];
      const created = await createSong({
        userId: req.authUser!.id,
        title: titleRaw,
        audioUrl: savedAudioUrl,
        coverUrl: savedCoverUrl,
        coverTheme: theme,
        duration,
        fileType,
      });

      res.status(201).json({ song: created });
    } catch (error) {
      await deleteMediaFile(savedAudioUrl, '/api/media/audio/');
      await deleteMediaFile(savedCoverUrl, '/api/media/covers/');
      console.error('POST /api/songs error:', error);
      res.status(500).json({ error: 'Could not save song. Please try again.' });
    }
  },
);

app.delete('/api/songs/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const songId = Number.parseInt(String(req.params.id), 10);
    if (!Number.isInteger(songId) || songId <= 0) {
      res.status(400).json({ error: 'Invalid song ID.' });
      return;
    }

    const deleted = await deleteUserSong(songId, req.authUser!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Song not found or cannot be deleted.' });
      return;
    }

    safeUnlink(AUDIO_DIR, deleted.audioUrl, '/api/media/audio/');
    safeUnlink(COVER_DIR, deleted.coverUrl, '/api/media/covers/');
    await deleteMediaFile(deleted.audioUrl, '/api/media/audio/');
    await deleteMediaFile(deleted.coverUrl, '/api/media/covers/');

    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('DELETE /api/songs/:id error:', error);
    res.status(500).json({ error: 'Failed to delete song.' });
  }
});

// Playlist routes
app.get('/api/playlists', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const items = await listUserPlaylists(req.authUser!.id);
    res.json({ playlists: items });
  } catch (error) {
    console.error('GET /api/playlists error:', error);
    res.status(500).json({ error: 'Failed to load playlists.' });
  }
});

app.post(
  '/api/playlists',
  requireAuth,
  (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.is('multipart/form-data')) {
      uploadMiddleware.single('cover')(req, res, (err: unknown) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid cover image.' });
          return;
        }
        next();
      });
    } else {
      next();
    }
  },
  async (req: AuthRequest, res: Response) => {
    const coverFile = req.file;
    let coverUrl: string | null = null;
    try {
      const parsed = playlistNameSchema.safeParse({ name: req.body?.name });
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid playlist name.' });
        return;
      }

      if (coverFile && coverFile.buffer) {
        const safeCoverExt = COVER_EXT_MAP[path.extname(coverFile.originalname).toLowerCase()];
        if (!safeCoverExt) {
          res.status(400).json({ error: 'Cover image must be JPG, PNG, or WebP.' });
          return;
        }
        const coverFilename = `${crypto.randomUUID()}${safeCoverExt}`;
        const coverContentType =
          safeCoverExt === '.png'
            ? 'image/png'
            : safeCoverExt === '.webp'
              ? 'image/webp'
              : 'image/jpeg';
        await saveMediaFile({
          filename: coverFilename,
          kind: 'covers',
          contentType: coverContentType,
          buffer: coverFile.buffer,
        });
        coverUrl = `/api/media/covers/${coverFilename}`;
      }

      const playlist = await createPlaylist(req.authUser!.id, parsed.data.name, coverUrl);
      res.status(201).json({ playlist });
    } catch (error) {
      await deleteMediaFile(coverUrl, '/api/media/covers/');
      console.error('POST /api/playlists error:', error);
      res.status(500).json({ error: 'Failed to create playlist.' });
    }
  },
);

app.get('/api/playlists/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const playlistId = Number.parseInt(String(req.params.id), 10);
    if (!Number.isInteger(playlistId) || playlistId <= 0) {
      res.status(400).json({ error: 'Invalid playlist ID.' });
      return;
    }
    const playlist = await getPlaylistWithSongs(playlistId, req.authUser!.id);
    if (!playlist) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    res.json({ playlist });
  } catch (error) {
    console.error('GET /api/playlists/:id error:', error);
    res.status(500).json({ error: 'Failed to load playlist.' });
  }
});

app.delete('/api/playlists/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const playlistId = Number.parseInt(String(req.params.id), 10);
    if (!Number.isInteger(playlistId) || playlistId <= 0) {
      res.status(400).json({ error: 'Invalid playlist ID.' });
      return;
    }
    const existing = await getPlaylistWithSongs(playlistId, req.authUser!.id);
    if (!existing) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    await deleteUserPlaylist(playlistId, req.authUser!.id);
    safeUnlink(COVER_DIR, existing.coverUrl, '/api/media/covers/');
    await deleteMediaFile(existing.coverUrl, '/api/media/covers/');
    res.json({ deletedId: playlistId });
  } catch (error) {
    console.error('DELETE /api/playlists/:id error:', error);
    res.status(500).json({ error: 'Failed to delete playlist.' });
  }
});

app.post('/api/playlists/:id/songs', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const playlistId = Number.parseInt(String(req.params.id), 10);
    const songId = Number.parseInt(String(req.body?.songId), 10);
    if (!Number.isInteger(playlistId) || playlistId <= 0 || !Number.isInteger(songId) || songId <= 0) {
      res.status(400).json({ error: 'Valid playlist ID and song ID are required.' });
      return;
    }

    const result = await addSongToPlaylist(playlistId, songId, req.authUser!.id);
    if (result.status === 'playlist_not_found') {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    if (result.status === 'song_not_found') {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }
    if (result.status === 'already_exists') {
      res.status(409).json({ error: 'This song is already in the playlist.' });
      return;
    }

    const updated = await getPlaylistWithSongs(playlistId, req.authUser!.id);
    res.status(201).json({ playlist: updated });
  } catch (error) {
    console.error('POST /api/playlists/:id/songs error:', error);
    res.status(500).json({ error: 'Failed to add song to playlist.' });
  }
});

app.delete(
  '/api/playlists/:id/songs/:songId',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const playlistId = Number.parseInt(String(req.params.id), 10);
      const songId = Number.parseInt(String(req.params.songId), 10);
      if (
        !Number.isInteger(playlistId) ||
        playlistId <= 0 ||
        !Number.isInteger(songId) ||
        songId <= 0
      ) {
        res.status(400).json({ error: 'Valid playlist ID and song ID are required.' });
        return;
      }

      const removed = await removeSongFromPlaylist(playlistId, songId, req.authUser!.id);
      if (!removed) {
        res.status(404).json({ error: 'Playlist not found.' });
        return;
      }
      const updated = await getPlaylistWithSongs(playlistId, req.authUser!.id);
      res.json({ playlist: updated });
    } catch (error) {
      console.error('DELETE /api/playlists/:id/songs/:songId error:', error);
      res.status(500).json({ error: 'Failed to remove song from playlist.' });
    }
  },
);

// Start Vite middleware in dev, static dist in production
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SoundSync server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
