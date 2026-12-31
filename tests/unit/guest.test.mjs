// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guest's page without a page (src/event/, src/link/far-rig.js, src/link/decks.js): what a guest's desk shows of the host's
// decks and loopers and when that is told again; an instrument's surface with no sound loaded; keys struck softer; the light of
// what is heard, from a spectrum; a recording fetched in pieces, its link broken on the way; the first visit's line about the
// lessons, which waits for the person's own desk.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hzAt } from '@chethandvg/design-system/core.js';
import { bandsOfBins, lightsOf } from '../../src/event/hear.js';
import { Recordings } from '../../src/event/recordings.js';
import { lightOfLevel } from '../../src/levels.js';
import { Hands } from '../../src/link/desk.js';
import { WAVE_SLOTS, loopMs, moved, placeAt, playsNow, waveFrom } from '../../src/link/decks.js';
import { farRig } from '../../src/link/far-rig.js';
import { read, write } from '../../src/link/message.js';
import { mirror } from '../../src/link/mirror.js';
import { addModule, freeOf, toSaved } from '../../src/free.js';
import { madeInfo } from '../../src/instruments.js';
import { PlayKeys } from '../../src/play-keys.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { until } from './node-engine.mjs';

/** A guest that is linked to a host's rig in this very page: what it would send is written down, what it hears is given by hand. */
function stand(host) {
  const guest = Object.assign(new EventTarget(), {
    setup: host && toSaved(host), decks: [], loops: [], instruments: [], lead: null, sent: [], line: { said: null }, clock: { ready: true },
    hostNow: () => performance.now(),
    beat: () => null,
    set: (...a) => guest.sent.push(a),
    act: (...a) => guest.sent.push(a),
    tell: (type, detail) => guest.dispatchEvent(new CustomEvent(type, { detail })),
    /** The host's round, through the message's own text and its check. */
    hear: (at = performance.now()) => {
      Object.assign(guest, { decks: [], loops: [], lead: null }, read(write('now', playsNow(host, at)), 'host').m);
      guest.tell('change');
    },
  });
  return guest;
}

test('what the host says of its decks and loopers passes the event\'s own form, and a guest\'s deck shows it: the track, its picture, the place counted on', async () => {
  const host = new Rig(setupOf(7));
  const guest = stand(host);
  const rig = farRig(guest);
  const stop = mirror(guest, rig, { without: ['recorder', 'controller'] });
  assert.deepEqual([...rig.modules.keys()].sort(), [...host.modules.keys()].filter((id) => id !== 'recorder' && id !== 'controller').sort());
  assert.equal(rig.get('deck:A').deck.track.loaded, false, 'before the host said anything a deck is empty');
  guest.hear();
  assert.equal(guest.decks.length, 4);
  rig.step(0.016);
  const [far, own] = [rig.get('deck:A').deck, host.get('deck:A').deck];
  assert.deepEqual([far.track.title, far.track.beats, far.track.bpm, far.playing, far.grid], [own.track.title, own.track.beats, own.track.bpm, true, true]);
  assert.ok(Math.abs(far.beat - own.beat) < 0.2, 'the place');
  const was = far.beat;
  await new Promise((go) => setTimeout(go, 120));
  rig.step(0.12);
  const ran = ((far.beat - was) * 60) / far.bpm;
  assert.ok(ran > 0.1 && ran < 0.4, `it counts on by itself: ${ran} s`);
  assert.equal(far.track.columns, WAVE_SLOTS);
  const loudest = Math.max(...own.track.low);
  assert.ok(Math.abs(Math.max(...far.track.low) - loudest) < 0.02, 'the picture has the loudest slot');
  assert.equal(rig.get('looper').layers.length, host.get('looper').layers.length);
  assert.ok(rig.get('looper').ready && Math.abs(rig.get('looper').bars - 2) < 1e-9);
  // unloaded on the host: empty here
  host.get('deck:A').deck = { ...own, track: { ...own.track, loaded: false } };
  guest.hear();
  rig.step(0.016);
  assert.equal(far.track.loaded, false);
  stop();
});

