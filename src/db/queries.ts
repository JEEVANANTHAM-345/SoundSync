import crypto from 'node:crypto';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { mediaFiles, playlistSongs, playlists, songs, users } from './schema.ts';
import { buildPlaylistCoverSlots } from '../utils/audioLogic.ts';

function toDbError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error('Database operation failed. Please try again later.', { cause: error });
}

export async function getUserById(id: number) {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        authProvider: users.authProvider,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw toDbError('getUserById failed', error);
  }
}

export async function getUserByEmail(email: string) {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        passwordHash: users.passwordHash,
        authProvider: users.authProvider,
      })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw toDbError('getUserByEmail failed', error);
  }
}

export async function createPasswordUser(username: string, email: string, passwordHash: string) {
  try {
    const uid = `local:${crypto.randomUUID()}`;
    const inserted = await db
      .insert(users)
      .values({
        uid,
        username,
        email: email.toLowerCase(),
        passwordHash,
        authProvider: 'password',
      })
      .returning({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        authProvider: users.authProvider,
      });
    return inserted[0];
  } catch (error) {
    throw toDbError('createPasswordUser failed', error);
  }
}

export async function getOrCreateFirebaseUser(uid: string, email: string, username: string) {
  try {
    const normalizedEmail = email.toLowerCase() || `${uid}@soundsync.local`;
    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        username,
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        authProvider: users.authProvider,
      });
    return result[0];
  } catch (error) {
    throw toDbError('getOrCreateFirebaseUser failed', error);
  }
}

const songColumns = {
  id: songs.id,
  userId: songs.userId,
  title: songs.title,
  audioUrl: songs.audioUrl,
  coverUrl: songs.coverUrl,
  coverTheme: songs.coverTheme,
  duration: songs.duration,
  fileType: songs.fileType,
  isFeatured: songs.isFeatured,
  isSample: songs.isSample,
  createdAt: songs.createdAt,
};

export async function listSongs(options: { userId?: number; search?: string; onlyMine?: boolean }) {
  try {
    const searchTerm = options.search?.trim();

    const ownerCondition = options.onlyMine && options.userId
      ? eq(songs.userId, options.userId)
      : options.userId
        ? or(isNull(songs.userId), eq(songs.userId, options.userId))
        : isNull(songs.userId);

    const whereClause = searchTerm
      ? and(ownerCondition, ilike(songs.title, `%${searchTerm}%`))
      : ownerCondition;

    return await db
      .select(songColumns)
      .from(songs)
      .where(whereClause)
      .orderBy(desc(songs.createdAt), desc(songs.id));
  } catch (error) {
    throw toDbError('listSongs failed', error);
  }
}

export async function createSong(data: {
  userId: number;
  title: string;
  audioUrl: string;
  coverUrl: string | null;
  coverTheme: string;
  duration: number;
  fileType: 'mp3' | 'wav';
}) {
  try {
    const inserted = await db
      .insert(songs)
      .values({
        userId: data.userId,
        title: data.title,
        audioUrl: data.audioUrl,
        coverUrl: data.coverUrl,
        coverTheme: data.coverTheme,
        duration: data.duration,
        fileType: data.fileType,
        isFeatured: false,
        isSample: false,
      })
      .returning(songColumns);
    if (!inserted[0]) {
      throw new Error('Song insert did not return a record.');
    }
    return inserted[0];
  } catch (error) {
    throw toDbError('createSong failed', error);
  }
}

