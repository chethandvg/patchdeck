// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The instrument (0.7): keys, scales and chords (src/scales.js); the table of its sounds against web-audio-kit's own lists, and
// the surface of each at every octave, in every key (src/instrument.js); the module on the desk (as many as the device holds, a
// saved desk); a made sound chosen on the real engine (web-audio-kit's WebAssembly in Node): loaded while the old one plays on,
// a note on the frame of the beat, why one is not to be had (src/instruments.js, want); the packs' store; the computer's keys and
// a MIDI keyboard, with one holder for the page and beside a controller's mapping (src/play-keys.js, src/midi.js, Keybed); the
// credits a take owes; the build's copy of the packs (vite.config.js). The recorded packs' own sound needs a browser's decoder: tests/browser/instrument.mjs.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { KEY_CODES } from '@chethandvg/web-audio-kit/keys.js';
import { INSTRUMENT_NOTES, MADE, NOTES, ZONE_STRIDE } from '@chethandvg/web-audio-kit/table.js';
import { TABLE, engineLimits } from '../../src/device.js';
import { KINDS, addModule, addable, fromSaved, itemWords, toSaved } from '../../src/free.js';
import { HARDEST, creditsHeard, stepSounds } from '../../src/instrument.js';
import { BETTER, DRUM_NAMES, EVENED, FAMILY_NAMES, PACK_CACHE, Packs, SOUNDS, SOUND_NAMES, evened, isMade, madeInfo, wantAgain, whyNot } from '../../src/instruments.js';
import { followLoop, hzOfNote, paint } from '../../src/kinds.js';
import { Keybed, Ports, decode, loudnessOf } from '../../src/midi.js';
import { PlayKeys } from '../../src/play-keys.js';
import { Rig } from '../../src/rig.js';
import { GUITAR, SCALES, chordsOf, fits, keyOfDeck, notesFrom, sayChord, strum, tonesOf } from '../../src/scales.js';
import { EMPTY } from '../desks.mjs';
import { PACKS_LIST, packsFolder } from '../../scripts/packs.mjs';
import { instruments } from '../../vite.config.js';
import { install } from '../stand-in-midi.mjs';
import { MadeWorker, desk, fullest, playInstruments, until } from './node-engine.mjs';

const PACKS = pathToFileURL(`${packsFolder()}/`);
const manifest = JSON.parse(await readFile(join(PACKS_LIST, 'instruments.json'), 'utf8'));
const STANDARD = engineLimits(TABLE.standard, 48000);
const SMALL = engineLimits(TABLE.small, 48000);

/** A desk of the master and what `add` names, on the desk's own rules. */
const deskOf = (...add) => add.reduce((s, type) => /** @type {any} */ (addModule(s, type)), structuredClone(EMPTY));
/** A rig without an engine whose instrument has a made sound at hand, or a recorded one's facts. */
function playing(id, controls = {}) {
  const rig = new Rig(deskOf('instrument'));
  const m = /** @type {any} */ (rig.get('instrument'));
  const pack = manifest.packs.find((p) => p.id === id);
  for (const [k, v] of Object.entries({ sound: id, ...controls })) rig.set(m.id, k, v);
  m.info = madeInfo(id) ?? { ...pack, plays: id, lasts: () => 1 };
  return { rig, m };
}

