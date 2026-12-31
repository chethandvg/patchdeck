// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Event module, the host's screen (the part "event" of tests/browser/run.mjs; src/modules/event.js, src/event/), Chromium and
// Firefox, on this machine alone: a relay of the tests' own (tests/relay.mjs) and no STUN server. Two pages of the packed app,
// each in a context of its own: one holds the smallest free desk that shows it (deck A, the pads, the recorder, the event) with
// the sound started, the other holds three guests (Guest objects of src/link/, with no screen of theirs).
//   - before Start no file of the event was fetched and the relay had no visitor, and what servers learn stands beside the key
//   - Start by a click: the invite's code reads back as its link; the header's sign says how many are in and wait
//   - a guest who asked for the mix before the sound was started gets it as it starts
//   - a guest waits: said once, no key of the header moves; let in by a click, the pads handed over for some minutes by the row's
//     choices; the pads say whose they are; the guest's hit sounds in the engine and the mark's lamp answers it
//   - mute, May record, a co-host's hand; a request and a vote, Played, Leave out
//   - without internet: a guest's codes shown to a stand-in camera, the answer's codes read off the host's screen, and the view
//     closes by itself once the guest waits
//   - another level: the guests stay, the page says what rests, and Guests in the header opens the host's screen there
//   - a take is given from the recorder's list, and arrives whole
//   - a part of another feature (parts.js) gets what it was promised
//   - Take everything back from the header; Remove at the second press, and the invite is a new one; End event likewise; a host's
//     page that goes tells its guest
//   - at every size nothing scrolls sideways, no target is too small, no key lies over another; Tab reaches every key
import jsQR from 'jsqr';
import { addModule, freeOf } from '../../src/free.js';
import { pixelsOf, qrOf } from '../../src/qr.js';
import { setupOf } from '../../src/setups.js';
import { t } from '../../src/text.js';
import { relay } from '../relay.mjs';

/** The page's camera, a stand-in: the canvas `window.lens`, on which the test puts what it is to see. */
const LENS = () => {
  if (!navigator.mediaDevices) return;
  const lens = /** @type {any} */ (window).lens = Object.assign(document.createElement('canvas'), { width: 480, height: 480 });
  const ctx = lens.getContext('2d');
  ctx.fillRect(0, 0, 480, 480);
  setInterval(() => ctx.fillRect(0, 0, 1, 1), 100); // a stream sends a frame only when its canvas is drawn on
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => lens.captureStream(10) });
};

