// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Everything fits (the part "fit" of tests/browser/run.mjs), in all three browsers: at the heights a browser really leaves free
// on phones, upright and on their side, and on computers, every part of the fullest desk, every sheet, the first screen, and a
// friend's page. Of each state it asks, of what a person sees:
//   - does the page itself ever scroll (it must not: only a list in a sheet does, and then up and down alone)
//   - is every key in sight, or in a list that scrolls to it; does one lie over another; does a tap in its middle reach it
//   - is it large enough for a finger (44 px, 40 on a phone held sideways under the browser's bars; a step of the beat and a
//     note 24 by 24, as WCAG 2.2 asks at the least)
//   - is a word cut, but for the names of songs and people, which may be as long as they like and end in dots
// The pages are made with no sound (?demo), so that WebKit, which has none on Windows, lays out the same desk.

import { wavFile } from './workshop.mjs';

/** The window as it is once the browser's own bars are there: phones from the smallest sold to the largest, upright and on their side, then windows on computers. */
export const PHONES = [[320, 454], [360, 560], [375, 548], [390, 664], [430, 740], [568, 232], [640, 280], [667, 325], [750, 340]];
export const WIDE = [[768, 950], [960, 500], [1024, 600], [1280, 560], [1366, 620], [1900, 900]];

/** What is wrong with what stands now, in words; [] for nothing. Runs in the page. */
const LOOK = () => {
  const open = [...document.querySelectorAll('dialog[open]')].at(-1);
  const first = document.querySelector('.pd-first:not([hidden])');
  const top = open ?? ((first?.offsetParent && first) || null) ?? document.querySelector('.pd-th') ?? document.querySelector('.pd-frame');
  const root = top || document.querySelector('.pd-frame');
  // on a page turned sideways (rotate.js) every box is read in the page's own directions
  const turned = document.documentElement.hasAttribute('data-pd-turn');
  const [w, h] = turned ? [innerHeight, innerWidth] : [innerWidth, innerHeight];
  const own = (r) => (turned ? { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left, width: r.height, height: r.width } : r);
  const boxOf = (el) => own(el.getBoundingClientRect());
  const wrong = { lost: new Set(), over: new Set(), small: new Set(), cut: new Set(), out: new Set(), soft: new Set(), own: new Set() };
  const nameOf = (el) => (el.getAttribute('aria-label') || el.label || el.textContent || el.getAttribute('name') || el.className).trim().replace(/\s+/g, ' ').slice(0, 26);
  const seen = (el) => el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true }) && !el.closest('[hidden]');
  const hands = 'button, a[href], input:not([type="file"]), select, summary, [role="slider"], [role="radio"], [role="switch"], [role="button"]';
  for (const el of root.querySelectorAll(hands)) {
    if (!seen(el) || el.closest('[inert]') || el.disabled) continue;
    const r = boxOf(el);
    if (r.width < 2 || r.height < 2 || r.right < -900) continue; // for a screen reader alone
    const roll = el.closest('.pd-roll');
    const list = roll && roll.scrollHeight > roll.clientHeight + 1;
    const who = nameOf(el);
    if (r.left < -0.5 || r.right > w + 0.5) wrong.lost.add(who);
    else if (!list && (r.top < -0.5 || r.bottom > h + 0.5)) wrong.lost.add(who);
    const least = el.closest('dj-grid, .pd-note') ? 24 : document.querySelector('.pd[data-thin]') ? 40 : 44; // a phone on its side with the browser's bars over it
    const hand = el.type === 'checkbox' && el.closest('label') ? boxOf(el.closest('label')) : r; // a tick is pressed by its label
    if (Math.min(hand.width, hand.height) < least - 0.6 && !el.matches('p a')) wrong.small.add(`${who} ${Math.round(r.width)}x${Math.round(r.height)}`);
    // a press that lasts picks no word of it, and a list is drawn by us: Safari's own stays flat, which no other browser shows
    const style = getComputedStyle(el);
    if (el.matches('button, summary, select') && style.webkitUserSelect !== 'none') wrong.soft.add(who);
    if (el.localName === 'select' && style.appearance !== 'none') wrong.own.add(who);
    // a tap in its middle reaches it
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const box = list ? boxOf(roll) : { top: 0, bottom: h };
    if (y > box.top + 1 && y < box.bottom - 1 && x > 0 && x < w) {
      const at = document.elementFromPoint(...(turned ? [innerWidth - y, x] : [x, y]));
      const whole = el.closest('dj-button, dj-choice, dj-fader, dj-knob, dj-grid, label') ?? el;
      if (at && !whole.contains(at) && !at.contains(whole)) wrong.over.add(`${nameOf(at).slice(0, 18) || at.localName} on ${who}`);
    }
  }
  for (const el of root.querySelectorAll('.dj-seat')) {
    const r = boxOf(el);
    if (seen(el) && r.width > 2 && r.right > -900 && (r.left < -0.5 || r.right > w + 0.5)) wrong.lost.add(`the knob of ${nameOf(el.closest('[name]') ?? el)}`);
  }
  // words: whatever holds text of its own shows all of it, but for what a person named
  for (const el of root.querySelectorAll('*')) {
    if (!seen(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || el.closest('[translate="no"], .dk-title, dialog h2:has([translate="no"]), [inert], .dj-sr, svg, option')) continue;
    const r = boxOf(el);
    if (r.width < 2 || r.height < 2) continue;
    const style = getComputedStyle(el);
    if (style.position === 'absolute' && style.clipPath !== 'none') continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const t = own(range.getBoundingClientRect());
    // the nearest box that cuts what goes past it
    let box = el;
    while (box && box !== document.body && getComputedStyle(box).overflow === 'visible') box = box.parentElement;
    const b = (box ? boxOf(box) : null) ?? { left: 0, right: w, top: 0, bottom: h };
    const scrolls = box && /auto|scroll/.test(getComputedStyle(box).overflowY);
    if (t.left < b.left - 1.5 || t.right > b.right + 1.5 || (!scrolls && (t.top < b.top - 2 || t.bottom > b.bottom + 2))) wrong.cut.add(el.textContent.trim().slice(0, 26));
    // and a key's words stay in the key
    const key = el.closest('button, .pd-cap');
    if (key) {
      const k = boxOf(key);
      if (t.left < k.left - 1 || t.right > k.right + 1 || t.top < k.top - 1 || t.bottom > k.bottom + 1) wrong.cut.add(`${el.textContent.trim().slice(0, 26)} (past its key by ${Math.ceil(Math.max(k.left - t.left, t.right - k.right, k.top - t.top, t.bottom - k.bottom))})`);
    }
  }
  const d = document.scrollingElement;
  if (d.scrollHeight > innerHeight + 1 || d.scrollWidth > innerWidth + 1 || document.body.scrollHeight > document.body.clientHeight + 1 || document.body.scrollWidth > document.body.clientWidth + 1) wrong.out.add(`${Math.max(d.scrollWidth, document.body.scrollWidth)}x${Math.max(d.scrollHeight, document.body.scrollHeight)} in ${w}x${h}`);
  for (const roll of root.querySelectorAll('.pd-roll')) if (seen(roll) && roll.scrollWidth > roll.clientWidth + 1) {
    // what reaches furthest, by its name and its place
    const [far, el] = [...roll.querySelectorAll('*')].filter(seen).map((x) => /** @type {[number, Element]} */ ([boxOf(x).right, x])).reduce((a, b) => (b[0] > a[0] ? b : a));
    wrong.out.add(`a list goes sideways by ${roll.scrollWidth - roll.clientWidth} (${el.localName}.${el.getAttribute('name') ?? el.className} ${nameOf(el)}, to ${Math.round(far)} of ${Math.round(boxOf(roll).right)})`);
  }
  const words = { lost: 'out of sight', over: 'one on another', small: 'too small', cut: 'words cut', out: 'scrolls', soft: 'a long press picks its word', own: 'not drawn by us' };
  return Object.entries(wrong).filter(([, set]) => set.size).map(([k, set]) => `${words[k]}: ${[...set].slice(0, 4).join(', ')}${set.size > 4 ? ` and ${set.size - 4} more` : ''}`);
};

