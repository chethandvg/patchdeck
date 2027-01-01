// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The ground of events (src/link/), in Node, with no network but this machine's own: a relay of the tests' (tests/relay.mjs),
// stand-ins for the browser's links (stand-in-peer.mjs), the real engine where a hit's frame is judged.
//   - the message form: every type read, 20 000 changed messages checked against the schema, none throws; sizes, rates, a flood
//   - the roles: every type a guest sends against every state and role, and a set on every control and act of every kind
//   - the clock: simulated links with jitter, loss, unequal ways and drifting clocks: the error it states is never passed
//   - the relay client: an event's signature, an event changed by a byte; what a relay sees holds no name and no address
//   - the invite: link, tags, seals, QR codes (drawn and read back as the page does)
//   - a host and its guests: waiting, let in, playing, muted, timed out, taken back, away and back, removed, full, requests and
//     votes, the mix, a recording in pieces, joining by QR codes alone
//   - strangers with the invite: two asks of one key at once, links that say nothing, a flood of asks, names nobody has
//   - a guest's own rig: the deck's keys turn there as at the host, and the instrument has the host's sound, key and notes
//   - a hit asked for a beat sounds on that beat's frame, or on the next step when the beat was missed (the engine's own word)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import jsQR from 'jsqr';
import { TABLE } from '../../src/device.js';
import { SOUNDS, infoOf, madeInfo } from '../../src/instruments.js';
import { CHOICES, DEVICE_CONTROLS, KINDS, MASKS, addModule } from '../../src/free.js';
import { FarBeat, FarClock, MOST_DRIFT, snapBeat } from '../../src/link/clock.js';
import { DeskBeat, Hands, MISSED_STEP, MOST_BEHIND, landing } from '../../src/link/desk.js';
import { Guest } from '../../src/link/guest.js';
import { Host } from '../../src/link/host.js';
import { LEARNS } from '../../src/link/index.js';
import { Codes, codesOf, inviteOf, linkOf, newSecret, seal, sealKey, tagsOf, unseal } from '../../src/link/invite.js';
import { EVENT_SCHEMA, Limits, MOST_CHARS, PIECE, RATES, ROLES, pieceOf, plain, read, readPiece, typesFrom, write } from '../../src/link/message.js';
import { farRig } from '../../src/link/far-rig.js';
import { mirror } from '../../src/link/mirror.js';
import { Relays, eventOf, genuine, newKey, publicOf } from '../../src/link/nostr.js';
import { Peer, stereo } from '../../src/link/peer.js';
import { PLAYABLE, refusal } from '../../src/link/roles.js';
import { Newest, Sets } from '../../src/link/sets.js';
import { PlayKeys } from '../../src/play-keys.js';
import { pixelsOf, qrOf } from '../../src/qr.js';
import { Rig, kindOf, removeModule } from '../../src/rig.js';
import { check, toText } from '../../src/schema.js';
import { setupOf } from '../desks.mjs';
import { isInvite } from '../../src/share.js';
import { relay } from '../relay.mjs';
import { desk, sleep, until } from './node-engine.mjs';
import { Net } from './stand-in-peer.mjs';

const BASE = 'https://chethandvg.github.io/patchdeck/';

/** A small seeded random source (mulberry32). @param {number} seed */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One message of every type, as its sender writes it. */
const SAMPLES = {
  guest: {
    set: { module: 'pads', control: 'press', value: 3, beat: 12.25, n: 7 }, hello: { name: 'Ravi' }, probe: { n: 1, at: 1234.5, trip: 8 }, request: { title: 'Something slow' },
    vote: { id: 4, way: -1 }, listen: { on: true }, fetch: { id: 2, from: 0 }, halt: { id: 2 }, bye: {},
    take: { part: 'pads' }, speak: { on: true }, load: { id: 5, from: 12 }, sync: { id: 5, have: 0.5, sounding: false, late: 44.1, error: 3.2, why: 'clock' },
  },
  host: {
    parts: { list: [{ part: 'pads', free: true, by: '' }, { part: 'drums', free: false, by: 'Ravi and Meera' }] }, set: { module: 'eq:A', control: 'low', value: 0.25 }, bye: { why: 'ended' }, welcome: { event: 'Party', host: 'Asha' },
    you: { state: 'in', role: 'play', modules: [{ id: 'pads' }, { id: 'drums', until: 99 }], muted: false, record: false, sound: 'off' }, place: { key: 'A'.repeat(22), seconds: 120 },
    desk: { setup: { format: 'patchdeck.setup' } }, beat: { at: 10, beat: 4, bpm: 124, late: 40 }, echo: { n: 1, at: 1, got: 2, sent: 3 }, now: { decks: [{ module: 'deck:A', title: 'x', playing: true, track: { seconds: 60, bpm: 120, t0: 0, from: 0, beats: 120, grid: true, chosen: false, wave: 'AAz', key: { name: 'Am', tonic: 9, minor: true, sure: 0.8 } }, place: { at: 5, beat: 4, rate: 1, runs: true, cue: 0, cues: [-1, 2.5], loop: { from: 1, to: 2, on: true, beats: 2 } } }], loops: [{ module: 'looper', bars: 2, bpm: 124, turn: 3.5, layers: 'hr' }], lead: { deck: 'A', key: { root: 6, scale: 'minor', tune: 1.01, sure: 0.9 } }, instruments: [{ module: 'instrument', sound: 'fluid-piano', keys: [21, 108], ring: false, release: 0.3, lasts: 4 }] },
    light: { bands: { pads: [0, 0.5, 1] } }, requests: { list: [{ id: 1, title: 'x', by: 'y', votes: 2, mine: 1, played: false }], off: true }, refused: { type: 'set', why: 'muted', module: 'pads', control: 'press' },
    recording: { id: 3, name: 'Set.wav', type: 'audio/wav', bytes: 100, piece: PIECE },
    speakers: { open: true, sound: { id: 5, name: 'Tone', frames: 480000, rate: 48000, channels: 2, bytes: 90000, sum: 'A'.repeat(43) } }, play: { id: 5, on: true, at: 1234.5, from: 0 }, sweep: { at: 99 }, offset: { add: -12.5 },
  },
};

test('the message form: every type of each side is read, the other side may not send it, and the schema file is what src/ gives', () => {
  for (const side of ['guest', 'host']) {
    assert.deepEqual(Object.keys(SAMPLES[side]).sort(), typesFrom(side).sort(), `a sample of every type a ${side} sends`);
    for (const [t, has] of Object.entries(SAMPLES[side])) {
      assert.equal(read(write(t, has), side).why, '', `${side}: ${t}`);
      assert.deepEqual(check(EVENT_SCHEMA, JSON.parse(write(t, has))), [], t);
      const other = side === 'guest' ? 'host' : 'guest';
      if (!typesFrom(other).includes(t)) assert.equal(read(write(t, has), other).why, 'unknown', `${other} may not send ${t}`);
    }
  }
  assert.equal(readFileSync(new URL('../../schema/event.schema.json', import.meta.url), 'utf8'), toText(EVENT_SCHEMA));
});

test('20 000 changed messages: none throws, and one is taken exactly when the schema takes it', (t) => {
  const rnd = random(7);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const junk = () => pick([null, true, -1, 0, 1.5, 1e308, '', 'x', '\u202e', 'a'.repeat(300), [], {}, [[[]]], { a: 1 }, 'toString', '__proto__', 4294967296, Array(100).fill(0)]);
  const keys = ['v', 't', 'module', 'control', 'value', 'beat', 'n', 'toString', 'constructor', '__proto__', 'id', 'way'];
  let [taken, refused] = [0, 0];
  for (let i = 0; i < 20000; i += 1) {
    const side = pick(['guest', 'host']);
    const m = JSON.parse(write(...pick(Object.entries(SAMPLES[side]))));
    for (let k = Math.floor(rnd() * 3); k > 0; k -= 1) {
      const key = pick(rnd() < 0.7 ? Object.keys(m) : keys);
      if (rnd() < 0.3) delete m[key];
      else Object.defineProperty(m, key, { value: junk(), enumerable: true, configurable: true, writable: true });
    }
    let text = JSON.stringify(m);
    if (rnd() < 0.1) text = text.slice(0, Math.floor(rnd() * text.length));
    const { m: got, why } = read(text, side);
    let want = false;
    try {
      const v = JSON.parse(text);
      want = check(EVENT_SCHEMA, v).length === 0 && typesFrom(side).includes(v.t);
    } catch {
      // cut short
    }
    assert.equal(!!got, want, `${text}: ${why}`);
    if (got) taken += 1;
    else refused += 1;
  }
  t.diagnostic(`${taken} taken, ${refused} refused`);
  for (const bad of [undefined, null, 5, new ArrayBuffer(8), '', '[]', 'null', '{"v":1}', `${'['.repeat(2000)}`]) assert.equal(read(bad, 'guest').m, null);
  assert.equal(read(write('hello', { name: 'x'.repeat(MOST_CHARS.guest) }), 'guest').why, 'size');
  assert.equal(read('{"v":2,"t":"hello","name":"x"}', 'guest').why, 'version');
});

