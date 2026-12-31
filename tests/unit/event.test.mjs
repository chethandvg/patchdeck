// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page's event (src/event/event.js) and what the host's screen says (said.js), in Node: the real host and guests of src/link/
// through a relay of the tests' own (tests/relay.mjs), with stand-ins for the browser's links (stand-in-peer.mjs). The screen
// itself, the header's sign and the marks on the desk are the browser part "event".
//   - nothing is loaded and nobody is asked before start; without internet not even the STUN server is
//   - what is said aloud: who waits, a time that is over, who left; not who was sent away by the host
//   - another desk drops no guest: what one holds that is not on it rests, is said once, and is theirs again when it is back
//   - leaving the page: the browser asks while guests are linked, and ending tells every guest
//   - a take given: its two files, whole, to a guest who may record, also one allowed later; given once; one that was deleted
//     meanwhile ends the guest's fetch instead of leaving it waiting
//   - the words of a role and a delay, and what can be handed over on every level's desk
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE, keepEvent, keptEvent, shareLink } from '../../src/device.js';
import { PageEvent } from '../../src/event/event.js';
import { delaySaid, handable, holdings, roleSaid } from '../../src/event/said.js';
import { KINDS, addModule, addable, freeOf, fromSaved, toSaved } from '../../src/free.js';
import { Guest } from '../../src/link/guest.js';
import { refusal } from '../../src/link/roles.js';
import { moduleWords, typeOf } from '../../src/names.js';
import { Rig, removeModule } from '../../src/rig.js';
import { LEVELS, setupOf } from '../../src/setups.js';
import { t } from '../../src/text.js';
import { relay } from '../relay.mjs';
import { sleep, until } from './node-engine.mjs';
import { Net } from './stand-in-peer.mjs';

/** The screen, as far as the event asks of it. */
class Screen {
  mount(event) {
    this.event = event;
  }
  unmount() {
    this.gone = true;
  }
  remove() {
    this.parentElement = null;
  }
}
/** A place on the page the screen may stand in. */
const spot = () => ({ isConnected: true, append(el) { el.parentElement = this; } });

/** An event on level 6's desk with a relay, and guests who join it. */
async function party({ rig = new Rig(setupOf(6)), relays = true } = {}) {
  const server = await relay();
  const net = new Net();
  const loads = [];
  const said = [];
  const page = new EventTarget();
  const event = new PageEvent({ rig, row: TABLE.standard, caps: { peers: true, compress: true }, base: 'https://example.org/patchdeck/', say: (text) => said.push(text), page, load: { link: () => (loads.push('link'), import('../../src/link/index.js')), screen: async () => (loads.push('screen'), { PdHost: Screen }) } });
  event.over = { relays: [server.url], connect: net.connect };
  const before = { loads: [...loads], asked: server.log.length, open: server.open };
  await event.start({ event: 'Garden party', name: 'Asha', relays });
  const guests = [];
  const join = async (name, as) => {
    const g = new Guest({ link: event.host.link, name, row: TABLE.standard, relays: [server.url], connect: net.connect, packs: true, store: null });
    guests.push(g);
    await g.join();
    await until(() => g.state === 'waiting', 5000, `${name} waits (${g.state} ${g.why})`);
    const { id } = event.host.guests.find((x) => x.name === name);
    if (as) {
      event.host.letIn(id, as);
      await until(() => g.state === 'in' && g.setup, 3000, `${name} is in`);
    }
    return Object.assign(g, { id });
  };
  const close = () => {
    for (const g of guests) g.leave();
    event.end();
    server.close();
  };
  return { event, rig, page, said, loads, before, server, join, close };
}

