// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The parts of the app that need no page: the track list's model, the device module, the forms,
// the light of a level, the overview, and the rig with the made-up signal.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { Tracks, fingerprint } from '../../src/tracks.js';
import { Store } from '../../src/store.js';
import { BLUETOOTH_WORDS, DEFAULT_ROUTE, PHONES_KEYS, ROUTES, ROUTE_WORDS, TABLE, capabilities, deckRoom, deckShare, deviceSettings, engineLimits, fitsDeck, fitsMemory, headerSound, isMusic, keepLeft, keepPhones, keptRoute, keptSink, playsType, soundOf, takeLeft, tooLateToCue } from '../../src/device.js';
import { formOf, isLow, stacks, wholeHands } from '../../src/forms.js';
import { LIGHT_FLOOR_DB, LIGHT_TOP_DB, lightOfLevel, widen } from '../../src/levels.js';
import { follow } from '@chethandvg/design-system/core.js';
import { overview } from '../../src/overview.js';
import { CHUNK_SAMPLES, READING_STRIDE } from '@chethandvg/web-audio-kit/table.js';
import { Peaks } from '@chethandvg/web-audio-kit/host.js';
import { Rig, silencedDecks, silences } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { outOfMemory, tooLong, unreadable } from '../../src/unreadable.js';
import { soundFormat } from '@chethandvg/web-audio-kit/decode.js';
import { bandsAt, cutoffOf, eqPass, filterControl, filterPass, qOf } from '../../src/response.js';
import { BANDS, axis, gainOf } from '@chethandvg/design-system/core.js';
import { say } from '@chethandvg/design-system/units.js';
import { memoryStore } from './memory-store.mjs';
import { compile, tone } from './node-engine.mjs';
import { savesIn } from '../save-check.mjs';

const file = (name, bytes, type = '') => new File([bytes], name, { type });
const noise = (n, seed) => Uint8Array.from({ length: n }, (_, i) => Math.imul(i + 1, 2654435761 ^ Math.imul(seed, 40503)) >>> 24);

test('a fingerprint: the same bytes under any name give the same one; other bytes another', async () => {
  const a = noise(300_000, 1);
  assert.equal(await fingerprint(file('one.mp3', a)), await fingerprint(file('renamed.mp3', a)));
  const b = a.slice();
  b[150_000] ^= 1; // one bit in the middle piece
  assert.notEqual(await fingerprint(file('one.mp3', a)), await fingerprint(file('one.mp3', b)));
  assert.match(await fingerprint(file('tiny.wav', noise(10, 2))), /^[0-9a-f]{32}$/);
});

test('the list: add (music and video only, each file once), find a file again, remove one, several, all', async () => {
  const t = new Tracks({ store: new Store(undefined) }); // no IndexedDB in Node: kept for this visit only
  await t.open();
  const files = [file('a.mp3', noise(5000, 1), 'audio/mpeg'), file('b.mp4', noise(5000, 2), 'video/mp4'), file('c.flac', noise(5000, 3)), file('notes.txt', noise(50, 4), 'text/plain')];
  const r = await t.add(files);
  assert.deepEqual(r, { added: 3, found: 0, skipped: ['notes.txt'] });
  assert.deepEqual([...t.list.values()].map((e) => e.name), ['a.mp3', 'b.mp4', 'c.flac']);
  const again = await t.add([file('a copy.mp3', noise(5000, 1), 'audio/mpeg')]);
  assert.deepEqual(again, { added: 0, found: 1, skipped: [] });
  const [a, b, c] = t.list.keys();
  assert.equal(t.status(a), 'ready');
  t.files.delete(a); // as on a later visit, where the browser kept no access
  assert.equal(t.status(a), 'missing');
  assert.equal(await t.file(a, false), null);
  await t.add([files[0]]);
  assert.equal(t.status(a), 'ready');
  await t.remove([b]);
  assert.deepEqual([...t.list.keys()], [a, c]);
  await t.remove([a, c]);
  assert.equal(t.list.size, 0);
  await t.add(files.slice(0, 2));
  await t.clear();
  assert.equal(t.list.size, 0);
  assert.equal(t.files.size, 0);
});

/**
 * A kept folder handle (FileSystemDirectoryHandle) over `files`, with the browser's permission as
 * `permission`. `place` is the folder itself on the drive: two handles to one place are the same
 * entry (isSameEntry); a place that is `gone` (a drive taken out) cannot be read.
 */
const folderOf = (name, files, permission = 'granted', place = { files, gone: false }) => ({
  name,
  kind: 'directory',
  permission,
  place,
  get files() { return place.files; },
  set files(list) { place.files = list; },
  async queryPermission() { return this.permission; },
  answer: 'granted', // what the person says to the browser's question
  async requestPermission() { return this.answer; },
  async isSameEntry(other) { return other.place === place; },
  async *values() {
    if (place.gone) throw new DOMException('A requested file or directory could not be found.', 'NotFoundError');
    for (const f of place.files) yield { kind: 'file', name: f.name, getFile: async () => f };
  },
});
/** The same folder picked again: the browser gives a new handle to it. */
const pickedAgain = (h) => folderOf(h.name, h.files, h.permission, h.place);

