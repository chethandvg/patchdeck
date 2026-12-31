// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The live inputs (the part "inputs" of tests/browser/run.mjs): the Microphone and the Outside input on a free desk made from
// level 1's, the smallest desk that shows them. Chromium and Firefox open the browser's own stand-in devices (Chromium's beep,
// Firefox's tone) through the real way in, getUserMedia, with the question answered; WebKit, which has no sound on Windows,
// is measured for its layout only. No person's voice, no real microphone and no sound card is behind these checks.
//   - nothing asks for an input before Open is pressed: not the page, not a desk that holds the modules, not a reload;
//   - Edit, Add: the microphone between the music and the master, the outside input in deck B's place; the reason in the list
//     once the device holds no more;
//   - Open by a click and by keys: the module says from which device, what the browser says it applied (compared with the
//     track's own settings), and how late; the header's sign shows it with a Close key; no key moves as an input opens;
//   - the meter moves while Talk is off; Talk and Hold to talk (pointer, Space held, the hardware controller's stand-in) let
//     the voice out and the music dips and comes back; a click alone on Hold to talk holds nothing and says how;
//   - the outside input is asked for without voice processing, is not heard before Hear, and reaches its channel after;
//   - the recorder's list of what was played and the visuals' sources hold the outside input as they hold a deck;
//   - every way to close it ends the browser's capture: the header's key (the focus goes to Open), the power switch, another
//     desk, Remove, a device chosen while it is open (it opens again from that one, kept on this device and in no desk);
//   - a refusal is said in words, and the module can be asked again;
//   - every control is reached by Tab and shows its focus ring; at every size nothing scrolls sideways, no target is too
//     small, no key lies over another and no word is cut; no script errors, nothing refused by the engine.
import { standIn } from '../stand-in-midi.mjs';
import { toFile } from '../../src/mapping.js';
import { judge, lightsOver } from './lights.mjs';

