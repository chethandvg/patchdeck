// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a person sees while a part of the app is still on its way (the part "waits" of tests/browser/run.mjs). The file that is
// waited for is held back until the test lets it go, so each wait is looked at for as long as it takes and no clock is asked:
//   - Play tapped before the app itself is there: the screen says that it gets ready, nothing moves under the finger, and the music
//     starts by that one tap
//   - a friend who opens an invite sees at once that their friend is looked for, never the first screen of their own
//   - where the app, or the friend's part of it, does not come at all, the page says so and has a key that tries again
//   - Play together, the lessons and the sheet music say that they come, and nothing of it is left once they are there; what is
//     there already opens without a word of waiting
// WebKit has no sound on Windows and no connection between devices: there an early tap ends in the page's words about that.
import { midiFile } from '@chethandvg/web-audio-kit/midi-file.js';

/** No server of others is asked, whichever part starts. */
const ALONE = () => {
  const W = window.WebSocket;
  window.WebSocket = class extends W { constructor() { super('ws://127.0.0.1:9'); } };
  const P = window.RTCPeerConnection;
  if (P) window.RTCPeerConnection = class extends P { constructor(c) { super({ ...c, iceServers: [] }); } };
};
/** What the first screen shows now, in words, and where its key stands. */
const first = (page) => page.evaluate(() => {
  const el = document.getElementById('first');
  const key = document.getElementById('first-play').getBoundingClientRect();
  return { shown: el.checkVisibility(), says: [...el.querySelectorAll('h1 span, p > *, button')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.textContent.trim()), at: [key.x, key.y, key.width].map(Math.round).join() };
});

