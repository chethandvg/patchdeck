// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a press does where people play together and in the lessons, in Node: the real sheet, the real friend's page and the real
// lessons on a very small stand-in page (stand-in-page.mjs), with the real host and friends of src/link/ behind them. How they
// look, and the same in real browsers, is the browser parts "together" and "lessons".
//   - Play together: one tap begins it and shows a code; who reads it is in, who has the link is asked for; what each friend may
//     do; a press that was meant for what stood there before is not taken; what is in the way is said; it ends by itself where nobody came
//   - a friend's page: it looks for the host at once, offers the parts, stands on the one that was picked, and says what was taken
//     back; one place in two tabs
//   - the lessons: not while people play together; a practice desk sees no take but its own
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, test } from 'node:test';
import { TABLE } from '../../src/device.js';
import { PageEvent } from '../../src/event/event.js';
import { addModule } from '../../src/free.js';
import { Guest } from '../../src/link/guest.js';
import { linkOf, newSecret } from '../../src/link/invite.js';
import { newKey, publicOf } from '../../src/link/nostr.js';
import { Rig } from '../../src/rig.js';
import { FOLDERS } from '../../src/room.js';
import { base64url } from '../../src/share.js';
import { setupOf } from '../desks.mjs';
import { t } from '../../src/text.js';
import lessonWords from '../../src/text/lessons/en.json' with { type: 'json' };
import { relay } from '../relay.mjs';
import { sleep, until } from './node-engine.mjs';
import { El, press } from './stand-in-page.mjs';
import { Net } from './stand-in-peer.mjs';

// what needs a page is loaded once the stand-in is there
const { Together } = await import('../../src/together.js');
const { PdTogether } = await import('../../src/event/screen.js');
const { Lessons } = await import('../../src/lessons/index.js');
const { show } = await import('../../src/lessons/hand.js');
const { Recorder } = await import('../../src/recorder.js');
const { CREDITS } = await import('../../src/credits.js');
await import('../../src/event/guest.js');

/** The clocks the screens start: a page keeps them for as long as it is open. And what waits for minutes: a test calls it itself. */
const clocks = [];
const waits = [];
const [every, once] = [globalThis.setInterval, globalThis.setTimeout];
globalThis.setInterval = /** @type {any} */ ((...a) => (clocks.push(every(...a)), clocks.at(-1)));
globalThis.setTimeout = /** @type {any} */ ((fn, ms, ...a) => { const one = once(fn, ms, ...a); if (ms >= 60000) (one.unref(), waits.push(fn)); return one; });
after(() => clocks.forEach(clearInterval));

/** The page's frame, as far as playing together asks of it: what it was told, kept. */
const frameOf = () => ({ done: new Set(), toasts: new El(), said: [], badges: new Map(), only: null, part: '', shown: [], toast(text, more = {}) { const line = { text, ...more, gone: false, remove() { this.gone = true; } }; this.said.push(line); return line; }, did() {}, fit() {}, place() {}, show(part) { this.part = part; this.shown.push(part); } });
Object.defineProperty(location, 'reload', { configurable: true, value: () => {} }); // the way home loads the page again
const ROW = TABLE.standard;
const BASE = 'https://example.org/patchdeck/';