test('a track removed from a kept folder stays removed on later visits; adding it or the folder on purpose brings it back', async () => {
  const store = memoryStore();
  const songs = ['a.wav', 'b.wav', 'c.wav', 'd.wav'].map((n, i) => file(n, noise(4000, 20 + i), 'audio/wav'));
  const dir = folderOf('Music', songs);
  const names = (t) => [...t.list.values()].map((e) => e.name);
  const idOf = (t, n) => [...t.list.values()].find((e) => e.name === n).id;
  const visit = async () => {
    const t = new Tracks({ store: /** @type {any} */ (store) });
    await t.open();
    return t;
  };
  const one = await visit();
  await one.add([songs[3]]); // d.wav by the picker first; the folder holds it too
  await one.addFolder(dir);
  assert.deepEqual(names(one), ['d.wav', 'a.wav', 'b.wav', 'c.wav']);
  await one.remove([idOf(one, 'b.wav'), idOf(one, 'd.wav')]);
  // a later visit where the browser still grants the folder: it is read again at once
  const two = await visit();
  assert.deepEqual(names(two), ['a.wav', 'c.wav']);
  // a later visit where the browser asks first: the folder is read on the first load from it
  dir.permission = 'prompt';
  const three = await visit();
  assert.equal(three.status(idOf(three, 'a.wav')), 'folder');
  assert.ok(await three.file(idOf(three, 'a.wav'), true), 'the file of a folder track');
  assert.deepEqual(names(three), ['a.wav', 'c.wav']);
  // a new file in the folder is still added by a read of the folder
  dir.files = [...songs, file('e.wav', noise(4000, 30), 'audio/wav')];
  dir.permission = 'granted';
  assert.deepEqual(names(await visit()), ['a.wav', 'c.wav', 'e.wav']);
  // the file added again on purpose comes back, and stays
  await (await visit()).add([songs[3]]);
  assert.deepEqual(names(await visit()), ['a.wav', 'c.wav', 'e.wav', 'd.wav']);
  // the folder added again on purpose brings back what was removed from it
  await (await visit()).addFolder(dir);
  assert.deepEqual(names(await visit()), ['a.wav', 'c.wav', 'e.wav', 'd.wav', 'b.wav']);
  // "Remove all" forgets the folders and what was removed; with no folder kept, nothing is remembered
  const six = await visit();
  await six.clear();
  assert.deepEqual([(await store.all('removed')).length, (await store.all('folders')).length, six.removed.size], [0, 0, 0]);
  await six.add([songs[0]]);
  await six.remove([idOf(six, 'a.wav')]);
  assert.equal((await store.all('removed')).length, 0);
});

test('kept folders are told apart by the browser, not by name; a file that left its folder, or a folder that cannot be read, asks for the file again', async () => {
  const store = memoryStore();
  const [a, b, c] = ['a.wav', 'b.wav', 'c.wav'].map((n, i) => file(n, noise(4000, 40 + i), 'audio/wav'));
  const idOf = (t, n) => [...t.list.values()].find((e) => e.name === n).id;
  const visit = async () => {
    const t = new Tracks({ store: /** @type {any} */ (store) });
    await t.open();
    return t;
  };
  const laptop = folderOf('Music', [a, b]);
  const usb = folderOf('Music', [c]); // another folder with the same name, on a USB drive
  const one = await visit();
  await one.addFolder(laptop);
  await one.addFolder(usb);
  assert.equal(one.folders.length, 2, 'two folders of the same name are both kept');
  const again = pickedAgain(laptop);
  await one.addFolder(again); // the laptop's folder picked again: a new handle to the same folder
  assert.equal(one.folders.length, 2, 'the same folder picked again is kept once');
  assert.deepEqual([...one.list.values()].map((e) => e.name), ['a.wav', 'b.wav', 'c.wav']);
  // a later visit where the browser asks first: each track is read from its own folder
  again.permission = usb.permission = 'prompt';
  const two = await visit();
  assert.equal(two.folders.length, 2);
  for (const [n, f] of [['a.wav', a], ['c.wav', c]]) {
    assert.equal(two.status(idOf(two, n)), 'folder', n);
    assert.equal(await two.file(idOf(two, n), true), f, n);
  }
  // b.wav leaves its folder outside the app: once the folder is read, its track says so and asks for the file
  laptop.files = [a];
  again.permission = 'granted';
  const three = await visit();
  const idB = idOf(three, 'b.wav');
  assert.equal(three.status(idOf(three, 'a.wav')), 'ready');
  assert.equal(three.status(idB), 'missing');
  assert.equal(await three.file(idB, true), null);
  const bHandle = { kind: 'file', name: 'b.wav', getFile: async () => b, async queryPermission() { return 'granted'; } };
  await three.add([b], { handles: [bHandle] }); // picked again (with a kept handle, where the browser gives one): the same track, readable again
  assert.equal(three.status(idB), 'ready');
  assert.equal(three.list.size, 3);
  assert.equal(three.list.get(idB).folder, undefined, 'no longer tied to the folder it left');
  // the USB drive is taken out: the visit opens, and its track asks for the file once its folder was tried
  usb.place.gone = true;
  usb.permission = 'granted';
  const four = await visit();
  assert.equal(four.status(idB), 'kept', 'b.wav is kept by its own handle on later visits');
  // its file is then moved outside the app: the kept handle fails, and the row asks for the file
  bHandle.getFile = async () => { throw new DOMException('A requested file or directory could not be found.', 'NotFoundError'); };
  assert.equal(await four.file(idB, true), null);
  assert.equal(four.status(idB), 'missing');
  await four.add([b]); // Pick file (no handle in this browser): readable this visit, the dead handle dropped
  assert.deepEqual([four.status(idB), four.list.get(idB).handle], ['ready', undefined]);
  assert.equal(four.status(idOf(four, 'c.wav')), 'missing');
  assert.equal(await four.file(idOf(four, 'c.wav'), true), null);
  assert.equal(four.folders.filter((f) => !f.granted).length, 1, 'the folder can be tried again ("Use the folder again")');
  // the drive is back and its folder is picked again: the track is found, still one folder for it
  usb.place.gone = false;
  await four.addFolder(pickedAgain(usb));
  assert.equal(four.status(idOf(four, 'c.wav')), 'ready');
  assert.equal(four.folders.length, 2);
  // a later visit where the person says no to the browser's question for the laptop's folder: its files are not "missing"
  again.permission = 'prompt';
  again.answer = 'denied';
  const five = await visit();
  const idA = idOf(five, 'a.wav');
  assert.equal(five.status(idA), 'folder');
  assert.equal(await five.file(idA, true), null);
  assert.equal(five.status(idA), 'refused', 'a no to the question is not a file missing from its folder');
  again.answer = 'granted'; // "Use the folder again", and this time yes
  assert.equal(await five.useFolder(/** @type {any} */ (five.folders.find((f) => f.id === five.list.get(idA).folder)), true), true);
  assert.equal(five.status(idA), 'ready');
});

