// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The lessons (src/lessons/): the table's own form (every text there, every control one of its desk, every kind of the free desk
// taught or waiting), the practice tracks (the tempo and the loudness the analysis reads), the practice desk's store, and every
// lesson walked on the real engine (WebAssembly, in Node). A walk goes step by step: with nothing done for longer than a bar the
// step does not pass; with a wrong hand (the same move on another deck, the slider at its other end, another key) it does not
// pass; with the move Show me makes, done by the rig and with no element or click, it passes. What only a page has (the
// Library's lists, Save and share, the recorder's worker, a controller, a microphone) stands in here as the few values a check
// reads; the browser part "lessons" (tests/browser/lessons.mjs) has the page itself. The lessons about events run a real event: the
// page's own (event/event.js) with the real host and the real guest of src/link/, linked by the lessons' own stand-ins
// (src/lessons/stand-in.js), on an engine that renders in real time, since the two tell each other the beat by the clock.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import init from '@chethandvg/track-analysis/web';
import { analyzeChannels } from '@chethandvg/track-analysis/worker';
import { TABLE, engineLimits } from '../../src/device.js';
import { Packs } from '../../src/instruments.js';
import { LESSONS, NEEDS, WAITS, deskOf, withoutLesson } from '../../src/lessons/table.js';
import { PRACTICE, RATE, makeTrack, practiceFiles } from '../../src/lessons/music.js';
import { NOWHERE, practiceGuest, practiceHost } from '../../src/lessons/stand-in.js';
import { FLOOR, Walk } from '../../src/lessons/walk.js';
import { PageEvent } from '../../src/event/event.js';
import { KINDS, placeSound } from '../../src/free.js';
import { Guest } from '../../src/link/guest.js';
import { inviteOf } from '../../src/link/invite.js';
import { PracticeStore, practiceStorage, practising } from '../../src/practice.js';
import { LOOP_BEATS } from '../../src/rig.js';
import { blocksNeeded } from '../../src/sound.js';
import { MOVES, PARTS, PLACE, pickOf, placeName } from '../../src/space.js';
import { overLimit } from '../../src/free.js';
import { controlWords, typeOf } from '../../src/names.js';
import en from '../../src/text/en.json' with { type: 'json' };
import words from '../../src/text/lessons/en.json' with { type: 'json' };
import { MadeWorker, compile, desk as deskOn, sleep, until } from './node-engine.mjs';

const text = (key) => words[key] ?? en[key];
const steps = LESSONS.flatMap((l) => l.steps.map((step, i) => ({ step, name: `${l.id} ${i + 1}`, lesson: l })));
const moves = (step) => [step.show ?? []].flat();

const wasm = await compile();
const page = new WebAssembly.Instance(wasm.module, {}).exports;
const tracks = PRACTICE.map((track, n) => {
  const x = makeTrack(page, track);
  const channels = [0, 1].map((c) => Float32Array.from({ length: x.length / 2 }, (_, i) => x[2 * i + c]));
  const grid = { bpm: track.bpm, first_beat: 0, bar_beat: 0 };
  const analysis = /** @type {any} */ ({ tempo: { bpm: track.bpm, grid, readings: [{ bpm: track.bpm, num: 1, den: 1, grid }], chosen: -1 }, key: { name: 'Am', tonic: 9, minor: true, confidence: 0.6 }, peaks: new Float32Array(3 * 10 * Math.ceil(channels[0].length / RATE)), pps: 10 });
  return { about: { id: `practice ${n}`, title: `Practice ${n}` }, decoded: { sampleRate: RATE, channels }, analysis };
});

test('the table: every lesson has its place, its name and two to five steps of one or two sentences, and every text is there', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
  for (const path of [1, 2, 3, 4, 5, 6, 7, 0]) assert.ok(LESSONS.some((l) => l.path === path), `no lesson for path ${path}`);
  assert.deepEqual(LESSONS.map((l) => l.path || 8), LESSONS.map((l) => l.path || 8).sort((a, b) => a - b), 'the paths stand in their order');
  for (const l of LESSONS) {
    assert.ok(text(l.name) && l.steps.length >= 2 && l.steps.length <= 5, l.id);
    for (const deck of [...Object.keys(l.tracks ?? {}), ...(l.plays ?? []), ...Object.keys(l.set ?? {})]) assert.ok(deskOf(l).modules.some((m) => m.id === deck), `${l.id}: ${deck} is not on its desk`);
  }
  for (const { step, name } of steps) {
    const said = text(step.say);
    assert.ok(said, `${name}: no text ${step.say}`);
    const sentences = said.split(/[.!?](?=\s|$)/).filter((s) => s.trim()).length;
    assert.ok(sentences >= 1 && sentences <= 2, `${name}: ${sentences} sentences`);
    if (step.needs) assert.match(text(NEEDS[step.needs]), /press Skip/);
    for (const { to } of moves(step)) if (typeof to === 'string' && to.startsWith('lesson.')) assert.ok(text(to), to);
  }
});