/** The page of somebody who plays, with its key Play together; `begin` taps it. Friends read the code on it, or have the link. */
async function party({ rig = new Rig(addModule(setupOf(6), 'instrument')) } = {}) {
  const server = await relay();
  const net = new Net();
  PdTogether.parts = /** @type {any} */ ([]);
  const event = new PageEvent({ rig, row: ROW, caps: { peers: true, compress: true }, base: BASE, page: new EventTarget(), load: { link: () => import('../../src/link/index.js') } });
  event.over = { relays: [server.url], connect: net.connect };
  const page = new El('div');
  page.innerHTML = '<button type="button" id="together"><span></span></button><dialog id="sheet-together"><div class="pd-box"><header><h2></h2></header></div></dialog><dialog id="sheet-join"><div class="pd-roll"></div></dialog>';
  document.body.append(page);
  const [key, sheet, join] = page.children;
  const frame = frameOf();
  const found = [];
  const together = new Together(/** @type {any} */ ({ key, sheet, join, rig, frame, event, desk: new El(), caps: { camera: true, peers: true }, recorder: {}, tell() {}, deskSheet: { can: () => false, add: () => '' }, find: (title) => found.push(title) }));
  const friends = [];
  const come = async (name, { link = '' } = {}) => {
    const g = new Guest({ link: link || event.host.code, name, row: ROW, relays: [server.url], connect: net.connect, packs: true, store: null });
    friends.push(g);
    await g.join();
    await until(() => g.state === (link ? 'waiting' : 'in'), 5000, `${name} (${g.state} ${g.why})`);
    await until(() => event.host.guests.some((x) => x.name === name), 2000, `${name} on the list`);
    together.screen.show();
    return Object.assign(g, { id: event.host.guests.find((x) => x.name === name).id });
  };
  const of = (id) => event.host.guests.find((g) => g.id === id);
  const act = (name, more = '') => together.screen.querySelector(`[data-act="${name}"]${more}`);
  return {
    event, rig, key, sheet, join, frame, together, found, come, of, act, server,
    begin: async () => { await together.open(); return event.host; },
    said: () => frame.said.splice(0).map((x) => x.text),
    close() {
      for (const g of friends) g.leave();
      event.end();
      page.remove();
      server.close();
    },
  };
}

test('one tap begins it and shows a code; whoever reads it is in at once and may pick; the code goes with the sheet, and the next one is another', async () => {
  const p = await party();
  try {
    assert.equal(p.server.log.length, 0, 'nobody is asked before the tap');
    const host = await p.begin();
    const { screen } = p.together;
    assert.deepEqual([p.sheet.open, !!host.code, host.code === host.link, screen.parts.code.hasAttribute('data-none')], [true, true, false, false]);
    const { code } = host;
    const ravi = await p.come('Ravi');
    assert.deepEqual([p.of(ravi.id).role, p.of(ravi.id).near, p.said()], ['listen', true, []], 'the sheet is open and shows him: no line beside it');
    // the code is off the screen with the sheet
    p.sheet.close();
    assert.equal(host.code, '');
    await until(() => ravi.parts.length, 2000, 'what he can pick');
    assert.deepEqual(ravi.parts.map((x) => [x.part, x.free]), [['pads', true], ['instrument', true], ['drums', true], ['synth', true]]);
    ravi.take('pads');
    await until(() => p.of(ravi.id).role === 'play', 2000, 'he plays');
    assert.deepEqual(p.said(), [t('together.plays', { name: 'Ravi', part: 'Drums' })]);
    assert.deepEqual([...p.frame.badges].map(([part, who]) => [part, who.map((w) => w.letter)]), [['pads', ['R']]]);
    assert.match(p.key.textContent, /^R$/, 'his letter stands on the key');
    // another name, and only listening
    ravi.rename('Ravindra');
    await until(() => p.of(ravi.id).name === 'Ravindra', 2000, 'the name');
    ravi.take('');
    await until(() => p.of(ravi.id).role === 'listen', 2000, 'he listens');
    assert.deepEqual(p.said(), [t('together.named', { was: 'Ravi', name: 'Ravindra' }), t('together.listens', { name: 'Ravindra' })]);
    await p.together.open();
    assert.ok(host.code && host.code !== code, 'another one');
  } finally {
    p.close();
  }
});

test('the code lets in for three minutes after it went off the screen, and no longer: then the host is asked', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    const { code } = host;
    p.sheet.close();
    const near = new Guest({ link: code, name: 'Dev', row: ROW, relays: [p.server.url], connect: p.event.over.connect, packs: true, store: null });
    await near.join();
    await until(() => near.state === 'in', 5000, 'Dev, who read it just before');
    near.leave();
    for (const one of host.near) one.until = performance.now() - 1; // three minutes later
    const late = new Guest({ link: code, name: 'Meera', row: ROW, relays: [p.server.url], connect: p.event.over.connect, packs: true, store: null });
    await late.join();
    await until(() => late.state === 'waiting', 5000, 'Meera waits');
    late.leave();
  } finally {
    p.close();
  }
});

