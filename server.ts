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
  deleteUserPlaylist,
  deleteUserSong,
  getPlaylistWithSongs,
  getUserByEmail,
  listSongs,
  listUserPlaylists,
  removeSongFromPlaylist,
} from './src/db/queries.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/auth-security.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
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

const uploadStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'audio') {
      cb(null, AUDIO_DIR);
    } else if (file.fieldname === 'cover') {
      cb(null, COVER_DIR);
    } else {
      cb(new Error('Unexpected upload field.'), '');
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'audio') {
      const safeExt = AUDIO_EXT_MAP[ext];
      if (!safeExt) {
        cb(new Error('Only MP3 and WAV audio files are allowed.'), '');
        return;
      }
      cb(null, `${crypto.randomUUID()}${safeExt}`);
      return;
    }
    const safeExt = COVER_EXT_MAP[ext];
    if (!safeExt) {
      cb(new Error('Cover image must be JPG, PNG, or WebP.'), '');
      return;
    }
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'audio') {
      const allowedAudio =
        Boolean(AUDIO_EXT_MAP[ext]) &&
        (file.mimetype === 'audio/mpeg' ||
          file.mimetype === 'audio/mp3' ||
          file.mimetype === 'audio/wav' ||
          file.mimetype === 'audio/x-wav' ||
          file.mimetype === 'audio/wave' ||
          file.mimetype === 'application/octet-stream');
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

// Media streaming with HTTP Range support for audio seeking
app.get('/api/media/audio/:filename', (req: Request, res: Response) => {
  const filePath = resolveConfinedPath(AUDIO_DIR, String(req.params.filename || ''));
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Audio file not found.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = ext === '.mp3' ? 'audio/mpeg' : 'audio/wav';
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (!match) {
      res.status(416).end();
      return;
    }
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.status(416).end();
      return;
    }
    const safeEnd = Math.min(end, stat.size - 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${safeEnd}/${stat.size}`);
    res.setHeader('Content-Length', String(safeEnd - start + 1));
    fs.createReadStream(filePath, { start, end: safeEnd }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(stat.size));
  fs.createReadStream(filePath).pipe(res);
});

app.get('/api/media/covers/:filename', (req: Request, res: Response) => {
  const filePath = resolveConfinedPath(COVER_DIR, String(req.params.filename || ''));
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Cover image not found.' });
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(filePath).pipe(res);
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
  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      authProvider: user.authProvider,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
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

    const cleanupFiles = () => {
      if (audioFile && fs.existsSync(audioFile.path)) {
        try {
          fs.unlinkSync(audioFile.path);
        } catch {
          // ignore
        }
      }
      if (coverFile && fs.existsSync(coverFile.path)) {
        try {
          fs.unlinkSync(coverFile.path);
        } catch {
          // ignore
        }
      }
    };

    try {
      const titleRaw = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!titleRaw || titleRaw.length > 100) {
        cleanupFiles();
        res.status(400).json({ error: 'Song title is required (1 to 100 characters).' });
        return;
      }
      if (!audioFile) {
        cleanupFiles();
        res.status(400).json({ error: 'Please upload an MP3 or WAV audio file.' });
        return;
      }

      const ext = path.extname(audioFile.filename).toLowerCase();
      const fileType: 'mp3' | 'wav' = ext === '.mp3' ? 'mp3' : 'wav';

      let duration = 0;
      if (fileType === 'wav') {
        const buf = fs.readFileSync(audioFile.path);
        duration = parseWavDurationSeconds(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
      }
      if (duration <= 0) {
        const clientDuration = Number(req.body?.duration);
        if (Number.isFinite(clientDuration) && clientDuration > 0 && clientDuration < 86400) {
          duration = Math.round(clientDuration);
        }
      }

      const theme = COVER_THEMES[crypto.randomInt(COVER_THEMES.length)];
      const created = await createSong({
        userId: req.authUser!.id,
        title: titleRaw,
        audioUrl: `/api/media/audio/${audioFile.filename}`,
        coverUrl: coverFile ? `/api/media/covers/${coverFile.filename}` : null,
        coverTheme: theme,
        duration,
        fileType,
      });

      res.status(201).json({ song: created });
    } catch (error) {
      cleanupFiles();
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

    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('DELETE /api/songs/:id error:', error);
    res.status(500).json({ error: 'Failed to delete song.' });
  }
});

// Playlist routes
app.get('/api/playlists', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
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
    try {
      const parsed = playlistNameSchema.safeParse({ name: req.body?.name });
      if (!parsed.success) {
        if (coverFile && fs.existsSync(coverFile.path)) fs.unlinkSync(coverFile.path);
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid playlist name.' });
        return;
      }

      const coverUrl = coverFile ? `/api/media/covers/${coverFile.filename}` : null;
      const playlist = await createPlaylist(req.authUser!.id, parsed.data.name, coverUrl);
      res.status(201).json({ playlist });
    } catch (error) {
      if (coverFile && fs.existsSync(coverFile.path)) {
        try {
          fs.unlinkSync(coverFile.path);
        } catch {
          // ignore
        }
      }
      console.error('POST /api/playlists error:', error);
      res.status(500).json({ error: 'Failed to create playlist.' });
    }
  },
);

app.get('/api/playlists/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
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