test('names are one plain line; pieces of a recording come back; rates let a hand through and stop a flood', () => {
  assert.equal(plain('  Ravi\n\u202eevil\u0000  x ', 40), 'Ravi evil x');
  for (const name of ['ಚೇತನ್\u200d', 'क्\u200dष', '👩\u200d🚀', '🏳\ufe0f\u200d🌈']) assert.equal(plain(name, 40), name, 'a joiner that a script or an emoji needs stays');
  for (const none of ['\u200b', '\u2060\u200d', '\u3164', '\u2800', '\u00ad']) assert.equal(plain(`${none}Ana${none}`, 40), 'Ana', 'what shows nothing goes');
  assert.equal(plain('\u200b\u2060', 40), '');
  // a recording comes under the name of a file the recorder makes, and no other
  const offer = (has) => read(write('recording', { ...SAMPLES.host.recording, ...has }), 'host').why;
  assert.deepEqual([offer({ name: 'take-1.json', type: 'application/json' }), offer({ name: 'take-1.webm', type: 'video/webm' })], ['', '']);
  assert.deepEqual([offer({ name: 'Garden party.exe' }), offer({ name: 'set.html' }), offer({ name: 'set.wav.\u202ehtml' }), offer({ type: 'text/html' })], ['form', 'form', 'form', 'form']);
  const p = readPiece(pieceOf(9, 300, Uint8Array.of(1, 2, 3)).buffer);
  assert.deepEqual([p.id, p.index, ...p.bytes], [9, 300, 1, 2, 3]);
  assert.equal(readPiece(new ArrayBuffer(8)), null);
  let at = 0;
  const hand = new Limits(() => at);
  // two sliders for a minute, each at most one set in 33 ms, and the clock's probes
  for (let i = 0; i < 3600; i += 1) {
    at += 1000 / 60;
    assert.ok(hand.take('set') && (i % 2 || hand.take('probe')), `at ${at} ms`);
  }
  const flood = new Limits(() => at);
  let n = 0;
  while (!flood.flood) (flood.take('set'), (n += 1));
  assert.ok(n > RATES.set[1] && n < 3000, `${n} at once are a flood`);
});

/** A guest's rights, all it may have unless said otherwise. */
const rights = (more = {}) => ({ id: 'g', state: 'in', role: 'cohost', modules: new Map(), muted: false, record: true, ...more });

test('roles: every type a guest sends, in every state and role', () => {
  const rig = new Rig(setupOf(7));
  const at = 1000;
  const want = {
    // asking, waiting, away, gone; then in the event: listen, play with the pads, cohost; then muted; then without the right to record
    hello: ['gone', '', 'gone', 'gone', '', '', '', '', ''],
    probe: ['gone', '', 'gone', 'gone', '', '', '', '', ''],
    bye: ['gone', '', 'gone', 'gone', '', '', '', '', ''],
    set: ['gone', 'waiting', 'gone', 'gone', 'role', '', '', 'muted', ''],
    request: ['gone', 'waiting', 'gone', 'gone', '', '', '', 'muted', ''],
    // what it picks is its own word; what it gets is the host's (below)
    take: ['gone', 'waiting', 'gone', 'gone', '', '', '', '', ''],
    vote: ['gone', 'waiting', 'gone', 'gone', '', '', '', 'muted', ''],
    listen: ['gone', 'waiting', 'gone', 'gone', '', '', '', '', ''],
    fetch: ['gone', 'waiting', 'gone', 'gone', '', '', '', '', 'record'],
    halt: ['gone', 'waiting', 'gone', 'gone', '', '', '', '', ''],
    // a speaker of the room: taking part is a guest's own word, and only one that takes part gets the sound (below)
    speak: ['gone', 'waiting', 'gone', 'gone', '', '', '', '', ''],
    load: ['gone', 'waiting', 'gone', 'gone', 'speaker', 'speaker', 'speaker', 'speaker', 'speaker'],
    sync: ['gone', 'waiting', 'gone', 'gone', 'speaker', 'speaker', 'speaker', 'speaker', 'speaker'],
  };
  assert.deepEqual(Object.keys(want).sort(), typesFrom('guest').sort());
  const pads = new Map([['pads', null]]);
  const who = [...['asking', 'waiting', 'away', 'gone'].map((state) => rights({ state })), ...ROLES.map((role) => rights({ role, modules: pads })), rights({ muted: true }), rights({ record: false })];
  for (const [t, row] of Object.entries(want)) assert.deepEqual(who.map((r) => refusal({ t, ...SAMPLES.guest[t] }, r, rig, at)), row, t);
  assert.equal(refusal({ t: 'toString' }, rights(), rig, at), 'unknown');
  assert.equal(refusal({ t: 'desk' }, rights(), rig, at), 'unknown', "a host's own type");
  for (const t of ['load', 'sync']) assert.equal(refusal({ t }, rights({ role: 'listen', muted: true, record: false, speaks: true }), rig, at), '', `${t} of one that takes part`);
  for (const t of ['speakers', 'play', 'sweep', 'offset']) assert.equal(refusal({ t }, rights({ speaks: true }), rig, at), 'unknown', `only the host: ${t}`);
});

test('roles: a set on every control and act of every kind of the desk', () => {
  // a desk with a module of every kind of the kind table, walked as it stands, so a kind added later is judged too
  let every = /** @type {any} */ (removeModule(/** @type {any} */ (removeModule(setupOf(7), 'deck:D')), 'deck:C')); // letters for the outside input and the tab input
  for (const type of Object.keys(KINDS)) if (!every.modules.some((m) => m.type === type)) every = addModule(every, type) ?? every;
  const rig = new Rig(every);
  const at = 1000;
  const no = (more, r = rights()) => refusal({ t: 'set', ...more }, r, rig, at);
  const seen = new Set();
  for (const m of rig.modules.values()) {
    if (seen.has(m.type)) continue;
    seen.add(m.type);
    const { id: module, type } = m;
    const named = rights({ role: 'play', modules: new Map([[module, null]]) });
    if (!Object.hasOwn(PLAYABLE, type)) {
      for (const r of [rights(), named]) assert.equal(no({ module, control: 'on', value: false }, r), 'module', type);
      continue;
    }
    for (const [control, def] of Object.entries(kindOf(type).controls)) {
      const [ok, bad] = Object.hasOwn(CHOICES, control) ? [CHOICES[control][0], 'none such'] : [def, typeof def === 'number' && !MASKS.has(control) ? 1.5 : { a: 1 }];
      const act = PLAYABLE[type].acts[control];
      const own = DEVICE_CONTROLS.has(control);
      assert.equal(no({ module, control, value: ok }, named), own ? 'control' : '', `${type}.${control}`);
      if (!own) assert.equal(no({ module, control, value: act ? 'x' : bad }, named), 'value', `${type}.${control} with a wrong value`);
      assert.equal(no({ module, control, value: ok }), type === 'master' ? 'module' : own ? 'control' : '', `a co-host and ${type}.${control}`);
      assert.equal(no({ module, control, value: ok }, rights({ role: 'play' })), 'module', 'not handed over');
      assert.equal(no({ module, control, value: ok }, rights({ role: 'listen', modules: new Map([[module, null]]) })), 'role');
    }
    for (const [control, act] of Object.entries(PLAYABLE[type].acts)) {
      assert.equal(typeof m[act.of], 'function', `${type} has ${act.of}`);
      const good = [true, 0, 1, 0.5].find((v) => act.takes(v));
      assert.equal(no({ module, control, value: good }), '', `${type}.${control}`);
      for (const bad of ['x', 1e9, [], ...(control === 'seek' ? [] : [-7, 0.3])]) assert.equal(no({ module, control, value: bad }), 'value', `${type}.${control} ${bad}`);
    }
    assert.equal(no({ module, control: 'on', value: false }, named), type === 'master' ? 'control' : '');
    for (const control of ['constructor', 'spec', 'id', 'hasOwn', 'route', 'nothing']) assert.equal(no({ module, control, value: 1 }, named), 'control', `${type}.${control}`);
  }
  assert.deepEqual([...seen].sort(), Object.keys(KINDS).sort(), 'every kind was judged');
  for (const type of ['recorder', 'controller', 'mic', 'line', 'tab', 'event']) assert.ok(!Object.hasOwn(PLAYABLE, type), `${type} is never worked from another device`);
  for (const module of ['nothing', 'deck:Z', 'constructor']) assert.equal(no({ module, control: 'on', value: true }), 'module');
  // a stated time
  const timed = (until) => rights({ role: 'play', modules: new Map([['pads', until]]) });
  assert.equal(no({ module: 'pads', control: 'press', value: 1 }, timed(at + 1)), '');
  assert.equal(no({ module: 'pads', control: 'press', value: 1 }, timed(at)), 'over');
  // the pads work a deck in Cues and Loop roll: the deck has to be the guest's too
  rig.set('pads', 'mode', 'cues');
  assert.equal(no({ module: 'pads', control: 'press', value: 5 }, timed(null)), 'deck', 'deck B is not theirs');
  assert.equal(no({ module: 'pads', control: 'press', value: 5 }, rights({ role: 'play', modules: new Map([['pads', null], ['deck:B', null]]) })), '');
});

test('the clock: with jitter, loss, unequal ways and drift, the stated error is never passed; it is within a few ms after the first bursts', (t) => {
  const worst = { ratio: 0, first: 0, later: 0 };
  let judged = 0;
  for (let run = 0; run < 120; run += 1) {
    const rnd = random(run + 1);
    let at = rnd() * 1e6;
    const drift = (rnd() * 2 - 1) * 100e-6; // the two crystals up to 100 parts in a million apart
    const start = at;
    const zero = (rnd() * 2 - 1) * 1e9;
    const far = (x) => x + zero + (x - start) * drift;
    const [there, back, jitter] = [1 + rnd() * 30, 1 + rnd() * 30, rnd() * 25];
    const round = (x) => Math.floor(x); // the coarsest clock a browser gives
    const clock = new FarClock(() => round(at));
    const way = (least) => least + jitter * -Math.log(1 - rnd() * 0.999) * 0.4;
    const mail = [];
    const end = at + 90000;
    let due = at;
    while (at < end) {
      mail.sort((a, b) => a.at - b.at);
      if (mail.length && mail[0].at <= due) {
        const m = mail.shift();
        at = m.at;
        clock.echo(m.m);
      } else {
        at = due;
        const { n, at: sent, next } = clock.probe();
        due = at + next;
        if (rnd() < 0.1) continue; // lost
        const got = at + way(there);
        const gone = got + rnd() * 3;
        mail.push({ at: gone + way(back), m: { n, at: sent, got: round(far(got)), sent: round(far(gone)) } });
      }
      if (!clock.ready) continue;
      const off = Math.abs(clock.far() - far(at));
      judged += 1;
      worst.ratio = Math.max(worst.ratio, off / clock.error());
      if (at - start > 2000) worst[at - start > 30000 ? 'later' : 'first'] = Math.max(worst[at - start > 30000 ? 'later' : 'first'], off - Math.abs(there - back) / 2);
      assert.ok(off <= clock.error(), `run ${run}: off by ${off} ms, stated ${clock.error()}`);
      assert.ok(Math.abs(clock.near(clock.far()) - round(at)) < 0.01);
    }
  }
  // after the first bursts it looks seldom, and often again while somebody waits for a better answer
  const waits = new FarClock(() => 0);
  const pauses = Array.from({ length: 80 }, () => waits.probe().next).filter((ms) => ms > 100);
  waits.hurry = true;
  assert.deepEqual([...new Set(pauses)], [400, 4000]);
  assert.equal(Math.max(...Array.from({ length: 16 }, () => waits.probe().next)), 400);
  t.diagnostic(`${judged} times judged; at most ${worst.ratio.toFixed(3)} of the stated error; beyond half the difference of the two ways at most ${worst.first.toFixed(1)} ms after 2 s and ${worst.later.toFixed(1)} ms after 30 s`);
  assert.ok(MOST_DRIFT >= 200e-6);
});