test('every control a step names is one of its desk (or of a module an earlier step added), under a name the desk knows', () => {
  for (const l of LESSONS) {
    const here = new Set(deskOf(l).modules.map((m) => m.id));
    for (const step of l.steps) {
      for (const at of [step.at, ...moves(step).map((m) => m.at)]) {
        if (!at || 'on' in at) continue;
        if ('add' in at) here.add(`${at.add}:1`);
        else if ('deck' in at) assert.ok(here.has(at.deck), `${l.id}: ${at.deck}`);
        else {
          assert.ok(here.has(at.module), `${l.id}: ${at.module} is not on its desk`);
          const own = /^(connect|map|open|remove)$/.test(at.part) ? '' : controlWords(typeOf(at.module), at.part, at.cell);
          assert.doesNotMatch(own, /[“”]/, `${l.id}: ${at.module} has no control ${at.part}`); // a name nobody knows is said in quotation marks
        }
      }
    }
  }
});

test('every kind of the free desk has a lesson or waits for one, and none does both; a kind without either is found', () => {
  assert.deepEqual(withoutLesson(typeOf), []);
  const taught = new Set(steps.map(({ step }) => ('module' in step.at ? typeOf(step.at.module) : '')));
  assert.deepEqual(WAITS.filter((kind) => taught.has(kind)), []);
  const all = Object.keys(KINDS);
  assert.deepEqual(withoutLesson((id) => (typeOf(id) === 'looper' ? '' : typeOf(id))), ['looper']);
  assert.ok(all.length >= 17);
});

test('a small device holds every lesson but the one of four decks; the standard one holds all', () => {
  const left = (row) => LESSONS.filter((l) => overLimit(blocksNeeded(deskOf(l)), engineLimits(row, 48000))).map((l) => l.id);
  assert.deepEqual(left(TABLE.standard), []);
  assert.deepEqual(left(TABLE.small), ['four']);
});

test('the practice tracks: the analysis reads the tempo and the beats they were made with, and one loudness; each sounds in all three bands', async () => {
  await init({ module_or_path: readFileSync(new URL('../../node_modules/@chethandvg/track-analysis/pkg/web/track_analysis_wasm_bg.wasm', import.meta.url)) });
  const part = 45 * RATE; // enough for the tempo, the beats and the loudness
  const read = tracks.map(({ decoded }) => analyzeChannels(RATE, decoded.channels.map((c) => c.slice(0, part)), undefined, TABLE.standard.analysisSeconds));
  read.forEach(({ tempo, peaks }, n) => {
    assert.ok(Math.abs(tempo.bpm - PRACTICE[n].bpm) < 0.05, `track ${n}: ${tempo.bpm} bpm`);
    const beat = (tempo.grid.first_beat * PRACTICE[n].bpm) / 60;
    assert.ok(Math.abs(beat - Math.round(beat)) < 0.06, `track ${n}: its beats are ${beat} off`);
    for (const band of [0, 1, 2]) assert.ok(peaks.values.some((v, i) => i % 3 === band && v > 0.02), `track ${n}, band ${band}`);
  });
  assert.ok(Math.abs(read[0].loudness - read[1].loudness) < 1.5, `${read[0].loudness} and ${read[1].loudness} LUFS`);
  const files = practiceFiles(page);
  assert.deepEqual(files.map((f) => f.name), ['Practice one.wav', 'Practice two.wav']);
  assert.ok(files.every((f, n) => f.size === 44 + 4 * tracks[n].decoded.channels[0].length));
});