test('a link that was sent asks first: the one who wants in stands on top, and a press that was meant for what stood there before is not taken', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    const ana = await p.come('Ana', { link: host.link });
    const row = () => p.together.screen.parts.waits;
    assert.equal(row().children.length, 1);
    assert.equal(p.of(ana.id).state, 'waiting');
    const into = () => p.act('in', `[data-id="${ana.id}"]`);
    press(into(), { at: [5, 5] });
    assert.equal(p.of(ana.id).state, 'waiting', 'the row has only just come: the press was meant for something else');
    await sleep(450);
    press(into(), { at: [5, 5] });
    await until(() => ana.state === 'in', 2000, 'Ana is in');
    assert.equal(row().children.length, 0);
    // with the sheet closed one line says so, and its key lets them in
    p.sheet.close();
    p.said();
    const dev = await p.come('Dev', { link: host.link });
    const line = p.frame.said.find((x) => x.text === t('together.wants', { name: 'Dev' }));
    assert.deepEqual([line.key, line.stays], [t('event.in'), true]);
    line.act();
    await until(() => dev.state === 'in', 2000, 'Dev is in');
    // turned away: gone, the link is a new one, and nobody says that they left
    const { link } = host;
    const eve = await p.come('Eve', { link });
    await p.together.open();
    await sleep(450);
    p.said();
    press(p.act('away', `[data-id="${eve.id}"]`));
    await until(() => eve.state === 'ended', 2000, 'Eve is told');
    assert.deepEqual([p.of(eve.id), host.link === link, p.said()], [undefined, false, []]);
  } finally {
    p.close();
  }
});

test('one friend\'s page: mute, another part, the whole desk, take it back, send out; only those who are in have one', async () => {
  const p = await party();
  try {
    await p.begin();
    const ravi = await p.come('Ravi');
    await sleep(450);
    press(p.act('friend', `[data-id="${ravi.id}"]`));
    const { screen } = p.together;
    assert.deepEqual([screen.page, screen.parts.head.textContent, screen.parts.home.hidden], ['friend', 'Ravi', true]);
    const now = () => [p.of(ravi.id).role, p.of(ravi.id).modules.map((m) => m.id)];
    press(p.act('give', '[data-part="pads"]'));
    press(p.act('give', '[data-part="drums"]'));
    assert.deepEqual(now(), ['play', ['pads', 'drums']], 'two parts');
    press(p.act('give', '[data-part="pads"]'));
    assert.deepEqual(now(), ['play', ['drums']], 'the same key takes it back');
    press(p.act('give', '[data-part="songs"]'));
    assert.ok(now()[1].includes('deck:A') && now()[1].includes('cross') && !now()[1].includes('master'), 'the songs are one part');
    press(p.act('whole'));
    assert.deepEqual(now(), ['cohost', []]);
    press(p.act('back'));
    assert.deepEqual(now(), ['listen', []]);
    press(p.act('mute'));
    assert.equal(p.of(ravi.id).muted, true);
    assert.equal(p.act('mute').getAttribute('aria-pressed'), 'true');
    press(p.act('mute'));
    press(p.act('record'));
    assert.deepEqual([p.of(ravi.id).muted, p.of(ravi.id).record], [false, true]);
    // leaves while their page stands: back to everybody
    press(p.act('out'));
    await until(() => ravi.state === 'ended', 2000, 'Ravi is told');
    assert.deepEqual([screen.page, screen.parts.home.hidden, p.event.on], ['home', false, true]);
  } finally {
    p.close();
  }
});

test('a song asked for is said with the key that finds it, stands in the sheet, and is done with either way', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    const ravi = await p.come('Ravi');
    p.said();
    p.sheet.close(); // with the sheet open it would stand there alone
    ravi.request('Something slow');
    ravi.request('Something fast');
    await until(() => host.requests.length === 2, 2000, 'two songs');
    const line = p.frame.said[0];
    assert.deepEqual([line.text, line.key], [t('together.asks', { name: 'Ravi', title: 'Something slow' }), t('together.find')]);
    line.act();
    assert.deepEqual(p.found, ['Something slow']);
    await p.together.open();
    p.together.screen.show();
    await sleep(450);
    const keys = () => p.together.screen.parts.asks.querySelectorAll('[data-ask]');
    assert.ok(keys().length >= 2);
    press(p.act('find'));
    assert.equal(p.found.length, 2);
    const left = host.requests.filter((r) => !r.played).length;
    assert.ok(left < 2, 'one is done with');
  } finally {
    p.close();
  }
});