test('the clock: a phone that slept, an answer to no probe, one that lies about its probe', () => {
  let at = 0;
  let asleep = 0;
  const clock = new FarClock(() => at - asleep);
  const ask = (ms = 10) => {
    const { n, at: sent } = clock.probe();
    at += ms;
    const ok = clock.echo({ n, at: sent, got: at + 5000 - ms / 2, sent: at + 5000 - ms / 2 });
    return ok;
  };
  for (let i = 0; i < 20; i += 1) ask();
  assert.ok(Math.abs(clock.ahead() - 5000) < 1);
  asleep = 60000; // its clock stood still for a minute
  ask();
  assert.ok(Math.abs(clock.ahead() - 65000) < 10, `it starts again: ${clock.ahead()}`);
  assert.equal(clock.echo({ n: 9999, at: 1, got: 1, sent: 1 }), false);
  const { n } = clock.probe();
  assert.equal(clock.echo({ n, at: 123, got: 1, sent: 1 }), false, 'another time than the probe had');
  const beat = new FarBeat();
  assert.equal(beat.beatAt(1), 0);
  beat.take({ at: 1000, beat: 8, bpm: 120, late: 0 });
  beat.take({ at: 900, beat: 1, bpm: 90, late: 0 }); // overtaken
  assert.equal(beat.beatAt(1500), 9);
  assert.equal(beat.timeOf(9), 1500);
  assert.deepEqual([snapBeat(3.1, 0.25), snapBeat(3.25, 0.25), snapBeat(3.1, 4), snapBeat(3.1, 0)], [3.25, 3.25, 4, 3.1]);
});

test('sets: a moving slider goes out at most every 33 ms and its last value for good; a late one is dropped', async () => {
  const sent = [];
  const sets = new Sets((m, fast) => sent.push({ ...m, fast, at: performance.now() }));
  for (let i = 0; i <= 40; i += 1) {
    sets.put('eq:A', 'low', i / 40);
    await sleep(5);
  }
  sets.put('eq:A', 'cutLow', true);
  await sleep(250);
  const low = sent.filter((m) => m.control === 'low');
  const fast = low.filter((m) => m.fast);
  assert.ok(fast.every((m, i) => !i || m.at - fast[i - 1].at > 25), 'the least time between two');
  assert.deepEqual(low.filter((m) => !m.fast).map((m) => m.value), [1], 'the last value once, for good');
  assert.deepEqual(sent.filter((m) => m.control === 'cutLow').map((m) => m.fast), [false]);
  assert.ok(sent.every((m, i) => !i || m.n > sent[i - 1].n));
  const news = new Newest();
  assert.deepEqual([3, 1, 4, 4].map((n) => news.take({ module: 'eq:A', control: 'low', n })), [true, false, true, false]);
});

test('an event of the relays: signed, and refused when a byte is another', async () => {
  const key = newKey();
  const e = await eventOf(key, 'ab'.repeat(16), 'c2VhbGVk');
  assert.equal(await genuine(e), true);
  assert.equal(e.pubkey, publicOf(key));
  const flip = (s) => (s[0] === '0' ? '1' : '0') + s.slice(1);
  for (const bad of [{ content: 'other' }, { created_at: e.created_at + 1 }, { id: flip(e.id) }, { sig: flip(e.sig) }, { pubkey: publicOf(newKey()) }, { kind: 1 }, { tags: [] }, { tags: [['x', 'zz']] }, { content: 5 }]) assert.equal(await genuine({ ...e, ...bad }), false, JSON.stringify(bad));
  for (const bad of [null, 5, [], {}]) assert.equal(await genuine(bad), false);
});

test('the invite: a link and back; its tags; what is sealed opens only for the two it is between', async () => {
  const [host, guest, other] = [newKey(), newKey(), newKey()];
  const secret = newSecret();
  const link = linkOf(`${BASE}#old`, { secret, host: publicOf(host) });
  assert.match(link, /^https:\/\/chethandvg\.github\.io\/patchdeck\/#event\.b\.[A-Za-z0-9_-]{66}$/);
  assert.deepEqual(inviteOf(link), { secret, host: publicOf(host), near: false });
  const code = linkOf(BASE, { secret, host: publicOf(host), near: true });
  assert.deepEqual([inviteOf(code), isInvite(code), code === link], [{ secret, host: publicOf(host), near: true }, true, false], 'the code on the screen says that it is one');
  assert.equal(isInvite(link), true);
  assert.equal(isInvite(`${BASE}#setup.z.abc`), false);
  for (const bad of ['', BASE, link.slice(0, -1), `${link}A`, `${BASE}#event.b.AAAA`, link.replace('#event.b.A', '#event.b.B')]) assert.equal(inviteOf(bad), null, bad);
  const tags = await tagsOf(secret);
  assert.notEqual(tags.ask, tags.answer);
  assert.notDeepEqual(await tagsOf(newSecret()), tags);
  const mine = await sealKey(secret, guest, publicOf(host));
  const theirs = await sealKey(secret, host, publicOf(guest));
  for (const small of [false, true]) {
    const bytes = await seal(mine, 'ask', { name: 'Ravi', sdp: 'x'.repeat(3000) }, small);
    assert.equal((await unseal(theirs, 'ask', bytes)).name, 'Ravi');
    assert.equal(await unseal(theirs, 'answer', bytes), null, 'an ask is no answer');
    assert.equal(await unseal(await sealKey(secret, other, publicOf(host)), 'ask', bytes), null, 'another guest with the same invite');
    assert.equal(await unseal(await sealKey(newSecret(), host, publicOf(guest)), 'ask', bytes), null, 'another invite');
    bytes[20] ^= 1;
    assert.equal(await unseal(theirs, 'ask', bytes), null, 'a byte changed');
  }
  assert.equal(await unseal(theirs, 'ask', new Uint8Array(5)), null);
});

test('QR codes in turn: drawn and read back in any order, each small enough for a phone', async (t) => {
  const bytes = crypto.getRandomValues(new Uint8Array(1500));
  const texts = await codesOf(bytes);
  const versions = texts.map((text) => qrOf(text).version);
  assert.ok(texts.length > 1 && Math.max(...versions) <= 13, `versions ${versions}`);
  const scan = (text) => {
    const { pixels, side } = pixelsOf(qrOf(text), 4, [0, 0, 0], [255, 255, 255]);
    return new TextDecoder().decode(Uint8Array.from(jsQR(pixels, side, side).binaryData));
  };
  const codes = new Codes();
  assert.equal(await codes.take('https://example.org'), null);
  assert.equal(await codes.take((await codesOf(crypto.getRandomValues(new Uint8Array(900))))[0]), null, "another message's");
  let got = null;
  for (const text of [...texts].reverse().flatMap((x) => [x, x])) got = (await codes.take(scan(text))) ?? got;
  assert.deepEqual(got, bytes);
  assert.equal(codes.have, codes.of);
  t.diagnostic(`1500 bytes: ${texts.length} codes, versions ${versions}`);
});

test('Opus as stereo music, said once however often it is asked', () => {
  const sdp = 'm=audio 9 X 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\na=rtpmap:0 PCMU/8000\r\n';
  const once = stereo(sdp, 128000);
  assert.match(once, /a=fmtp:111 minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=128000;usedtx=0\r\n/);
  assert.equal(stereo(once, 128000), once);
  assert.match(stereo('a=rtpmap:96 opus/48000/2\r\nx\r\n', 64000), /^a=rtpmap:96 opus\/48000\/2\r\na=fmtp:96 stereo=1;[^\r]*\r\nx\r\n$/);
  assert.equal(stereo('no sound here', 1), 'no sound here');
});

// --- a host and its guests --------------------------------------------------------------------------------

/** An event on a desk of `level`, on relays of the tests' own; `join(name)` gives a guest that has reached the waiting line. */
async function party({ level = 6, row = {}, net = new Net(), rig = new Rig(setupOf(level)), relays = 2, mix } = {}) {
  const servers = await Promise.all(Array.from({ length: relays }, () => relay()));
  const urls = servers.map((s) => s.url);
  const all = { ...TABLE.standard, ...row };
  const sent = [];
  const host = new Host({ rig, row: all, base: BASE, event: 'Garden party', name: 'Asha', relays: urls, connect: net.connect, packs: true, mix: mix ?? (() => ({ track: 'the mix', stop: () => sent.push('stopped') })) });
  await host.start();
  await until(() => host.finding.open === relays, 3000, 'the relays');
  const guests = [];
  const store = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  };
  const make = (name, more = {}) => {
    const g = new Guest({ link: host.link, name, row: all, relays: urls, connect: net.connect, packs: true, store: store(), ...more });
    guests.push(g);
    g.refused = [];
    g.addEventListener('refused', (e) => g.refused.push(e.detail.why));
    return g;
  };
  const join = async (name, as, more) => {
    const g = make(name, more);
    await g.join();
    await until(() => g.state === 'waiting', 5000, `${name} waits (${g.state} ${g.why})`);
    const { id } = host.guests.find((x) => x.name === name);
    if (as) {
      host.letIn(id, as);
      await until(() => g.state === 'in' && g.setup && g.clock.ready && g.line.said, 3000, `${name} is in`);
    }
    return Object.assign(g, { id });
  };
  const close = () => {
    for (const g of guests) g.leave();
    host.end();
    for (const s of servers) s.close();
  };
  return { host, rig, net, servers, urls, join, make, sent, close };
}
const seen = (host, id) => host.guests.find((g) => g.id === id);