test("the practice desk's store reads the person's settings, takes nothing else of theirs, and keeps nothing", async () => {
  assert.equal(practising, false);
  const kept = { settings: { prefs: { theme: 'clay' }, 'desk:free': { mine: true } }, tracks: { a: { id: 'a' } } };
  const written = [];
  const request = (result) => { const r = { result }; setTimeout(() => r.onsuccess?.()); return r; };
  const db = { transaction: (store, mode) => { const tx = { objectStore: () => ({ get: (k) => { setTimeout(() => tx.oncomplete()); return { result: kept[store]?.[k] }; }, put: () => written.push(store) }) }; assert.equal(mode, 'readonly'); return tx; } };
  const store = new PracticeStore(/** @type {any} */ ({ open: () => request(db) }));
  assert.deepEqual([await store.get('settings', 'prefs'), await store.get('settings', 'desk:free'), await store.get('tracks', 'a'), await store.all('tracks')], [{ theme: 'clay' }, undefined, undefined, []]);
  await store.put('settings', 'prefs', { theme: 'olive' });
  await store.putAll('tracks', [['b', { id: 'b' }]]);
  assert.deepEqual([await store.get('settings', 'prefs'), await store.keys('tracks')], [{ theme: 'olive' }, ['b']]);
  await store.update('settings', 'prefs', (kept) => ({ ...kept, more: 1 }));
  assert.deepEqual(await store.get('settings', 'prefs'), { theme: 'olive', more: 1 });
  await store.remove('settings', ['prefs']);
  await store.remove('tracks', ['b']);
  assert.deepEqual([await store.get('settings', 'prefs'), await store.all('tracks'), written], [undefined, [], []]);
  practiceStorage.setItem('patchdeck.turn', '1');
  assert.equal(practiceStorage.getItem('patchdeck.turn'), '1');
  practiceStorage.removeItem('patchdeck.turn');
  assert.equal(practiceStorage.getItem('patchdeck.turn'), null);
});

// --- the walks -----------------------------------------------------------------------------------------------------------

/** Longer than a level is taken over (walk.js, BAR), so what was heard before a move is out of it, in seconds of sound. */
const A_BAR = 2.6;

/** A lesson's desk on the real engine, as the page gives it to the walk, with stand-ins for what only a page has. @param {import('../../src/lessons/table.js').Lesson} lesson */
async function practice(lesson) {
  const setup = deskOf(lesson);
  const d = await deskOn(/** @type {any} */ (setup), TABLE.standard, 48000, wasm, new Packs({ store: null }));
  const load = (deck, n) => d.sound.load(/** @type {any} */ (d.rig.get(deck)), tracks[n].decoded, tracks[n].about, tracks[n].analysis);
  for (const [deck, n] of Object.entries(lesson.tracks ?? {})) await load(deck, n);
  for (const deck of lesson.plays ?? []) /** @type {any} */ (d.rig.get(deck)).play(true);
  const state = /** @type {Record<string, any>} */ ({ editing: false });
  /** @type {any} */ (d.rig).delay = { row: { ...TABLE.standard }, open: false, found: null };
  const p = {
    rig: d.rig, sound: d.sound, load, state,
    tracks: { list: new Map([['a', {}], ['b', {}]]), crates: new Map() },
    list: { view: { sort: 'added' }, fits: '' },
    share: { opened: false, called: 'Blend', coded: false },
    recorder: { take: /** @type {any} */ (null), markers: /** @type {any[]} */ ([]) },
    control: { ports: /** @type {any} */ (null), binds: /** @type {any[]} */ ([{}]), mapping: false, last: /** @type {any} */ (null) },
    editing: { editing: () => state.editing },
    row: TABLE.standard, caps: { peers: true, compress: true, decompress: true }, link: () => import('../../src/link/index.js'),
    event: new PageEvent({ rig: d.rig, row: TABLE.standard, caps: { peers: true, compress: true }, base: 'https://example.org/patchdeck/', page: new EventTarget(), load: { link: () => import('../../src/link/index.js'), screen: async () => ({ PdHost: Screen }) } }),
    guest: { guest: /** @type {any} */ (null), over: {} },
    close: () => (over.abort(), p.event.end(), d.close()),
  };
  const over = new AbortController();
  if (lesson.with) {
    inRealTime(d.engine);
    if (lesson.with === 'host') await practiceHost(p, over.signal, ['pads']);
    else await practiceGuest(p, over.signal, { inside: lesson.with === 'inside' });
    if (lesson.with === 'inside') await until(() => p.event.counts.inside === 1, 5000, 'the practice guest is in');
  }
  /** Sound goes by, the walk looked at all the while: whether the step passed. */
  const goes = async (walk, seconds) => {
    const end = d.engine.frame + seconds * 48000;
    while (d.engine.frame < end && !walk.look()) await sleep(4);
    return walk.done;
  };
  return { ...p, goes };
}

/** The engine renders as fast as time goes by, and no faster. */
function inRealTime(engine) {
  engine.stop();
  let at = performance.now();
  engine.timer = setInterval(() => {
    const frames = Math.floor(((performance.now() - at) * engine.sampleRate) / 1000);
    at += (frames * 1000) / engine.sampleRate;
    engine.render(frames);
  }, 10);
}

/** The host's screen, as far as an event and a lesson ask of it; its phones that play along are only their values here (tests/unit/speaker.test.mjs has them). */
class Screen {
  added = [{ speakers: { open: false, sound: null, word: { on: false }, place: 0, list: [{ have: 0 }] } }];
  mount() {}
  unmount() {}
  remove() {}
}
const phonesOf = (p) => p.event.screen.added[0].speakers;
/** Pressed twice, and only then: what the second press does. */
const twice = (name, act) => (p) => (p.state[name] ? act(p) : (p.state[name] = true));

