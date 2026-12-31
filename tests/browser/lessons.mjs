// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The lessons on the page (the part "lessons"; Chromium and Firefox): a first visit has one line, whose first key brings the first
// lesson and its music in one press; the next visit has none, and nothing of the lessons is fetched before they are asked for; a person with a desk of their own, a track that plays, a cue
// point, a turned control and a body colour of their choice does the first lesson by hand (a mouse and the keys), stops, and
// finds everything as it was, the music paused where it stood; a lesson done by Show me alone on a phone; one stopped halfway;
// how far they came, in the list and after a reload; one begun while the colour editor is open and a pad's sound is recorded, whose
// own sound does not start at first; an event with the practice guest, by hand on a phone, that asks no server;
// every control a lesson names is there on its desk; at every form of the
// window the panel and the desk do not overlap, the control stands in the middle of what is seen of the desk, the panel keeps
// one height through a lesson and no word of it is cut; no word that is not the tables'.
// everyLessonRun (the part "everylesson", long) walks every lesson with Show me, but for the steps that need what a machine has not.
import { fileURLToPath } from 'node:url';
import { LESSONS, deskOf } from '../../src/lessons/table.js';
import { beside } from '../../src/lessons/beside.js';
import { MATCH } from '../beat-track.mjs';
import { bareWords, openNames } from '../text-check.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
const FORMS = [[320, 700], [390, 844], [844, 390], [768, 1024], [1280, 800], [1920, 1080], [3440, 1080], [1080, 1920]];

/** What the panel and the practice desk say now. */
const LOOK = () => {
  const root = document.querySelector('.pd-lesson');
  if (!root) return null;
  const part = (name) => root.querySelector(`[name="${name}"]`);
  const able = (name) => part(name).getAttribute('aria-disabled') !== 'true';
  return { title: part('title').textContent, at: part('at').textContent, say: part('say').textContent, note: part('note').textContent, where: part('where').hidden ? '' : part('where').textContent, next: part('next').textContent, show: able('show'), back: able('back'), on: able('next') };
};
/** The person's own desk, as far as it can be told from outside. */
const MINE = () => {
  const p = window.patchdeck;
  const a = p.rig.get('deck:A');
  return { modules: [...p.rig.modules.keys()].join(), controls: JSON.stringify([...p.rig.modules.values()].map((m) => [m.id, m.on, m.controls])), track: a.deck.track.title, cues: a.cues.join(), theme: document.documentElement.dataset.djTheme ?? '', tracks: [...p.tracks.list.values()].map((e) => e.name).join(), level: document.getElementById('desk').dataset.level, kept: ['patchdeck.library', 'patchdeck.route', 'patchdeck.turn', 'patchdeck.deskLeft'].map((k) => localStorage.getItem(k)).join('|') };
};
const PLACE = () => { const d = window.patchdeck.rig.get('deck:A').deck; return { playing: d.playing, beat: d.beat }; };

/** The runner's helpers for a page with lessons. @param {import('playwright').Page} page @param {Record<string, any>} h */
const lessonsOn = (page, h) => {
  const key = (name) => page.locator(`.pd-lesson button[name="${name}"]`);
  const look = () => page.evaluate(LOOK);
  /** The step's text stands there, its control outlined on the practice desk. */
  const step = (n) => h.until(page, (k) => new RegExp(`^Step ${k} of`).test(document.querySelector('.pd-lesson [name="at"]')?.textContent ?? ''), n, 40000);
  const done = (ms = 15000) => h.until(page, () => document.querySelector('.pd-lesson [name="note"]')?.hasAttribute('data-done'), null, ms).then(() => true, () => false);
  const desk = () => /** @type {import('playwright').Frame} */ (page.frames().find((f) => /[?&]practice/.test(f.url())));
  const open = async (id) => {
    await page.evaluate(() => document.getElementById('lessons').querySelector('button').click());
    await page.locator('.pd-ls-list[open]').waitFor();
    const row = page.locator(`.pd-ls-list [data-lesson="${id}"]`);
    await row.evaluate((el) => (el.closest('details').open = true));
    await row.click();
    await page.locator('.pd-lesson').waitFor();
    await step(1);
  };
  const stop = async () => {
    await key('stop').click();
    await h.until(page, () => !document.querySelector('.pd-lesson'), null, 15000);
  };
  return { key, look, step, done, desk, open, stop };
};