test('nothing of an event is loaded and no relay is asked before it is started; a browser that links no devices says so', async () => {
  const p = await party();
  try {
    assert.deepEqual(p.before, { loads: [], asked: 0, open: 0 });
    assert.deepEqual([p.event.state, p.loads.sort()], ['on', ['link', 'screen']]);
    await until(() => p.event.host.finding.open === 1, 3000, 'the relay is asked now');
  } finally {
    p.close();
  }
  assert.deepEqual([p.event.state, p.event.why, p.event.host], ['off', t('event.over'), null]);
  const none = new PageEvent({ rig: new Rig(setupOf(1)), row: TABLE.standard, caps: { peers: false }, base: '', load: { link: () => assert.fail('loaded'), screen: () => assert.fail('loaded') } });
  await none.start({ event: 'x', name: 'y' });
  assert.deepEqual([none.state, none.why], ['off', t('link.why.noway')]);
  // a file of the app that does not load: said in words, and it can be started again
  const quiet = console.warn;
  console.warn = () => {};
  const broken = new PageEvent({ rig: new Rig(setupOf(1)), row: TABLE.standard, caps: { peers: true }, base: '', load: { link: async () => { throw new TypeError('Failed to fetch'); }, screen: async () => ({ PdHost: Screen }) } });
  await broken.start({ event: 'x', name: 'y' }).finally(() => (console.warn = quiet));
  assert.deepEqual([broken.state, broken.why], ['off', t('event.failed', { why: t('why.unknown') })]);
});

test('without internet no relay and no STUN server is asked', async () => {
  const had = globalThis.RTCPeerConnection;
  const asked = [];
  globalThis.RTCPeerConnection = class { constructor(o) { asked.push(o.iceServers); } };
  const event = new PageEvent({ rig: new Rig(setupOf(6)), row: TABLE.standard, caps: { peers: true, compress: true }, base: '', page: new EventTarget(), load: { link: () => import('../../src/link/index.js'), screen: async () => ({ PdHost: Screen }) } });
  try {
    await event.start({ event: 'x', name: 'y', relays: false });
    event.host.connect();
    assert.deepEqual([event.host.finding, asked], [null, [[]]]);
  } finally {
    event.end();
    globalThis.RTCPeerConnection = had;
  }
});

test('said aloud: who waits, a time that is over, who left; not whom the host sent away', async () => {
  const p = await party();
  try {
    const { event, said } = p;
    const ravi = await p.join('Ravi', { role: 'play', modules: [] });
    event.host.hand(ravi.id, 'pads', 0.002); // 120 ms
    assert.deepEqual([...event.holders()].map(([id, who]) => [id, who.map((g) => g.name)]), [['pads', ['Ravi']]]);
    await until(() => said.includes(t('event.time.over', { name: 'Ravi', modules: 'Pads' })), 3000, 'the time is over');
    assert.equal(event.holders().size, 0);
    const dev = await p.join('Dev');
    assert.deepEqual(event.counts, { inside: 1, waiting: 1, away: 0 });
    event.remove(dev.id);
    event.host.letIn((await p.join('Meera')).id);
    event.takeAllBack();
    ravi.leave();
    await until(() => said.includes(t('event.left', { name: 'Ravi' })), 3000, 'Ravi left');
    assert.deepEqual(said, [t('event.waits', { name: 'Ravi' }), t('event.time.over', { name: 'Ravi', modules: 'Pads' }), t('event.waits', { name: 'Dev' }), t('event.turned', { name: 'Dev' }), t('event.waits', { name: 'Meera' }), t('event.back.done'), t('event.left', { name: 'Ravi' })]);
    // the host ends it: of the guest still there nobody is said to have left
    said.length = 0;
    event.end();
    assert.deepEqual(said, [t('event.over')]);
  } finally {
    p.close();
  }
});

test('another desk drops no guest: a module they hold that is not on it rests, is said once, and is theirs again when it is back', async () => {
  const p = await party();
  try {
    const { event, rig } = p;
    const ravi = await p.join('Ravi', { role: 'play', modules: ['pads', 'drums'] });
    const may = () => refusal({ t: 'set', module: 'pads', control: 'level', value: 0.5 }, [...event.host.places.values()][0], rig, performance.now());
    assert.equal(may(), '');
    rig.load(setupOf(3));
    assert.equal(event.rests, t('event.rests', { modules: 'Pads, Drum machine (Ravi)' }));
    rig.load(setupOf(4));
    assert.equal(event.rests, '', 'said once');
    assert.equal(may(), 'module', 'nothing it sends is done meanwhile');
    await until(() => ravi.setup.modules.every((m) => m.id !== 'pads'), 2000, 'the guest has the new desk');
    assert.equal(ravi.state, 'in');
    rig.load(setupOf(6));
    assert.deepEqual([event.rests, may(), event.host.guests[0].modules.map((m) => m.id)], ['', '', ['pads', 'drums']]);
    rig.load(setupOf(3));
    assert.notEqual(event.rests, '', 'and said again when it goes again');
  } finally {
    p.close();
  }
});