test('keys and scales: which notes belong, the chords of a key, and a guitar\'s open chords as its players hold them', () => {
  const c = { root: 0, scale: 'major' };
  assert.deepEqual(Array.from({ length: 13 }, (_, i) => 60 + i).filter((n) => fits(n, c)), [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.deepEqual(notesFrom({ root: 9, scale: 'minorfive' }, 57, 6), [57, 60, 62, 64, 67, 69]);
  assert.ok(Object.values(SCALES).every((s) => s[0] === 0 && s.every((v, i) => i === 0 || (v > s[i - 1] && v < 12))));
  assert.deepEqual(chordsOf(c).map(sayChord), ['C', 'Dm', 'Em', 'F', 'G', 'Am']);
  assert.deepEqual(chordsOf({ root: 9, scale: 'minor' }).map(sayChord), ['Am', 'C', 'Dm', 'Em', 'F', 'G']);
  assert.deepEqual(chordsOf({ root: 0, scale: 'harmonic' }).map(sayChord), ['Cm', 'Fm', 'G', 'Ab'], 'of its own notes: with the major seventh');
  assert.deepEqual(chordsOf({ root: 0, scale: 'minor' }).map(sayChord), ['Cm', 'Eb', 'Fm', 'Gm', 'Ab', 'Bb']);
  assert.deepEqual(chordsOf({ root: 9, scale: 'major' }).map(sayChord), ['A', 'Bm', 'C#m', 'D', 'E', 'F#m']);
  for (const [root, minor, frets] of [[3, false, 'xx1343'], [0, false, 'x32010'], [7, false, '320003'], [2, false, 'xx0232'], [4, false, '022100'], [9, false, 'x02220'], [9, true, 'x02210'], [4, true, '022000'], [2, true, 'xx0231'], [5, false, '1xxxxx']]) {
    const held = strum({ root, minor }).map((n, i) => (n === null ? 'x' : String(n - GUITAR[i]))).join('');
    if (frets.endsWith('xxxxx')) assert.equal(held[0], frets[0], 'F starts on its lowest string');
    else assert.equal(held, frets, sayChord({ root, minor }));
  }
  // every chord there is: a root in the bass, only its own notes and all three of them, four strings or more
  for (let root = 0; root < 12; root += 1) {
    for (const minor of [false, true]) {
      const notes = strum({ root, minor }).filter((n) => n !== null);
      assert.equal(notes[0] % 12, root);
      assert.ok(notes.length >= 4 && notes.every((n) => [0, minor ? 3 : 4, 7].includes((n - root + 120) % 12)), sayChord({ root, minor }));
      assert.equal(new Set(notes.map((n) => n % 12)).size, 3, sayChord({ root, minor }));
    }
  }
});

test('the key a deck sounds in: its own, moved by its tempo unless Keep key holds it, with the rest of a semitone as its tuning', () => {
  const at = (tempo, keep, keyInfo = { tonic: 9, minor: true, confidence: 0.8 }) => keyOfDeck({ deck: { track: { keyInfo } }, controls: { tempo, keep } });
  assert.deepEqual(at(0.5, false), { root: 9, scale: 'minor', tune: 1, sure: 0.8 });
  assert.deepEqual(at(0.9, true), { root: 9, scale: 'minor', tune: 1, sure: 0.8 });
  const fast = at(1, false); // 8 % faster: 1.332 semitones up
  assert.equal(fast.root, 10);
  assert.ok(Math.abs(fast.tune * 2 ** (1 / 12) - 1.08) < 1e-12, 'the root and its tuning are the deck\'s whole ratio');
  assert.equal(at(0.5, false, null), null);
});

test('the table of sounds: every made and every recorded instrument of web-audio-kit once, in a family, with a name (but those that only stand in for a large one); the made ones "(synth)"; the drums\' names are their packs\' own keys', () => {
  assert.deepEqual(Object.keys(SOUNDS).sort(), [...MADE.map((m) => m.id), ...manifest.packs.filter((p) => !manifest.packs.some((q) => q.light === p.id)).map((p) => p.id)].sort());
  for (const p of manifest.packs) assert.equal(!!SOUNDS[p.id]?.touch, p.zones.some((v, i) => i % ZONE_STRIDE === 8 && v < 1), `${p.id}: recorded softly and hard, or not`);
  assert.ok(Object.entries(BETTER).every(([old, now]) => SOUNDS[now] && !SOUNDS[old] && EVENED[old] !== undefined));
  for (const [id, s] of Object.entries(SOUNDS)) {
    assert.ok(Object.hasOwn(FAMILY_NAMES, s.family) && SOUND_NAMES[id], id);
    assert.equal(SOUND_NAMES[id].endsWith('(synth)'), isMade(id), SOUND_NAMES[id]);
  }
  assert.equal(new Set(Object.values(SOUND_NAMES)).size, 27, 'no two are called the same');
  for (const [id, drums] of Object.entries(DRUM_NAMES)) {
    const { zones } = manifest.packs.find((p) => p.id === id);
    const keys = Array.from({ length: zones.length / ZONE_STRIDE }, (_, i) => zones[i * ZONE_STRIDE]);
    assert.deepEqual(Object.keys(drums).map(Number), keys.sort((a, b) => a - b), id);
  }
});

test('the surface of every sound, at every octave it has, in no key and in every key: only notes it can play sound, those of the key alone, and it always leaves something to play', () => {
  for (const id of Object.keys(SOUNDS)) {
    const { rig, m } = playing(id);
    const kit = SOUNDS[id].tuned === 'kit';
    for (const octave of m.octaves()) {
      rig.set(m.id, 'octave', octave);
      for (const stay of ['off', 'own']) {
        rig.set(m.id, 'stay', stay);
        for (const [root, scale] of stay === 'off' ? [['0', 'major'], ['7', 'blues']] : Array.from({ length: 12 }, (_, r) => Object.keys(SCALES).map((s) => [String(r), s])).flat()) {
          rig.set(m.id, 'root', root);
          rig.set(m.id, 'scale', scale);
          const s = m.surface();
          const what = `${id}, octave ${octave}, ${stay} ${root} ${scale}`;
          assert.equal(m.surface(), s, `${what}: the same object while nothing changed`);
          const on = s.cells.filter((c) => !c.off);
          assert.ok(on.length >= 3, `${what}: ${on.length} play`);
          for (const c of on) {
            assert.ok(c.note >= m.info.keys[0] && c.note <= m.info.keys[1], `${what}: ${c.note}`);
            if (stay === 'own' && !kit) assert.ok(fits(c.note, { root: Number(root), scale }) || (s.tuned === 'chord' && tonesOf(chordsOf({ root: Number(root), scale })[m.chord()]).includes(c.note % 12)), `${what}: ${c.note} is in the key`);
          }
          const first = on[0].note;
          assert.ok(m.press(first), `${what}: the first plays`);
          m.lift(first);
          for (const c of s.cells) if (c.off && c.note !== null) assert.equal(m.press(c.note), null, `${what}: ${c.note} is off and plays nothing by any hand`);
          m.notes.clear();
        }
      }
    }
    rig.set(m.id, 'octave', 0);
    const looks = { keys: 24, grid: 24, strings: { chord: 6, drone: 4, scale: SOUNDS[id].count }[SOUNDS[id].tuned], heads: kit ? Object.keys(DRUM_NAMES[id] ?? {}).length : 8 };
    rig.set(m.id, 'stay', 'off');
    assert.equal(m.surface().cells.length, looks[SOUNDS[id].look], id);
  }
});

test('a guitar\'s chords sound whole in every key: each one offered plays its root, its third and its fifth, by any hand, at every octave; a chord the key has no more gives way to its last', () => {
  for (const id of ['pluck-synth', 'fluid-nylon-guitar', 'fluid-steel-guitar']) {
    const { rig, m } = playing(id, { stay: 'own' });
    for (const scale of Object.keys(SCALES)) {
      for (let root = 0; root < 12; root += 1) {
        rig.set(m.id, 'root', String(root));
        rig.set(m.id, 'scale', scale);
        chordsOf({ root, scale }).forEach((chord, i) => {
          rig.set(m.id, 'chord', String(i));
          for (const octave of m.octaves()) {
            rig.set(m.id, 'octave', octave);
            const what = `${id}: ${sayChord(chord)} in ${root} ${scale}, octave ${octave}`;
            const strings = m.surface().cells.filter((c) => c.note !== null);
            assert.ok(strings.every((c) => !c.off && m.press(c.note)), what);
            assert.deepEqual([...new Set(strings.map((c) => c.note % 12))].sort(), tonesOf(chord).sort(), what);
            assert.equal(strings[0].note % 12, chord.root, what);
            m.notes.clear();
          }
          rig.set(m.id, 'octave', 0);
        });
      }
    }
    rig.set(m.id, 'scale', 'major');
    rig.set(m.id, 'chord', '5');
    rig.set(m.id, 'scale', 'harmonic');
    assert.equal(m.chord(), 3);
    assert.ok(m.surface().cells.some((c) => !c.off));
  }
});

test('the computer\'s keys play the surface\'s own notes: a cell says the key that plays it, and that key plays it', () => {
  for (const id of ['organ-synth', 'vcsl-marimba', 'pluck-synth', 'harp-synth', 'tabla-synth', 'vcsl-drum-kit']) {
    const { rig, m } = playing(id);
    rig.set(m.id, 'stay', 'own');
    const said = m.surface().cells.filter((c) => c.by);
    assert.ok(said.length > 2, id);
    for (const c of said) assert.equal(m.keyAt(KEY_CODES.indexOf(c.by)), c.note, `${id}: ${c.by}`);
  }
  // where a key is kept to, the lower row plays the bars one after the other and no key is silent between them; the upper row goes on
  const { rig, m } = playing('organ-synth', { stay: 'own' });
  assert.equal(m.surface().cells.map((c) => c.by.replace('Key', '')).join(''), 'ZXCVBNMQ');
  assert.deepEqual([m.keyAt(KEY_CODES.indexOf('KeyS')), m.keyAt(KEY_CODES.indexOf('KeyW')) > m.surface().cells.at(-1).note], [null, true]);
  rig.set(m.id, 'stay', 'off');
  assert.equal(m.keyAt(KEY_CODES.indexOf('KeyS')), m.keyAt(0) + 1, 'without a key it is a piano again');
});

test('the leading deck\'s key: the notes follow it, tuned with it; a deck with no key lets every note play', () => {
  const { rig, m } = playing('organ-synth', { stay: 'deck' });
  assert.deepEqual([m.tuning().from, m.surface().cells.every((c) => !c.off)], ['', true], 'no deck: every note');
  rig.load(addModule(rig.setup, 'deck'));
  const deck = /** @type {any} */ (rig.get('deck:A'));
  const own = deck.deck.track;
  deck.deck.track = { ...own, loaded: true, keyInfo: null };
  assert.deepEqual([m.tuning().from, m.tuning().deck], ['', 'A']);
  deck.deck.track = { ...own, loaded: true, keyInfo: { name: 'Am', tonic: 9, minor: true, confidence: 0.2 } };
  assert.deepEqual([m.tuning().from, m.tuning().key.root, m.tuning().sure], ['deck', 9, 0.2]);
  const plays = () => m.surface().cells.filter((c) => !c.off).map((c) => c.note % 12);
  assert.deepEqual([...new Set(plays())].sort((a, b) => a - b), [0, 2, 4, 7, 9], 'the five notes of A minor that rub against nothing in it');
  rig.set('deck:A', 'tempo', 0.6); // 1.6 % faster: 0.275 of a semitone
  assert.ok(Math.abs(m.press(57).hz / hzOfNote(57) - 1.016) < 1e-12, 'in tune with the deck');
  rig.set('deck:A', 'tempo', 1);
  assert.equal(m.tuning().key.root, 10, 'more than half a semitone up: the notes of B flat minor');
});

test('on the desk: as many as the device holds, then the reason; a saved desk keeps every choice, and one with a sound nobody knows is refused', () => {
  for (const [limits, most] of [[STANDARD, 2], [SMALL, 1]]) {
    const s = deskOf(...Array(most).fill('instrument'));
    assert.deepEqual(s.modules.filter((m) => m.type === 'instrument').map((m) => m.id), ['instrument', 'instrument:2'].slice(0, most));
    const offer = addable(s, limits).find((i) => i.type === 'instrument');
    assert.equal(offer.ok, false);
    assert.match(itemWords(offer).why, most === 2 ? /2 instruments/ : /one instrument/);
    assert.equal(addable(deskOf(...Array(most - 1).fill('instrument')), limits).find((i) => i.type === 'instrument').ok, true);
  }
  assert.equal(KINDS.instrument.limit, 'instruments');
  const rig = new Rig(deskOf('instrument'));
  const picks = { sound: 'harp-synth', stay: 'own', root: '7', scale: 'blues', chord: '3', snap: '0.25', octave: -1, level: 0.5 };
  for (const [k, v] of Object.entries(picks)) rig.set('instrument', k, v);
  const file = JSON.parse(JSON.stringify(toSaved(rig)));
  assert.deepEqual(file.modules.find((m) => m.id === 'instrument').controls, picks);
  const back = fromSaved(file, STANDARD);
  assert.ok('setup' in back, back.error);
  assert.deepEqual({ ...new Rig(back.setup).get('instrument').controls }, { ...rig.get('instrument').controls });
  for (const [name, wrong] of [['sound', 'grand-organ'], ['stay', 'maybe'], ['root', '12'], ['scale', '__proto__'], ['chord', '6']]) {
    const bad = structuredClone(file);
    bad.modules.find((m) => m.id === 'instrument').controls[name] = wrong;
    assert.ok('error' in fromSaved(bad, STANDARD), `${name} ${wrong}`);
  }
});

globalThis.Worker = /** @type {any} */ (MadeWorker);
const quiet = console.warn;

test('a sound is loaded when it is chosen: the old one plays on until the new one is at hand, a newer choice wins, and the module\'s own controls reach the engine', async () => {
  const { engine, rig, sound, close } = await desk(deskOf('instrument'), TABLE.standard, 48000, null, new Packs({ base: PACKS, get: async () => { throw new TypeError('no network'); } }));
  try {
    const m = /** @type {any} */ (rig.get('instrument'));
    const block = sound.made.get('instrument').blocks[0];
    const value = (control) => sound.blocks.value(block, control);
    const said = [];
    m.told = (text) => said.push(text);
    assert.deepEqual([m.info, m.loading.step, m.press(60)], [null, 'make', null], 'a new one makes its first sound at once, here and with no network');
    await until(() => m.info && !m.loading, 15000, 'the first sound');
    assert.deepEqual([m.info.id, m.refused], ['kalimba-synth', '']);
    said.length = 0;
    rig.set('instrument', 'sound', 'organ-synth');
    assert.equal(m.loading.step, 'make');
    await until(() => m.info && !m.loading, 15000, 'the organ');
    assert.deepEqual([m.info.id, m.refused, said], ['organ-synth', '', ['Organ (synth): ready']]);
    const organ = MADE.find((i) => i.id === 'organ-synth');
    assert.deepEqual([value('attack'), value('release'), value('ring'), value('on')], [organ.attack, organ.release, organ.ring ? 1 : 0, 1]);
    const sent = [];
    const send = engine.send;
    engine.send = (list, o) => (sent.push(...[list].flat().map((one) => `${one.control} ${one.value}`)), send.call(engine, list, o));
    assert.ok(m.press(60, 0, 0.5));
    engine.send = send;
    assert.deepEqual(sent, [`velocity ${0.5 * evened('organ-synth', 60)}`, `note_on ${sound.noteHz(60)}`], 'as hard as it was struck, made as loud as the others');
    await until(() => m.sounds, 2000, 'the note');
    // another one on its way: the organ plays on, also the note that is held
    MadeWorker.ms = 300;
    rig.set('instrument', 'sound', 'bells-synth');
    await until(() => m.loading?.step === 'make', 1000, 'the bells on their way');
    assert.deepEqual([m.info.id, m.notes.get(60).held], ['organ-synth', true]);
    // and a newer choice takes its place
    MadeWorker.ms = 0;
    rig.set('instrument', 'sound', 'bass-synth');
    await until(() => m.info.id === 'bass-synth' && !m.loading, 15000, 'the bass');
    assert.deepEqual([m.handing, value('on'), [...m.notes.values()].some((n) => n.held)], [false, 1, false], 'the held note was let go as the new sound went over');
    assert.ok(!said.some((s) => s.startsWith('Bells')), said.join());
    // the desk's own controls
    rig.set('instrument', 'snap', '1');
    m.bend = 2 ** (1 / 12);
    sound.push(m);
    assert.deepEqual([value('snap'), value('bend')], [1, 2 ** (1 / 12)]);
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    MadeWorker.ms = 0;
    close();
  }
});

test('Snap: a note\'s sound begins on the frame of the desk\'s beat, and its light with it', async () => {
  const { engine, rig, sound, close } = await desk(deskOf('instrument'), TABLE.standard, 48000, null, new Packs({ base: PACKS }));
  try {
    const m = /** @type {any} */ (rig.get('instrument'));
    rig.set('instrument', 'sound', 'bass-synth');
    await until(() => m.info && !m.loading, 15000, 'the bass');
    rig.set('instrument', 'snap', '1');
    await until(() => sound.blocks.value(sound.made.get('instrument').blocks[0], 'snap') === 1, 1000, 'snap');
    engine.render(4800);
    engine.stop();
    const from = engine.frame;
    const beat = Math.ceil(sound.beatFrameAfter(1, from + engine.glideFrames));
    const n = m.press(40);
    // the page's clock is the engine's as its last reading told it: the light is right to a frame of the screen
    assert.ok(Math.abs(n.wait * 48000 - (beat - from)) <= 800, `the light waits ${n.wait * 48000} frames, the beat is ${beat - from} away`);
    engine.render(beat - from + 4800);
    const x = engine.samples(0).slice(from - engine.frame);
    const first = x.findIndex((v) => v !== 0);
    // the limiter holds what it hears back by its look-ahead, the same for every sound
    const late = sound.latency ?? 0;
    assert.ok(first >= beat - from && first <= beat - from + 480 + late, `first heard ${first - (beat - from)} frames after the beat`);
    stepSounds(m, n.wait / 2);
    assert.equal(n.level, 0, 'no light before the beat');
    stepSounds(m, n.wait);
    assert.ok(n.level > 0);
    m.lift(40);
  } finally {
    close();
  }
});

test('the fullest desk the Add list allows, both its instruments at their heaviest: made and loaded, sixteen notes held on each and sixteen more taking their places, nothing refused', async () => {
  const { engine, rig, close } = await desk(fullest(STANDARD), TABLE.standard, 48000, null, new Packs({ base: PACKS }));
  try {
    const strike = await playInstruments(rig);
    const two = [...rig.modules.values()].filter((m) => m.type === 'instrument');
    assert.equal(two.length, STANDARD.instruments);
    strike();
    await until(() => two.every((m) => m.sounds), 3000, 'both sounding');
    strike();
    for (const m of two) assert.equal([...m.notes.values()].filter((n) => n.held).length, INSTRUMENT_NOTES, m.id);
    await until(() => [...rig.modules.values()].filter((m) => m.type === 'instrument').every((m) => m.sounds), 3000, 'still sounding');
    assert.equal(engine.x.eng_refused(), 0);
  } finally {
    close();
  }
});

test('what cannot be had says why, and the old sound stays: a rate too low is not called too large, a pack with no network, a pack not on this site', async () => {
  console.warn = () => {};
  const rate = 32000; // the bars and the chimes need 38 490 Hz
  let answer = async () => { throw new TypeError('no network'); };
  const kept = new Map();
  const cache = { match: async (url) => kept.get(String(url))?.clone(), put: async (url, r) => void kept.set(String(url), r), keys: async () => [...kept.keys()].map((url) => ({ url })), delete: async (one) => kept.delete(String(one.url ?? one)) };
  const packs = new Packs({ base: PACKS, store: /** @type {any} */ ({ open: async () => cache }), get: /** @type {any} */ (async (url) => (String(url).endsWith('instruments.json') ? new Response(JSON.stringify(manifest)) : answer())) });
  const { rig, sound, close } = await desk(deskOf('instrument'), TABLE.standard, rate, null, packs);
  try {
    const m = /** @type {any} */ (rig.get('instrument'));
    const settled = () => until(() => !m.loading && (m.refused || m.info?.id === m.controls.sound), 15000, m.controls.sound);
    rig.set('instrument', 'sound', 'bass-synth');
    await settled();
    rig.set('instrument', 'sound', 'chimes-synth');
    await settled();
    assert.match(m.refused, /^Chimes \(synth\): not made at this device's sound rate, 32 kHz\. It needs 38\.5 kHz or more\.$/);
    assert.ok(!/memory/.test(m.refused), m.refused);
    assert.equal(m.info.id, 'bass-synth');
    assert.ok(m.press(40), 'the old sound plays');
    rig.set('instrument', 'sound', 'salamander-piano');
    await settled();
    assert.equal(m.refused, 'Piano: could not be fetched. Is there a network?');
    answer = async () => new Response(null, { status: 404 });
    rig.set('instrument', 'sound', 'fluid-flute');
    await settled();
    assert.equal(m.refused, 'Flute: not on this site.');
    assert.equal(m.info.id, 'bass-synth');
    // the site once gives a page in place of the sound: that is not kept, and Try again asks the site
    let asked = 0;
    answer = async () => ((asked += 1), new Response('<!doctype html>'));
    rig.set('instrument', 'sound', 'fluid-violin');
    await settled();
    assert.ok(m.refused);
    await until(() => kept.size === 0, 1000, 'let go');
    await wantAgain(m, sound);
    assert.equal(asked, 2);
    assert.equal(whyNot({ code: 'instrument-too-large', values: { room: 1 } }, 'Harp', ''), 'Harp: too large for the memory an instrument has on this device.');
  } finally {
    console.warn = quiet;
    close();
  }
});

test('the packs\' store: the list is read once, a site without it says so, a network that is away is asked again; a pack fetched once is kept, an older version of it is not, and one that is not the pack listed is let go', async () => {
  const kept = new Map();
  const cache = {
    match: async (url) => kept.get(String(url))?.clone(),
    put: async (url, r) => void kept.set(String(url), r),
    keys: async () => [...kept.keys()].map((url) => ({ url })),
    delete: async (one) => kept.delete(String(one.url ?? one)),
  };
  const store = /** @type {any} */ ({ open: async (name) => (assert.equal(name, PACK_CACHE), cache) });
  let asked = 0;
  let site = async (url) => (String(url).includes('instruments.json') ? new Response(JSON.stringify(manifest)) : new Response('sound'));
  const packs = new Packs({ base: 'https://a.test/instruments/', get: /** @type {any} */ ((url) => ((asked += 1), site(url))), store });
  await Promise.all([packs.read(), packs.read()]);
  assert.deepEqual([asked, packs.state, packs.list.packs.length], [1, 'there', 16]);
  const pack = packs.list.packs[0];
  const url = `https://a.test/instruments/${pack.file}?${pack.sum}`;
  kept.set(`https://a.test/instruments/${pack.file}?00000000`, new Response('older'));
  assert.equal(await (await packs.get(url)).text(), 'sound');
  await until(() => kept.size === 1 && kept.has(url), 1000, 'kept, the older one gone');
  site = async () => { throw new TypeError('no network'); };
  assert.equal(await (await packs.get(url)).text(), 'sound', 'from the device');
  await packs.forget(pack.id);
  assert.equal(kept.size, 0);
  // a server of plain files answers 404; one that has a page for every address answers with no list; no answer is no network
  const readOf = async (answer) => {
    const p = new Packs({ base: 'https://a.test/instruments/', get: /** @type {any} */ (answer) });
    await p.read().catch(() => {});
    return p;
  };
  assert.equal((await readOf(async () => new Response(null, { status: 404 }))).state, 'none');
  assert.equal((await readOf(async () => new Response('<!doctype html>'))).state, 'none');
  assert.equal((await readOf(async () => new Response(null, { status: 503 }))).state, 'away', 'a server in trouble is asked again');
  let up = false;
  const p = await readOf(async () => { if (!up) throw new TypeError('no network'); return new Response(JSON.stringify(manifest)); });
  assert.equal(p.state, 'away');
  up = true;
  await p.read();
  assert.equal(p.state, 'there', 'asked again');
});

test('Keybed: the velocity curve, the sustain pedal and the pitch wheel, channel by channel', () => {
  assert.deepEqual([loudnessOf(127), loudnessOf(0)], [1, 0]);
  assert.ok(Math.abs(20 * Math.log10(loudnessOf(64)) + 11.9) < 0.1, '64 is 12 dB under 127');
  const k = new Keybed();
  const note = (number, value, channel = 1) => k.take({ type: 'note', channel, number, value }).map((d) => `${d.act} ${d.id ?? d.semitones}`);
  const cc = (number, value, channel = 1) => k.take({ type: 'cc', channel, number, value }).map((d) => `${d.act} ${d.id}`);
  assert.deepEqual([note(60, 100), note(60, 0), note(60, 0)], [['on 1 60'], ['off 1 60'], []]);
  assert.deepEqual([note(60, 100), cc(64, 127), note(60, 0), note(62, 90), note(62, 0, 2), cc(64, 63)], [['on 1 60'], [], [], ['on 1 62'], [], ['off 1 60']], 'the pedal holds what is let go, on its channel; a key still down plays on');
  assert.deepEqual([cc(64, 64), note(62, 0), note(62, 80), cc(64, 0)], [[], [], ['off 1 62', 'on 1 62'], []], 'struck again under the pedal');
  assert.deepEqual([k.take({ type: 'bend', channel: 1, value: 8192 }), k.take({ type: 'bend', channel: 1, value: 0 }), k.take({ type: 'bend', channel: 1, value: 16383 })].map(([d]) => Math.round(d.semitones * 1000) / 1000 + 0), [0, -2, 2]);
  assert.deepEqual(cc(7, 100), []);
});

/** A computer key's event. */
const press = (code, more = {}) => ({ code, repeat: false, timeStamp: 0, target: null, preventDefault() {}, ...more });

test('an instrument recorded softly and hard: lower on a key is harder, a MIDI keyboard\'s 102 is the usual, and the engine is told how hard and how loud apart; any other is under a finger as it was', () => {
  const { rig, m } = playing('salamander-piano', { stay: 'off' });
  const told = [];
  /** @type {any} */ (rig).sound = { noteHz: (/** @type {number} */ n) => 440 * 2 ** ((n - 69) / 12), waits: () => 0, note: (_m, _hz, on, velocity, _frame, touch) => on && told.push([velocity, touch]) };
  const places = [0, 0.1, 0.3, 0.5, 0.6, 0.8, 1, 1.2, -0.2].map((y) => m.placed(y));
  assert.deepEqual(places.slice(3, 5), [1, 1], 'the middle is the usual');
  assert.ok(places.slice(0, 7).every((v, i) => i === 0 || v >= places[i - 1]));
  assert.deepEqual([places[0], places[6], places[7], places[8]], [0.35, HARDEST, HARDEST, 0.35], 'past its edges as at them');
  assert.ok(Math.abs(m.struck(loudnessOf(102)) - 1) < 0.005);
  assert.ok(Math.abs(m.struck(loudnessOf(127)) - HARDEST) < 1e-9);
  // the recordings: soft at the top of a key, the middle one as usual, hard at its lower end, the same by a MIDI keyboard
  const { zones } = manifest.packs.find((p) => p.id === 'salamander-piano');
  const borders = Array.from({ length: zones.length / ZONE_STRIDE }, (_, i) => zones.slice(i * ZONE_STRIDE, (i + 1) * ZONE_STRIDE)).filter((z) => z[0] <= 60 && 60 <= z[1]).map((z) => z[8]);
  const which = (/** @type {number} */ velocity) => borders.findIndex((b) => m.touch(velocity) <= b);
  assert.deepEqual([m.placed(0), 1, m.placed(1)].map(which), [0, 1, 2]);
  assert.deepEqual([40, 80, 100, 115].map((v) => which(m.struck(loudnessOf(v)))), [0, 1, 1, 2]);
  m.press(60);
  m.press(62, 0, m.placed(1));
  const even = evened('salamander-piano', 60);
  assert.deepEqual(told, [[even, (1 / HARDEST) ** 2], [HARDEST * even, 1]]);
  // the light one in its place is as loud as it should be of itself
  m.info = { ...m.info, plays: 'fluid-piano' };
  m.press(64);
  assert.equal(told[2][0], evened('fluid-piano', 64));
  // what is not recorded so has no place on a key and no touch
  m.info = madeInfo('organ-synth');
  assert.deepEqual([m.placed(0), m.struck(0.25), m.touch(1), m.hardest()], [1, 0.25, undefined, 1]);
});

test('a desk saved with an instrument that a better one took the place of plays the better one', () => {
  const file = JSON.parse(JSON.stringify(toSaved(new Rig(deskOf('instrument')))));
  for (const [old, now] of Object.entries(BETTER)) {
    file.modules.find((m) => m.id === 'instrument').controls = { sound: old };
    const back = fromSaved(structuredClone(file), STANDARD);
    assert.ok('setup' in back, back.error);
    assert.equal(back.setup.modules.find((m) => m.id === 'instrument').controls.sound, now);
  }
});

test('the computer\'s keys play one module at a time: the first that has a keyboard, the one a hand or its key gives them to, or none; a held key never sticks', () => {
  const rig = new Rig(deskOf('synth', 'instrument'));
  const synth = /** @type {any} */ (rig.get('synth'));
  const ins = /** @type {any} */ (rig.get('instrument'));
  rig.set('instrument', 'sound', 'organ-synth');
  ins.info = madeInfo('organ-synth');
  const keys = new PlayKeys(rig);
  const down = [];
  keys.addEventListener('down', (e) => down.push(`${e.detail.id} ${e.detail.key} ${e.detail.on}`));
  assert.equal(keys.id, 'synth');
  keys.key(press('KeyZ'));
  keys.key(press('KeyZ', { repeat: true }));
  assert.deepEqual([[...synth.notes.keys()], ins.notes.size, down], [[0], 0, ['synth 0 true']]);
  keys.touched('instrument');
  assert.deepEqual([keys.id, synth.notes.get(0).held, down.at(-1)], ['instrument', false, 'synth 0 false'], 'given away while it is held: let go');
  keys.key(press('KeyZ'));
  assert.deepEqual([...ins.notes.keys()], [ins.keyAt(0)]);
  // a field that is typed in, and a shortcut of the browser, are not notes
  keys.key(press('KeyX', { ctrlKey: true }));
  keys.key(press('KeyX', { target: { matches: () => true } }));
  assert.equal(ins.notes.size, 1);
  rig.power('instrument', false);
  assert.deepEqual([keys.id, ins.notes.get(ins.keyAt(0)).held], ['synth', false], 'off: the keys go to the one there is');
  rig.power('instrument', true);
  assert.equal(keys.id, 'instrument', 'and come back');
  keys.give(null);
  keys.touched('synth');
  keys.key(press('KeyZ'));
  assert.deepEqual([keys.id, [...synth.notes.values()].some((n) => n.held)], ['', false], 'given to none: a hand on the keys does not take them back');
  keys.give('synth');
  // more keys than notes: the oldest's place is taken, and its key coming up later lets nothing else go
  const codes = KEY_CODES.slice(0, NOTES + 1);
  for (const code of codes) keys.key(press(code));
  assert.equal(synth.notes.size, NOTES);
  keys.letGo();
  assert.ok([...synth.notes.values()].every((n) => !n.held));
});

test('one key under two hands: the one that lifts first ends nothing; where the tuning has moved between them, the first pitch is let go and nothing drones', () => {
  const rig = new Rig(deskOf('instrument'));
  const m = /** @type {any} */ (rig.get('instrument'));
  rig.set('instrument', 'sound', 'organ-synth');
  m.info = madeInfo('organ-synth');
  const log = [];
  let tune = 1;
  /** @type {any} */ (rig).sound = { leadName: () => '', noteHz: (/** @type {number} */ n) => 440 * 2 ** ((n - 69) / 12) * tune, waits: () => 0, note: (_m, hz, on) => log.push(`${on ? 'on' : 'off'} ${hz.toFixed(1)}`) };
  const finger = m.press(60);
  const key = m.press(60);
  m.lift(60, finger);
  assert.deepEqual([log.splice(0), key.held], [['on 261.6', 'on 261.6'], true]);
  tune = 1.01;
  const other = m.press(60);
  m.lift(60, key);
  assert.equal(other.held, true);
  m.lift(60, other);
  assert.deepEqual(log, ['off 261.6', 'on 264.2', 'off 264.2']);
});

test('a MIDI keyboard plays the module that has the keys, as loud as its keys are struck, with its pedal and its wheel; switched off it plays nothing; an input beside the controller\'s is heard as another', () => {
  const g = { EventTarget, Event, DOMException, performance, navigator: null };
  const midi = install(g);
  const second = Object.assign(new EventTarget(), { type: 'input', id: 'second', name: 'A keyboard', state: 'connected', onmidimessage: null });
  midi.access.inputs.set('second', second);
  const rig = new Rig(deskOf('instrument', 'synth'));
  const m = /** @type {any} */ (rig.get('instrument'));
  rig.set('instrument', 'sound', 'organ-synth');
  m.info = madeInfo('organ-synth');
  const keys = new PlayKeys(rig, { midi: true });
  const heard = [];
  // the page's glue (control.js) hands over what no mapping has; its own part is in tests/browser/instrument.mjs
  const ports = new Ports(midi.access, { listen: (data, t, own) => (heard.push(own), keys.message(/** @type {any} */ (decode(data)), t)) });
  assert.equal(ports.input.name, 'Stand-in controller');
  midi.send([0x90, 60, 127]);
  second.onmidimessage({ data: Uint8Array.from([0x90, 62, 64]), timeStamp: 0 });
  assert.deepEqual(heard, [true, false]);
  assert.deepEqual([m.notes.get(60).velocity, m.notes.get(62).velocity], [1, (64 / 127) ** 2]);
  midi.send([0xb0, 64, 127]);
  midi.send([0x80, 60, 0]);
  assert.equal(m.notes.get(60).held, true, 'the pedal holds it');
  midi.send([0xb0, 64, 0]);
  assert.equal(m.notes.get(60).held, false);
  midi.send([0xe0, 127, 127]);
  assert.ok(Math.abs(m.bend - 2 ** (2 / 12)) < 1e-12);
  midi.send([0xe0, 0, 64]);
  assert.equal(m.bend, 1);
  // the keys go to the synth: what is held is let go, a wheel that is turned is at rest again, and the synth has none
  midi.send([0xe0, 0, 96]);
  keys.give('synth');
  assert.deepEqual([m.bend, m.notes.get(62).held], [1, false]);
  midi.send([0xe0, 0, 96]);
  midi.send([0x90, 60, 127]);
  const synth = /** @type {any} */ (rig.get('synth'));
  assert.deepEqual([synth.bend, synth.notes.get(12).held], [undefined, true]);
  keys.useMidi(false);
  assert.equal(synth.notes.get(12).held, false);
  midi.send([0x90, 64, 100]);
  assert.equal(synth.notes.has(16), false);
  midi.access.inputs.delete('stand-in-in');
  midi.plug(false);
  assert.equal(ports.input, second, 'the controller is unplugged: the input that is left takes its place');
});

test('the credits a take owes: a recorded instrument that needs one and sounds, a looper\'s layer that holds one, each line once', () => {
  const rig = new Rig(deskOf('instrument', 'instrument', 'looper'));
  const [one, two, looper] = /** @type {any[]} */ (['instrument', 'instrument:2', 'looper'].map((id) => rig.get(id)));
  const credit = manifest.packs.find((p) => p.id === 'fluid-piano').credit;
  assert.match(credit, /Frank Wen/);
  Object.assign(one, { info: { credit }, sounds: false });
  Object.assign(two, { info: { credit }, sounds: false });
  const owed = () => [...creditsHeard(rig)];
  assert.deepEqual(owed(), [], 'loaded, not played');
  Object.assign(one, { sounds: true });
  Object.assign(two, { sounds: true });
  assert.deepEqual(owed(), [credit]);
  // recorded into a loop, the credit stays with the layer when the instrument is silent
  followLoop(looper, 0, 100, -1, 120); // the engine records its first take
  looper.at = 0.1;
  paint(looper, { low: 0, mid: 0, high: 0 }, [one]);
  assert.deepEqual([looper.layers[0].state, [...looper.layers[0].credits]], ['recording', [credit]]);
  Object.assign(one, { sounds: false });
  Object.assign(two, { sounds: false });
  followLoop(looper, 0, 200000, 1, 120); // the take is a layer now
  looper.controls.playing = true;
  assert.deepEqual(owed(), [credit]);
  looper.controls.playing = false;
  assert.deepEqual(owed(), []);
  assert.deepEqual(manifest.packs.filter((p) => p.credit).map((p) => p.source).filter((s) => s !== 'fluid' && s !== 'salamander'), [], 'the public-domain packs owe none');
});

test('the build takes the recorded packs with their list and credits where they are; without them it says so and has none; a set that is not whole, or not the one listed, stops it', () => {
  const folder = mkdtempSync(join(tmpdir(), 'patchdeck-packs-'));
  const small = { packs: [{ file: 'a.flac', bytes: 3 }, { file: 'b.flac', bytes: 2 }] };
  const build = () => {
    const out = { files: [], warned: '', stopped: '' };
    try {
      instruments(folder).generateBundle.call({ emitFile: (f) => out.files.push(f.fileName), warn: (w) => void (out.warned = w), error: (e) => { throw new Error(e); } });
    } catch (err) {
      out.stopped = err.message;
    }
    return out;
  };
  try {
    writeFileSync(join(folder, 'instruments.json'), JSON.stringify(small));
    writeFileSync(join(folder, 'CREDITS.txt'), 'credits');
    let r = build();
    assert.deepEqual([r.files, r.stopped], [[], '']);
    assert.match(r.warned, /made instruments only/);
    writeFileSync(join(folder, 'a.flac'), 'abc');
    r = build();
    assert.deepEqual(r.files, []);
    assert.match(r.stopped, /b\.flac/);
    writeFileSync(join(folder, 'b.flac'), 'abc');
    assert.match(build().stopped, /b\.flac/, 'another size than the list says');
    writeFileSync(join(folder, 'b.flac'), 'ab');
    r = build();
    assert.deepEqual([r.files, r.stopped, r.warned], [['instruments/instruments.json', 'instruments/CREDITS.txt', 'instruments/a.flac', 'instruments/b.flac'], '', '']);
    const named = process.env.PATCHDECK_PACKS;
    process.env.PATCHDECK_PACKS = folder;
    assert.equal(packsFolder(), folder, 'the folder a person names comes first');
    process.env.PATCHDECK_PACKS = join(folder, 'nowhere');
    assert.notEqual(packsFolder(), process.env.PATCHDECK_PACKS, 'one without packs is passed over');
    if (named === undefined) delete process.env.PATCHDECK_PACKS;
    else process.env.PATCHDECK_PACKS = named;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