test('a deck\'s place is told again only when it went elsewhere: not while it plays on, but after a jump, another speed, a loop or a stop', () => {
  const host = new Rig(setupOf(7));
  const said = playsNow(host, 1000);
  const later = (ms) => {
    for (const m of host.modules.values()) if (m.deck?.playing) m.deck.beat += (ms / 60000) * m.deck.bpm;
    const at = playsNow(host, 1000 + ms);
    at.loops = structuredClone(said.loops); // a made-up looper stands still in this test
    return at;
  };
  const on = later(4000);
  assert.equal(moved(said, on), false, 'four seconds on, as counted');
  assert.ok(Math.abs(placeAt(said.decks[1], 5000) - on.decks[1].place.beat) < 1e-6);
  for (const [what, change] of Object.entries({
    jump: (d) => (d.place.beat += 4), speed: (d) => (d.place.rate = 1.02), stop: (d) => (d.place.runs = d.playing = false), title: (d) => (d.title = 'another'), cue: (d) => (d.place.cues[2] = 12.5),
    loop: (d) => (d.place.loop = { from: 1, to: 2, on: true, beats: 2 }),
  })) {
    const now = structuredClone(on);
    change(now.decks[1]);
    assert.equal(moved(said, now), true, what);
  }
  assert.equal(moved(said, { ...on, decks: on.decks.slice(1) }), true, 'a deck that is gone');
  assert.equal(loopMs({ bars: 2, bpm: 120 }), 4000);
  assert.deepEqual([...waveFrom('A_').low], [], 'a picture cut short is none');
});

test('what a hand does shows here at once and goes to the host once: a pad lights, a deck plays, a jump, a looper\'s Clear asks twice', () => {
  const host = new Rig(setupOf(7));
  const guest = stand(host);
  const rig = farRig(guest);
  mirror(guest, rig);
  guest.hear();
  rig.step(0.016);
  const sent = () => guest.sent.splice(0);
  rig.get('pads').press(2);
  rig.step(0);
  assert.ok(rig.get('pads').lights[2] > 0.5, 'lit in the next frame');
  assert.deepEqual(sent(), [['pads', 'press', 2, 0.25]], 'with the grid of its Snap');
  const deck = rig.get('deck:A');
  assert.equal(deck.play(), false, 'Play turns over what stands');
  assert.equal(deck.deck.playing, false);
  deck.deck.seek(32);
  assert.deepEqual(sent(), [['deck:A', 'play', false, 0], ['deck:A', 'seek', 32]]);
  assert.equal(deck.mark(0), 'set', 'a mark says what it did');
  assert.deepEqual(sent(), [['deck:A', 'mark', 0, 0]]);
  // the host's word of a moment ago does not undo the hand's move
  guest.hear();
  rig.step(0.016);
  assert.equal(deck.deck.playing, false);
  assert.match(rig.get('looper').clear(), /./);
  assert.ok(rig.get('looper').clearing > 0 && rig.get('looper').layers.length > 0, 'the first press asks for a second');
  assert.deepEqual(sent(), [['looper', 'clear', true, 0]]);
});