export async function getSongById(songId: number) {
  try {
    const rows = await db
      .select(songColumns)
      .from(songs)
      .where(eq(songs.id, songId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw toDbError('getSongById failed', error);
  }
}

export async function deleteUserSong(songId: number, userId: number) {
  try {
    const deleted = await db
      .delete(songs)
      .where(and(eq(songs.id, songId), eq(songs.userId, userId)))
      .returning(songColumns);
    return deleted[0] ?? null;
  } catch (error) {
    throw toDbError('deleteUserSong failed', error);
  }
}

export async function listUserPlaylists(userId: number) {
  try {
    const userPlaylists = await db
      .select({
        id: playlists.id,
        userId: playlists.userId,
        name: playlists.name,
        coverUrl: playlists.coverUrl,
        createdAt: playlists.createdAt,
      })
      .from(playlists)
      .where(eq(playlists.userId, userId))
      .orderBy(desc(playlists.createdAt), desc(playlists.id));

    const results = [];
    for (const pl of userPlaylists) {
      const items = await db
        .select({
          coverUrl: songs.coverUrl,
          songId: songs.id,
        })
        .from(playlistSongs)
        .innerJoin(songs, eq(playlistSongs.songId, songs.id))
        .where(eq(playlistSongs.playlistId, pl.id))
        .orderBy(asc(playlistSongs.position), asc(playlistSongs.addedAt));

      results.push({
        ...pl,
        songCount: items.length,
        previewCovers: buildPlaylistCoverSlots(items),
      });
    }
    return results;
  } catch (error) {
    throw toDbError('listUserPlaylists failed', error);
  }
}

export async function createPlaylist(userId: number, name: string, coverUrl: string | null = null) {
  try {
    const inserted = await db
      .insert(playlists)
      .values({ userId, name, coverUrl })
      .returning({
        id: playlists.id,
        userId: playlists.userId,
        name: playlists.name,
        coverUrl: playlists.coverUrl,
        createdAt: playlists.createdAt,
      });
    return {
      ...inserted[0],
      songCount: 0,
      previewCovers: [] as (string | null)[],
    };
  } catch (error) {
    throw toDbError('createPlaylist failed', error);
  }
}

export async function getPlaylistWithSongs(playlistId: number, userId: number) {
  try {
    const plRows = await db
      .select({
        id: playlists.id,
        userId: playlists.userId,
        name: playlists.name,
        coverUrl: playlists.coverUrl,
        createdAt: playlists.createdAt,
      })
      .from(playlists)
      .where(and(eq(playlists.id, playlistId), eq(playlists.userId, userId)))
      .limit(1);

    const pl = plRows[0];
    if (!pl) return null;

    const trackRows = await db
      .select(songColumns)
      .from(playlistSongs)
      .innerJoin(songs, eq(playlistSongs.songId, songs.id))
      .where(eq(playlistSongs.playlistId, playlistId))
      .orderBy(asc(playlistSongs.position), asc(playlistSongs.addedAt));

    return {
      ...pl,
      songCount: trackRows.length,
      previewCovers: buildPlaylistCoverSlots(trackRows),
      songs: trackRows,
    };
  } catch (error) {
    throw toDbError('getPlaylistWithSongs failed', error);
  }
}

export async function deleteUserPlaylist(playlistId: number, userId: number) {
  try {
    const deleted = await db
      .delete(playlists)
      .where(and(eq(playlists.id, playlistId), eq(playlists.userId, userId)))
      .returning({ id: playlists.id });
    return deleted[0] ?? null;
  } catch (error) {
    throw toDbError('deleteUserPlaylist failed', error);
  }
}

export async function addSongToPlaylist(playlistId: number, songId: number, userId: number) {
  try {
    const plRows = await db
      .select({ id: playlists.id })
      .from(playlists)
      .where(and(eq(playlists.id, playlistId), eq(playlists.userId, userId)))
      .limit(1);
    if (!plRows[0]) return { status: 'playlist_not_found' as const };

    const songRows = await db
      .select({ id: songs.id })
      .from(songs)
      .where(
        and(
          eq(songs.id, songId),
          or(isNull(songs.userId), eq(songs.userId, userId)),
        ),
      )
      .limit(1);
    if (!songRows[0]) return { status: 'song_not_found' as const };

    const existingItems = await db
      .select({ id: playlistSongs.id, songId: playlistSongs.songId })
      .from(playlistSongs)
      .where(eq(playlistSongs.playlistId, playlistId));

    if (existingItems.some((item) => item.songId === songId)) {
      return { status: 'already_exists' as const };
    }

    await db.insert(playlistSongs).values({
      playlistId,
      songId,
      position: existingItems.length,
    });
    return { status: 'added' as const };
  } catch (error) {
    throw toDbError('addSongToPlaylist failed', error);
  }
}

export async function removeSongFromPlaylist(playlistId: number, songId: number, userId: number) {
  try {
    const plRows = await db
      .select({ id: playlists.id })
      .from(playlists)
      .where(and(eq(playlists.id, playlistId), eq(playlists.userId, userId)))
      .limit(1);
    if (!plRows[0]) return false;

    await db
      .delete(playlistSongs)
      .where(
        and(
          eq(playlistSongs.playlistId, playlistId),
          eq(playlistSongs.songId, songId),
        ),
      );
    return true;
  } catch (error) {
    throw toDbError('removeSongFromPlaylist failed', error);
  }
}

export async function saveMediaFile(data: {
  filename: string;
  kind: 'audio' | 'covers';
  contentType: string;
  buffer: Buffer;
}) {
  try {
    await db
      .insert(mediaFiles)
      .values({
        filename: data.filename,
        kind: data.kind,
        contentType: data.contentType,
        sizeBytes: data.buffer.byteLength,
        data: data.buffer,
      })
      .onConflictDoNothing();
  } catch (error) {
    throw toDbError('saveMediaFile failed', error);
  }
}

export async function getMediaFileMeta(filename: string, kind: 'audio' | 'covers') {
  try {
    const rows = await db
      .select({
        filename: mediaFiles.filename,
        contentType: mediaFiles.contentType,
        sizeBytes: mediaFiles.sizeBytes,
      })
      .from(mediaFiles)
      .where(and(eq(mediaFiles.filename, filename), eq(mediaFiles.kind, kind)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw toDbError('getMediaFileMeta failed', error);
  }
}

export async function getMediaFileSlice(
  filename: string,
  kind: 'audio' | 'covers',
  startZeroBased: number,
  length: number,
): Promise<Buffer | null> {
  try {
    const pgStart = Math.max(1, Math.floor(startZeroBased) + 1);
    const pgLength = Math.max(1, Math.floor(length));
    const rows = await db
      .select({
        chunk: sql<Buffer>`substring(${mediaFiles.data} from ${pgStart} for ${pgLength})`,
      })
      .from(mediaFiles)
      .where(and(eq(mediaFiles.filename, filename), eq(mediaFiles.kind, kind)))
      .limit(1);
    const chunk = rows[0]?.chunk;
    return chunk ? Buffer.from(chunk) : null;
  } catch (error) {
    throw toDbError('getMediaFileSlice failed', error);
  }
}

export async function deleteMediaFile(mediaUrl: string | null | undefined, urlPrefix: string) {
  if (!mediaUrl || !mediaUrl.startsWith(urlPrefix)) return;
  const filename = mediaUrl.slice(urlPrefix.length);
  if (!filename) return;
  try {
    await db.delete(mediaFiles).where(eq(mediaFiles.filename, filename));
  } catch (error) {
    console.error('deleteMediaFile failed:', error);
  }
}
