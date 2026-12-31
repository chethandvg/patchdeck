// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The visitor mode's rules (src/visitors.js), in Node: what visitors may be given; the desk's start and the way back to it, on the
// real engine with tracks that play (every control, switch, place, cue point and loop as at the start, and no click on the way);
// what ends as the mode begins (live inputs, a pad's take) and what visitors never reach or keep; the time without a hand; the code and
// the key combination that lead out, and Back, which stays on the page; and an event with nobody at the host's screen, with the
// real host and guests of src/link/ through a relay of the tests' own, whose invite changes by itself, where nobody asks for a track,
// and which leaves an event of the owner's own as it was.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANALYSIS_FORM, Analyses, keepMarks } from '../../src/analysis.js';
import { TABLE, keepVisitors, keptVisitors, wholeScreen } from '../../src/device.js';
import { addModule, freeOf } from '../../src/free.js';
import { Inputs } from '../../src/inputs.js';
import { Guest } from '../../src/link/guest.js';
import { Host } from '../../src/link/host.js';
import { OwnTake } from '../../src/own-take.js';
import { PlayKeys } from '../../src/play-keys.js';
import { Rig } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { DIGITS, INVITE_MS, Idle, Lock, Usher, WAIT_MS, backTo, holdPage, leadsOut, newCode, offered, openInputs, readyFor, settle, startOf } from '../../src/visitors.js';
import { relay } from '../relay.mjs';
import { memoryStore } from './memory-store.mjs';
import { across, desk, sleep, tone, until } from './node-engine.mjs';
import { Net } from './stand-in-peer.mjs';

/** What a visitor can change of a desk, as text. */
const stateOf = (rig) => JSON.stringify([...rig.modules.values()].map((m) => [m.id, m.on, m.controls]));

test('visitors are offered only what a guest of an event may work: never the recorder, the controller or a live input; the master not from the start', () => {
  for (const { level } of LEVELS) {
    const list = offered(new Rig(setupOf(level)));
    assert.ok(!list.some(({ id }) => /^(recorder|controller|mic|line|event)/.test(id)), `level ${level}: ${list.map((x) => x.id)}`);
    assert.deepEqual(list.filter((x) => !x.first).map((x) => x.id), ['master']);
    assert.ok(list.length >= 2);
  }
});

test('back to the start, on the real engine: every control, switch, place, cue point and loop as it was, the players let go, a playing deck plays on from its place, and nothing clicks', async () => {
  const d = await desk(6);
  try {
    await engineBack(d);
  } finally {
    d.close(); // an engine left running renders on, and its samples fill the memory
  }
});

/** The test above, on the desk `d`. */
async function engineBack(d) {
  const { rig, sound, engine } = d;
  const [a, b] = ['deck:A', 'deck:B'].map((id) => rig.get(id));
  await sound.load(a, tone(443, 60, 0.3), { id: 'a', title: 'A' });
  await sound.load(b, tone(587, 60, 0.3), { id: 'b', title: 'B' });
  const kept = [];
  rig.addEventListener('cues', (e) => kept.push(e.detail));
  a.deck.seek(5);
  a.mark(0);
  a.play(true);
  rig.set('eq:B', 'mid', 0.7);
  rig.power('fx:1', false);
  await until(() => a.deck.beat > 6, 4000, 'deck A plays');
  const start = startOf(rig);
  const was = stateOf(rig);
  assert.deepEqual(JSON.parse(JSON.stringify(start)), start, 'the start is plain data');
  assert.ok(start.decks['deck:A'].playing && !start.decks['deck:B'].playing);

  // a visitor's hands on everything
  a.deck.seek(30);
  a.mark(3);
  a.clearMark(0);
  b.play(true);
  rig.set('ch:A', 'level', 0.4);
  rig.set('eq:A', 'cutLow', true);
  rig.set('cross', 'value', 0.4);
  rig.power('fx:1', true);
  rig.power('synth', false);
  await sleep(300);
  assert.notEqual(stateOf(rig), was);
  let missing = null;
  const [m] = await across(engine, async () => {
    missing = backTo(rig, start);
    await sleep(60);
  });
  assert.deepEqual(missing, []);
  assert.equal(stateOf(rig), was);
  // steady tones alone: a drum's hit in the window is a step of its own, and raises the bound a click is measured against
  assert.ok(m.step <= 1, `a click on the way back: ${JSON.stringify(m)}`);
  assert.ok(a.deck.playing && !b.deck.playing);
  assert.ok(a.deck.time > start.decks['deck:A'].at - 0.05 && a.deck.time < start.decks['deck:A'].at + 3, `${a.deck.time} for ${start.decks['deck:A'].at}`);
  assert.deepEqual(a.cues, start.decks['deck:A'].cues);
  assert.equal(kept.at(-1).cues[0], null, 'the way back tells nobody of cue points: the owner\'s were never let go of (keepMarks)');
  // the drum machine a visitor started stops, with its pattern as it was
  rig.set('drums', 'play', true);
  rig.set('drums', 'pattern', '2');
  await sleep(100);
  backTo(rig, start);
  assert.equal(stateOf(rig), was);

  // another track, and none: the page is told which deck to load; a deck that was empty at the start is empty again
  await sound.load(a, tone(300, 20, 0.3), { id: 'c', title: 'C' });
  assert.deepEqual(backTo(rig, start), ['deck:A']);
  await sound.load(a, tone(443, 60, 0.3), { id: 'a', title: 'A' });
  settle(rig, 'deck:A', start.decks['deck:A']);
  assert.ok(a.deck.playing && Math.abs(a.deck.time - start.decks['deck:A'].at) < 0.5);
  const bare = { ...start, decks: { ...start.decks, 'deck:B': { ...start.decks['deck:B'], track: null } } };
  backTo(rig, bare);
  assert.equal(b.deck.track.loaded, false);
}