test("the screen stands in the module while that is on the desk and on, else in the header's panel, and is one for the event's whole life", async () => {
  const desk = addModule(freeOf(setupOf(1)), 'event');
  const p = await party({ rig: new Rig(desk) });
  const { event, rig } = p;
  try {
    const { screen } = event;
    const [module, panel] = [spot(), spot()];
    Object.assign(event.spots, { module, panel });
    let told = 0;
    event.addEventListener('change', () => (told += 1));
    event.place();
    assert.equal(screen.parentElement, module);
    rig.power('event', false);
    assert.equal(screen.parentElement, panel);
    rig.power('event', true);
    assert.equal(screen.parentElement, module);
    rig.load(setupOf(3));
    assert.equal(screen.parentElement, panel);
    assert.ok(event.on && event.screen === screen && !screen.gone);
    assert.equal(told, 4, 'each move is told');
    event.end();
    assert.ok(screen.gone && !event.screen);
  } finally {
    p.close();
  }
});

test('leaving the page: the browser asks while a guest is linked, and every guest is told as the page goes', async () => {
  const p = await party();
  try {
    const asks = () => !p.page.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    assert.equal(asks(), false, 'with nobody there, nothing is asked');
    const ravi = await p.join('Ravi', {});
    assert.equal(asks(), true);
    p.page.dispatchEvent(new Event('pagehide'));
    await until(() => ravi.state === 'ended', 3000, 'Ravi is told');
    assert.deepEqual([ravi.why, p.event.state], ['ended', 'off']);
    assert.equal(asks(), false, 'and asks no more');
  } finally {
    p.close();
  }
});

test('a take given goes whole, with its played list, to who may record; given once; one deleted meanwhile ends the fetch', async () => {
  const p = await party();
  try {
    const { event } = p;
    const ravi = await p.join('Ravi', {});
    const sound = Uint8Array.from({ length: 40000 }, (_, i) => (i * 31) & 255);
    const files = [new File([sound], 'take-1.wav', { type: 'audio/wav' }), new File(['{"played":[]}'], 'take-1.json')];
    assert.equal(event.offer('take-1', files), t('event.give.nobody', { take: 'take-1' }));
    assert.equal(event.offered('take-1'), true);
    event.host.setRecord(ravi.id, true);
    await until(() => ravi.recordings.length === 2, 2000, 'both files are offered');
    assert.deepEqual(ravi.recordings.map((r) => [r.name, r.type, r.bytes]), [['take-1.wav', 'audio/wav', 40000], ['take-1.json', 'application/octet-stream', 13]]);
    const got = new Uint8Array(sound.length);
    assert.equal(await ravi.fetch(ravi.recordings[0].id, (bytes, at) => got.set(bytes, at)), true);
    assert.deepEqual(got, sound);
    assert.equal(event.offer('take-1', files), t('event.give.said', { n: 1, take: 'take-1' }));
    await sleep(50);
    assert.equal(ravi.recordings.length, 2, 'given once');
    // the host deletes the take: its file cannot be read any more
    const gone = { name: 'take-2.wav', type: 'audio/wav', size: 50000, slice: () => ({ arrayBuffer: async () => { throw new DOMException('gone', 'NotFoundError'); } }) };
    event.offer('take-2', [gone]);
    await until(() => ravi.recordings.length === 3, 2000, 'offered');
    const why = [];
    ravi.addEventListener('refused', (e) => why.push(e.detail.why));
    assert.equal(await ravi.fetch(ravi.recordings[2].id, () => assert.fail('a piece came')), false);
    assert.deepEqual([why, ravi.recordings.length, ravi.taking], [['gone'], 2, null]);
    assert.equal(await ravi.fetch(ravi.recordings[1].id, () => {}), true, 'and the next fetch goes');
  } finally {
    p.close();
  }
  assert.equal(p.event.offer('take-3', []), t('event.give.none'));
});

