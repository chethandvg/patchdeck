// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The instrument (the part "instrument"), on the smallest desk that shows it: a master, a synth, an instrument and the
// recorder. In Chromium and Firefox: nothing of the recorded packs is fetched before one is chosen; the list has both kinds by
// family; a sound chosen by the keys starts the sound and is made; the mouse slides from key to key and the note is let go where it lifts
// (in Chromium two fingers too); the computer's keys play one module, said, and go to the synth and back; My key turns the
// others off; Snap and the pitch wheel reach the engine; a MIDI keyboard (the stand-in device) plays beside a mapping that
// keeps its own notes; a recorded sound is fetched once, credited, kept on the device and there again with the network gone; a
// take of it says the credit and gives the line, a take of a made sound does not; a site without the packs says so; the
// Credits dialog reads its texts and Escape closes it alone; the four looks at five sizes: no sideways scroll, no target under
// the least, no key over another or past its frame, no word cut; the keyboard walk. WebKit (no audio on Windows): the four
// looks at the five sizes, on the demo desk's made sounds.
import { addModule } from '../../src/free.js';
import { FREE } from '../../src/setups.js';
import { standIn } from '../stand-in-midi.mjs';

/** The phone, the laptop, the long display and the tall one. */
const SIZES = [[320, 700], [390, 844], [1280, 800], [3440, 1080], [1080, 1920]];
/** One sound of each look, all made here: keys, a grid of notes, strings flat and upright, drum heads. */
const LOOKS = ['organ-synth', 'bars-synth', 'pluck-synth', 'harp-synth', 'tabla-synth'];
/** The recorded pack with the smallest file (0.2 MB). */
const SITAR = 'fluid-sitar';
const DESK = ['synth', 'instrument', 'recorder'].reduce((s, type) => /** @type {any} */ (addModule(s, type)), /** @type {any} */ ({ ...FREE, modules: [{ id: 'master', type: 'master', phones: true }] }));

/**
 * @param {string} name The browser.
 * @param {import('playwright').BrowserType} type
 * @param {object} launch
 * @param {Record<string, any>} h The runner's helpers (run.mjs).
 */
