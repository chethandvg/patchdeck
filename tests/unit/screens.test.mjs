// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a press does on the screens of an event and of the lessons, in Node: the real screens on a very small stand-in page
// (stand-in-page.mjs), with the real host and guests of src/link/ behind them. How they look, and the same in real browsers, is
// the browser parts "event", "guest", "speaker" and "lessons".
//   - the host's screen: a key that goes with its row never hands the focus to somebody else's key; a pointer's press is taken
//     where its key stood under it, whatever guests do elsewhere; the requests keep still; what a co-host can be handed; what the
//     relays really answer; a new invite
//   - a guest's page: a part of another feature may have keys of the same names as the page's own
//   - the lessons: not on a guest's page, not while an event runs; a practice desk sees no take but its own
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, test } from 'node:test';
import { TABLE, VISITED_KEY } from '../../src/device.js';
import { PageEvent } from '../../src/event/event.js';
import { Guest } from '../../src/link/guest.js';
import { linkOf, newSecret } from '../../src/link/invite.js';
import { newKey, publicOf } from '../../src/link/nostr.js';
import { Rig } from '../../src/rig.js';
import { FOLDERS } from '../../src/room.js';
import { base64url } from '../../src/share.js';
import { setupOf } from '../../src/setups.js';
import { t } from '../../src/text.js';
import lessonWords from '../../src/text/lessons/en.json' with { type: 'json' };
import { relay } from '../relay.mjs';
import { sleep, until } from './node-engine.mjs';
import { El, press } from './stand-in-page.mjs';
import { Net } from './stand-in-peer.mjs';

// what needs a page is loaded once the stand-in is there
const { PdHost } = await import('../../src/event/screen.js');
const { Lessons } = await import('../../src/lessons/index.js');
const { show } = await import('../../src/lessons/hand.js');
const { LESSONS } = await import('../../src/lessons/table.js');
const { Recorder } = await import('../../src/recorder.js');
const { CREDITS } = await import('../../src/credits.js');
await import('../../src/event/guest.js');

/** The clocks the screens start: a page keeps them for as long as it is open. */
const clocks = [];
const every = globalThis.setInterval;
globalThis.setInterval = /** @type {any} */ ((...a) => (clocks.push(every(...a)), clocks.at(-1)));
after(() => clocks.forEach(clearInterval));

/** Where the host's lists stand: each at a place of its own, a row 40 px high, its keys 50 px wide side by side. */
const LISTS = { waiting: 0, guests: 1000, requests: 2000 };
El.prototype.getBoundingClientRect = function () {
  const row = this.closest('li[data-id]');
  const top = row ? LISTS[row.parentElement.name] + 40 * row.parentElement.children.indexOf(row) : -1;
  const left = row ? 50 * row.querySelectorAll('button').indexOf(this) : -1;
  return { left, top, right: left + 50, bottom: top + 40 };
};
const middle = (key) => { const b = key.getBoundingClientRect(); return [b.left + 25, b.top + 20]; };

/** The host's screen of an event on the page, and guests who join it. */
async function party() {
  const server = await relay();
  const net = new Net();
  const had = PdHost.parts;
  PdHost.parts = /** @type {any} */ ([]);
  const event = new PageEvent({ rig: new Rig(setupOf(6)), row: TABLE.standard, caps: { peers: true, compress: true }, base: 'https://example.org/patchdeck/', page: new EventTarget(), load: { link: () => import('../../src/link/index.js'), screen: async () => ({ PdHost }) } });
  event.over = { relays: [server.url], connect: net.connect };
  const place = new El('section');
  document.body.append(place);
  event.spots.panel = /** @type {any} */ (place);
  await event.start({ event: 'Garden party', name: 'Asha' });
  const { host, screen } = event;
  const guests = [];
  const join = async (name, as) => {
    const g = new Guest({ link: host.link, name, row: TABLE.standard, relays: [server.url], connect: net.connect, packs: true, store: null });
    guests.push(g);
    await g.join();
    await until(() => g.state === 'waiting', 5000, `${name} waits (${g.state} ${g.why})`);
    const { id } = host.guests.find((x) => x.name === name);
    if (as) {
      host.letIn(id, as);
      await until(() => g.state === 'in', 3000, `${name} is in`);
    }
    return Object.assign(g, { id });
  };
  const row = (id) => screen.querySelector(`li[data-id="${id}"]`);
  return {
    event, host, screen, join, row, server, net,
    key: (id, act) => row(id).querySelector(`[data-act="${act}"]`),
    names: (list) => screen.parts[list].children.map((li) => li.querySelector('.eh-name').textContent),
    guest: (id) => host.guests.find((g) => g.id === id),
    close: () => {
      for (const g of guests) g.leave();
      event.end();
      place.remove();
      server.close();
      PdHost.parts = had;
    },
  };
}