/** The smallest desk that shows the module's work. */
const DESK = ['pads', 'recorder', 'event'].reduce((desk, type) => /** @type {any} */ (addModule(desk, type)), freeOf(setupOf(1)));

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function eventRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, sizeTo, layoutNow, smallTargets, keyboardWalk, shot, SAID, URL_, SIZES } = h;
  const say = (what, ok, detail = '') => check(name, `event: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const server = await relay();
  const browser = await type.launch(launch);
  const errors = [];
  const open = async (path, init) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${URL_}${path}`);
    await ready(page);
    return page;
  };
  /** What a canvas of a page shows, read as the app's worker reads a picture (jsQR), in Node. */
  const codeOn = async (page, sel) => {
    const { data, w, h: high } = await page.evaluate((s) => {
      const c = /** @type {HTMLCanvasElement} */ (document.querySelector(s));
      return { data: Array.from(/** @type {any} */ (c.getContext('2d')).getImageData(0, 0, c.width, c.height).data), w: c.width, h: c.height };
    }, sel);
    const found = jsQR(Uint8ClampedArray.from(data), w, high);
    return found ? new TextDecoder().decode(Uint8Array.from(found.binaryData)) : null;
  };
  try {
    const host = await open('?level=1', LENS);
    const guests = await open('?level=1');
    const press = (sel) => host.locator(sel).click();
    const act = (what, who) => host.locator(who ? `pd-host li:has(.eh-name:text-is("${who}")) button[data-act="${what}"]` : `pd-host button[data-act="${what}"]`).first().click();
    const wait = (fn, arg, ms = 10000) => until(host, fn, arg, ms);
    const facts = (who) => host.evaluate((n) => [...document.querySelectorAll('pd-host li')].find((li) => li.querySelector('.eh-name')?.textContent === n)?.querySelector('.eh-facts')?.textContent ?? '', who);
    /** A guest of the second page: `link` (else by QR codes alone, with no relay), its name; window.g[name]. */
    const join = (who, link, by = 'relay') => guests.evaluate(async ([n, href, url, how]) => {
      const p = /** @type {any} */ (window).patchdeck;
      const { Guest } = await p.link();
      const g = new Guest({ link: href, name: n, row: p.row, relays: how === 'relay' ? [url] : [], connect: () => new RTCPeerConnection(), packs: p.caps.compress && p.caps.decompress, store: null });
      g.refused = [];
      g.addEventListener('refused', (e) => g.refused.push(e.detail.why));
      (/** @type {any} */ (window).g ??= {})[n] = g;
      return how === 'relay' ? void (await g.join()) : g.showCodes();
    }, [who, link, server.url, by]);
    const guest = (who, state, ms = 20000) => until(guests, ([n, s]) => /** @type {any} */ (window).g[n].state === s, [who, state], ms);
    const link = () => host.locator('pd-host input[name="href"]').inputValue();

    await host.evaluate((desk) => window.patchdeck.useSetup(desk, 0), DESK);
    await host.evaluate((url) => Object.assign(window.patchdeck.event, { over: { relays: [url], connect: () => new RTCPeerConnection() } }), server.url);

    // --- before the start ---
    const before = await host.evaluate(() => ({
      files: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\/assets\/(link|screen)-/.test(n)),
      learns: document.querySelector('dj-event .ev-note')?.textContent ?? '',
      sign: document.querySelector('#event .pd-in')?.textContent,
      keys: [...document.querySelectorAll('#event > .pd-key')].map((k) => getComputedStyle(k).visibility),
    }));
    const learns = ['link.learns.relays', 'link.learns.stun', 'link.learns.host'].every((k) => before.learns.includes(t(/** @type {any} */ (k))));
    say('before Start event no file of it was fetched and no relay was asked, and beside the key stands what the servers of others learn', before.files.length === 0 && server.open === 0 && server.log.length === 0 && learns, { ...before, learns, asked: server.log.length });

    // --- the start ---
    const topOf = () => host.evaluate(() => Math.round(document.querySelector('#desk').getBoundingClientRect().top + scrollY));
    const deskAt = await topOf();
    await host.locator('dj-event input[name="title"]').fill('Garden party');
    await host.locator('dj-event input[name="host"]').fill('Asha');
    await press('dj-event dj-button[name="start"] button');
    await wait(() => window.patchdeck.event.on && window.patchdeck.event.host.finding.open === 1);
    const begun = await host.evaluate(() => ({ focus: document.activeElement?.getAttribute('name'), sign: document.querySelector('#event .pd-in')?.textContent, kept: localStorage.getItem('patchdeck.event'), awake: window.patchdeck.musicOn(), form: document.querySelector('.ev-form').getClientRects().length }));
    say('Start event by a click: the sign says so, the screen may not sleep, the names are kept on the device, the focus goes to the host’s screen and the desk stays where it was', begun.sign === t('event.sign.in', { n: 0 }) && begun.awake && begun.focus === 'title' && begun.form === 0 && begun.kept === '{"event":"Garden party","name":"Asha"}' && (await topOf()) === deskAt, { ...begun, moved: (await topOf()) - deskAt });
    const first = await link();
    say('the QR code of the invite reads back as its link', (await codeOn(host, 'pd-host canvas[name="code"]')) === first && /#event\.b\./.test(first), first.length);

    // --- a guest waits, and is let in ---
    const keysAt = () => host.evaluate(() => JSON.stringify([...document.querySelectorAll('.pd-top button, .pd-top summary')].filter((k) => k.getClientRects().length).map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })));
    const still = await keysAt();
    await join('Ravi', first);
    await guest('Ravi', 'waiting');
    const heard = await soon(host, SAID, t('event.waits', { name: 'Ravi' }), 5000).then(() => true, () => false);
    await wait(() => document.querySelectorAll('pd-host [name="waiting"] li').length === 1);
    say('a guest that waits is said once in words, the sign counts them, and no key of the header moves', heard && (await host.locator('#event .pd-in').textContent()) === `${t('event.sign.in', { n: 0 })} · ${t('event.sign.wait', { n: 1 })}` && (await keysAt()) === still);
    await sleep(500); // the list has just moved: it takes no press for a moment
    await act('in', 'Ravi');
    await guest('Ravi', 'in');
    const chosen = await host.evaluate(() => document.activeElement?.getAttribute('name'));
    await host.locator('pd-host select[name="what"]').selectOption('pads');
    await host.locator('pd-host select[name="minutes"]').selectOption('2');
    await sleep(500);
    await act('hand', 'Ravi');
    await until(guests, () => window.g.Ravi.you.modules[0]?.id === 'pads' && window.g.Ravi.you.modules[0].until > 0, null, 5000);
    await wait(() => document.querySelector('dj-pads')?.hasAttribute('data-pd-guest'));
    const mark = await host.evaluate(() => {
      const el = document.querySelector('dj-pads');
      return { said: el.getAttribute('aria-description'), shown: getComputedStyle(el.querySelector('.dj-m-name'), '::after').content, held: document.querySelector('pd-host .eh-held span').textContent, others: document.querySelectorAll('[data-pd-guest]').length };
    });
    say('let in by a click, the focus on the role; the pads handed over for 2 minutes say whose they are, and the row says the time left', chosen === 'role' && mark.said === t('event.holds', { names: 'Ravi' }) && mark.shown === '"Ravi"' && mark.others === 1 && /^Pads, [12]:\d\d left$/.test(mark.held), { chosen, ...mark });

    // --- the sound starts after a guest asked for the mix ---
    await guests.evaluate(() => window.g.Ravi.listen(true));
    await until(guests, () => window.g.Ravi.you.sound === 'none', null, 5000);
    await wait((said) => document.querySelector('pd-host [name="hearing"]').textContent.includes(said), t('event.hears.nosound', { n: 1, names: 'Ravi' }));
    const silent = await host.locator('pd-host [name="nosound"]').textContent();
    await press('#start button');
    await wait(() => !!window.patchdeck.sound && !window.patchdeck.sound.pending && window.patchdeck.sound.made.has('pads'), null, 30000);
    await host.evaluate(() => window.patchdeck.sound.loading); // the pads' sounds are in the engine: a hit before that is silent
    await until(guests, () => window.g.Ravi.you.sound === 'on', null, 10000);
    const row = await host.evaluate(() => window.patchdeck.row.listeners);
    say('a guest who asked for the mix before the sound was started gets it when it starts; the screen says who hears it and for how many more there is room', silent === t('event.nosound') && (await soon(host, (said) => document.querySelector('pd-host [name="hearing"]').textContent === said, `${t('event.hears', { n: 1, names: 'Ravi' })} ${t('event.hears.more', { n: row - 1 })}`, 3000).then(() => true, () => false)) && (await host.locator('pd-host [name="nosound"]').textContent()) === '', await host.locator('pd-host [name="hearing"]').textContent());

    // --- a hit, and its mark ---
    const hits = () => host.evaluate(() => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('pads').blocks[0]).position; });
    const rest = await hits();
    await host.evaluate(() => { const w = /** @type {any} */ (window); w.lamps = 0; new MutationObserver(() => (w.lamps += Number(document.querySelector('dj-pads').hasAttribute('data-pd-hand')))).observe(document.querySelector('dj-pads'), { attributeFilter: ['data-pd-hand'] }); });
    await guests.evaluate(() => (window.g.Ravi.act('pads', 'press', 2), window.g.Ravi.act('pads', 'lift', 2)));
    await until(host, (was) => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('pads').blocks[0]).position > was; }, rest, 10000);
    await wait(() => window.lamps > 0 && !document.querySelector('dj-pads').hasAttribute('data-pd-hand'));
    say("the guest's hit sounds in the host's engine, and the mark's lamp answers it and goes out", true, { position: await hits() });

    // --- mute, and a co-host ---
    await act('mute', 'Ravi');
    await until(guests, () => window.g.Ravi.you.muted, null, 5000);
    const quiet = await hits();
    await guests.evaluate(() => window.g.Ravi.act('pads', 'press', 3));
    await until(guests, () => window.g.Ravi.refused.at(-1) === 'muted', null, 5000);
    say('muted, their hand does nothing, and the row, the key and the pads say it', (await hits()) === quiet && (await facts('Ravi')).includes(t('event.muted')) && (await host.locator('dj-pads').getAttribute('aria-description')) === t('event.holds.muted', { names: 'Ravi' }));
    await act('mute', 'Ravi');
    await join('Meera', first);
    await guest('Meera', 'waiting');
    await sleep(500);
    await act('in', 'Meera');
    await guest('Meera', 'in');
    await host.locator('pd-host li:has(.eh-name:text-is("Meera")) select[name="role"]').selectOption('cohost');
    await until(guests, () => window.g.Meera.you.role === 'cohost', null, 5000);
    await guests.evaluate(() => window.g.Meera.act('deck:A', 'cue'));
    const visited = await soon(host, (words) => document.querySelector('dj-deck[module="deck:A"]').getAttribute('aria-description') === words, t('event.holds', { names: 'Meera' }), 5000).then(() => true, () => false);
    await wait(() => !document.querySelector('dj-deck[module="deck:A"]').hasAttribute('data-pd-guest'));
    say('a co-host by the role choice: a module says their name while they work it, and no longer a moment after', visited && (await facts('Meera')).startsWith(t('event.does.cohost')));

    // --- a request and a vote ---
    await guests.evaluate(() => (window.g.Ravi.request('Something slow'), window.g.Ravi.request('Something fast')));
    await until(guests, () => window.g.Meera.requests.length === 2, null, 5000);
    await guests.evaluate(() => window.g.Meera.vote(window.g.Meera.requests.find((r) => r.title === 'Something fast').id, 1));
    const asks = () => host.evaluate(() => [...document.querySelectorAll('pd-host [name="requests"] li')].map((li) => `${li.querySelector('.eh-name').textContent}: ${li.querySelector('.eh-facts').textContent}`));
    await soon(host, () => document.querySelector('pd-host [name="requests"] li .eh-name')?.textContent === 'Something fast', null, 5000);
    const listed = await asks();
    await sleep(500);
    await act('played', 'Something fast');
    await wait(() => document.querySelector('pd-host [name="requests"] li .eh-name')?.textContent === 'Something slow');
    const played = await asks();
    await sleep(500);
    await act('drop', 'Something slow');
    await wait(() => document.querySelectorAll('pd-host [name="requests"] li').length === 1);
    say('requests stand by their votes; Played puts one at the end, Leave out takes one off', listed.join() === `Something fast: ${t('event.votes', { n: 2 })} · from Ravi,Something slow: ${t('event.votes', { n: 1 })} · from Ravi` && played[1]?.endsWith(t('event.played.done')) && (await asks()).length === 1, { listed, played });

    // --- without internet: QR codes both ways ---
    const texts = await join('Dev', first, 'codes');
    await act('scan');
    await wait(() => /** @type {any} */ (document.querySelector('.pd > dialog[name="cam"]'))?.open);
    const from = performance.now();
    for (const text of texts) {
      const { pixels, side } = pixelsOf(/** @type {any} */ (qrOf(text)), 5, [0, 0, 0], [255, 255, 255]);
      const was = await host.evaluate(() => document.querySelector('.pd > dialog[name="cam"] [role="status"]').textContent);
      await host.evaluate(([bits, n]) => {
        const lens = /** @type {any} */ (window).lens;
        const image = new ImageData(n, n);
        for (let i = 0; i < bits.length; i += 1) image.data.set(bits[i] === '1' ? [0, 0, 0, 255] : [255, 255, 255, 255], i * 4);
        Object.assign(lens, { width: n, height: n });
        lens.getContext('2d').putImageData(image, 0, 0);
      }, [Array.from({ length: side * side }, (_, i) => (pixels[i * 4] ? '0' : '1')).join(''), side]);
      await wait((said) => { const cam = /** @type {any} */ (document.querySelector('.pd > dialog[name="cam"]')); return !cam.open || cam.querySelector('[role="status"]').textContent !== said; }, was, 15000);
    }
    await wait(() => window.patchdeck.event.screen.codes.open);
    const readIn = performance.now() - from;
    const answers = await host.evaluate(() => window.patchdeck.event.screen.codes.texts);
    const shown = new Set();
    if (answers.length > 1) await press('.pd-code-view button[name="after"]'); // from here on a hand turns them
    for (let i = 0; i < answers.length; i += 1) {
      shown.add(await codeOn(host, '.pd-code-view canvas'));
      if (answers.length > 1) await press('.pd-code-view button[name="after"]');
    }
    await guests.evaluate(async (list) => { for (const text of list) await window.g.Dev.takeCode(text); }, answers);
    await guest('Dev', 'waiting');
    const closed = await soon(host, () => !window.patchdeck.event.screen.codes.open, null, 5000).then(() => true, () => false);
    say("without internet: the camera reads the guest's codes, the screen shows the answer's, and closes once the guest waits", closed && answers.every((a) => shown.has(a)), { asked: texts.length, answered: answers.length, shown: answers.filter((a) => shown.has(a)).length, closed, readIn: Math.round(readIn) });
    const large = await host.evaluate(() => window.patchdeck.event.screen.camera.tracks.every((x) => x.readyState === 'ended'));
    await act('large');
    const size = await host.evaluate(() => { const c = document.querySelector('.pd-code-view canvas').getBoundingClientRect(); const d = document.querySelector('.pd-code-view').getBoundingClientRect(); return { code: Math.round(c.width), square: Math.abs(c.width - c.height) < 1, inside: c.bottom <= d.bottom && d.bottom <= innerHeight, high: innerHeight }; });
    await host.keyboard.press('Escape');
    say('the large code fills the window’s height but for its words, whole and square; Escape closes it, the focus back on its key; the camera is off', large && size.square && size.inside && size.code > size.high * 0.6 && (await host.evaluate(() => document.activeElement?.getAttribute('data-act'))) === 'large', size);

    // --- sizes and keys, with a guest open, one in the line and the pads handed over ---
    const faults = [];
    for (const [w, high] of SIZES) {
      await sizeTo(host, w, high);
      const m = await layoutNow(host);
      const small = (await Promise.all(['dj-event', '#event'].map((s) => smallTargets(host, s)))).flatMap((x) => x.small);
      const over = await host.evaluate(() => {
        const keys = [...document.querySelectorAll('dj-event :is(button, select, input, summary), #event > button')].filter((k) => k.getClientRects().length).map((k) => ({ name: k.getAttribute('aria-label') ?? k.textContent, r: k.getBoundingClientRect(), cut: k.localName === 'button' && k.scrollWidth > k.clientWidth + 1 }));
        return [...keys.filter((k) => k.cut).map((k) => `${k.name}: its word is cut`), ...keys.flatMap((x, i) => keys.slice(i + 1).filter((y) => Math.min(x.r.right, y.r.right) - Math.max(x.r.left, y.r.left) > 1 && Math.min(x.r.bottom, y.r.bottom) - Math.max(x.r.top, y.r.top) > 1).map((y) => `${x.name} over ${y.name}`))];
      });
      const out = [...over, ...m.keys.out.filter((x) => x.startsWith('event:'))]; // the other modules are other parts' to judge
      if (m.sw > m.cw || small.length || out.length) faults.push(`${w}x${high}: ${m.sw - m.cw} px sideways; small ${small.join(' ')}; ${out.join(' ')}`);
      await shot(host.locator('dj-event'), `${name}-event-${w}x${high}`);
      if (w === 1280 || w === 390) await shot(host, `${name}-event-page-${w}`);
    }
    say(`at ${SIZES.length} sizes nothing scrolls sideways, no target is under the least, no key lies over another and no word is cut`, faults.length === 0, faults.join(' | '));
    await sizeTo(host, 1280, 800);
    const stops = (await keyboardWalk(host, 160)).filter((s) => s.where === 'event');
    const wanted = await host.evaluate(() => [...document.querySelectorAll('pd-host button, pd-host select, pd-host input, pd-host summary')].filter((k) => k.getClientRects().length).length);
    say('Tab reaches every key, choice and field of the screen, each with its focus ring', stops.filter((s) => s.kind !== 'power switch').length >= wanted && stops.every((s) => s.ring && s.shown), { stops: stops.length, wanted, bare: stops.filter((s) => !s.ring || !s.shown).map((s) => s.id) });

    // --- a take for the guests ---
    await host.evaluate(() => window.patchdeck.recorder.setFormat('s16'));
    await press('dj-recorder dj-button[name="record"] button');
    await wait(() => window.patchdeck.recorder.seconds > 1);
    await press('dj-recorder dj-button[name="record"] button');
    await wait(() => window.patchdeck.recorder.list.length === 1 && !window.patchdeck.recorder.take, null, 15000);
    await press('dj-recorder button[data-act="give"]');
    await sleep(200); // a window: nobody may record yet, so nothing is offered
    const early = await guests.evaluate(() => window.g.Ravi.recordings.length);
    if (!(await host.locator('pd-host li:has(.eh-name:text-is("Ravi")) button[data-act="record"]').isVisible())) await act('change', 'Ravi');
    await act('record', 'Ravi');
    await until(guests, () => window.g.Ravi.recordings.length === 2, null, 5000);
    const take = await guests.evaluate(async () => {
      const g = window.g.Ravi;
      const out = [];
      for (const r of [...g.recordings]) {
        const parts = [];
        const whole = await g.fetch(r.id, (bytes) => parts.push(bytes.slice()));
        out.push({ name: r.name, bytes: r.bytes, got: parts.reduce((n, x) => n + x.length, 0), whole, head: new TextDecoder().decode(parts[0].slice(0, 4)) });
      }
      return out;
    });
    const bytes = await host.evaluate(() => window.patchdeck.recorder.list[0].bytes);
    say('a take given from the recorder’s list goes, whole and with its played list, to the guest who may record, and to nobody before', early === 0 && take.length === 2 && take.every((x) => x.whole && x.got === x.bytes) && take[0].bytes === bytes && take[0].head === 'RIFF' && (await host.locator('dj-recorder button[data-act="give"]').textContent()) === t('event.give.done'), take);

    // --- another level ---
    await host.evaluate(() => window.patchdeck.useLevel(1));
    await sleep(300);
    const away = await host.evaluate(() => ({ status: document.querySelector('#status').textContent, inside: window.patchdeck.event.counts, sign: !document.querySelector('#event').hidden, there: document.querySelector('#event .pd-ev-panel pd-host') !== null, shown: document.querySelector('pd-host').getClientRects().length }));
    await press('#event button[data-act="guests"]');
    const panel = await host.evaluate(() => ({ shown: document.querySelector('pd-host').getClientRects().length > 0, focus: document.activeElement?.getAttribute('name'), sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    await shot(host, `${name}-event-panel`);
    say('another level drops no guest: the page says what rests, and Guests in the header opens the host’s screen there', away.inside.inside === 2 && away.sign && away.there && away.shown === 0 && /Pads \(Ravi\)/.test(away.status) && panel.shown && panel.focus === 'title' && panel.sideways <= 0 && (await guests.evaluate(() => window.g.Ravi.state)) === 'in', { away, panel });
    await host.evaluate((desk) => window.patchdeck.useSetup(desk, 0), DESK);
    await wait(() => document.querySelector('dj-event pd-host') && document.querySelector('dj-pads').hasAttribute('data-pd-guest'));

    // --- everything back, a removal, the end ---
    await press('#event button[data-act="back"]');
    await until(guests, () => ['Ravi', 'Meera'].every((n) => window.g[n].you.role === 'listen' && !window.g[n].you.modules.length), null, 5000);
    say('Take everything back in the header: every guest only listens, and no module is marked', (await host.locator('[data-pd-guest]').count()) === 0);
    await sleep(500);
    await act('remove', 'Ravi');
    const asked = [await host.locator('pd-host button[data-sure]').count(), await guests.evaluate(() => window.g.Ravi.state)];
    await act('remove', 'Ravi');
    await guest('Ravi', 'ended');
    const second = await link();
    say('Remove takes a guest out at its second press; the invite and its code are new ones', asked.join() === '1,in' && (await guests.evaluate(() => window.g.Ravi.why)) === 'removed' && second !== first && (await codeOn(host, 'pd-host canvas[name="code"]')) === second, { asked });
    await act('end');
    const goesOn = await host.evaluate(() => window.patchdeck.event.on);
    await act('end');
    await guest('Meera', 'ended');
    const over = await host.evaluate(() => ({ why: document.querySelector('dj-event [name="say"]').textContent, form: document.querySelector('.ev-form').getClientRects().length > 0, awake: window.patchdeck.musicOn(), dialogs: document.querySelectorAll('.pd > dialog').length, names: document.querySelector('dj-event input[name="title"]').value }));
    say('End event at its second press: every guest is told, the form is back with its names, the screen may sleep', goesOn && (await guests.evaluate(() => [window.g.Meera.why, window.g.Dev.why].join())) === 'ended,ended' && over.why === t('event.over') && over.form && !over.awake && over.dialogs === 0 && over.names === 'Garden party', over);

    // --- what other features add (parts.js), and the host's page goes ---
    await host.evaluate(() => {
      const w = /** @type {any} */ (window);
      w.added = [];
      customElements.define('test-part', class extends HTMLElement {
        mount(x) { w.added.push(['mount', x.host === w.patchdeck.event.host, x.rig === w.patchdeck.rig, x.sound === w.patchdeck.sound, typeof x.say, this.isConnected]); }
        unmount() { w.added.push(['unmount']); }
      });
      /** @type {any} */ (customElements.get('pd-host')).parts = [{ tag: 'test-part', load: async () => {} }];
    });
    await press('dj-event dj-button[name="start"] button');
    await wait(() => window.patchdeck.event.on && window.patchdeck.event.host.finding.open === 1);
    await wait(() => window.added.length > 0);
    await act('end');
    await act('end');
    const parts = await host.evaluate(() => window.added);
    say('a part another feature adds is mounted with the host, the rig, the sound and the voice, and let go as the event ends', JSON.stringify(parts) === '[["mount",true,true,true,"function",true],["unmount"]]', parts);
    await press('dj-event dj-button[name="start"] button');
    await wait(() => window.patchdeck.event.on && window.patchdeck.event.host.finding.open === 1);
    await join('Ravi', await link());
    await guest('Ravi', 'waiting');
    const problem = await host.evaluate(() => { const s = window.patchdeck.sound; return { refused: s.engine.refused, problem: window.patchdeck.problem }; });
    host.once('dialog', (d) => d.accept()); // the browser asks: leave the page
    await host.goto('about:blank');
    const told = await until(guests, () => window.g.Ravi.state === 'ended' && window.g.Ravi.why, null, 8000).then((x) => x.jsonValue(), () => guests.evaluate(() => `${window.g.Ravi.state} ${window.g.Ravi.why}`));
    say("the host's page goes: its guest is told that the event has ended", told === 'ended', told);
    say('the engine refused nothing', !problem.refused && !problem.problem, problem);
  } catch (err) {
    say('the part ran to its end', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  }
  say('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
}