test('back to the start on the demo desk of level 7 and on a free desk: a loop that was on is on, layers a visitor recorded go, those there were stay', () => {
  for (const setup of [setupOf(7), freeOf(setupOf(7))]) {
    const rig = new Rig(setup);
    const a = rig.get('deck:A');
    a.loopBeats(4);
    const at = a.deck.beat;
    const looper = rig.get('looper');
    const start = startOf(rig);
    assert.equal(start.layers.looper, 2);
    a.loopOn(false);
    a.deck.seek(200);
    looper.overdub();
    assert.equal(looper.layers.length, 3);
    backTo(rig, start);
    assert.deepEqual([looper.layers.length, a.loop?.on, a.loop?.beats], [2, true, 4]);
    assert.ok(Math.abs(a.deck.beat - at) < 1e-6, `${a.deck.beat} for ${at}`);
    looper.undo();
    looper.undo();
    backTo(rig, start);
    assert.equal(looper.layers.length, 0, 'what a visitor cleared of the start cannot come back');
  }
});

test('as the mode begins what reaches the device ends: an open microphone closes, with Talk off in the start and after every way back, and a pad\'s take is thrown away', async () => {
  const rig = new Rig(addModule(addModule(freeOf(setupOf(6)), 'mic'), 'line'), { makeDeck: () => ({ track: { loaded: false }, playing: false, beat: 0 }) });
  const stopped = [];
  const inputs = (rig.inputs = new Inputs({
    rig, ctx: /** @type {any} */ ({ baseLatency: 0, outputLatency: 0 }), row: TABLE.standard, say: () => {},
    start: async () => ({ follow: async () => {}, portOf: () => 0, engine: { input: async () => {} } }),
    open: /** @type {any} */ (async (_ctx, kind) => ({ source: {}, stream: { getAudioTracks: () => [new EventTarget()] }, applied: {}, stop: () => stopped.push(kind) })),
    find: async () => [], session: () => 'absent', store: null, g: new EventTarget(),
  }));
  const own = (rig.own = new OwnTake({
    rig, ctx: /** @type {any} */ ({ sampleRate: 48000 }), row: TABLE.standard, say: () => {}, start: async () => ({ wasm: {} }), put: async () => true,
    open: /** @type {any} */ (async () => ({ track: new EventTarget(), stop: async () => (stopped.push('take'), { x: new Float32Array(0), rate: 48000, first: 0 }) })),
    g: Object.assign(new EventTarget(), { setTimeout: () => 0 }),
  }));
  const line = [...rig.modules.values()].find((m) => m.type === 'line').id;
  await inputs.open('mic');
  await inputs.open(line);
  rig.set('mic', 'talk', true);
  rig.set(line, 'hear', true);
  await own.record('pads');
  assert.deepEqual([openInputs(rig).sort(), own.state], [[line, 'mic'], 'recording'], 'the dialog names what is open');
  const start = readyFor(rig);
  await sleep(5);
  assert.deepEqual([openInputs(rig), inputs.active, own.state, stopped.sort()], [[], false, 'idle', ['line', 'take', 'voice']]);
  rig.visitors = ['pads'];
  backTo(rig, start);
  assert.deepEqual([rig.get('mic').controls.talk, rig.get(line).controls.hear], [false, false]);
});

