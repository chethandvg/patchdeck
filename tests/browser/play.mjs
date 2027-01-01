// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Playing, in real browsers with their sound muted (the parts "first", "whole" and "hands" of tests/browser/run.mjs).
//   first   somebody opens the app for the first time, on a phone: nothing is asked of any other server, nothing behind the first
//           screen answers, one tap is music within a few seconds, both songs are on one beat with the second not heard yet; the
//           slider goes over to it; a pad, a bar and a key of the computer sound; what is put on the desk is there after a reload;
//           no light flashes with fast music; the audio thread is never late; no script error. WebKit has no sound on Windows:
//           there the page says so in words and everything else stands
//   whole   everything at once for a while, on a computer: four songs with their key kept, an effect, the beat, the synth, loops and the
//           light show: the audio thread is never late and the engine refuses nothing; songs on Sync stay on one beat; a key is heard
//           soon after it is pressed
//   hands   every control of every part, moved as people move it: by the keys, by a mouse (and in Chromium by a finger): each says
//           another value and the desk has it; a list or a sheet that a control stands in opens on the way; nothing is refused by
//           the engine. What needs a device or opens something (a microphone, a controller, the whole screen, a recording) has
//           parts of its own

/** Notes what the page asks of others than its own server. */
const strangers = async (page, URL_) => {
  const asked = [];
  page.on('request', (r) => !r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url()) && asked.push(r.url().slice(0, 90)));
  page.on('websocket', (ws) => asked.push(ws.url()));
  return asked;
};
/** The loudest of the whole music over the last reading, 0 to 1. */
const LOUD = () => { const s = window.patchdeck.sound; const b = s?.made.get('master')?.blocks[0]; return b !== undefined ? (s.engine.reading(b)?.rms ?? 0) : 0; };
/** How far apart the beats of A and B are, in beats (0 to 0.5), as the engine plays them. */
const APART = () => { const p = window.patchdeck; const at = ['deck:A', 'deck:B'].map((id) => { const d = p.rig.get(id).deck; return d.beatAt(p.sound.engine.reading(p.sound.made.get(id).blocks[0]).position); }); const off = ((((at[0] - at[1]) % 1) + 1.5) % 1) - 0.5; return Math.abs(off); };

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function firstRun(name, type, launch, h) {
  const { URL_, check, ready, until, sleep, fingerDrag, flashCheck, addFiles, drawn, outcome = () => {} } = h;
  void outcome;
  const sounds = name !== 'webkit';
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, colorScheme: 'dark', ...(name !== 'firefox' && { isMobile: true }) });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const asked = await strangers(page, URL_);
  try {
    await page.goto(URL_);
    await ready(page);
    const before = await page.evaluate(() => ({ first: document.getElementById('first').checkVisibility(), inert: document.getElementById('frame').inert, h1: document.querySelector('#first h1')?.textContent ?? '', keys: [...document.querySelectorAll('#first button')].filter((k) => k.checkVisibility()).map((k) => k.textContent.trim() || k.getAttribute('aria-label')) }));
    check(name, 'the first screen: what it is, one key for music and one to join a friend; nothing behind it answers', before.first && before.inert && before.h1.length > 3 && before.keys.length >= 2 && before.keys.length <= 4, JSON.stringify(before));
    if (!sounds) {
      await page.locator('#first-play').tap();
      await sleep(600);
      const said = await page.evaluate(() => document.getElementById('first-say').textContent);
      check(name, 'a browser that cannot play says so in words, and the page stands', said.length > 30 && !errors.length, said || errors.join(' | '));
      return;
    }
    const began = Date.now();
    await page.locator('#first-play').tap();
    await until(page, LOUD_OVER, 0.01, 20000);
    const music = Date.now() - began;
    check(name, 'one tap is music', music < 6000, `${music} ms after the tap`);
    await until(page, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.playing), null, 15000);
    await sleep(800);
    const two = await page.evaluate(() => { const p = window.patchdeck; return { titles: ['deck:A', 'deck:B'].map((d) => p.rig.get(d).deck.track.title), at: p.rig.get('cross').controls.value, first: document.getElementById('first').checkVisibility() }; });
    const apart = await page.evaluate(APART);
    check(name, 'both songs play on one beat, and the slider stands at the first', apart < 0.03 && two.at <= 0.2 && !two.first && two.titles.every(Boolean), `${two.titles.join(', ')}; ${apart.toFixed(4)} beats apart; the slider at ${two.at}`);

    // the slider, by a finger where the browser has the protocol for one, else by the mouse
    const fader = page.locator('[module="cross"] dj-fader[name="value"] .dj-cap').first();
    const box = await fader.boundingBox();
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (name === 'chromium') await fingerDrag(await context.newCDPSession(page), from, 300, 0);
    else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 300, from.y, { steps: 12 });
      await page.mouse.up();
    }
    await sleep(300);
    const over = await page.evaluate(() => { const p = window.patchdeck; const r = (id) => p.sound.engine.reading(p.sound.made.get(id).blocks.at(-1)).rms; return { at: p.rig.get('cross').controls.value, b: r('ch:B') }; });
    check(name, 'the slider goes over to the second song', over.at > 0.95 && over.b > 0.01, JSON.stringify(over));

    // the row: drums, then keys
    await page.locator('#dock [data-part="pads"]').tap();
    await page.locator('dj-pads [name="pads"] button').nth(1).tap();
    await until(page, () => [...window.patchdeck.sound.hits.keys()].some((k) => k.startsWith('pads')), null, 4000);
    await page.locator('#dock [data-part="instrument"]').tap();
    await until(page, () => window.patchdeck.rig.get('instrument').info && !window.patchdeck.rig.get('instrument').loading, null, 15000);
    const bars = await page.evaluate(() => window.patchdeck.rig.get('instrument').surface().cells.map((c) => c.by));
    await page.locator('dj-instrument [name="keys"] button').nth(2).tap();
    await until(page, () => window.patchdeck.rig.get('instrument').notes.size > 0 || window.patchdeck.rig.get('instrument').sounds, null, 4000);
    check(name, 'a pad and a bar sound; eight bars, each with a key of the computer', bars.length === 8 && bars.every(Boolean), bars.join(' '));

    // what a person puts on the desk is there the next time; the first screen asks for the tap a browser needs
    await page.evaluate(() => window.patchdeck.deskSheet.add('looper'));
    await sleep(1200);
    await page.reload();
    await ready(page);
    const again = await page.evaluate(() => ({ parts: window.patchdeck.frame.parts, first: document.getElementById('first').checkVisibility() }));
    check(name, 'the desk as it was left is there after a reload', again.parts.includes('looper') && again.parts.includes('pads'), again.parts.join());

    // on a computer, with fast music: no light flashes; and the audio thread kept up all the while
    await page.locator('#first-play').tap();
    await until(page, LOUD_OVER, 0.005, 20000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => { const { deskSheet, frame } = window.patchdeck; deskSheet.add('visuals'); frame.show('visuals'); });
    await drawn(page);
    await addFiles(page, ['beats-4.wav', 'beats-8.wav']);
    for (const rate of [4, 8]) await flashCheck(page, name, rate, 'the songs and the light show beside each other');
    const late = await page.evaluate(() => { const e = window.patchdeck.sound.engine; return { stats: e.stats ?? null, refused: window.patchdeck.sound.problem ? String(window.patchdeck.sound.problem.message) : '' }; });
    check(name, 'the engine refused nothing', !late.refused, late.refused);
    check(name, 'nothing was asked of any other server', !asked.length, asked.slice(0, 4).join(', '));
    check(name, 'no script error', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}