export async function instrumentRun(name, type, launch, h) {
  const { check, ready, until, soon, drawn, sizeTo, smallTargets, keyboardWalk, layoutNow, shot, URL_ } = h;
  const audio = name !== 'webkit';
  const finger = name === 'chromium';
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: finger });
  if (finger) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  await page.addInitScript(standIn({ permission: 'granted' }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  /** @type {string[]} */
  const packs = [];
  page.on('request', (r) => /\.flac/.test(r.url()) && packs.push(new URL(r.url()).pathname.split('/').at(-1) ?? ''));
  const line = (part, module = 'dj-instrument') => page.locator(`${module} [name="${part}"]`).textContent();
  const cell = (i) => page.locator('dj-instrument .dj-cell').nth(i);
  const held = (id = 'instrument') => page.evaluate((m) => [...window.patchdeck.rig.get(m).notes].filter(([, n]) => n.held).map(([key]) => key), id);
  const told = (id, control) => page.evaluate(([m, c]) => { const s = window.patchdeck.sound; return s.blocks.value(s.made.get(m).blocks[0], c); }, [id, control]);
  /** The engine's own word: how many notes the instrument sounds. */
  const SOUNDING = (n) => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('instrument').blocks[0]).state === n; };
  const PLAYS = (id) => { const m = window.patchdeck.rig.get('instrument'); return m.info?.id === id && !m.loading && !m.handing; };
  const choose = async (id) => {
    await page.selectOption('dj-instrument select[name="sound"]', id);
    await until(page, PLAYS, id, 20000);
    await drawn(page);
  };
  const middle = async (i) => { const b = await cell(i).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  try {
    await page.goto(audio ? URL_ : `${URL_}?demo`);
    await ready(page);
    await page.evaluate((setup) => window.patchdeck.useSetup(setup, 0), DESK);
    await page.locator('dj-instrument').scrollIntoViewIfNeeded();
    if (audio) {
      // --- the list, and a first sound ---
      await until(page, () => window.patchdeck.rig.packs.state === 'there');
      await drawn(page);
      const list = await page.evaluate(() => [...document.querySelectorAll('dj-instrument select[name="sound"] optgroup')].map((g) => ({ family: g.label, names: [...g.children].map((o) => o.textContent) })));
      const all = list.flatMap((g) => g.names);
      check(name, 'the list: seven families, 26 sounds, the 13 made ones marked (synth); nothing is loaded before one is chosen, and it says so', list.length === 7 && all.length === 26 && all.filter((n) => n.endsWith('(synth)')).length === 13 && packs.length === 0 && /^Choose a sound to play/.test(await line('say')) && (await page.locator('dj-instrument .dj-cell:not([data-off])').count()) === 0, JSON.stringify({ families: list.map((g) => g.family), packs, says: await line('say') }));
      // chosen by the keys: the person's own press, which starts the sound too
      await page.focus('dj-instrument select[name="sound"]');
      await page.keyboard.type('Organ');
      const started = await until(page, PLAYS, 'organ-synth', 20000).then(() => true, () => false);
      check(name, 'a sound chosen by the keys starts the sound engine, is made here and says it is ready', started && /^Organ \(synth\): ready\.$/.test(await line('say')), `${await line('say')}; ${await page.evaluate(() => window.patchdeck.problem)}`);
      if (!started) {
        await page.click('#start button');
        await choose('organ-synth');
      }
      await page.evaluate(() => document.activeElement?.blur());

      // --- a hand on the keys: it slides, and lets go where it lifts ---
      await drawn(page);
      // the module's upper edge well inside the window: a place outside the window is none that every browser's driver tells the page of
      await page.evaluate(() => scrollBy({ top: document.querySelector('dj-instrument').getBoundingClientRect().top - 220, behavior: 'instant' }));
      await drawn(page);
      const [from, to] = [await middle(0), await middle(4)];
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await soon(page, SOUNDING, 1, 2000);
      const first = await held();
      const sounds = await page.evaluate(SOUNDING, 1);
      await page.mouse.move(to.x, to.y, { steps: 5 });
      const slid = await held();
      const edge = await page.evaluate(() => document.querySelector('dj-instrument').getBoundingClientRect().top);
      await page.mouse.move(to.x, edge - 60, { steps: 3 }); // past the module
      const past = await held();
      await page.mouse.up();
      const after = await held();
      check(name, 'the mouse holds a key, slides to the fifth, keeps it past the edge, and lets go where it lifts; the engine sounds it', first.join() === '48' && slid.join() === '52' && past.join() === '52' && after.length === 0 && sounds, JSON.stringify({ first, slid, past, after, sounds }));
      if (finger) {
        const cdp = await context.newCDPSession(page);
        const send = (kind, points) => cdp.send('Input.dispatchTouchEvent', { type: kind, touchPoints: points });
        const [a, b, c] = [await middle(0), await middle(4), await middle(7)];
        await send('touchStart', [{ ...a, id: 1 }, { ...b, id: 2 }]);
        const two = (await held()).sort();
        await send('touchMove', [{ ...a, id: 1 }, { ...c, id: 2 }]);
        const moved = (await held()).sort();
        await send('touchEnd', [{ ...c, id: 2 }]); // the finger that lifts
        const one = await held();
        await send('touchEnd', []);
        check(name, 'two fingers hold two notes; one slides on alone, and each lets go of its own', two.join() === '48,52' && moved.join() === '48,55' && one.join() === '48' && (await held()).length === 0, JSON.stringify({ two, moved, one }));
      }

      // --- the computer's keys: one module has them ---
      const who = () => Promise.all([line('has'), line('has', 'dj-synth')]);
      const mine = await who();
      await page.keyboard.down('KeyZ');
      const played = { ins: await held(), synth: await held('synth'), down: await cell(0).evaluate((e) => e.hasAttribute('data-down')) };
      await page.click('dj-synth dj-button[name="hands"] button'); // given away while a key is held
      const given = { ins: await held(), who: await who() };
      await page.keyboard.up('KeyZ');
      await page.keyboard.down('KeyX');
      const toSynth = { ins: await held(), synth: await held('synth') };
      await page.keyboard.up('KeyX');
      check(name, "the computer's keys play the module a hand played last, which says so, and go to the synth by its key; a key held meanwhile is let go", /play this module/.test(mine[0]) && /play Instrument/.test(mine[1]) && played.ins.join() === '48' && !played.synth.length && played.down && !given.ins.length && /play Synth/.test(given.who[0]) && toSynth.synth.join() === '2' && !toSynth.ins.length, JSON.stringify({ mine, played, given, toSynth }));

      // --- stay in key, Snap ---
      await page.click('dj-instrument dj-choice[name="stay"] [role="radio"] >> nth=2');
      await drawn(page);
      const off = await page.evaluate(() => [...document.querySelectorAll('dj-instrument .dj-cell')].flatMap((c, i) => (c.hasAttribute('data-off') ? [i % 12] : [])));
      await cell(1).click({ force: true }); // C sharp, off
      const silent = await held();
      await page.click('dj-instrument dj-choice[name="snap"] [role="radio"] >> nth=2');
      await soon(page, () => { const s = window.patchdeck.sound; return s.blocks.value(s.made.get('instrument').blocks[0], 'snap') === 1; }, null, 2000);
      check(name, 'My key (C major) turns the five black notes off, seen and told, and they play nothing; Snap reaches the engine', [...new Set(off)].join() === '1,3,6,8,10' && off.length === 10 && !silent.length && (await told('instrument', 'snap')) === 1 && /C major/.test(await line('fit')), JSON.stringify({ off, says: await line('fit'), snap: await told('instrument', 'snap') }));
      await page.click('dj-instrument dj-choice[name="snap"] [role="radio"] >> nth=0');
      await page.click('dj-instrument dj-choice[name="stay"] [role="radio"] >> nth=0');

      // --- a MIDI keyboard, beside a mapping ---
      await page.click('dj-instrument dj-button[name="midi"] button');
      await until(page, () => !!window.patchdeck.control.ports?.input);
      await drawn(page);
      const midi = await page.evaluate(() => {
        const p = window.patchdeck;
        const m = p.rig.get('instrument');
        const on = () => [...m.notes].filter(([, n]) => n.held).map(([key, n]) => [key, Math.round(n.velocity * 1000) / 1000]);
        p.control.binds = [{ from: { kind: 'note', channel: 1, number: 62 }, to: { module: 'master', part: 'level' } }];
        window.standInMidi.send([0x90, 60, 127]);
        window.standInMidi.send([0x90, 62, 127]); // mapped: the mapping's alone, with no controller module on the desk too
        window.standInMidi.send([0x90, 64, 64]);
        const played = on();
        window.standInMidi.send([0xe0, 127, 127]);
        const bend = m.bend;
        window.standInMidi.send([0xe0, 0, 64]);
        for (const n of [60, 62, 64]) window.standInMidi.send([0x80, n, 0]);
        p.control.binds = [];
        return { played, bend, left: on(), kept: localStorage.getItem('patchdeck.midikeys') };
      });
      check(name, 'the MIDI keyboard plays as loud as its keys are struck, a note that is mapped stays the mapping\'s, the wheel bends two semitones; said and kept on the device', JSON.stringify(midi.played) === '[[60,1],[64,0.254]]' && Math.abs(midi.bend - 2 ** (1 / 6)) < 1e-9 && midi.left.length === 0 && midi.kept === '1' && /MIDI keyboard play this module/.test(await line('has')), JSON.stringify({ midi, says: await line('has') }));

      // --- a recorded sound: fetched when chosen, kept, credited ---
      const record = async (play) => {
        const before = await page.evaluate(() => window.patchdeck.recorder.list.length);
        await page.click('dj-recorder dj-button[name="record"] button');
        await until(page, () => !!window.patchdeck.recorder.take);
        await play();
        await page.click('dj-recorder dj-button[name="record"] button');
        await until(page, (n) => { const r = window.patchdeck.recorder; return !r.take && !r.stopping && r.list.length > n; }, before);
        await drawn(page);
        return page.evaluate(() => { const li = [...document.querySelectorAll('dj-recorder .rc-takes li')].find((l) => l.querySelector('.rc-name').textContent === window.patchdeck.recorder.list[0].name); return { owes: li.querySelector('.rc-owes q')?.textContent ?? '', copy: !!li.querySelector('[data-act="credit"]') }; });
      };
      const strike = async () => {
        await cell(0).scrollIntoViewIfNeeded(); // the recorder's own key took the page elsewhere
        const p = await middle(0);
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        await until(page, SOUNDING, 1);
        await page.mouse.up();
      };
      const canRecord = await page.evaluate(() => !document.querySelector('dj-recorder dj-button[name="record"] button').matches('[aria-disabled="true"]'));
      const made = canRecord ? await record(strike) : null;
      await choose(SITAR);
      check(name, 'a recorded sound: only its own file is fetched, once, and it says that a recording needs a credit', packs.join() === `${SITAR}.flac` && /needs a credit/.test(await line('say')), JSON.stringify({ packs, says: await line('say') }));
      const taken = canRecord ? await record(strike) : null;
      if (canRecord) {
        let copied = '';
        if (finger) {
          await page.click('dj-recorder [data-act="credit"]');
          await soon(page, () => document.querySelector('[role="status"].dj-sr')?.textContent.includes('copied'), null, 2000);
          copied = await page.evaluate(() => navigator.clipboard.readText());
        }
        check(name, `a take of the recorded sitar says whose credit it owes${finger ? ' and copies the line' : ''}; a take of the made organ owes none`, !!taken && /Frank Wen, MIT licence$/.test(taken.owes) && made?.owes === '' && (!finger || copied === taken.owes), JSON.stringify({ made, taken, copied }));
      } else console.log(`     ${name} instrument: no recorder here, so no take's credit was checked`);
      // the pack is on the device now: with the network gone it comes again, another one does not, and the sitar plays on
      await until(page, async (f) => (await (await caches.open('patchdeck.instruments')).keys()).some((r) => r.url.includes(f)), `${SITAR}.flac`);
      await choose('bass-synth');
      const back = await h.outOfReach(page, /\.flac/);
      await choose(SITAR);
      const again = packs.filter((f) => f.startsWith(SITAR)).length;
      await page.selectOption('dj-instrument select[name="sound"]', 'fluid-flute');
      await until(page, () => !!window.patchdeck.rig.get('instrument').refused);
      await page.locator('dj-instrument [name="say"]').scrollIntoViewIfNeeded(); // a module out of sight is not drawn
      await drawn(page);
      const lost = { says: await line('say'), plays: await page.evaluate(() => window.patchdeck.rig.get('instrument').info.id), again: await page.locator('dj-instrument dj-button[name="again"]').isVisible() };
      check(name, 'chosen again with its file out of reach, the kept sitar plays; a sound never fetched says why it cannot come, offers to try again, and the sitar stays', again === 1 && /^Flute: could not be fetched/.test(lost.says) && /You still play this one: Sitar/.test(lost.says) && lost.plays === SITAR && lost.again, JSON.stringify({ packs, lost }));
      await back();
      const worker = await page.evaluate(async () => (await fetch('sw.js')).text());
      check(name, 'the service worker takes the list and the credits up front, and no pack', worker.includes('instruments/instruments.json') && worker.includes('instruments/CREDITS.txt') && !worker.includes('.flac'));

      // --- a site without the packs ---
      const other = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }); // no worker with the first page's list
      const bare = await other.newPage();
      await bare.route('**/instruments/**', (route) => route.fulfill({ status: 404, body: 'not here' }));
      await bare.goto(URL_);
      await ready(bare);
      await bare.evaluate((setup) => window.patchdeck.useSetup(setup, 0), DESK);
      await bare.locator('dj-instrument').scrollIntoViewIfNeeded();
      await until(bare, () => window.patchdeck.rig.packs.state === 'none');
      await drawn(bare);
      const without = await bare.evaluate(() => ({ n: document.querySelectorAll('dj-instrument select[name="sound"] optgroup option').length, says: document.querySelector('dj-instrument [name="say"]').textContent }));
      check(name, 'a site without the recorded packs offers the 13 made sounds and says so', without.n === 13 && /not on this site/.test(without.says), JSON.stringify(without));
      await other.close();
    }

    // --- the credits ---
    await page.evaluate(() => { const d = document.querySelector('.pd-settings details, details.pd-settings'); if (d) d.open = true; });
    await page.click('pd-credits dj-button[name="open"] button');
    const texts = {};
    for (const id of ['instruments', 'engine', 'analysis', 'qr', 'fonts', 'apache']) {
      await page.click(`.pd-cr [data-credit="${id}"] summary`);
      await until(page, (c) => document.querySelector(`.pd-cr [data-credit="${c}"] pre`).textContent.length > 200, id);
      texts[id] = await page.evaluate((c) => document.querySelector(`.pd-cr [data-credit="${c}"] pre`).textContent, id);
    }
    const dialog = await page.evaluate(() => { const d = document.querySelector('.pd-cr'); return { sideways: d.scrollWidth - d.clientWidth, owed: document.querySelector('.pd-cr [data-credit="instruments"] .pd-cr-more').textContent }; });
    await page.keyboard.press('Escape');
    const closed = await page.evaluate(() => ({ open: document.querySelector('.pd-cr').open, settings: !!document.querySelector('.pd-settings details, details.pd-settings')?.open, focus: !!document.activeElement?.closest('pd-credits') }));
    check(name, "the Credits: each part's licence in full (the instruments', the engine's, the analysis's, the QR codes', the typefaces', Apache 2.0); Escape closes the dialog alone, and its key has the focus again", /Frank Wen/.test(texts.instruments) && /Versilian/.test(texts.instruments) && /Apple/.test(texts.engine) && /MIT License/.test(texts.qr) && /SIL OPEN FONT LICENSE/i.test(texts.fonts) && /Apache License/.test(texts.apache) && dialog.sideways <= 0 && !closed.open && closed.settings && closed.focus, JSON.stringify({ dialog, closed, sizes: Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v.length])) }));
    await page.keyboard.press('Escape');

    // --- the looks at five sizes ---
    for (const id of LOOKS) {
      await sizeTo(page, 1280, 800);
      if (audio) await choose(id);
      else {
        await page.selectOption('dj-instrument select[name="sound"]', id);
        await until(page, (s) => window.patchdeck.rig.get('instrument').info?.id === s, id);
      }
      const bad = [];
      for (const [w, ht] of SIZES) {
        await sizeTo(page, w, ht);
        await page.locator('dj-instrument').scrollIntoViewIfNeeded();
        await drawn(page);
        const box = await layoutNow(page);
        const t = await smallTargets(page, 'dj-instrument, dj-synth');
        const lists = await page.evaluate((min) => [...document.querySelectorAll('dj-instrument select')].filter((s) => Math.min(s.offsetWidth, s.offsetHeight) < min - 0.5).map((s) => s.name), t.min);
        const own = box.keys.out.filter((k) => /^(instrument|synth):/.test(k));
        if (box.sw > box.cw || t.small.length || lists.length || own.length) bad.push(`${w} by ${ht}: ${box.sw} / ${box.cw}; ${[...t.small, ...lists, ...own].join('; ')}`);
        await shot(page.locator('dj-instrument'), `${name}-instrument-${id}-${w}x${ht}`);
      }
      const look = await page.evaluate(() => document.querySelector('dj-instrument dj-grid').dataset.look);
      check(name, `${id} (${look}) at five sizes: no sideways scroll, no target under the least, no key over another, no word cut, nothing past its frame`, bad.length === 0, bad.join(' | '));
    }
    await sizeTo(page, 1280, 800);
    const stops = await keyboardWalk(page, 200);
    const unseen = stops.filter((s) => s.where === 'instrument' && (!s.ring || !s.shown)).map((s) => s.id);
    const reached = stops.filter((s) => s.where === 'instrument');
    check(name, "the keyboard walk reaches the instrument's lists, surface, keys and Level, each with its focus ring", unseen.length === 0 && ['keys', 'stay', 'snap', 'down', 'up', 'level', 'hands', 'midi'].every((n) => reached.some((s) => s.id.split('|')[2] === n)) && reached.filter((s) => s.kind === 'select').length >= 1, unseen.join('; ') || reached.map((s) => s.id.split('|').slice(1, 3).join(' ')).join(', '));
    if (audio) {
      const st = await page.evaluate(() => ({ refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected }));
      check(name, 'the instrument run: the engine refused no message', st.refused === 0 && st.rejected === 0, JSON.stringify(st));
    }
  } catch (err) {
    check(name, 'the instrument run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  // WebKit's notice of size changes left for the next frame when the form changes is counted, not failed (looper.mjs)
  const deferred = errors.filter((e) => e === 'ResizeObserver loop completed with undelivered notifications.');
  const real = errors.filter((e) => !deferred.includes(e));
  check(name, 'no script errors (instrument run)', real.length === 0 && deferred.length <= 4 * SIZES.length * LOOKS.length, [...real, ...(deferred.length ? [`size notices left for the next frame: ${deferred.length}`] : [])].join(' | '));
  await context.close();
  await browser.close();
}
