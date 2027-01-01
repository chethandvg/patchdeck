// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The page's event (src/event/event.js) and who plays what in it (picks.js), in Node: the real host and friends of src/link/ through a
// relay of the tests' own (tests/relay.mjs), with stand-ins for the browser's links (stand-in-peer.mjs). What stands on the
// screens of both is screens.test.mjs and the browser part "event".
//   - nothing is loaded and nobody is asked before start; without internet not even the STUN server is
//   - what is said aloud here: a time that is over, and what the host itself did
//   - another desk drops no friend: what one holds that is not on it rests, is said once, and is theirs again when it is back
//   - leaving the page: the browser asks while friends are linked, and ending tells every one
//   - a take given: its two files, whole, to a friend who may record, also one allowed later; given once; one that was deleted
//     meanwhile ends the fetch instead of leaving it waiting
//   - what can be picked: a part nobody else has, one more of it where the desk takes one, and one that waits beside the desk; the
//     letters on the row of parts, and what each does in words
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE, keepEvent, keptEvent, shareLink } from '../../src/device.js';
import { PageEvent } from '../../src/event/event.js';
import { Picks, badgesOf, doesWords, letterOf, modulesOf } from '../../src/event/picks.js';
import { addModule } from '../../src/free.js';
import { Guest } from '../../src/link/guest.js';
import { refusal } from '../../src/link/roles.js';
import { PLAYED_KINDS } from '../../src/parts.js';
import { Rig } from '../../src/rig.js';
import { setupOf } from '../desks.mjs';
import { t } from '../../src/text.js';
import { relay } from '../relay.mjs';
import { sleep, until } from './node-engine.mjs';
import { Net } from './stand-in-peer.mjs';

/** An event on a desk with everything to play, with a relay, and friends who join it. */
async function party({ rig = new Rig(setupOf(6)), relays = true } = {}) {
  const server = await relay();
  const net = new Net();
  const loads = [];
  const said = [];
  const page = new EventTarget();
  const event = new PageEvent({ rig, row: TABLE.standard, caps: { peers: true, compress: true }, base: 'https://example.org/patchdeck/', say: (text) => said.push(text), page, load: { link: () => (loads.push('link'), import('../../src/link/index.js')) } });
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
    assert.deepEqual([p.event.state, p.loads.sort()], ['on', ['link']]);
    await until(() => p.event.host.finding.open === 1, 3000, 'the relay is asked now');
  } finally {
    p.close();
  }
  assert.deepEqual([p.event.state, p.event.why, p.event.host], ['off', t('event.over'), null]);
  const none = new PageEvent({ rig: new Rig(setupOf(1)), row: TABLE.standard, caps: { peers: false }, base: '', load: { link: () => assert.fail('loaded') } });
  await none.start({ event: 'x', name: 'y' });
  assert.deepEqual([none.state, none.why], ['off', t('link.why.noway')]);
  // a file of the app that does not load: said in words, and it can be started again
  const quiet = console.warn;
  console.warn = () => {};
  const broken = new PageEvent({ rig: new Rig(setupOf(1)), row: TABLE.standard, caps: { peers: true }, base: '', load: { link: async () => { throw new TypeError('Failed to fetch'); } } });
  await broken.start({ event: 'x', name: 'y' }).finally(() => (console.warn = quiet));
  assert.deepEqual([broken.state, broken.why], ['off', t('event.failed', { why: t('why.unknown') })]);
});

test('without internet no relay and no STUN server is asked', async () => {
  const had = globalThis.RTCPeerConnection;
  const asked = [];
  globalThis.RTCPeerConnection = class { constructor(o) { asked.push(o.iceServers); } };
  const event = new PageEvent({ rig: new Rig(setupOf(6)), row: TABLE.standard, caps: { peers: true, compress: true }, base: '', page: new EventTarget(), load: { link: () => import('../../src/link/index.js') } });
  try {
    await event.start({ event: 'x', name: 'y', relays: false });
    event.host.connect();
    assert.deepEqual([event.host.finding, asked], [null, [[]]]);
  } finally {
    event.end();
    globalThis.RTCPeerConnection = had;
  }
});

