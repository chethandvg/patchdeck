// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Rotate key (the part "turn"; rotate.js; Chromium and Firefox with sound, WebKit, which has no sound on Windows, the
// page only; every browser with touch):
//   - where it is offered: a touch screen and an upright window; not a laptop's wide window with no touch;
//   - way (b), forced by taking the browser's lock away: a press turns the desk (the body turned a quarter, aria-pressed,
//     said), the desk is laid out for the turned box, a second press turns it back; through the calm cross-fade (a view
//     transition of about a second), and with less motion at once; a press during a turn waits for it;
//   - way (a) with a stand-in for the Screen Orientation lock where the headless browser refuses it (the stand-in says it
//     holds landscape, and the test turns the window as a phone would): full screen, no page turn, the key pressed; leaving
//     full screen turns the desk back and the key says so; Chromium's own headless lock, which says it holds landscape and
//     never turns the window, is not believed: the page turns the desk itself;
//   - a computer's upright window with no touch screen: the key turns the desk itself, never full screen first;
//   - the choice kept after a reload (the page turns the desk at once); the camera's picture turned back inside its turned
//     dialog, so it matches the world;
//   - every kind of control on the desk, counted in the page and listed: a finger's drag (Chromium: touch through the
//     DevTools protocol; Firefox: the pointer events a finger makes, sent by the page, since Playwright has no finger
//     there) and a mouse's drag along a control's own length on the desk turned by (b) give the same value as the same
//     drag on the same desk not turned (a landscape window of the same size); a finger's tap on every other kind presses
//     it, turned and not (in WebKit a finger's click carries the mouse's id); the knob's pop-up track opens under the
//     finger, and the wheel steps the control the pointer rests on by the wheel's own axes;
//   - turning while a deck plays: the page sends the engine nothing, the deck plays on, the module on screen stays there,
//     and a drag held across the turn ends where it was;
//   - a phone on its side (667 by 375, 780 by 360, 844 by 390, 915 by 412), by (a) and by (b), with analysed tracks on the
//     decks, at every level, Free and edit mode: no sideways scroll, no key over another, no word cut, nothing past its
//     frame, no target under the phone's own, and how far down the decks' Play keys, the crossfader and the Level faders
//     stand (the log has each figure).
import { fileURLToPath } from 'node:url';
import { MATCH } from '../beat-track.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
/** A phone on its side, wide by high (DJ build plan section 10). */
const SIDE = [[667, 375], [780, 360], [844, 390], [915, 412]];
/** An init script: this browser has no Screen Orientation lock, so the Rotate key takes way (b). */
const NO_LOCK = () => {
  delete ScreenOrientation.prototype.lock;
};
/** An init script: a stand-in for the lock that says it holds landscape (window.lockAsked counts the asks; the test turns the window). */
const STAND_IN = () => {
  window.lockAsked = 0;
  window.fullSeen = 0; // how often the page went into or out of full screen
  document.addEventListener('fullscreenchange', () => (window.fullSeen += 1));
  // where resizing the window ends full screen (Firefox), the stand-in tells the page the window's turned size instead
  const real = ['innerWidth', 'innerHeight'].map((k) => [k, Object.getOwnPropertyDescriptor(window, k) ?? Object.getOwnPropertyDescriptor(Window.prototype, k)]);
  window.turnLike = (w, h) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => w });
    Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => h });
    dispatchEvent(new Event('resize'));
  };
  window.unturnLike = () => {
    for (const [k, d] of real) Object.defineProperty(window, k, d);
    dispatchEvent(new Event('resize'));
  };
  Object.defineProperty(ScreenOrientation.prototype, 'lock', { configurable: true, value: async () => void (window.lockAsked += 1) });
  Object.defineProperty(ScreenOrientation.prototype, 'unlock', { configurable: true, value: () => void (window.unlocked = (window.unlocked ?? 0) + 1) });
};

/**
 * In the page: an element's box in the desk's directions, worked out from the screen's box (not by the helper the app
 * uses, so this is a second opinion): turned a quarter clockwise, the desk's x is the screen's y, its y the screen's
 * distance from the turned body's right.
 */
