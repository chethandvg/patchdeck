// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Playing together (the part "together" of tests/browser/run.mjs), in real pages that find each other over a relay on this machine
// alone (tests/relay.mjs) and then talk straight to each other, as devices do. Everything is done by the keys a person has:
//   - the code on the host's screen reads back as the invite; a friend who opens it is in without a question, picks the drums, and
//     a pad they hit sounds at the host's, with their letter on the part; nobody else can take it meanwhile
//   - a friend with the link waits for the host's yes; they pick something else
//   - Mute, Take it back, the whole desk, a new name, a wished song, leaving and coming back by a reload: each side says what is so
//   - a friend's own desk is as it was once they go home; the host's stop is told
//   - with no relay at all: codes both ways, by the cameras
//   - on the smallest phones everything fits on both sides (fit.mjs's measure)
// A browser that cannot make the connection (WebKit on Windows) says so in words, and nothing else of the app suffers.
import jsQR from 'jsqr';
import { pixelsOf, qrOf } from '../../src/qr.js';
import { relay } from '../relay.mjs';
import { fitsNow } from './fit.mjs';

/** The page's camera, a stand-in: the canvas `window.lens`, on which the test puts what it is to see; the relays, one on this machine; no STUN. */
const STAND_INS = (url) => {
  const W = window.WebSocket;
  window.sockets = 0;
  window.WebSocket = class extends W {
    constructor(u, p) {
      super(String(u).startsWith('wss:') ? url || 'ws://127.0.0.1:9' : u, p);
      window.sockets += 1;
    }
  };
  const P = window.RTCPeerConnection;
  if (P) window.RTCPeerConnection = class extends P { constructor(c) { super({ ...c, iceServers: [] }); } };
  if (!navigator.mediaDevices) return;
  const lens = (window.lens = Object.assign(document.createElement('canvas'), { width: 480, height: 480 }));
  const ctx = lens.getContext('2d');
  ctx.fillRect(0, 0, 480, 480);
  setInterval(() => ctx.fillRect(0, 0, 1, 1), 100); // a stream sends a frame only when its canvas is drawn on
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => lens.captureStream(10) });
};

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function togetherRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const wire = await relay();
  const browser = await type.launch(launch);
  const errors = [];
  const pageOf = async (who, size = [390, 664], url = wire.url) => {
    const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: size[0] < 900, colorScheme: 'dark', ...(name !== 'firefox' && { isMobile: size[0] < 900 }) });
    await context.addInitScript(STAND_INS, url);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    return page;
  };
  const words = (page) => page.evaluate(() => [...document.querySelectorAll('.pd-toast, dialog[open] [role="status"], [name="say"]')].filter((el) => el.checkVisibility()).map((el) => el.textContent.trim()).filter(Boolean).join(' | '));
  const told = async (page, pattern) => soon(page, (re) => [...document.querySelectorAll('.pd-toast, .pd-say, .gu-say')].some((el) => el.checkVisibility() && new RegExp(re).test(el.textContent)), pattern, 6000).then(() => true, () => false);
  /** What a canvas shows, read as the app's own reader reads a picture, in Node. */
  const codeOn = async (page, sel) => {
    const { data, w, high } = await page.evaluate((s) => {
      const c = [...document.querySelectorAll(s)].find((el) => el.checkVisibility());
      return { data: Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), w: c.width, high: c.height };
    }, sel);
    const found = jsQR(Uint8ClampedArray.from(data), w, high);
    return found ? new TextDecoder().decode(Uint8Array.from(found.binaryData)) : null;
  };
  /** Holds a code in front of a page's camera. */
  const holdUp = async (page, text) => {
    const { pixels, side } = pixelsOf(/** @type {any} */ (qrOf(text)), 5, [0, 0, 0], [255, 255, 255]);
    await page.evaluate(([bits, n]) => {
      const image = new ImageData(n, n);
      for (let i = 0; i < bits.length; i += 1) image.data.set(bits[i] === '1' ? [0, 0, 0, 255] : [255, 255, 255, 255], i * 4);
      Object.assign(window.lens, { width: n, height: n });
      window.lens.getContext('2d').putImageData(image, 0, 0);
    }, [Array.from({ length: side * side }, (_, i) => (pixels[i * 4] ? '0' : '1')).join(''), side]);
  };
  const host = await pageOf('host');
  const guest = (page) => page.evaluate(() => { const g = window.patchdeck.guest; return { state: g.guest?.state, page: g.page, role: g.guest?.you.role, has: g.guest?.you.modules.map((m) => m.id) ?? [], why: g.guest?.why ?? '', host: g.guest?.host ?? '' }; });
  const at = (page, which) => until(page, (w) => window.patchdeck.guest?.page === w, which, 15000);
  const guests = () => host.evaluate(() => window.patchdeck.event.host.guests.map((g) => ({ id: g.id, name: g.name, state: g.state, role: g.role, has: g.modules.map((m) => m.id) })));
  const sheet = async () => { if (!(await host.evaluate(() => document.getElementById('sheet-together').open))) await host.click('#together'); };
  const shut = () => host.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const act = async (what) => { await sleep(450); await host.locator(`#sheet-together [data-act="${what}"]`).first().click(); }; // (a key that just came into place waits a moment)
  const fits = [];
  const fit = async (page, what, sizes = [[320, 454], [568, 232], [390, 664]]) => {
    const was = page.viewportSize();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const wrong of await fitsNow(page)) fits.push(`${what}, ${width}x${height}: ${wrong}`);
    }
    await page.setViewportSize(was);
    await fitsNow(page);
  };
  try {
    await host.goto(URL_);
    await ready(host);
    if (!(await host.evaluate(() => !!window.RTCPeerConnection))) {
      await host.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
      await host.click('#together');
      await sleep(600);
      const wrong = await host.evaluate(() => document.querySelector('#sheet-together [name="wrong"]')?.textContent ?? document.querySelector('.pd-toast')?.textContent ?? '');
      return say('a browser that cannot connect devices says so in words', wrong.length > 20 && !errors.length, wrong || errors.join(' | '));
    }
    await host.locator('#first-play').tap();
    await until(host, () => window.patchdeck.sound?.ctx.state === 'running' && document.getElementById('first').hidden, null, 15000);
    await sleep(800);

    // --- the code ------------------------------------------------------------------------------------------------
    await host.click('#together');
    await until(host, () => !!window.patchdeck.event.host?.code, null, 10000);
    await until(host, () => window.patchdeck.event.host.finding.good, null, 10000);
    await fit(host, 'the code');
    await until(host, () => !document.querySelector('#sheet-together canvas[name="code"]').hasAttribute('data-none'));
    const code = await host.evaluate(() => window.patchdeck.event.host.code);
    const read = await codeOn(host, '#sheet-together canvas[name="code"]');
    say('two taps from the music to a code, and it reads back as the invite', read === code, `${code.length} letters`);

    const ravi = await pageOf('Ravi');
    const came = Date.now();
    await ravi.goto(code);
    await at(ravi, 'pick');
    const inMs = Date.now() - came;
    say('who scans the code is in without a question, and picks what to play', (await guest(ravi)).state === 'in', `${inMs} ms from opening the page`);
    await fit(ravi, 'what to play');
    const offered = await ravi.locator('pd-guest [data-pick]').evaluateAll((keys) => keys.map((k) => k.dataset.pick));
    say('the drums, the keys and only listening are offered', ['pads', 'instrument', ''].every((x) => offered.includes(x)), offered.join());
    await ravi.click('pd-guest [data-pick="pads"]');
    await at(ravi, 'play');
    await until(host, () => window.patchdeck.event.host.guests[0]?.modules.some((m) => m.id === 'pads'));
    await host.evaluate(() => (document.querySelectorAll('dialog[open]').forEach((d) => d.close()), window.patchdeck.sound.hits.clear()));
    await sleep(300);
    const hit = Date.now();
    await host.evaluate(() => window.patchdeck.book.start()); // what a friend plays is written down too
    await ravi.locator('dj-pads [name="pads"] button').nth(2).tap();
    const heard = await soon(host, () => [...window.patchdeck.sound.hits.keys()].some((k) => k.startsWith('pads')), null, 4000).then(() => true, () => false);
    const hitMs = Date.now() - hit;
    const noted = await host.evaluate(() => { const { book } = window.patchdeck; book.stop(); const p = book.parts.get('pads'); const n = p ? p.notes.map((x) => x.drum) : []; book.clear(); return n; });
    say("a friend's hit stands in the host's written notes", noted.join() === 'hat-closed', noted.join());
    const letter = await host.evaluate(() => ({ row: document.querySelector('#dock [data-part="pads"] .pd-who')?.textContent ?? '', top: document.querySelector('#together .pd-who')?.textContent ?? '' }));
    say("a pad the friend hits sounds at the host's, whose keys show the friend's letter", heard && !!letter.row && letter.row === letter.top, `${hitMs} ms with the test's own way; ${JSON.stringify(letter)}`);
    await fit(ravi, "the friend's drums");

    // --- the link ------------------------------------------------------------------------------------------------
    await sheet();
    const link = await host.evaluate(() => window.patchdeck.event.host.link);
    const mira = await pageOf('Mira', [1280, 800]);
    await mira.goto(link);
    await until(mira, () => window.patchdeck.guest?.guest?.state === 'waiting', null, 15000);
    const asks = await host.evaluate(() => document.querySelector('#sheet-together [name="waits"]').textContent);
    await fit(host, 'somebody waits');
    say('who has the link waits, is told so, and the host is asked by name', /join/.test(asks) && (await words(mira)).length > 10, `${asks.slice(0, 60)}; ${await words(mira)}`);
    await act('in');
    await at(mira, 'pick');
    const taken = await mira.locator('pd-guest [data-pick="pads"]').evaluate((k) => ({ off: k.getAttribute('aria-disabled'), by: k.querySelector('small')?.textContent ?? '' }));
    say('a part in a friend’s hands says whose it is, and while the desk takes another of it, a second friend may play it too', taken.off === null && / /.test(taken.by), taken);
    await mira.click('pd-guest [data-pick="instrument"]');
    await at(mira, 'play');
    await fit(host, 'two friends');

    // --- the host's hand ------------------------------------------------------------------------------------------------
    const first = (await guests()).find((g) => g.has.includes('pads'));
    const open = async (id) => { await sleep(450); await host.locator(`#sheet-together [data-act="friend"][data-id="${id}"]`).click(); };
    await open(first.id);
    await fit(host, "a friend's page");
    await act('mute');
    const hushed = await told(ravi, 'quiet|muted|off for now|cannot|stopped') ;
    await host.evaluate(() => window.patchdeck.sound.hits.clear());
    await ravi.locator('dj-pads [name="pads"] button').nth(2).tap({ force: true }).catch(() => {});
    await sleep(500);
    const silent = await host.evaluate(() => ![...window.patchdeck.sound.hits.keys()].some((k) => k.startsWith('pads')));
    say('Mute: the friend’s hits do nothing', silent, hushed ? 'and they are told' : await ravi.evaluate(() => document.querySelector('.pd-foot')?.textContent ?? ''));
    await act('mute');
    await act('whole');
    await until(ravi, () => window.patchdeck.guest.guest.you.role === 'cohost');
    await until(ravi, () => window.patchdeck.frame.parts.includes('songs') && !!document.querySelector('[module="cross"]'), null, 8000);
    await ravi.evaluate(() => window.patchdeck.frame.show('songs'));
    await shut();
    const was = await host.evaluate(() => window.patchdeck.rig.get('cross').controls.value);
    const cap = ravi.locator('[module="cross"] dj-fader input').first();
    await cap.focus();
    for (let i = 0; i < 6; i += 1) await ravi.keyboard.press(was > 0.5 ? 'PageDown' : 'PageUp');
    const moved = await soon(host, (v) => Math.abs(window.patchdeck.rig.get('cross').controls.value - v) > 0.2, was, 4000).then(() => true, () => false);
    await fit(ravi, 'the whole desk at a friend’s');
    say('with the whole desk a friend moves the slider of the songs, and it moves at the host’s', moved, `from ${was}`);
    await sheet();
    await open(first.id).catch(() => {});
    await act('back');
    await until(ravi, () => window.patchdeck.guest.guest.you.role === 'listen');
    say('Take it back: the friend’s page goes back to what there is to pick', ['pick', 'hear'].includes((await guest(ravi)).page), await guest(ravi));

    // --- the friend's own ------------------------------------------------------------------------------------------------
    await act('turn').catch(() => {});
    await ravi.click('#sheet-me:not([open]) , pd-guest [name="named"]', { timeout: 3000 }).catch(() => ravi.click('.pd-menu'));
    await ravi.fill('#sheet-me [name="who"]', 'Asha');
    await ravi.keyboard.press('Enter');
    await ravi.evaluate(() => document.activeElement?.blur());
    await until(host, () => window.patchdeck.event.host.guests.some((g) => g.name === 'Asha'), null, 5000);
    await fit(ravi, "the friend's own sheet");
    await ravi.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    say('a friend’s new name stands at the host’s', (await host.evaluate(() => document.querySelector('#sheet-together').textContent)).includes('Asha'));
    await ravi.locator('pd-guest [data-opens="sheet-wish"]').filter({ visible: true }).first().click();
    await ravi.fill('#sheet-wish [name="song"]', 'Something slow');
    await ravi.keyboard.press('Enter');
    await until(host, () => window.patchdeck.event.host.requests.some((r) => r.title === 'Something slow'), null, 5000);
    await sleep(300);
    say('a song a friend asks for stands in the host’s list, with Find it', await host.evaluate(() => /Something slow/.test(document.querySelector('#sheet-together [name="asks"]').textContent)));
    await fit(host, 'with a wish');
    await ravi.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));

    // --- away and back ------------------------------------------------------------------------------------------------
    const before = (await guests()).length;
    const reload = Date.now();
    await mira.reload();
    await until(mira, () => window.patchdeck.guest?.guest?.state === 'in' && window.patchdeck.guest.page === 'play', null, 20000);
    const back = await guest(mira);
    say('a reload brings a friend back to the same part, with no question and no second of them', back.has.join() === 'instrument' && (await guests()).length === before, `${Date.now() - reload} ms; ${before} friends`);
    await shut();
    await host.evaluate(() => window.patchdeck.sound.hits.clear());
    await mira.keyboard.press('KeyC');
    const plays = await soon(host, () => window.patchdeck.rig.get('instrument').notes.size > 0 || [...window.patchdeck.sound.hits.keys()].some((k) => k.startsWith('instrument')), null, 4000).then(() => true, () => false);
    say('and their keys sound at the host’s again', plays);

    // --- leaving ------------------------------------------------------------------------------------------------
    await mira.evaluate(() => window.patchdeck.guest.parts.leave.click());
    await mira.locator('.pd-toast button').click();
    await until(mira, () => window.patchdeck?.ready && !window.patchdeck.guest && !document.documentElement.hasAttribute('data-pd-guest'), null, 20000);
    const home = await mira.evaluate(() => ({ hash: location.hash, parts: window.patchdeck.frame.parts.length }));
    await until(host, (n) => window.patchdeck.event.host.guests.length < n, before, 6000);
    say('Leave is asked once, brings the friend to their own desk, and the host is told', home.hash === '' && home.parts >= 3, { ...home, host: await words(host) });
    await sheet();
    await act('turn');
    await fit(host, 'more');
    await act('end');
    await until(ravi, () => window.patchdeck.guest.guest.state === 'ended', null, 8000);
    const ended = await words(ravi);
    await fit(ravi, 'it is over');
    const offAgain = await host.evaluate(() => ({ on: window.patchdeck.event.on, letters: document.querySelectorAll('#dock .pd-who, #together .pd-who').length }));
    say('the host stops: the friend is told, and no letter stays at the host’s', ended.length > 10 && !offAgain.on && offAgain.letters === 0, { ended, ...offAgain });
    await ravi.context().close();
    await mira.context().close();

    // --- with no relay: codes both ways ------------------------------------------------------------------------------------------------
    await shut();
    await host.click('#together');
    await until(host, () => !!window.patchdeck.event.host?.code, null, 10000);
    const near = await host.evaluate(() => window.patchdeck.event.host.code);
    const dev = await pageOf('Dev', [390, 664], '');
    await dev.goto(near);
    await until(dev, () => window.patchdeck.guest?.guest?.state === 'finding', null, 15000);
    await dev.locator('pd-guest [name="offline"]').click({ timeout: 15000 });
    await until(dev, () => window.patchdeck.guest.codes.open, null, 15000);
    await fit(dev, 'the friend’s codes');
    const texts = await dev.evaluate(() => window.patchdeck.guest.codes.texts);
    await act('turn');
    await act('scan');
    await until(host, () => document.querySelector('.pd > dialog[name="cam"]')?.open);
    for (const text of texts) {
      const said = await host.evaluate(() => document.querySelector('.pd > dialog[name="cam"] [role="status"]').textContent);
      await holdUp(host, text);
      await until(host, (x) => { const cam = document.querySelector('.pd > dialog[name="cam"]'); return !cam.open || cam.querySelector('[role="status"]').textContent !== x; }, said, 15000);
    }
    await until(host, () => document.querySelector('pd-together').codes.open, null, 15000);
    await fit(host, 'the host’s answer');
    const codeSizes = [];
    for (const [width, height] of [[320, 454], [568, 232], [390, 664]]) {
      await host.setViewportSize({ width, height });
      await fitsNow(host);
      codeSizes.push(await host.evaluate(() => Math.round(document.querySelector('.pd-code-view canvas').getBoundingClientRect().width)));
    }
    say('a code is large enough for a camera at every size', codeSizes.every((x) => x > 180), codeSizes.join(', '));
    const answers = await host.evaluate(() => document.querySelector('pd-together').codes.texts);
    const shown = new Set();
    for (let i = 0; i < answers.length + 1; i += 1) {
      shown.add(await codeOn(host, '.pd-code-view canvas'));
      if (answers.length > 1) await host.locator('.pd-code-view button[name="after"]').filter({ visible: true }).click();
    }
    await dev.evaluate(() => window.patchdeck.guest.codes.close());
    await until(dev, () => document.querySelector('.pd > dialog[name="cam"]')?.open, null, 8000);
    for (const text of answers) {
      const said = await dev.evaluate(() => document.querySelector('.pd > dialog[name="cam"] [role="status"]').textContent);
      await holdUp(dev, text);
      await until(dev, (x) => { const cam = document.querySelector('.pd > dialog[name="cam"]'); return !cam.open || cam.querySelector('[role="status"]').textContent !== x; }, said, 15000);
    }
    await until(dev, () => window.patchdeck.guest.guest.state === 'in', null, 20000);
    const closed = await soon(host, () => !document.querySelector('pd-together').codes.open, null, 5000).then(() => true, () => false);
    say('without internet two phones find each other by codes both ways, each read by the other’s camera', answers.every((a) => shown.has(a)) && closed, { asked: texts.length, answered: answers.length, closed });

    say('on the smallest phones everything of it fits, on both sides', !fits.length, fits.slice(0, 8).join(' | '));
    say('no script error on any page', !errors.length, errors.slice(0, 4).join(' | '));
  } catch (err) {
    const pages = await Promise.all(browser.contexts().flatMap((c) => c.pages()).map(async (p, i) => { await p.screenshot({ path: h.here(`_shots/together-${name}-${i}.png`) }).catch(() => {}); return words(p).catch(() => '?'); }));
    throw new Error(`${String(err.message).split('\n')[0]} (the pages say: ${pages.join(' / ')}; errors: ${errors.join(' | ')}; fits: ${fits.slice(0, 6).join(' | ')})`, { cause: err });
  } finally {
    await browser.close();
    await wire.close?.();
  }
}