/** A program that is not the app: it has the invite, asks as often as it likes and holds its links itself. */
class Stranger {
  constructor(p, link = p.host.link) {
    Object.assign(this, { p, key: newKey(), invite: inviteOf(link), links: new Map() });
  }
  async start() {
    this.tags = await tagsOf(this.invite.secret);
    this.sealed = await sealKey(this.invite.secret, this.key, this.invite.host);
    const heard = async ({ content }) => {
      const answer = await unseal(this.sealed, 'answer', Uint8Array.from(atob(content), (c) => c.charCodeAt(0)));
      if (answer?.sdp) await this.links.get(answer.n)?.peer.accept(answer.sdp).catch(() => {});
    };
    this.relays = new Relays({ key: this.key, urls: this.p.urls, heard });
    this.relays.listen([this.tags.answer], this.invite.host);
    await until(() => this.relays.state.open === this.p.urls.length, 3000, "the stranger's relays");
    return this;
  }
  /** A link and its sealed ask, not said yet. */
  async link(n) {
    const link = { open: false };
    link.peer = new Peer(this.p.net.connect(), { bits: 1, heard: () => {}, state: (state) => (link.open = state === 'open') });
    link.ask = await this.ask(n, await link.peer.offer());
    this.links.set(n, link);
    return link;
  }
  async ask(n, sdp) {
    return btoa(String.fromCharCode(...(await seal(this.sealed, 'ask', { n, at: Date.now(), sdp, z: true }, true))));
  }
  say(ask) {
    return this.relays.say(this.tags.ask, ask);
  }
}

test('joining through relays: a guest waits until it is let in; no relay sees a name, an address or what is said', async () => {
  const p = await party();
  try {
    const g = await p.join('Ravi Kumar');
    assert.deepEqual([g.event, g.host], ['Garden party', 'Asha']);
    assert.equal(seen(p.host, g.id).state, 'waiting');
    g.act('pads', 'press', 1);
    g.request('Something');
    await until(() => g.refused.length === 2, 2000, 'the refusals');
    assert.deepEqual(g.refused, ['waiting', 'waiting']);
    assert.equal(g.setup, null, 'a guest that waits is told nothing of the desk');
    assert.equal(g.relays, null, 'the relays are let go once it is linked');
    assert.equal(p.host.finding.open, 2, 'the host stays on them, to hear who joins or comes back');
    assert.match(LEARNS.relays, /A friend leaves these servers once connected\. Your device stays on them while you play together/, 'and the words say so');
    p.host.letIn(g.id, { role: 'play', modules: ['pads'] });
    await until(() => g.state === 'in' && g.setup, 2000, 'in');
    assert.deepEqual(g.you.modules, [{ id: 'pads' }]);
    await until(() => g.delay?.trip >= 0 && seen(p.host, g.id).trip !== null, 3000, 'the round trip, on both sides');
    const log = p.servers.flatMap((s) => s.log).join('\n');
    assert.ok(log.includes('"EVENT"') && log.includes('"REQ"'));
    for (const secret of ['Ravi', 'Garden', 'Asha', '192.168', 'candidate', 'opus', g.link.split('#')[1]]) assert.ok(!log.includes(secret) && !log.includes(btoa(secret).slice(0, -3)), `a relay saw "${secret}"`);
  } finally {
    p.close();
  }
});

test('a guest plays what it was handed: a press arrives once, a slider moves, the rest is refused; muted; its time runs out; all taken back', async () => {
  const p = await party();
  try {
    const { host, rig } = p;
    const pressed = [];
    for (const name of ['press', 'lift']) {
      const was = rig.get('synth')[name];
      rig.get('synth')[name] = (key) => (pressed.push([name, key]), was(key));
    }
    const played = [];
    host.addEventListener('played', (e) => played.push(e.detail));
    const g = await p.join('Ravi', { role: 'play', modules: ['synth', 'eq:A'] });
    const other = await p.join('Meera', { role: 'cohost' });
    const heard = { ravi: [], meera: [] };
    g.addEventListener('set', (e) => heard.ravi.push(e.detail));
    other.addEventListener('set', (e) => heard.meera.push(e.detail));
    g.act('synth', 'press', 5);
    await until(() => pressed.length === 1, 2000, 'the key');
    for (let i = 1; i <= 20; i += 1) (g.set('eq:A', 'low', i / 20), await sleep(4));
    await until(() => rig.get('eq:A').controls.low === 1, 2000, 'the slider');
    await until(() => heard.meera.some((m) => m.control === 'low' && m.value === 1), 2000, 'the other guest hears of it');
    assert.deepEqual(heard.ravi, [], 'a hand is not told of its own move');
    assert.equal(played[0].id, g.id);
    g.set('cross', 'value', 0.1);
    g.set('synth', 'wave', 'noise');
    g.set('synth', 'nothing', 1);
    await until(() => g.refused.length === 3, 2000, 'the refusals');
    assert.deepEqual(g.refused.splice(0).sort(), ['control', 'module', 'value']);
    assert.equal(rig.get('cross').controls.value, 0.5);
    // muted: the key it holds is let go at once
    host.mute(g.id, true);
    assert.deepEqual(pressed, [['press', 5], ['lift', 5]]);
    g.act('synth', 'press', 6);
    await until(() => g.refused.includes('muted'), 2000, 'muted');
    host.mute(g.id, false);
    // a module handed over for a time: 0.2 s
    host.hand(g.id, 'drums', 0.2 / 60);
    g.set('drums', 'play', true);
    await until(() => rig.get('drums').controls.play === true, 2000, 'the drum machine runs');
    await until(() => !seen(host, g.id).modules.some((m) => m.id === 'drums'), 2000, 'its time is over');
    g.refused.length = 0;
    g.set('drums', 'play', false);
    await until(() => g.refused.length === 1, 2000, 'too late');
    // everything taken back at once, with a key held and a press that waits for its beat
    g.act('synth', 'press', 7);
    await until(() => pressed.at(-1)[1] === 7, 2000, 'a key held');
    host.hands.take([...host.places.values()].find((x) => x.id === g.id), { t: 'set', module: 'synth', control: 'press', value: 9, beat: rig.beat + 8 });
    host.takeAllBack();
    assert.deepEqual(pressed.at(-1), ['lift', 7]);
    assert.equal(host.hands.waiting.size, 0);
    assert.ok(host.guests.every((x) => x.role === 'listen' && !x.modules.length));
    g.refused.length = 0;
    other.set('cross', 'value', 0.9);
    g.act('synth', 'press', 8);
    await until(() => g.refused[0] === 'role' && other.refused.at(-1) === 'role', 2000, 'refused');
    assert.equal(rig.get('cross').controls.value, 0.5);
  } finally {
    p.close();
  }
});

test('a link that goes: what is held is let go, the guest comes back into its place by itself, also after its page was loaded again; past the stated time it does not', async () => {
  const p = await party();
  try {
    const { host, rig, net } = p;
    const lifted = [];
    const was = rig.get('synth').lift;
    rig.get('synth').lift = (key) => (lifted.push(key), was(key));
    const g = await p.join('Ravi', { role: 'play', modules: ['synth'] });
    const [link, stranger] = [host.link, await p.join('Stranger')];
    g.act('synth', 'press', 3);
    await until(() => rig.get('synth').notes.size === 1, 2000, 'the key');
    [...net.all.values()].find((c) => c === g.peer.connection).cut();
    await until(() => lifted.length === 1, 2000, 'the key let go');
    assert.equal(seen(host, g.id).state, 'away');
    assert.equal(g.state, 'back');
    host.remove(stranger.id); // the invite is a new one meanwhile: the way back does not need it
    assert.notEqual(host.link, link);
    await until(() => g.state === 'in' && seen(host, g.id).state === 'in', 8000, 'back in its place');
    assert.deepEqual(g.you.modules, [{ id: 'synth' }]);
    // the page is loaded again: what the tab kept brings it back
    const back = Guest.kept(g.store);
    assert.ok(back);
    g.join = async () => {}; // the old page is gone: it asks for its place no more
    g.peer.connection.cut();
    const again = p.make('', { back });
    await again.join();
    await until(() => again.state === 'in', 8000, 'back after a reload');
    assert.equal(seen(host, g.id).name, 'Ravi');
    // the place is kept for a stated time and no longer
    again.peer.connection.cut();
    again.leave();
    await until(() => seen(host, g.id)?.state === 'away', 2000, 'away');
    host.places.values().next().value.since -= 121000;
    await until(() => !seen(host, g.id), 2000, 'its place is gone');
  } finally {
    p.close();
  }
});

