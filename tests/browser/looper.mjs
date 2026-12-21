// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The looper (the part "looper"; level 7's looper on level 6's desk, as level 7 wires it: tests/unit/node-engine.mjs,
// LOOPER_DESK), with analysed tracks of known tempo on both decks. In Chromium and Firefox: the looper added while both
// decks and the drum machine play (nothing refused, no late block, its room made); one bar recorded from the desk's
// next bar (its first frame is the bar's first frame of the desk's clock, the deck's own beat) and heard from the next
// turn; every key and control by the keys and a mouse, and in Chromium by a finger too (Record, Overdub, Undo, Clear,
// Play, the length, Level), each said in the status line and followed by the engine's reading of its layers; a held
// Enter on Undo or Clear is one press (Clear still asks for a second); the length kept while there is a loop; a tempo
// move on the leading deck, which the loop does not follow, said in words; the ring (a light wider than 80 px) moves its brightness by less than a
// tenth and the desk does not flash; with less motion the play mark steps by beats; no sideways scroll, no target
// under the least, no key over another or past its frame at five sizes; the keyboard walk reaches it. WebKit (no audio
// on Windows): the looper's page at the five sizes.
import { fileURLToPath } from 'node:url';
import { MATCH } from '../beat-track.mjs';
import { LOOPER_DESK } from '../unit/node-engine.mjs';
import { judge, lightsOver } from './lights.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
/** The phone, the laptop, the long display and the tall one. */
const SIZES = [[320, 700], [390, 844], [1280, 800], [3440, 1080], [1080, 1920]];

/**
 * @param {string} name The browser.
 * @param {import('playwright').BrowserType} type
 * @param {object} launch
 * @param {Record<string, any>} h The runner's helpers (run.mjs).
 */