test('the device module: one table, the app columns, checks by ability, the limits', () => {
  for (const name of ['standard', 'small']) {
    const row = TABLE[name];
    for (const key of ['decks', 'trackMinutes', 'chunkSamples', 'outputOffsetMs', 'maxFileMB']) assert.equal(typeof row[key], 'number', `${name}.${key}`);
  }
  assert.ok(TABLE.standard.decks >= 2 && TABLE.small.decks >= 2, 'levels 1 and 2 need two decks on every kind of device');
  const store = { getItem: () => null };
  assert.equal(deviceSettings({}, { nav: { deviceMemory: 2 }, store }).maxFileMB, TABLE.small.maxFileMB);
  assert.equal(deviceSettings({}, { nav: {}, store }).maxFileMB, TABLE.standard.maxFileMB);
  assert.equal(deviceSettings({ maxFileMB: 5 }, { nav: {}, store }).maxFileMB, 5);
  const none = capabilities({ navigator: {} });
  assert.equal(none.filePicker || none.folderPicker || none.wakeLock || none.audioWorklet, false);
  const some = capabilities({ navigator: { wakeLock: {} }, showDirectoryPicker() {}, showOpenFilePicker() {}, HTMLInputElement: { prototype: { webkitdirectory: false } } });
  assert.deepEqual([some.folderPicker, some.filePicker, some.folderInput, some.wakeLock], [true, true, true, true]);
  const row = TABLE.standard;
  assert.equal(fitsMemory({ size: row.maxFileMB * 1048576 }, row), true);
  assert.equal(fitsMemory({ size: row.maxFileMB * 1048576 + 1 }, row), false);
  const minutes = (m, sr = 48000) => ({ sampleRate: sr, channels: [new Float32Array(Math.round(m * 60 * sr)), new Float32Array(0)] });
  assert.equal(fitsDeck(minutes(row.trackMinutes), row, 48000), true);
  assert.equal(fitsDeck(minutes(row.trackMinutes + 0.01), row, 48000), false);
  // by a media element's length, before decoding: an hour is refused, a length a little over (an estimate) is decoded and checked exactly
  const byLength = (s) => headerSound(s == null ? null : { seconds: s }, row, 48000);
  assert.deepEqual([null, row.trackMinutes * 60, row.trackMinutes * 66, 3600].map((s) => !byLength(s) || deckShare(byLength(s), row, 48000) <= 1), [true, true, true, false]);
  for (const name of ['x.MP3', 'clip.mov', 'set.aiff', 'a.webm']) assert.equal(isMusic({ name }), true, name);
  for (const name of ['notes.txt', 'mp3', 'cover.jpg']) assert.equal(isMusic({ name }), false, name);
  assert.equal(isMusic({ name: 'noext', type: 'audio/ogg' }), true);
});