test('the host\'s screen: the key of a row that goes hands the focus to the next row, not to its key, so Enter pressed again, or held, does nothing to anybody else', async () => {
  const p = await party();
  try {
    const [ana, stranger, dev, meera] = [await p.join('Ana'), await p.join('Stranger'), await p.join('Dev'), await p.join('Meera')];
    p.key(ana.id, 'in').focus();
    ana.leave();
    await until(() => !p.guest(ana.id), 3000, 'Ana goes as the host is about to press');
    assert.equal(document.activeElement, p.row(stranger.id), 'the focus is on the next row');
    press(document.activeElement);
    assert.equal(p.guest(stranger.id).state, 'waiting', 'and the press lets nobody in');
    // held on Turn away: the first press is meant, the rest of them go nowhere
    p.key(stranger.id, 'away').focus();
    for (let i = 0; i < 3; i += 1) press(document.activeElement);
    assert.deepEqual(p.host.guests.map((g) => g.name), ['Dev', 'Meera']);
    assert.equal(document.activeElement, p.row(dev.id));
    p.key(meera.id, 'away').focus();
    press(document.activeElement);
    assert.equal(document.activeElement, p.row(dev.id), 'the last one gone: the row that is last now');
    p.key(dev.id, 'away').focus();
    press(document.activeElement);
    assert.equal(document.activeElement, p.screen.parts.waits, 'nobody left: the heading');
  } finally {
    p.close();
  }
});

test('the host\'s screen: a module taken back leaves the focus on the guest, not on the key that takes back the next one', async () => {
  const p = await party();
  try {
    const ravi = await p.join('Ravi', { role: 'play', modules: ['pads', 'drums'] });
    const takes = () => p.row(ravi.id).querySelectorAll('[data-act="take"]');
    assert.equal(takes().length, 2);
    takes()[0].focus();
    for (let i = 0; i < 3; i += 1) press(document.activeElement);
    assert.deepEqual(p.guest(ravi.id).modules.map((m) => m.id), ['drums'], 'one press takes one back');
    assert.equal(document.activeElement, p.row(ravi.id));
  } finally {
    p.close();
  }
});

test('the host\'s screen: what one guest does in a list keeps no key from working that stays where it is; a key that moved under the pointer is not taken, and the screen says why', async () => {
  const p = await party();
  try {
    const [ravi, dev] = [await p.join('Ravi', {}), await p.join('Dev', {})];
    for (const title of ['Slow', 'Fast']) ravi.request(title);
    await until(() => p.names('requests').length === 2, 2000, 'two requests');
    await sleep(450);
    // a vote given and taken back, over and over, moves the requests about
    let [refused, taken, moves] = [0, 0, 0];
    const fast = p.host.requests.find((r) => r.title === 'Fast').id;
    let was = p.names('requests').join();
    for (let i = 0; i < 40; i += 1) {
      if (i % 8 === 0) dev.vote(fast, i % 16 ? 0 : 1);
      await sleep(25);
      if (p.names('requests').join() !== was) (moves += 1), (was = p.names('requests').join());
      const muted = p.guest(dev.id).muted;
      const mute = p.key(dev.id, 'mute');
      press(mute, { at: middle(mute) });
      p.guest(dev.id).muted === muted ? (refused += 1) : (taken += 1);
      if (p.guest(dev.id).muted) p.host.mute(dev.id, false);
    }
    assert.deepEqual([refused, taken], [0, 40], 'every press on Mute is taken');
    assert.ok(moves <= 1, `the requests changed their order ${moves} times in a second`);

    // a list that does move under the pointer: Ravi goes, and Dev's keys come up to where his were
    await sleep(450);
    const at = middle(p.key(ravi.id, 'mute'));
    ravi.leave();
    await until(() => !p.guest(ravi.id), 2000, 'Ravi goes');
    const { settle } = p.screen.parts;
    assert.equal(settle.hidden, true);
    press(p.key(dev.id, 'mute'), { at });
    assert.equal(p.guest(dev.id).muted, false, 'the press was meant for Ravi');
    assert.deepEqual([settle.hidden, settle.textContent, settle.closest('section') === p.screen.parts.guests.closest('section')], [false, t('event.settle'), true]);
    await sleep(450);
    press(p.key(dev.id, 'mute'), { at });
    assert.equal(p.guest(dev.id).muted, true, 'a moment later it is his');
  } finally {
    p.close();
  }
});

