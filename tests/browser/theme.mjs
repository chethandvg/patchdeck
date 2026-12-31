// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The body colour editor and the visitor mode on the page (the part "theme"; Chromium and Firefox).
// The editor: nothing of it is fetched before it is asked for; opened from Settings by the keys; a slider by the keys, a hand and
// its number, a colour code; where it stops the panel says the rule, and the colours the screen then shows hold it; Make it
// readable, Undo, Back to the start; a quick hand never flashes the desk; the name, a copy, Delete at its second press; the
// shared file is the kept colour; after a reload it is worn, and the colour today's app kept is in the list; a second tab of the app
// and this one take nothing of each other's away; at every form of the
// desk the panel leaves at least half of the window to the desk, nothing scrolls sideways and all of the desk can be scrolled clear
// of it.
// The visitor mode, in the real full screen: only the modules allowed, no key of the owner's; back to the start with no hand;
// Staff held and the code, wrong and right; a page loaded again stands in it and brings its tracks back with the first hand; the
// key combination; a phone that scans the invite is let in and has a module with nobody at the host's screen; Back stays on the page;
// begun by a double click it is one mode, and leaves whole; an open microphone closes as it begins, the pads show no key that opens
// one, only the decks allowed can be loaded or marked, and the owner's cue points of every track are as they were; it closes the
// colour editor; the Library's search and order go back with the desk and are not kept; its event has a name of its own, and a
// phone in it is not asked for a track.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { addModule, freeOf } from '../../src/free.js';
import { setupOf } from '../../src/setups.js';
import { lookOf, seedsOf } from '../../src/theme-file.js';
import { fromText } from '../../src/share.js';
import { HOLD_MS } from '../../src/visitors.js';
import { MATCH } from '../beat-track.mjs';
import { relay } from '../relay.mjs';
import { builtInSeeds } from '../theme-seeds.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
const FORMS = [[320, 700], [390, 844], [844, 390], [768, 1024], [1280, 800], [1920, 1080], [3440, 1080], [1080, 1920]];