test('an ask the host never heard, played again by somebody who watched the relay, cuts no link that stands', async () => {
  const p = await party({ relays: 1 });
  try {
    const { host, servers: [server] } = p;
    host.open = false; // the event has not begun: nobody hears the first ask
    const g = p.make('Ravi');
    await g.join();
    const asked = () => server.log.find((m) => m.startsWith('["EVENT",{'));
    await until(asked, 2000, 'the ask');
    const first = asked();
    await sleep(100);
    assert.equal(host.places.size, 0);
    g.ask.at = -Infinity; // a minute later a new one is made
    host.open = true;
    await until(() => g.state === 'waiting', 9000, 'it waits');
    host.letIn(g.id = host.guests[0].id, { role: 'play', modules: ['synth'] });
    await until(() => g.state === 'in', 2000, 'in');
    g.act('synth', 'press', 3);
    await until(() => p.rig.get('synth').notes.size === 1, 2000, 'a key held');
    host.relays.seen.clear(); // the event had not begun, so its relay client saw nothing of the first ask either
    const { peer } = g;
    const [watcher, seenBefore] = [new WebSocket(server.url), server.log.length];
    await new Promise((open) => (watcher.onopen = open));
    watcher.send(first);
    await until(() => server.log.slice(seenBefore).some((m) => m.startsWith('["EVENT","pd"')), 2000, 'the host hears it');
    await sleep(100);
    assert.deepEqual([g.peer === peer, peer.closed, seen(host, g.id).state, p.rig.get('synth').notes.size], [true, false, 'in', 1]);
    watcher.close();
  } finally {
    p.close();
  }
});

test('names on the host\'s lists: one that comes back keeps the name it was let in with; two that look the same are told apart, and nobody is called as the host is', async () => {
  const p = await party();
  try {
    const { host } = p;
    const names = () => host.guests.map((x) => x.name);
    const max = await p.join('Max', { role: 'cohost' });
    max.name = 'Asha'; // a page that was changed: it breaks its own link and comes back under another name
    max.peer.connection.cut();
    await until(() => max.state === 'in' && seen(host, max.id).state === 'in' && max.peer, 8000, 'back');
    assert.deepEqual(names(), ['Max']);
    const long = 'x'.repeat(40);
    for (const name of ['max', 'Asha', 'Ma\u200bx', '\u200b', long, long]) {
      const g = p.make(name);
      await g.join();
      await until(() => g.state === 'waiting', 5000, name);
    }
    assert.deepEqual(names().slice(0, 4), ['Max', 'max 2', 'Asha 2', 'Max 3']);
    assert.match(names()[4], /\S/);
    assert.deepEqual(names().slice(5), [long, `${long.slice(4)} 2`], 'with its number a name is no longer than the message lets it be');
  } finally {
    p.close();
  }
});

test('a phone that slept, or a page loaded again later: once the host has given the place up it does not wait for it, and offers to ask anew', async () => {
  const p = await party();
  try {
    const g = await p.join('Ravi', { role: 'listen' });
    const kept = JSON.parse(Guest.kept(g.store));
    assert.ok(Date.now() - kept.heard < 5000, 'the tab keeps when the host was heard last');
    const again = p.make('', { back: JSON.stringify({ ...kept, heard: Date.now() - 1000 * (kept.seconds + 1) }) });
    await again.join();
    assert.deepEqual([again.state, again.why, Guest.kept(again.store)], ['ended', 'lost', '']);
    const soon = p.make('', { back: JSON.stringify({ ...kept, heard: Date.now() - 1000 * (kept.seconds - 60) }) });
    await soon.join();
    assert.equal(soon.state, 'back', 'before that it asks for its place');
    soon.leave();
    // the device sleeps: nothing is heard for ten minutes, and the link is found gone only then
    g.heardAt = Date.now() - 600000;
    g.peer.connection.cut();
    await until(() => g.state === 'ended', 3000, 'it says so at once');
    assert.equal(g.why, 'lost');
  } finally {
    p.close();
  }
});

test('a co-host has by name only what a co-host does not work anyway: a module handed over before is not listed, timed or taken back any more', async () => {
  const p = await party();
  try {
    const { host, rig } = p;
    const g = await p.join('Meera', { role: 'play', modules: ['pads'] });
    const has = () => seen(host, g.id).modules.map((m) => m.id);
    host.hand(g.id, 'eq:A', 5);
    host.hand(g.id, 'master', 5);
    assert.deepEqual(has(), ['pads', 'eq:A', 'master']);
    host.setRole(g.id, 'cohost');
    assert.deepEqual(has(), ['master'], 'the rest is theirs by the role');
    host.hand(g.id, 'drums', 5);
    assert.deepEqual(has(), ['master'], 'handing it over again changes nothing');
    await until(() => g.you.role === 'cohost', 2000, 'the role');
    for (const [module, control] of [['drums', 'level'], ['master', 'level']]) g.set(module, control, 0.31);
    await until(() => rig.get('drums').controls.level === 0.31 && rig.get('master').controls.level === 0.31, 2000, 'both work');
    host.takeBack(g.id, 'master');
    g.set('master', 'level', 0.9);
    await until(() => g.refused.includes('module'), 2000, 'taken back is taken back');
    host.setRole(g.id, 'play');
    assert.deepEqual(has(), [], 'and a player begins with nothing');
    const other = await p.join('Dev', { role: 'cohost', modules: ['pads', 'master'] });
    assert.deepEqual(seen(host, other.id).modules.map((m) => m.id), ['master']);
  } finally {
    p.close();
  }
});

test('a removed guest can do nothing more: not on its link, not with the old link, not by the way back it had', async () => {
  const p = await party();
  try {
    const { host, rig } = p;
    const g = await p.join('Ravi', { role: 'cohost' });
    const [old, back] = [host.link, Guest.kept(g.store)];
    const peer = g.peer;
    host.remove(g.id);
    peer.send(write('set', { module: 'cross', control: 'value', value: 0.9 })); // a program that does not listen to bye
    await until(() => g.state === 'ended', 2000, 'told');
    assert.equal(g.why, 'removed');
    assert.equal(Guest.kept(g.store), '');
    const tries = [p.make('Ravi', { link: old }), p.make('Ravi', { back })];
    for (const x of tries) await x.join();
    await sleep(1500);
    assert.ok(tries.every((x) => x.state === 'finding' || x.state === 'back'), tries.map((x) => x.state).join());
    assert.deepEqual(host.guests, []);
    assert.equal(rig.get('cross').controls.value, 0.5);
    // with the new link it stands in the line again, as anybody
    const anew = await p.join('Ravi');
    assert.equal(seen(host, anew.id).state, 'waiting');
  } finally {
    p.close();
  }
});

test('two asks of one new key at the same moment make one place and one link, for a stranger and for a guest whose host stood still; nothing passes a removed guest or an event that ended', async () => {
  const p = await party();
  const made = [];
  p.host.connect = () => (made.push(p.net.connect()), made.at(-1));
  const x = await new Stranger(p).start();
  try {
    const { host, rig } = p;
    const [a, b] = [await x.link('one'), await x.link('two')];
    await Promise.all([x.say(a.ask), x.say(b.ask)]);
    await until(() => a.open || b.open, 3000, 'a link');
    await sleep(100);
    assert.deepEqual([host.places.size, made.filter((c) => c.connectionState !== 'closed').length, Number(a.open) + Number(b.open)], [1, 1, 1], 'one place, one link');
    const [mine, other] = a.open ? [a, b] : [b, a];
    mine.peer.send(write('hello', { name: 'Ravi' }));
    await until(() => host.guests.length === 1, 1000, 'named');
    const { id } = host.guests[0];
    host.letIn(id, { role: 'play', modules: ['synth', 'cross'] });
    other.peer.send(write('bye', {})); // as if it had never been let in
    await sleep(50);
    assert.equal(seen(host, id).state, 'in');
    const works = (value) => mine.peer.send(write('set', { module: 'cross', control: 'value', value }));
    works(0.6);
    await until(() => rig.get('cross').controls.value === 0.6, 1000, 'it plays');
    host.remove(id);
    works(0.9);
    await sleep(50);
    assert.deepEqual([rig.get('cross').controls.value, host.places.size], [0.6, 0]);
    // the host's page stood still for a while: every word of the relay comes at once
    const held = [];
    let still = true;
    for (const line of host.relays.lines) {
      const was = line.ws.onmessage;
      line.ws.onmessage = (e) => (still ? held.push(() => was(e)) : was(e));
    }
    const g = p.make('Meera');
    await g.join();
    for (let i = 0; i < 2; i += 1) await g.relays.say(g.ask.tags.ask, btoa(String.fromCharCode(...g.ask.bytes)));
    await sleep(100);
    still = false;
    held.forEach((take) => take());
    await until(() => g.state === 'waiting', 5000, 'it waits');
    await until(() => host.guests.map((one) => `${one.name} ${one.state}`).join() === 'Meera waiting', 1000, 'and the host sees it');
    host.end();
    await sleep(400);
    assert.ok(made.every((c) => c.connectionState === 'closed'), 'every link the host made is closed');
  } finally {
    x.relays.close();
    p.close();
  }
});

test('strangers with the invite: links that say nothing take no place and are let go; a flood of asks keeps no guest from coming back; what a guest that waits sends is not kept', async () => {
  const p = await party({ row: { guests: 3 } });
  const strangers = await Promise.all(Array.from({ length: 5 }, () => new Stranger(p).start()));
  let flooding = true;
  try {
    const { host } = p;
    const silent = await Promise.all(strangers.map((x) => x.link('silent')));
    await Promise.all(strangers.map((x, i) => x.say(silent[i].ask)));
    await until(() => silent.every((l) => l.open), 5000, 'five links open');
    const since = performance.now();
    assert.deepEqual([host.guests.length, host.nameless], [0, 5]);
    const g = await p.join('Ravi', { role: 'play', modules: ['pads'] });
    // while it waits or may not, no name it makes up is kept
    const waits = await p.join('Meera');
    for (let i = 0; i < 50; i += 1) {
      waits.peer.send(write('set', { module: 'pads', control: `made${i}`, value: 1, n: i }));
      g.peer.send(write('set', { module: 'pads', control: `made${i}`, value: 1, n: i }));
      g.peer.send(write('set', { module: 'cross', control: 'value', value: i / 50, n: i }));
    }
    await until(() => waits.refused.length === 50 && g.refused.length === 100, 2000, 'refused');
    assert.deepEqual([...host.places.values()].filter((x) => x.name).map((x) => x.newest.last.size), [0, 0]);
    g.set('pads', 'level', 0.3);
    await until(() => p.rig.get('pads').controls.level === 0.3, 1000, 'its own');
    assert.deepEqual([...[...host.places.values()].find((x) => x.id === g.id).newest.last.keys()], ['pads level']);
    // one key asks without end under the invite; the guest's link goes, and it is back in its place at once
    const [flood] = strangers;
    const { sdp } = flood.links.get('silent').peer.connection.localDescription;
    let asks = 0;
    const pump = (async () => {
      while (flooding) (await flood.say(await flood.ask(`f${(asks += 1)}`, sdp)), await sleep(20));
    })();
    await until(() => asks > 60, 10000, 'the flood');
    g.peer.connection.cut();
    const cut = performance.now();
    await until(() => g.state === 'back', 500, 'away');
    await until(() => g.state === 'in', 9000, 'back in its place');
    assert.ok(performance.now() - cut < 4500, `back after ${Math.round(performance.now() - cut)} ms`);
    flooding = false;
    await pump;
    await until(() => silent.slice(1).every((l) => l.peer.closed), Math.max(1, since + 6500 - performance.now()), 'the links that said nothing are let go');
  } finally {
    flooding = false;
    for (const x of strangers) x.relays.close();
    p.close();
  }
});

