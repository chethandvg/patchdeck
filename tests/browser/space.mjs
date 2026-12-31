// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The Space module (the part "space" of tests/browser/run.mjs): 3D sound on a free desk made from level 1's with a recorder,
// the smallest desk that shows it. What is heard is read from the engine's own output, left and right, over many readings.
// WebKit, which has no sound on Windows, is measured for its layout only.
//   - Edit, Add: the module comes with nothing placed and changes nothing heard; its keys name the desk's sounds;
//   - a sound's key places it straight ahead at 1 m, as loud left as right; its mark dragged to the right takes it to the right,
//     and says so in numbers; a tap on the floor, the arrow keys (Shift for small steps), the sliders and Delete each move it;
//   - a circle: the light stands where the engine's reading says, all the way round, and the sound goes left and right with it;
//     with less motion the light steps from beat to beat;
//   - Headphones: both ears hear it, and the words say what can be heard; a take made so says that it is for headphones, one
//     made with Speakers does not; the choice stays with this device, the places with the desk, over a reload;
//   - at the device's limit a key says why it stays up;
//   - the Credits name who measured the head;
//   - Turn turns every mark; a sound taken back and the module removed leave the sound as it was;
//   - every control is reached by Tab and shows its focus ring; at every size nothing scrolls sideways, no target is too small,
//     no key lies over another and no word is cut; no script errors, nothing refused by the engine;
//   - as many sounds as a device places, circling on the full rig: no light flashes.
import { TABLE, engineLimits } from '../../src/device.js';
import { addModule, freeOf, placeSound, placeable } from '../../src/free.js';
import { setupOf } from '../../src/setups.js';
import { placeName } from '../../src/space.js';
import { judge, lightsOver } from './lights.mjs';

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {any} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function spaceRun(name, type, launch, h) {
  const { check, ready, until, sleep, drawn, sizeTo, layoutNow, keyboardWalk, rowOf, wavOf, shot, SAID, URL_, SIZES } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const withSound = name !== 'webkit';
  const browser = await type.launch(launch);
  say('browser (space)', true, `${name} ${browser.version()}, Playwright, muted`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const part = (selector) => page.locator(`dj-space ${selector}`);
  const key = (words) => part('.dj-cell').filter({ hasText: words }).first();
  const radio = (choice, words) => part(`dj-choice[name="${choice}"] [role="radio"]`).filter({ hasText: words }).first();
  const hears = (words) => until(page, SAID, words, 5000).then(() => true, () => false);
  const settle = () => page.evaluate(() => window.patchdeck.sound?.follow());
  const add = async (words) => {
    await page.evaluate(() => (document.querySelector('.pd-add').open = true));
    await page.locator('.pd-add-list button').filter({ hasText: words }).first().click();
    await settle();
    await sleep(700); // a module that arrives has finished
  };
  /** The mark, the light and the sliders as they stand, and the place the rig holds. */
  const now = () => page.evaluate(() => {
    const el = document.querySelector('dj-space');
    const { state, parts } = el;
    const room = parts.room.getBoundingClientRect();
    const mid = (/** @type {Element | null} */ x) => {
      if (!x) return null;
      const b = x.getBoundingClientRect();
      return [(2 * (b.left + b.width / 2 - room.left)) / room.width - 1, (2 * (b.top + b.height / 2 - room.top)) / room.height - 1];
    };
    return {
      inputs: [...state.inputs],
      mark: mid(el.querySelector('.sp-mark')),
      light: mid(el.querySelector('.sp-lights b')),
      said: el.querySelector('.sp-mark')?.getAttribute('aria-label') ?? '',
      line: parts.say.textContent,
      heard: parts.heard.textContent,
      values: Object.fromEntries(['side', 'distance', 'height', 'size'].map((n) => [n, parts[n].input.getAttribute('aria-valuetext')])),
      place: state.controls.atA ? [...state.controls.atA] : null,
    };
  });
  /** What is heard for `ms`, left and right: the RMS over every reading of the engine's output. */
  const heard = (ms = 400) => page.evaluate(async (time) => {
    const { engine } = window.patchdeck.sound;
    await window.patchdeck.sound.settle(); // what was asked for has landed
    let [l, r, n] = [0, 0, 0];
    const off = engine.on('r', () => {
      const out = engine.reading(0);
      l += out.left ** 2;
      r += out.right ** 2;
      n += 1;
    });
    await new Promise((done) => setTimeout(done, time));
    off();
    return [Math.sqrt(l / n), Math.sqrt(r / n)];
  }, ms);
  const near = (a, b, by) => Math.abs(a - b) <= by;
  /** A take of about a second; whether the recorder's list says it is for headphones. */
  const take = async () => {
    await page.click('dj-recorder dj-button[name="record"] button');
    await until(page, () => window.patchdeck.recorder.state.recording && window.patchdeck.recorder.seconds > 0.8);
    const { name: file } = await page.evaluate(() => window.patchdeck.recorder.take);
    await page.click('dj-recorder dj-button[name="record"] button');
    await until(page, (f) => window.patchdeck.recorder.list.some((t) => t.name === f && t.state === 'done'), file);
    await drawn(page);
    return page.evaluate((f) => /Made for headphones/.test([...document.querySelectorAll('.rc-takes li')].find((li) => li.textContent.includes(f)).textContent), file);
  };
  try {
    await page.goto(`${URL_}?level=1`);
    await ready(page);
    if (withSound) {
      await page.setInputFiles('pd-tracks input[name="pick"]', { name: 'tone.wav', mimeType: 'audio/wav', buffer: Buffer.from(wavOf(90, (t) => 0.3 * Math.sin(2 * Math.PI * 443 * t))) });
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      await rowOf(page, 'tone.wav').locator('button[data-act="load"]').first().click();
      await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
      await page.click('[module="deck:A"] dj-button[name="play"] button');
    }
    // --- the module as a person adds it ---
    await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => window.patchdeck.rig.setup.level === 0);
    const bare = withSound ? await heard() : null;
    await page.click('#edit button');
    await add('Recorder');
    await add('Space');
    await page.evaluate(() => (document.querySelector('.pd-add').open = false));
    await page.click('#edit button');
    const empty = await now();
    const keys = await part('.dj-cell').allTextContents();
    say('Edit, Add: the Space comes with nothing placed, a key for the one sound of this desk, and says what to press', empty.inputs.length === 0 && empty.mark === null && keys.join() === 'Deck A' && /press a sound's key/.test(empty.line), { ...empty, keys });

    // --- placed by its key ---
    await key('Deck A').press('Enter');
    await settle();
    await drawn(page);
    const placed = await now();
    say("a sound's key places it straight ahead at 1 m, halfway out in the room, and the page says so", placed.inputs.join() === 'deck:A' && near(placed.mark[0], 0, 0.02) && near(placed.mark[1], -0.5, 0.02) && placed.said === 'Deck A: ahead, 1.0 m, level' && placed.line === placed.said && (await hears('Deck A is placed')), placed);
    const focus = await page.evaluate(() => document.activeElement?.closest?.('.dj-cell')?.textContent ?? '');
    say('the key that was pressed keeps the focus, though the keys are made anew', focus === 'Deck A', { focus });
    if (withSound) {
      const [l, r] = await heard();
      say('placed there it is heard as it was: as loud left as right, no louder and no softer', bare[0] > 0.1 && near(l, bare[0], 0.002) && near(r, bare[1], 0.002), { bare, l, r });
    }

    // --- by a drag, a tap, keys and the sliders ---
    const dragTo = async (x, y) => {
      await part('[name="room"]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const box = await part('[name="room"]').boundingBox();
      const to = [box.x + (box.width * (1 + x)) / 2, box.y + (box.height * (1 + y)) / 2];
      const m = await part('.sp-mark').boundingBox();
      await page.mouse.move(m.x + m.width / 2 + 5, m.y + m.height / 2 + 3); // not its middle: it does not jump to the hand
      await page.mouse.down();
      await page.mouse.move((to[0] + m.x) / 2, (to[1] + m.y) / 2);
      await page.mouse.move(to[0] + 5, to[1] + 3);
      await page.mouse.up();
      await drawn(page);
    };
    await dragTo(0.5, 0);
    const right = await now();
    say('its mark dragged to the right stands where the hand let it go, and the sliders say it in numbers: 90° right at 1.0 m', near(right.mark[0], 0.5, 0.02) && near(right.mark[1], 0, 0.02) && /^90° right$/.test(right.values.side) && right.values.distance === '1.0 m' && right.values.height === 'level', right);
    if (withSound) {
      const [l, r] = await heard();
      say('dragged to the right it is heard on the right only, 3 dB louder there', l < 1e-4 && near(r / bare[1], Math.SQRT2, 0.01), { l, r });
    }
    const floor = await part('[name="room"]').boundingBox();
    await page.mouse.click(floor.x + floor.width * 0.15, floor.y + floor.height * 0.5);
    await drawn(page);
    const tapped = await now();
    say('a tap on the floor brings the sound picked there', near(tapped.mark[0], -0.7, 0.02) && near(tapped.mark[1], 0, 0.02) && /^90° left$/.test(tapped.values.side), tapped);
    if (withSound) {
      const [l, r] = await heard();
      say('there it is on the left only, and farther off, so softer than it was at 1 m on the right', r < l / 50 && l > 0.005 && l < bare[0], { l, r });
    }
    await part('.sp-mark').focus();
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'Shift+ArrowUp']) await page.keyboard.press(k);
    await drawn(page);
    const keyed = await now();
    say('the arrow keys on its mark move it by a twentieth of the way out, Shift by a hundredth, and where it stands is said once they rest', near(keyed.mark[0], -0.6, 0.02) && near(keyed.mark[1], -0.06, 0.02) && (await hears(keyed.said)), keyed);
    await page.keyboard.press('Delete');
    await part('dj-knob[name="side"] input').focus();
    await page.keyboard.press('End');
    await drawn(page);
    const behind = await now();
    say('Delete brings it back straight ahead; the Direction slider at its end says behind, and the mark is behind', behind.values.side === 'behind' && near(behind.mark[1], 0.5, 0.02) && behind.values.distance === '1.0 m', behind);
    await part('dj-knob[name="height"] input').press('End');
    await drawn(page);
    const above = await now();
    say('the Height slider at its end puts it over the head: 90° up, in the middle of the room seen from above', above.values.height === '90° up' && near(Math.hypot(...above.mark), 0, 0.02), above);
    await part('.sp-mark').dblclick();
    await drawn(page);
    const home = await now();
    say('a double click brings it back straight ahead, level, at 1 m', home.said === 'Deck A: ahead, 1.0 m, level', home);

    if (withSound) {
      // --- a circle ---
      await dragTo(0.5, 0);
      await radio('beats', /^4$/).click();
      await radio('move', 'Circle').click();
      const round = await page.evaluate(async () => {
        const { sound, rig } = window.patchdeck;
        const el = document.querySelector('dj-space');
        await sound.settle();
        const seen = [];
        const t0 = performance.now();
        while (performance.now() - t0 < 2600) {
          await new Promise((done) => requestAnimationFrame(done));
          const [x, y] = rig.get('space').now.get('atA');
          const room = el.parts.room.getBoundingClientRect();
          const b = el.querySelector('.sp-lights b').getBoundingClientRect();
          const light = [(2 * (b.left + b.width / 2 - room.left)) / room.width - 1, (2 * (b.top + b.height / 2 - room.top)) / room.height - 1];
          const m = el.querySelector('.sp-mark').getBoundingClientRect();
          const out = sound.engine.reading(0);
          seen.push({ x, y, light, mark: (2 * (m.left + m.width / 2 - room.left)) / room.width - 1, pan: (out.right ** 2 - out.left ** 2) / (out.right ** 2 + out.left ** 2) });
        }
        return seen;
      });
      const off = Math.max(...round.map(({ x, y, light }) => Math.hypot(light[0] - x / 2, light[1] + y / 2)));
      const quarters = new Set(round.map(({ x, y }) => `${x > 0}${y > 0}`)).size;
      const pans = Math.max(...round.map(({ pan, x }) => Math.abs(pan - x)));
      const said = await now();
      say('a circle in 4 beats: in every frame the light stands where the reading says the sound is, all the way round, while its mark stays in reach', round.length > 20 && off < 0.06 && quarters === 4 && round.every((s) => near(s.mark, 0.5, 0.02)) && /a circle in 4 beats/.test(said.said), { frames: round.length, off, quarters, said: said.said });
      say('and it is heard there: left and right follow the light', pans < 0.25 && Math.min(...round.map((s) => s.pan)) < -0.9 && Math.max(...round.map((s) => s.pan)) > 0.9, { pans });
      // --- with less motion ---
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const calm = await page.evaluate(async () => {
        const el = document.querySelector('dj-space');
        await new Promise((done) => setTimeout(done, 700));
        const places = [];
        const t0 = performance.now();
        const from = window.patchdeck.rig.beat;
        while (performance.now() - t0 < 2000) {
          await new Promise((done) => requestAnimationFrame(done));
          const at = el.querySelector('.sp-lights > div').style.transform;
          if (at !== places.at(-1)) places.push(at);
        }
        return { moved: places.length - 1, beats: window.patchdeck.rig.beat - from };
      });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      say('with less motion wished the light steps from beat to beat', calm.moved >= 2 && calm.moved <= calm.beats + 1, calm);
      await radio('move', 'None').click();

      // --- headphones, and what a take says of them ---
      const before = await now();
      const plain = await take();
      await radio('ears', 'Headphones').click();
      await drawn(page);
      const worn = await now();
      const [l, r] = await heard();
      say('on headphones both ears hear a sound on the right, the right one more; the words say what headphones give and what loses it', l > 0.002 && r > 1.25 * l && /^Two speakers/.test(before.heard) && /borrowed head/.test(worn.heard) && /Bluetooth speaker loses it/.test(worn.heard), { l, r, heard: worn.heard });
      const phones = await take();
      say("the recorder's list says of the take made with Headphones chosen that it is for headphones, and not of the one before", !plain && phones, { plain, phones });

      // --- the device's limit ---
      await page.evaluate(() => {
        const { rig } = window.patchdeck;
        const real = rig.limits;
        window.real = real;
        rig.limits = { ...real, spaces: 0 };
      });
      await key('Deck A').press('Enter'); // taken back
      await settle();
      const back = await heard();
      say('taken back it is heard as it was, on headphones too', near(back[0], bare[0], 0.002) && near(back[1], bare[1], 0.002) && (await now()).inputs.length === 0, back);
      await key('Deck A').press('Enter');
      const full = await page.evaluate(() => ({ inputs: window.patchdeck.rig.get('space').inputs.length, pressed: document.querySelector('dj-space .dj-cell').getAttribute('aria-pressed'), shown: document.querySelector('dj-space [name="full"]').textContent }));
      say('at the limit of the device the key stays up and says why, and the module shows it', full.inputs === 0 && full.pressed === 'false' && /This device holds 0 placed sounds at most/.test(full.shown) && (await hears('placed sounds at most')), full);
      await page.evaluate(() => {
        const { rig } = window.patchdeck;
        rig.limits = window.real;
        rig.load(rig.current());
      });
      await settle();
      await key('Deck A').press('Enter');
      await settle();
      const again = await now();
      say('placed again in this visit it stands where it stood', near(again.mark[0], 0.5, 0.02) && near(again.mark[1], 0, 0.02), again);
      await part('dj-knob[name="turn"] input').press('End');
      await drawn(page);
      const turned = await now();
      say('Turn at its end turns every mark half round, and its own place stays as it was', near(turned.mark[0], -0.5, 0.02) && turned.values.side === '90° right', turned);
      const stats = await page.evaluate(() => ({ refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected, problem: window.patchdeck.sound.problem?.message ?? null }));
      say('the engine refused nothing (space)', !stats.refused && !stats.rejected && !stats.problem, stats);
    }

    // --- a reload ---
    const stood = await now();
    await sleep(700); // the desk is kept a moment after its last change
    await page.reload();
    await ready(page);
    if (!(await page.evaluate(() => !!window.patchdeck.rig.get('space')))) await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => !!window.patchdeck.rig.get('space') && !!document.querySelector('dj-space .sp-mark'));
    await drawn(page);
    const kept = await now();
    say('after a reload the sound stands where it stood, and the device remembers what it is heard on', near(kept.mark[0], stood.mark[0], 0.02) && near(kept.mark[1], stood.mark[1], 0.02) && kept.heard === stood.heard, { stood: stood.mark, kept: kept.mark, heard: kept.heard });

    // --- the credits ---
    const credit = await page.evaluate(async () => {
      const el = document.querySelector('pd-credits');
      el.dialog.showModal();
      const row = el.querySelector('[data-credit="head"]');
      row.open = true;
      for (let i = 0; i < 100 && !row.querySelector('pre').textContent; i += 1) await new Promise((done) => setTimeout(done, 50));
      const out = [row.textContent, row.querySelector('pre').textContent];
      el.dialog.close();
      return out;
    });
    say('the Credits name Bill Gardner and Keith Martin, MIT Media Lab, 1994, and show their notice', /Bill Gardner and Keith Martin, MIT Media Lab, 1994/.test(credit[0]) && /Copyright 1994 by the MIT Media Lab/.test(credit[1]));

    // --- hands and sizes ---
    if (withSound) {
      const stops = await keyboardWalk(page, 160);
      const reached = new Set(stops.filter((s) => s.where === 'space').map((s) => (s.kind === 'power switch' ? 'power' : s.kind === 'button' ? 'mark' : s.id.split('|')[2])));
      const missed = ['power', 'sounds', 'mark', 'sound', 'side', 'distance', 'height', 'move', 'size', 'beats', 'ears', 'turn'].filter((w) => !reached.has(w));
      say('Tab reaches every control of the module, each with its focus ring (space)', missed.length === 0 && stops.every((s) => s.ring && s.shown), missed.length ? `missed ${missed.join(', ')}; ${stops.filter((s) => s.where === 'space').map((s) => s.id).join(' ')}` : `${stops.length} stops`);
    }
    // the sound stands at the right edge, the farthest place, where its light and its name reach out most
    await page.evaluate(() => {
      window.patchdeck.rig.set('space', 'turn', 0.5);
      window.patchdeck.rig.set('space', 'atA', [0.75, 0.5, 1, 0, 0.5, 1]);
    });
    for (const [w, hh] of SIZES) {
      await sizeTo(page, w, hh);
      const m = await layoutNow(page);
      say(`the Space at ${w} by ${hh} (${m.form} form): no sideways scroll, no target under ${m.t.min} px, no key over another, no word cut`, m.sw <= m.cw && m.t.small.length === 0 && m.keys.out.length === 0, [...m.t.small, ...m.keys.out].join('; ') || `${m.t.n} targets, page ${m.sw} by ${m.sh}`);
      await shot(page, `space-${name}-${w}x${hh}`, { fullPage: true });
    }
    await sizeTo(page, 1280, 800);
    // --- Remove, in edit mode ---
    await page.click('#edit button');
    await page.locator('[module="space"] .dj-remove').click();
    await until(page, () => !window.patchdeck.rig.get('space'));
    say('Remove takes the module out, and the deck still feeds the master', await page.evaluate(() => window.patchdeck.rig.get('master').inputs.join() === 'deck:A'));
    // --- as many sounds as a device places, each circling in a beat, on the full rig while its drums play ---
    if (withSound) {
      const limits = engineLimits(TABLE.standard, 48000);
      let full = addModule(freeOf(setupOf(7)), 'space');
      for (let next; (next = placeable(full, limits).find((x) => !x.placed && x.ok)); ) full = placeSound(full, next.id, true);
      const placed = full.modules.find((m) => m.type === 'space').in;
      if (await page.evaluate(() => !window.patchdeck.sound)) await page.click('#start button'); // the page was loaded again since
      await until(page, () => !!window.patchdeck.sound);
      await page.evaluate(async ([desk, all]) => {
        const { rig, sound, useSetup } = window.patchdeck;
        useSetup(desk, 0);
        await sound.follow();
        for (const [i, control] of all.entries()) rig.set('space', control, [0.5 + 0.3 * Math.cos(i), 0.6, 0.6, 0.5, 0, 1]);
        rig.set('drums', 'play', true);
        document.querySelector('dj-space').scrollIntoView({ block: 'center' });
      }, [full, placed.map(placeName)]);
      await sleep(2500); // the modules have come in, and the lights have come up, once, with the first beats
      const { ok, detail } = judge(await lightsOver(page, 3));
      say(`${placed.length} placed sounds circle in a beat each on the full rig, and no light flashes`, ok && placed.length > 3, detail);
    }
  } catch (err) {
    say('the space run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  } finally {
    say('no script errors (space)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
}