test('an instrument on a guest\'s desk has its surface and its lights with no sound loaded, made or recorded, by the host\'s word; its keys go out, softer ones with their strength', async () => {
  const host = new Rig(addModule(freeOf(setupOf(6)), 'instrument'));
  const guest = stand(host);
  const rig = farRig(guest);
  mirror(guest, rig);
  const [m, there] = [rig.get('instrument'), host.get('instrument')];
  guest.hear();
  assert.equal(m.info, null, 'none chosen');
  there.info = madeInfo('bells-synth');
  guest.hear();
  assert.equal(m.info.id, 'bells-synth');
  there.info = { id: 'fluid-piano', keys: [21, 108], ring: false, release: 0.2, credit: '', lasts: () => 3 };
  guest.hear();
  assert.deepEqual([m.info.id, m.info.keys, m.info.lasts(60)], ['fluid-piano', [21, 108], 3]);
  assert.equal(m.surface().cells.filter((c) => !c.off).length, 24, 'a keyboard whose keys all play');
  guest.sent.length = 0;
  const keys = new PlayKeys(rig, { midi: true, may: (id) => id === 'instrument' });
  assert.equal(keys.id, 'instrument', 'the synth of the desk is not this guest\'s');
  keys.message({ type: 'note', channel: 0, number: 60, value: 40 }, 0);
  keys.message({ type: 'note', channel: 0, number: 60, value: 0 }, 0);
  const [press, lift] = guest.sent.splice(0);
  assert.deepEqual([press.slice(0, 4), lift], [['instrument', 'press', 60, 0], ['instrument', 'lift', 60]]);
  const hard = press[4];
  assert.ok(hard > 0 && hard < 1, `as hard as it was struck: ${hard}`);
  // and the host plays it so
  const place = { id: 'g1', state: 'in', role: 'play', modules: new Map([['instrument', null], ['synth', null]]), muted: false, record: false };
  const hands = new Hands(host, { now: () => 0 });
  const set = (control, value, velocity) => hands.take(place, { t: 'set', module: 'synth', control, value, velocity });
  assert.deepEqual([set('press', 3, hard), set('press', 5), set('press', [3, 0.5]), set('press', 24, 0.5)], ['', '', 'value', 'value']);
  const { notes } = host.get('synth');
  assert.deepEqual([notes.get(3).velocity, notes.get(5).velocity], [hard, 1]);
  assert.equal(set('lift', 3), '');
  assert.equal(notes.get(3).held, false);
  m.press(62, 0);
  rig.step(0.01);
  assert.ok(m.notes.get(62).level > 0.9, 'lit at once');
  m.lift(62);
  assert.deepEqual(guest.sent.splice(0), [['instrument', 'press', 62, 0, undefined], ['instrument', 'lift', 62]]);
  assert.equal(m.press(5, 0), null, 'a key under its lowest plays nothing');
  assert.deepEqual(guest.sent, [], 'and nothing goes out for it');
});

test('the light of what is heard: a sine at the middle of each band lights that band as its level says, and no other', () => {
  const [bins, rate] = [1024, 48000];
  const of = bandsOfBins(bins, rate);
  /** What an analyser gives for a sine of amplitude `a` at `hz`: the windowed spectrum's magnitude over its length, in dB. */
  const spectrum = (a, hz) => {
    const n = 2 * bins;
    const x = Float64Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * hz * i) / rate) * (0.42 - 0.5 * Math.cos((2 * Math.PI * i) / n) + 0.08 * Math.cos((4 * Math.PI * i) / n)));
    const near = Math.round((hz * n) / rate);
    return Float32Array.from({ length: bins }, (_, k) => {
      if (Math.abs(k - near) > 8) return -Infinity;
      let [re, im] = [0, 0];
      for (let i = 0; i < n; i += 1) {
        re += x[i] * Math.cos((2 * Math.PI * k * i) / n);
        im -= x[i] * Math.sin((2 * Math.PI * k * i) / n);
      }
      return 20 * Math.log10(Math.hypot(re, im) / n);
    });
  };
  for (const [band, hz] of [['low', 187.5], ['mid', 1000], ['high', 8000]]) {
    for (const a of [1, 0.1]) {
      const out = lightsOf(spectrum(a, hz), of, {});
      assert.ok(Math.abs(out[band] - lightOfLevel(a / Math.SQRT2)) < 0.01, `${band} ${a}: ${out[band]}`);
      for (const other of ['low', 'mid', 'high']) if (other !== band) assert.ok(out[other] < 0.05, `${other} for ${hz} Hz: ${out[other]}`);
    }
  }
  assert.equal(of[0], -1, 'what stands still is no sound');
  assert.ok(hzAt(0) === 20);
  assert.deepEqual(lightsOf(new Float32Array(bins).fill(-Infinity), of, {}), { low: 0, mid: 0, high: 0 });
});