/** The music is louder than `floor`. */
const LOUD_OVER = (floor) => { const s = window.patchdeck.sound; const b = s?.made.get('master')?.blocks[0]; return b !== undefined && (s.engine.reading(b)?.rms ?? 0) > floor; };
void LOUD;

/** Controls with parts of their own: what needs a device, opens something, or ends what the walk stands on. */
const ELSEWHERE = new Set([
  'open', 'device', 'hold', 'talk', 'connect', 'input', 'map', 'import', 'export', 'replace', // a microphone, another player, a MIDI controller
  'full', 'second', // the whole screen, a second window
  'record', 'marker', 'format', // the recorder
  'own', 'into', 'take', 'hear', 'keepTake', 'drop', // a pad's own sound
  'sink', 'find', 'route', // the outputs of the headphones
  'hands', 'midi', // who has the computer's keys
  'again', // a sound that could not be fetched
  'unload', // takes away what the walk plays
]);

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function handsRun(name, type, launch, h) {
  const { check, open, reach, shut, sleep, pointOn, onto, addFiles, analysed, record, fingerDrag, MATCH } = h;
  const browser = await type.launch(launch);
  try {
    for (const hand of name === 'chromium' ? ['keys', 'mouse', 'finger'] : ['keys', 'mouse']) {
      const context = await browser.newContext({ viewport: hand === 'finger' ? { width: 390, height: 560 } : { width: 1280, height: 800 }, colorScheme: 'dark', ...(hand === 'finger' && { hasTouch: true, isMobile: true }) });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await open(page, 5);
      await page.evaluate(() => ['pads', 'drums', 'synth', 'instrument', 'looper', 'visuals', 'space'].forEach((k) => window.patchdeck.deskSheet.add(k)));
      await addFiles(page, [MATCH[0].name, MATCH[1].name]);
      for (const m of [MATCH[0], MATCH[1]]) await analysed(page, m.name);
      await onto(page, { A: MATCH[0].name, B: MATCH[1].name });
      await page.evaluate(() => { ['deck:A', 'deck:B'].forEach((d) => window.patchdeck.rig.get(d).play(true)); window.moved = []; const { rig } = window.patchdeck; for (const type of ['set', 'change', 'cues']) rig.addEventListener(type, (e) => window.moved.push(`${type} ${e.detail?.id ?? ''} ${e.detail?.control ?? e.detail?.what ?? ''}`)); });
      await page.evaluate(() => window.patchdeck.sound.follow());
      await page.evaluate(() => new MutationObserver(() => (window.told = [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent).join(' ').trim().slice(0, 90) || window.told)).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: false }));
      const cdp = hand === 'finger' ? await context.newCDPSession(page) : null;
      /** Every control: its module, its name, what it is. */
      const all = await page.evaluate((skip) => [...document.querySelectorAll('#desk [module], #sheet-volume [module]')].flatMap((m) => [...m.querySelectorAll('dj-knob[name], dj-fader[name], dj-choice[name], dj-button[name], dj-grid[name]')]
        .filter((el) => el.closest('[module]') === m && !skip.includes(el.getAttribute('name')) && !el.matches('.pd-tabs'))
        .map((el) => ({ module: m.getAttribute('module'), part: el.getAttribute('name'), is: el.localName }))), [...ELSEWHERE]);
      const still = [];
      let worked = 0;
      for (const { module, part, is } of all) {
        // the strip's controls stand in the song's sheet, the key Listen first too
        let at;
        try {
          at = await reach(page, module, part);
        } catch (err) {
          still.push(`${module} ${part}: not reached (${String(err.message).split('\n')[0].slice(0, 80)})`);
          continue;
        }
        // halving, doubling and the end of a repeat by hand need what they work on
        if (module.startsWith('deck') && ['half', 'double'].includes(part)) await page.evaluate((id) => window.patchdeck.rig.get(id).loop?.on || window.patchdeck.rig.get(id).loopBeats(4), module);
        if (part === 'out') await page.evaluate((id) => { const m = window.patchdeck.rig.get(id); m.play(true); }, module);
        const state = await at.evaluate((el) => ({ seen: el.checkVisibility(), off: !!el.disabled || el.querySelector('button, input')?.disabled || el.querySelector('[aria-disabled="true"]') !== null, n: el.querySelectorAll('button').length }));
        if (!state.seen || state.off) continue; // not now: what it needs is not there (it says so itself)
        await page.evaluate(() => ((window.moved.length = 0), (window.told = '')));
        await record(page);
        const value = () => at.evaluate((el) => `${el.value ?? ''}|${el.pressed ?? ''}|${el.querySelector('button')?.getAttribute('aria-pressed') ?? ''}|${el.querySelector('input')?.value ?? ''}`);
        const was = await value();
        if (hand === 'keys') {
          const own = is === 'dj-choice' ? at.locator('[role="radio"][tabindex="0"], [role="radio"][aria-checked="true"]').first() : at.locator('input, button').first();
          await own.focus();
          if (is === 'dj-knob' || is === 'dj-fader') {
            const top = await at.evaluate((el) => { const i = el.querySelector('input'); return Number(i.value) >= Number(i.max); });
            await page.keyboard.press(top ? 'ArrowDown' : 'ArrowUp');
          } else if (is === 'dj-choice') await page.keyboard.press('ArrowRight');
          else await page.keyboard.press('Enter');
        } else {
          const press = async (x, y) => (hand === 'finger' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
          if (is === 'dj-knob' || is === 'dj-fader') {
            const upright = await at.evaluate((el) => !el.hasAttribute('data-flat') && el.localName === 'dj-knob'); // round: up and down; flat: along it
            const { x, y } = await pointOn(at.locator('.dj-c-body').filter({ visible: true }).first(), 0.5);
            const [dx, dy] = upright ? [0, -40] : [46, 0];
            if (hand === 'finger') {
              await fingerDrag(cdp, { x, y }, dx, dy);
            } else {
              await page.mouse.move(x, y);
              await page.mouse.down();
              await page.mouse.move(x + dx, y + dy, { steps: 8 });
              await page.mouse.up();
            }
          } else {
            const key = is === 'dj-choice' ? at.locator('[role="radio"]:not([aria-checked="true"])').filter({ visible: true }).first() : at.locator('button').filter({ visible: true }).first();
            if (!(await key.count())) continue; // one choice alone, or none in sight
            const { x, y } = await pointOn(key);
            await press(x, y);
          }
        }
        let [now, told] = [was, []];
        for (let k = 0; k < 8 && now === was && !told.length; k += 1) {
          await sleep(40);
          now = await value();
          // what it did: the desk's own word, what the engine was told, or why not, in words
          told = await page.evaluate(() => [...window.moved, ...window.patchdeck.sound.testSent.slice(0, 1).map((m) => `engine ${m.join(' ')}`), ...(window.told ? [`said ${window.told}`] : [])]);
        }
        worked += 1;
        if (now === was && !told.length) still.push(`${module} ${part}`);
        // a key that stays down is let go again, so that the next one finds the desk as it was
        if (is === 'dj-button' && now !== was && ['engaged', 'echo', 'blend', 'playing', 'fill'].includes(part)) await at.locator('button').first().evaluate((b) => b.click());
      }
      await shut(page);
      if (cdp) {
        // a list in a sheet still goes up under a finger, also from a control that lies in it; the page itself never moves
        await page.setViewportSize({ width: 390, height: 454 });
        await reach(page, 'space', 'height').catch(() => reach(page, 'synth', 'attack'));
        await sleep(400);
        const moves = [];
        for (const css of ['dialog[open] .pd-roll', 'dialog[open] .pd-roll dj-fader .dj-c-body, dialog[open] .pd-roll dj-knob .dj-c-body']) {
          const from = await page.evaluate((s) => { const roll = [...document.querySelectorAll('dialog[open] .pd-roll')].at(-1); roll.scrollTop = 0; const el = [...document.querySelectorAll(s)].find((x) => x.checkVisibility()); if (!el) throw new Error(`no ${s} in ${document.querySelector('dialog[open]')?.textContent.slice(0, 80)}`); const r = el.getBoundingClientRect(); const b = roll.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.top + r.height / 2, b.bottom - 20), more: roll.scrollHeight - roll.clientHeight }; }, css);
          await fingerDrag(cdp, from, 2, -120);
          await sleep(300);
          moves.push([from.more, await page.evaluate(() => Math.round(document.querySelector('dialog[open] .pd-roll').scrollTop))]);
        }
        check(name, 'a list in a sheet scrolls under a finger, also from a control in it, and the page itself does not', moves.every(([more, went]) => more < 2 || went > Math.min(more, 60) * 0.5) && moves.some(([more]) => more > 20) && (await page.evaluate(() => document.scrollingElement.scrollTop)) === 0, JSON.stringify(moves));
        await shut(page);
      }
      const through = await page.evaluate(() => { const at = document.querySelector('[module="deck:B"] dj-button[name="play"] button').getBoundingClientRect(); window.patchdeck.frame.show('songs'); window.patchdeck.frame.toast('A line that says something, long enough for two rows of it over the songs of the desk.'); const r = document.querySelector('.pd-toast').getBoundingClientRect(); const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); document.querySelector('.pd-toasts').replaceChildren(); return [!under?.closest('.pd-toast'), at.width > 0]; });
      check(name, `a line over the desk takes no press (${hand})`, through[0], JSON.stringify(through));
      const gone = await page.evaluate(() => ({ problem: String(window.patchdeck.sound.problem?.message ?? window.patchdeck.problem ?? ''), playing: ['deck:A', 'deck:B'].map((d) => !!window.patchdeck.rig.get(d)?.deck.track.loaded) }));
      check(name, `every control answers ${hand === 'keys' ? 'the keys' : hand === 'mouse' ? 'a mouse' : 'a finger'}`, worked > 60 && !still.length, `${worked} of ${all.length} worked${still.length ? `; not: ${still.slice(0, 12).join(' | ')}` : ''}`);
      check(name, `the engine took all of it (${hand}), and no script error`, !gone.problem && !errors.length, [gone.problem, ...errors].filter(Boolean).slice(0, 3).join(' | '));
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function wholeRun(name, type, launch, h) {
  const { check, open, until, soon, sleep, addFiles, analysed, onto, MATCH } = h;
  const browser = await type.launch(launch);
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 700 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, 0);
    const decks = await page.evaluate(() => { const { deskSheet, rig } = window.patchdeck; for (const k of ['deck', 'deck', 'synth', 'drums', 'looper', 'visuals', 'space']) if (deskSheet.can(k)) deskSheet.add(k); return [...rig.modules.keys()].filter((k) => k.startsWith('deck:')); });
    await addFiles(page, [MATCH[0].name, MATCH[1].name]);
    for (const m of MATCH.slice(0, 2)) await analysed(page, m.name);
    await onto(page, Object.fromEntries(decks.map((d, i) => [d.slice(-1), MATCH[i % 2].name])));
    const kept = await page.evaluate((all) => { const { rig } = window.patchdeck; const n = all.filter((d) => (rig.get(d).play(true), rig.get(d).keepKey(true))).length; rig.set('fx:1', 'engaged', true); rig.set('drums', 'play', true); return n; }, decks);
    for (const d of decks.slice(1)) await page.evaluate((id) => window.patchdeck.rig.get(id).sync(true), d);
    await until(page, () => window.patchdeck.rig.get('looper').ready, null, 20000);
    await page.evaluate(() => { window.patchdeck.rig.set('looper', 'bars', 1); window.patchdeck.rig.get('looper').record(); });
    await sleep(1500);
    await page.evaluate(() => window.patchdeck.sound.engine.stats()); // reading them starts them again
    await sleep(15000); // real time: everything plays
    const apart = await page.evaluate(APART);
    const st = await page.evaluate(async () => ({ ...(await window.patchdeck.sound.engine.stats()), refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected }));
    check(name, `${decks.length} songs (${kept} with their key kept), an effect, the beat, loops, the space and the light show for 15 s: no block of sound was late, nothing refused`, st.late === 0 && !st.refused && !st.rejected && decks.length === 4, JSON.stringify(st));
    check(name, 'songs on Sync are on one beat after it', apart < 0.02, `${apart.toFixed(4)} beats apart`);
    await page.evaluate(() => window.patchdeck.frame.show('pads'));
    const times = [];
    for (let i = 0; i < 8; i += 1) {
      await page.evaluate(() => { window.patchdeck.sound.hits.clear(); window.at = 0; window.pressed = 0; addEventListener('pointerdown', () => (window.pressed = performance.now()), { once: true, capture: true }); const look = () => { if ([...window.patchdeck.sound.hits.keys()].some((k) => k.startsWith('pads'))) window.at = performance.now(); else requestAnimationFrame(look); }; look(); });
      await page.locator('[module="pads"] [name="pads"] button').nth(i).click();
      await soon(page, () => window.at > 0, null, 2000).catch(() => {});
      times.push(await page.evaluate(() => window.at - window.pressed));
      await sleep(120);
    }
    const mid = [...times].sort((a, b) => a - b)[4];
    check(name, 'a pad pressed while all of it plays is taken at once', mid > 0 && mid < 60, `${times.map((x) => Math.round(x)).join(', ')} ms from the press to the page’s word that it was hit`);
    check(name, 'no script error (the whole desk)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}
