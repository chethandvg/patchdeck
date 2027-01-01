// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// New versions of the app in real browsers (the part "update" of tests/browser/run.mjs): a first visit is never offered one, and one
// that arrives while pages are open waits for a tap.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../../scripts/serve.mjs';

/** What the page's one line says now. */
const line = (page) => page.evaluate(() => document.querySelector('.pd-toast span')?.textContent ?? '');
/** Starts the sound; whether it started, and what the page says (or the technical words). */
const start = (page) => page.evaluate(async () => { await window.patchdeck.startSound().catch(() => {}); return [!!window.patchdeck.sound, String(window.patchdeck.problem ?? '')]; });
const tap = (page) => page.evaluate(() => document.getElementById('update').click());

/**
 * A first visit offers no update: the version that installs then is the first one. WebKit still names it as the one that waits
 * while it takes over, so a page that asked only for a waiting version offered one on most first visits: six in a row are tried.
 */
export async function firstVisitRun(name, type, launch, h) {
  const { URL_, check, ready, until, sleep } = h;
  const browser = await type.launch(launch);
  const said = [];
  for (let i = 0; i < 6; i += 1) {
    const context = await browser.newContext({ viewport: { width: 800, height: 700 } });
    const page = await context.newPage();
    await page.goto(URL_);
    await ready(page);
    await until(page, () => !!navigator.serviceWorker.controller, null, 15000);
    await sleep(500);
    said.push(await page.evaluate(() => (document.getElementById('update').hidden ? '' : document.querySelector('.pd-toast span')?.textContent)));
    await context.close();
  }
  check(name, 'six first visits, the app kept for offline use in each: none offers an update', said.every((x) => !x), said.map((x) => x || 'none').join(', '));
  await browser.close();
}

/**
 * A new version arrives while two pages are open (sw.js, main.js). It waits: the open pages keep the
 * version they were loaded with, and Start sound works in them. One page taps Update and reloads into
 * the new version. The other, now under the new service worker, is told so and still starts its sound;
 * the files of the version it was loaded with are kept, so (Chromium, with the browser's own cache emptied
 * and no network) it still loads a track the Library kept, which takes a worker file it had not asked for
 * before. The server sends max-age=600, so the browser's own cache still holds the old page and scripts:
 * the new version's offline copy must be the new files all the same, byte for byte, and the app must open
 * offline once that cache is gone. A third version then deletes the first one's files and keeps the second's.
 * A fourth version that waits and is replaced by a fifth before it ever ran is deleted when the fifth takes over, and the
 * third, in use until then, is kept. A first visit, whose worker waits only for a moment with none in use yet, is never
 * offered Update. (That an update never lands while music plays is the part "library", which measures a deck's place by the clock.)
 */