/** What each browser needs to give a stand-in device without asking a person. */
const FAKE = {
  chromium: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  firefox: { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } },
  webkit: {},
};
/** Before the page's scripts: every ask for an input and every track given is taken down; `deny` makes the next one refused. */
const WATCH = () => {
  const w = /** @type {any} */ (window);
  w.asks = { list: [], tracks: [], deny: '' };
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return;
  const real = media.getUserMedia.bind(media);
  media.getUserMedia = async (/** @type {any} */ constraints) => {
    w.asks.list.push(JSON.parse(JSON.stringify(constraints)));
    if (w.asks.deny) throw new DOMException('no', w.asks.deny);
    const stream = await real(constraints);
    w.asks.tracks.push(...stream.getTracks());
    return stream;
  };
};

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {any} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function inputsRun(name, type, launch, h) {
  const { check, ready, until, sleep, drawn, sizeTo, layoutNow, keyboardWalk, rowOf, wavOf, shot, SAID, URL_, SIZES } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const withSound = name !== 'webkit';
  const fake = FAKE[name];
  const browser = await type.launch({ ...launch, ...(fake.args && { args: [...(launch.args ?? []), ...fake.args] }), ...(fake.firefoxUserPrefs && { firefoxUserPrefs: { ...launch.firefoxUserPrefs, ...fake.firefoxUserPrefs } }) });
  say('browser (inputs)', true, `${name} ${browser.version()}, Playwright, muted, its own stand-in devices`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(WATCH);
  await context.addInitScript(standIn());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (module, part) => page.locator(`[module="${module}"] dj-button[name="${part}"] button`);
  const row = (id) => page.locator(`#inputs button[data-close="${id}"]`);
  /** A live input as the page shows it and as the desk and the browser hold it. */
  const now = (id) => page.evaluate((m) => {
    const p = window.patchdeck;
    const el = document.querySelector(`[module="${m}"]`);
    const module = p.rig.get(m);
    const pressed = (part) => el?.querySelector(`dj-button[name="${part}"] button`)?.getAttribute('aria-pressed') ?? null;
    return {
      state: module?.live.state ?? null,
      open: pressed('open'),
      out: pressed('talk') ?? pressed('hear'),
      words: el?.querySelector('[name="say"]')?.textContent ?? '',
      head: [...document.querySelectorAll('#inputs .pd-in')].map((r) => [r.firstElementChild.textContent, !r.querySelector('button').hidden]),
      asked: window.asks.list.length,
      live: window.asks.tracks.filter((t) => t.readyState === 'live').length,
      waits: el?.querySelector('dj-button[name="talk"] button, dj-button[name="hear"] button')?.getAttribute('aria-disabled') ?? null,
    };
  }, id);
  const is = (id, state) => until(page, ([m, s]) => window.patchdeck.rig.get(m)?.live.state === s, [id, state], 10000);
  const ended = () => until(page, () => window.asks.tracks.every((t) => t.readyState === 'ended'), null, 5000).then(() => true, () => false);
  const hears = (words) => until(page, SAID, words, 5000).then(() => true, () => false);
  /** Whether the music dips behind a voice within `ms`, or (`back`) is at its level again. */
  const dips = (back = false, ms = 10000) => until(page, (up) => { const d = window.patchdeck.rig.get('mic').dip; return up ? d === 1 : d < 0.5; }, back, ms).then(() => true, () => false);
  const settle = () => page.evaluate(() => window.patchdeck.sound?.follow());
  const add = async (words) => {
    await page.evaluate(() => (document.querySelector('.pd-add').open = true));
    await page.locator('.pd-add-list button').filter({ hasText: words }).first().click();
    await settle();
    await sleep(700); // a module that arrives has finished
  };
  let devices = 0; // the choices of an input device the page offers
  try {
    await page.goto(`${URL_}?level=1`);
    await ready(page);
    if (withSound) {
      await page.setInputFiles('pd-tracks input[name="pick"]', { name: 'tone.wav', mimeType: 'audio/wav', buffer: Buffer.from(wavOf(60, (t) => 0.3 * Math.sin(2 * Math.PI * 443 * t))) });
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      await rowOf(page, 'tone.wav').locator('button[data-act="load"]').first().click();
      await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
      await button('deck:A', 'play').click();
    }
    // --- a free desk with both, made as a person makes it ---
    await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => window.patchdeck.rig.setup.level === undefined || window.patchdeck.rig.setup.level === 0);
    const before = await page.evaluate(() => document.getElementById('inputs').hidden);
    await page.click('#edit button');
    await add('Microphone');
    await add('Outside input B');
    await add('Channel for outside input B');
    const desk = await page.evaluate(() => Object.fromEntries([...window.patchdeck.rig.modules.values()].map((m) => [m.id, m.inputs])));
    const lists = await page.locator('.pd-add-list li').allTextContents();
    say('Edit, Add: the microphone takes all the music and gives it to the master, the outside input stands in deck B\'s place, and a channel can be added for it; at the limits the list says why', before && JSON.stringify(desk.master) === '["mic"]' && desk['ch:B']?.join() === 'line:B' && lists.some((l) => /Microphone 2.*This device holds/.test(l)) && lists.some((l) => /Outside input.*This device holds 2 live inputs at most/.test(l)), { desk, lists: lists.filter((l) => /Microphone|Outside/.test(l)) });
    await page.evaluate(() => (document.querySelector('.pd-add').open = false));
    await page.click('#edit button');
    const closed = await now('mic');
    say('nothing asked the browser for an input: both are closed, the header says so with no Close key, Talk says it waits', closed.asked === 0 && closed.state === 'closed' && closed.open === 'false' && closed.waits === 'true' && JSON.stringify(closed.head) === '[["Outside input B is closed",false],["Microphone is closed",false]]' && /The microphone is closed\. Open asks the browser for it\./.test(closed.words), closed);

    if (withSound) {
      await button('mic', 'talk').press('Enter'); // marked disabled, and still a key that says why
      say('Talk before Open says to open it first, and asks for nothing', (await hears('open it first')) && (await now('mic')).asked === 0);

      // --- the microphone opens: what is applied, the sign, nothing moves ---
      const keysAt = () => page.evaluate(() => [...document.querySelectorAll('[module="mic"] :is(dj-button, dj-knob[name="level"], dj-meter), #level, .pd-desk')].map((el) => { const r = el.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY].map(Math.round).join(); }).join(' '));
      const stood = await keysAt();
      await button('mic', 'open').click();
      await is('mic', 'open');
      await drawn(page);
      const open = await now('mic');
      const facts = await page.evaluate(() => { const t = window.asks.tracks.at(-1); return { ...t.getSettings(), label: t.label, asked: window.asks.list.at(-1) }; });
      const sayOf = (v, what) => `${what} ${v === undefined ? 'not reported' : v ? 'on' : 'off'}`;
      const applied = [sayOf(facts.echoCancellation, 'echo cancellation'), sayOf(facts.noiseSuppression, 'noise suppression'), sayOf(facts.autoGainControl, 'automatic level')];
      say('Open by a click: the microphone opens, the module names the device, says what the browser really applied and how late it is, and the header shows it with a Close key', open.asked === 1 && open.live === 1 && open.open === 'true' && open.out === 'false' && open.words.includes(facts.label) && applied.every((a) => open.words.includes(a)) && /about \d+ ms/.test(open.words) && JSON.stringify(open.head[1]) === '["Microphone is open",true]', { words: open.words, facts, head: open.head });
      say('opening it is said with the warning that a microphone near the speakers can howl, and moves no key', (await hears('can howl')) && (await keysAt()) === stood, { stood, now: await keysAt() });
      const light = await until(page, () => window.patchdeck.rig.get('mic').voice.rms > 0.001, null, 10000).then(() => true, () => false);
      const quiet = await page.evaluate(() => window.patchdeck.rig.get('mic').dip);
      say('the meter shows the voice while Talk is off, and the music does not dip', light && quiet === 1, { light, quiet });
      await sleep(1500); // its light has come up, once, as when music starts
      const lights = judge(await lightsOver(page, 3));
      say('no light of the desk flashes while the microphone is open and its meter follows the voice', lights.ok, lights.detail);

      // --- Talk, and Hold to talk by a pointer, by Space and by the hardware controller ---
      await button('mic', 'talk').press('Enter');
      const talked = { dips: await dips(), pressed: (await now('mic')).out, said: await hears('Talk on') };
      await button('mic', 'talk').press('Enter');
      talked.back = await dips(true);
      say('Talk by a key: the voice is out and the music dips behind it; off again, the music comes back', talked.dips && talked.pressed === 'true' && talked.back, talked);
      const hold = {};
      await button('mic', 'hold').scrollIntoViewIfNeeded();
      const box = await button('mic', 'hold').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      hold.pointer = await dips();
      await page.mouse.up();
      hold.pointerBack = await dips(true);
      await button('mic', 'hold').focus();
      await page.keyboard.down(' ');
      hold.space = await dips();
      await page.keyboard.up(' ');
      hold.spaceBack = await dips(true);
      await page.evaluate(() => document.querySelector('[module="mic"] dj-button[name="hold"] button').click());
      hold.click = (await hears('hold this key down')) && !(await page.evaluate(() => window.patchdeck.rig.get('mic').holding));
      say('Hold to talk lets the voice out only while it is held, by the pointer and by Space; a click alone holds nothing and says how', Object.values(hold).every(Boolean), hold);

      // --- how the music dips, by keys; the words follow ---
      await page.evaluate(() => (document.querySelector('.li-more').open = true));
      const dipsNow = () => page.locator('[module="mic"] [name="dips"]').textContent();
      const first = await dipsNow();
      await page.locator('[module="mic"] dj-knob[name="depth"] input').press('End');
      await page.locator('[module="mic"] dj-choice[name="fall"] [role="radio"]').nth(2).click();
      await drawn(page);
      const deep = await dipsNow();
      await page.locator('[module="mic"] dj-knob[name="depth"] input').press('Home');
      await drawn(page);
      const flat = await dipsNow();
      say('How far and How soon change the dip and the line that says it: 12 dB at first, 24 dB at the end, no dip at the start', /by 12\.0 dB within 20 ms/.test(first) && /by 24\.0 dB within 1\.00 s/.test(deep) && /stays at its level/.test(flat), { first, deep, flat });
      await page.evaluate(() => { window.patchdeck.rig.set('mic', 'depth', 0.5); window.patchdeck.rig.set('mic', 'fall', '0.02'); });

      // --- the header's key, the power switch ---
      await row('mic').press('Enter');
      await is('mic', 'closed');
      const byKey = { ended: await ended(), focus: await page.evaluate(() => document.activeElement?.closest('dj-button')?.getAttribute('name')), state: await now('mic') };
      say('the header\'s Close key by Enter: the capture has ended, Talk is off, the focus is on the module\'s Open', byKey.ended && byKey.focus === 'open' && byKey.state.out === 'false' && byKey.state.head[1][1] === false, byKey);
      await button('mic', 'open').press('Enter');
      await is('mic', 'open');
      await page.locator('[module="mic"] .dj-power').click();
      await is('mic', 'closed');
      const off = { ended: await ended(), words: (await now('mic')).words };
      await page.locator('[module="mic"] .dj-power').click();
      say('switched off, the microphone is closed and says so; switched on, it stays closed', off.ended && /Switched off/.test(off.words) && (await now('mic')).state === 'closed', off);

      // --- another device, kept here and in no desk ---
      devices = await page.locator('[module="mic"] dj-choice[name="device"] [role="radio"]').count();
      if (devices > 1) {
        await button('mic', 'open').click();
        await is('mic', 'open');
        const asked = (await now('mic')).asked;
        await page.locator('[module="mic"] dj-choice[name="device"] [role="radio"]').nth(devices - 1).click();
        await until(page, (n) => window.asks.list.length > n && window.patchdeck.rig.get('mic').live.state === 'open', asked, 10000);
        const other = await page.evaluate(() => {
          const id = window.asks.tracks.at(-1).getSettings().deviceId;
          return { id: id.length > 0, kept: JSON.parse(localStorage.getItem('patchdeck.inputs') ?? '{}').mic?.id === id, live: window.asks.tracks.filter((t) => t.readyState === 'live').length, inDesk: JSON.stringify(window.patchdeck.rig.current()).includes(id) };
        });
        say('another input device chosen while it is open: the first closes, it opens from the other, which is kept on this device and in no desk', other.id && other.kept && other.live === 1 && !other.inDesk, { devices, ...other });
        await row('mic').click();
        await is('mic', 'closed');
        await ended();
      } else say('another input device: this browser offers one here, so none could be chosen', true, String(devices));

      // --- the outside input ---
      await button('line:B', 'open').press(' ');
      await is('line:B', 'open');
      const line = await now('line:B');
      const asks = await page.evaluate(() => window.asks.list.at(-1).audio);
      const at = (id) => page.evaluate((m) => window.patchdeck.rig.get(m).light?.rms ?? window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get(m).blocks.at(-1)).rms, id);
      await until(page, () => window.patchdeck.rig.get('line:B').voice.rms > 0.001, null, 10000);
      const unheard = await at('ch:B');
      await button('line:B', 'hear').press('Enter');
      const reaches = await until(page, () => window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get('ch:B').blocks.at(-1)).rms > 0.001, null, 10000).then(() => true, () => false);
      const off2 = (v) => v === false || v?.ideal === false || v?.exact === false;
      say('the outside input opens by Space, asked for without echo cancellation, noise suppression or automatic level; before Hear nothing reaches its channel, after it does', line.state === 'open' && ['echoCancellation', 'noiseSuppression', 'autoGainControl'].every((c) => off2(asks[c])) && unheard < 1e-6 && reaches && /no tempo, sync, waveform or cue points/.test(await page.locator('[module="line:B"]').textContent()) && /your own responsibility/.test(await page.locator('[module="line:B"]').textContent()), { asks, unheard, reaches });

      // --- the recorder and the visuals take the outside input as they take a deck ---
      await page.click('#edit button');
      await add('Recorder');
      await add('Visuals');
      await page.click('#edit button');
      await page.locator('[module="visuals"] dj-choice[name="source"] [role="radio"]').filter({ hasText: 'Outside input B' }).click();
      const taken = await page.evaluate(async () => {
        const { recorder, rig } = window.patchdeck;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        await recorder.start('s16');
        await wait(300);
        rig.set('line:B', 'hear', false);
        await wait(300);
        rig.set('line:B', 'hear', true);
        await wait(100);
        const played = JSON.parse(JSON.stringify(recorder.take.played.filter((p) => p.deck === 'B')));
        await recorder.stop();
        const source = rig.get('visuals').controls.source;
        rig.remove('recorder');
        rig.remove('visuals');
        return { played, source };
      });
      const [one, two] = taken.played;
      say('a take lists the outside input while it is heard, by its name and with no fingerprint; the visuals take it as their source', taken.source === 'B' && taken.played.length === 2 && one.from === 0 && one.to > 0 && two.from > one.to && two.to === null && taken.played.every((p) => p.title === 'Outside input' && p.fingerprint === ''), taken);

      // --- a hardware controller works the new controls by their mapping ---
      const mapping = toFile([{ from: { kind: 'note', channel: 1, number: 60 }, to: { module: 'mic', part: 'hold' } }, { from: { kind: 'note', channel: 1, number: 61 }, to: { module: 'line:B', part: 'hear' } }, { from: { kind: 'cc', channel: 1, number: 20 }, form: 'absolute', to: { module: 'line:B', part: 'level' } }], { name: 'Inputs', port: 'Stand-in controller' });
      await page.click('#edit button');
      await add('Controller'); // it works the desk while its module is on it
      await page.click('#edit button');
      await button('mic', 'open').click();
      await is('mic', 'open');
      const controller = await page.evaluate(async (text) => {
        const { control, rig } = window.patchdeck;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        await control.connect();
        const taken = control.importFile(text, true);
        const midi = window.standInMidi;
        midi.send([0x90, 60, 127]);
        await wait(100);
        const held = rig.get('mic').holding;
        midi.send([0x80, 60, 0]);
        await wait(100);
        const let_go = !rig.get('mic').holding;
        midi.send([0x90, 61, 127]);
        midi.send([0x80, 61, 0]);
        await wait(100);
        const hear = rig.get('line:B').controls.hear === false;
        for (let v = 0; v <= 127; v += 1) midi.send([0xb0, 20, v]);
        await wait(100);
        const level = rig.get('line:B').controls.level;
        rig.remove('controller');
        return { taken, held, let_go, hear, level };
      }, mapping);
      say('a hardware controller\'s key holds Hold to talk while it is down and presses Hear, and its knob moves Level', controller.taken === 'done' && controller.held === true && controller.let_go && controller.hear && controller.level === 1, controller);
      await page.evaluate(() => window.patchdeck.rig.set('line:B', 'level', 0.5));

      // --- a refusal, in words; asked again, it opens ---
      await row('mic').click();
      await is('mic', 'closed');
      await page.evaluate(() => (window.asks.deny = 'NotAllowedError'));
      await button('mic', 'open').click();
      await until(page, () => window.patchdeck.rig.get('mic').live.state === 'closed' && window.patchdeck.rig.get('mic').live.why, null, 5000);
      await drawn(page);
      const no = await now('mic');
      await page.evaluate(() => (window.asks.deny = ''));
      await button('mic', 'open').click();
      await is('mic', 'open');
      say('a refusal is said in words where the module speaks, and Open asks again', no.open === 'false' && /did not allow it.*try again/.test(no.words), no.words);

      // --- another desk closes both; the kept desk comes back with both closed ---
      const live2 = (await now('mic')).live;
      await page.getByRole('radio', { name: '2 Blend', exact: true }).click();
      await until(page, () => window.patchdeck.rig.setup.level === 2);
      const gone = { ended: await ended(), hidden: await page.evaluate(() => document.getElementById('inputs').hidden) };
      await page.getByRole('radio', { name: 'Free', exact: true }).click();
      await until(page, () => !!window.patchdeck.rig.get('mic'));
      const back = await now('mic');
      say('another level closes both inputs; back on the free desk both stand there closed, and nothing was asked for', live2 === 2 && gone.ended && gone.hidden && back.state === 'closed' && back.live === 0 && (await now('line:B')).state === 'closed', { live2, ...gone, back });
      const stats = await page.evaluate(() => ({ refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected, problem: window.patchdeck.sound.problem?.message ?? null }));
      say('the engine refused nothing', !stats.refused && !stats.rejected && !stats.problem, stats);
    }

    // --- a reload: the kept desk opens nothing by itself ---
    await sleep(300); // the desk is kept a moment after its last change
    await page.reload();
    await ready(page);
    if (!(await page.evaluate(() => !!window.patchdeck.rig.get('mic')))) await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => !!window.patchdeck.rig.get('mic') && !!window.patchdeck.rig.get('line:B'));
    const again = await now('mic');
    say('after a reload the kept desk holds both modules, both closed, and no input was asked for', again.state === 'closed' && again.asked === 0 && again.head.length === 2, again);

    // --- hands and sizes ---
    if (withSound) {
      await page.evaluate(() => (document.querySelector('.li-more').open = true));
      const stops = await keyboardWalk(page, 140);
      const reached = new Set(stops.filter((s) => ['mic', 'line:B'].includes(s.where)).map((s) => `${s.where}|${s.kind === 'power switch' ? 'power' : s.kind === 'summary' ? 'more' : s.id.split('|')[2]}`));
      const wanted = ['mic|open', 'mic|talk', 'mic|hold', 'mic|level', 'mic|device', 'mic|more', 'mic|depth', 'mic|fall', 'mic|power', 'line:B|open', 'line:B|hear', 'line:B|level', 'line:B|device', 'line:B|power'];
      const missed = wanted.filter((w) => !reached.has(w));
      say('Tab reaches every control of both modules, each with its focus ring', missed.length === 0 && stops.every((s) => s.ring && s.shown), missed.length ? `missed ${missed.join(', ')}` : `${stops.length} stops`);
      await page.click('#start button').catch(() => {});
      await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      await button('mic', 'open').click();
      await is('mic', 'open');
      const chosen = await page.evaluate(() => ({ kept: JSON.parse(localStorage.getItem('patchdeck.inputs') ?? '{}').mic?.name, from: window.asks.tracks.at(-1).label }));
      say('after the reload the microphone opens from the device chosen before it, whatever id the browser gives it now', devices < 2 || (!!chosen.kept && chosen.kept === chosen.from), chosen);
    }
    for (const [w, hh] of SIZES) {
      await sizeTo(page, w, hh);
      const m = await layoutNow(page);
      say(`both live inputs at ${w} by ${hh} (${m.form} form): no sideways scroll, no target under ${m.t.min} px, no key over another, no word cut`, m.sw <= m.cw && m.t.small.length === 0 && m.keys.out.length === 0, [...m.t.small, ...m.keys.out].join('; ') || `${m.t.n} targets, page ${m.sw} by ${m.sh}`);
      await shot(page, `inputs-${name}-${w}x${hh}`, { fullPage: true });
    }
    await sizeTo(page, 1280, 800);
    if (withSound) {
      // --- Remove, in edit mode: the last way out of a desk ---
      await page.click('#edit button');
      await page.locator('[module="mic"] .dj-remove').click();
      await until(page, () => !window.patchdeck.rig.get('mic'));
      say('Remove closes the open microphone with its module, and the master takes the music again', (await ended()) && (await page.evaluate(() => !window.patchdeck.rig.get('master').inputs.includes('mic') && window.patchdeck.rig.get('master').inputs.length > 0)));
    }
  } catch (err) {
    say('the inputs run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  } finally {
    say('no script errors (inputs)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
}
