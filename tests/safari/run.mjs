// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Patchdeck in a real Safari, on a Mac or on a simulated iPhone (.github/workflows/safari.yml runs both on GitHub's Macs). The page is
// the live site unless PATCHDECK_URL says another one. It looks at what the three browsers of tests/browser cannot know: Safari's own
// sound, storage, files and letters. Everything happens on that Mac; nobody else is called, and no event is begun.
//   node tests/safari/run.mjs mac | iphone ["iPhone 17 Pro"]
//   WEBDRIVER=path/to/chromedriver CHROME=path/to/chrome node tests/safari/run.mjs mac      the script itself, tried in another browser
// Every check says what it saw. What only tells how the machine is (has it a sound output?) is a note, not a failure.
import { mkdirSync, writeFileSync } from 'node:fs';
import { everyState, fitsNow } from '../browser/fit.mjs';
import { wavFile } from '../browser/workshop.mjs';
import { openBrowser } from './driver.mjs';

const [what = "mac", device] = process.argv.slice(2);
const phone = what === 'iphone';
const URL_ = process.env.PATCHDECK_URL ?? 'https://chethandvg.github.io/patchdeck/';
const OUT = process.env.OUT ?? '_shots/safari';
mkdirSync(OUT, { recursive: true });
const { WEBDRIVER, CHROME } = process.env;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @type {{ ok: boolean | null, name: string, seen: string }[]} */
const results = [];
const check = (name, ok, seen = '') => { results.push({ ok: !!ok, name, seen }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${name}${seen ? ` (${String(seen).slice(0, 600)})` : ''}`); };
const note = (name, seen) => { results.push({ ok: null, name, seen: String(seen) }); console.log(`note ${what}: ${name} (${String(seen).slice(0, 3000)})`); };
/** One subject; what breaks it is its failure, and the next one begins. */
const part = async (name, act) => {
  try {
    await act();
  } catch (err) {
    check(name, false, String(err?.message ?? err).slice(0, 500));
    await page.screenshot(`${OUT}/${what}-broken-${results.length}.png`).catch(() => {});
  }
};

const page = await openBrowser(WEBDRIVER
  ? { program: WEBDRIVER, port: 4455, capabilities: { browserName: 'chrome', 'goog:chromeOptions': { binary: CHROME, args: ['--headless=new', '--mute-audio', `--window-size=${phone ? '390,664' : '1280,860'}`] } } }
  : { program: 'safaridriver', port: 4455, capabilities: phone ? { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone', ...(device && { 'safari:deviceName': device }) } : { browserName: 'safari' } });
const ready = async () => {
  await page.waitForFunction(() => window.patchdeck?.ready, null, { timeout: 40_000 });
  await page.evaluate(() => {
    if (window.pdErrors) return;
    window.pdErrors = [];
    addEventListener('error', (e) => window.pdErrors.push(e.message));
    addEventListener('unhandledrejection', (e) => window.pdErrors.push(String(e.reason?.message ?? e.reason)));
  });
};
const shutAll = () => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].reverse().forEach((d) => d.close()));
const loud = () => { const s = window.patchdeck.sound; const b = s?.made.get('master')?.blocks[0]; return b !== undefined ? (s.engine.reading(b)?.rms ?? 0) : 0; };
const kind = phone ? 'touch' : 'mouse';

try {
  note('the browser', JSON.stringify({ name: page.got.browserName, version: page.got.browserVersion, platform: page.got.platformName, device: page.got['safari:deviceName'] }));
  if (!phone) await page.size(1280, 860);

  await part('the page opens', async () => {
    await page.goto(URL_);
    await ready();
    const at = await page.evaluate(() => ({ agent: navigator.userAgent, size: [innerWidth, innerHeight], first: document.getElementById('first').checkVisibility(), caps: window.patchdeck.caps }));
    check('the page opens with its first screen', at.first, `${at.size.join(' x ')}; ${at.agent}`);
    note('what the app found this browser to have', JSON.stringify(at.caps));
    await page.screenshot(`${OUT}/${what}-first.png`);
  });

  let sounds = false;
  await part('one tap is music', async () => {
    await page.locator('#first-play').click();
    await page.waitForFunction(() => window.patchdeck.sound && window.patchdeck.rig.get('deck:A')?.deck?.playing, null, { timeout: 40_000 });
    const a = await page.evaluate(() => { const { ctx, engine } = window.patchdeck.sound; return { state: ctx.state, time: ctx.currentTime, rate: ctx.sampleRate, late: [ctx.baseLatency, ctx.outputLatency], frame: engine.frame }; });
    await sleep(2500);
    const b = await page.evaluate(() => window.patchdeck.sound.ctx.currentTime);
    sounds = a.state === 'running' && b > a.time + 1;
    note('the sound of this machine', JSON.stringify({ ...a, after: b }));
    check('one tap starts the sound, and its clock runs', sounds, `${a.state}, ${a.time} s, then ${b} s`);
    await page.waitForFunction(`() => (${loud})() > 0.003`, null, { timeout: 15_000 });
    check('the song is heard in the engine', true, String(await page.evaluate(`(${loud})()`)));
    await page.screenshot(`${OUT}/${what}-plays.png`);
  });

  await part('drums, keys and written notes', async () => {
    await page.evaluate(() => { const { frame, deskSheet, book } = window.patchdeck; for (const t of ['instrument']) if (deskSheet.can(t)) deskSheet.add(t); book.start(); frame.show('pads'); });
    await sleep(600);
    const spots = (sel, n) => page.evaluate(([c, k]) => [...document.querySelectorAll(c)].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 8).slice(0, k).map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), [sel, n]);
    const pads = await spots('#desk [data-part="pads"] dj-grid button, #desk [data-part="pads"] .pd-pad, #desk [data-part="pads"] dj-grid [role="button"]', 3);
    for (const p of pads) { await page.drag([p], kind); await sleep(250); }
    const hits = await page.evaluate(() => window.patchdeck.book.count);
    await page.evaluate(() => window.patchdeck.frame.show('instrument'));
    await page.waitForFunction(() => window.patchdeck.rig.get('instrument').info && !window.patchdeck.rig.get('instrument').loading, null, { timeout: 30_000 });
    const keys = await spots('dj-instrument [name="keys"] button', 4);
    for (const p of keys) { await page.drag([p], kind); await sleep(300); }
    await sleep(500);
    const all = await page.evaluate(() => { window.patchdeck.book.stop(); return window.patchdeck.book.count; });
    check('pads and keys that are tapped are written down', pads.length === 3 && hits === 3 && keys.length === 4 && all === 7, JSON.stringify({ pads: pads.length, hits, keys: keys.length, all }));
  });

  await part('notes shown and edited', async () => {
    await page.evaluate(() => {
      const hz = (m) => 440 * 2 ** ((m - 69) / 12);
      window.patchdeck.book.take({ schema: 'score@1', title: 'A tune', tempo: [{ beat: 0, bpm: 100 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 8, made_by: { software: 'a test', version: '1' }, parts: [{ name: 'Tune', role: 'lead', notes: [60, 62, 64, 67, 69, 67, 64, 60].map((m, i) => ({ beat: i, beats: 0.75, hz: hz(m), midi: m, velocity: 0.8, pan: 0 })) }] });
      const s = document.getElementById('sheet-notes');
      s.dispatchEvent(new CustomEvent('pd-opens'));
      s.showModal();
      window.patchdeck.notes.view.value = 'sheet';
      window.patchdeck.notes.show();
    });
    await page.waitForSelector('.nt-page svg .abcjs-note', { timeout: 20_000 });
    check('sheet music is drawn', true, `${await page.evaluate(() => document.querySelectorAll('.nt-page svg .abcjs-note').length)} notes in sight`);
    await page.screenshot(`${OUT}/${what}-sheet.png`);
    await page.evaluate(() => { const n = window.patchdeck.notes; n.view.value = 'simple'; n.show(); });
    await page.locator('#sheet-notes button[name="change"]').click();
    const box = (i) => page.evaluate((k) => { const el = document.querySelector(`.nt-note[data-n="${k}"]`); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, Number(document.querySelector('.nt-cell').getAttribute('height'))]; }, i);
    const [x, y] = await box(1);
    await page.drag([[x, y]], kind);
    await sleep(200);
    const said = await page.evaluate(() => document.querySelector('.nt-said').textContent);
    const [x2, y2, row] = await box(1);
    await page.drag([[x2 - 2, y2], [x2 - 2, y2 - row / 2], [x2 - 2, y2 - row]], kind);
    await sleep(200);
    const drawn = await page.evaluate(() => Math.round(69 + 12 * Math.log2(window.patchdeck.book.piece.parts[0].notes[1].hz / 440)));
    await page.screenshot(`${OUT}/${what}-edit.png`);
    await page.locator('.nt-row5:not([hidden]) [data-change="undo"]').click();
    const back = await page.evaluate(() => Math.round(69 + 12 * Math.log2(window.patchdeck.book.piece.parts[0].notes[1].hz / 440)));
    check('a note is picked with a tap, drawn to another row, and taken back', /^D4, bar 1, beat 2/.test(said) && drawn > 62 && back === 62, JSON.stringify({ said, drawn, back }));
    await page.evaluate(() => window.patchdeck.notes.change.done());
    await shutAll();
  });

  await part('the sound workshop', async () => {
    let seed = 11;
    const die = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 2 ** 31 - 1; };
    const talk = wavFile(8, (t) => ((t > 1 && t < 3.5) || (t > 5 && t < 7) ? 0.05 * Math.sin(2 * Math.PI * 300 * t) * (0.6 + 0.4 * Math.sin(8 * Math.PI * t)) : 0) + 0.002 * die() + 0.002 * Math.sin(2 * Math.PI * 50 * t) + 0.0015 * Math.sin(2 * Math.PI * 150 * t));
    await page.evaluate(() => { const s = document.getElementById('sheet-work'); s.dispatchEvent(new CustomEvent('pd-opens')); s.showModal(); });
    await page.locator('#sheet-work input[type="file"]').setInputFiles({ name: 'my talk.wav', mimeType: 'audio/wav', buffer: talk });
    await page.waitForFunction(() => window.patchdeck.workshop.work, null, { timeout: 30_000 });
    const heard = await page.evaluate(() => document.querySelector('.wk-say').textContent);
    await page.locator('#sheet-work [data-work="help"]').click();
    check('a recording is opened, and what is in it is said', /a hum/.test(heard) && /a noise/.test(heard), heard);
    if (sounds) {
      await page.locator('#sheet-work [data-work="play"]').click();
      await page.waitForFunction(() => window.patchdeck.workshop.place > 0.4, null, { timeout: 30_000 });
      await page.screenshot(`${OUT}/${what}-workshop.png`);
      check('it plays while it is worked on', true, `at ${await page.evaluate(() => window.patchdeck.workshop.place)} s`);
      await page.locator('#sheet-work [data-work="play"]').click();
    }
    await page.evaluate(() => window.patchdeck.workshop.go('save'));
    await page.locator('#sheet-work [data-work="save"]').click();
    await page.waitForFunction(() => !document.querySelector('#sheet-work [data-work="download"]').hidden || /did not work|not enough/.test(document.querySelector('.wk-say').textContent), null, { timeout: 60_000 });
    const saved = await page.evaluate(async () => {
      const { recorder } = window.patchdeck;
      const one = recorder.list[0];
      const file = one && (await recorder.files(one.name))[0];
      const sound = file && (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer()));
      return { said: document.querySelector('.wk-say').textContent, name: one?.name, bytes: file?.size, seconds: sound?.duration, peak: sound && Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(sound.getChannelData(0)[Math.floor((i * sound.length) / 400)]))) };
    });
    check('it is saved as a new recording in Safari’s own storage, and reads back as sound', /my talk/.test(saved.name ?? '') && Math.abs((saved.seconds ?? 0) - 8) < 0.1 && (saved.peak ?? 0) > 0.05, JSON.stringify(saved));
    await shutAll();
  });

  await part('the recorder', async () => {
    if (!sounds) return note('the recorder', 'not tried: no sound here');
    const made = await page.evaluate(async () => {
      const { recorder } = window.patchdeck;
      const before = recorder.list.length;
      await recorder.start('f32');
      await new Promise((r) => setTimeout(r, 3000));
      await recorder.stop();
      for (let i = 0; i < 100 && (recorder.take || recorder.stopping || recorder.list.length === before); i += 1) await new Promise((r) => setTimeout(r, 100));
      const { name, seconds, bytes, state } = recorder.list[0] ?? {};
      return { name, seconds, bytes, state, more: recorder.list.length - before };
    });
    check('three seconds of the desk are recorded', made.more === 1 && made.seconds > 2 && made.bytes > 48000 * 8 * 2 * 0.9, JSON.stringify(made));
  });

  await part('songs', async () => {
    // a drum on every beat at 120 beats a minute, a hat between them
    const beat = wavFile(30, (t) => 0.5 * Math.sin(2 * Math.PI * 60 * t) * Math.exp(-(t % 0.5) * 9) + 0.1 * Math.sin(2 * Math.PI * 6000 * t) * Math.exp(-((t + 0.25) % 0.5) * 40), 22050);
    const added = await page.evaluate(async (data) => {
      const { tracks, analyses } = window.patchdeck;
      const before = tracks.list.size;
      await tracks.add([new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'Test track.wav', { type: 'audio/wav' })]);
      const entry = [...tracks.list.values()].at(-1);
      for (let i = 0; i < 400 && !tracks.list.get(entry.id)?.bpm; i += 1) await new Promise((r) => setTimeout(r, 100));
      const { bpm, seconds, stored } = tracks.list.get(entry.id) ?? {};
      return { more: tracks.list.size - before, state: analyses.state(entry.id), bpm, seconds, kept: !!stored };
    }, beat.toString('base64'));
    check('a song of one’s own is added, and its speed is found', added.more === 1 && [60, 120].some((b) => Math.abs(b - added.bpm) < 0.5), JSON.stringify(added));
  });

  await part('what stays', async () => {
    const was = await page.evaluate(async () => { const { tracks, recorder, book } = window.patchdeck; await new Promise((r) => setTimeout(r, 800)); return { songs: tracks.list.size, takes: recorder.list.length, notes: book.count, errors: window.pdErrors }; });
    check('no script error so far', !was.errors.length, was.errors.join(' | '));
    await page.evaluate(() => navigator.serviceWorker?.ready.then(() => 1));
    await page.reload();
    await ready();
    await sleep(2500);
    const is = await page.evaluate(() => { const { tracks, recorder, book } = window.patchdeck; return { songs: tracks.list.size, takes: recorder.list.length, notes: book.count, worker: !!navigator.serviceWorker?.controller }; });
    check('after a reload the songs, the recordings and the notes are there, and the app keeps itself for no network', is.songs >= was.songs && is.takes === was.takes && is.notes === was.notes && is.worker, JSON.stringify({ was, is }));
  });

  // the whole desk, sheet by sheet: nothing cut, nothing out of reach, no page that scrolls. On a Mac in three sizes of window
  for (const size of phone ? [null] : [[1280, 860], [1000, 620], [760, 900]]) await part(`everything fits${size ? ` at ${size.join(' x ')}` : ''}`, async () => {
    if (size) await page.size(...size);
    await page.goto(`${URL_}?demo`);
    await ready();
    const bad = [];
    let states = 0;
    await everyState(page, async (state) => {
      states += 1;
      const wrong = await fitsNow(page);
      if (wrong.length) { bad.push(`${state}: ${wrong.join('; ')}`); if (bad.length < 12) await page.screenshot(`${OUT}/${what}-fit-${size?.[0] ?? ''}-${states}.png`); }
      else if (/^(songs|pads|workshop, clean|written notes, sheet|settings)$/.test(state)) await page.screenshot(`${OUT}/${what}-${state.replace(/\W+/g, '-')}-${size?.[0] ?? ''}.png`);
    });
    const at = await page.evaluate(() => `${innerWidth} x ${innerHeight}`);
    check(`everything fits in ${states} states at ${at}`, !bad.length, bad.join(' | '));
  });
  await part('no script error (the whole desk)', async () => { const e = await page.evaluate(() => window.pdErrors); check('no script error (the whole desk)', !e.length, e.join(' | ')); });
} finally {
  await page.close();
  const tried = results.filter((r) => r.ok !== null);
  writeFileSync(`${OUT}/${what}.json`, JSON.stringify(results, null, 1));
  console.log(`\n${tried.filter((r) => r.ok).length} of ${tried.length} checks passed on ${what}`);
  process.exitCode = tried.every((r) => r.ok) && tried.length > 8 ? 0 : 1;
}