test('a file whose sound cannot be read: the message says what is inside it, and blames the browser only when it lacks the format', () => {
  // the browser does not play the format; it does (so the file may be damaged); it cannot be asked
  assert.equal(unreadable('Song.m4a', 'Dolby Digital Plus (E-AC-3)', { plays: false }), '“Song.m4a” holds Dolby Digital Plus (E-AC-3), which this browser cannot read. It was not loaded.');
  assert.equal(unreadable('Cut.mp3', 'MP3', { plays: true }), '“Cut.mp3” holds MP3, which this browser plays, but its sound could not be read: the file may be damaged or cut short. It was not loaded.');
  assert.equal(unreadable('Cut.mp3', 'MP3'), '“Cut.mp3” holds MP3, and this browser could not read its sound. It was not loaded.');
  assert.equal(unreadable('noise.bin', null, { plays: true }), 'This browser cannot read the sound of “noise.bin”. It was not loaded.');
  assert.equal(unreadable('Cut.m4a', 'Apple Lossless (ALAC)', { reason: 'it is cut short before its sound begins', plays: false }), '“Cut.m4a” holds Apple Lossless (ALAC), but its sound could not be read: it is cut short before its sound begins. It was not loaded.');
  // the device module asks an audio element, by the type the kit gives: a WAV of µ-law sound (format tag 7)
  const wav = new Uint8Array(44);
  const v = new DataView(wav.buffer);
  wav.set(new TextEncoder().encode('RIFF'), 0);
  wav.set(new TextEncoder().encode('WAVEfmt '), 8);
  v.setUint32(16, 16, true);
  v.setUint16(20, 7, true);
  const kind = soundFormat(wav);
  assert.deepEqual(kind, { name: 'WAV (µ-law)', type: 'audio/wav; codecs="7"' });
  const asked = [];
  const doc = (answer) => ({ createElement: () => ({ canPlayType: (t) => (asked.push(t), answer) }) });
  assert.deepEqual([playsType(kind.type, doc('')), playsType(kind.type, doc('maybe')), playsType(kind.type, doc('probably')), playsType(kind.type, {}), playsType(null, doc('maybe'))], [false, true, true, null, null]);
  assert.deepEqual(asked, Array(3).fill('audio/wav; codecs="7"'));
  assert.equal(unreadable('Call.wav', kind.name, { plays: playsType(kind.type, doc('')) }), '“Call.wav” holds WAV (µ-law), which this browser cannot read. It was not loaded.');
  assert.equal(soundFormat(Uint8Array.from({ length: 2000 }, (_, i) => (i * 7919) % 251)), null, 'broken.mp3 of the browser tests: not named');
  // memory: a RangeError, also one a worker passed on by name, or words of memory or allocation
  for (const err of [new RangeError('Invalid typed array length'), Object.assign(new Error('Array buffer allocation failed'), { name: 'RangeError' }), new Error('Array buffer allocation failed'), new Error('its sound needs more memory than this device has free (9:00 of sound)')]) assert.equal(outOfMemory(err), true, err.message);
  for (const err of [new Error('EncodingError'), Object.assign(new Error('it lasts at least 12:00'), { name: 'TooLongError' }), null]) assert.equal(outOfMemory(err), false, String(err?.message));
});

test('one room for a deck: the header, our readers\' limit and the decoded track count it alike, in samples at the file\'s rate', () => {
  const row = TABLE.standard; // 10 minutes of stereo at the engine's rate
  const e = 48000;
  // the room is web-audio-kit's memory per track, and our readers' limit (decodeFile's maxSamples) is that room
  assert.equal(deckRoom(row, e), engineLimits(row, e).trackSamples);
  const track = (seconds, rate, channels) => ({ sampleRate: rate, channels: Array.from({ length: channels }, () => new Float32Array(Math.round(seconds * rate))) });
  const head = (seconds, rate, channels) => ({ seconds, rate, channels, format: 'alac' });
  const fitsByHeader = (h) => deckShare(headerSound(h, row, e), row, e) <= 1;
  // 44.1 kHz stereo with the engine at 44.1 kHz, as before: 10 minutes fit, a second more does not, before and after decoding alike
  for (const [seconds, fits] of [[600, true], [601, false]]) {
    assert.equal(fitsDeck(track(seconds, 44100, 2), row, 44100), fits, `${seconds} s decoded`);
    assert.equal(deckShare(headerSound(head(seconds, 44100, 2), row, 44100), row, 44100) <= 1, fits, `${seconds} s by the header`);
  }
  // mono: a deck holds twice as long; 1.5 and 1.99 times the minutes load, 2.01 times do not
  for (const [minutes, fits] of [[15, true], [19.9, true], [20.1, false]]) {
    assert.equal(fitsByHeader(head(minutes * 60, e, 1)), fits, `${minutes} minutes of mono by the header`);
    assert.equal(fitsDeck(track(minutes * 60, e, 1), row, e), fits, `${minutes} minutes of mono decoded`);
  }
  // 96 kHz stereo of 6:40: fits in minutes, not in samples. The header counts it at the engine's rate
  // (a browser that reads Apple Lossless gives that), so it passes; our reader keeps 96 kHz and
  // refuses it by the same room before it asks for memory; it would not fit decoded either
  const hires = { frames: 400 * 96000, rate: 96000, channels: 2 };
  assert.equal(fitsByHeader(head(400, 96000, 2)), true);
  assert.equal(2 * hires.frames > deckRoom(row, e), true, 'more samples than the readers\' limit');
  assert.equal(fitsDeck(track(400, 96000, 2), row, e), false);
  assert.equal(deckShare(soundOf(track(400, 96000, 2)), row, e), deckShare(hires, row, e));
  // the messages: a high rate says so; mono and a lower rate say how much a deck holds of them
  const told = (sound, r = e) => tooLong('Song.m4a', row.trackMinutes, sound, deckShare(sound, row, r), r);
  assert.equal(told(hires), '“Song.m4a” does not fit a deck on this device: at 96 kHz it takes the room of 13.4 minutes, more than the 10 minutes a deck holds. It was not loaded.');
  assert.equal(told({ frames: 601 * e, rate: e, channels: 2 }), '“Song.m4a” is longer than a deck holds on this device (10 minutes). It was not loaded.');
  assert.equal(told({ frames: 1300 * e, rate: e, channels: 1 }), '“Song.m4a” is longer than a deck holds on this device (20 minutes of mono sound). It was not loaded.');
  assert.equal(told({ frames: 700 * 44100, rate: 44100, channels: 2 }), '“Song.m4a” is longer than a deck holds on this device (10.9 minutes of sound at 44.1 kHz). It was not loaded.');
  // just over the room still reads as more than a deck holds
  assert.match(told({ frames: deckRoom(row, e) / 2 + 1, rate: 96000, channels: 2 }), /the room of 10\.1 minutes, more than the 10 minutes/);
});