export async function looperRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, drawn, sizeTo, smallTargets, keyboardWalk, layoutNow, fingerDrag, pointOn, drag, shot, URL_ } = h;
  const audio = name !== 'webkit';
  const finger = name === 'chromium';
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: finger });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the status line is emptied at a press and set a moment after it (so a screen reader reads it again): read it once it has come
  const said = () => soon(page, () => !!document.querySelector('.dj-sr[role="status"]')?.textContent, null, 150).then(() => page.evaluate(() => document.querySelector('.dj-sr[role="status"]')?.textContent ?? ''));
  const state = () => page.evaluate(() => {
    const p = window.patchdeck;
    const m = p.rig.get('looper');
    const s = p.sound;
    const block = s?.made.get('looper')?.blocks[0];
    const r = block === undefined ? null : s.engine.reading(block);
    return { layers: m.layers.map((l) => l.state), from: m.layers.map((l) => l.from), bars: m.bars, ready: m.ready, fading: m.fading, playing: m.controls.playing, level: m.controls.level, length: m.controls.bars, loopBpm: m.loopBpm, deskBpm: s?.deskBpm ?? null, pos: r?.position ?? null, kept: r?.state ?? null, line: document.querySelector('dj-looper [name="say"]')?.textContent ?? '' };
  });
  const key = (n) => page.locator(`dj-looper dj-button[name="${n}"] button`);
  const tap = async (loc) => {
    await loc.scrollIntoViewIfNeeded();
    const p = await pointOn(loc);
    await page.touchscreen.tap(p.x, p.y);
  };
  /** A press by a hand: "a mouse", "a finger", or a key ("Enter", "Space") on the focused control. */
  const press = async (loc, hand) => {
    if (hand === 'a mouse') return loc.click();
    if (hand === 'a finger') return tap(loc);
    await loc.focus();
    return page.keyboard.press(hand);
  };
  /** Waits until the engine's reading of the looper says `kept` layers (negative: the newest a take) and the page has followed it. */
  const engineKeeps = (kept) => until(page, (k) => { const s = window.patchdeck.sound; const m = window.patchdeck.rig.get('looper'); return s.engine.reading(s.made.get('looper').blocks[0]).state === k && !m.fading && m.layers.length === Math.abs(k); }, kept, 5000);
  /** The steps of the run with the context's frame each began at, so that a late block is put in its step (the engine keeps the worst one's frame). */
  const marks = [];
  const mark = async (step) => marks.push([step, await page.evaluate(() => { const c = window.patchdeck.sound.ctx; return Math.round(c.currentTime * c.sampleRate); })]);
  /** The worst late block of the engine's stats: how late, in which step, and the engine's own work over the stretch it fell behind in against that stretch's sound. */
  const worstLate = (st) => ({ ms: +st.maxLateMs.toFixed(1), step: st.maxLateFrame < 0 ? null : (marks.filter(([, f]) => f <= st.maxLateFrame).at(-1)?.[0] ?? 'before the first step'), workMs: +st.maxLateWorkMs.toFixed(1), soundMs: +st.maxLateSoundMs.toFixed(1) });
  try {
    await page.goto(`${URL_}?level=6`);
    await ready(page);
    const [m120, m124] = MATCH;
    if (audio) {
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${m120.name}`, `${FILES}/${m124.name}`]);
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound?.made.has('master') && !window.patchdeck.sound.pending);
      for (const [m, deck] of [[m120, 'deck:A'], [m124, 'deck:B']]) {
        await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), m.name);
        await until(page, (n) => { const e = [...window.patchdeck.tracks.list.values()].find((x) => x.name === n); return window.patchdeck.analyses.state(e.id) === 'done'; }, m.name, 120000);
        await page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: m.name }) }).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
        // the title and the grid come before the sound is read: wait for the track to be loaded, or Play is refused
        await until(page, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck; return k.track.title === t && k.track.grid && k.track.loaded; }, [deck, m.name.replace('.wav', '')]);
      }
      // both decks and the drum machine play; then the looper comes onto the desk
      for (const d of ['deck:A', 'deck:B']) await page.click(`dj-deck[module="${d}"] dj-button[name="play"] button`);
      await page.click('dj-drums dj-button[name="play"] button');
      await sleep(500); // real time: the decks and the drum machine play on
      await page.evaluate(() => window.patchdeck.sound.engine.stats());
    }
    await page.evaluate((setup) => window.patchdeck.useSetup(setup, 6), LOOPER_DESK);
    if (audio) {
      await until(page, () => { const s = window.patchdeck.sound; return s.made.has('looper') && s.made.has('fx:2') && !s.pending && window.patchdeck.rig.get('looper').ready; }, null, 15000);
      const added = await page.evaluate(async () => ({ stats: await window.patchdeck.sound.engine.stats(), refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected, kind: window.patchdeck.sound.blocks.blocks[window.patchdeck.sound.made.get('looper').blocks[0]].kind }));
      check(name, 'the looper is added while both decks and the drum machine play: its block made with its room, nothing refused, no late block', added.kind === 'looper' && added.refused === 0 && added.rejected === 0 && added.stats.late === 0, JSON.stringify({ kind: added.kind, refused: added.refused, rejected: added.rejected, late: added.stats.late, worst: worstLate(added.stats) }));

      // --- the length by the keys (1 bar), a mouse (2 bars) and a finger (Chromium) or a mouse (1 bar) ---
      await mark('the length');
      await page.locator('dj-looper').scrollIntoViewIfNeeded();
      const lengths = page.locator('dj-looper dj-choice[name="bars"] [role="radio"]');
      await page.locator('dj-looper dj-choice[name="bars"] [aria-checked="true"]').focus();
      await page.keyboard.press('ArrowLeft');
      await drawn(page);
      const picked = [[(await state()).length, await said()]];
      await press(lengths.nth(1), 'a mouse');
      picked.push([(await state()).length, await said()]);
      await press(lengths.nth(0), finger ? 'a finger' : 'a mouse');
      picked.push([(await state()).length, await said()]);
      check(name, `the looper's length by the keys, a mouse${finger ? ' and a finger' : ''}: 1, 2, then 1 bar, each said`, picked.map(([n]) => n).join() === '1,2,1' && picked.every(([n, words]) => words.includes(`length ${n} bar`)), JSON.stringify(picked));
      await key('record').click();
      const asked = await said();
      await mark('Record, its take heard');
      await until(page, () => window.patchdeck.rig.get('looper').layers[0]?.from >= 0, null, 10000);
      const take = await page.evaluate(() => {
        const s = window.patchdeck.sound;
        const from = window.patchdeck.rig.get('looper').layers[0].from;
        const out = s.engine.reading(0);
        const per = (60 * s.ctx.sampleRate) / s.deskBpm;
        const beat = out.position + (from - out.frame) / per;
        const first = Math.ceil(out.frame + (Math.round(beat / 4) * 4 - out.position) * per - 1e-6);
        const r = s.engine.reading(s.made.get('deck:A').blocks[0]);
        const d = window.patchdeck.rig.get('deck:A').deck;
        const deck = d.beatAt(r.position + (from - r.frame) * d.rate * (d.track.sampleRate / s.ctx.sampleRate));
        return { from, first, beat, lead: s.leadName(), deckMs: (Math.abs(deck - Math.round(deck)) * 60000) / (d.track.bpm * d.rate) };
      });
      check(name, "Record (a mouse) waits for the desk's next bar: the take's first frame is the bar's first frame on the desk's clock, which follows deck A (its own beat within 1 ms); the page says so", take.from === take.first && take.lead === 'A' && take.deckMs < 1 && /recording 1 bar from the next bar/.test(asked), JSON.stringify({ ...take, said: asked }));
      await until(page, () => window.patchdeck.rig.get('looper').layers[0]?.state === 'heard', null, 15000);
      // heard from the next turn on: the loudest of its readings over a second (sound is never judged by one moment)
      const loud = await page.evaluate(() => new Promise((resolve) => {
        const s = window.patchdeck.sound;
        const b = s.made.get('looper').blocks[0];
        let most = 0;
        const off = s.engine.on('r', () => (most = Math.max(most, s.engine.reading(b).rms)));
        setTimeout(() => (off(), resolve(most)), 1000);
      }));
      check(name, 'the loop is heard from the turn after its take, and the status line says how many layers', loud > 1e-4 && /^1 layer of 1 bar/.test((await state()).line), `loudest RMS ${loud.toExponential(2)}; ${(await state()).line}`);

      // --- the length is kept while there is a loop ---
      await mark('the length kept');
      await page.locator('dj-looper dj-choice[name="bars"] [aria-checked="true"]').focus();
      await page.keyboard.press('ArrowRight');
      await drawn(page);
      check(name, 'the length stays while there is a loop, and the page says why', (await state()).length === 1 && /stays 1 bar while there is a loop/.test(await said()), await said());

      // --- Overdub by the keys; heard from the turn after its take ---
      await mark('Overdub by the keys');
      await key('overdub').focus();
      await page.keyboard.press('Enter');
      const dub = await said();
      await until(page, () => window.patchdeck.rig.get('looper').layers[1]?.state === 'heard', null, 15000);
      const two = await state();
      check(name, 'Overdub by the keys records the next turn (said), and its layer is heard from the turn after', /layer 2 records the next turn/.test(dub) && two.layers.join() === 'heard,heard' && two.from[1] > two.from[0], JSON.stringify({ said: dub, layers: two.layers, from: two.from }));

      // --- Undo by a held Enter (a press and its repeats, as a held key gives them): one press, so one layer goes ---
      await mark('Undo by a held Enter');
      await key('undo').focus();
      await page.keyboard.down('Enter');
      for (let i = 0; i < 6; i += 1) {
        await sleep(40); // the time between two repeats of a held key
        await page.keyboard.down('Enter'); // a repeat
      }
      await page.keyboard.up('Enter');
      const heldUndo = { said: await said() };
      await engineKeeps(1).catch(() => {});
      Object.assign(heldUndo, await state());
      check(name, 'Undo by a held Enter (a press and 6 repeats) is one press: the newest layer goes, said, and the first stays, on the page and in the engine', heldUndo.layers.join() === 'heard' && heldUndo.kept === 1 && /layer 2 taken away/.test(heldUndo.said), JSON.stringify({ said: heldUndo.said, layers: heldUndo.layers, kept: heldUndo.kept }));

      // --- Overdub by a mouse and (Chromium) a finger, each cancelled by Undo by another hand; the engine holds each take ---
      await mark('Overdub and Undo by other hands');
      for (const [dub, undo] of finger ? [['a finger', 'a mouse'], ['a mouse', 'a finger']] : [['a mouse', 'a mouse']]) {
        await press(key('overdub'), dub);
        const asked = await said();
        const taken = await engineKeeps(-2).then(() => true, () => false);
        await press(key('undo'), undo);
        const cancelled = await said();
        const back = await engineKeeps(1).then(() => true, () => false);
        check(name, `Overdub by ${dub} (the engine holds its take, said), then Undo by ${undo} cancels it (said)`, /layer 2 records the next turn/.test(asked) && taken && /the take is cancelled/.test(cancelled) && back, JSON.stringify({ asked, taken, cancelled, back, ...(await state()) }));
      }

      // --- Play by the keys, a mouse and (Chromium) a finger: the engine's play goes to 0 and back ---
      await mark('Play');
      const enginePlay = () => page.evaluate(() => window.patchdeck.sound.blocks.value(window.patchdeck.sound.made.get('looper').blocks[0], 'play'));
      const plays = [];
      for (const hand of finger ? ['Space', 'a mouse', 'a finger', 'a finger'] : ['Space', 'a mouse']) {
        await press(key('play'), hand);
        await drawn(page);
        plays.push(await enginePlay());
      }
      check(name, `Play by the keys and a mouse${finger ? ' and a finger' : ''}: the loop is not heard, then heard again (the engine's play 0, then 1)`, plays.join() === (finger ? '0,1,0,1' : '0,1'), plays.join(' -> '));

      // --- Level: the keys, a mouse's drag and (Chromium) a finger's drag reach the engine ---
      await mark('Level');
      const level = () => page.evaluate(() => window.patchdeck.sound.blocks.value(window.patchdeck.sound.made.get('looper').blocks[0], 'level'));
      const levels = [await level()];
      await page.locator('dj-looper dj-knob[name="level"] input').focus();
      await page.keyboard.press('ArrowLeft');
      await drawn(page);
      levels.push(await level());
      await drag(page, page.locator('dj-looper dj-knob[name="level"] .dj-c-body'), -30, 0);
      await drawn(page);
      levels.push(await level());
      if (finger) {
        const cdp = await context.newCDPSession(page);
        await fingerDrag(cdp, await pointOn(page.locator('dj-looper dj-knob[name="level"] .dj-c-body')), 30, 0);
        await drawn(page);
        levels.push(await level());
      }
      check(name, `Level by the keys, a mouse${finger ? ' and a finger' : ''}: each moves what the engine hears`, levels.every((v, i) => i === 0 || v !== levels[i - 1]), levels.map((v) => v.toFixed(3)).join(' -> '));

      // --- the desk moves (deck A's Tempo, the deck it follows): the loop keeps its tempo, and the page says so ---
      // (deck A at the top of the page, so the looper is out of view while the tempo moves, as a focus on deck A's fader
      // may leave it: a module draws only while it is on screen, so its line is read once it is on screen again)
      await page.focus('dj-deck[module="deck:A"] dj-fader[name="tempo"] input');
      await mark('a tempo move');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.keyboard.press('PageUp'); // a big step of the Tempo fader
      const away = await page.evaluate(() => { const r = document.querySelector('dj-looper').getBoundingClientRect(); return r.top >= innerHeight || r.bottom <= 0; });
      await page.locator('dj-looper').scrollIntoViewIfNeeded();
      await until(page, () => /The loop keeps/.test(document.querySelector('dj-looper [name="say"]').textContent), null, 5000).catch(() => {});
      const kept = await state();
      check(name, 'a tempo move on the leading deck: the loop keeps the tempo it was recorded at, and the status line says so', /The loop keeps \d+\.\d BPM; the desk is at \d+\.\d/.test(kept.line) && Math.abs(kept.loopBpm - kept.deskBpm) >= 0.05, `${kept.line} (the loop at ${kept.loopBpm} BPM, the desk at ${kept.deskBpm?.toFixed(3)}; the looper was ${away ? 'out of view' : 'in view'} during the move)`);

      // --- the ring and the desk do not flash while the loop plays with the drums ---
      await mark('the ring and the desk measured for flashing');
      await page.locator('dj-looper').scrollIntoViewIfNeeded(); // a module draws only while it is on screen
      const ring = await page.evaluate(async () => {
        const mark = document.querySelector('dj-looper [name="mark"]');
        const turns = new Set();
        const canvas = document.querySelector('dj-looper canvas[name="ring"]');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const body = getComputedStyle(document.querySelector('dj-looper')).getPropertyValue('--dj-body');
        const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        probe.fillStyle = body;
        probe.fillRect(0, 0, 1, 1);
        const lin = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
        const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const [br, bg, bb] = probe.getImageData(0, 0, 1, 1).data;
        const ground = lum(br, bg, bb);
        const seen = [];
        const end = performance.now() + 3000;
        await new Promise((done) => {
          const frame = () => {
            const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
            let sum = 0;
            for (let i = 0; i < data.length; i += 4) sum += (data[i + 3] / 255) * lum(data[i], data[i + 1], data[i + 2]) + (1 - data[i + 3] / 255) * ground;
            seen.push(sum / (data.length / 4));
            turns.add(mark.style.transform);
            if (performance.now() < end) requestAnimationFrame(frame);
            else done();
          };
          requestAnimationFrame(frame);
        });
        return { frames: seen.length, range: Math.max(...seen) - Math.min(...seen), px: canvas.getBoundingClientRect().width, places: turns.size };
      });
      check(name, `the loop ring (${Math.round(ring.px)} px, a light wider than 80 px) moves its brightness by less than a tenth while the loop plays and its mark goes round (${ring.frames} frames)`, ring.frames >= 20 && ring.places >= 10 && ring.range < 0.1, `range ${ring.range.toFixed(4)}; the mark at ${ring.places} places`);
      const m = await lightsOver(page, 3);
      const { ok, detail } = judge(m);
      check(name, 'no flashing on the desk while the loop and the drum machine play', ok, detail);

      // --- less motion: the play mark steps from beat to beat ---
      await mark('less motion');
      await page.locator('dj-looper').scrollIntoViewIfNeeded();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await drawn(page);
      const marks = [];
      for (let i = 0; i < 12; i += 1) {
        marks.push(await page.evaluate(() => parseFloat(/rotate\(([-\d.]+)turn\)/.exec(document.querySelector('dj-looper [name="mark"]').style.transform)?.[1] ?? 'NaN')));
        await sleep(90); // twelve looks over about a second: the mark must step by beats in it
      }
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      check(name, 'with less motion the loop\'s play mark steps by beats (a quarter of a 1-bar loop)', marks.every((t) => Number.isFinite(t) && Math.abs(t * 4 - Math.round(t * 4)) < 1e-3) && new Set(marks).size >= 2, marks.join(' '));

      // --- Clear by a held Enter (a press, and its first repeat half a second in): one press, so it only asks; a second
      //     press by a finger (Chromium) or a mouse clears ---
      await mark('Clear by a held Enter');
      await page.locator('dj-looper').scrollIntoViewIfNeeded();
      await key('clear').focus();
      await page.keyboard.down('Enter');
      await sleep(500); // a held key repeats for the first time half a second in
      await page.keyboard.down('Enter'); // the first repeat of a held key
      await page.keyboard.up('Enter');
      const first = await said();
      const afterHeld = await state();
      await press(key('clear'), finger ? 'a finger' : 'a mouse');
      const second = await said();
      const gone = await engineKeeps(0).then(() => true, () => false);
      check(name, `Clear by a held Enter only asks for a second press (the loop stays), and a second press by ${finger ? 'a finger' : 'a mouse'} clears it: no layers on the page or in the engine`, /press Clear again/.test(first) && afterHeld.layers.length === 1 && /the loop is cleared/.test(second) && gone && (await state()).pos === -1, JSON.stringify({ first, layersAfterHeldEnter: afterHeld.layers, second, gone }));

      // --- Record by the keys, then Clear by a mouse (two presses); Record by a finger (Chromium), cancelled by Undo by Space ---
      await mark('Record and Clear by other hands');
      await press(key('record'), 'Enter');
      const byKeys = await said();
      const waits = await engineKeeps(-1).then(() => true, () => false);
      await press(key('clear'), 'a mouse');
      const ask = await said();
      await sleep(300); // a second press, not a bounce (CLEAR_GAP_MS)
      await press(key('clear'), 'a mouse');
      const cleared = await said();
      const none = await engineKeeps(0).then(() => true, () => false);
      check(name, 'Record by the keys (Enter) waits for the bar in the engine, said; Clear by a mouse asks, then clears it', /recording 1 bar from the next bar/.test(byKeys) && waits && /press Clear again/.test(ask) && /the loop is cleared/.test(cleared) && none, JSON.stringify({ byKeys, waits, ask, cleared, none }));
      if (finger) {
        await press(key('record'), 'a finger');
        const byFinger = await said();
        const take = await engineKeeps(-1).then(() => true, () => false);
        await press(key('undo'), 'Space');
        const undone = await said();
        const empty = await engineKeeps(0).then(() => true, () => false);
        check(name, 'Record by a finger waits for the bar in the engine, said; Undo by Space cancels the take', /recording 1 bar from the next bar/.test(byFinger) && take && /the take is cancelled/.test(undone) && empty, JSON.stringify({ byFinger, take, undone, empty }));
      }
      const st = await page.evaluate(async () => ({ stats: await window.patchdeck.sound.engine.stats(), refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected }));
      check(name, "the looper run: nothing refused, no late block (the worst block named with its step, and the engine's own work over the stretch it fell behind in against that stretch's sound)", st.refused === 0 && st.rejected === 0 && st.stats.late === 0, JSON.stringify({ refused: st.refused, rejected: st.rejected, late: st.stats.late, worst: worstLate(st.stats) }));
    }

    // --- pictures, targets and keys at five sizes, with the analysed tracks on the decks (WebKit: the page only) ---
    for (const [w, ht] of SIZES) {
      await sizeTo(page, w, ht);
      const box = await layoutNow(page);
      const t = await smallTargets(page, 'dj-looper');
      const mine = box.keys.out.filter((k) => k.startsWith('looper:'));
      const shown = await page.evaluate(() => Math.round(document.querySelector('dj-looper').getBoundingClientRect().width));
      await shot(page, `${name}-looper-${w}x${ht}`, { fullPage: true });
      check(name, `the looper at ${w} by ${ht} (${box.form} form): no sideways scroll, shown, no target under ${t.min} px, no key over another, no word cut, nothing past its frame`, box.sw <= box.cw && shown > 0 && t.small.length === 0 && mine.length === 0, `${box.sw} / ${box.cw}; ${shown} px wide; ${t.small.join('; ') || `${t.n} targets`}; ${mine.join('; ')}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 300);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const here = stops.filter((s) => s.where === 'looper').map((s) => s.id.split('|')[2]);
    check(name, 'the keyboard walk reaches the looper\'s keys, Length and Level, each with its focus ring', bad.length === 0 && ['record', 'overdub', 'play', 'undo', 'clear', 'bars', 'level'].every((n) => here.includes(n)), bad.join('; ') || here.join(', '));
  } catch (err) {
    check(name, 'the looper run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  // WebKit's notice of size changes left for the next frame when the form changes is counted, not failed, as in the
  // page run (run.mjs, pageRun): more than four a resize would be a page that keeps looping
  const deferred = errors.filter((e) => e === 'ResizeObserver loop completed with undelivered notifications.');
  const real = errors.filter((e) => !deferred.includes(e));
  check(name, 'no script errors (looper run)', real.length === 0 && deferred.length <= 4 * SIZES.length, [...real, ...(deferred.length ? [`size notices left for the next frame: ${deferred.length}`] : [])].join(' | '));
  await context.close();
  await browser.close();
}