/** What a control outside the rig does in the stand-ins. */
const PLACES = {
  'dj-master pd-delay open': (p) => (p.rig.delay.open = true),
  'dj-master pd-delay 10': (p) => (p.rig.delay.row.outputOffsetMs += 10),
  'dj-master pd-delay none': (p) => (p.rig.delay.row.outputOffsetMs = 0),
  'dj-master pd-delay close': (p) => (p.rig.delay.open = false),
  'pd-host in': (p) => p.event.host.guests.filter((g) => g.state === 'waiting').forEach((g) => p.event.host.letIn(g.id)),
  'pd-host what': (p, to) => (p.state.what = to),
  'pd-host hand': (p) => p.event.host.guests.forEach((g) => p.event.host.hand(g.id, p.state.what, 5)),
  'pd-host take': (p) => p.event.host.guests.forEach((g) => p.event.host.takeBack(g.id, 'pads')),
  'pd-host end': twice('ending', (p) => p.event.end()),
  'pd-speakers toggle': (p) => Object.assign(phonesOf(p), { open: true, list: [{ have: 0 }, { have: 0 }] }),
  'pd-speakers send': (p) => Object.assign(phonesOf(p), { sound: {}, list: [{ have: 1 }, { have: 1 }] }),
  'pd-speakers play': (p) => Object.assign(phonesOf(p), { word: { on: !phonesOf(p).word.on }, place: 2 }),
  'pd-guest who': (p, to) => (p.state.who = text(to)),
  'pd-guest go': (p) => (p.guest.guest = new Guest({ link: '', name: p.state.who, row: p.row, packs: true, .../** @type {any} */ (p.guest.over) })).join(),
  'pd-guest title': (p, to) => (p.state.title = text(to)),
  'pd-guest send': (p) => p.guest.guest.request(p.state.title),
  'pd-guest leave': twice('leaving', (p) => p.guest.guest.leave()),
  'edit ': (p) => (p.state.editing = !p.state.editing),
  'tracks sort': (p, to) => (p.list.view.sort = to),
  'tracks fits': (p, to) => (p.list.fits = to),
  'tracks newCrate': () => {},
  'tracks named': (p, to) => (p.state.named = to),
  'tracks saveCrate': (p) => p.state.named && p.tracks.crates.set(p.state.named, {}),
  'share summary': (p) => (p.share.opened = true),
  'share name': (p, to) => (p.share.called = text(to)),
  'share qr': (p) => (p.share.coded = true),
};
const toggle = (control) => (p, m) => p.rig.set(m.id, control, !m.controls[control]);
/** What each key and grid of a module does, by the rig alone: its kind and its name. */
const KEYS = {
  'deck play': (_p, m) => m.play(),
  'deck cue': (_p, m) => m.cue(),
  'deck sync': (_p, m) => m.sync(),
  'deck clear': (p) => (p.state.clearing = true),
  'deck cues': (p, m, i) => (p.state.clearing ? ((p.state.clearing = false), m.clearMark(i)) : m.mark(i)),
  'deck half': (_p, m) => m.loopScale(0.5), // (a deck without a loop does nothing)
  'deck loop': (_p, m) => m.loopOn(!m.loop?.on),
  'eq cut-low': toggle('cutLow'),
  'eq cut-mid': toggle('cutMid'),
  'channel cue': toggle('cue'),
  'fx engaged': toggle('engaged'),
  'drums play': toggle('play'),
  'drums fill': toggle('fill'),
  'drums mute-0': (p, m) => p.rig.set(m.id, 'mutes', [!m.controls.mutes[0], ...m.controls.mutes.slice(1)]),
  'drums mute-1': (p, m) => p.rig.set(m.id, 'mutes', [m.controls.mutes[0], !m.controls.mutes[1], false, false]),
  'drums steps': (_p, m, i) => m.toggle(Math.floor(i / 16), i % 16),
  'looper record': (_p, m) => m.record(),
  'looper overdub': (_p, m) => m.overdub(),
  'looper undo': (_p, m) => m.undo(),
  'recorder record': (p) => (p.recorder.take = p.recorder.take ? null : {}),
  'recorder marker': (p) => p.recorder.take && p.recorder.markers.push({}),
  'mic open': (p, m) => {
    const on = m.live.state !== 'open';
    m.live.state = on ? 'open' : 'closed';
    p.rig.set(m.id, 'talk', false);
    p.sound.engine.input(p.sound.portOf(m), on ? { sample: (/** @type {number} */ i) => 0.2 * Math.sin((2 * Math.PI * 300 * i) / 48000) } : null).catch(() => {}); // somebody speaks: the music dips behind a voice, not behind the key
  },
  'mic talk': toggle('talk'),
  'line open': (_p, m) => (m.live.state = m.live.state === 'open' ? 'closed' : 'open'),
  'line hear': toggle('hear'),
  'tab open': (_p, m) => (m.live.state = m.live.state === 'open' ? 'closed' : 'open'),
  'tab hear': toggle('hear'),
  'space sounds': (p) => p.rig.load(placeSound(p.rig.current(), 'deck:A', true)),
  'event start': (p) => p.event.start({ event: 'A party', name: 'Asha' }),
  'controller connect': (p) => (p.control.ports = { input: {} }),
  'controller map': (p) => (p.control.mapping = !p.control.mapping),
};
/** What each held key or pad does: gives what lets it go. */
const HELD = {
  'deck faster': (_p, m) => (m.nudge(1), () => m.nudge(0)),
  'pads pads': (_p, m, i) => (m.press(i), () => m.lift(i)),
  'synth keys': (_p, m, i) => (m.press(i), () => m.lift(i)),
  'instrument keys': (_p, m, i) => { const key = m.keyAt(2 * i) ?? m.keyAt(i); m.press(key); return () => m.lift(key); },
};