test('the four forms at the sizes the tests take pictures at', () => {
  assert.deepEqual([[320, 700], [390, 844], [1280, 800], [3440, 1080], [1080, 1920], [768, 1024]].map(([w, h]) => formOf(w, h)), ['phone', 'phone', 'laptop', 'long', 'tall', 'laptop']);
  assert.deepEqual(['phone', 'laptop', 'long', 'tall'].map(wholeHands), [false, false, true, true]);
  // a phone on its side, whose header stands close; the same phone upright and a low laptop's window do not
  assert.deepEqual([[667, 375], [915, 412], [390, 844], [320, 460], [1280, 480]].map(([w, h]) => isLow(formOf(w, h), h)), [true, true, false, false, false]);
  // a desk with the channel strips takes the long form only where its five modules fit (LONG_STRIPS)
  assert.deepEqual([[3440, 1080], [3840, 1200], [3439, 1080], [3440, 1079], [3000, 1010], [2560, 1000]].map(([w, h]) => formOf(w, h, true)), ['long', 'long', 'laptop', 'laptop', 'laptop', 'laptop']);
  assert.deepEqual([[2560, 1000], [3440, 1000]].map(([w, h]) => formOf(w, h)), ['long', 'long']);
  // a desk with level 5's modules or more keeps the long row where a desk with strips takes it (it scrolls down there)
  assert.deepEqual([[3440, 1080], [3840, 1200], [3000, 1010], [1080, 1920]].map(([w, h]) => formOf(w, h, true, true)), ['long', 'long', 'laptop', 'tall']);
  // a laptop too narrow for its two decks beside the mixer stacks them (BESIDE); one deck never stacks
  const two = { decks: 2, strips: false };
  const strips = { decks: 2, strips: true };
  assert.deepEqual([[601, two], [939, two], [940, two], [601, strips], [1239, strips], [1240, strips], [601, { decks: 1, strips: false }]].map(([w, desk]) => stacks('laptop', w, desk)), [true, true, false, true, true, false, false]);
  assert.equal(stacks('tall', 1080, strips), false); // the tall form has the arrangement of its own
});

test('the light of a level: straight in decibels from the floor to the top', () => {
  assert.equal(lightOfLevel(0), 0);
  assert.equal(lightOfLevel(10 ** (LIGHT_FLOOR_DB / 20)), 0);
  assert.ok(Math.abs(lightOfLevel(10 ** (LIGHT_TOP_DB / 20)) - 1) < 1e-12);
  assert.ok(Math.abs(lightOfLevel(10 ** (-28 / 20)) - 0.5) < 1e-12);
});

test('a wide light (a cable) does not flash with fast music; a small light pulses with the beat', (t) => {
  const dt = 1 / 60;
  const per = 800; // samples of one reading at 48 kHz
  /** The light of the low band of a 55 Hz kick, `rate` kicks a second, one reading a frame for 6 s. */
  const kicks = (rate) => Array.from({ length: 360 }, (_, k) => {
    let s = 0;
    for (let i = 0; i < per; i++) {
      const x = (k * per + i) / 48000;
      s += (0.7 * Math.sin(2 * Math.PI * 55 * x) * Math.exp(-(x % (1 / rate)) * 14)) ** 2;
    }
    return lightOfLevel(Math.sqrt(s / per));
  });
  const rig = new Rig(setupOf(2));
  const cross = rig.get('cross');
  assert.equal(rig.tap('cross'), cross.wide, 'a cable reads the wide light');
  /** How far each reading moves once settled (the last 4 s), as the rig computes them. */
  const swing = (rate) => {
    const m = { lit: { low: 0, mid: 0, high: 0 }, wide: { low: 0, mid: 0, high: 0 }, wideIn: { low: 0, mid: 0, high: 0 } };
    const seen = { lit: [], wide: [] };
    kicks(rate).forEach((low, k) => {
      const out = { low, mid: 0, high: 0 };
      m.lit.low = follow(m.lit.low, low, dt); // as Rig.step
      widen(m, out, dt);
      if (k >= 120) for (const r of ['lit', 'wide']) seen[r].push(m[r].low);
    });
    return Object.fromEntries(Object.entries(seen).map(([r, v]) => [r, Math.max(...v) - Math.min(...v)]));
  };
  for (const rate of [3, 4, 8]) {
    const s = swing(rate);
    t.diagnostic(`${rate} kicks a second: lit moves ${s.lit.toFixed(3)}, wide ${s.wide.toFixed(3)}`);
    assert.ok(s.wide < 0.04, `${rate} a second: the wide light moved ${s.wide}`);
  }
  assert.ok(swing(4).lit > 0.1, 'the small light pulses with four kicks a second');
});