test('More: another name, a new code and link at once, and Stop, which tells everybody', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    const ravi = await p.come('Ravi');
    press(p.act('turn'));
    const { screen } = p.together;
    assert.deepEqual([screen.page, screen.parts.link.hidden], ['more', true]);
    const { link, code } = host;
    press(p.act('renew'));
    await until(() => host.link !== link && host.code && host.code !== code, 2000, 'both are new');
    assert.equal(ravi.state, 'in', 'who is in stays in');
    press(p.act('end'));
    await until(() => ravi.state === 'ended', 2000, 'Ravi is told');
    assert.deepEqual([p.event.on, p.sheet.open, p.frame.badges.size, p.key.textContent], [false, false, 0, t('together.name')]);
  } finally {
    p.close();
  }
});

test('what is in the way is said: no internet, a clock that is wrong; and it ends by itself where nobody came and no link was sent', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    const { screen } = p.together;
    const line = () => (screen.show(), screen.parts.wrong.textContent);
    await until(() => host.finding.good === 1, 3000, 'the relay');
    assert.equal(line(), t('together.nosound'), 'found, but no music plays yet');
    const [one] = host.relays.lines;
    one.no = 'invalid';
    assert.equal(line(), t('event.find.clock'));
    one.no = 'blocked';
    assert.equal(line(), t('together.nonet'));
    Object.assign(one, { no: '', open: false });
    assert.equal(line(), t('together.finding'));
    // the sheet closes, three minutes go by
    waits.length = 0;
    p.sheet.close();
    assert.equal(waits.length, 1);
    p.together.sent = true;
    waits[0]();
    assert.equal(p.event.on, true, 'somebody may come by the link at any time');
    p.together.sent = false;
    waits[0]();
    assert.equal(p.event.on, false);
  } finally {
    p.close();
  }
});

test('who waits at the door has a line with its key until the host let them in from the sheet, or they went; then whoever waited behind them has it; and it ends by itself once the last friend has left', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    p.sheet.close();
    const mia = await p.come('Mia', { link: host.link });
    const dev = await p.come('Dev', { link: host.link });
    const lines = p.frame.said;
    const words = (name) => t('together.wants', { name });
    assert.deepEqual(lines.map((x) => x.text), [words('Mia'), words('Dev')]);
    // Dev goes again: Mia still waits, and has the line again
    dev.leave();
    await until(() => !p.of(dev.id), 3000, 'Dev went');
    await until(() => lines.length === 3, 2000, 'the line about Mia');
    assert.deepEqual([lines[1].gone, lines[2].text, lines[2].gone], [true, words('Mia'), false]);
    // let in from the sheet: the line does not stay behind
    await p.together.open();
    await host.letIn(mia.id);
    await until(() => p.of(mia.id).state === 'in', 2000, 'Mia is in');
    assert.equal(lines[2].gone, true);
    p.sheet.close();
    // she leaves, and nobody is left: three minutes later it is over
    waits.length = 0;
    mia.leave();
    await until(() => !host.guests.length, 3000, 'Mia left');
    assert.ok(waits.length >= 1);
    waits.at(-1)();
    assert.equal(p.event.on, false);
  } finally {
    p.close();
  }
});

/** A friend's page, as main.js opens it. */
function friendPage(over = {}, own = new Rig(setupOf(1))) {
  const app = new El('div');
  app.innerHTML = '<div class="pd-frame"><header class="pd-bar"><button type="button" class="pd-menu"><span></span></button><button type="button" id="together"><span></span></button></header></div>';
  document.body.append(app);
  const el = document.createElement('pd-guest');
  const frame = frameOf();
  let changed = 0;
  Object.assign(el, { over });
  el.open({ main: app.firstElementChild, desk: new El('dj-stage'), frame, row: ROW, caps: { peers: true, camera: true, compress: true, decompress: true }, ctx: null, changed: () => (changed += 1), own, control: {} });
  return { el, app, frame, changed: () => changed, said: () => frame.said.splice(0).map((x) => x.text) };
}