test('more nameless links than the host keeps: the oldest gives way, so the door never shuts', async () => {
  const p = await party({ relays: 1 });
  const strangers = await Promise.all(Array.from({ length: 13 }, () => new Stranger(p).start()));
  try {
    const silent = await Promise.all(strangers.map((x) => x.link('silent')));
    for (let i = 0; i < 12; i += 1) (await strangers[i].say(silent[i].ask), await until(() => silent[i].open, 2000, `link ${i}`));
    await sleep(600); // one more ask of a new key is answered
    await strangers[12].say(silent[12].ask);
    await until(() => silent[12].open && silent[0].peer.closed, 2000, 'the last is open, the first is closed');
    assert.deepEqual([p.host.nameless, silent.filter((l) => l.open).length], [12, 12]);
    p.host.renew();
    await until(() => silent.every((l) => l.peer.closed), 2000, 'a new invite turns them all away');
    assert.equal(p.host.nameless, 0);
  } finally {
    for (const x of strangers) x.relays.close();
    p.close();
  }
});

test('requests and votes; a full event; a flood ends the link; an ended event', async () => {
  const p = await party({ row: { guests: 3 } });
  try {
    const { host } = p;
    const [a, b, c] = [await p.join('A', {}), await p.join('B', {}), await p.join('C', {})];
    a.request('Slow one');
    b.request('Fast one');
    c.request('  fast   ONE ');
    await until(() => host.requests.length === 2 && host.requests[0].votes === 2, 2000, 'the same title twice is a vote');
    const { id } = host.requests[1];
    b.vote(id, 1);
    c.vote(id, 1);
    await until(() => a.requests[0]?.id === id && a.requests[0].votes === 3, 2000, 'the most wanted first');
    assert.deepEqual([a, b].map((g) => g.requests.map((r) => r.mine)), [[1, 0], [1, 1]]);
    host.settle(id);
    await until(() => a.requests.at(-1).id === id && a.requests.at(-1).played, 2000, 'played');
    for (let i = 0; i < 8; i += 1) a.request(`More ${i}`);
    await until(() => a.refused.includes('many'), 2000, 'enough');
    const late = p.make('D');
    await late.join();
    await until(() => late.state === 'ended', 4000, 'full');
    assert.equal(late.why, 'full');
    for (let i = 0; i < 3000; i += 1) b.peer?.send(write('set', { module: 'pads', control: 'press', value: 1 }));
    await until(() => b.state === 'ended', 4000, 'the flood');
    assert.equal(b.why, 'flood');
    host.end();
    await until(() => a.state === 'ended' && c.state === 'ended', 2000, 'the end');
    assert.equal(a.why, 'ended');
  } finally {
    p.close();
  }
});

test('the mix goes to as many as the device serves, the first to ask first; a recording goes in pieces to who may have it', async () => {
  const p = await party({ row: { listeners: 1 } });
  try {
    const { host } = p;
    const [a, b] = [await p.join('A', {}), await p.join('B', {})];
    a.listen(true);
    await until(() => a.you.sound === 'on', 2000, 'A listens');
    b.listen(true);
    await until(() => b.you.sound === 'full', 2000, 'no more than one');
    const place = [...host.places.values()].find((x) => x.id === a.id);
    assert.equal(place.peer.sender.track, 'the mix');
    assert.equal(place.peer.sender.sent.encodings[0].maxBitrate, 128000);
    a.listen(false);
    await until(() => b.you.sound === 'on' && a.you.sound === 'off', 2000, 'B is next');
    b.listen(false);
    await until(() => p.sent.includes('stopped'), 2000, 'nobody listens: the mix is let go');
    const file = Uint8Array.from({ length: 5 * PIECE + 17 }, (_, i) => (i * 7919) >> 3);
    const id = host.share({ name: 'The set.wav', type: 'audio/wav', bytes: file.length, read: (from, to) => file.subarray(from, to) });
    await sleep(50);
    assert.deepEqual([a.recordings, b.recordings], [[], []], 'nobody has the right yet');
    host.setRecord(a.id, true);
    await until(() => a.recordings.length === 1, 2000, 'offered');
    const got = new Uint8Array(file.length);
    assert.equal(await a.fetch(id, (bytes, at) => got.set(bytes, at)), true);
    assert.deepEqual(got, file);
    let first = -1;
    assert.equal(await a.fetch(id, (_bytes, at) => (first = first < 0 ? at : first), 3 * PIECE), true);
    assert.equal(first, 3 * PIECE, 'goes on where it stopped');
    // the right goes while the recording is on its way: that fetch ends, and the next one goes once the right is back
    const slow = host.share({ name: 'slow.wav', type: 'audio/wav', bytes: file.length, read: async (from, to) => (await sleep(20), file.subarray(from, to)) });
    await until(() => a.recordings.some((r) => r.id === slow), 2000, 'offered');
    const cutOff = a.fetch(slow, () => {});
    await sleep(30);
    host.setRecord(a.id, false);
    assert.equal(await Promise.race([cutOff, sleep(1500).then(() => 'still waiting')]), false);
    host.setRecord(a.id, true);
    await until(() => a.recordings.length === 2, 2000, 'offered again');
    assert.equal(await a.fetch(slow, () => {}), true);
    // a listener whose link went is no one who waits for room
    a.listen(true);
    await until(() => a.you.sound === 'on', 2000, 'A listens again');
    a.join = async () => {};
    a.peer.connection.cut();
    await until(() => seen(host, a.id).state === 'away', 2000, 'away');
    assert.equal(seen(host, a.id).sound, 'off');
    b.peer.send(write('fetch', { id, from: 0 }));
    await until(() => b.refused.includes('record'), 2000, 'B has no right to it');
  } finally {
    p.close();
  }
});

test('with no relay at all: QR codes both ways', async (t) => {
  const p = await party({ relays: 0 });
  try {
    const g = p.make('Dev');
    const asks = await g.showCodes();
    let got = null;
    for (const text of asks) got = await p.host.takeCode(text);
    assert.ok(got.codes, JSON.stringify(got));
    assert.deepEqual(await p.host.takeCode('hello'), { why: 'code' });
    const [{ peer }] = p.host.places.values();
    assert.match(peer.connection.told[0].candidate, / 192\.0\.2\.1 9001 typ host$/, 'the link has an address left to try while a person reads the codes');
    assert.ok(peer.waits);
    let done = null;
    for (const text of got.codes) done = await g.takeCode(text);
    assert.deepEqual(done, { done: true });
    await until(() => g.state === 'waiting', 3000, 'in the line');
    assert.equal(got.id, p.host.guests[0].id, 'the answer says whose place it is for');
    assert.ok(peer.opened && peer.waits._destroyed, 'and no more once it is open');
    t.diagnostic(`${asks.length} and ${got.codes.length} codes with the stand-in's short descriptions`);
  } finally {
    p.close();
  }
});

test('why no link comes: no relay answers, the relays refuse, nobody answers, no way leads through', async () => {
  const link = linkOf(BASE, { secret: newSecret(), host: publicOf(newKey()) });
  const row = TABLE.standard;
  const closed = await relay();
  closed.close();
  const [shut, slow] = await Promise.all([relay({ refuse: 'invalid: event creation date is too far off' }), relay()]);
  const cases = { offline: closed.url, clock: shut.url, nohost: slow.url };
  const guests = Object.entries(cases).map(([why, url]) => [why, new Guest({ link, name: 'x', row, relays: [url], connect: new Net().connect, store: null })]);
  const p = await party({ net: new Net({ blocked: true }), relays: 1 });
  const blocked = p.make('Dev', { linkMs: 1500 });
  try {
    for (const [, g] of guests) await g.join();
    await blocked.join();
    await until(() => blocked.state === 'linking', 4000, 'the host answered');
    await Promise.all(guests.map(([why, g]) => until(() => g.why === why, 20000, `${why} (${g.state} ${g.why})`)));
    assert.ok(guests.every(([, g]) => g.state === 'finding'), 'and it goes on trying');
    // the host's side of relays that turn it away: they stand open, and are not counted as good
    const away = new Host({ rig: new Rig(setupOf(1)), row, base: BASE, relays: [shut.url, slow.url], connect: new Net().connect });
    await away.start();
    await until(() => away.finding.good === 2, 3000, 'before it says anything both are taken for good');
    await away.relays.say('a'.repeat(32), 'x');
    await until(() => away.finding.no.length, 3000, 'the refusal');
    assert.deepEqual(away.finding, { open: 2, good: 1, of: 2, no: ['invalid'] });
    away.end();
    await until(() => blocked.state === 'ended', 30000, 'no way');
    assert.equal(blocked.why, 'noroute');
    const bad = new Guest({ link: BASE, row });
    await bad.join();
    assert.equal(bad.why, 'invite');
  } finally {
    for (const [, g] of guests) g.leave();
    p.close();
    shut.close();
    slow.close();
  }
});