/** One move, done by the rig: no element, no click. */
async function move(p, walk, at, { press, hold, to }) {
  if ('row' in at) return p.load(at.deck, at.row);
  if ('add' in at) return p.rig.load({ ...p.rig.current(), modules: [...p.rig.current().modules.filter((m) => m.type !== 'master'), { id: 'fx:1', type: 'fx', in: ['deck:A'] }, { id: 'master', type: 'master', in: ['fx:1'] }] });
  if ('on' in at) return PLACES[`${at.on} ${at.part ?? ''}`](p, to);
  const m = p.rig.get(at.module);
  const key = `${m.type} ${at.part}`;
  const value = typeof to === 'function' ? to(walk) : to;
  if (at.part === 'power') return p.rig.power(m.id, !m.on);
  if (at.part === 'remove') return p.rig.remove(m.id);
  if (m.type === 'space' && PARTS.includes(at.part)) return p.rig.set(m.id, placeName('deck:A'), (m.controls[placeName('deck:A')] ?? PLACE).map((v, i) => (PARTS[i] === at.part ? (at.part === 'move' ? pickOf(MOVES, MOVES.indexOf(value)) : value) : v)));
  if (p.guest.guest && at.part === 'pads') return p.guest.guest.act(m.id, 'press', at.cell); // a guest's hand: only its hit goes to the host
  if (at.part === 'jog') return m.deck.seek(value * m.deck.track.beats);
  if (value !== undefined) {
    if (m.type === 'deck' && at.part === 'tempo') p.rig.set(m.id, 'sync', false); // a hand on the fader ends Sync (modules/deck.js)
    return p.rig.set(m.id, at.part, value);
  }
  if (key in HELD) {
    const let_go = HELD[key](p, m, at.cell);
    await p.goes(walk, typeof hold === 'number' ? hold : 0.2);
    if (typeof hold === 'function') for (let k = 0; k < 4000 && !hold(walk); k += 1) await sleep(1);
    return let_go();
  }
  if (/^len\d$/.test(at.part)) return m.loopBeats(LOOP_BEATS[+at.part.slice(3)]);
  assert.ok(press && KEYS[key], `no hand for ${key}`);
  return KEYS[key](p, m, at.cell);
}

/** Another key where a step's own has no twin on another deck and no other end. */
const OTHER = {
  'fx engaged': { module: 'fx:1', part: 'effect', to: 'flanger' },
  'fx effect': { module: 'fx:1', part: 'effect', to: 'flanger' },
  'crossfader curve': null, // it has two values: the other is the one it had
  'pads snap': { module: 'pads', part: 'snap', to: '4' },
  'pads mode': { module: 'pads', part: 'mode', to: 'cues' },
  'drums play': { module: 'drums', part: 'fill', press: true },
  'drums mute-0': { module: 'drums', part: 'mute-1', press: true },
  'drums steps': { module: 'drums', part: 'steps', cell: 1, press: true }, // a step of the row Kick
  'synth keys': { module: 'synth', part: 'octave', to: 1 },
  'looper record': { module: 'looper', part: 'overdub', press: true },
  'instrument stay': { module: 'instrument', part: 'stay', to: 'own' },
  'space sounds': { module: 'space', part: 'ears', to: 'phones' },
  'space move': { module: 'space', part: 'move', to: 'fly' },
  'event start': { module: 'deck:A', part: 'cue', press: true },
  'visuals source': { module: 'visuals', part: 'strength', to: 0.9 },
};