export async function updateRun(name, type, launch, h) {
  const { CACHE, FILES, OFFERS, analysed, check, newVersion, onto, ready, state, until } = h;
  const v2 = newVersion('v2');
  const v3 = newVersion('v3', v2);
  const v4 = newVersion('v4', v3);
  const v5 = newVersion('v5', v4);
  // a server of its own, on a port the system picks: it changes folders under this part's pages only
  const server = await serve(0, undefined, CACHE);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const open = async () => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url);
    await ready(p);
    return p;
  };
  try {
    // A first visit is never offered Update, also when the page sees a controller from the moment it asks for its
    // worker, before the registration says that worker is active (WebKit offered it on first visits side by side).
    // In a context of its own, so the pages below still make their own first visit.
    const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await fresh.addInitScript(() => {
      const box = ServiceWorkerContainer.prototype;
      const { get } = Object.getOwnPropertyDescriptor(box, 'controller');
      const { register } = box;
      let asked = false;
      Object.defineProperty(box, 'controller', { configurable: true, get() { return get.call(this) ?? (asked ? {} : null); } });
      box.register = function (...args) {
        asked = true;
        return register.apply(this, args);
      };
    });
    await fresh.addInitScript(OFFERS);
    const first = await fresh.newPage();
    first.on('pageerror', (e) => errors.push(`first visit: ${e.message}`));
    await first.goto(url);
    await ready(first);
    // until its worker is activated: the offer comes, if at all, when the worker is installed, before that
    const firstVisit = await first.evaluate(() => Promise.race([
      navigator.serviceWorker.ready.then(({ active: w }) => w.state === 'activated' || new Promise((done) => w.addEventListener('statechange', () => w.state === 'activated' && done(true)))),
      new Promise((done) => setTimeout(() => done(false), 15000)),
    ]).then((activated) => ({ activated, offered: window.offered, shown: !document.getElementById('update').hidden, said: document.querySelector('.pd-toast span')?.textContent ?? '' })));
    await fresh.close();
    check(name, 'a first visit is never offered Update, also when the page sees its controller before the registration says its worker is active', firstVisit.activated && !firstVisit.offered && !firstVisit.shown && !/new version/.test(firstVisit.said), JSON.stringify(firstVisit));
    const a = await open();
    await until(a, () => !!navigator.serviceWorker.controller, null, 15000);
    // a track the Library keeps (its copy written and its analysis made by the first page), so the second page has read no file yet
    await a.setInputFiles('pd-tracks input[name="pick"]', `${FILES}/kept-one.wav`);
    await until(a, () => [...window.patchdeck.tracks.list.values()].some((e) => e.stored !== undefined), null, 15000);
    await analysed(a, 'kept-one.wav');
    const b = await open();
    server.root = v2;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    const offered = await line(a);
    const [aOn, aSaid] = await start(a);
    check(name, 'a new version waits: the open page offers Update, and Start sound works there', /new version/.test(offered) && aOn, `${aSaid}; "${offered}"`);
    const reloaded = a.waitForEvent('load');
    await tap(a);
    await reloaded;
    await ready(a);
    const [a2On, a2Said] = await start(a);
    const versions = () => a.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('patchdeck-')).map((k) => k.replace(/^patchdeck-[0-9a-f]+/, 'v1')));
    const kept = await versions();
    check(name, 'Update: the page reloads into the new version, its sound starts, and the files of the version before are kept for the pages still open on it', a2On && kept.join() === 'v1,v1-v2', `${a2Said}; kept: ${kept.join(', ')}`);
    const said = await line(b);
    const [bOn, bSaid] = await start(b);
    check(name, 'a page left open while another took the update is told so, and its sound still starts', bOn && /updated in another tab/.test(said), `${bSaid}; "${said}"`);
    if (name === 'chromium') {
      // the page left on the first version loads a kept track for the first time: its file-reading worker is a file of the
      // first version only, asked for now, with the browser's own cache emptied and no network
      await (await context.newCDPSession(b)).send('Network.clearBrowserCache');
      await context.setOffline(true);
      await onto(b, { A: 'kept-one.wav' });
      const left = await b.evaluate(() => ({ loaded: window.patchdeck.rig.get('deck:A').deck.track.loaded, title: window.patchdeck.rig.get('deck:A').deck.track.title }));
      await context.setOffline(false);
      check(name, 'the page left on the old version, with the browser\'s HTTP cache emptied and no network, loads a track the Library kept: the old version\'s files are still there', left.loaded && left.title === 'kept-one', JSON.stringify(left));
    }
    await b.close();
    const held = await a.evaluate(async () => {
      const out = {};
      for (const key of (await caches.keys()).filter((k) => k.endsWith('-v2'))) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) {
          const sum = await crypto.subtle.digest('SHA-256', await (await cache.match(req)).arrayBuffer());
          out[decodeURIComponent(new URL(req.url).pathname)] = Array.from(new Uint8Array(sum), (x) => x.toString(16).padStart(2, '0')).join('');
        }
      }
      return out;
    });
    const stale = Object.entries(held).filter(([path, sum]) => sum !== state(join(v2, path.endsWith('/') ? `${path}index.html` : path)).sha256);
    check(name, 'Update: the offline copy is the new version, byte for byte, although the browser kept the old files (max-age=600)', Object.keys(held).length > 0 && stale.length === 0, stale.length ? `old in the new copy: ${stale.map(([p]) => p).join(', ')}` : `${Object.keys(held).length} files`);
    if (name === 'chromium') {
      // as when the ten minutes have run out: the browser's HTTP cache emptied, then no network
      await (await context.newCDPSession(a)).send('Network.clearBrowserCache');
      await context.setOffline(true);
      await a.reload().catch(() => {});
      const opened = await ready(a).then(() => true, () => false);
      await context.setOffline(false);
      check(name, 'after the update, with the browser\'s HTTP cache emptied: the app opens offline', opened);
    }
    // a third version: the first one's files go, the second's stay
    server.root = v3;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    const again = a.waitForEvent('load');
    await tap(a);
    await again;
    await ready(a);
    const [a3On, a3Said] = await start(a);
    const third = await versions();
    check(name, 'a third version: the first one\'s files are deleted, the second\'s are kept, and the sound starts', a3On && third.join() === 'v1-v2,v1-v2-v3', `${a3Said}; kept: ${third.join(', ')}`);
    // a fourth version waits, and a fifth replaces it before it ever ran: when the fifth takes over, the version in use
    // (the third, which sw.js wrote down as it took over) stays, and the fourth goes with the rest
    server.root = v4;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    server.root = v5;
    const replaced = await a.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const was = reg.waiting;
      await reg.update();
      for (let n = 0; n < 200 && !(was.state === 'redundant' && reg.waiting && reg.waiting !== was); n += 1) await new Promise((r) => setTimeout(r, 100));
      return was.state;
    });
    const fifth = a.waitForEvent('load');
    await tap(a);
    await fifth;
    await ready(a);
    const fifthKept = await versions();
    check(name, 'a version that waited and was replaced before it ever ran is deleted when the newer one takes over; the version in use stays', replaced === 'redundant' && fifthKept.join() === 'v1-v2-v3,v1-v2-v3-v4-v5', `the fourth: ${replaced}; kept: ${fifthKept.join(', ')}`);
  } catch (err) {
    check(name, 'the update run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (update run)', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
  for (const folder of [v2, v3, v4, v5]) rmSync(folder, { recursive: true, force: true });
}