test('while visitors work the desk, the pads work only the decks they may, the computer\'s keys only such a module, and nothing they mark or choose is kept with a track', async () => {
  const rig = new Rig(setupOf(6));
  const keys = new PlayKeys(rig);
  const [a, b] = ['deck:A', 'deck:B'].map((id) => rig.get(id));
  for (const m of [a, b]) Object.assign(m.deck.track, { seed: null, id: m.id }); // as a track of the Library names itself
  const store = { ...memoryStore(), keys: async () => ['deck:A'] };
  await store.put('analysis', 'deck:A', { form: ANALYSIS_FORM, tempo: { bpm: 100, grid: {}, readings: [100, 200].map((bpm) => ({ bpm, num: bpm / 100, den: 1, grid: {} })), chosen: -1 } });
  const analyses = new Analyses(/** @type {any} */ (store), /** @type {any} */ ({ able: false }));
  await analyses.open();
  const page = new EventTarget();
  keepMarks({ rig, desk: page, analyses });
  const choose = (index) => page.dispatchEvent(new CustomEvent('pd-tempo', { detail: { track: 'deck:A', index } }));
  const chosen = async () => (await store.get('analysis', 'deck:A')).tempo.chosen;
  const pads = rig.get('pads');
  rig.set('pads', 'mode', 'cues');
  a.deck.seek(4);
  a.mark(1);
  choose(1);
  await sleep(5);
  const kept = await store.get('cues', 'deck:A');
  assert.deepEqual([kept[1] !== null, await chosen()], [true, 1], 'the owner\'s are kept');

  rig.visitors = ['deck:A', 'pads'];
  rig.changed('visitors');
  assert.deepEqual([rig.may('deck:A'), rig.may('deck:B'), keys.id], [true, false, '']);
  assert.match(pads.press(4), /has no deck/, 'pad 5 is deck B\'s first cue point');
  assert.deepEqual(b.cues.filter((c) => c !== null), []);
  a.deck.seek(8);
  assert.doesNotMatch(pads.press(0), /has no deck/);
  a.clearMark(1);
  assert.ok(a.cues[0] !== null && a.cues[1] === null, 'on the deck a visitor\'s marks are there');
  choose(0);
  await sleep(5);
  assert.deepEqual([await store.get('cues', 'deck:A'), await chosen()], [kept, 1], 'the owner\'s stay as they were');

  rig.visitors = null;
  rig.changed('visitors');
  assert.deepEqual([rig.may('deck:B'), keys.id], [true, 'synth']);
  pads.press(4);
  assert.ok(b.cues[0] !== null);
});

test('Back stays on the page while the mode is on, by whatever hand, also after the page was loaded again; afterwards it goes where it goes', () => {
  /** A tab's history as a browser keeps it: its entries, the one it stands on; a step tells the page. */
  const tab = () => {
    const page = new EventTarget();
    const h = { entries: [{ page: 'before' }, null], at: 1, get state() { return h.entries[h.at]; }, pushState: (state) => void (h.entries.splice(h.at + 1, Infinity, state), (h.at += 1)), go: (by) => { if (!(h.at + by in h.entries)) return; h.at += by; page.dispatchEvent(new Event('popstate')); } };
    return Object.assign(page, { history: h });
  };
  const g = tab();
  const mode = new AbortController();
  holdPage(mode.signal, g);
  assert.deepEqual([g.history.entries.length, g.history.at], [3, 2]);
  for (let i = 0; i < 5; i += 1) g.history.go(-1);
  assert.deepEqual([g.history.entries.length, g.history.at], [3, 2], 'five times Back, and no entry more');
  const key = (type, more) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { altKey: false, metaKey: false, ...more });
    g.dispatchEvent(e);
    return e.defaultPrevented;
  };
  assert.deepEqual([key('keydown', { key: 'BrowserBack' }), key('keydown', { key: 'ArrowLeft', altKey: true }), key('mouseup', { button: 3 })], [true, true, true]);
  assert.deepEqual([key('keydown', { key: 'ArrowLeft' }), key('keydown', { key: 'x', altKey: true }), key('mouseup', { button: 0 })], [false, false, false]);
  // the page is loaded again in the mode: the tab stands on the same entry
  mode.abort();
  const again = new AbortController();
  holdPage(again.signal, g);
  assert.equal(g.history.entries.length, 3);
  g.history.go(-1);
  assert.equal(g.history.at, 2);
  again.abort();
  g.history.go(-1);
  assert.deepEqual([g.history.at, key('keydown', { key: 'BrowserBack' })], [1, false], 'the owner\'s Back is the owner\'s');
});