/** The steps that leave the value to the person: any place, any depth, any level does, and any hand on a synced deck's fader ends Sync. */
const ANY = new Set(['lesson.place.pick', 'lesson.sync.off', 'lesson.mic.dip', 'lesson.line.level']);

/** The wrong hands for a step: the same move on another deck's module, the slider at its other end, another key. */
function wrongs(p, walk, step) {
  const out = [];
  for (const own of moves(step)) {
    const at = own.at ?? step.at;
    if (!('module' in at)) continue;
    const twin = at.module.replace(/:([ABC])$/, (_, l) => `:${l === 'B' ? 'A' : 'B'}`);
    if (twin !== at.module && p.rig.get(twin)) out.push([{ ...at, module: twin }, own]);
    const to = typeof own.to === 'function' ? own.to(walk) : own.to;
    if (typeof to === 'number' && at.part !== 'bars' && !ANY.has(step.say)) out.push([at, { to: to >= 0.5 ? 0 : 1 }]);
    const other = OTHER[`${p.rig.get(at.module)?.type} ${at.part}`];
    if (other) out.push([other, other]);
  }
  return out;
}

/** The desk's controls, switches and transport as they stand, and back. */
function standing(p) {
  const was = [...p.rig.modules.values()].map((m) => ({ m, on: m.on, controls: { ...m.controls }, playing: m.deck?.playing }));
  return () => was.forEach(({ m, on, controls, playing }) => {
    p.rig.power(m.id, on);
    for (const [name, value] of Object.entries(controls)) p.rig.set(m.id, name, value);
    if (playing !== undefined && m.deck.playing !== playing) m.play(playing);
  });
}

/** What a person does where a step needs a hardware control, a song or a voice: nothing the rig has a key for. */
const PERSON = {
  'controller map': (p) => (p.control.binds = [{ again: true }]), // the key was mapped before: its new mapping takes the place of the old one
  'controller play': (p) => { p.control.last = { t: 5, bind: 0 }; p.rig.get('deck:A').play(true); },
  'library own': (p) => p.tracks.list.set('c', {}),
  'delay tap': (p) => (p.rig.delay.found = { offset: 40, late: 40, sure: 5 }),
};

globalThis.Worker ??= /** @type {any} */ (MadeWorker);
for (const lesson of LESSONS) {
  test(`the lesson ${lesson.id}: each step waits for its own move, by the rig, and for no other`, async () => {
    const p = await practice(lesson);
    const walk = new Walk(lesson, /** @type {any} */ (p));
    try {
      for (const [i, step] of lesson.steps.entries()) {
        assert.equal(walk.at, i);
        assert.equal(await p.goes(walk, A_BAR), false, `step ${i + 1} passed with nothing done`);
        for (const [at, wrong] of wrongs(p, walk, step)) {
          const back = standing(p);
          await move(p, walk, at, wrong);
          assert.equal(await p.goes(walk, A_BAR), false, `step ${i + 1} passed by ${JSON.stringify([at, wrong])}`);
          back();
          assert.equal(await p.goes(walk, A_BAR), false, `step ${i + 1} passed as ${JSON.stringify(at)} was put back`);
        }
        for (const own of moves(step)) await move(p, walk, own.at ?? step.at, own);
        PERSON[`${lesson.id} ${step.say.split('.')[2]}`]?.(p);
        assert.equal(await p.goes(walk, 8), true, `step ${i + 1} did not pass: ${JSON.stringify(moves(step))}`);
        walk.go(i + 1);
      }
      assert.equal(walk.step, undefined);
      assert.deepEqual([...walk.passed], lesson.steps.map((_, i) => i));
    } finally {
      walk.end();
      p.close();
    }
  });
}