test('the host\'s screen: a co-host can be handed the master alone; Take back stands where it takes something; a new invite at the second press', async () => {
  const p = await party();
  try {
    const meera = await p.join('Meera', { role: 'play', modules: ['pads'] });
    const what = () => p.row(meera.id).querySelector('select[name="what"]').options.map((o) => o.getAttribute('value'));
    assert.ok(what().length > 10);
    const role = p.row(meera.id).querySelector('select[name="role"]');
    role.value = 'cohost';
    role.dispatchEvent(new Event('change', { bubbles: true }));
    assert.equal(p.guest(meera.id).role, 'cohost');
    assert.deepEqual([what(), p.row(meera.id).querySelectorAll('[data-act="take"]').length], [['master'], 0]);
    press(p.key(meera.id, 'hand'));
    assert.equal(p.row(meera.id).querySelectorAll('[data-act="take"]').length, 1);
    press(p.key(meera.id, 'take'));
    assert.deepEqual(p.guest(meera.id).modules, []);

    const { link } = p.host;
    const renew = p.screen.querySelector('[data-act="renew"]');
    press(renew);
    assert.equal(p.host.link, link, 'the first press asks');
    press(renew);
    assert.notEqual(p.host.link, link);
    assert.deepEqual([p.screen.parts.href.value, p.screen.parts.note.textContent, p.guest(meera.id).state], [p.host.link, t('event.invite.new'), 'in']);
  } finally {
    p.close();
  }
});

test('the marks on the desk: the lamp of a module answers under the name of whose hand it was, also a co-host\'s on a module somebody else has', async () => {
  const pads = new El('dj-pads');
  pads.setAttribute('module', 'pads');
  document.body.append(pads);
  const p = await party();
  try {
    const [ana, ben] = [await p.join('Ana', { role: 'play', modules: ['pads'] }), await p.join('Ben', { role: 'cohost' })];
    const mark = () => [pads.getAttribute('aria-description'), pads.hasAttribute('data-pd-hand')];
    assert.deepEqual(mark(), [t('event.holds', { names: 'Ana' }), false]);
    ben.act('pads', 'press', 1);
    await until(() => mark()[1], 2000, 'the lamp');
    assert.equal(mark()[0], t('event.holds', { names: 'Ben' }));
    ana.act('pads', 'press', 2);
    await until(() => mark()[0] === t('event.holds', { names: 'Ana' }), 2000, 'her own hand');
  } finally {
    p.close();
    pads.remove();
  }
});

test('the host\'s screen: relays that turn this device away do not find it a guest, and the screen says what is in the way', async () => {
  const p = await party();
  try {
    const line = () => (p.screen.show(), p.screen.parts.finding.textContent);
    await until(() => p.host.finding.good === 1, 3000, 'the relay');
    assert.equal(line(), t('event.find.open', { open: 1, of: 1 }));
    const [one] = p.host.relays.lines;
    for (const [no, words] of [['invalid', 'event.find.clock'], ['blocked', 'event.find.refused'], ['mute', ''], ['duplicate', '']]) {
      one.no = no;
      assert.equal(line(), words ? t(words) : t('event.find.open', { open: 1, of: 1 }), no);
    }
    Object.assign(one, { no: '', open: false });
    assert.equal(line(), t('event.find.none'));
  } finally {
    p.close();
  }
});

test('a guest\'s page: a key of a part that stands in it works that part alone, also where the page has one of the same name', () => {
  let loads = 0;
  Object.defineProperty(location, 'reload', { configurable: true, value: () => (loads += 1) });
  const el = document.createElement('pd-guest');
  document.body.append(el);
  try {
    el.open({ main: document.body, desk: new El('dj-stage'), dress() {}, row: TABLE.standard, caps: { peers: true, camera: true }, ctx: null, changed() {}, own: new Rig(setupOf(1)), control: {} });
    const part = new El('pd-part');
    part.innerHTML = '<button type="button" class="pd-key" name="again">Start the sound again</button><button type="button" class="pd-key" name="leave">Leave it</button>';
    el.parts.more.append(part);
    const said = el.parts.leave.textContent;
    for (const key of part.querySelectorAll('button')) press(key, { at: [1, 1] });
    assert.deepEqual([loads, el.parts.leave.textContent], [0, said]);
    press(el.parts.leave);
    assert.equal(el.parts.leave.textContent, t('guest.leave.sure'), 'the page\'s own still works');
    press(el.parts.again);
    assert.equal(loads, 1);
  } finally {
    el.remove();
  }
});