test('the time without a hand: once after a hand, not again until the next one', () => {
  let now = 0;
  const idle = new Idle(60000, () => now);
  assert.equal(idle.due(), false);
  now = 1e6;
  assert.equal(idle.due(), false, 'nobody was there: nothing to go back from');
  idle.hand();
  now += 59999;
  assert.equal(idle.due(), false);
  idle.hand();
  now += 59999;
  assert.equal(idle.due(), false, 'a hand begins the time anew');
  now += 1;
  assert.deepEqual([idle.due(), idle.due()], [true, false]);
});

test('the way out: a code of four digits, a wait after three wrong ones, and one key combination', () => {
  let now = 0;
  const lock = new Lock('0042', () => now);
  assert.deepEqual([lock.try('1111'), lock.try('2222'), lock.try('3333'), lock.waits, lock.try('0042')], ['wrong', 'wrong', 'wait', WAIT_MS / 1000, 'wait']);
  now = WAIT_MS;
  assert.deepEqual([lock.waits, lock.try('4444'), lock.try('0042')], [0, 'wrong', 'open']);
  const codes = Array.from({ length: 200 }, () => newCode());
  assert.ok(codes.every((c) => new RegExp(`^\\d{${DIGITS}}$`).test(c)) && new Set(codes).size > 150);
  assert.equal(newCode((n) => ((n[0] = 7), n)), '0007');
  const key = { ctrlKey: true, altKey: true, shiftKey: true, code: 'KeyX' };
  assert.ok(leadsOut(key) && !leadsOut({ ...key, shiftKey: false }) && !leadsOut({ ...key, code: 'Escape' }));
});

test('what the mode was begun with is kept on the device until it is left; the whole screen is asked for only where a page may have it', async () => {
  const kept = new Map();
  const store = /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) });
  assert.equal(keptVisitors(store), null);
  keepVisitors({ code: '0042', minutes: 3 }, store);
  assert.deepEqual(keptVisitors(store), { code: '0042', minutes: 3 });
  keepVisitors(null, store);
  assert.deepEqual([keptVisitors(store), kept.size], [null, 0]);
  const asked = [];
  const doc = { fullscreenEnabled: true, fullscreenElement: null, documentElement: { requestFullscreen: async () => (asked.push('full'), (doc.fullscreenElement = doc.documentElement)) }, exitFullscreen: async () => (asked.push('window'), (doc.fullscreenElement = null)) };
  const nav = { keyboard: { lock: async (keys) => asked.push(keys.join()), unlock: () => asked.push('free') } };
  assert.equal(await wholeScreen(true, doc, nav), true);
  assert.equal(await wholeScreen(true, doc, {}), true, 'a browser without the keyboard lock');
  assert.equal(await wholeScreen(false, doc, nav), true);
  assert.deepEqual(asked, ['full', 'Escape', 'free', 'window']);
  assert.equal(await wholeScreen(true, { fullscreenEnabled: false }, nav), false);
  assert.equal(await wholeScreen(true, { ...doc, fullscreenElement: null, documentElement: { requestFullscreen: () => Promise.reject(new Error('no press')) } }, nav), false);
});