test('a step passed over leaves the desk as if it had been done: no later step is done with nothing done, and each can be done', async (t) => {
  /** Skip, as the panel does it (index.js, #skip): the step's moves are made, unless it is done, the last, or needs what a person may not have. */
  const skip = async (p, walk) => {
    const { step, missed } = walk;
    walk.passing = true;
    for (const own of missed) await move(p, walk, own.at ?? step.at, { ...own, ...(typeof own.hold === 'number' && { hold: 0 }) });
    assert.equal(walk.look(), false, `${walk.lesson.id} ${walk.at + 1}: passed over, it does not count as done`);
    walk.go(walk.at + 1);
  };
  const mine = (p, walk) => moves(walk.step).reduce((before, own) => before.then(() => move(p, walk, own.at ?? walk.step.at, own)), Promise.resolve());
  let walked = 0;
  for (const lesson of LESSONS.filter((l) => l.steps.some((s) => !s.needs))) {
    const last = lesson.steps.length - 1;
    // every step but the last passed over at once: the last is not done by itself, and its own move does it
    const p = await practice(lesson);
    const walk = new Walk(lesson, /** @type {any} */ (p));
    try {
      while (walk.at < last) await skip(p, walk);
      assert.equal(await p.goes(walk, A_BAR), false, `${lesson.id}: its last step is done with nothing done`);
      assert.equal(walk.passed.size, 0);
      if (lesson.steps.slice(0, -1).some((s) => s.needs) || walk.step.needs) continue; // what the step before needs is not there
      await mine(p, walk);
      assert.equal(await p.goes(walk, 8), true, `${lesson.id}: its last step cannot be done`);
      walked += 1;
    } finally {
      walk.end();
      p.close();
    }
  }
  // one step passed over, and the rest done one after the other: those where a later step could not be done before
  for (const [id, over] of [['first', 1], ['sync', 0], ['blend', 0], ['blend', 1], ['cues', 0], ['loops', 0], ['looper', 1], ['four', 0]]) {
    const lesson = /** @type {any} */ (LESSONS.find((l) => l.id === id));
    const p = await practice(lesson);
    const walk = new Walk(lesson, /** @type {any} */ (p));
    try {
      for (const i of lesson.steps.keys()) {
        if (i === over) {
          await skip(p, walk);
          continue;
        }
        assert.equal(await p.goes(walk, A_BAR), false, `${id}: step ${i + 1} passed with nothing done`); // a person takes a moment
        await mine(p, walk);
        assert.equal(await p.goes(walk, 10), true, `${id}: step ${i + 1} cannot be done once step ${over + 1} was passed over`);
        walk.go(i + 1);
      }
      assert.equal(walk.passed.size, lesson.steps.length - 1);
    } finally {
      walk.end();
      p.close();
    }
  }
  // a step that ends with the desk at rest again is not done where nothing before it ever was (a move that could not be made)
  for (const [id, step] of [['first', 4], ['curve', 3], ['filter', 3], ['sync', 3], ['cues', 4], ['effects', 4], ['looper', 4]]) {
    const lesson = /** @type {any} */ (LESSONS.find((l) => l.id === id));
    const p = await practice({ ...lesson, ...(id === 'first' && { tracks: { 'deck:A': 0 } }) });
    const walk = new Walk(lesson, /** @type {any} */ (p));
    try {
      walk.go(step - 1);
      assert.equal(await p.goes(walk, 1), false, `${id}: step ${step} is done on a desk at rest`);
    } finally {
      walk.end();
      p.close();
    }
  }
  t.diagnostic(`${walked} lessons done at their last step with all before it passed over`);
});

test('under a locked highest level, the first one offered, the first lesson\'s first step waits for a hand too, and Show me and a hand both pass it', async () => {
  const lesson = LESSONS.find((l) => l.id === 'first');
  for (const to of [undefined, 0.08]) {
    const p = await practice(lesson);
    p.rig.most = 0.125;
    const walk = new Walk(lesson, /** @type {any} */ (p));
    try {
      assert.equal(await p.goes(walk, A_BAR), false, 'the lock holds the level low, and nobody turned it');
      const [own] = moves(walk.step);
      await move(p, walk, walk.step.at, to === undefined ? own : { to });
      assert.ok(p.rig.get('master').controls.level < 0.125, 'the fader moves');
      assert.equal(await p.goes(walk, 8), true);
    } finally {
      walk.end();
      p.close();
    }
  }
});

test('the basses in the wrong order: B brought in with its bass while A has its own passes no step, and A\'s bass taken out later does not make up for it', async () => {
  const lesson = /** @type {any} */ (LESSONS.find((l) => l.id === 'bass'));
  const p = await practice(lesson);
  const walk = new Walk(lesson, /** @type {any} */ (p));
  try {
    p.rig.set('ch:B', 'level', 1);
    assert.equal(await p.goes(walk, A_BAR), false, 'step 1: B is heard, its bass not cut');
    walk.go(1); // step 1 passed over
    assert.equal(await p.goes(walk, A_BAR), false, 'step 2: B is up with its bass');
    p.rig.set('eq:A', 'cutLow', true);
    assert.equal(await p.goes(walk, A_BAR), false, "step 2: A's bass is out, B's is in");
    p.rig.set('eq:A', 'cutLow', false);
    p.rig.set('eq:B', 'cutLow', true);
    assert.equal(await p.goes(walk, 8), true, 'step 2 once B plays without its bass over A with its own');
  } finally {
    walk.end();
    p.close();
  }
});