test('a friend\'s page: it looks for the host at once, offers the parts, stands on the one picked; what is taken back is said; another part, then only listening', async () => {
  const p = await party();
  try {
    const host = await p.begin();
    const page = friendPage({ link: host.code, relays: [p.server.url], connect: p.event.over.connect, store: null, name: 'Ravi' });
    const { el } = page;
    assert.equal(el.page, 'way');
    await until(() => el.page === 'pick', 5000, 'the parts');
    const { id } = host.guests[0];
    const picks = () => Object.fromEntries(el.parts.picks.querySelectorAll('[data-pick]').map((k) => [k.dataset.pick ?? '', k.getAttribute('aria-disabled') === 'true']));
    assert.deepEqual(picks(), { pads: false, instrument: false, drums: false, synth: false, '': false });
    // the host gives the beat to somebody else meanwhile: its key is no longer one to press
    const dev = await p.come('Dev');
    host.setRole(dev.id, 'play', ['drums']);
    await until(() => picks().drums, 2000, 'the beat is taken');
    press(el.parts.picks.querySelector('[data-pick="drums"]'));
    press(el.parts.picks.querySelector('[data-pick="pads"]'));
    await until(() => el.page === 'play', 2000, 'the drums');
    assert.deepEqual([page.frame.only, page.frame.part, p.of(id).modules.map((m) => m.id)], [['pads'], 'pads', ['pads']]);
    page.said();
    host.setRole(id, 'listen', []);
    await until(() => el.page === 'pick', 2000, 'the parts again');
    assert.deepEqual(page.said(), [t('guest.taken')]);
    press(el.parts.picks.querySelector('[data-pick="synth"]'));
    await until(() => el.page === 'play', 2000, 'the synth');
    press(el.parts.swap);
    assert.equal(el.page, 'pick');
    press(el.parts.picks.querySelector('[data-pick=""]'));
    await until(() => el.page === 'hear', 2000, 'only listening');
    assert.equal(p.of(id).role, 'listen');
    // muted: the desk is out of reach, and its line says so
    host.setRole(id, 'play', ['pads']);
    await until(() => el.page === 'play', 2000, 'given by the host');
    host.mute(id, true);
    await until(() => page.frame.help === t('guest.is.muted'), 2000, 'muted');
    // the host stops
    p.event.end();
    await until(() => el.page === 'way', 2000, 'the end');
    assert.deepEqual([el.parts.say.textContent, el.busy], [t('link.why.ended'), false]);
    el.remove();
    page.app.remove();
  } finally {
    p.close();
  }
});