test('the turns are shared: with one to five phones more than there are modules, and turns that end together, nobody has two turns more than another; one who comes late does not have the desk alone to catch up', () => {
  for (const extra of [1, 2, 5]) {
    let now = 0;
    const had = new Map();
    const host = {
      guests: [],
      letIn: (id) => (host.guests.find((g) => g.id === id).state = 'in'),
      renew: () => {},
      takeRequests: () => {},
      hand: (id, module, minutes) => {
        host.guests.find((g) => g.id === id).modules.push({ id: module, until: now + minutes * 60000 });
        had.set(id, (had.get(id) ?? 0) + 1);
      },
    };
    const usher = new Usher({ host, modules: () => ['a', 'b'], minutes: 1, now: () => now });
    const come = (id) => host.guests.push({ id, state: 'waiting', since: now, modules: [] });
    for (let i = 0; i < 2 + extra; i += 1) come(`g${i}`);
    const run = (turns) => {
      for (const end = now + turns * 60000; now < end; now += 1000) {
        for (const g of host.guests) {
          if (!g.modules.length || g.modules[0].until > now) continue;
          g.modules = []; // as the host ends a turn: one at a time, each with its change
          usher.look();
        }
        usher.look();
      }
    };
    run(40);
    const each = [...had.values()];
    assert.ok(Math.max(...each) - Math.min(...each) <= 1, `${2 + extra} phones: ${each}`);
    come('late');
    run(12);
    assert.ok(had.get('late') >= 1 && had.get('late') <= Math.ceil((12 * 2) / (3 + extra)) + 1, `late had ${had.get('late')} of 24`);
  }
});

test('the invite of the mode is a new one every few minutes: the one before it still leads in until the next, an older one nowhere; who is in stays', async () => {
  const server = await relay();
  const net = new Net();
  let now = 0;
  const host = new Host({ rig: new Rig(setupOf(6)), row: TABLE.standard, base: 'https://example.org/patchdeck/', event: 'Play along', name: 'Patchdeck', relays: [server.url], connect: net.connect, packs: true, mix: () => null });
  await host.start();
  const usher = new Usher({ host, modules: () => ['pads'], minutes: 1, now: () => now });
  host.addEventListener('change', () => usher.look());
  const guests = [];
  const join = async (link, name) => {
    const g = new Guest({ link, name, row: TABLE.standard, relays: [server.url], connect: net.connect, packs: true, store: null });
    guests.push(g);
    await g.join();
    return g;
  };
  try {
    const links = [host.link];
    now = INVITE_MS - 1;
    usher.look();
    assert.equal(host.link, links[0]);
    for (const at of [INVITE_MS, 2 * INVITE_MS]) {
      const doors = host.doors;
      now = at;
      usher.look();
      links.push(host.link);
      await until(() => host.doors !== doors, 2000, 'the host to listen under the new invite');
      if (at > INVITE_MS) break;
      const first = await join(links[0], 'Asha'); // scanned just before the code changed
      await until(() => first.state === 'in', 5000, 'the one with the invite before it');
    }
    assert.equal(new Set(links).size, 3);
    const late = await join(links[0], 'From a picture');
    const now3 = await join(links[2], 'Bala');
    await until(() => now3.state === 'in', 5000, 'the one with the invite of now');
    assert.equal(late.state, 'finding');
    assert.deepEqual(host.guests.map((g) => [g.name, g.state]), [['Asha', 'in'], ['Bala', 'in']]);
    // an owner who takes somebody out: every invite there was leads nowhere
    await host.renew();
    assert.equal(host.doors.size, 3, 'the new invite and the two who are in');
  } finally {
    for (const g of guests) g.leave();
    host.end();
    server.close();
  }
});