test('the module: one at most on the free desk, on no level, with no sound; a desk with it is saved and opened, and holds no event', () => {
  assert.ok(LEVELS.every((l) => l.modules.every((m) => m.type !== 'event')));
  const limits = Object.fromEntries(['decks', 'splits', 'filters', 'fx', 'gains', 'mixes'].map((k) => [k, 99]));
  const free = freeOf(setupOf(1));
  assert.equal(addable(free, { ...limits, ...TABLE.standard }).filter((i) => i.type === 'event').length, 1);
  const desk = addModule(free, 'event');
  assert.deepEqual(desk.modules.find((m) => m.type === 'event'), { id: 'event', type: 'event' });
  assert.equal(addModule(desk, 'event'), null);
  assert.deepEqual(removeModule(desk, 'event').modules, free.modules, 'it leaves with nothing changed');
  assert.deepEqual([KINDS.event.one, typeOf('event'), moduleWords('event')], [true, 'event', 'Event']);
  const saved = toSaved(new Rig(desk));
  assert.deepEqual(saved.modules.find((m) => m.type === 'event'), { id: 'event', type: 'event' });
  const read = fromSaved(saved, new Proxy({}, { get: () => Infinity }));
  assert.deepEqual([read.dropped, read.setup.modules.some((m) => m.id === 'event')], [[], true]);
});

test('what can be handed over on every level: the modules a guest may work, a deck also with its strip; the words of a role and a delay', () => {
  for (const level of LEVELS) {
    const rig = new Rig(level);
    const things = handable(rig);
    const at = performance.now();
    const all = new Set(things.flatMap(([ids]) => ids.split(' ')));
    for (const id of all) assert.equal(refusal({ t: 'set', module: id, control: 'on', value: true }, { state: 'in', role: 'play', modules: new Map([[id, null]]), muted: false, record: false }, rig, at), id === 'master' ? 'control' : '', `${level.name}: ${id}`);
    for (const id of ['recorder', 'controller']) assert.ok(!all.has(id));
    assert.equal(new Set(things.map(([, name]) => name)).size, things.length, 'no two have one name');
  }
  assert.deepEqual(handable(new Rig(setupOf(3))).slice(0, 2), [['deck:A eq:A filter:A ch:A', t('event.strip', { deck: 'A' })], ['deck:A', 'Deck A']]);
  const desk = new Rig(setupOf(6));
  const g = (role, ...ids) => roleSaid({ role, modules: ids.map((id) => ({ id, until: null })) }, desk);
  const strip = ['deck:A', 'eq:A', 'filter:A', 'ch:A'];
  assert.equal(g('play', ...strip, 'pads'), `plays ${t('event.strip', { deck: 'A' })}, Pads`);
  const has = (...modules) => holdings(desk, modules).map((h) => [h.ids, h.until]);
  assert.deepEqual(has(...strip.map((id, i) => ({ id, until: 5000 + i }))), [[strip.join(' '), 5000]], 'handed over together');
  assert.deepEqual(has(...strip.map((id, i) => ({ id, until: i ? 9000 : null }))).map(([ids]) => ids), strip, 'each for a time of its own');
  assert.deepEqual(has({ id: 'deck:A', until: null }, { id: 'eq:A', until: null }).map(([ids]) => ids), ['deck:A', 'eq:A'], 'not the whole strip');
  assert.deepEqual([g('listen', 'pads'), g('play'), g('play', 'pads', 'drums'), g('cohost')], [t('event.does.listen'), t('event.does.nothing'), 'plays Pads, Drum machine', t('event.does.cohost')]);
  assert.deepEqual([null, 0, 40, 40.1, 120, 121].map(delaySaid), [t('event.delay.none'), t('event.delay.short', { ms: 0 }), t('event.delay.short', { ms: 40 }), t('event.delay.some', { ms: 40 }), t('event.delay.some', { ms: 120 }), t('event.delay.long', { ms: 121 })]);
});

test("the event's names are kept on this device; the share sheet gets the link and no file", async () => {
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.deepEqual(keptEvent(store), {});
  keepEvent({ event: 'Garden party', name: 'Asha' }, store);
  assert.deepEqual(keptEvent(store), { event: 'Garden party', name: 'Asha' });
  let got = null;
  await shareLink({ title: 'Garden party', url: 'https://example.org/#event.b.x' }, { share: async (x) => (got = x) });
  assert.deepEqual(got, { title: 'Garden party', url: 'https://example.org/#event.b.x' });
});
