import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlaylistCoverSlots,
  computeEffectiveVolume,
  filterSongsByTitle,
  formatDuration,
  getNextTrackIndex,
  getPreviousTrackIndex,
  parseWavDurationSeconds,
  validateAuthForm,
  validateUploadInput,
} from './audioLogic';

test('formatDuration renders mm:ss cleanly', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(245.9), '4:05');
  assert.equal(formatDuration(-10), '0:00');
  assert.equal(formatDuration(Number.NaN), '0:00');
});

test('filterSongsByTitle filters case-insensitively and handles whitespace', () => {
  const sample = [
    { id: 1, title: 'Midnight Pulse' },
    { id: 2, title: 'Velvet Horizon' },
    { id: 3, title: 'Electric Drift' },
  ];
  assert.equal(filterSongsByTitle(sample, '').length, 3);
  assert.equal(filterSongsByTitle(sample, '   ').length, 3);
  assert.deepEqual(
    filterSongsByTitle(sample, 'VELVET').map((s) => s.id),
    [2],
  );
  assert.deepEqual(filterSongsByTitle(sample, 'nonexistent'), []);
});

test('getNextTrackIndex handles repeat off, all, one, and shuffle', () => {
  assert.equal(getNextTrackIndex(0, 3, 'off', false), 1);
  assert.equal(getNextTrackIndex(2, 3, 'off', false), -1);
  assert.equal(getNextTrackIndex(2, 3, 'all', false), 0);
  assert.equal(getNextTrackIndex(1, 3, 'one', false), 1);
  assert.equal(getNextTrackIndex(1, 3, 'off', true, () => 0.35), 2);
  assert.equal(getNextTrackIndex(0, 0, 'all', false), -1);
});

test('getPreviousTrackIndex restarts track after 3 seconds and wraps at start', () => {
  assert.equal(getPreviousTrackIndex(2, 4, 5), 2);
  assert.equal(getPreviousTrackIndex(2, 4, 1), 1);
  assert.equal(getPreviousTrackIndex(0, 4, 0.5), 3);
  assert.equal(getPreviousTrackIndex(0, 0, 0), -1);
});

test('validateAuthForm validates login and registration constraints', () => {
  assert.equal(
    validateAuthForm('login', { email: 'user@example.com', password: 'password123' }).valid,
    true,
  );
  assert.equal(
    validateAuthForm('login', { email: 'bad-email', password: '' }).valid,
    false,
  );

  const mismatch = validateAuthForm('register', {
    username: 'Sam',
    email: 'sam@example.com',
    password: 'password123',
    confirmPassword: 'password456',
  });
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.errors.confirmPassword, 'Passwords do not match.');

  const ok = validateAuthForm('register', {
    username: 'Sam',
    email: 'sam@example.com',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(ok.valid, true);
});

test('validateUploadInput accepts MP3/WAV and rejects invalid formats', () => {
  assert.equal(validateUploadInput('Night Sky', 'track.mp3', 'cover.jpg').valid, true);
  assert.equal(validateUploadInput('Morning Rain', 'track.wav', null).valid, true);
  assert.equal(validateUploadInput('', 'track.mp3').valid, false);
  assert.equal(validateUploadInput('Bad Audio', 'track.ogg').valid, false);
  assert.equal(validateUploadInput('Bad Cover', 'track.mp3', 'art.bmp').valid, false);
});

test('parseWavDurationSeconds reads valid RIFF/WAVE headers', () => {
  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const durationSec = 5;
  const dataSize = sampleRate * numChannels * (bitsPerSample / 8) * durationSec;
  const buf = new Uint8Array(44);
  const view = new DataView(buf.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  assert.equal(parseWavDurationSeconds(buf), 5);
  assert.equal(parseWavDurationSeconds(new Uint8Array(10)), 0);
});

test('buildPlaylistCoverSlots returns up to four unique cover URLs', () => {
  const covers = buildPlaylistCoverSlots([
    { coverUrl: '/a.jpg' },
    { coverUrl: '/a.jpg' },
    { coverUrl: null },
    { coverUrl: '/b.jpg' },
    { coverUrl: '/c.jpg' },
    { coverUrl: '/d.jpg' },
    { coverUrl: '/e.jpg' },
  ]);
  assert.deepEqual(covers, ['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg']);
});

test('computeEffectiveVolume ducks audio to 5% while held and restores actual volume', () => {
  assert.equal(computeEffectiveVolume(0.8, false, false), 0.8);
  assert.equal(computeEffectiveVolume(0.8, false, true), 0.05);
  assert.equal(computeEffectiveVolume(0.02, false, true), 0.02);
  assert.equal(computeEffectiveVolume(0.8, true, false), 0);
  assert.equal(computeEffectiveVolume(0.8, true, true), 0);
  assert.equal(computeEffectiveVolume(1.5, false, false), 1);
  assert.equal(computeEffectiveVolume(-0.2, false, false), 0);
});