test("a guest's own rig is the host's desk: what either hand does shows on both, and a refused move is put back", async () => {
  const p = await party({ level: 7 });
  try {
    const { host, rig } = p;
    rig.set('eq:B', 'mid', 0.3);
    const g = await p.join('Meera', { role: 'cohost' });
    const own = farRig(g);
    const stop = mirror(g, own);
    await until(() => own.modules.size === rig.modules.size, 2000, 'the desk');
    const all = (r) => Object.fromEntries([...r.modules.values()].map((m) => [m.id, [m.on, Object.fromEntries(Object.entries(m.controls).filter(([k]) => !DEVICE_CONTROLS.has(k)))]]));
    const same = () => JSON.stringify(all(own)) === JSON.stringify(all(rig));
    await until(same, 2000, 'the same controls');
    rig.set('filter:A', 'filter', 0.2);
    rig.power('drums', false);
    own.set('eq:A', 'cutLow', true);
    own.set('ch:B', 'level', 0.4);
    own.power('fx:1', false);
    await until(() => rig.get('eq:A').controls.cutLow && rig.get('ch:B').controls.level === 0.4 && !rig.get('fx:1').on && same(), 2000, 'both ways');
    own.get('looper').record();
    await until(() => rig.get('looper').layers.length > 2 || rig.get('looper').bars, 2000, "an act is the host's");
    own.set('master', 'level', 0.9);
    await until(() => g.refused.includes('module') && own.get('master').controls.level === rig.get('master').controls.level, 2000, 'put back');
    assert.notEqual(rig.get('master').controls.level, 0.9);
    await until(() => Math.abs(g.beat() - rig.beat) < 0.2, 2000, 'the beat'); // the rig stands still, and the guest counts on until the host's next word
    host.setRole(g.id, 'play', ['pads']);
    await until(() => g.you.role === 'play', 2000, 'another role');
    stop();
  } finally {
    p.close();
  }
});

test('one refused move is put back alone: the moves the host took stay on the guest\'s desk; a cue pad and a loop roll go to the host once, and the roll of a bare click is known to run', async () => {
  const p = await party({ level: 7 });
  try {
    const { host, rig } = p;
    const g = await p.join('Meera', { role: 'play', modules: ['pads', 'eq:A'] });
    const own = farRig(g);
    const stop = mirror(g, own);
    await until(() => own.modules.size === rig.modules.size, 2000, 'the desk');
    own.set('eq:A', 'low', 0.1);
    own.set('pads', 'mode', 'cues');
    await until(() => rig.get('eq:A').controls.low === 0.1 && rig.get('pads').controls.mode === 'cues', 2000, 'the host took both');
    // a cue pad works deck A, which is not theirs
    own.get('pads').press(1);
    await until(() => g.refused.length > 0, 2000, 'the refusal');
    await sleep(250);
    assert.deepEqual(g.refused.splice(0), ['deck'], 'once, and it names the deck');
    assert.deepEqual([own.get('eq:A').controls.low, own.get('pads').controls.mode], [0.1, 'cues'], 'what the host has stays');
    own.set('eq:A', 'mid', 0.2);
    own.set('cross', 'value', 0.9);
    await until(() => own.get('cross').controls.value === rig.get('cross').controls.value, 2000, 'the refused one goes back');
    assert.deepEqual([own.get('eq:A').controls.low, own.get('eq:A').controls.mid], [0.1, 0.2]);

    // now with the deck: one press is one act there
    const done = [];
    const [{ press, lift }, { mark }] = [rig.get('pads'), rig.get('deck:A')];
    Object.assign(rig.get('pads'), { press: (i) => (done.push(`press ${i}`), press(i)), lift: (i) => (done.push(`lift ${i}`), lift(i)) });
    rig.get('deck:A').mark = (i) => (done.push(`mark ${i}`), mark(i));
    host.hand(g.id, 'deck:A');
    await until(() => g.you.modules.length === 3, 2000, 'the deck');
    own.get('pads').press(3);
    await until(() => done.length, 2000, 'the pad');
    await sleep(100);
    assert.deepEqual(done.splice(0), ['press 3', 'mark 3'], 'the pad, and the mark that the pad itself makes');

    // a loop roll of a click that cannot hold a pad: the first starts it, the next one knows that it runs
    const pads = own.get('pads');
    own.set('pads', 'mode', 'roll');
    await until(() => g.decks.find((d) => d.module === 'deck:A')?.playing && rig.get('pads').controls.mode === 'roll', 2000, 'the mode, and the deck plays');
    assert.equal(pads.rolling(2), false);
    pads.press(2);
    assert.equal(pads.rolling(2), true);
    pads.lift(2);
    assert.equal(pads.rolling(2), false);
    pads.press(2);
    host.mute(g.id, true);
    await until(() => !pads.rolling(2), 2000, 'muted: the host has let it go');
    host.mute(g.id, false);
    await until(() => !g.you.muted, 2000, 'heard again');
    pads.press(1);
    own.set('pads', 'mode', 'samples');
    assert.equal(pads.rolling(1), false, 'the mode ends it');
    own.set('pads', 'mode', 'roll');
    pads.press(5); // deck B is not theirs
    await until(() => g.refused.at(-1) === 'deck' && !pads.rolling(5), 2000, 'refused');
    stop();
  } finally {
    p.close();
  }
});

test("a guest's own deck: Sync, Keep key, Match and Play turn there as they do at the host, on and off again, and say what they say on any desk; what the host's deck cannot is told", async () => {
  const p = await party({ level: 7 });
  let frames;
  try {
    const { rig } = p;
    const g = await p.join('Meera', { role: 'cohost' });
    const own = farRig(g);
    frames = setInterval(() => own.step(0.016), 16); // the page's
    mirror(g, own);
    await until(() => own.modules.size === rig.modules.size, 2000, 'the desk');
    const [there, here] = [rig.get('deck:A'), own.get('deck:A')];
    const switches = (m) => ['sync', 'keep', 'match'].map((name) => m.controls[name]);
    const loudness = (value) => (there.deck.track = { ...there.deck.track, analysis: { loudness: value } });
    loudness(-14);
    for (const on of [true, false]) {
      // as the deck's element presses them
      const did = [here.sync(!here.controls.sync), here.keepKey(!here.controls.keep), here.matching(!here.controls.match)];
      assert.deepEqual(switches(here), [on, on, on], 'at once');
      assert.deepEqual([await did[0], did[1], did[2]], [on ? 'Same beat on' : 'Same beat off', true, true]);
      await until(() => `${switches(there)}` === `${[on, on, on]}`, 1000, `the host's deck: ${on}`);
      await sleep(60);
      assert.deepEqual(switches(here), [on, on, on], 'and it stays');
    }
    // with sound, Sync moves the deck's tempo as well: the guest whose hand it was is told
    there.sync = async (on) => (rig.set('deck:A', 'sync', on), rig.set('deck:A', 'tempo', on ? 0.7 : 0.5));
    await here.sync(true);
    await until(() => here.controls.tempo === 0.7, 1000, 'the tempo');
    // a deck that cannot match (no loudness yet) says so
    loudness(null);
    here.matching(true);
    await until(() => !here.controls.match, 1000, 'put back');
    assert.equal(there.controls.match, false);
    // what plays there: the title, and Play starts a deck that stands still
    there.deck.track = { ...there.deck.track, title: 'Night bus' };
    there.play(false);
    rig.dispatchEvent(new CustomEvent('transport', { detail: { id: 'deck:A', playing: false } }));
    await until(() => here.deck.track.title === 'Night bus' && !here.deck.playing, 1000, 'stopped, and named');
    here.play(!here.deck.playing);
    assert.equal(here.deck.playing, true);
    await until(() => there.deck.playing, 1000, 'it plays');
    here.play(!here.deck.playing);
    await until(() => !there.deck.playing, 1000, 'and stops');
    there.deck.track = { ...there.deck.track, loaded: false };
    rig.changed('track', 'deck:A');
    await until(() => here.deck.track.loaded === false, 1000, 'its track is gone');
  } finally {
    clearInterval(frames);
    p.close();
  }
});