test('visitors who joined the owner\'s own event are out of it as the mode ends, what the owner\'s guests were lent is taken back, and no invite of the mode leads in; meanwhile nobody asks for a track, whose list nobody would see', async () => {
  const server = await relay();
  const net = new Net();
  const host = new Host({ rig: new Rig(setupOf(6)), row: TABLE.standard, base: 'https://example.org/patchdeck/', event: 'Anna\'s 40th', name: 'Asha', relays: [server.url], connect: net.connect, packs: true, mix: () => null });
  await host.start();
  const guests = [];
  const join = async (name) => {
    const g = new Guest({ link: host.link, name, row: TABLE.standard, relays: [server.url], connect: net.connect, packs: true, store: null });
    guests.push(g);
    await g.join();
    return g;
  };
  const place = (name) => host.guests.find((g) => g.name === name);
  try {
    // the owner's event: one guest listens, one plays the synth for good
    const friends = [];
    for (const name of ['Dev', 'Esha']) {
      friends.push(await join(name));
      await until(() => place(name)?.state === 'waiting', 5000, `${name} waits`);
      host.letIn(place(name).id);
    }
    host.hand(place('Esha').id, 'synth');
    friends[0].request('Something slow');
    await until(() => host.requests.length === 1, 2000, 'the request');
    const usher = new Usher({ host, modules: () => ['pads', 'drums'], minutes: 5 });
    host.addEventListener('change', () => usher.look());
    usher.look();
    const stranger = await join('Stranger');
    await until(() => stranger.state === 'in' && place('Stranger').modules.length === 1, 5000, 'the visitor is let in');
    assert.deepEqual(place('Dev').modules.map((m) => m.id), ['pads'], 'the owner\'s guest who only listened has a turn too');
    await until(() => !friends[0].takesRequests && !stranger.takesRequests, 2000, 'the guests\' pages show no key for a request');
    assert.deepEqual([friends[0].requests, stranger.requests], [[], []]);
    stranger.request('A rude word');
    stranger.vote(host.requests[0].id, 1);
    await sleep(100);
    assert.deepEqual(host.requests.map((r) => [r.title, r.votes]), [['Something slow', 1]]);
    const link = host.link;
    usher.end();
    assert.deepEqual(host.guests.map((g) => [g.name, g.role, g.modules.map((m) => m.id).join()]), [['Dev', 'listen', ''], ['Esha', 'play', 'synth']]);
    assert.ok(host.link !== link && host.before === null, 'the code that hung there leads nowhere');
    await until(() => stranger.state === 'out' || stranger.why === 'removed', 2000, 'the visitor\'s own page is told');
    await until(() => friends[1].requests.length === 1 && friends[1].takesRequests, 2000, 'the list is there again');
    // and somebody who comes from now on waits for the owner
    await join('Farah');
    await until(() => place('Farah')?.state === 'waiting', 5000, 'the next one waits');
    await sleep(50);
    assert.equal(place('Farah').state, 'waiting');
  } finally {
    for (const g of guests) g.leave();
    host.end();
    server.close();
  }
});

test('an event with nobody at the host\'s screen: who scans is let in, each phone gets one module for its time, the next in line then, and with nobody waiting a turn goes on', async () => {
  const server = await relay();
  const net = new Net();
  const rig = new Rig(setupOf(6));
  const host = new Host({ rig, row: TABLE.standard, base: 'https://example.org/patchdeck/', event: 'Play along', name: 'Patchdeck', relays: [server.url], connect: net.connect, packs: true, mix: () => null });
  await host.start();
  const guests = [];
  const minutes = 0.02; // 1.2 s a turn
  const usher = new Usher({ host, modules: () => ['pads', 'drums'], minutes });
  host.addEventListener('change', () => usher.look());
  const timer = setInterval(() => usher.look(), 100);
  const join = async (name) => {
    const g = new Guest({ link: host.link, name, row: TABLE.standard, relays: [server.url], connect: net.connect, packs: true, store: null });
    guests.push(g);
    await g.join();
    await until(() => g.state === 'in', 5000, `${name} is in`);
    return g;
  };
  const has = (name) => host.guests.find((g) => g.name === name)?.modules.map((m) => m.id).join() ?? '';
  try {
    await join('Asha');
    await join('Bala');
    assert.deepEqual([has('Asha'), has('Bala')], ['pads', 'drums']);
    // nobody waits: well past their time both still have theirs
    await sleep(2000);
    assert.deepEqual([has('Asha'), has('Bala')], ['pads', 'drums']);
    // a third: it waits, hearing and seeing, then has a turn, and the two others never both lose theirs to it
    const third = await join('Chitra');
    assert.equal(has('Chitra'), '');
    await until(() => has('Chitra') !== '', 4000, 'the third has a turn');
    await until(() => third.you.role === 'play', 2000, 'its own page is told so');
    assert.equal(host.guests.filter((g) => g.modules.length === 1).length, 2);
    const turns = new Set();
    const end = performance.now() + 5000;
    while (performance.now() < end && turns.size < 3) {
      for (const n of ['Asha', 'Bala', 'Chitra']) if (!has(n)) turns.add(n);
      assert.ok(host.guests.every((g) => g.modules.length <= 1));
      await sleep(40);
    }
    assert.deepEqual([...turns].sort(), ['Asha', 'Bala', 'Chitra'], 'each waited once');
  } finally {
    clearInterval(timer);
    for (const g of guests) g.leave();
    host.end();
    server.close();
  }
});
