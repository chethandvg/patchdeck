// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What stands around the playing, in real browsers (parts of tests/browser/run.mjs):
//   turn      the key that turns the page sideways for a phone whose own turning is locked: one press turns it at once, one turns it
//             back, kept over a reload; the music plays on; a finger and a mouse move each kind of control along it as they do on a
//             page not turned; every part and sheet fits; on its side, and on a computer, nothing turns
//   lessons   every lesson walked to its end by its own "Show me", step by step, each in a page of its own
//   words     every word of every state of the page, shown or spoken, comes from the text table (?text=marked marks those), and no
//             {name} is left open; words planted on the page are found, so the check sees
//   visitors  the visitor mode: begun from Settings, only what is allowed is there and in reach, back to the start with no hand, a
//             reload stands in it still, Staff held and the code end it, and the owner's desk is as it was
import { HOLD_MS } from '../../src/visitors.js';
import { LESSONS } from '../../src/lessons/table.js';
import { bareWords, openNames } from '../text-check.mjs';
import { everyState, fitsNow } from './fit.mjs';

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function turnRun(name, type, launch, h) {
  const { check, open, ready, reach, shut, sleep, pointOn, fingerDrag, until } = h;
  const browser = await type.launch(launch);
  const sound = name !== 'webkit';
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, colorScheme: 'dark', ...(name !== 'firefox' && { isMobile: true }) });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, 0, { sound, path: sound ? '' : '?demo' });
    if (sound) await page.evaluate(() => window.patchdeck.useSetup(window.patchdeck.rig.current(), { take: true }));
    const now = () => page.evaluate(() => ({ turned: document.documentElement.hasAttribute('data-pd-turn'), view: document.querySelector('.pd').dataset.view, pressed: document.getElementById('turn').getAttribute('aria-pressed'), shown: document.getElementById('turn').checkVisibility(), parts: window.patchdeck.frame.parts.join() }));
    const first = await now();
    const t0 = Date.now();
    await page.locator('#turn').tap();
    await until(page, () => document.documentElement.hasAttribute('data-pd-turn') && document.querySelector('.pd').dataset.view === 'side');
    const took = Date.now() - t0;
    const turned = await now();
    check(name, 'one press turns the page sideways at once, and the key says so', first.shown && !first.turned && first.pressed === 'false' && turned.pressed === 'true' && turned.shown && took < 1000, `${took} ms; ${JSON.stringify(turned)}`);

    // every part and every sheet of it, on the turned page
    const bad = [];
    for (const part of await page.evaluate(() => window.patchdeck.frame.parts)) {
      await page.evaluate((id) => window.patchdeck.frame.show(id), part);
      for (const wrong of await fitsNow(page)) bad.push(`${part}: ${wrong}`);
    }
    for (const sheet of ['sheet-desk', 'sheet-songs', 'sheet-menu', 'sheet-settings', 'sheet-volume']) {
      await page.evaluate((id) => { const d = document.getElementById(id); d.dispatchEvent(new CustomEvent('pd-opens')); d.showModal(); }, sheet);
      for (const wrong of await fitsNow(page)) bad.push(`${sheet}: ${wrong}`);
      await shut(page);
    }
    check(name, 'on the turned page every part and sheet fits', !bad.length, bad.slice(0, 6).join(' | '));

    // a hand moves a control of each kind along it, on the turned page and on one that lies sideways by itself
    const cdp = name === 'chromium' ? await context.newCDPSession(page) : null;
    const KINDS = [['cross', 'value'], ['ch:A', 'level'], ['eq:A', 'low'], ['instrument', 'level']];
    const drags = async (isTurned) => {
      const got = {};
      for (const [module, part] of KINDS) {
        await page.evaluate(([m, p]) => window.patchdeck.rig.set(m, p, 0.2), [module, part]);
        const at = await reach(page, module, part);
        await fitsNow(page);
        const body = at.locator('.dj-c-body').first();
        const flat = await at.evaluate((el) => el.hasAttribute('data-flat') || el.localName === 'dj-fader');
        const { x, y } = await pointOn(body, 0.5);
        // 40 px along the control, in the page's directions: to the right, or up; on the turned page those are down, and to the right
        const [px, py] = flat ? [40, 0] : [0, -40];
        const [dx, dy] = isTurned ? [-py, px] : [px, py];
        if (cdp) await fingerDrag(cdp, { x, y }, dx, dy);
        else {
          await page.mouse.move(x, y);
          await page.mouse.down();
          for (let i = 1; i <= 10; i += 1) await page.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10);
          await page.mouse.up();
        }
        await sleep(50);
        got[`${module} ${part}`] = await page.evaluate(([m, p]) => window.patchdeck.rig.get(m).controls[p], [module, part]);
      }
      await shut(page);
      return got;
    };
    /** Where on a key a finger is that taps it at a share of its length from its top, as the page reads it. @param {boolean} isTurned */
    const placed = async (isTurned) => {
      if (sound) await page.evaluate(() => window.patchdeck.startSound());
      await until(page, () => !!window.patchdeck.rig.get('instrument').info && !window.patchdeck.rig.get('instrument').loading);
      await page.evaluate(() => { const { rig, frame } = window.patchdeck; frame.show('instrument'); rig.get('instrument').placed = (y) => ((window.placedAt = y), 1); });
      const read = [];
      for (const share of [0.2, 0.85]) {
        const box = await page.locator('[module="instrument"] [name="keys"] button:not([data-off])').nth(2).boundingBox();
        const [x, y] = isTurned ? [box.x + box.width * (1 - share), box.y + box.height / 2] : [box.x + box.width / 2, box.y + box.height * share];
        await page.touchscreen.tap(x, y);
        read.push(await page.evaluate(() => window.placedAt));
      }
      return read;
    };
    const onTurned = await drags(true);
    const placedTurned = await placed(true);
    // a tap of a pad and the row, where they are seen
    await page.evaluate(() => window.patchdeck.frame.show('songs'));
    const key = await pointOn(page.locator('#dock [data-part="pads"]'));
    await page.touchscreen.tap(key.x, key.y);
    const there = await page.evaluate(() => window.patchdeck.frame.part);

    await page.reload();
    await ready(page);
    const kept = await now();
    check(name, 'the choice is kept: after a reload the page is turned at once', kept.turned && kept.pressed === 'true' && kept.view === 'side', JSON.stringify(kept));
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
    // the phone is turned after all: the window is wide, so nothing of the page is
    await page.setViewportSize({ width: 664, height: 390 });
    await until(page, () => !document.documentElement.hasAttribute('data-pd-turn') && document.querySelector('.pd').dataset.view === 'side');
    const straight = await drags(false);
    const placedStraight = await placed(false);
    check(name, 'how low on a key a finger taps it is read the same on the turned page', [placedTurned, placedStraight].every(([high, low]) => Math.abs(high - 0.2) < 0.04 && Math.abs(low - 0.85) < 0.04), JSON.stringify({ placedTurned, placedStraight }));
    const same = Object.keys(onTurned).filter((k) => Math.abs(onTurned[k] - straight[k]) < 0.02 && Math.abs(onTurned[k] - 0.2) > 0.01);
    check(name, `${cdp ? 'a finger' : 'a mouse'} moves each kind of control along it on the turned page as on one not turned, and a tap opens a part`, same.length === KINDS.length && there === 'pads', JSON.stringify({ onTurned, straight, there }));
    await page.setViewportSize({ width: 390, height: 664 });
    await until(page, () => document.documentElement.hasAttribute('data-pd-turn'));
    const back = await pointOn(page.locator('#turn'));
    await page.touchscreen.tap(back.x, back.y);
    await until(page, () => !document.documentElement.hasAttribute('data-pd-turn') && document.querySelector('.pd').dataset.view === 'upright');
    check(name, 'one more press turns it back, and nothing of the desk changed', (await now()).parts === first.parts && (await now()).pressed === 'false');

    if (sound) {
      await page.evaluate(() => window.patchdeck.startSound());
      await page.evaluate(() => window.patchdeck.begin(true));
      const plays = await page.evaluate(async () => {
        const { rig, sound } = window.patchdeck;
        const deck = rig.get('deck:A');
        if (!deck.deck.track.loaded) return null;
        deck.play(true);
        await new Promise((r) => setTimeout(r, 800));
        const sent = sound.engine.sent ?? 0;
        const was = deck.deck.beat;
        document.getElementById('turn').click();
        await new Promise((r) => setTimeout(r, 700));
        document.getElementById('turn').click();
        await new Promise((r) => setTimeout(r, 500));
        return { on: deck.deck.playing, moved: deck.deck.beat - was, sent: (sound.engine.sent ?? 0) - sent };
      });
      check(name, 'turning while a song plays touches nothing of the music', plays === null || (plays.on && plays.moved > 1), JSON.stringify(plays));
    }
    await context.close();

    const computer = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await computer.goto(`${h.URL_}?demo`);
    await ready(computer);
    check(name, 'a computer’s wide window has no such key', !(await computer.evaluate(() => { document.getElementById('first').hidden = true; return document.getElementById('turn').checkVisibility(); })));
    check(name, 'no script error (the turned page)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}

/** Steps that a stand-in cannot end: a real MIDI controller has to be there. */
const NEEDS_MORE = new Set(['controller']);

/** PATCHDECK_TEST_SLOW=4: every lesson on a processor so many times slower, as an older phone's (Chromium). */
const SLOW = Number(process.env.PATCHDECK_TEST_SLOW ?? 1);

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function lessonsRun(name, type, launch, h) {
  const { check, ready, until, sleep, URL_ } = h;
  const asks = name === 'chromium' ? { args: [...(launch.args ?? []), '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } : { firefoxUserPrefs: { ...launch.firefoxUserPrefs, 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } };
  const browser = await type.launch({ ...launch, ...asks });
  const ids = LESSONS.map((l) => l.id).filter((id) => !NEEDS_MORE.has(id) && !(id === 'tab' && name === 'firefox')); // Firefox gives no tab's sound: the lesson says so, and its steps are passed over
  const walk = async (id) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 740 }, colorScheme: 'dark', hasTouch: true, ...(name === 'chromium' && { isMobile: true }) });
    // a lesson never reaches another server: a friend's place is played by the page itself
    const asked = [];
    await context.route(/^https:/, (r) => (asked.push(r.request().url().slice(0, 60)), r.abort()));
    const page = await context.newPage();
    if (SLOW > 1 && name === 'chromium') await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('websocket', (w) => asked.push(w.url()));
    const t0 = Date.now();
    let steps = 0;
    try {
      await page.goto(URL_);
      await ready(page);
      await page.click('#first-play');
      await until(page, () => window.patchdeck.sound && !window.patchdeck.sound.pending);
      await page.evaluate((x) => document.getElementById('lessons').open(document.querySelector('#lessons button'), x), id);
      await page.evaluate(async () => (window.lesson = await document.getElementById('lessons').made()));
      await until(page, () => !!window.lesson.walk, null, 20000);
      const n = await page.evaluate(() => window.lesson.lesson.steps.length);
      for (; steps < n; steps += 1) {
        const at = await page.evaluate(() => ({ shows: !!window.lesson.walk.step.show, done: window.lesson.walk.done }));
        if (at.shows && !at.done) await page.evaluate(() => document.querySelector('.pd-lesson [name="show"]').click());
        if (at.shows || at.done) await until(page, () => window.lesson.walk.done, null, 25000);
        await sleep(60);
        await page.evaluate(() => document.querySelector('.pd-lesson [name="next"]').click());
        await sleep(120);
      }
    } catch (err) {
      errors.push(`step ${steps + 1}: ${String(err.message).split('\n')[0].slice(0, 160)}; ${await page.evaluate(() => document.querySelector('.pd-lesson')?.innerText.replace(/\s+/g, ' ').slice(0, 160) ?? '').catch(() => '')}`);
    }
    check(name, `the lesson "${id}" can be walked to its end by Show me`, !errors.length && !asked.length, [...errors, ...asked].slice(0, 3).join(' | ') || `${steps} steps in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    await context.close();
  };
  try {
    await Promise.all(Array.from({ length: 3 }, async () => { while (ids.length) await walk(/** @type {string} */ (ids.shift())); }));
  } finally {
    await browser.close();
  }
}

/** Takes down every text that comes onto the page, every spoken attribute and every announcement, as it changes. */
const LISTEN = () => {
  const NAMES = ['aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'title', 'alt', 'placeholder', 'label', 'data-n'];
  const shown = (el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE', 'META', 'LINK'].includes(el.tagName) && !el.matches('pre[translate="no"]');
  const where = (el) => `${el.closest('[module]')?.getAttribute('module') ?? el.closest('dialog, section, header, nav')?.id ?? ''} <${el.localName}${el.getAttribute('name') ? ` ${el.getAttribute('name')}` : ''}>`;
  const seen = new Map();
  const note = (text, at) => { const like = `${at} ${text}`.replace(/\d+/g, '0'); if (!seen.has(like)) seen.set(like, { text, where: at }); };
  const take = (root) => {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (!shown(el)) continue;
      // what a person, a file or a device named is marked as not to be translated
      for (const n of el.childNodes) if (n.nodeType === 3 && n.data.trim() && !el.closest('[translate="no"]')) note(n.data.trim(), where(el));
      for (const a of NAMES) if (el.getAttribute(a)) note(el.getAttribute(a), `${where(el)} ${a}`);
    }
  };
  window.pdSeen = seen;
  let on = false;
  new MutationObserver((list) => {
    if (!on && !(on = !!document.querySelector('[data-t]')?.textContent.startsWith('⟦'))) return;
    for (const { type, target, addedNodes, attributeName } of list) {
      if (type === 'attributes') {
        const text = target.getAttribute(attributeName);
        if (text) note(text, `${where(target)} ${attributeName}`);
      } else if (type === 'characterData') {
        const el = target.parentElement;
        if (el && shown(el) && target.data.trim() && !el.closest('[translate="no"]')) note(target.data.trim(), where(el));
      } else {
        for (const n of addedNodes) {
          if (n.nodeType === 1) take(n);
          else if (n.nodeType === 3 && n.data.trim() && shown(target) && !target.closest('[translate="no"]')) note(n.data.trim(), where(target));
        }
      }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NAMES });
};
/** What people, files and devices name, as it may stand in a spoken text: the songs of a first desk and of the demo, friends' letters. */
const DATA = ['Morning tram', 'Night bus', 'Test track', 'Genesis', 'Patchdeck', /^[A-Z]$/];

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function wordsRun(name, type, launch, h) {
  const { check, ready, sleep, until, URL_ } = h;
  const browser = await type.launch(launch);
  const sound = name !== 'webkit';
  try {
    const context = await browser.newContext({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' });
    await context.addInitScript(LISTEN);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${URL_}?${sound ? '' : 'demo&'}text=marked`);
    await ready(page);
    if (sound) {
      await page.click('#first-play');
      await until(page, () => window.patchdeck.sound && !window.patchdeck.sound.pending && document.getElementById('first').hidden, null, 15000);
      await sleep(1500);
    }
    let states = 0;
    await everyState(page, async () => { states += 1; await sleep(30); });
    // every control moved and every key pressed twice, so that each says what it has to say
    const pressed = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const leave = new Set(['open', 'second', 'full', 'record', 'own', 'replace', 'import', 'export', 'connect', 'device', 'unload', 'take']);
      let n = 0;
      for (const el of document.querySelectorAll('#desk [module] :is(dj-knob, dj-fader, dj-choice, dj-button)[name]')) {
        if (!el.isConnected || leave.has(el.getAttribute('name')) || el.closest('[inert]')) continue;
        n += 1;
        if (el.localName === 'dj-button') {
          for (let i = 0; i < 2; i += 1) (el.querySelector('button')?.click(), await wait(8));
        } else if (el.localName === 'dj-choice') {
          const keys = [...el.querySelectorAll('[role="radio"]')];
          const was = keys.find((k) => k.getAttribute('aria-checked') === 'true');
          for (const k of [...keys, was]) (k?.click(), await wait(4));
        } else {
          const i = el.querySelector('input');
          const was = el.value;
          for (const v of [i?.min, i?.max, was]) if (i) (el.set ? el.set(Number(v)) : 0, await wait(4));
        }
      }
      await wait(400);
      return n;
    });
    const read = () => page.evaluate(() => [...window.pdSeen.values()]);
    const texts = await read();
    const songs = await page.evaluate(() => [...window.patchdeck.tracks.list.values()].map((e) => e.name));
    const data = [...DATA, ...songs, ...songs.map((s) => s.replace(/\.[^.]+$/, ''))];
    const bare = bareWords(texts, data);
    check(name, `every word of ${states} states and ${pressed} controls, shown or spoken, comes from the text table`, texts.length > 400 && states > 20 && pressed > 60 && !bare.length, bare.slice(0, 8).map((b) => `${b.word} (${b.where})`).join(' | ') || `${texts.length} texts`);
    check(name, 'and none of them shows a {name} left open', !openNames(texts).length, JSON.stringify(openNames(texts).slice(0, 5)));
    await page.evaluate(() => { const el = document.createElement('p'); el.textContent = 'Quokka'; el.setAttribute('aria-label', 'Narwhal'); document.querySelector('.pd').append(el); setTimeout(() => el.remove(), 20); });
    await sleep(120);
    const planted = bareWords((await read()).slice(texts.length), data);
    check(name, 'two words planted on the page for a moment are found', planted.length === 2, JSON.stringify(planted));
    check(name, 'no script error (words)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function visitorsRun(name, type, launch, h) {
  const { check, open, ready, until, sleep } = h;
  const browser = await type.launch(launch);
  try {
    const page = await (await browser.newContext({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await page.evaluate(() => window.patchdeck.begin(true));
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.playing, null, 20000);
    await page.evaluate(() => window.patchdeck.deskSheet.add('looper'));
    const owner = await page.evaluate(() => window.patchdeck.frame.parts.join());
    await page.evaluate(() => { const d = document.getElementById('sheet-settings'); d.dispatchEvent(new CustomEvent('pd-opens')); d.showModal(); });
    await page.locator('pd-visitors button').click();
    await until(page, () => document.querySelector('.pd-vm-ask')?.open);
    const code = await page.evaluate(() => /\d{4,}/.exec(document.querySelector('.pd-vm-ask [name="out"]').textContent)?.[0] ?? '');
    // the songs and the drums alone
    await page.evaluate(() => { for (const box of document.querySelectorAll('.pd-vm-ask input[type="checkbox"]')) { const want = ['songs', 'pads'].includes(box.value) || /^(deck|cross|ch|eq|filter|pads)/.test(box.value); if (box.checked !== want) box.click(); } });
    await page.click('.pd-vm-ask [name="begin"]');
    await until(page, () => document.documentElement.hasAttribute('data-pd-visitors'), null, 5000).catch(() => until(page, () => document.documentElement.hasAttribute('data-pd-visitors'), null, 5000));
    await sleep(400);
    const inMode = () => page.evaluate(() => ({ parts: window.patchdeck.frame.parts.join(), menu: !!document.querySelector('.pd-menu')?.checkVisibility(), together: !!document.getElementById('together')?.checkVisibility(), staff: !!document.querySelector('[name="staff"]')?.checkVisibility(), playing: window.patchdeck.rig.get('deck:A').deck.playing }));
    const mode = await inMode();
    const wrong = await fitsNow(page);
    check(name, 'for visitors only the allowed parts are there, with Staff in place of the owner’s keys, and the music plays on', mode.parts === 'songs,pads' && !mode.menu && !mode.together && mode.staff && mode.playing && code.length >= 4, JSON.stringify({ ...mode, code: code.length }));
    check(name, 'and everything fits', !wrong.length, wrong.join(' | '));
    await page.reload();
    await ready(page);
    await until(page, () => document.querySelector('[name="staff"]')?.checkVisibility(), null, 15000);
    const again = await inMode();
    check(name, 'a page loaded again stands in the visitor mode still', again.parts === 'songs,pads' && !again.menu, JSON.stringify(again));
    // Staff held for its time, a wrong code, the right one
    const staff = page.locator('[name="staff"]');
    await fitsNow(page); // its letters are there, and it stands where it stays
    const hold = async (ms) => { const box = await staff.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await sleep(ms); await page.mouse.up(); };
    await hold(500);
    const soon_ = await page.evaluate(() => !!document.querySelector('dialog[name="pad"]')?.open);
    await hold(HOLD_MS + 400);
    await until(page, () => document.querySelector('dialog[name="pad"]')?.open, null, 5000);
    const type_ = (digits) => page.keyboard.type(digits, { delay: 30 });
    await type_(code.replace(/./g, (d) => String((Number(d) + 1) % 10)));
    await sleep(300);
    const refused = await inMode();
    await type_(code);
    await until(page, () => !document.documentElement.hasAttribute('data-pd-visitors') && document.querySelector('.pd-menu')?.checkVisibility(), null, 10000);
    await sleep(300);
    const out = await page.evaluate(() => ({ parts: window.patchdeck.frame.parts.join(), together: document.getElementById('together').checkVisibility() }));
    check(name, 'Staff held for its time and the right code end it; a short press and a wrong code do not; the owner’s desk is as it was', !soon_ && refused.staff && out.parts === owner && out.together, JSON.stringify({ soon_, out, owner }));
    check(name, 'no script error (visitors)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}