/** What the panel says and the colour worn. */
const LOOK = () => {
  const part = (/** @type {string} */ n) => document.querySelector(`.pd-th [name="${n}"]`);
  const style = getComputedStyle(document.documentElement);
  return { say: part('say')?.textContent ?? '', which: part('which')?.selectedOptions[0]?.textContent, body: style.getPropertyValue('--seed-body'), chosen: document.querySelector('#theme [aria-checked="true"]')?.textContent.trim(), undo: part('undo')?.getAttribute('aria-disabled') };
};
/** The contrast of two role tokens as the screen shows them, on the page as it is. */
const SHOWN = (/** @type {[string, string]} */ pair) => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const [x, y] = pair.map((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    ctx.fillStyle = getComputedStyle(probe).color;
    probe.remove();
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/**
 * @param {string} name The browser.
 * @param {import('playwright').BrowserType} type
 * @param {object} launch
 * @param {Record<string, any>} h The runner's helpers (run.mjs).
 */
export async function themeRun(name, type, launch, h) {
  const { check, ready, until, sleep, smallTargets, analysed, rowOf, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `theme: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const browser = await type.launch(launch);
  const errors = [];
  const server = await relay();
  /** The desk has come to a body of this lightness. */
  const settled = (page, light) => until(page, (l) => Math.abs(Number(/[\d.]+/.exec(getComputedStyle(document.documentElement).getPropertyValue('--seed-body'))?.[0]) - l) < 0.0015, light, 6000);
  try {
    // --- the editor ------------------------------------------------------------------------------------------------------
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, colorScheme: 'dark' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const asked = [];
    page.on('request', (r) => asked.push(new URL(r.url()).pathname.split('/').at(-1)));
    await page.goto(`${URL_}?level=2`);
    await ready(page);
    const early = asked.filter((f) => /theme-editor|visitor-mode/.test(f ?? '')).length;
    await page.focus('#settings summary');
    await page.keyboard.press('Enter');
    await page.focus('pd-theme button');
    await page.keyboard.press('Enter');
    await page.locator('.pd-th').waitFor();
    const opened = await page.evaluate(() => ({ focus: document.activeElement?.getAttribute('name'), settings: document.getElementById('settings').open, which: document.querySelector('.pd-th select').value }));
    say('nothing of it is fetched before it is asked for; opened from Settings by the keys, on the colour worn', early === 0 && opened.focus === 'title' && !opened.settings && opened.which === 'olive', { early, opened });

    const knob = (id) => page.locator(`.pd-th [data-slider="${id}"] dj-knob input`);
    const key = (n) => page.locator(`.pd-th button[name="${n}"]`);
    const look = () => page.evaluate(LOOK);
    // by the keys, to the rule that stops it
    await knob('body-l').focus();
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
    const at = Number(await knob('body-l').inputValue());
    await settled(page, at);
    const stop = await look();
    const [cap, well] = [await page.evaluate(SHOWN, ['--dj-ink', '--dj-raise']), await page.evaluate(SHOWN, ['--dj-ink-2', '--dj-well'])];
    say('a slider by the keys stops at a rule, says which and why, and the screen holds it: the first change made a colour of one\'s own', /^It stops here: past this, the text on a key has a contrast of 4\.\d\d : 1, under the 4\.5 : 1 it needs\.$/.test(stop.say) && at > 0.43 && at < 0.46 && cap >= 4.45 && well >= 4.45 && stop.which === 'My Olive' && stop.chosen === 'My Olive', { at, cap, well, stop });
    await key('readable').click();
    await until(page, () => /keeps every rule now/.test(document.querySelector('.pd-th [name="say"]').textContent));
    const mended = await look();
    say('Make it readable: the slider is where the hand asked for it, and what gave way is said', Number(await knob('body-l').inputValue()) > at && /Moved: Ink, Lightness to 9\d %/.test(mended.say), mended);
    // by a hand
    const cap0 = await page.locator('.pd-th [data-slider="body-h"] .dj-cap').boundingBox();
    await page.mouse.move(cap0.x + cap0.width / 2, cap0.y + cap0.height / 2);
    await page.mouse.down();
    await page.mouse.move(cap0.x + cap0.width / 2 + 60, cap0.y + cap0.height / 2, { steps: 12 });
    await page.mouse.up();
    const hue = Number(await knob('body-h').inputValue());
    await until(page, (want) => Math.abs(Number(getComputedStyle(document.documentElement).getPropertyValue('--seed-body').match(/[\d.]+/g)[2]) - want) < 1, hue, 6000);
    const valued = await knob('body-h').getAttribute('aria-valuetext');
    say('a slider by a hand: the desk comes to its hue, said with its name', hue > 160 && /^\d+°, (teal|blue|violet)$/.test(valued), { hue, valued });
    // by a number and by a code
    await page.locator('.pd-th [data-slider="body-l"] input[type="number"]').fill('30');
    await page.keyboard.press('Enter');
    const typed = Number(await knob('body-l').inputValue());
    await page.fill('.pd-th [name="code"]', '#zebra');
    await page.keyboard.press('Enter');
    const wrong = (await look()).say;
    await page.fill('.pd-th [name="code"]', '#2f3a4a');
    await page.keyboard.press('Enter');
    const coded = await page.inputValue('.pd-th [name="code"]');
    say('a number and a colour code; what is no code is said', Math.abs(typed - 0.3) < 0.003 && /no colour code/.test(wrong) && coded === '#2f3a4a', { typed, wrong, coded });
    // the way back
    await key('undo').click();
    const undone = Number(await knob('body-l').inputValue());
    await key('start').click();
    await settled(page, 0.425);
    const back = await look();
    say('Undo takes back one step, and Back to the start all of them', Math.abs(undone - 0.3) < 0.003 && Math.abs(Number(await knob('body-h').inputValue()) - 124) < 0.5 && back.undo === 'false', { undone, back });

    // a quick hand from end to end: the desk follows calmly
    await page.selectOption('.pd-th [name="which"]', 'putty');
    await until(page, () => document.documentElement.dataset.djTheme === 'putty' && document.querySelector('.pd-th [name="undo"]').getAttribute('aria-disabled') === 'true', null, 5000);
    const flashes = await page.evaluate(async () => {
      const editor = await document.getElementById('theme-edit').made();
      const light = () => Number(/[\d.]+/.exec(getComputedStyle(document.documentElement).getPropertyValue('--seed-body'))[0]) ** 3; // about the relative luminance of a pale body
      const seen = [];
      const end = performance.now() + 3000;
      while (performance.now() < end) {
        editor.pull('body-l', Math.floor(performance.now() / 80) % 2 ? 0.96 : 0.855, true); // six times a second there and back
        await new Promise(requestAnimationFrame);
        seen.push(light());
      }
      // changes of a tenth and more, there and back
      let [turns, from, way] = [0, seen[0], 0];
      for (const v of seen) {
        if (Math.abs(v - from) >= 0.1 && Math.sign(v - from) !== way) [turns, way, from] = [turns + 1, Math.sign(v - from), v];
        else if (Math.sign(v - from) === way) from = v;
      }
      return { turns, frames: seen.length, least: Math.min(...seen), most: Math.max(...seen) };
    });
    say('a hand that throws the lightness there and back six times a second for three seconds: the desk makes at most three flashes a second of it', flashes.turns / 2 <= 9, flashes);

    // the list of colours by the keys, as fast as they repeat
    await page.evaluate(() => { window.worn = []; window.patchdeck.themes.addEventListener('worn', () => window.worn.push([performance.now(), document.querySelector('#theme [aria-checked="true"]').textContent.trim()])); });
    const from = Date.now();
    await page.focus('.pd-th [name="which"]');
    for (const id of ['olive', 'putty', 'graphite', 'clay', 'olive', 'putty', 'olive', 'clay', 'graphite', 'clay']) {
      await page.selectOption('.pd-th [name="which"]', id);
      await sleep(100);
    }
    await until(page, () => document.documentElement.dataset.djTheme === 'clay' && document.querySelector('.pd-th select').value === 'clay' && window.worn.at(-1)[1] === 'Clay');
    await sleep(700);
    const quick = await page.evaluate(() => window.worn);
    say('the list of colours by quick keys: at most one change of the page a second, and the last colour asked for is worn', quick.length <= 3 && quick.every(([t], i) => !i || t - quick[i - 1][0] > 700), { quick, took: Date.now() - from });

    // the name, a copy, Delete
    await page.selectOption('.pd-th [name="which"]', { index: 4 }); // the one that was made above
    await until(page, () => window.patchdeck.themes.get(document.querySelector('.pd-th select').value) && /^My /.test(document.querySelector('#theme [aria-checked="true"]').textContent), null, 5000);
    await sleep(700);
    await page.locator('.pd-th dj-choice[name="part"] [role="radio"]').last().click();
    await page.fill('.pd-th input[name="name"]', 'Shop window');
    await page.keyboard.press('Enter');
    await key('copy').click();
    const copied = await look();
    await key('delete').click();
    const armed = await key('delete').textContent();
    const still = await page.evaluate(() => window.patchdeck.themes.list.map((x) => x.name));
    await key('delete').click();
    await until(page, () => window.patchdeck.themes.list.length === 1);
    await until(page, () => document.querySelector('.pd-th select').value === 'putty', null, 5000);
    say('a colour is renamed, copied, and deleted at the second press alone; one that was made and brought back to its start is not kept', copied.which === 'Shop window 2' && /again/.test(armed) && still.includes('Shop window 2') && (await page.evaluate(() => window.patchdeck.themes.list.map((x) => x.name).join())) === 'Shop window', { copied, armed, still });

    // kept, shared, and there again after a reload; and the colour today's app kept
    await page.selectOption('.pd-th [name="which"]', { label: 'Shop window' });
    await until(page, () => document.querySelector('#theme [aria-checked="true"]').textContent.trim() === 'Shop window', null, 5000);
    await key('close').click();
    const closed = await page.evaluate(() => ({ panel: !!document.querySelector('.pd-th'), focus: !!document.activeElement?.closest('pd-theme') }));
    await page.click('pd-share summary');
    await page.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(1).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('pd-share button[name="save"]')]);
    const shared = fromText(readFileSync(await file.path(), 'utf8'));
    const list = await page.evaluate(() => window.patchdeck.themes.list);
    const mine = list.find((x) => x.name === 'Shop window');
    const read = 'value' in shared ? seedsOf(shared.value) : shared;
    say('Close leaves it worn and the focus on its key; Save and share takes it as it is kept, under its name', !closed.panel && closed.focus && 'seeds' in read && read.name === 'Shop window' && JSON.stringify(lookOf(read.seeds)) === JSON.stringify(lookOf(mine.seeds)), { closed, read });
    const old = builtInSeeds().clay;
    delete old['--seed-spring'];
    const before = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const olds = await before.newPage();
    olds.on('pageerror', (e) => errors.push(e.message));
    await olds.goto(URL_);
    await ready(olds);
    await olds.evaluate(async (seeds) => {
      const db = await new Promise((ok) => (indexedDB.open('patchdeck').onsuccess = (e) => ok(e.target.result)));
      await new Promise((ok) => { const tx = db.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ level: 2, theme: 'own', seeds, seedsName: 'Lagoon' }, 'prefs'); tx.oncomplete = ok; });
      db.close();
    }, { ...old, '--seed-body': 'oklch(0.82 0.04 200)' });
    const wornAt = [];
    for (let i = 0; i < 2; i += 1) {
      await olds.reload();
      await ready(olds);
      wornAt.push(await olds.evaluate(() => [document.querySelector('#theme [aria-checked="true"]').textContent.trim(), getComputedStyle(document.documentElement).getPropertyValue('--seed-body').trim(), window.patchdeck.themes.list.length]));
    }
    await before.close();
    await page.reload();
    await ready(page);
    const after = await look();
    say('after a reload it is worn; the colour that today\'s app kept is there, by its name', after.chosen === 'Shop window' && wornAt.every(([n, body, count]) => n === 'Lagoon' && /0?\.82 0?\.04 200/.test(body) && count === 1), { after, wornAt });

    // the app in a second tab: each has made a colour, both are kept, and each shows the other's; one that is deleted there is worn here no more
    const twin = await context.newPage();
    twin.on('pageerror', (e) => errors.push(`second tab: ${e.message}`));
    await twin.goto(`${URL_}?level=1`);
    await ready(twin);
    const add = (p, name, body) => p.evaluate(async ([n, b]) => { const t = window.patchdeck.themes; const own = t.add(n, { ...t.list[0].seeds, '--seed-body': b }); await t.kept; return own.id; }, [name, body]);
    const [ours, theirs] = await Promise.all([add(page, 'Lagoon', 'oklch(0.86 0.03 200)'), add(twin, 'Rust', 'oklch(0.86 0.03 60)')]);
    const both = (p) => until(p, () => ['Lagoon', 'Rust'].every((n) => [...document.querySelectorAll('#theme [role="radio"]')].some((el) => el.textContent.trim() === n)), null, 5000).then(() => true, () => false);
    const shown = [await both(page), await both(twin)];
    await page.evaluate((id) => { const t = document.getElementById('theme'); t.value = id; t.dispatchEvent(new Event('input')); }, theirs);
    await twin.evaluate(([a, b]) => { const t = window.patchdeck.themes; t.remove(a); t.remove(b); }, [ours, theirs]);
    const unworn = await until(page, () => window.patchdeck.themes.list.length === 1 && getComputedStyle(document.documentElement).getPropertyValue('--seed-body').trim() !== 'oklch(0.86 0.03 60)' && document.querySelector('#theme [aria-checked="true"]')?.textContent.trim() === 'System', null, 5000).then(() => true, () => false);
    await twin.close();
    say('in two tabs at once each keeps the colour the other makes, and one deleted in the other is worn no more', ours !== theirs && shown.every(Boolean) && unworn, { ours, theirs, shown, unworn });
    await page.evaluate(() => { const t = document.getElementById('theme'); t.value = window.patchdeck.themes.list[0].id; t.dispatchEvent(new Event('input')); });

    // every form of the desk, with analysed tracks on its decks
    await page.setInputFiles('pd-tracks [name="pick"]', MATCH.slice(0, 2).map((m) => `${FILES}/${m.name}`));
    for (const m of MATCH.slice(0, 2)) await analysed(page, m.name);
    await page.evaluate(() => { const level = document.getElementById('level'); level.value = '4'; level.dispatchEvent(new Event('input')); });
    for (const [m, deck] of [[MATCH[0], 'A'], [MATCH[1], 'B']]) {
      await rowOf(page, m.name).locator(`button[data-act="load"][data-deck="deck:${deck}"]`).click();
      await until(page, (d) => window.patchdeck.rig.get(`deck:${d}`).deck.track.grid, deck, 30000);
    }
    await page.evaluate(() => document.querySelector('pd-theme button').click());
    await page.locator('.pd-th').waitFor();
    const faults = [];
    const measured = [];
    for (const [w, hh] of FORMS) {
      await page.setViewportSize({ width: w, height: hh });
      await sleep(350);
      for (const part of [0, 5]) {
        await page.locator('.pd-th dj-choice[name="part"] [role="radio"]').nth(part).evaluate((el) => el.click());
        const m = await page.evaluate(() => {
          const box = document.querySelector('.pd-th').getBoundingClientRect();
          const side = document.documentElement.hasAttribute('data-pd-side');
          document.scrollingElement.scrollTop = 1e6;
          const end = document.querySelector('.pd-th').getBoundingClientRect();
          const last = Math.max(...[...document.querySelectorAll('#desk [module], #tracks')].map((el) => el.getBoundingClientRect().bottom));
          const right = Math.max(...[...document.querySelectorAll('#desk [module]')].map((el) => el.getBoundingClientRect().right));
          document.scrollingElement.scrollTop = 0;
          const cut = [...document.querySelectorAll('.pd-th button, .pd-th input, .pd-th select')].filter((el) => el.scrollWidth > el.clientWidth + 1 && el.localName !== 'input').map((el) => el.name);
          return { form: document.getElementById('app').dataset.form, side, tall: box.height / innerHeight, wide: box.width / innerWidth, clear: side ? right <= box.left + 1 : last <= end.top + 1, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, cut };
        });
        const { small } = await smallTargets(page, '.pd-th');
        measured.push([w, hh, m.form, m.side ? 'beside' : 'under', +m.tall.toFixed(2)]);
        if (m.sideways > 0 || m.cut.length || small.length || !m.clear || (m.side ? m.wide > 0.5 : m.tall > 0.56)) faults.push([w, hh, part, m, small]);
      }
      await h.shot(page, `theme-${name}-${w}`);
    }
    say(`at ${FORMS.length} sizes, every form of the desk, the panel leaves the desk its half, nothing is cut or scrolls sideways, no target is too small, and all of the desk can be scrolled clear of it`, faults.length === 0, faults.length ? faults : measured.map((x) => x.join(' ')).join('; '));
    await context.close();

    // --- the visitor mode --------------------------------------------------------------------------------------------------
    const there = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const show = await there.newPage();
    show.on('pageerror', (e) => errors.push(`visitors: ${e.message}`));
    await show.goto(`${URL_}?level=2`);
    await ready(show);
    await show.setInputFiles('pd-tracks [name="pick"]', MATCH.slice(0, 2).map((m) => `${FILES}/${m.name}`));
    for (const m of MATCH.slice(0, 2)) await analysed(show, m.name);
    for (const [m, deck] of [[MATCH[0], 'A'], [MATCH[1], 'B']]) {
      await rowOf(show, m.name).locator(`button[data-act="load"][data-deck="deck:${deck}"]`).click();
      await until(show, (d) => window.patchdeck.rig.get(`deck:${d}`).deck.track.grid, deck, 30000);
    }
    await until(show, () => window.patchdeck.tracks.list.size === 2 && [...window.patchdeck.tracks.list.values()].every((e) => e.stored), null, 20000).catch(() => {});
    await show.evaluate((url) => { const p = window.patchdeck; const d = p.rig.get('deck:A'); d.deck.seek(16); d.play(true); p.rig.set('cross', 'value', 0.25); p.event.over = { relays: [url], connect: () => new RTCPeerConnection() }; }, server.url);
    const begin = async (modules, phones) => {
      await show.evaluate(() => (document.getElementById('settings').open = true));
      await show.click('pd-visitors button');
      await show.locator('.pd-vm-ask[open]').waitFor();
      await show.evaluate(([ids, on]) => {
        for (const x of document.querySelectorAll('.pd-vm-ask input[name="module"]')) x.checked = ids.includes(x.value);
        for (const x of document.querySelectorAll('.pd-vm-ask input[name="phones"]')) x.checked = on;
      }, [modules, phones]);
      const out = await show.textContent('.pd-vm-ask [name="out"]');
      await show.dblclick('.pd-vm-ask [name="begin"]'); // as many a hand does
      await until(show, () => !!document.documentElement.getAttribute('data-pd-visitors') && !document.querySelector('.pd-vm-ask[open]'), null, 5000);
      await sleep(700); // the cross-fade
      return out;
    };
    const mode = (fn, arg) => show.evaluate(`(async () => { const m = await document.getElementById('visitors').made(); return (${fn})(m, ${JSON.stringify(arg ?? null)}); })()`);
    const out = await begin(['deck:A', 'deck:B', 'cross'], true);
    const code = await mode((m) => m.kept.code);
    const stands = await show.evaluate(() => {
      const seen = (sel) => [...document.querySelectorAll(sel)].some((el) => el.checkVisibility());
      return { full: !!document.fullscreenElement, header: seen('.pd-top'), list: seen('#tracks'), unload: seen('dj-deck [name="unload"]'), cross: seen('dj-crossfader'), master: seen('dj-master'), inert: document.querySelector('dj-master').inert, face: document.documentElement.dataset.pdVisitors, awake: window.patchdeck.awake.held, playing: window.patchdeck.rig.get('deck:A').deck.playing };
    });
    say('the visitor mode: over the whole screen, the desk with what is allowed, the master in sight and out of reach, no key of the owner\'s, the music plays on; how it is left was said before', out.includes(code) && /Ctrl, Alt, Shift and X/.test(out) && !stands.header && !stands.list && !stands.unload && stands.cross && stands.master && stands.inert && stands.face === 'whole' && stands.playing && (name !== 'chromium' || stands.full), { out, stands });
    await h.shot(show, `visitors-${name}`);

    // a phone with nobody at the host's screen
    await until(show, () => window.patchdeck.event.host?.finding.open === 1 && !document.querySelector('.pd-vm [name="join"]').hidden, null, 15000);
    const guests = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await guests.addInitScript((url) => {
      const { WebSocket: Socket, RTCPeerConnection: Link } = window;
      window.WebSocket = class extends Socket { constructor() { super(url); } };
      window.RTCPeerConnection = class extends Link { constructor() { super(); } };
    }, server.url);
    const phone = await guests.newPage();
    phone.on('pageerror', (e) => errors.push(`phone: ${e.message}`));
    await phone.goto(await show.evaluate(() => window.patchdeck.event.host.link));
    await until(phone, () => !!window.patchdeck?.guest);
    await phone.fill('pd-guest [name="who"]', 'Meera');
    await phone.click('pd-guest [name="go"]');
    await until(phone, () => window.patchdeck.guest.guest?.state === 'in' && window.patchdeck.guest.guest.you.modules.length === 1, null, 25000);
    const has = await phone.evaluate(() => window.patchdeck.guest.guest.you.modules[0].id);
    await until(phone, () => document.querySelector('pd-guest [name="panels"]').checkVisibility());
    const reads = await phone.evaluate(() => ({ event: document.querySelector('pd-guest [name="event"]').textContent, wishes: document.querySelector('pd-guest [name="wishing"]').checkVisibility(), listen: document.querySelector('pd-guest [name="listen"]').checkVisibility() }));
    say('a phone that follows the invite is let in and has one of the modules, with nobody at the host\'s screen; the event has the mode\'s own name, and asks for no track', ['deck:A', 'deck:B', 'cross'].includes(has) && reads.event === 'Play along' && !reads.wishes && reads.listen, { has, reads });
    await guests.close();

    // Back, three times: the page, its sound and the mode stay
    await show.evaluate(() => (window.stays = true));
    for (let i = 0; i < 3; i += 1) {
      await show.evaluate(() => history.back());
      await sleep(300);
    }
    const stayed = await show.evaluate(() => ({ same: window.stays === true, mode: !!document.querySelector('.pd-vm'), held: history.state?.visitors === true, playing: window.patchdeck.rig.get('deck:A').deck.playing }));
    say('Back stays on the page, and the music plays on', stayed.same && stayed.mode && stayed.held && stayed.playing, stayed);

    // nobody touches it: back to the start
    await show.evaluate(() => { const r = window.patchdeck.rig; r.set('cross', 'value', 0.9); r.get('deck:A').deck.seek(60); r.get('deck:B').play(true); });
    await mode((m) => void (m.idle.ms = 1200));
    await until(show, () => window.patchdeck.rig.get('cross').controls.value === 0.25, null, 8000);
    const home = await show.evaluate(() => { const r = window.patchdeck.rig; return { beat: r.get('deck:A').deck.beat, a: r.get('deck:A').deck.playing, b: r.get('deck:B').deck.playing }; });
    await mode((m) => void (m.idle.ms = 1e9));
    say('with no hand for the time stated the desk goes back: its controls, its places, and what played plays on from there', home.a && !home.b && home.beat > 15 && home.beat < 40, home);

    // the way out: Staff held, a wrong code, a reload, the right one
    const hold = async () => {
      await sleep(1200); // the cross-fade back is over
      const box = await show.locator('.pd-vm dj-button[name="staff"] button').boundingBox();
      await show.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await show.mouse.down();
      await sleep(500);
      const soon = await show.evaluate(() => document.querySelector('.pd-vm-code').open);
      await sleep(HOLD_MS - 200);
      await show.mouse.up();
      return soon;
    };
    const soon = await hold();
    await show.locator('.pd-vm-code[open]').waitFor();
    await show.keyboard.type(code === '0000' ? '1111' : '0000');
    const no = await show.textContent('.pd-vm-code [name="said"]');
    await show.reload();
    await until(show, () => window.patchdeck?.ready && !!document.querySelector('.pd-vm'));
    const again = await show.evaluate(() => ({ header: document.querySelector('.pd-top').checkVisibility(), face: document.documentElement.dataset.pdVisitors, cross: window.patchdeck.rig.get('cross').controls.value }));
    await show.mouse.click(4, 400); // the first hand, on the page's edge
    await until(show, () => window.patchdeck.rig.get('deck:A').deck.playing && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 40000);
    const played = await show.evaluate(() => { const d = window.patchdeck.rig.get('deck:A').deck; return { title: d.track.title, beat: d.beat }; });
    say('held for less than its time Staff does nothing; a wrong code is refused; a page loaded again stands in the mode, and the first hand brings its tracks and their places back', !soon && /not the code/.test(no) && !again.header && again.face === 'whole' && again.cross === 0.25 && played.title === MATCH[0].name.replace(/\.[^.]+$/, '') && played.beat > 15 && played.beat < 60, { soon, no, again, played });
    await hold();
    await show.locator('.pd-vm-code[open]').waitFor();
    for (const d of code) await show.click(`.pd-vm-code [data-digit="${d}"]`);
    await until(show, () => /Visitor mode is off/.test(document.getElementById('status').textContent) && !document.fullscreenElement, null, 8000).catch(() => {});
    const left = await show.evaluate(() => ({ kept: localStorage.getItem('patchdeck.visitors'), full: !!document.fullscreenElement, inert: document.querySelector('dj-master').inert, event: window.patchdeck.event.on, says: document.getElementById('status').textContent }));
    await show.click('#settings summary'); // the owner's next press asks for nothing of the mode's
    await sleep(300);
    Object.assign(left, await show.evaluate(() => ({ bars: document.querySelectorAll('.pd-vm').length, full: !!document.fullscreenElement })));
    say('the right code leaves: the owner\'s page is there again, the window too, nothing of the mode is left, and the event the mode began is over', left.bars === 0 && left.kept === null && !left.full && !left.inert && !left.event && /Visitor mode is off/.test(left.says), left);

    // one module alone, at every size (no full screen, so that the window can be set), and the key combination
    await show.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
    await show.reload();
    await ready(show);
    await begin(['deck:A', 'cross'], false);
    const crowded = [];
    for (const [w, hh] of FORMS) {
      await show.setViewportSize({ width: w, height: hh });
      await sleep(300);
      const m = await show.evaluate(() => ({ face: document.documentElement.dataset.pdVisitors, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, b: document.querySelector('dj-deck[module="deck:B"]').checkVisibility(), narrow: [...document.querySelectorAll('#desk [module]')].filter((el) => el.checkVisibility() && el.getBoundingClientRect().width < 270).map((el) => el.getAttribute('module')) }));
      const { small } = await smallTargets(show, '.pd-vm, dj-deck, dj-crossfader');
      if (m.face !== 'part' || m.sideways > 0 || m.b || m.narrow.length || small.length) crowded.push([w, hh, m, small]);
      await h.shot(show, `visitors-${name}-${w}`);
    }
    say(`with two modules allowed they alone are there, at ${FORMS.length} sizes with nothing past the window and no target too small`, crowded.length === 0, crowded);
    await show.keyboard.press('Control+Alt+Shift+KeyX');
    await until(show, () => !document.querySelector('.pd-vm') && document.querySelector('.pd-top').checkVisibility(), null, 6000);
    say('the key combination leaves at once', true);

    // the owner's own desk with its microphone open, a sound of their own on a pad and cue points on a track; the Library allowed, and one deck
    await show.setViewportSize({ width: 1280, height: 800 });
    const names = MATCH.slice(0, 2).map((m) => m.name);
    await show.evaluate(async ([setup, title]) => {
      const p = window.patchdeck;
      p.useSetup(setup, 0);
      const track = [...p.tracks.list.values()].find((e) => e.name === title);
      window.marked = track.id;
      await p.analyses.keepCues(track.id, [1, 2, null, null, null, null, null, null]);
      p.rig.set('pads', 'bank', '1');
      const s = await p.startSound();
      p.inputs.ask = async () => ({ source: new ConstantSourceNode(s.ctx, { offset: 0 }), stream: { getAudioTracks: () => [new EventTarget()] }, applied: {}, stop: () => (window.micStopped = true) });
      await p.inputs.open('mic');
      p.rig.set('mic', 'talk', true);
    }, [addModule(freeOf(setupOf(6)), 'mic'), names[1]]);
    await show.evaluate(() => { document.getElementById('settings').open = true; document.querySelector('pd-theme button').click(); });
    await show.locator('.pd-th').waitFor();
    await show.evaluate(() => { const p = window.patchdeck; p.list.view = { sort: 'name', down: false }; localStorage.setItem('patchdeck.library', JSON.stringify(p.list.view)); document.getElementById('settings').open = true; });
    await show.click('pd-visitors button');
    await show.locator('.pd-vm-ask[open]').waitFor();
    const warned = await show.textContent('.pd-vm-ask [name="no"]');
    await show.evaluate(() => (document.querySelector('.pd-vm-ask input[name="key"][value="library"]').checked = true));
    await show.evaluate(() => { for (const x of document.querySelectorAll('.pd-vm-ask input[name="module"]')) x.checked = ['deck:A', 'pads'].includes(x.value); });
    await show.click('.pd-vm-ask [name="begin"]');
    await until(show, () => !!document.querySelector('.pd-vm') && !document.querySelector('.pd-vm-ask[open]'), null, 5000);
    await sleep(700);
    const mic = await show.evaluate(() => { const m = window.patchdeck.rig.get('mic'); return { state: m.live.state, talk: m.controls.talk, stopped: window.micStopped === true }; });
    say('an open microphone closes as the mode begins, and the dialog says so before', /live input.*Microphone/.test(warned) && mic.state === 'closed' && !mic.talk && mic.stopped, { warned, mic });
    say('the colour editor that was open closes as the mode begins', await show.evaluate(() => !document.querySelector('.pd-th') && !document.documentElement.hasAttribute('data-pd-side')));
    const seen = await show.evaluate(() => {
      const shown = (sel) => [...document.querySelectorAll(sel)].filter((el) => el.checkVisibility());
      return { pads: shown('dj-pads [name]').map((el) => el.getAttribute('name')).sort(), load: [...new Set(shown('#tracks [data-act="load"]').map((el) => el.dataset.deck))], reading: shown('dj-deck .dk-set-reading').length, unload: shown('dj-deck [name="unload"]').length };
    });
    say('in it the pads show no key that opens the microphone or a file, and the Library loads only onto the deck that is allowed', JSON.stringify(seen) === JSON.stringify({ pads: ['bank', 'level', 'mode', 'pads', 'snap'], load: ['deck:A'], reading: 0, unload: 0 }), seen);
    await show.evaluate(() => document.getElementById('tracks').dispatchEvent(new CustomEvent('pd-load', { detail: { id: window.marked, deck: 'deck:B' } })));
    await rowOf(show, names[1]).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(show, () => { const { deck, cues } = window.patchdeck.rig.get('deck:A'); return deck.track.id === window.marked && deck.track.grid && cues[0] === 1; }, null, 30000);
    const reach = await show.evaluate(async () => {
      const { rig, analyses } = window.patchdeck;
      const a = rig.get('deck:A');
      a.clearMark(0);
      a.deck.seek(40);
      a.mark(3);
      rig.set('pads', 'mode', 'cues');
      const said = rig.get('pads').press(4); // deck B's first cue point
      await new Promise((go) => setTimeout(go, 100));
      return { said, b: rig.get('deck:B').deck.track.id === window.marked, bCues: rig.get('deck:B').cues.some((c) => c !== null), here: a.cues, kept: await analyses.cues(window.marked) };
    });
    await show.fill('#tracks [name="search"]', 'zzz');
    await show.selectOption('#tracks [name="sort"]', 'tempo');
    await show.selectOption('#tracks [name="fits"]', 'lead');
    const none = await show.evaluate(() => document.querySelectorAll('#tracks li').length);
    await mode((m) => void (m.idle.ms = 600));
    await show.mouse.click(4, 400);
    await until(show, () => window.patchdeck.rig.get('pads').controls.mode === 'samples', null, 8000);
    const list_ = await show.evaluate(() => ({ search: document.querySelector('#tracks [name="search"]').value, rows: document.querySelectorAll('#tracks li').length, sort: window.patchdeck.list.view.sort, fits: window.patchdeck.list.fits, kept: JSON.parse(localStorage.getItem('patchdeck.library')).sort }));
    say('what a visitor typed and chose in the Library goes with the way back, and is not kept', none === 0 && list_.search === '' && list_.rows === 2 && list_.sort === 'name' && list_.fits === '' && list_.kept === 'name', { none, ...list_ });
    await show.keyboard.press('Control+Alt+Shift+KeyX');
    await until(show, () => !document.querySelector('.pd-vm'), null, 6000);
    const owners = await show.evaluate(async () => ({ kept: await window.patchdeck.analyses.cues(window.marked), load: [...new Set([...document.querySelectorAll('#tracks [data-act="load"]')].map((el) => el.dataset.deck))] }));
    say('a visitor\'s cue points are on the deck and kept nowhere, the pads mark no deck that is not allowed, and afterwards the owner\'s are as they were', reach.here[0] === null && reach.here[3] !== null && !reach.b && !reach.bCues && /no deck/.test(reach.said) && [reach.kept, owners.kept].every((x) => x[0] === 1 && x[1] === 2 && x[3] === null) && owners.load.length === 2, { reach, owners });
    await there.close();
    say('no script error', errors.length === 0, errors);
  } finally {
    server.close();
    await browser.close();
  }
}