/** The page is still: fonts there, and what moves into place has come to rest. */
const rest = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  for (let i = 0; i < 3; i += 1) await new Promise((r) => requestAnimationFrame(r));
  await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === 1).map((a) => a.finished.catch(() => {})));
});

/** What is wrong with what a page shows, once it is still, in words; [] for nothing. @param {any} page @returns {Promise<string[]>} */
export async function fitsNow(page) {
  await rest(page);
  return page.evaluate(LOOK);
}

/** Every state of the desk, each with what brings it there. @param {any} page @param {(name: string) => Promise<void>} look */
export async function everyState(page, look) {
  await page.evaluate(() => ((document.getElementById('first').hidden = false), (document.getElementById('frame').inert = true)));
  await look('the first screen');
  // what it says while the app is on its way, where it does not come, and to a friend with an invite (index.html)
  for (const [name, root, key] of [['it gets ready', 0, 'waits'], ['it did not load', 0, 'fails'], ['a friend comes', 1, 'pdGuest']]) {
    await page.evaluate(([r, k]) => void ((r ? document.documentElement : document.getElementById('first')).dataset[k] = ''), [root, key]);
    await look(`the first screen, ${name}`);
    await page.evaluate(([r, k]) => void delete (r ? document.documentElement : document.getElementById('first')).dataset[k], [root, key]);
  }
  await page.evaluate(() => {
    const { deskSheet } = window.patchdeck;
    document.getElementById('first').hidden = true;
    document.getElementById('frame').inert = false;
    for (const type of ['drums', 'synth', 'looper', 'mic', 'recorder', 'visuals', 'space', 'controller']) if (deskSheet.can(type)) deskSheet.add(type);
  });
  const parts = await page.evaluate(() => window.patchdeck.frame.parts);
  for (const part of parts) {
    await page.evaluate((id) => window.patchdeck.frame.show(id), part);
    await look(part);
    // its sheets: every key that opens one, and every page of each
    const opens = await page.evaluate((id) => [...document.querySelectorAll(`#desk > [data-part="${id}"] [data-opens]`)].filter((k) => !k.closest('dialog') && k.checkVisibility()).map((_, i) => i), part);
    for (const i of opens.slice(0, part === 'songs' ? 1 : 9)) {
      await page.evaluate(([id, n]) => [...document.querySelectorAll(`#desk > [data-part="${id}"] [data-opens]`)].filter((k) => !k.closest('dialog') && k.checkVisibility())[n].click(), [part, i]);
      const pages = await page.evaluate(() => { const s = [...document.querySelectorAll('dialog[open]')].at(-1); return s ? [...s.querySelectorAll('.pd-page')].map((p) => p.dataset.page).filter(Boolean) : []; });
      if (!pages.length) await look(`${part}, its sheet ${i + 1}`);
      for (const name of pages) {
        await page.evaluate((n) => { const s = [...document.querySelectorAll('dialog[open]')].at(-1); const tabs = s.querySelector('.pd-tabs'); tabs.value = n; tabs.dispatchEvent(new Event('input', { bubbles: true })); }, name);
        await look(`${part}, ${name}`);
      }
      await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    }
  }
  await page.evaluate((id) => window.patchdeck.frame.show(id), parts[0]);
  for (const at of [0, 1]) {
    await page.evaluate((v) => window.patchdeck.rig.set('cross', 'value', v), at);
    await look(`songs, the slider at ${at ? 'B' : 'A'}`);
  }
  await page.evaluate(() => { const { deskSheet, frame } = window.patchdeck; for (let i = 0; i < 2 && deskSheet.can('deck'); i += 1) deskSheet.add('deck'); frame.show('songs'); });
  await look('four songs');
  for (const sheet of ['sheet-desk', 'sheet-songs', 'sheet-volume', 'sheet-menu', 'sheet-settings', 'sheet-share', 'sheet-join']) {
    await page.evaluate((id) => document.querySelector(`[data-opens="${id}"]`)?.click() ?? document.getElementById(id).showModal(), sheet);
    await page.evaluate((id) => { const d = document.getElementById(id); if (!d.open) { d.dispatchEvent(new CustomEvent('pd-opens')); d.showModal(); } }, sheet);
    await look(sheet.slice(6));
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  }
  // the sound workshop: nothing in it, then each of its steps with a sound
  await page.evaluate(() => { const s = document.getElementById('sheet-work'); s.dispatchEvent(new CustomEvent('pd-opens')); s.showModal(); });
  await look('workshop, empty');
  await page.locator('#sheet-work input[type="file"]').setInputFiles({ name: 'A rather long name of a recording from last summer.wav', mimeType: 'audio/wav', buffer: wavFile(4, (t) => (t % 2 < 1.1 ? 0.05 : 0.0005) * Math.sin(2400 * t), 8000) });
  await page.waitForFunction(() => window.patchdeck.workshop.work, null, { timeout: 15000 });
  for (const step of ['look', 'cut', 'clean', 'tone', 'even', 'room', 'add', 'save']) {
    await page.evaluate((s) => {
      const w = window.patchdeck.workshop;
      if (s === 'cut') w.marked = { from: 1, to: 2 };
      if (s === 'add') w.change({ ...w.work, under: { id: 'x', name: 'Night bus', seconds: 3, gain: -8 } });
      w.go(s);
    }, step);
    await look(`workshop, ${step}`);
  }
  await page.evaluate(() => { window.patchdeck.workshop.close(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
  // written notes: an empty page, and a small band in both views
  for (const view of ['', 'simple', 'sheet']) {
    await page.evaluate((v) => {
      const { book, notes } = window.patchdeck;
      const at = (beat, hz) => ({ beat, beats: 1, hz, midi: 69 + 12 * Math.log2(hz / 440), velocity: 0.8, pan: 0 });
      const four = Array.from({ length: 24 }, (_, i) => i);
      // the app's own names, as of parts that were played here
      const named = (id) => document.querySelector(`select[name="sound"] option[value="${id}"]`)?.textContent ?? id;
      if (v) book.take({ schema: 'score@1', title: 'A band', tempo: [{ beat: 0, bpm: 100 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 24, made_by: { software: 'a test', version: '1' }, parts: [{ name: named('sitar-synth'), role: 'pluck', notes: four.map((i) => at(i, [220, 277.18, 329.63][i % 3])) }, { name: named('fluid-bass'), role: 'bass', notes: four.map((i) => at(i, 55)) }, { name: named('vcsl-drum-kit'), role: 'drums', notes: four.map((i) => ({ beat: i, beats: 0.25, drum: i % 2 ? 'snare' : 'kick', velocity: 0.8, pan: 0 })) }] });
      const sheet = document.getElementById('sheet-notes');
      sheet.dispatchEvent(new CustomEvent('pd-opens'));
      sheet.showModal();
      if (v) notes.view.value = v;
      notes.show();
    }, view);
    if (view === 'sheet') await page.waitForSelector('.nt-page svg .abcjs-note', { state: 'attached', timeout: 15000 });
    await look(`written notes, ${view || 'empty'}`);
    if (view === 'simple') {
      // its three pages for changing, a note and some bars picked
      for (const page_ of ['note', 'bars', 'part']) {
        await page.evaluate((p) => {
          const { change } = window.patchdeck.notes;
          change.start();
          change.tabs.value = p;
          change.tabs.dispatchEvent(new Event('input'));
          if (p === 'note') change.act('next');
        }, page_);
        await look(`written notes, change: ${page_}`);
      }
      await page.evaluate(() => window.patchdeck.notes.change.done());
    }
    if (view === 'sheet') {
      await page.evaluate(() => { const s = document.getElementById('sheet-notes-save'); s.dispatchEvent(new CustomEvent('pd-opens')); s.showModal(); });
      await look('written notes, save');
    }
    await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].reverse().forEach((d) => d.close()));
  }
}

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function fitRun(name, type, launch, h) {
  const { URL_, check, ready } = h;
  const browser = await type.launch(launch);
  try {
    const one = async ([w, height], phone) => {
      const context = await browser.newContext({ viewport: { width: w, height }, colorScheme: 'dark', ...(phone && name !== 'firefox' && { isMobile: true }), ...(phone && { hasTouch: true }) });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const bad = [];
      let states = 0;
      try {
        await page.goto(`${URL_}?demo`);
        await ready(page);
        await everyState(page, async (state) => {
          states += 1;
          for (const words of await fitsNow(page)) bad.push(`${state}: ${words}`);
          if (bad.length && h.shotOf) await h.shotOf(page, `fit-${name}-${w}x${height}-${states}`);
        });
      } catch (err) {
        errors.push(String(err.message).split('\n')[0]);
      }
      check(name, `${w}x${height}: everything fits in ${states} states`, states > 20 && !bad.length && !errors.length, [...errors, ...bad].join(' | '));
      await context.close();
    };
    const all = [...PHONES.map((s) => [s, true]), ...WIDE.map((s) => [s, false])];
    await Promise.all(Array.from({ length: 3 }, async () => { while (all.length) await one(.../** @type {any} */ (all.shift())); }));
  } finally {
    await browser.close();
  }
}
