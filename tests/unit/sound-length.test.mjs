// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The length of a song from its file's first bytes (src/sound-length.js), on files built here byte by byte. Twelve files written by
// ffmpeg (WAV, FLAC and MP3 of a fixed and a changing rate, with and without the encoder's count) were compared by hand: at most
// 0.11 s from what ffprobe says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { headerSeconds } from '../../src/sound-length.js';

const text = (s) => [...s].map((c) => c.charCodeAt(0));
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u32le = (n) => u32(n).reverse();
const file = (bytes, name = 'a', type = '') => new File([Uint8Array.from(bytes)], name, { type });
const near = (got, want) => assert.ok(got !== null && Math.abs(got - want) < 1e-3, `${got}, not ${want}`);

const fmt = (rate, channels, bits) => [...text('fmt '), ...u32le(16), 1, 0, channels, 0, ...u32le(rate), ...u32le((rate * channels * bits) / 8), (channels * bits) / 8, 0, bits, 0];
const wav = (chunks) => file([...text('RIFF'), ...u32le(0), ...text('WAVE'), ...chunks.flat()]);

test('WAV: what stands before the sound is stepped over, and no more is believed than is there', async () => {
  const sound = new Array(8000).fill(0);
  near(await headerSeconds(wav([fmt(8000, 1, 16), text('data'), u32le(8000), sound])), 0.5);
  near(await headerSeconds(wav([text('LIST'), u32le(5), [1, 2, 3, 4, 5, 0], fmt(4000, 2, 8), text('data'), u32le(8000), sound])), 1);
  near(await headerSeconds(wav([fmt(8000, 1, 16), text('data'), u32le(0xffffffff), sound])), 0.5); // written as a stream
  assert.equal(await headerSeconds(wav([text('data'), u32le(8000), sound])), null); // no word of its kind
  assert.equal(await headerSeconds(wav([fmt(8000, 1, 16)])), null);
});

test('FLAC: the count of its own first block, past a tag too; none where the encoder had none', async () => {
  const flac = (hertz, samples) => [...text('fLaC'), 0, 0, 0, 34, ...new Array(10).fill(0), ...u32(((hertz << 12) | (1 << 9) | (15 << 4) | Math.floor(samples / 2 ** 32)) >>> 0), ...u32(samples >>> 0), ...new Array(16).fill(0)];
  near(await headerSeconds(file(flac(48000, 96000))), 2);
  near(await headerSeconds(file(flac(96000, 2 ** 32 + 96000))), 2 ** 32 / 96000 + 1);
  near(await headerSeconds(file([...text('ID3'), 4, 0, 0, 0, 0, 1, 2, ...new Array(130).fill(7), ...flac(44100, 44100)])), 1);
  assert.equal(await headerSeconds(file(flac(48000, 0))), null);
});

/** Frames of layer III, silent inside: MPEG-1 at 44.1 kHz stereo, or MPEG-2 at 22.05 kHz mono. */
const frame = (kbit, { old = false, put = [] } = {}) => {
  const at = (old ? [0, 8, 16, 24, 32, 40, 48, 56, 64] : [0, 32, 40, 48, 56, 64, 80, 96, 112, 128]).indexOf(kbit);
  const bytes = new Array(Math.floor(((old ? 576 : 1152) * kbit * 1000) / 8 / (old ? 22050 : 44100))).fill(0);
  bytes.splice(0, 4, 0xff, old ? 0xf3 : 0xfb, at << 4, old ? 0xc0 : 0);
  for (const [where, what] of put) bytes.splice(where, what.length, ...what);
  return bytes;
};
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).flat();

test('MP3: the encoder’s count, or the size where every frame has one rate; a rate that changes without a count is not guessed', async () => {
  const mp3 = (bytes, type = 'audio/mpeg') => file(bytes, 'a.mp3', type);
  const second = 44100 / 1152;
  near(await headerSeconds(mp3([...frame(128, { put: [[36, [...text('Xing'), 0, 0, 0, 1, ...u32(1000)]]] }), ...many(3, () => frame(64))])), 1000 / second);
  near(await headerSeconds(mp3([...frame(128, { put: [[36, [...text('VBRI'), ...new Array(10).fill(0), ...u32(500)]]] }), ...many(3, () => frame(96))])), 500 / second);
  const plain = many(200, () => frame(128));
  near(await headerSeconds(mp3(plain)), (plain.length * 8) / 128000);
  near(await headerSeconds(mp3([...plain, ...text('TAG'), ...new Array(125).fill(0)])), (plain.length * 8) / 128000);
  const old = many(200, () => frame(48, { old: true }));
  near(await headerSeconds(mp3(old)), (old.length * 8) / 48000);
  assert.equal(await headerSeconds(mp3(many(40, (i) => frame(i % 2 ? 128 : 64)))), null);
  // a tag with a picture larger than what is read at once stands before the sound
  const size = 200000;
  near(await headerSeconds(file([...text('ID3'), 3, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127, ...new Array(size).fill(0xff), ...plain], 'no name')), (plain.length * 8) / 128000);
});

test('what it does not know it does not guess: other kinds, noise, an empty file', async () => {
  for (const bytes of [[], [1, 2, 3], text('OggS and more of it'), [0, 0, 0, 32, ...text('ftypM4A ')], many(4000, (i) => (i * 7919) & 255), [0xff, 0xfb, 0x90, 0, 1, 2, 3]]) assert.equal(await headerSeconds(file(bytes, 'a.mp3', 'audio/mpeg')), null);
  assert.equal(await headerSeconds(/** @type {any} */ ({ slice: () => ({ arrayBuffer: () => Promise.reject(new Error('gone')) }) })), null);
});