test('a wide light is about as calm on a slow screen as on a 60 Hz one: each frame sees every reading since the last, through the host\'s own holder', (t) => {
  // Hats `rate` times a second (8.1 kHz at 0.05, dying in about 17 ms, as in the test tracks), the high band
  // read 60 times a second, each reading the power of its 1/60 s (as the engine's). The screen draws `fps`
  // frames a second and, as Sound.out does, takes the band's level over the readings since its last frame
  // (Peaks.mean). Four phases of the hats against the frames; the worst counts.
  const power = (t1, rate, start) => {
    let s = 0;
    const n = 800;
    for (let i = 0; i < n; i++) {
      const x = t1 - (n - i) / 48000;
      const since = (((x - start) % (1 / rate)) + 1 / rate) % (1 / rate);
      s += (0.05 * Math.sin(2 * Math.PI * 8100 * x) * Math.exp(-since * 60)) ** 2;
    }
    return s / n;
  };
  /** How far the wide light moves once settled; `latest` feeds it only the reading of the frame's moment, as before. */
  const swing = (fps, rate, latest = false) =>
    Math.max(
      ...[0.003, 0.011, 0.023, 0.04].map((start) => {
        const held = new Peaks();
        const v = new Float64Array(1 + READING_STRIDE);
        const m = { wide: { low: 0, mid: 0, high: 0 }, wideIn: { low: 0, mid: 0, high: 0 } };
        const seen = [];
        for (let k = 1, r = 0; k <= 8 * fps; k++) {
          while ((r + 1) / 60 <= k / fps + 1e-9) {
            v[3] = Math.sqrt(power(++r / 60, rate, start));
            held.add(v);
          }
          const high = latest ? v[3] : held.mean(0).high;
          widen(m, { low: 0, mid: 0, high: lightOfLevel(high) }, 1 / fps);
          if (k > 3 * fps) seen.push(m.wide.high);
        }
        return Math.max(...seen) - Math.min(...seen);
      }),
    );
  for (const rate of [2, 4, 8]) {
    const smooth = swing(60, rate);
    const slow = [30, 17, 10].map((fps) => swing(fps, rate));
    t.diagnostic(`hats ${rate} a second: the wide light moves ${smooth.toFixed(3)} at 60 frames a second, ${slow.map((s) => s.toFixed(3)).join(', ')} at 30, 17 and 10; fed the latest reading only, ${swing(17, rate, true).toFixed(3)} at 17`);
    // Measured: never more than 0.008 above the 60 Hz swing, far under the 0.1 of a flash (DESIGN.md section 2).
    assert.ok(smooth < 0.05 && slow.every((s) => s <= smooth + 0.01), `${rate}: ${smooth}, ${slow}`);
  }
  // The latest reading alone aliases 8 hats a second into a slow swing at 17 frames a second (the Firefox case).
  assert.ok(swing(17, 8, true) > swing(60, 8) + 0.01, 'the test can tell the two ways apart');
});

test('the overview: each band lit where its tone plays, by the engine itself', async () => {
  const { module } = await compile();
  const sr = 48000;
  const parts = [80, 1000, 9000].map((hz) => tone(hz, 1, 0.5, sr).channels[0]);
  const c = new Float32Array(3 * sr);
  parts.forEach((p, i) => c.set(p, i * sr));
  const o = await overview(module, { sampleRate: sr, channels: [c, c] });
  assert.equal(o.columns, 120);
  const at = (i) => [o.low[i], o.mid[i], o.high[i]];
  for (const [i, band] of [[20, 0], [60, 1], [100, 2]]) {
    const v = at(i);
    assert.ok(v[band] > 0.9, `column ${i}: band ${band} at ${v[band]}`);
    for (const other of [0, 1, 2].filter((x) => x !== band)) assert.ok(v[other] < 0.5 * v[band], `column ${i}: band ${other} at ${v[other]}`);
  }
  // In slices: with a clock on which every step takes longer than a slice, it pauses after each piece of
  // the track that goes into the engine (9 of them here), as well as after each column; the same columns.
  let pauses = 0;
  let clock = 0;
  const sliced = await overview(module, { sampleRate: sr, channels: [c, c] }, { now: () => (clock += 100), pause: async () => void (pauses += 1) });
  const pieces = Math.ceil((3 * sr) / (CHUNK_SAMPLES / 2));
  assert.equal(pauses, pieces + o.columns, `${pauses} pauses for ${pieces} pieces and ${o.columns} columns`);
  assert.deepEqual([sliced.low, sliced.mid, sliced.high], [o.low, o.mid, o.high]);
});

test('the made-up signal still moves the rig of every level (the demo desk)', () => {
  for (const { level } of LEVELS) {
    const rig = new Rig(setupOf(level));
    for (let i = 0; i < 120; i++) rig.step(1 / 60);
    const master = [...rig.modules.values()].find((m) => m.type === 'master');
    assert.ok(master && master.level > 0, `level ${level}: the master is lit`);
  }
});