test('who comes by an invite first is offered no lesson, whose keys would lead nowhere there: the first visit\'s line waits for their own desk', async () => {
  const had = Object.fromEntries(['document', 'HTMLElement', 'customElements', 'localStorage'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const kept = new Map();
  const line = { hidden: true, querySelectorAll: () => [] };
  let guest = true;
  const page = {
    document: { getElementById: (id) => (id === 'first' ? line : null), documentElement: { hasAttribute: (name) => name === 'data-pd-guest' && guest } },
    HTMLElement: class {}, customElements: { get() {}, define() {} },
    localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) },
  };
  for (const [name, value] of Object.entries(page)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try {
    await import('../../src/lessons.js?by-an-invite');
    assert.deepEqual([line.hidden, kept.size], [true, 0], 'no line, and no visit is noted');
    guest = false;
    await import('../../src/lessons.js?their-own-desk');
    assert.deepEqual([line.hidden, kept.size], [false, 1]);
    line.hidden = true;
    await import('../../src/lessons.js?the-next-time');
    assert.equal(line.hidden, true);
  } finally {
    for (const [name, was] of Object.entries(had)) was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name];
  }
  // and the style sheet takes the line and the key in Settings off a guest's page
  const rule = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8').split('\n').find((l) => l.includes(':root[data-pd-guest] :is(#level'));
  for (const id of ['#first', '#lessons']) assert.ok(rule?.includes(`${id},`), id);
});

test('a recording: fetched when asked, stopped and gone on with, its link broken and mended, saved whole once', async () => {
  const PIECE = 1000;
  const whole = Uint8Array.from({ length: 4500 }, (_, i) => (i * 7) & 255);
  let gate = Infinity; // pieces the link still lets through
  const guest = Object.assign(new EventTarget(), {
    state: 'in', you: { record: true }, recordings: [{ id: 5, name: 'set.wav', type: 'audio/wav', bytes: whole.length, piece: PIECE }], stop: false, froms: [],
    async fetch(id, write_, at) {
      guest.froms.push(at);
      guest.stop = false;
      for (let i = at; i < whole.length; i += PIECE) {
        await null;
        if (gate <= 0 || guest.stop) return false;
        gate -= 1;
        write_(whole.slice(i, i + PIECE), i);
      }
      return true;
    },
    stopFetch: () => (guest.stop = true),
    change: () => guest.dispatchEvent(new CustomEvent('change')),
  });
  const files = [];
  const told = [];
  const takes = new Recordings(guest, { changed: () => {}, saved: (x) => told.push(x.name), save: (name, blob) => files.push([name, blob]) });
  guest.change();
  assert.deepEqual(takes.list.map((x) => [x.id, x.state, x.got]), [[5, 'offered', 0]]);
  gate = 2;
  takes.get(5);
  await until(() => takes.list[0].state === 'waits', 1000, 'the link breaks');
  assert.equal(takes.list[0].got, 2 * PIECE);
  guest.state = 'back';
  guest.recordings = [];
  guest.change();
  assert.equal(takes.list.length, 1, 'it is kept while the link is away');
  guest.recordings = [{ id: 5, name: 'set.wav', type: 'audio/wav', bytes: whole.length, piece: PIECE }];
  guest.state = 'in';
  gate = 1;
  guest.change();
  await until(() => takes.list[0].got === 3 * PIECE && takes.list[0].state === 'waits', 1000, 'it goes on by itself');
  takes.stop(5);
  gate = Infinity;
  guest.change();
  assert.equal(takes.list[0].state, 'offered', 'stopped, it does not go on by itself');
  takes.get(5);
  await until(() => files.length === 1, 1000, 'saved');
  assert.deepEqual(guest.froms, [0, 2000, 3000]);
  assert.deepEqual([files[0][0], files[0][1].type, new Uint8Array(await files[0][1].arrayBuffer())], ['set.wav', 'audio/wav', whole]);
  assert.deepEqual(told, ['set.wav']);
  guest.you.record = false;
  guest.recordings = [];
  guest.change();
  assert.deepEqual(takes.list.map((x) => x.state), ['here'], 'what is here stays, also without the right');
  takes.get(5);
  assert.equal(files.length, 2, 'and is saved again on a press');
});