test('said aloud here: a time that is over, and what the host itself did; who comes and goes is the page\'s to say', async () => {
  const p = await party();
  try {
    const { event, said } = p;
    const ravi = await p.join('Ravi', { role: 'play', modules: [] });
    event.host.hand(ravi.id, 'pads', 0.002); // 120 ms
    assert.deepEqual([...event.holders()].map(([id, who]) => [id, who.map((g) => g.name)]), [['pads', ['Ravi']]]);
    await until(() => said.includes(t('event.time.over', { name: 'Ravi', modules: 'Drums' })), 3000, 'the time is over');
    assert.equal(event.holders().size, 0);
    const dev = await p.join('Dev');
    assert.deepEqual(event.counts, { inside: 1, waiting: 1, away: 0 });
    event.remove(dev.id);
    event.host.letIn((await p.join('Meera')).id);
    event.takeAllBack();
    ravi.leave();
    await until(() => event.host.guests.length === 1, 3000, 'Ravi left');
    assert.deepEqual(said, [t('event.time.over', { name: 'Ravi', modules: 'Drums' }), t('event.turned', { name: 'Dev' }), t('event.back.done')]);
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
    assert.equal(event.rests, t('event.rests', { modules: 'Drums, Beat (Ravi)' }));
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

test('what can be picked: a part nobody else has, one more of it where the desk takes one, and one that waits beside the desk; never the songs', async () => {
  const p = await party({ rig: new Rig(addModule(setupOf(6), 'instrument')) });
  try {
    const { event, rig } = p;
    let room = false;
    const added = [];
    const picks = new Picks({ rig, event, can: () => room, add: (type) => (room ? (added.push(type), 'pads:2') : '') });
    event.host.picks = picks;
    const offers = () => Object.fromEntries(picks.offers().map((o) => [o.part, [o.free, o.by]]));
    assert.deepEqual(offers(), { pads: [true, ''], instrument: [true, ''], drums: [true, ''], synth: [true, ''] });
    const ravi = await p.join('Ravi', {});
    const dev = await p.join('Dev', {});
    assert.equal(ravi.take('pads'), true);
    await until(() => event.holders().has('pads'), 2000, 'Ravi has the drums');
    assert.deepEqual([offers().pads, offers().drums], [[false, 'Ravi'], [true, '']]);
    await until(() => dev.parts.find((o) => o.part === 'pads')?.free === false, 2000, 'Dev sees it');
    // somebody else has them: refused, and nothing changes
    const why = [];
    dev.addEventListener('refused', (e) => why.push(e.detail.why));
    dev.take('pads');
    await until(() => why.length, 2000, 'the refusal');
    assert.deepEqual([why, added, event.host.guests.find((g) => g.name === 'Dev').role], [['taken'], [], 'listen']);
    // picking another lets the first go
    ravi.take('instrument');
    await until(() => event.holders().has('instrument'), 2000, 'Ravi has the keys');
    assert.deepEqual([[...event.holders().keys()], offers().pads], [['instrument'], [true, '']]);
    // where the desk takes one more, that one is made
    ravi.take('pads');
    await until(() => event.holders().has('pads'), 2000, 'the drums again');
    room = true;
    assert.equal(offers().pads[0], true);
    assert.deepEqual([picks.give('pads', dev.id), added], ['pads:2', ['pads']]);
    for (const no of ['songs', 'deck', 'master', 'recorder', 'mic', '']) assert.equal(picks.give(no, dev.id), '', no);
    // only listening: nothing is held any more
    ravi.take('');
    await until(() => !event.holders().size, 2000, 'Ravi only listens');
    await until(() => ravi.you.role === 'listen', 2000, 'and is told so');
  } finally {
    p.close();
  }
});

test('who plays what, for the row of parts and in words: a letter each, the songs as one part, never the volume', async () => {
  const p = await party();
  try {
    const { event, rig } = p;
    const songs = modulesOf(rig, 'songs');
    assert.ok(['deck:A', 'eq:B', 'ch:A', 'cross'].every((id) => songs.includes(id)) && !songs.includes('master'), songs.join());
    assert.deepEqual(PLAYED_KINDS.map((kind) => modulesOf(rig, kind)), [['pads'], [], ['drums'], ['synth']]);
    await p.join('Ravi', { role: 'play', modules: ['pads', ...songs] });
    await p.join('émile', { role: 'cohost' });
    await p.join('Meera', { role: 'listen' });
    assert.deepEqual(event.host.guests.map(doesWords), ['Drums, Songs', t('together.does.all'), t('together.does.listen')]);
    const badges = badgesOf(event);
    assert.deepEqual([[...badges.keys()].sort(), badges.get('pads').map((b) => [b.letter, b.name])], [['pads', 'songs'], [['R', 'Ravi']]]);
    assert.deepEqual(['émile', '', '🎧 DJ'].map(letterOf), ['É', '?', '🎧']);
  } finally {
    p.close();
  }
});