test("a guest's own instrument: each of the 26 sounds has the host's surface, also in the key of the deck that leads there; a key by any hand sounds at the host, as hard, until it is let go", async () => {
  const manifest = JSON.parse(readFileSync(new URL('../../node_modules/@chethandvg/web-audio-kit/instruments/instruments.json', import.meta.url), 'utf8'));
  const p = await party({ rig: new Rig(addModule(setupOf(6), 'instrument')) });
  let frames;
  try {
    const { rig } = p;
    const there = rig.get('instrument');
    const g = await p.join('Ravi', { role: 'play', modules: ['instrument', 'synth'] });
    const own = farRig(g);
    frames = setInterval(() => own.step(0.016), 16); // the page's
    mirror(g, own);
    await until(() => own.get('instrument'), 2000, 'the desk');
    const here = own.get('instrument');
    const play = (sound) => {
      const pack = manifest.packs.find((one) => one.id === sound);
      rig.set('instrument', 'sound', sound);
      there.info = madeInfo(sound) ?? infoOf(pack, pack);
    };
    const face = (m) => JSON.stringify(m.surface().cells.map((c) => [c.note, c.off, c.name]));
    const alike = (what) => until(() => (own.step(0.01), here.info?.id === there.info.id && face(here) === face(there) && here.surface().look === there.surface().look), 2000, what);
    for (const sound of Object.keys(SOUNDS)) {
      play(sound);
      await alike(sound);
      assert.ok(here.surface().cells.some((c) => !c.off), `${sound}: a key that plays`);
    }
    assert.deepEqual([here.info.keys, here.info.ring, here.info.release], [there.info.keys, there.info.ring, there.info.release]);
    // Stay in key: the host's deck, whose key the guest's own deck does not have
    const deck = rig.get('deck:A').deck;
    for (const [stay, keyInfo] of [['deck', { name: 'F#m', tonic: 6, minor: true, confidence: 0.9 }], ['deck', null], ['own', null], ['off', null]]) {
      deck.track = { ...deck.track, keyInfo };
      rig.set('instrument', 'stay', stay);
      for (const sound of ['pluck-synth', 'fluid-nylon-guitar', 'organ-synth']) {
        play(sound);
        await until(() => JSON.stringify(here.tuning()) === JSON.stringify(there.tuning()), 1000, `the key in use: ${stay} ${keyInfo?.tonic}`);
        await alike(`${sound}, ${stay}`);
      }
    }
    assert.equal(there.tuning().key, null);
    // the computer's keys and a MIDI keyboard: down and up, held at the host in between
    const keys = (own.keys = new PlayKeys(own, { midi: true }));
    const held = (m) => [...m.notes].filter(([, n]) => n.held).map(([key]) => key);
    for (const [id, note] of [['instrument', 64], ['synth', 16]]) {
      keys.give(id);
      const m = rig.get(id);
      keys.key({ code: 'KeyZ', target: null, preventDefault() {}, timeStamp: 0 });
      await until(() => held(m).length === 1, 1000, `${id}: the key`);
      keys.letGo('key');
      await until(() => held(m).length === 0, 1000, `${id}: let go`);
      keys.message({ type: 'note', channel: 1, number: 64, value: 32 }, 0);
      await until(() => held(m).includes(note), 1000, `${id}: the MIDI key`);
      assert.ok(Math.abs(m.notes.get(note).velocity - (32 / 127) ** 2) < 1e-9, `${id}: as hard as it was struck`);
      keys.message({ type: 'note', channel: 1, number: 64, value: 0 }, 0);
      await until(() => held(m).length === 0, 1000, `${id}: let go`);
    }
    // the same key by two hands: the first that lifts lets nothing of the other's go
    const [one, two] = [here.press(60), here.press(60)];
    here.lift(60, one);
    await sleep(60);
    assert.deepEqual(held(there), [60]);
    here.lift(60, two);
    await until(() => held(there).length === 0, 1000, 'both let go');
  } finally {
    clearInterval(frames);
    p.close();
  }
});

test('a beat long past: refused, and wherever it is counted from, a missed hit lands within one step', () => {
  for (const at of [0.1, 30, 200.7, 5000]) {
    for (const [step, grid] of [[0, MISSED_STEP], [0.25, 0.25], [4, 4]]) {
      const first = at + (step ? 0 : (35 * 124) / 60000);
      for (const beat of [at - 0.3, -1, -1e15, -(2 ** 60), -256 * 2 ** 52, -1e308]) {
        const lands = landing({ sound: null, beat: at, bpm: 124 }, beat, step).beat;
        assert.ok(lands >= first - 1e-6 && lands <= first + grid + 1e-6, `${beat} at ${at}, step ${step}: ${lands}`);
      }
    }
  }
  const rig = new Rig(setupOf(6));
  rig.beat = 200;
  const pressed = [];
  rig.get('pads').press = (pad) => (pressed.push(pad), '');
  const hands = new Hands(rig, { now: () => 0 });
  const take = (beat) => hands.take(rights({ role: 'play', modules: new Map([['pads', null]]) }), { t: 'set', module: 'pads', control: 'press', value: 1, beat });
  assert.deepEqual([take(200 - MOST_BEHIND - 0.01), take(-256 * 2 ** 52), take(-Infinity), take(1e6)], ['late', 'late', 'late', 'later']);
  assert.deepEqual(pressed, []);
  assert.equal(take(199.9), '');
  assert.deepEqual(pressed, [1], 'one only just missed is played');
});

test('a key let go before its press has come to its beat is let go after it, held as long as the hand held it; one that is muted meanwhile never sounds', async () => {
  const rig = new Rig(setupOf(6));
  Object.assign(rig, { beat: 200, bpm: 120 });
  const done = [];
  for (const name of ['press', 'lift']) rig.get('synth')[name] = (key) => done.push([name, key, performance.now()]);
  const hands = new Hands(rig, { now: () => performance.now() });
  const place = rights({ role: 'play', modules: new Map([['synth', null]]) });
  const set = (control, value, beat) => hands.take(place, { t: 'set', module: 'synth', control, value, ...(beat && { beat }) });
  assert.deepEqual([set('press', 5, 200.4), done.length], ['', 0]);
  await sleep(60);
  assert.equal(set('lift', 5), '');
  assert.equal(done.length, 0, 'nothing sounds before the beat');
  await until(() => done.length === 2, 2000, 'both');
  assert.deepEqual(done.map(([name, key]) => [name, key]), [['press', 5], ['lift', 5]]);
  assert.ok(done[1][2] - done[0][2] >= 45, `held for ${done[1][2] - done[0][2]} ms`);
  assert.deepEqual([hands.held.size, hands.waiting.size], [0, 0]);
  set('press', 6, 200.4);
  set('lift', 6);
  place.muted = true;
  hands.check(place);
  await sleep(300);
  assert.equal(done.length, 2);
});

test('the desk\'s beat after the sound stood still: right within a few readings, not only once forty new ones have come', () => {
  let [at, frame] = [1000, 0];
  const sound = { deskBpm: 120, alignFrame: 0, row: TABLE.standard, ctx: { sampleRate: 48000, baseLatency: 0, outputLatency: 0 }, get frameAt() { return { frame, at }; }, engine: { reading: () => ({ frame, position: frame / 24000 }) } };
  const beat = new DeskBeat(/** @type {any} */ ({ sound }), () => at);
  const off = () => { const said = beat.read(); return Math.abs(said.beat + ((at - said.at) * 120) / 60000 - frame / 24000); };
  for (let i = 0; i < 60; i += 1) ((at += 100), (frame += 4800), assert.ok(off() < 0.001));
  at += 20000; // a call: the engine's frames stand still
  const late = [];
  for (let i = 0; i < 10; i += 1) ((at += 100), (frame += 4800), late.push(off()));
  assert.ok(late.slice(3).every((x) => x < 0.001), late.join());
  at += 90; // one late reading of a busy page changes nothing
  frame += 4800;
  assert.ok(Math.abs(off()) < 0.19);
});

test('a hit asked for a beat sounds on the frame of that beat, with the pads\' Snap on or off; a beat that is missed goes to the next step', async (t) => {
  const d = await desk(6);
  try {
    await d.sound.loading;
    d.engine.stop();
    // as on a page: the engine renders as much as the clock says, not faster
    const [from, frame0] = [performance.now(), d.engine.frame];
    d.engine.timer = setInterval(() => d.engine.render(Math.max(0, Math.round(((performance.now() - from) * 48000) / 1000) - (d.engine.frame - frame0))), 3);
    await sleep(100);
    const { rig, sound } = d;
    const hands = new Hands(rig, { now: () => performance.now() });
    const place = rights({ role: 'play', modules: new Map([['pads', null]]) });
    const heard = () => sound.engine.reading(sound.made.get('pads').blocks[0]).position;
    const off = [];
    for (const snap of ['0.25', '1', '0']) {
      rig.set('pads', 'snap', snap);
      await sleep(40);
      for (const ahead of [0.02, 0.3, 1.1, -0.4]) {
        const now = sound.beatOfFrame(sound.now());
        const grid = +snap || MISSED_STEP;
        const beat = snapBeat(now + ahead, grid);
        const { frame } = landing(rig, beat, +snap);
        assert.ok(frame >= sound.now() && (beat < now || frame === sound.beatFrame(beat) || beat - now < 0.1), 'never past');
        const before = heard();
        assert.equal(hands.take(place, { t: 'set', module: 'pads', control: 'press', value: 1, beat }), '');
        await until(() => heard() > before && heard() >= frame - 2, 4000, `the hit (snap ${snap}, ${ahead} beats ahead)`);
        off.push(heard() - frame);
        // whole steps of the grid from the beat that was asked for
        const at = sound.beatOfFrame(heard());
        assert.ok(Math.abs(at / grid - Math.round(at / grid)) * grid < 0.0002, `on the grid: ${at}`);
        await sleep(30);
      }
    }
    assert.equal(hands.take(place, { t: 'set', module: 'pads', control: 'press', value: 1, beat: 1e6 }), 'later');
    t.diagnostic(`frames between the frame said and the one it sounded on: ${off}`);
    assert.ok(off.every((x) => Math.abs(x) <= 1), `${off}`);
  } finally {
    d.close();
  }
});

test('the relay client: an event that two relays bring is taken once; one that is not ours is left', async () => {
  const servers = await Promise.all([relay(), relay()]);
  const [mine, theirs] = [newKey(), newKey()];
  const heard = [];
  const urls = servers.map((s) => s.url);
  const a = new Relays({ key: mine, urls, heard: (e) => heard.push(e.content) });
  const b = new Relays({ key: theirs, urls, heard: () => {} });
  try {
    a.listen(['ab'.repeat(16)]);
    await until(() => a.state.open === 2 && b.state.open === 2, 3000, 'open');
    await sleep(50);
    await b.say('ab'.repeat(16), 'one');
    await b.say('cd'.repeat(16), 'other tag');
    await b.say('ab'.repeat(16), 'two');
    await until(() => heard.length === 2, 3000, 'both');
    await sleep(100);
    assert.deepEqual(heard, ['one', 'two']);
    // the relays end the subscription and stay connected: it is asked for again, and meanwhile they do not count as good
    for (const s of servers) s.shut('error: too much to do');
    await until(() => a.state.good === 0 && a.state.open === 2, 1000, 'not listened to any more');
    await until(() => a.state.good === 2, 3000, 'listened to again');
    await b.say('ab'.repeat(16), 'three');
    await until(() => heard.length === 3, 2000, 'heard');
    for (const s of servers) s.shut('auth-required: sign in');
    await sleep(2500);
    assert.deepEqual(a.state, { open: 2, good: 0, of: 2, no: ['auth-required', 'auth-required'] }, 'one that wants a sign-in is not asked again');
  } finally {
    a.close();
    b.close();
    for (const s of servers) s.close();
  }
});