const DESK_BOX = `(el) => {
  const b = el.getBoundingClientRect();
  if (!document.documentElement.hasAttribute('data-pd-turn')) return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  const r = document.body.getBoundingClientRect();
  return { left: b.top - r.top, top: r.right - b.right, right: b.bottom - r.top, bottom: r.right - b.left, width: b.height, height: b.width };
}`;
/** In the page: a point in the desk's directions as a point on the screen. */
const SCREEN_OF = `(x, y) => {
  if (!document.documentElement.hasAttribute('data-pd-turn')) return { x, y };
  const r = document.body.getBoundingClientRect();
  return { x: r.right - y, y: r.top + x };
}`;

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function turnRun(name, type, launch, h) {
  const { check, ready, until, sleep, drawn, sizeTo, layoutNow, analysed, rowOf, record, SAID, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const sound = name !== 'webkit';
  const browser = await type.launch(launch);
  say('browser (Rotate)', true, `${name} ${browser.version()}, Playwright, muted, touch`);
  const errors = [];
  const open = async (options = {}, script = null) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...options });
    if (script) await context.addInitScript(script);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page };
  };
  /** The key and the desk as they stand. */
  const state = (page) => page.evaluate(() => {
    const key = document.querySelector('#turn');
    const b = key.querySelector('button');
    return { turned: document.documentElement.hasAttribute('data-pd-turn'), shown: !key.hidden && b.getClientRects().length > 0, pressed: b.getAttribute('aria-pressed'), label: b.textContent.trim(), name: b.getAttribute('aria-label'), way: window.patchdeck.turn.way, chosen: window.patchdeck.turn.chosen, full: !!document.fullscreenElement, form: document.getElementById('app').dataset.form, box: [document.body.offsetWidth, document.body.offsetHeight], kitTurned: document.body.hasAttribute('data-dj-turn') };
  });
  /** The turn's cross-fade and layout are over: no view transition runs and the layout stands still. */
  const settled = async (page) => {
    await until(page, () => !window.patchdeck.turn.busy && !document.body.getAnimations().length > 0, null, 8000);
    await drawn(page);
  };
  const press = async (page) => {
    await page.locator('#turn button').click();
    await sleep(50); // the press's own handlers ran; what it does is waited for next
  };
  const hears = (page, words) => until(page, SAID, words, 5000).then(() => true, () => false);

  try {
    // --- 1. where the key is offered -----------------------------------------------------------------------------------
    {
      const offered = [];
      for (const [touch, w, ht] of [[true, 390, 844], [true, 844, 390], [false, 1280, 800], [false, 700, 900]]) {
        const { context, page } = await open({ hasTouch: touch, viewport: { width: w, height: ht } });
        await page.goto(URL_);
        await ready(page);
        offered.push({ touch, w, ht, shown: (await state(page)).shown });
        await context.close();
      }
      const want = [true, true, false, true];
      say('the Rotate key is offered on a touch screen (upright and wide) and in an upright window, not in a laptop\'s wide window with no touch', offered.every((o, i) => o.shown === want[i]), offered);
    }

    // --- 2. way (b), forced: the browser has no lock ---------------------------------------------------------------------
    const { context, page } = await open({}, NO_LOCK);
    await page.goto(URL_);
    await ready(page);
    let s = await state(page);
    say('upright, not turned: the key reads Rotate, is not pressed, and names what it does', s.shown && !s.turned && s.pressed === 'false' && s.label === 'Rotate' && /landscape/.test(s.name ?? ''), s);
    const fadeStart = Date.now();
    await press(page);
    const fading = await page.evaluate(() => document.body.getAnimations().length > 0);
    // a second press while it turns waits for the turn to end, then turns the desk back (a key's press: the key has the focus)
    await page.focus('#turn button');
    await page.keyboard.press('Enter');
    await settled(page);
    const firstEnd = Date.now() - fadeStart;
    s = await state(page);
    say('a press turns the desk through the calm cross-fade (the page fades to the ground and back, about a second), and a second press during it waits for it, then turns it back', fading && !s.turned && s.pressed === 'false' && firstEnd >= 900, { fading, ms: firstEnd, s });
    await press(page);
    await settled(page);
    s = await state(page);
    const saidOn = await hears(page, 'The desk is turned to landscape.');
    say('way (b): the body turned a quarter, the key pressed and said, the desk laid out for the turned box (844 by 390, not a phone)', s.turned && s.kitTurned && s.pressed === 'true' && s.way === 'page' && s.form !== 'phone' && s.box[0] === 844 && saidOn, s);
    // the choice is kept: a reload turns the desk at once
    await page.reload();
    await ready(page);
    s = await state(page);
    say('the choice is kept on the device: after a reload the desk is turned at once and the key is pressed', s.turned && s.pressed === 'true' && s.form !== 'phone', s);
    // less motion: it just changes
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await press(page);
    const quick = await page.evaluate(() => ({ turned: document.documentElement.hasAttribute('data-pd-turn'), fading: document.body.getAnimations().length > 0 }));
    await settled(page);
    say('with less motion a press turns the desk back at once, with no cross-fade', !quick.turned && !quick.fading, quick);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // --- 3. tracks on the decks (Chromium and Firefox), the full rig ---------------------------------------------------
    const levelAt = async (i) => {
      await page.locator('#level [role="radio"]').nth(i).click();
      await until(page, () => !window.patchdeck.sound?.pending && !!window.patchdeck.rig.setup, null, 15000);
      await drawn(page);
    };
    const levels = await page.locator('#level [role="radio"]').count();
    if (sound) {
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound);
      await page.setInputFiles('pd-tracks input[name="pick"]', MATCH.map((m) => `${FILES}/${m.name}`));
      for (const m of MATCH) await analysed(page, m.name);
    }
    /** Loads the analysed tracks on the decks of the desk that have none. */
    const load = async () => {
      if (!sound) return;
      for (const letter of ['A', 'B', 'C', 'D']) {
        const has = await page.evaluate((l) => { const m = window.patchdeck.rig.get(`deck:${l}`); return m ? !!m.deck?.track.loaded : null; }, letter);
        if (has !== false) continue;
        const file = MATCH['AC'.includes(letter) ? 0 : 1].name;
        await rowOf(page, file).locator(`button[data-act="load"][data-deck="deck:${letter}"]`).click();
        await until(page, (l) => { const k = window.patchdeck.rig.get(`deck:${l}`)?.deck.track; return !!k?.grid && !!k.loaded; }, letter, 30000);
      }
    };
    await levelAt(levels - 2); // the highest level: every kind of control
    await load();

    // --- 4. every kind of control: the same hand along its length, turned and not -------------------------------------
    const kinds = await page.evaluate(() => {
      const kind = (el) => {
        if (el.matches('dj-knob')) return el.querySelector('.dj-dial') ? 'knob' : 'slider';
        if (el.matches('dj-fader')) return el.hasAttribute('data-flat') ? 'flat fader' : 'upright fader';
        if (el.matches('dj-ring')) return 'place wheel';
        if (el.matches('dj-place')) return 'place slider';
        if (el.matches('dj-grid')) return `grid of ${el.getAttribute('mode') ?? 'pads'}`;
        if (el.matches('dj-choice')) return 'choice';
        if (el.matches('dj-button')) return 'key';
        if (el.matches('select')) return 'list (select)';
        if (el.matches('input[type=checkbox]')) return 'box';
        return el.matches('button.dj-power') ? 'power switch' : 'plain key';
      };
      const counts = {};
      for (const el of document.querySelectorAll('#desk :is(dj-knob, dj-fader, dj-ring, dj-place, dj-grid, dj-choice, dj-button, select, input[type=checkbox], button.dj-power, button.pd-key)')) {
        if (!el.getClientRects().length || el.closest('[data-empty]')) continue;
        if (el.matches('dj-place') && el.closest('dj-ring')) continue; // the ring is a place slider of its own
        counts[kind(el)] = (counts[kind(el)] ?? 0) + 1;
      }
      return counts;
    });
    say('the kinds of control on the full desk, counted in the page', Object.keys(kinds).length >= 8, kinds);
    /**
     * A hand's drag of `px` along a control's own length (to the right on a flat run, up on an upright one), in the desk's
     * directions, from the middle of its run; gives the value after it. `hand`: "mouse" or "finger".
     */
    const cdp = name === 'chromium' ? await context.newCDPSession(page) : null;
    const dragAlong = async (sel, hand, px = 40) => {
      await page.locator(sel).scrollIntoViewIfNeeded();
      const g = await page.evaluate(([s, box, scr]) => {
        const deskBox = eval(box);
        const screenOf = eval(scr);
        const el = document.querySelector(s);
        const run = el.matches('dj-ring, dj-place') ? el.querySelector('.dj-c-body') : el.body;
        const b = deskBox(run);
        const flat = el.matches('dj-ring, dj-place') || b.width > b.height * 1.2;
        const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
        const to = flat ? [x + 24, y] : [x, y - 24]; // start a little off the middle, away from where the cap was set
        return { from: screenOf(...to), end: screenOf(to[0] + (flat ? 40 : 0), to[1] - (flat ? 0 : 40)), flat };
      }, [sel, DESK_BOX, SCREEN_OF]);
      const steps = 12;
      const at = (i) => ({ x: g.from.x + ((g.end.x - g.from.x) * i) / steps, y: g.from.y + ((g.end.y - g.from.y) * i) / steps });
      if (hand === 'mouse') {
        await page.mouse.move(g.from.x, g.from.y);
        await page.mouse.down();
        for (let i = 1; i <= steps; i += 1) await page.mouse.move(at(i).x, at(i).y);
        await page.mouse.up();
      } else if (cdp) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...g.from, id: 1 }] });
        for (let i = 1; i <= steps; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...at(i), id: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        // the events a finger makes, sent by the page at the same places (Playwright has no finger in this browser)
        await page.evaluate(([points]) => {
          const target = document.elementFromPoint(points[0].x, points[0].y);
          const fire = (type, p) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: p.x, clientY: p.y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }));
          fire('pointerdown', points[0]);
          for (const p of points.slice(1)) fire('pointermove', p);
          fire('pointerup', points.at(-1));
        }, [Array.from({ length: steps + 1 }, (_x, i) => at(i))]);
      }
      await drawn(page);
      return g.flat;
    };
    const DRAGS = [
      ['slider', 'dj-eq[module="eq:A"] dj-knob[name="high"]'],
      ['upright fader', 'dj-channel[module="ch:A"] dj-fader[name="level"]'],
      ['flat fader', 'dj-crossfader dj-fader[name="value"]'],
      ...(sound ? [['place slider', 'dj-deck[module="deck:A"] dj-wave[name="over"] dj-place'], ['place wheel', 'dj-deck[module="deck:A"] dj-ring']] : []),
    ];
    /** Each drag kind's value after one hand's drag, from the same start, on the desk as it stands now. */
    const dragsNow = async (hand) => {
      const out = {};
      for (const [kind, sel] of DRAGS) {
        await page.evaluate((s) => {
          const el = document.querySelector(s);
          const deck = el.closest('dj-deck') && window.patchdeck.rig.get('deck:A');
          if (deck && el.matches('dj-ring, dj-place')) {
            if (deck.deck.playing) deck.play(false);
            deck.deck.seek(8);
          } else el.set(0.2);
        }, sel);
        await drawn(page);
        await dragAlong(sel, hand);
        out[kind] = await page.evaluate((s) => { const el = document.querySelector(s); return el.matches('dj-ring, dj-place') ? +window.patchdeck.rig.get('deck:A').deck.beat.toFixed(4) : el.value; }, sel);
      }
      return out;
    };
    // the knob skin too (Controls set to Knobs): a finger put on a knob and moved opens a straight track under it (upright,
    // or flat where the view has no room above and below), and the knob then follows the finger along the track
    const knob = async () => {
      if (!cdp) return null;
      const sel = 'dj-eq[module="eq:A"] dj-knob[name="mid"]';
      await page.locator(sel).scrollIntoViewIfNeeded();
      await page.evaluate((s) => document.querySelector(s).set(0.3), sel);
      await drawn(page);
      const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ ...p, id: 1 }] : [] });
      const r = await page.evaluate(([s, box, scr]) => {
        const deskBox = eval(box);
        const screenOf = eval(scr);
        const b = deskBox(document.querySelector(s).querySelector('.dj-c-body'));
        return { from: screenOf(b.left + b.width / 2, b.top + b.height / 2), open: screenOf(b.left + b.width / 2, b.top + b.height / 2 - 14), at: [b.left + b.width / 2, b.top + b.height / 2 - 14] };
      }, [sel, DESK_BOX, SCREEN_OF]);
      await touch('touchStart', r.from);
      for (let i = 1; i <= 4; i += 1) await touch('touchMove', { x: r.from.x + ((r.open.x - r.from.x) * i) / 4, y: r.from.y + ((r.open.y - r.from.y) * i) / 4 });
      // the track is open: along it, 40 px towards more (the desk's right on a flat track, its up on an upright one)
      const way = await page.evaluate(([s, box]) => { const deskBox = eval(box); const el = document.querySelector(s); if (!el.open) return null; const b = deskBox(el.run); return b.width > b.height ? [1, 0] : [0, -1]; }, [sel, DESK_BOX]);
      const desk = (k) => page.evaluate(([scr, x, y]) => eval(scr)(x, y), [SCREEN_OF, r.at[0] + (way?.[0] ?? 0) * k, r.at[1] + (way?.[1] ?? 0) * k]);
      for (let i = 1; i <= 8; i += 1) await touch('touchMove', await desk(5 * i));
      const p = await desk(40);
      const open = await page.evaluate(([s, box, q]) => {
        const deskBox = eval(box);
        const el = document.querySelector(s);
        if (!el.open) return { open: false };
        const run = deskBox(el.run);
        const bubble = deskBox(el.querySelector('.dj-bubble'));
        const turned = document.documentElement.hasAttribute('data-pd-turn');
        const r0 = document.body.getBoundingClientRect();
        const finger = turned ? { x: q.y - r0.top, y: r0.right - q.x } : q;
        const view = turned ? { w: document.body.offsetWidth, h: document.body.offsetHeight } : { w: innerWidth, h: innerHeight };
        return { open: true, under: finger.x >= run.left - 2 && finger.x <= run.right + 2 && finger.y >= run.top - 2 && finger.y <= run.bottom + 2, flat: run.width > run.height, above: bubble.bottom <= finger.y + 2, inView: run.left >= 0 && run.top >= 0 && run.right <= view.w + 0.5 && run.bottom <= view.h + 0.5 };
      }, [sel, DESK_BOX, p]);
      // the finger rests before it lifts, as a hand that sets a value does. Lifted at once after this reading, the knob's touch
      // stayed down in Chromium (DevTools touch): the next tap came as a second finger and made no click, and later the wheel and
      // another finger's drag did nothing, and Playwright's next scroll said the knob was detached (measured, with and without)
      await sleep(100);
      await touch('touchEnd', null);
      await drawn(page);
      return { ...open, value: await page.evaluate((s) => document.querySelector(s).value, sel) };
    };
    /** A tap on every other kind: what it pressed. */
    const tapsNow = async () => {
      const out = {};
      /** A finger's tap in the middle of `sel`; gives what the page heard of it (each pointer event: type, pointer, target). */
      const tap = async (sel) => {
        await page.locator(sel).first().scrollIntoViewIfNeeded();
        const p = await page.evaluate((s) => {
          window.tapHeard = [];
          if (!window.tapEars) {
            window.tapEars = true;
            for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) document.addEventListener(type, (e) => window.tapHeard.push(`${type}:${e.pointerType}:${e.pointerId}:${e.target.localName}${e.target.getAttribute?.('name') ? `[${e.target.getAttribute('name')}]` : ''}`), true);
          }
          const r = document.querySelector(s).getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, on: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.localName };
        }, sel);
        // in Chromium through the DevTools session the drags use, so every finger of the part is one touch screen
        if (cdp) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 2 }] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else await page.touchscreen.tap(p.x, p.y);
        await drawn(page);
        return `under the finger: ${p.on}; heard: ${await page.evaluate(() => window.tapHeard.join(' '))}`;
      };
      // each tap flips what it presses (a key, a step, a power switch), or chooses the option it lands on (a choice)
      const read = (s) => document.querySelector(s).getAttribute(document.querySelector(s).matches('[role="radio"], [role="switch"]') ? 'aria-checked' : 'aria-pressed');
      for (const [kind, sel] of [
        ['key', 'dj-eq[module="eq:A"] dj-button[name="cut-high"] button'],
        ['choice', 'dj-crossfader dj-choice [role="radio"][aria-checked="false"]'],
        ['grid of steps', 'dj-drums dj-grid .dj-cell:nth-child(3)'],
        ['power switch', 'dj-eq[module="eq:B"] button.dj-power'],
      ]) {
        await page.evaluate(() => document.querySelectorAll('[data-pick]').forEach((e) => e.removeAttribute('data-pick')));
        await page.evaluate((s) => document.querySelector(s).setAttribute('data-pick', ''), sel); // the same element, whatever its state after the tap
        const before = await page.evaluate(read, '[data-pick]');
        const heard = await tap('[data-pick]');
        const after = await page.evaluate(read, '[data-pick]');
        out[kind] = kind === 'choice' ? after === 'true' : before !== after;
        if (!out[kind]) out[`${kind} (was)`] = `${before} to ${after}; ${heard}`;
      }
      // a pad: the press and its let-go (dj-cell), with nothing more
      await page.evaluate(() => {
        window.padsHeard = [];
        const grid = document.querySelector('dj-pads dj-grid');
        if (!grid.turnHeard) grid.addEventListener('dj-cell', (e) => window.padsHeard.push(`${e.detail.index}${e.detail.on ? '+' : '-'}${e.detail.bare ? 'b' : ''}`));
        grid.turnHeard = true;
      });
      const heard = await tap('dj-pads dj-grid .dj-cell:nth-child(2)');
      out['grid of pads'] = await page.evaluate(() => window.padsHeard.join(' '));
      if (out['grid of pads'] !== '1+ 1-') out['grid of pads (heard)'] = heard;
      return out;
    };
    /** Controls set to `to` ("knobs" or "sliders"), waited for until EQ A's knob shows that skin and the desk is drawn. */
    const skin = async (to) => {
      await page.evaluate((v) => { const c = document.getElementById('controls'); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); }, to);
      await until(page, (v) => { const k = document.querySelector('dj-eq[module="eq:A"] dj-knob[name="low"]'); return !!k?.isConnected && !!k.querySelector('.dj-dial') === (v === 'knobs'); }, to, 5000);
      await drawn(page);
    };
    // the same desk not turned (a landscape window of 844 by 390, as way (a) gives it), then turned by (b) in 390 by 844
    await sizeTo(page, 844, 390);
    const flat = { mouse: await dragsNow('mouse'), finger: await dragsNow('finger') };
    await skin('knobs');
    const flatKnob = await knob();
    const flatTaps = await tapsNow();
    await skin('sliders');
    await sizeTo(page, 390, 844);
    await press(page);
    await settled(page);
    const turned = { mouse: await dragsNow('mouse'), finger: await dragsNow('finger') };
    await skin('knobs');
    const turnedKnob = await knob();
    const turnedTaps = await tapsNow();
    await skin('sliders');
    for (const hand of ['mouse', 'finger']) {
      for (const [kind] of DRAGS) {
        const [a, b] = [flat[hand][kind], turned[hand][kind]];
        const start = kind.startsWith('place') ? 8 : 0.2;
        say(`${kind}: a ${hand === 'finger' && !cdp ? "finger's pointer events" : hand}'s drag of 40 px along it moves it the same on the turned desk as not turned`, Math.abs(a - b) < 1e-6 && Math.abs(a - start) > 0.01, { notTurned: a, turned: b, start });
      }
    }
    if (cdp) {
      say('the knob skin: a finger moved on a knob of the turned desk opens its track under the finger, lying as on the desk not turned, with the value above the finger and inside the view, and moves the knob along it the same', turnedKnob.open && turnedKnob.under && turnedKnob.above && turnedKnob.inView && turnedKnob.flat === flatKnob.flat && Math.abs(turnedKnob.value - flatKnob.value) < 1e-6 && Math.abs(turnedKnob.value - 0.3) > 0.01, { notTurned: flatKnob, turned: turnedKnob });
    }
    // every tap presses, turned and not (a key, a step and a power switch flip, the choice is taken, the pad sounds once and
    // lets go), and the same on both
    const pressedAll = (taps) => ['key', 'choice', 'grid of steps', 'power switch'].every((k) => taps[k] === true) && taps['grid of pads'] === '1+ 1-';
    say(`a finger's tap on a key, a choice, a step, a power switch and a pad presses it, on the turned desk and not turned alike; a pad sounds once and lets go${name === 'webkit' ? " (WebKit gives a finger's click the mouse's id)" : ''}`, pressedAll(flatTaps) && pressedAll(turnedTaps) && JSON.stringify(flatTaps) === JSON.stringify(turnedTaps), { notTurned: flatTaps, turned: turnedTaps });
    // the wheel, on the control the pointer rests on, by its own axes as on a desk not turned: up is more, also a touchpad's
    // swipe up with a little sideways in it; a sideways wheel to the right is less
    {
      const sel = 'dj-eq[module="eq:A"] dj-knob[name="low"]';
      await page.locator(sel).scrollIntoViewIfNeeded();
      const p = await page.evaluate((s) => { const r = document.querySelector(`${s} .dj-c-body`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
      await page.mouse.move(p.x, p.y);
      await sleep(450); // the rest itself: the wheel is the control's once the pointer has rested on it for 350 ms
      const got = {};
      for (const [dx, dy] of [[0, -100], [4, -100], [-4, -100], [100, 0]]) {
        await page.evaluate((s) => document.querySelector(s).set(0.2), sel);
        await page.mouse.wheel(dx, dy);
        await sleep(100);
        got[`${dx}, ${dy}`] = await page.evaluate((s) => document.querySelector(s).value, sel);
      }
      const want = { '0, -100': 0.225, '4, -100': 0.225, '-4, -100': 0.225, '100, 0': 0.175 };
      say('the wheel steps the turned desk\'s control the pointer rests on by the wheel\'s own axes, as not turned: up is more (also with 4 px sideways), a sideways wheel to the right less', Object.entries(want).every(([k, v]) => Math.abs(got[k] - v) < 1e-9), got);
    }

    // --- 5. turning while a deck plays: the engine hears nothing of it, the module in sight stays, a drag ends where it is ---
    // first the window turns (a phone turned with its own auto-rotate on, the choice on): the page unturns the desk for the
    // wide window; then the window turns back and the key turns the desk back
    if (sound) {
      await page.evaluate(() => window.patchdeck.rig.get('deck:A').play(true));
      await until(page, () => window.patchdeck.rig.get('deck:A').deck.playing);
      await page.evaluate(() => document.querySelector('dj-channel[module="ch:B"]').scrollIntoView({ block: 'center' }));
      await sleep(400); // the page stands still after the scroll: what is in sight is noted (rotate.js)
      // the module in the middle of the screen, where the person looks (else the one that shows most of itself, as rotate.js takes it)
      const middle = await page.evaluate((box) => {
        const deskBox = eval(box);
        const at = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#desk [module]');
        if (at) return at.getAttribute('module');
        const turned = document.documentElement.hasAttribute('data-pd-turn');
        const view = turned ? { w: document.body.clientWidth, h: document.body.clientHeight } : { w: innerWidth, h: innerHeight };
        let [best, most] = [null, 0];
        for (const m of document.querySelectorAll('#desk [module]')) {
          const b = deskBox(m);
          const seen = Math.max(0, Math.min(b.bottom, view.h) - Math.max(b.top, 0)) * Math.max(0, Math.min(b.right, view.w) - Math.max(b.left, 0));
          if (seen > most) [best, most] = [m.getAttribute('module'), seen];
        }
        return best;
      }, DESK_BOX);
      const sightOf = () => page.evaluate(([box, m]) => {
        const deskBox = eval(box);
        const view = document.documentElement.hasAttribute('data-pd-turn') ? { w: document.body.clientWidth, h: document.body.clientHeight } : { w: innerWidth, h: innerHeight };
        const b = deskBox(document.querySelector(`[module="${m}"]`));
        return b.bottom > 0 && b.top < view.h;
      }, [DESK_BOX, middle]);
      const sightBefore = !!middle && (await sightOf());
      // a finger holds the channel's Level fader and moves it, then the window turns, then the finger moves on
      const fader = 'dj-channel[module="ch:B"] dj-fader[name="level"]';
      await page.evaluate((s) => document.querySelector(s).set(0.5), fader);
      const p = await page.evaluate((s) => { const r = document.querySelector(`${s} .dj-c-body`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, fader);
      const finger = cdp ? (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ ...q, id: 7 }] : [] }) : null;
      if (finger) {
        await finger('touchStart', p);
        for (let i = 1; i <= 6; i += 1) await finger('touchMove', { x: p.x + 5 * i, y: p.y });
      }
      await drawn(page); // what the finger did is sent: from here the engine must hear nothing
      await record(page);
      const t0 = await page.evaluate(() => { const s = window.patchdeck.sound; return { frame: s.engine.reading(s.made.get('deck:A').blocks[0]).frame, time: s.ctx.currentTime, turned: document.body.hasAttribute('data-dj-turn') }; });
      await page.setViewportSize({ width: 844, height: 390 });
      await until(page, (was) => document.body.hasAttribute('data-dj-turn') !== was, t0.turned, 5000);
      const held = await page.evaluate((s) => document.querySelector(s).value, fader);
      if (finger) for (let i = 7; i <= 14; i += 1) await finger('touchMove', { x: p.x + 5 * i, y: p.y });
      if (finger) await finger('touchEnd', null);
      await settled(page);
      await sleep(300);
      const inSightAfter = await sightOf();
      const dragged = await page.evaluate((f) => ({ value: document.querySelector(f).value, held: document.querySelector(f).hasAttribute('data-held') }), fader);
      // the window upright again (the desk turned again), then a press of the key turns it back, through its cross-fade
      await page.setViewportSize({ width: 390, height: 844 });
      await settled(page);
      await press(page);
      await settled(page);
      await sleep(500);
      const after = await page.evaluate(() => {
        const s = window.patchdeck.sound;
        const r = s.engine.reading(s.made.get('deck:A').blocks[0]);
        return { sent: s.testSent.length, what: s.testSent.slice(0, 5), playing: window.patchdeck.rig.get('deck:A').deck.playing, frame: r.frame, time: s.ctx.currentTime, turned: document.documentElement.hasAttribute('data-pd-turn') };
      });
      const ran = (after.time - t0.time) * 48000;
      say('turning while deck A plays (the window turned twice, then the key): the page sends the engine nothing, so what it plays is the same, sample for sample; the deck plays on, and nothing reloads', after.sent === 0 && after.playing && after.frame - t0.frame > 0.5 * ran && !after.turned, { sent: after.sent, what: after.what, frames: after.frame - t0.frame, clockFrames: Math.round(ran) });
      say('the module in sight before the window turned (the one in the middle of the screen) is in sight after it', sightBefore && inSightAfter, { module: middle, before: sightBefore, after: inSightAfter });
      if (finger) say('a finger that held a fader across the turn: the drag ended where it was at the turn, and the fader is let go', Math.abs(dragged.value - held) < 1e-9 && held !== 0.5 && !dragged.held, { held, after: dragged });
      await page.evaluate(() => window.patchdeck.rig.get('deck:A').play(false));
    }

    // --- 6. a phone on its side, by (a) and by (b), every level, Free and edit mode ------------------------------------
    const measure = async () => {
      const m = await layoutNow(page);
      const d = await page.evaluate((box) => {
        const deskBox = eval(box);
        const turned = document.documentElement.hasAttribute('data-pd-turn');
        const sc = turned ? document.body : document.scrollingElement;
        const view = turned ? { w: document.body.offsetWidth, h: document.body.clientHeight } : { w: innerWidth, h: innerHeight };
        const target = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dj-target'));
        const small = [];
        let least = Infinity;
        for (const el of document.querySelectorAll('button:not(.dj-native), dj-knob, dj-fader, dj-place, summary, input[type=checkbox]')) {
          const t = el.matches('input') ? (el.closest('label') ?? el) : el;
          if (!t.getClientRects().length || t.closest('[hidden], [inert]')) continue;
          const r = t.getBoundingClientRect();
          least = Math.min(least, r.width, r.height);
          if (Math.min(r.width, r.height) < target - 0.5) small.push(`${el.getAttribute('aria-label') ?? t.localName}: ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        const scrolled = sc.scrollTop;
        const reach = [...document.querySelectorAll('#desk dj-deck[module] dj-button[name="play"], #desk dj-crossfader dj-fader, #desk dj-channel dj-fader[name="level"]')]
          .filter((e) => e.getClientRects().length && !e.closest('[data-empty]') && (!e.closest('dj-deck') || window.patchdeck.rig.get(e.closest('dj-deck').getAttribute('module'))?.deck?.track.loaded))
          .map((e) => `${e.closest('[module]').getAttribute('module')}:${Math.max(0, Math.round(deskBox(e).bottom + scrolled - view.h))}`);
        return { sw: sc.scrollWidth, cw: sc.clientWidth, sh: sc.scrollHeight, view, target, small, least: Math.round(least), reach, form: document.getElementById('app').dataset.form };
      }, DESK_BOX);
      return { ...d, keys: m.keys };
    };
    if ((await state(page)).chosen) {
      await press(page); // upright again for the phone's own reference
      await settled(page);
    }
    const results = [];
    /** The smallest side of a target on the upright phone, by level and phone (the reference: "as large as on a phone"). */
    const phone = {};
    for (const way of ['phone', 'a', 'b']) {
      if (way === 'b') {
        await sizeTo(page, 390, 844);
        await press(page);
        await settled(page);
      }
      for (let i = 0; i < levels; i += 1) {
        await levelAt(i);
        await load();
        for (const edit of i === levels - 1 ? [false, true] : [false]) {
          if (edit) {
            await page.click('#edit button');
            await drawn(page);
          }
          for (const [w, ht] of SIDE) {
            await sizeTo(page, ...(way === 'a' ? [w, ht] : [ht, w]));
            const m = await measure();
            const level = `${i === levels - 1 ? 'Free' : `level ${i + 1}`}${edit ? ', edit mode' : ''}`;
            const what = way === 'phone' ? `${level}, the phone upright, ${ht} by ${w} (${m.form})` : `${level}, ${w} by ${ht} by (${way}) (${m.form})`;
            const far = Math.max(0, ...m.reach.map((r) => Number(r.split(':').at(-1))));
            results.push({ what, far, screens: +(far / m.view.h).toFixed(2) });
            const key = `${level} ${w}`;
            const reach = Object.fromEntries(m.reach.map((r) => [r.slice(0, r.lastIndexOf(':')), Number(r.split(':').at(-1))]));
            if (way === 'phone') phone[key] = { least: m.least, reach };
            // how far one scrolls to reach them all: no farther than on the phone upright, or less than one screen
            const most = (r) => Math.max(0, ...Object.values(r));
            const farther = way === 'phone' || most(reach) <= Math.max(most(phone[key].reach), m.view.h) ? [] : [`${most(reach)} px (upright ${most(phone[key].reach)})`];
            const box = way === 'phone' ? [ht, w] : [w, ht];
            say(`${what}: no sideways scroll, no key over another, no word cut, nothing past its frame, ${way === 'phone' ? `its smallest target ${m.least} px` : `no target smaller than on the phone upright (${phone[key].least} px), and the decks' Play keys, the Level faders and the crossfader all reached with no more scrolling than there (or less than a screen)`}`, m.sw <= m.cw && m.keys.out.length === 0 && (way === 'phone' || (m.least >= phone[key].least - 0.5 && farther.length === 0)) && m.view.w === box[0] && m.view.h === box[1], { box: `${m.view.w} by ${m.view.h}`, sideways: `${m.sw} / ${m.cw}`, out: m.keys.out.slice(0, 4), least: m.least, small: m.small.slice(0, 4), farther, reach: m.reach.join(' ') });
          }
          if (edit) {
            await page.click('#edit button');
            await drawn(page);
          }
        }
      }
    }
    console.log(`     ${name} turn: how far down the decks' Play keys, the crossfader and the Level faders stand (px past the first screen): ${results.map((r) => `${r.what}: ${r.far} (${r.screens} screens)`).join('; ')}`);
    await context.close();

    // --- 7. way (a): a stand-in for the lock ----------------------------------------------------------------------------
    {
      const { context: c2, page: p2 } = await open({}, STAND_IN);
      await p2.goto(URL_);
      await ready(p2);
      await p2.locator('#turn button').click();
      // a phone turns its screen once the lock holds: the test turns the window as the device would
      await until(p2, () => window.lockAsked > 0 && !!document.fullscreenElement, null, 5000).catch(() => {});
      const asked = await p2.evaluate(() => ({ asked: window.lockAsked, full: !!document.fullscreenElement }));
      // the device turns the screen once the lock holds: Chromium will not resize a window in full screen, so its screen's
      // size is emulated; in Firefox a resize ends full screen, so the stand-in tells the page the turned size (its layout
      // stays upright there: the landscape layout itself is measured by way (a) below)
      const turnWindow = async (width, height) => {
        if (name !== 'chromium') return p2.evaluate(([w, hh]) => (w > hh ? window.turnLike(w, hh) : window.unturnLike()), [width, height]);
        const c = await c2.newCDPSession(p2);
        await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      };
      await turnWindow(844, 390);
      await settled(p2);
      await sleep(300);
      let a = await state(p2);
      say('way (a), with a stand-in for the lock: full screen, the lock asked for, the window turned by the device; the page turns nothing itself, and the key is pressed', asked.asked === 1 && asked.full && a.full && !a.turned && a.way === 'lock' && a.pressed === 'true' && (name !== 'chromium' || a.form !== 'phone'), { asked, a });
      // leaving full screen (the back gesture) ends the lock: the key tells the truth
      await p2.evaluate(() => document.exitFullscreen());
      await turnWindow(390, 844);
      await settled(p2);
      a = await state(p2);
      const ended = await until(p2, SAID, 'Full screen ended', 5000).then(() => true, () => false);
      say('leaving full screen turns the desk back: the key is no longer pressed, and it is said', !a.full && !a.turned && a.pressed === 'false' && !a.chosen && ended, a);
      await c2.close();
    }
    // a computer's upright window (no touch screen): its screen does not turn, so the key turns the desk itself at once,
    // never full screen first, though the browser has a lock (here the stand-in, which would say it holds)
    {
      const { context: c4, page: p4 } = await open({ hasTouch: false, viewport: { width: 700, height: 900 } }, STAND_IN);
      await p4.goto(URL_);
      await ready(p4);
      await p4.locator('#turn button').click();
      await settled(p4);
      const a = { ...(await state(p4)), ...(await p4.evaluate(() => ({ asked: window.lockAsked, fullSeen: window.fullSeen }))) };
      say("a computer's upright window with no touch screen: a press turns the desk itself (way b) and never goes full screen or asks for the lock", a.turned && a.way === 'page' && a.pressed === 'true' && a.asked === 0 && a.fullSeen === 0, a);
      await c4.close();
    }
    // the camera's dialog (Save and share, Read a code) on the desk turned by (b), a page of its own: the dialog turns with the
    // desk, and its picture is turned back inside it, since the camera gives it upright for the upright screen, matched to
    // the world (no camera here: the dialog is shown as it opens)
    {
      const { context: c5, page: p5 } = await open({}, NO_LOCK);
      await p5.goto(URL_);
      await ready(p5);
      await p5.locator('#turn button').click();
      await settled(p5);
      const cam = await p5.evaluate(() => {
        const d = document.querySelector('pd-share dialog[name="cam"]');
        d.showModal();
        const v = d.querySelector('video');
        const [dr, vr] = [d, v].map((e) => e.getBoundingClientRect());
        const out = { turned: document.documentElement.hasAttribute('data-pd-turn'), dialog: getComputedStyle(d).rotate, picture: getComputedStyle(v).rotate, box: `${Math.round(vr.width)} by ${Math.round(vr.height)}`, inside: vr.left >= dr.left - 0.5 && vr.right <= dr.right + 0.5 && vr.top >= dr.top - 0.5 && vr.bottom <= dr.bottom + 0.5 };
        d.close();
        return { ...out, square: Math.abs(vr.width - vr.height) < 0.5, side: vr.width };
      });
      say("on the turned desk the camera's picture stands as the screen does, so it matches the world it shows: its dialog turned a quarter with the desk, the picture turned back in a square box inside it", cam.turned && cam.dialog === '90deg' && cam.picture === '-90deg' && cam.square && cam.inside && cam.side >= 150, cam);
      await c5.close();
    }
    // Chromium's own headless lock says it holds landscape and never turns the window: not believed
    if (name === 'chromium') {
      const { context: c3, page: p3 } = await open();
      await p3.goto(URL_);
      await ready(p3);
      await p3.locator('#turn button').click();
      await until(p3, () => document.documentElement.hasAttribute('data-pd-turn'), null, 5000).catch(() => {});
      await settled(p3);
      const a = await state(p3);
      say("Chromium's headless lock, which says it holds landscape and never turns the window: the page turns the desk itself and leaves full screen", a.turned && a.way === 'page' && !a.full && a.pressed === 'true', a);
      await c3.close();
    }
  } catch (err) {
    // the error and where in this part it came from
    const lines = err.stack?.split('\n') ?? [];
    say('the Rotate run finished', false, [...lines.slice(0, 2), ...lines.filter((l) => l.includes('turn.mjs')).slice(0, 2)].join(' | '));
  }
  say('no script errors (Rotate)', errors.length === 0, errors.join(' | '));
  await browser.close();
}
