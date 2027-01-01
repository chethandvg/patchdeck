// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The body colour editor (the part "theme"; Chromium and Firefox): nothing of it is fetched before it is asked for; opened from
// Settings by the keys; a slider by the keys, a hand and its number, a colour code; where it stops the panel says the rule, and the
// colours the screen then shows hold it; Make it readable, Undo, Back to the start; a quick hand never flashes the desk; the name, a
// copy, Delete at its second press; the shared file is the kept colour; after a reload it is worn; a second tab of the app and this one
// take nothing of each other's away; on every window of fit.mjs the panel fits and leaves the desk in sight.
import { readFileSync } from 'node:fs';
import { lookOf, seedsOf } from '../../src/theme-file.js';
import { fromText } from '../../src/share.js';
import { PHONES, WIDE, fitsNow } from './fit.mjs';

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
  const { check, ready, until, sleep, shut, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `theme: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const browser = await type.launch(launch);
  const errors = [];
  /** A page past its first screen. */
  const open = async (page) => {
    await page.goto(URL_);
    await ready(page);
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
  };
  const settings = (page) => page.evaluate(() => { const d = document.getElementById('sheet-settings'); if (!d.open) (d.dispatchEvent(new CustomEvent('pd-opens')), d.showModal()); });
  /** The desk has come to a body of this lightness. */
  const settled = (page, light) => until(page, (l) => Math.abs(Number(/[\d.]+/.exec(getComputedStyle(document.documentElement).getPropertyValue('--seed-body'))?.[0]) - l) < 0.0015, light, 6000);
  try {
    // --- the editor ------------------------------------------------------------------------------------------------------
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, colorScheme: 'dark' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' < ')));
    const asked = [];
    page.on('request', (r) => asked.push(new URL(r.url()).pathname.split('/').at(-1)));
    await open(page);
    const early = asked.filter((f) => /theme-editor|visitor-mode/.test(f ?? '')).length;
    await settings(page);
    await page.focus('pd-theme button');
    await page.keyboard.press('Enter');
    await page.locator('.pd-th').waitFor();
    const opened = await page.evaluate(() => ({ focus: document.activeElement?.getAttribute('name'), settings: document.getElementById('sheet-settings').open, which: document.querySelector('.pd-th select').value }));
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
    await shut(page);
    await page.evaluate(() => { const d = document.getElementById('sheet-share'); d.dispatchEvent(new CustomEvent('pd-opens')); d.showModal(); });
    await page.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(1).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('pd-share button[name="save"]')]);
    const shared = fromText(readFileSync(await file.path(), 'utf8'));
    const list = await page.evaluate(() => window.patchdeck.themes.list);
    const mine = list.find((x) => x.name === 'Shop window');
    const read = 'value' in shared ? seedsOf(shared.value) : shared;
    say('Close leaves it worn and the focus on its key; Save and share takes it as it is kept, under its name', !closed.panel && closed.focus && 'seeds' in read && read.name === 'Shop window' && JSON.stringify(lookOf(read.seeds)) === JSON.stringify(lookOf(mine.seeds)), { closed, read });
    await page.reload();
    await ready(page);
    const after = await look();
    say('after a reload it is worn', after.chosen === 'Shop window', after);

    // the app in a second tab: each has made a colour, both are kept, and each shows the other's; one that is deleted there is worn here no more
    const twin = await context.newPage();
    twin.on('pageerror', (e) => errors.push(`second tab: ${e.message}`));
    await open(twin);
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

    // every window: the panel fits, and the desk is in sight beside it
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; document.querySelector('pd-theme button').click(); });
    await page.locator('.pd-th').waitFor();
    const faults = [];
    for (const [width, height] of [...PHONES, ...WIDE]) {
      await page.setViewportSize({ width, height });
      for (const part of [0, 5]) {
        await page.locator('.pd-th dj-choice[name="part"] [role="radio"]').nth(part).evaluate((el) => el.click());
        for (const wrong of await fitsNow(page)) faults.push(`${width}x${height}, its page ${part + 1}: ${wrong}`);
        const share = await page.evaluate(() => { const b = document.querySelector('.pd-th').getBoundingClientRect(); return (b.width * b.height) / (innerWidth * innerHeight); });
        if (share > (height < 500 ? 0.73 : 0.63)) faults.push(`${width}x${height}: the panel takes ${Math.round(share * 100)} % of the window`);
      }
    }
    say('on every window the panel fits and leaves the desk in sight', !faults.length, faults.slice(0, 8).join(' | '));
    say('no script error', errors.length === 0, errors);
    await context.close();
  } finally {
    await browser.close();
  }
}