test("what the EQ and the filter let through: as the engine's blocks do, drawn", () => {
  // The split's three bands add back to the whole sound at every frequency (LR4 magnitudes).
  for (const hz of [20, 100, 250, 800, 2500, 8000, 20000]) {
    const b = bandsAt(hz);
    assert.ok(Math.abs(b.low + b.mid + b.high - 1) < 1e-12, `${hz} Hz`);
  }
  assert.ok(Math.abs(bandsAt(250).low - 0.5) < 1e-12 && Math.abs(bandsAt(2500).high - 0.5) < 0.01);
  // The EQ at rest passes everything; a cut takes its band out in the band's middle.
  const rest = eqPass({ low: 0.5, mid: 0.5, high: 0.5 });
  assert.ok([30, 700, 12000].every((hz) => Math.abs(rest(hz) - 1) < 1e-12));
  const cut = eqPass({ low: 0.5, mid: 0.5, high: 0.5, cutLow: true });
  assert.ok(cut(40) < 0.01 && Math.abs(cut(10000) - 1) < 1e-6);
  assert.ok(Math.abs(eqPass({ low: 1, mid: 0.5, high: 0.5 })(30) - gainOf(1)) < 1e-3);
  // The filter: the middle passes everything; the cutoff is the words' (say.filter) and the engine's.
  assert.equal(filterControl(0.5), 0);
  assert.equal(filterPass({ filter: 0.5, edge: 1 })(1000), 1);
  for (const v of [0.1, 0.3, 0.7, 0.9]) {
    const hz = cutoffOf(v);
    const k = filterControl(v);
    const engine = k <= 0 ? 20000 * (20 / 20000) ** -k : 20 * (20000 / 20) ** k; // mixing-core's filter_cutoff at 48 kHz
    assert.ok(Math.abs(hz / engine - 1) < 1e-12, `${v}: ${hz} against ${engine}`);
    assert.ok(say.filter(v).endsWith(say.hz(hz)), `${say.filter(v)} against ${say.hz(hz)}`);
  }
  assert.ok(Math.abs(qOf(0) - Math.SQRT1_2) < 1e-12 && Math.abs(qOf(1) - 4) < 1e-12);
  // A low-pass at 632 Hz (0.25): -3 dB at its cutoff with Edge 0, about -24 dB two octaves above.
  const lp = filterPass({ filter: 0.25, edge: 0 });
  assert.ok(Math.abs(20 * Math.log10(lp(cutoffOf(0.25))) + 3.01) < 0.01);
  assert.ok(Math.abs(20 * Math.log10(lp(4 * cutoffOf(0.25))) + 24.1) < 0.2);
  assert.ok(filterPass({ filter: 0.75, edge: 0 })(BANDS.low.from) < 0.01 && axis(cutoffOf(0.75)) === 0.5);
});

test('the headphones: every route has words, the choice is kept for the device and falls back to Master only where it is not offered; a late output is said', () => {
  assert.deepEqual(Object.keys(ROUTE_WORDS), Object.keys(ROUTES));
  assert.ok(Object.values(ROUTE_WORDS).every((w) => w.name && w.words.length > 20));
  assert.match(ROUTE_WORDS.four.words, /Not tested/);
  assert.match(ROUTE_WORDS.device.words, /Experimental.*drift/s);
  assert.match(ROUTE_WORDS.device.words, /Find outputs: the browser asks once for the microphone, only to list the outputs/, 'the microphone question is said where everyone sees it');
  assert.match(ROUTE_WORDS.split.words, /DJ split cable.*not a plain headphone splitter/s, 'the cable Split needs, and the one that will not work');
  assert.match(BLUETOOTH_WORDS, /0\.4 s/);
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(DEFAULT_ROUTE, 'master', 'a device starts with the speakers as they are');
  assert.equal(keptRoute(['master', 'split'], store), 'master');
  assert.equal(new Rig(setupOf(5)).get('master').controls.route, 'master', 'level 5 starts with Master only');
  keepPhones('route', 'four', store);
  keepPhones('sink', 'b2', store);
  assert.deepEqual([m.get(PHONES_KEYS.route), keptSink(store)], ['four', 'b2']);
  assert.equal(keptRoute(['master', 'split', 'four'], store), 'four');
  assert.equal(keptRoute(['master', 'split'], store), 'master', 'a route this device no longer offers (a card unplugged) falls back to the speakers as they are, not to Split');
  const row = TABLE.standard;
  assert.equal(tooLateToCue({ baseLatency: 0.004, outputLatency: 0.024 }, row), null);
  assert.equal(tooLateToCue({ baseLatency: 0.004, outputLatency: 0.28 }, row), 284);
});