/**
 * @param {string} name The browser.
 * @param {import('playwright').BrowserType} type
 * @param {object} launch
 * @param {Record<string, any>} h The runner's helpers (run.mjs).
 */
export async function lessonsRun(name, type, launch, h) {
  const { check, ready, until, soon, drawn, analysed, shot, URL_, state: _state } = h;
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const asked = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname.split('/').at(-1)));
  const l = lessonsOn(page, h);
  try {
    // --- the first visit, and the next ---
    await page.goto(URL_);
    await ready(page);
    const line = page.locator('#first');
    const first = { shown: await line.isVisible(), says: (await line.textContent()).trim(), open: await page.evaluate(() => !!document.querySelector('.pd-lesson, dialog[open]')) };
    const fetched = () => asked.filter((f) => /^lessons-.*\.(js|css)$/.test(f ?? '')).length;
    const early = fetched();
    // the first line's first key: one press, and the first track is heard with the first lesson beside it
    await page.evaluate(() => {
      const from = performance.now();
      const w = /** @type {any} */ (window);
      const look = setInterval(() => {
        const s = document.querySelector('iframe')?.contentWindow?.patchdeck?.sound;
        const r = s?.engine.reading(0);
        if (r && Math.max(r.low, r.mid, r.high) > 0.01) clearInterval(look), (w.heardAfter = Math.round(performance.now() - from));
      }, 10);
    });
    await page.click('#first [data-lesson="first"]');
    await l.step(1);
    await until(page, () => window.heardAfter > 0, null, 20000);
    const one = { heard: await page.evaluate(() => window.heardAfter), fetched: fetched(), title: (await l.look()).title, plays: await l.desk().evaluate(() => window.patchdeck.rig.get('deck:A').deck.playing), silent: await page.evaluate(() => !window.patchdeck.sound) };
    await l.stop();
    const focus = await page.evaluate(() => document.activeElement?.getAttribute('data-lesson'));
    check(name, 'on a first visit one press on the first line opens the first lesson and its track is heard; nothing of the lessons was fetched before that press; Stop gives the focus back to its key', one.title === 'Your first sound' && one.plays && one.silent && early === 0 && one.fetched === 2 && focus === 'first', JSON.stringify({ ...one, early, focus }));
    await page.reload();
    await ready(page);
    const second = await line.isVisible();
    check(name, 'a first visit has one line that names the lessons, and opens none; the next visit has no line', first.shown && /first lesson/.test(first.says) && !first.open && !second, JSON.stringify({ first, second }));

    // --- a desk of one's own, its music on ---
    await page.evaluate(() => { const t = document.getElementById('theme'); t.value = 'clay'; t.dispatchEvent(new Event('input')); });
    await page.setInputFiles('pd-tracks [name="pick"]', `${FILES}/${MATCH[0].name}`);
    await analysed(page, MATCH[0].name);
    await page.evaluate(() => { const level = document.getElementById('level'); level.value = '5'; level.dispatchEvent(new Event('input')); });
    await until(page, () => !!window.patchdeck.rig.get('fx:1'));
    await page.locator('pd-tracks [data-act="load"][data-deck="deck:A"]').first().click();
    await until(page, () => /is on deck A/.test(document.querySelector('pd-tracks [name="msg"]').textContent)); // its kept cue points have come
    await page.evaluate(() => { const p = window.patchdeck; p.rig.set('eq:A', 'low', 0.3); p.rig.get('deck:A').deck.seek(40); p.rig.get('deck:A').mark(2); p.rig.get('deck:A').play(true); });
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.beat > 42);
    const mine = await page.evaluate(MINE);

    // --- the first lesson by hand ---
    await page.click('#settings summary');
    await page.focus('pd-lessons button');
    await page.keyboard.press('Enter');
    await page.locator('.pd-ls-list[open]').waitFor();
    const list = await page.evaluate(() => ({ paths: document.querySelectorAll('.pd-ls-list details').length, open: [...document.querySelectorAll('.pd-ls-list details[open] summary')].map((s) => s.textContent), lessons: document.querySelectorAll('.pd-ls-list [data-lesson]').length, off: document.querySelectorAll('.pd-ls-list [aria-disabled="true"]').length, sideways: document.querySelector('.pd-ls-list').scrollWidth - document.querySelector('.pd-ls-list').clientWidth }));
    check(name, 'the list opens from Settings by the keys: eight paths, the one of the level in use open, every lesson there', list.paths === 8 && list.open.length === 1 && /^5/.test(list.open[0]) && list.lessons === LESSONS.length && list.off === 0 && list.sideways <= 0, JSON.stringify(list));
    await page.locator('.pd-ls-list details summary').first().click();
    await page.click('.pd-ls-list [data-lesson="first"]');
    await l.step(1);
    const paused = await page.evaluate(PLACE);
    const [frame, begun] = [l.desk(), await l.look()];
    const alone = await frame.evaluate(() => ({ tracks: [...window.patchdeck.tracks.list.values()].map((e) => e.name), theme: document.documentElement.dataset.djTheme, holds: window.patchdeck.rig.get('deck:A').deck.track.title, header: ['level', 'settings', 'first', 'join'].filter((id) => document.getElementById(id).checkVisibility()) }));
    check(name, 'the lesson opens on a desk of its own: its two tracks and no other, the first of them on its deck, the same body colour, and of the header only what a lesson needs; the person\'s music is paused', !paused.playing && alone.tracks.join() === 'Practice one.wav,Practice two.wav' && alone.theme === 'clay' && alone.holds === 'Practice one' && !alone.header.length && begun.next === 'Skip' && !begun.back && begun.show && begun.where === 'Master: Level', JSON.stringify({ paused, alone, begun }));
    const steps = [];
    /** Done, said and shown, and only then: Next, by its key. */
    const next = async (act) => {
      const waits = (await l.look()).next;
      await act();
      const ok = await l.done();
      steps.push([waits, ok, (await l.look()).next]);
      await l.key('next').click();
    };
    const play = frame.locator('[module="deck:A"] dj-button[name="play"] button');
    await l.key('where').click(); // the panel's key leads to the control, where the keys work it
    const led = await frame.evaluate(() => document.activeElement?.closest('[name="level"]')?.closest('[module]')?.getAttribute('module'));
    await next(async () => { for (let i = 0; i < 4; i += 1) await page.keyboard.press('PageDown'); });
    await l.step(2);
    await play.focus();
    await next(() => page.keyboard.press('Space'));
    await l.step(3);
    await next(() => play.click());
    await l.step(4);
    await next(() => frame.locator('#tracks li button[data-act="load"]').nth(1).click());
    const end = await l.look();
    check(name, 'four steps done by the mouse and by the keys: each says Done once it is done and Skip becomes Next; the panel\'s key leads to the control; the end names the next lesson', steps.every(([a, ok, b]) => a === 'Skip' && ok && b === 'Next') && steps.length === 4 && led === 'master' && /last step/.test(end.say) && /Find a place in the track/.test(end.say) && end.next === 'Next lesson', JSON.stringify({ steps, led, end }));
    await frame.locator('[module="deck:A"] dj-button[name="play"] button').press('Escape');
    const back = await page.evaluate(() => document.activeElement?.getAttribute('name'));
    await l.stop();
    await drawn(page);
    const after = await page.evaluate(MINE);
    const where = await page.evaluate(PLACE);
    const home = await page.evaluate(() => ({ focus: !!document.activeElement?.closest('pd-lessons'), says: document.getElementById('status').textContent, frames: document.querySelectorAll('iframe').length, away: window.patchdeck.rig.away, header: document.getElementById('level').checkVisibility() }));
    check(name, 'Stop: the person\'s desk, track, cue point, controls, list, body colour and level are as they were, the music paused where it stood, and the focus on the key that opened the lessons', JSON.stringify(after) === JSON.stringify(mine) && /\d/.test(mine.cues) && !where.playing && Math.abs(where.beat - paused.beat) < 0.01 && back === 'next' && home.focus && /as you left it, with the music paused/.test(home.says) && home.frames === 0 && !home.away && home.header, JSON.stringify({ mine, after, paused, where, back, home }));
    await page.evaluate(() => window.patchdeck.rig.get('deck:A').play(true));
    check(name, 'and it plays on from there', await until(page, (b) => window.patchdeck.rig.get('deck:A').deck.beat > b + 1, where.beat, 8000).then(() => true, () => false));

    // --- one by Show me, on a phone ---
    await page.setViewportSize({ width: 390, height: 844 });
    await l.open('bass');
    const shown = [];
    const heights = [];
    for (let n = 1; n <= 4; n += 1) {
      await l.step(n);
      heights.push(await page.evaluate(() => Math.round(document.querySelector('.pd-ls-panel').getBoundingClientRect().height * 100) / 100));
      await l.key('show').click();
      shown.push(await l.done(20000));
      if (n === 2) await shot(page, `${name}-lesson-390`);
      await l.key('next').click();
    }
    const cuts = await l.desk().evaluate(() => ['A', 'B'].map((x) => window.patchdeck.rig.get(`eq:${x}`).controls.cutLow));
    check(name, 'the swap of the basses done by Show me alone, on a phone: every step passes, and the panel keeps one height', shown.every(Boolean) && cuts.join() === 'true,false' && new Set(heights).size === 1, JSON.stringify({ shown, cuts, heights }));

    // --- the next lesson from the end of one, stopped halfway ---
    await l.key('next').click();
    await until(page, () => /filter/.test(document.querySelector('.pd-lesson [name="title"]')?.textContent ?? ''), null, 15000);
    await l.step(1);
    await l.key('show').click();
    await l.done();
    await l.key('next').click();
    await l.step(2);
    await l.key('back').click();
    const again = await l.look();
    await l.key('next').click();
    await l.key('show').click(); // and called back by Stop
    await l.stop();
    const half = await page.evaluate(MINE);
    await page.evaluate(() => document.getElementById('lessons').querySelector('button').click());
    await page.locator('.pd-ls-list[open]').waitFor();
    const far = () => page.evaluate(() => Object.fromEntries(['first', 'bass', 'filter', 'tempo'].map((id) => [id, document.querySelector(`.pd-ls-list [data-lesson="${id}"] small`).textContent])));
    const came = await far();
    await page.keyboard.press('Escape');
    await page.reload();
    await ready(page);
    await page.evaluate(() => document.getElementById('lessons').querySelector('button').click());
    await page.locator('.pd-ls-list[open]').waitFor();
    const kept = await far();
    check(name, 'the next lesson follows from the end of one; Back finds a done step done; stopped halfway the person\'s desk is as it was; the list says how far they came, also after a reload', again.at === 'Step 1 of 3' && again.note === 'Done.' && JSON.stringify(half) === JSON.stringify(mine) && came.first === 'Done.' && came.bass === 'Done.' && came.filter === '1 of 3 steps done' && came.tempo === '2 steps' && JSON.stringify(kept) === JSON.stringify(came), JSON.stringify({ again, came, kept, same: JSON.stringify(half) === JSON.stringify(mine) }));
    await page.keyboard.press('Escape');

    // --- begun over the open colour editor and a pad's take, on a page whose engine does not come at first ---
    await page.addInitScript(() => {
      // asked at the call: Firefox runs this in the frame before the practice desk has its address
      const real = AudioWorklet.prototype.addModule;
      AudioWorklet.prototype.addModule = function (...args) {
        if (window === top || !(/** @type {any} */ (top).fails > 0)) return real.apply(this, args);
        /** @type {any} */ (top).fails -= 1;
        return Promise.reject(new TypeError('no network'));
      };
    });
    await page.evaluate(() => {
      Object.assign(window, { fails: 2, ended: false }); // as the page loads, and at its first start
      window.patchdeck.own.stop = () => (window.ended = true);
      document.querySelector('pd-theme button').click();
    });
    await page.locator('.pd-th').waitFor();
    await page.evaluate(() => document.getElementById('lessons').querySelector('button').click());
    await page.locator('.pd-ls-list[open]').waitFor();
    await page.locator('.pd-ls-list [data-lesson="first"]').evaluate((el) => el.click());
    const says = (/** @type {string} */ words) => until(page, (w) => document.querySelector('.pd-lesson [name="say"]')?.textContent?.includes(w), words, 20000).then(() => true, () => false);
    const failed = await says('did not start');
    const cleared = await page.evaluate(() => ({ editor: !!document.querySelector('.pd-th'), side: document.documentElement.hasAttribute('data-pd-side'), ended: window.ended, show: document.querySelector('.pd-lesson [name="show"]').getAttribute('aria-disabled') }));
    await l.key('show').click();
    await l.step(1);
    check(name, 'a lesson takes the page: the colour editor closes and a pad\'s take ends; where its sound does not start the panel says so, and Show me starts it', failed && !cleared.editor && !cleared.side && cleared.ended && cleared.show === 'false', JSON.stringify({ failed, cleared }));
    await l.stop();
    await page.evaluate(() => delete (/** @type {any} */ (window.patchdeck.own)).stop);

    // --- an event, with the guest this page makes, by hand on the phone ---
    const sockets = [];
    page.on('websocket', (w) => sockets.push(w.url()));
    // what the practice page has of its other device at the moment the person's hand can first reach it (lessons/index.js, #openDesk)
    await page.evaluate(() => {
      window.reached = [];
      new MutationObserver((list) => {
        for (const { target } of list) {
          if (!target.matches?.('.pd-ls-desk[data-ready]')) continue;
          const p = target.contentWindow.patchdeck;
          window.reached.push({ inert: target.inert, alone: p.event.alone, guest: !!p.event.over.connect, host: p.guest?.over.link?.includes('#event.') === true && p.guest.over.relays.length === 0 });
        }
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-ready'] });
    });
    await l.open('event');
    const party = l.desk();
    const passed = [];
    const act = async (n, ...hands) => {
      await l.step(n);
      await h.sleep(500); // a list that has just moved takes no press for a moment (event/screen.js), as no person's hand is that fast
      for (const hand of hands) await hand();
      passed.push(await l.done(12000));
      const say = await l.look();
      await l.key('next').click();
      return say;
    };
    // a step passed over is done for the person: the event runs, and the guest comes to the door
    await l.key('next').click();
    await l.step(2);
    const forThem = await party.locator('pd-host [data-act="in"][data-pd-here]').waitFor({ timeout: 10000 }).then(() => true, () => false);
    // ended too early, the step's control is not there: the panel says so, and Back leads to the step that brings it
    for (let i = 0; i < 2; i += 1) await party.locator('pd-host [name="end"]').click();
    const missed = await until(page, () => /press Back/.test(document.querySelector('.pd-lesson [name="note"]').textContent), null, 12000).then(() => true, () => false);
    await l.key('back').click();
    await act(1, () => party.locator('dj-event dj-button[name="start"] button').click());
    await l.step(2);
    await until(party, () => document.querySelector('pd-host [data-act="in"][data-pd-here]'), null, 10000); // the guest comes to the door, and its key is outlined then
    await soon(party, () => { const b = document.querySelector('[data-pd-here]').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }, null, 5000);
    const door = await l.look();
    await act(2, () => party.locator('pd-host [data-act="in"]').click());
    await act(3, () => party.locator('pd-host select[name="what"]').selectOption('pads'), () => party.locator('pd-host [data-act="hand"]').click());
    const whose = await party.evaluate(() => document.querySelector('dj-pads').getAttribute('aria-description'));
    await act(4, () => party.locator('pd-host [data-act="take"]').click());
    await act(5, () => party.locator('pd-host [name="end"]').click(), () => party.locator('pd-host [name="end"]').click());
    const over = await party.evaluate(() => ({ on: window.patchdeck.event.on, plays: window.patchdeck.rig.get('deck:A').deck.playing, finding: window.patchdeck.event.relays }));
    check(name, 'an event done by hand on a phone with the practice guest: it comes to the door, is let in, plays the pads it is handed, gives them back, and the event ends with the music on; no server was asked; Skip begins the event for the person, and a step whose control is gone says to go back', forThem && missed && passed.length === 5 && passed.every(Boolean) && /^Let in Practice guest$/.test(door.where) && /Practice guest/.test(whose ?? '') && !over.on && over.plays && !over.finding && !sockets.length, JSON.stringify({ passed, forThem, missed, door: door.where, whose, over, sockets }));
    await l.stop();
    await l.open('guest');
    await l.stop();
    await l.open('sync');
    const [hosting, joining, any] = await page.evaluate(() => window.reached);
    check(name, 'the practice desk is out of reach until its other device stands, so no key pressed early asks a server; on every practice desk an event asks none', !!any && ![hosting, joining, any].some((x) => x.inert) && hosting.guest && joining.host && any.alone, JSON.stringify({ hosting, joining, any }));

    // --- the forms of the window ---
    const forms = [];
    for (const [width, height] of FORMS) {
      await page.setViewportSize({ width, height });
      await soon(page, ([w]) => document.querySelector('.pd-lesson').getBoundingClientRect().width === document.documentElement.clientWidth && innerWidth === w, [width], 2000);
      // the control comes back into the middle by itself once the desk has laid itself out for its new frame: read once it stands
      await until(l.desk(), () => { const top = document.querySelector('[data-pd-here]').getBoundingClientRect().top; const was = window.hereAt; window.hereAt = { top, n: was && Math.abs(was.top - top) < 0.5 ? was.n + 1 : 0 }; return window.hereAt.n > 30 && top >= 0 && top < innerHeight; }, null, 6000).catch(() => {});
      const inside = await l.desk().evaluate(() => { const b = document.querySelector('[data-pd-here]').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, w: innerWidth, h: innerHeight, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, form: document.getElementById('app').dataset.form }; });
      const out = await page.evaluate(() => {
        const [frame, panel] = ['.pd-ls-desk', '.pd-ls-panel'].map((s) => document.querySelector(s).getBoundingClientRect());
        const keys = [...document.querySelectorAll('.pd-ls-panel button')].map((b) => b.getBoundingClientRect());
        const box = document.querySelector('.pd-ls-in');
        return { over: Math.min(frame.right, panel.right) - Math.max(frame.left, panel.left) > 0.5 && Math.min(frame.bottom, panel.bottom) - Math.max(frame.top, panel.top) > 0.5, beside: document.querySelector('.pd-lesson').hasAttribute('data-beside'), cut: [box.scrollHeight - box.clientHeight, box.scrollWidth - box.clientWidth, document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth], least: Math.min(...keys.map((k) => Math.min(k.width, k.height))), outside: keys.filter((k) => k.bottom > innerHeight + 0.5 || k.right > innerWidth + 0.5).length };
      });
      const ok = !out.over && out.beside === beside({ width, height }) && out.cut.every((v) => v <= 1) && out.least >= 43.5 && out.outside === 0 && inside.sideways <= 0 && inside.top >= 0 && inside.bottom <= inside.h && inside.left >= 0 && inside.right <= inside.w;
      forms.push([width, height, ok, ok ? inside.form : { out, inside }]);
      await shot(page, `${name}-lesson-${width}x${height}`);
    }
    check(name, `at ${FORMS.length} sizes of the window, 320 px to 3440 px: the panel and the desk never overlap, the outlined control stands whole in what is seen of the desk, no key under 44 px, nothing cut and no sideways scroll`, forms.every((f) => f[2]), JSON.stringify(forms));
    await l.stop();
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- every control of every lesson ---
    await page.goto(`${URL_}?practice`);
    await ready(page);
    const missing = [];
    for (const lesson of LESSONS) {
      const setup = deskOf(lesson);
      const level = typeof lesson.desk === 'number' ? lesson.desk : 0;
      // what stands on an event's screens alone is there only while one runs: the part "everylesson" walks there
      const ats = lesson.steps.flatMap((s) => [s.at, ...[s.show ?? []].flat().flatMap((m) => (m.at ? [m.at] : []))]).filter((at) => !(lesson.with && /^pd-/.test(at.on ?? '')));
      missing.push(...(await page.evaluate(async ([desk, n, all]) => {
        const p = window.patchdeck;
        p.useSetup(desk, n);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (all.some((at) => at.add)) document.querySelector('#edit button').click();
        return all.filter((at) => {
          if ('row' in at) return !p.rig.get(at.deck);
          if ('on' in at) {
            const place = document.getElementById(at.on) ?? document.querySelector(at.on);
            return !(at.part === 'summary' ? place?.querySelector('summary') : at.part ? place?.querySelector(`[name="${at.part}"], [data-by="${at.part}"]`) : place);
          }
          if ('add' in at) return !document.querySelector(`#editbar [data-type="${at.add}"]`);
          const m = document.querySelector(`[module="${at.module}"]`);
          if (at.module === 'fx:1' && !p.rig.get('fx:1')) return false; // an earlier step adds it (the part "everylesson" walks there)
          return at.part === 'power' ? !m.switch : at.part === 'jog' ? !(m.parts.place ?? m.parts.over) : at.cell !== undefined ? !m.parts[at.part].list[at.cell] : !m?.parts?.[at.part];
        });
      }, [setup, level, ats])).map((at) => [lesson.id, at]));
    }
    check(name, `every control the ${LESSONS.length} lessons name stands on its desk`, missing.length === 0, JSON.stringify(missing));

    // --- their words ---
    await page.goto(`${URL_}?text=marked`);
    await ready(page);
    await page.evaluate(() => document.getElementById('lessons').querySelector('button').click());
    await page.locator('.pd-ls-list[open]').waitFor();
    const texts = (root) => page.evaluate((s) => { const out = []; const el = document.querySelector(s); for (const x of [el, ...el.querySelectorAll('*')]) { for (const n of x.childNodes) if (n.nodeType === 3 && n.textContent.trim()) out.push({ text: n.textContent, where: x.className || x.localName }); for (const a of ['aria-label', 'aria-description', 'title']) if (x.getAttribute(a)) out.push({ text: x.getAttribute(a), where: `${x.localName} ${a}` }); } return out; }, root);
    const spoken = await texts('.pd-ls-list');
    await page.evaluate(() => (document.querySelector('.pd-ls-list [data-lesson="first"]').closest('details').open = true));
    await page.click('.pd-ls-list [data-lesson="first"]');
    await until(page, () => /lessons\.step⫶/.test(document.querySelector('.pd-lesson [name="at"]')?.textContent ?? ''), null, 40000);
    spoken.push(...(await texts('.pd-lesson')));
    const bare = bareWords(spoken).filter(({ word }) => word !== 'wav'); // the ending of a practice track's file name
    const openIn = openNames(spoken);
    check(name, 'every word of the list and the panel is the tables\', and no {name} is left open', spoken.length > 60 && !bare.length && !openIn.length, JSON.stringify({ n: spoken.length, bare, openIn }));
  } catch (err) {
    check(name, 'lessons: the run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  }
  check(name, 'lessons: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/**
 * Every lesson from its first step to its last by Show me, one after the other; a step that needs a device, or that only a
 * person can do, is passed over. PATCHDECK_LESSONS=tempo,share walks those alone.
 */
export async function everyLessonRun(name, type, launch, h) {
  const { check, ready, until, URL_ } = h;
  const browser = await type.launch(launch);
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const l = lessonsOn(page, h);
  try {
    await page.goto(URL_);
    await ready(page);
    const some = process.env.PATCHDECK_LESSONS?.split(',');
    for (const lesson of LESSONS.filter(({ id }) => !some || some.includes(id))) {
      await l.open(lesson.id);
      const failed = [];
      const unseen = [];
      for (const [i, step] of lesson.steps.entries()) {
        await l.step(i + 1);
        // its control stands outlined, with a box of its own, whole in what is seen of the desk (a guest comes to the door a moment later)
        const seen = await until(l.desk(), () => { const b = document.querySelector('[data-pd-here]')?.getBoundingClientRect(); return b && b.width > 0 && b.top >= 0 && b.bottom <= innerHeight; }, null, 8000).then(() => true, () => false);
        if (!seen) unseen.push(i + 1);
        if (step.show && (!step.needs || step.needs === 'phones')) {
          await l.key('show').click();
          if (!(await l.done(25000))) failed.push(i + 1);
        }
        await l.key('next').click();
      }
      check(name, `the lesson ${lesson.id} by Show me: every step passes, its control outlined in what is seen of the desk`, !failed.length && !unseen.length, failed.length || unseen.length ? `not done: ${failed.join()}; not seen: ${unseen.join()}` : `${lesson.steps.length} steps`);
      await l.stop();
    }
    const left = await page.evaluate(async () => { const r = window.patchdeck.recorder; await r.refresh(); return r.list.map((t) => t.name); });
    check(name, 'the take of the recorder\'s lesson is deleted with its practice desk', left.length === 0, left.join());
  } catch (err) {
    check(name, 'every lesson: the run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  }
  check(name, 'every lesson: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