test('one place in two tabs: the second one says so and asks for nothing; it can take the place over, and then the first one rests; My own desk forgets the place', async () => {
  const had = Object.fromEntries(['sessionStorage', 'WebSocket', 'RTCPeerConnection'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const give = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const kept = JSON.stringify({ link: linkOf('https://example.org/patchdeck/', { secret: newSecret(), host: publicOf(newKey()) }), name: 'Ravi', key: base64url(newKey()), place: base64url(newSecret()), seconds: 120, heard: Date.now() });
  /** A tab's own storage, and no network at all: a relay here is only counted. */
  const store = new Map([['patchdeck.guest', kept]]);
  give('sessionStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  give('WebSocket', class { send() {} close() {} });
  const net = new Net();
  give('RTCPeerConnection', class { constructor() { return net.connect(); } });
  let changed = 0;
  const open = () => {
    const el = document.createElement('pd-guest');
    document.body.append(el);
    el.open({ main: document.body, desk: new El('dj-stage'), dress() {}, row: TABLE.standard, caps: { peers: true, camera: true, compress: true, decompress: true }, ctx: null, changed: () => (changed += 1), own: new Rig(setupOf(1)), control: {} });
    return el;
  };
  const stands = (el) => [el.guest.state, el.guest.why, el.parts.here.hidden, el.busy];
  const [one] = [open()];
  try {
    await until(() => one.guest.state === 'back', 2000, 'the first tab asks for its place');
    assert.deepEqual([stands(one), changed], [['back', '', true, true], 1]);
    // its link is away: nothing is heard, whatever the host said last
    Object.assign(one.guest, { wants: true });
    one.guest.you.sound = 'on';
    one.guest.dispatchEvent(new CustomEvent('change'));
    assert.equal(one.parts.hearSay.textContent, t('guest.listen.waits'));
    const two = open();
    await until(() => two.guest.why === 'elsewhere', 3000, 'the second tab learns of it');
    assert.deepEqual([stands(two), two.guest.relays, two.parts.say.textContent, two.parts.ask.hidden], [['', 'elsewhere', false, false], null, t('link.why.elsewhere'), true]);
    assert.equal(one.guest.state, 'back', 'the first goes on');
    press(two.parts.here);
    await until(() => two.guest.state === 'back' && one.guest.why === 'elsewhere', 2000, 'taken over');
    assert.deepEqual([stands(one), one.guest.relays, one.guest.wants], [['', 'elsewhere', false, false], null, false]);
    assert.ok(store.has('patchdeck.guest'), 'the first tab still knows its way back');
    press(one.parts.home);
    assert.equal(store.has('patchdeck.guest'), false);
    two.guest.leave();
    two.remove();
  } finally {
    one.remove();
    for (const [name, was] of Object.entries(had)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  }
});

test('the lessons are not on a guest\'s page: their first-visit line stays away there, and waits for the person\'s own desk', async () => {
  const kept = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } });
  const line = new El('p');
  line.innerHTML = '<button type="button">Lessons</button>';
  line.setAttribute('id', 'first');
  line.hidden = true;
  document.body.append(line);
  const visit = async (n) => (await import(`../../src/lessons.js?${n}`), [line.hidden, kept.has(VISITED_KEY)]);
  try {
    document.documentElement.toggleAttribute('data-pd-guest', true);
    assert.deepEqual(await visit(1), [true, false], 'an invite opened first is no visit to the desk');
    document.documentElement.removeAttribute('data-pd-guest');
    assert.deepEqual(await visit(2), [false, true]);
  } finally {
    line.remove();
  }
  // and what would open them is not shown there
  const rule = /:root\[data-pd-guest\] :is\((.*)\) \{ display: none !important; \}/.exec(readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8'))?.[1].split(', ') ?? [];
  for (const id of ['#first', '#lessons']) assert.ok(rule.includes(id), `${id} is hidden on a guest's page`);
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
    assert.deepEqual(said, [`${lessonWords['lessons.stopped']} ${lessonWords['lessons.stopped.inputs'].one.replace('{names}', 'Microphone')}`]);
  } finally {
    console.warn = quiet;
    document.createElement = make;
    document.hidden = false;
    app.remove();
  }
});

test('Show me never undoes: a key that switches and stands as the step wants it is not pressed again', async () => {
  globalThis.KeyboardEvent ??= /** @type {any} */ (class extends Event {});
  const key = Object.assign(new El('dj-button'), { text: 'Edit desk', pressed: false, scrollIntoView() {} });
  Object.assign(key, { button: { click: () => (key.pressed = !key.pressed) } });
  key.setAttribute('id', 'edit');
  document.body.append(key);
  const steps = LESSONS.find((l) => l.id === 'desk').steps;
  const work = (step) => show({ document }, /** @type {any} */ ({ step, get: () => undefined }), { calm: true, signal: new AbortController().signal });
  try {
    await work(steps[0]);
    assert.equal(key.pressed, true);
    await work(steps[0]);
    assert.equal(key.pressed, true, 'pressed twice, it stands as it did');
    await work(steps.at(-1));
    assert.equal(key.pressed, false);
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