/** The page has said that it did not load, in its own look (a browser may know of the script before the style is there; it draws nothing until then). */
const FAILS = () => 'fails' in document.getElementById('first').dataset && getComputedStyle(document.getElementById('first')).display === 'grid';

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function waitsRun(name, type, launch, h) {
  const { URL_, check, ready, until } = h;
  const sounds = name !== 'webkit';
  const browser = await type.launch(launch);
  const errors = [];
  /** A page of its own where the files that match `re` wait for let(), or do not come while `gone` is set. */
  const pageOf = async (re) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, serviceWorkers: 'block', ...(name !== 'firefox' && { isMobile: true }) });
    await context.addInitScript(ALONE);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => errors.push(e.message));
    let let_ = () => {};
    const held = { gone: false, asked: 0, go: new Promise((ok) => (let_ = () => ok(undefined))) };
    await page.route(re, async (route) => {
      held.asked += 1;
      if (held.gone) return route.abort();
      await held.go;
      await route.continue();
    });
    return Object.assign(held, { page, let: let_, close: () => context.close() });
  };
  /** Past the first screen, with no sound. */
  const past = async (page) => {
    await page.goto(URL_);
    await ready(page);
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
  };
  const loader = () => [...document.querySelectorAll('.pd-wait')].some((e) => e.checkVisibility({ opacityProperty: true }) && e.textContent.trim().length > 5 && e.querySelectorAll('line').length === 24);
  /** One after the other in a browser, but beside each other where they have nothing in common. @param {(() => Promise<void>)[]} some */
  const beside = (some) => Promise.all(some.map((one) => one()));
  try {
    await beside([
      async () => {
        const w = await pageOf(/\/assets\/main-.*\.js/);
        await w.page.goto(URL_, { waitUntil: 'commit' });
        await w.page.locator('#first-play').waitFor();
        await until(w.page, () => [...document.fonts].some((f) => f.status === 'loaded') && ![...document.fonts].some((f) => f.status === 'loading') && document.querySelectorAll('#ring line').length === 24);
        const before = await first(w.page);
        await w.page.locator('#first-play').tap();
        const waits = await first(w.page);
        const app = await w.page.evaluate(() => !!window.patchdeck);
        w.let();
        const ends = sounds
          ? await until(w.page, () => window.patchdeck?.rig?.get('deck:A')?.deck.playing && window.patchdeck.sound?.ctx.state === 'running' && document.getElementById('first').hidden, null, 30000).then(() => true)
          : await until(w.page, () => window.patchdeck?.ready && !('waits' in document.getElementById('first').dataset)).then(() => true);
        check(name, `a tap on Play before the app is there is not lost: the screen says it gets ready, and ${sounds ? 'the music starts by it' : 'then what this browser cannot do'}`,
          !app && before.says.some((s) => /^Two songs/.test(s)) && !waits.says.some((s) => /^Two songs/.test(s)) && waits.says.some((s) => /ready…$/.test(s)) && ends, JSON.stringify([before.says, waits.says]));
        check(name, 'nothing moves under the finger that tapped it', before.at === waits.at, `${before.at} and ${waits.at}`);
        await w.close();
      },
      async () => {
        const w = await pageOf(/\/assets\/guest-.*\.js/);
        await w.page.goto(`${URL_}#event.b.cutshort`, { waitUntil: 'commit' });
        await w.page.locator('#first').waitFor();
        await until(w.page, () => window.patchdeck !== undefined || document.readyState === 'complete');
        const sees = await first(w.page);
        w.let();
        await until(w.page, () => document.querySelector('pd-guest [name="way"]')?.checkVisibility() && document.getElementById('first').hidden);
        check(name, 'a friend with an invite sees at once that their friend is looked for, never a Play key of their own', sees.shown && sees.says.length === 2 && /friend/.test(sees.says[1]) && !sees.says.includes('Play'), sees.says.join(' / '));
        await w.close();
      },
      async () => {
        const w = await pageOf(/\/assets\/main-.*\.js/);
        w.gone = true;
        await w.page.goto(URL_, { waitUntil: 'commit' });
        await until(w.page, FAILS);
        const sees = await first(w.page);
        w.gone = false;
        w.let();
        await w.page.getByRole('button', { name: 'Try again' }).tap();
        await ready(w.page);
        const again = await first(w.page);
        check(name, 'an app that did not come says so, and its key tries again', sees.says.some((s) => /did not load/.test(s)) && !sees.says.some((s) => /^Two songs/.test(s)) && !again.says.some((s) => /did not load/.test(s)), sees.says.join(' / '));
        await w.close();
      },
      async () => {
        const w = await pageOf(/\/assets\/guest-.*\.js/);
        w.gone = true;
        await w.page.goto(`${URL_}#event.b.cutshort`, { waitUntil: 'commit' });
        await until(w.page, FAILS);
        const sees = await first(w.page);
        await w.page.getByRole('button', { name: 'My own Patchdeck' }).tap();
        await until(w.page, () => window.patchdeck?.ready && !document.documentElement.hasAttribute('data-pd-guest') && document.getElementById('first-play').checkVisibility());
        check(name, "where the friend's page did not come the screen says so, with a way to try again and a way home", sees.says.some((s) => /did not load whole/.test(s)) && sees.says.includes('Try again'), sees.says.join(' / '));
        await w.close();
      },
    ]);
    await beside([
      async () => {
        const w = await pageOf(/\/assets\/screen-.*\.js/);
        await past(w.page);
        await w.page.locator('#together').tap();
        await until(w.page, loader);
        const says = await w.page.locator('#sheet-together .pd-wait').textContent();
        w.let();
        await until(w.page, () => !document.querySelector('.pd-wait') && document.querySelector('pd-together .pt-home')?.checkVisibility());
        // open once more: it is there, so nothing waits
        await w.page.evaluate(() => { document.getElementById('sheet-together').close(); window.waited = 0; new MutationObserver(() => (window.waited += document.querySelectorAll('.pd-wait').length)).observe(document.getElementById('sheet-together'), { childList: true, subtree: true }); });
        await w.page.locator('#together').tap();
        await until(w.page, () => document.querySelector('pd-together .pt-home').checkVisibility());
        const more = await w.page.evaluate(() => [window.waited, window.patchdeck.event.state]);
        check(name, 'Play together says that it comes; once it is there nothing of that is left, and it opens again without', says.length > 5 && (more[0] === 0 || more[1] === 'off'), `${says}; then ${more.join(', ')}`);
        await w.page.evaluate(() => window.patchdeck.event.end());
        await w.close();
      },
      async () => {
        const w = await pageOf(/\/assets\/lessons-.*\.js/);
        await past(w.page);
        await w.page.evaluate(() => document.getElementById('sheet-menu').showModal());
        const key = w.page.locator('#lessons button');
        const was = await key.textContent();
        await key.tap();
        await until(w.page, () => 'busy' in document.querySelector('#lessons button').dataset);
        const says = await key.textContent();
        w.let();
        await until(w.page, () => [...document.querySelectorAll('dialog[open]')].some((d) => d.id !== 'sheet-menu') && !('busy' in document.querySelector('#lessons button').dataset));
        check(name, 'a key whose part is on its way says that it opens, and has its own word back after', says !== was && /…$/.test(says) && (await key.textContent()) === was && w.asked > 0, `${was}, ${says}, ${await key.textContent()}`);
        await w.close();
      },
      async () => {
        const w = await pageOf(/\/assets\/engrave-.*\.js/);
        await past(w.page);
        await w.page.evaluate(() => document.querySelector('#sheet-menu [data-opens="sheet-notes"]').click());
        const tune = midiFile({ schema: 'score@1', title: 'Four', tempo: [{ beat: 0, bpm: 120 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 4, parts: [{ name: 'Tune', role: 'lead', notes: [60, 64, 67, 72].map((midi, i) => ({ beat: i, beats: 1, hz: 440 * 2 ** ((midi - 69) / 12), midi, velocity: 0.8, pan: 0 })) }], made_by: { software: 'a test', version: '1' } });
        await w.page.locator('#sheet-notes-save input[type="file"]').setInputFiles({ name: 'four.mid', mimeType: 'audio/midi', buffer: Buffer.from(tune) });
        await until(w.page, () => !!document.querySelector('.nt-page svg rect') && window.patchdeck.book.count > 0);
        await w.page.evaluate(() => [...document.querySelectorAll('#sheet-notes [name="view"] .dj-key')].at(-1).click());
        await until(w.page, loader);
        const says = await w.page.locator('.nt-page .pd-wait').textContent();
        w.let();
        await until(w.page, () => !!document.querySelector('.nt-page[data-view="sheet"] svg .abcjs-note') && !document.querySelector('.pd-wait'));
        check(name, 'the sheet music says that it comes, and is drawn in place of that', /sheet music/.test(says), says);
        await w.close();
      },
    ]);
    check(name, 'no script error while the page waits', !errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}