test('one place in two tabs: the second one says so and asks for nothing; it can take the place over, and then the first one rests; the way home forgets the place', async () => {
  const had = Object.fromEntries(['sessionStorage', 'WebSocket', 'RTCPeerConnection'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const give = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const kept = JSON.stringify({ link: linkOf('https://example.org/patchdeck/', { secret: newSecret(), host: publicOf(newKey()) }), name: 'Ravi', key: base64url(newKey()), place: base64url(newSecret()), seconds: 120, heard: Date.now() });
  /** A tab's own storage, and no network at all: a relay here is only counted. */
  const store = new Map([['patchdeck.guest', kept]]);
  give('sessionStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  give('WebSocket', class { send() {} close() {} });
  const net = new Net();
  give('RTCPeerConnection', class { constructor() { return net.connect(); } });
  const pages = [];
  const open = () => (pages.push(friendPage()), pages.at(-1).el);
  const stands = (el) => [el.guest.state, el.guest.why, el.parts.here.hidden, el.busy];
  const [one] = [open()];
  try {
    await until(() => one.guest.state === 'back', 2000, 'the first tab asks for its place');
    assert.deepEqual(stands(one), ['back', '', true, true]);
    const two = open();
    await until(() => two.guest.why === 'elsewhere', 3000, 'the second tab learns of it');
    assert.deepEqual([stands(two), two.guest.relays, two.parts.say.textContent], [['', 'elsewhere', false, false], null, t('link.why.elsewhere')]);
    assert.equal(one.guest.state, 'back', 'the first goes on');
    press(two.parts.here);
    await until(() => two.guest.state === 'back' && one.guest.why === 'elsewhere', 2000, 'taken over');
    assert.deepEqual([stands(one), one.guest.relays, one.guest.wants], [['', 'elsewhere', false, false], null, false]);
    assert.ok(store.has('patchdeck.guest'), 'the first tab still knows its way back');
    press(one.parts.home);
    assert.equal(store.has('patchdeck.guest'), false);
    two.guest.leave();
  } finally {
    for (const page of pages) page.app.remove();
    for (const [name, was] of Object.entries(had)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  }
});

test('a lesson does not start over a running event or a take, also when that began after the list was opened', async () => {
  const deps = { rig: new Rig(setupOf(1)), recorder: { take: null }, inputs: {}, store: { get: async () => null }, limits: new Proxy({}, { get: () => Infinity }), sound: true, level: () => 1, tell() {}, event: { state: 'off' } };
  const lessons = new Lessons(/** @type {any} */ (deps));
  const key = () => lessons.dialog.querySelector('[data-lesson="first"]');
  const said = (words) => lessons.dialog.textContent.includes(words);
  await lessons.open(new El('button'));
  assert.equal(key().hasAttribute('aria-disabled'), false);
  for (const state of ['starting', 'on']) {
    deps.event.state = state;
    press(key());
    assert.deepEqual([lessons.lesson, said(lessonWords['lessons.event']), key().getAttribute('aria-disabled')], [null, true, 'true'], state);
    deps.event.state = 'off';
    await lessons.open(new El('button'));
  }
  deps.recorder.take = /** @type {any} */ ({});
  await lessons.start(/** @type {any} */ ({ id: 'first' }));
  assert.deepEqual([lessons.lesson, said(lessonWords['lessons.recording'])], [null, true]);
});

test('a double click on a lesson starts it once; its practice desk is no louder than the person\'s own; what it closed is said at the end', async () => {
  const rig = new Rig({ modules: [{ id: 'mic', type: 'mic', in: [] }, { id: 'master', type: 'master', phones: true, in: ['mic'] }] });
  rig.set('master', 'level', 0.2);
  Object.assign(/** @type {any} */ (rig.get('mic')).live, { state: 'open' });
  const app = new El('div');
  app.setAttribute('id', 'app');
  document.body.append(app);
  const [said, frames] = [[], []];
  let closings = 0;
  const quiet = console.warn;
  console.warn = () => {}; // there is no engine to fetch here
  const deps = { rig, recorder: { take: null }, inputs: { closeAll: () => (closings += 1) }, clear() {}, store: { get: async () => null, put() {} }, limits: new Proxy({}, { get: () => Infinity }), sound: true, level: () => 1, tell: (text) => said.push(text), event: { state: 'off' } };
  const make = document.createElement;
  document.createElement = (name) => {
    const el = make(name);
    if (name === 'iframe') {
      const practice = new Rig(setupOf(1));
      frames.push(practice);
      const tracks = { add: () => new Promise(() => {}) };
      el.contentWindow = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { getElementById: () => new El() }), patchdeck: { ready: true, rig: practice, useSetup: (setup) => practice.load(setup), tracks, inputs: { closeAll() {} }, recorder: { take: null, clear: async () => {} } } });
    }
    return el;
  };
  document.hidden = true; // no cross-fade is waited for
  const lessons = new Lessons(/** @type {any} */ (deps));
  try {
    await lessons.open(new El('button'));
    const key = lessons.dialog.querySelector('[data-lesson="first"]');
    press(key);
    press(key);
    await until(() => lessons.page, 5000, 'the practice desk');
    assert.deepEqual([frames.length, closings], [1, 1]);
    assert.equal(frames[0].get('master').controls.level, 0.2);
    await lessons.stop();
    assert.deepEqual(said, [`${lessonWords['lessons.stopped']} ${lessonWords['lessons.stopped.inputs'].one.replace('{names}', 'Voice')}`]);
  } finally {
    console.warn = quiet;
    document.createElement = make;
    document.hidden = false;
    app.remove();
  }
});

test('Show me never undoes: a key that switches and stands as the step wants it is not pressed again', async () => {
  globalThis.KeyboardEvent ??= /** @type {any} */ (class extends Event {});
  const key = Object.assign(new El('dj-button'), { text: 'Echo', pressed: false });
  Object.assign(key, { button: { click: () => (key.pressed = !key.pressed) } });
  key.setAttribute('id', 'edit');
  document.body.append(key);
  const work = (on) => show({ document }, /** @type {any} */ ({ step: { at: { on: 'edit' }, show: { press: true, on } }, get: () => undefined }), { calm: true, signal: new AbortController().signal });
  try {
    await work(true);
    assert.equal(key.pressed, true);
    await work(true);
    assert.equal(key.pressed, true, 'pressed twice, it stands as it did');
    await work(false);
    assert.equal(key.pressed, false);
  } finally {
    key.remove();
  }
});

test('Show me waits for what a sheet fetches only as it opens, and ends at once when it is called back', async () => {
  const key = Object.assign(new El('button'), { clicks: 0, click() { this.clicks += 1; } });
  key.setAttribute('id', 'comes-late');
  const how = new AbortController();
  const work = () => show({ document }, /** @type {any} */ ({ step: { at: { on: 'comes-late' }, show: { press: true } }, get: () => undefined }), { calm: true, signal: how.signal });
  try {
    const shown = work();
    await sleep(700); // longer than the hand waits between two moves
    document.body.append(key);
    await shown;
    assert.equal(key.clicks, 1);
    key.remove();
    const back = work().then(() => 'done', () => 'called back');
    how.abort();
    assert.equal(await back, 'called back');
  } finally {
    key.remove();
  }
});

test('the credits lead to every licence the site ships, and the app\'s notice of the engine names every one the engine\'s own does', () => {
  const at = (path) => new URL(`../../${path}`, import.meta.url);
  const named = new Set(CREDITS.flatMap((c) => c.files));
  assert.deepEqual(readdirSync(at('public/licenses')).filter((file) => !named.has(`licenses/${file}`)), []);
  const ours = readFileSync(at('public/licenses/NOTICE-web-audio-kit.txt'), 'utf8').replace(/\s+/g, ' ');
  const theirs = readFileSync(at('../web-audio-kit/NOTICE'), 'utf8').replace(/\s+/g, ' ');
  const owners = (text) => [...new Set(text.match(/Copyright (?:\(c\) )?\d{4}[^.;"(]*?(?:Inc|Lab|Chethan Dandebala Venkatarama)/g))];
  assert.ok(owners(theirs).length >= 3, owners(theirs).join());
  for (const owner of owners(theirs)) assert.ok(ours.includes(owner.replace(/^Copyright (\d{4}) (by )?/, '')) || ours.includes(owner), owner);
});

test('a practice desk has a folder of its own for its takes: it lists, gives and deletes no take of the person\'s, and begins with none', async () => {
  const folders = new Map();
  const folder = (name) => {
    if (!folders.has(name)) folders.set(name, new Map());
    const files = folders.get(name);
    const handle = (file) => ({ kind: 'file', getFile: async () => new File([files.get(file)], file) });
    return {
      async *entries() { for (const file of [...files.keys()]) yield [file, handle(file)]; },
      async *keys() { yield* [...files.keys()]; },
      getFileHandle: async (file) => { if (!files.has(file)) throw new DOMException('gone', 'NotFoundError'); return handle(file); },
      removeEntry: async (file) => void files.delete(file),
    };
  };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { storage: { getDirectory: async () => ({ getDirectoryHandle: async (name) => folder(name) }) } } });
  const put = (where, name) => {
    const json = JSON.stringify({ name, format: 's16', file: `${name}.wav`, state: 'done', seconds: 1, startedAt: name });
    folder(where);
    folders.get(where).set(`${name}.wav`, 'sound').set(`${name}.json`, json);
  };
  put(FOLDERS.takes, 'mine');
  put(FOLDERS.practice, 'left behind by a lesson whose page was closed');
  const told = [];
  const make = (folderName) => new Recorder({ row: TABLE.standard, caps: { privateFiles: true }, ...(folderName && { folder: folderName }), worker: () => /** @type {any} */ ({ postMessage: (m) => told.push(m) }) });
  try {
    const [own, practice] = [make(), make(FOLDERS.practice)];
    await practice.clear();
    assert.deepEqual((await practice.refresh()).map((x) => x.name), []);
    put(FOLDERS.practice, 'practised');
    assert.deepEqual((await practice.refresh()).map((x) => x.name), ['practised']);
    await practice.remove('mine');
    assert.deepEqual(await practice.files('mine'), []);
    await practice.clear();
    assert.deepEqual((await own.refresh()).map((x) => x.name), ['mine']);
    assert.deepEqual([...folders.get(FOLDERS.takes).keys()], ['mine.wav', 'mine.json']);
    void [own.worker, practice.worker];
    assert.deepEqual(told, [{ type: 'folder', name: 'takes' }, { type: 'folder', name: 'takes-practice' }], 'the worker writes there too');
  } finally {
    Object.defineProperty(globalThis, 'navigator', had);
  }
});
