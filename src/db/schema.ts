import { relations } from 'drizzle-orm';
import {
  boolean,
  customType,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('password'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const songs = pgTable('songs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  audioUrl: text('audio_url').notNull(),
  coverUrl: text('cover_url'),
  coverTheme: text('cover_theme').default('violet'),
  duration: integer('duration').notNull().default(0),
  fileType: text('file_type').notNull().default('wav'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playlists = pgTable('playlists', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  coverUrl: text('cover_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playlistSongs = pgTable(
  'playlist_songs',
  {
    id: serial('id').primaryKey(),
    playlistId: integer('playlist_id')
      .references(() => playlists.id, { onDelete: 'cascade' })
      .notNull(),
    songId: integer('song_id')
      .references(() => songs.id, { onDelete: 'cascade' })
      .notNull(),
    position: integer('position').notNull().default(0),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('playlist_songs_unique_idx').on(table.playlistId, table.songId),
  ],
);

export const mediaFiles = pgTable('media_files', {
  filename: text('filename').primaryKey(),
  kind: text('kind').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  songs: many(songs),
  playlists: many(playlists),
}));

export const songsRelations = relations(songs, ({ one, many }) => ({
  owner: one(users, {
    fields: [songs.userId],
    references: [users.id],
  }),
  playlistLinks: many(playlistSongs),
}));

export const playlistsRelations = relations(playlists, ({ one, many }) => ({
  owner: one(users, {
    fields: [playlists.userId],
    references: [users.id],
  }),
  items: many(playlistSongs),
}));

export const playlistSongsRelations = relations(playlistSongs, ({ one }) => ({
  playlist: one(playlists, {
    fields: [playlistSongs.playlistId],
    references: [playlists.id],
  }),
  song: one(songs, {
    fields: [playlistSongs.songId],
    references: [songs.id],
  }),
}));