test('a walk goes back to a step that was done and finds it done, forgets what happened before a step began, and lets a track that ends begin again', async () => {
  const lesson = /** @type {any} */ (LESSONS.find((l) => l.id === 'place'));
  const p = await practice(lesson);
  const walk = new Walk(lesson, /** @type {any} */ (p));
  const said = [];
  for (const type of ['step', 'done']) walk.addEventListener(type, () => said.push(`${type} ${walk.at}`));
  try {
    const a = /** @type {any} */ (p.rig.get('deck:A'));
    a.deck.seek(a.deck.track.beats - 4);
    walk.go(0); // a tap near the end, before the step began: not this step's
    // the deck leaves readings out for 150 ms after a jump (sound.js, follow), in which this engine, faster than the clock, may be long past the end
    await until(() => (walk.look(), a.deck.playing && a.deck.beat < 60), 5000, 'the track to go on from its start');
    await p.goes(walk, A_BAR);
    assert.equal(walk.done, false, 'neither the tap before the step nor the track that began again counts');
    assert.ok(a.deck.playing && a.deck.beat < 60, `the track goes on from its start: beat ${a.deck.beat}`);
    await sleep(200); // the deck takes readings again after the jump (sound.js, follow)
    a.deck.seek(a.deck.track.beats / 2);
    assert.equal(await p.goes(walk, 5), true);
    walk.go(1);
    walk.go(0);
    assert.equal(walk.done, true);
    assert.deepEqual(said, ['step 0', 'done 0', 'step 1', 'step 0']);
    assert.ok(walk.level('deck:A') > FLOOR && walk.level('nobody') === -Infinity);
  } finally {
    walk.end();
    p.close();
  }
});

test('the way back to a cue point: a tap on the bar elsewhere does not pass for it, the cue point does', async () => {
  const lesson = /** @type {any} */ (LESSONS.find((l) => l.id === 'cues'));
  const p = await practice(lesson);
  inRealTime(p.sound.engine); // a deck follows its engine's place, which it cannot where that runs ahead of time
  const walk = new Walk(lesson, /** @type {any} */ (p));
  try {
    const a = /** @type {any} */ (p.rig.get('deck:A'));
    await p.goes(walk, 0.5);
    a.mark(0);
    await p.goes(walk, 1);
    walk.go(2);
    a.deck.seek(100);
    assert.equal(await p.goes(walk, 1), false);
    assert.ok(Math.abs(walk.landed('deck:A') - (100 * 60) / PRACTICE[0].bpm) < 0.2, `the tap led to ${walk.landed('deck:A')} s`);
    a.mark(0);
    assert.equal(await p.goes(walk, 1), true);
  } finally {
    walk.end();
    p.close();
  }
});

test('the practice event asks no server, however it is started; a guest that is turned away comes again; one with the pads plays on the beat, and stops when they are taken back', async () => {
  const had = globalThis.WebSocket;
  const asked = [];
  globalThis.WebSocket = /** @type {any} */ (class { constructor(url) { asked.push(url); } });
  const p = await practice(/** @type {any} */ (LESSONS.find((l) => l.id === 'event')));
  try {
    await p.event.start({ event: 'A party', name: 'Asha' }); // Start event, not Without internet
    const { host } = p.event;
    const waits = () => host.guests.find((g) => g.state === 'waiting');
    await until(waits, 6000, 'the guest at the door');
    assert.deepEqual([host.finding, asked, waits().name], [null, [], words['lesson.event.guest']]);
    const first = host.link;
    p.event.remove(waits().id);
    assert.equal(host.guests.length, 0);
    await until(waits, 6000, 'the guest again');
    assert.notEqual(host.link, first, 'it came by the new invite');
    const { id } = waits();
    host.letIn(id);
    host.hand(id, 'pads', 5);
    const hits = [];
    host.addEventListener('played', (/** @type {any} */ { detail }) => detail.control === 'press' && hits.push(p.sound.beatOfFrame(p.sound.now())));
    await until(() => hits.length >= 3, 8000, 'three hits');
    const gap = hits.slice(1).map((b, i) => b - hits[i]);
    assert.ok(gap.every((g) => Math.abs(g - 2) < 0.6), `a hit every second beat, a moment before it: ${gap}`);
    host.takeBack(id, 'pads');
    const n = hits.length;
    await sleep(2500);
    assert.equal(hits.length, n, 'no hit after the pads were taken back');
  } finally {
    p.close();
    globalThis.WebSocket = had;
  }
});

test('the invite that opens a practice page as a guest\'s is a whole one', () => {
  assert.ok(inviteOf(`https://example.org/${NOWHERE}`));
});