test('a silenced deck: its channel at Level 0 or off, or its EQ on with all three cuts, silences it; it counts only while it plays and only when what silences it leaves', () => {
  const rig = new Rig(setupOf(3));
  const ch = rig.get('ch:B');
  const eq = rig.get('eq:B');
  assert.equal(silences(ch), false);
  rig.set('ch:B', 'level', 0);
  assert.equal(silences(ch), true);
  rig.set('ch:B', 'level', 1);
  rig.power('ch:B', false);
  assert.equal(silences(ch), true);
  rig.power('ch:B', true);
  for (const c of ['cutLow', 'cutMid', 'cutHigh']) rig.set('eq:B', c, true);
  assert.equal(silences(eq), true);
  rig.power('eq:B', false);
  assert.equal(silences(eq), false, 'an EQ switched off passes the sound');
  rig.power('eq:B', true);
  rig.get('deck:B').play(true);
  assert.deepEqual(silencedDecks(rig, setupOf(2)).map((m) => m.id), ['deck:B']);
  assert.deepEqual(silencedDecks(rig, setupOf(4)), [], 'the strips stay at level 4');
  assert.deepEqual(silencedDecks(rig, setupOf(1)), [], 'deck B leaves at level 1 (it fades out as it goes)');
  rig.get('deck:B').play(false);
  assert.deepEqual(silencedDecks(rig, setupOf(2)), [], 'a deck that does not play');
  rig.get('deck:B').play(true);
  assert.deepEqual(rig.load(setupOf(2)), { paused: ['deck:B'], left: [] });
  assert.equal(rig.get('deck:B').deck.playing, false);
});

test("what a page puts aside as it goes (the free desk's last change, edit.js) is taken once by the next page; blocked storage loses it without a fault", () => {
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  assert.equal(takeLeft(store), null, 'nothing put aside');
  keepLeft('{"name":"Free","modules":[]}', store);
  assert.equal(takeLeft(store), '{"name":"Free","modules":[]}');
  assert.equal(takeLeft(store), null, 'taken once');
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
  keepLeft('{}', blocked);
  assert.equal(takeLeft(blocked), null);
  assert.equal(takeLeft(null), null, 'no storage at all');
});

test('every file the app gives a person leaves the page through download.js: no other source makes a download link, writes a picked file or opens a picker that writes', () => {
  const names = [...['src', 'src/modules', 'src/link', 'src/event', 'src/lessons'].flatMap((dir) => readdirSync(new URL(`../../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`)), 'index.html', 'screen.html'];
  const sources = Object.fromEntries(names.map((path) => [path, readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')]));
  const { 'src/download.js': own, ...others } = sources;
  // two places give the person no file: the Library's worker writes its copies in the origin's private storage (src/read.worker.js),
  // and a media element reads a track's length from a blob's address on the page (src/tracks.js, mediaSeconds)
  assert.deepEqual(savesIn(others).map((found) => found.replace(/:\d+:/, ':')).sort(), ['src/read.worker.js: createWritable', 'src/tracks.js: createObjectURL']);
  assert.equal(savesIn({ own }).length, 5, 'and its own ways are found: a link, a picker that writes, the stream into it');
  // each way planted alone in a source is found, however it is written; what only reads is not
  const ways = ['a.download = name;', 'a["download"] = `${name}.json`;', 'Object.assign(a, { href, download });', 'Object.assign(a, { "download": "x.json" });', 'a.setAttribute("download", name);', 'a.toggleAttribute("download", true);', 'el.innerHTML = `<a class="k" href="${href}" download="${name}">x</a>`;', 'await window.showSaveFilePicker({ suggestedName: name });', 'await self["showSaveFilePicker"]();', 'await showDirectoryPicker({\n  id: { of: "x" }.of,\n  mode: "readwrite",\n});', 'await showDirectoryPicker(options);', 'await showDirectoryPicker({ ...options });', 'await handle.requestPermission({ mode: "readwrite" });', 'const w = await handle.createWritable();', 'location.href = URL.createObjectURL(blob);', 'window.open(`data:application/json,${text}`);', 'location.href = "data:text/plain,x";', 'await navigator.share({ files });', 'await nav.share({ title, "files": [f] });', 'await navigator.share(all);', 'await navigator.share({ ...all });', 'saveAs(blob, name);'];
  for (const way of ways) assert.ok(savesIn({ 'planted.js': way }).length > 0, way);
  const reads = ['// a.download = name\n', 'import { download } from "./download.js"; download(name, blob);', 'await r.download(take);', 'key("download", html("recorder.download"));', 'await showDirectoryPicker({ mode: "read" });', 'await showDirectoryPicker();', 'db.transaction(store, "readwrite");', 'const { download } = keys;', 'text.replace("data", "x");', 'share.open(href);', 'await nav.share({ title, url });'];
  for (const read of reads) assert.deepEqual(savesIn({ 'planted.js': read }), [], read);
  assert.deepEqual(savesIn({ 'p.html': '<!-- <a href="x" download>x</a> --><a href="x">y</a>' }), []);
  assert.equal(savesIn({ 'p.html': '<a href="x"\n  download>x</a>' }).length, 1);
});

test("the page keeps clear of the screen's notch, corners and home bar where it reaches under them (viewport-fit=cover): the body takes the four insets, and a turned body each from the screen's side it stands at", () => {
  const css = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const padding = (selector) => new RegExp(`\\n\\s*${selector.replace(/[[\]]/g, '\\$&')} \\{[^}]*padding: ([^;]+);`).exec(css)?.[1].match(/safe-area-inset-(\w+)/g)?.map((m) => m.slice(16));
  assert.match(page, /viewport-fit=cover/);
  assert.deepEqual(padding('body'), ['top', 'right', 'bottom', 'left']);
  // turned a quarter clockwise: the body's top, right, bottom and left stand at the screen's right, bottom, left and top
  assert.deepEqual(padding(':root[data-pd-turn] body'), ['right', 'bottom', 'left', 'top']);
});

