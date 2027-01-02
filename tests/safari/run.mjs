// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Patchdeck in a real Safari, on a Mac or on a simulated iPhone (.github/workflows/safari.yml runs both on GitHub's Macs). The page is
// the live site unless PATCHDECK_URL says another one. It looks at what the three browsers of tests/browser cannot know: Safari's own
// sound, storage, files and letters. Everything happens on that Mac; nobody else is called, and no event is begun.
//   node tests/safari/run.mjs mac | iphone ["iPhone 17 Pro"]
//   WEBDRIVER=path/to/chromedriver CHROME=path/to/chrome node tests/safari/run.mjs mac      the script itself, tried in another browser
// Every check says what it saw. What only tells how the machine is (has it a sound output?) is a note, not a failure.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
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
    await shot(`broken-${results.length}`).catch(() => {});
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
/** The page as the browser gives it, and the screen as it is, with the browser's own bars. */
const shot = async (name) => {
  await page.screenshot(`${OUT}/${what}-${name}.png`);
  if (WEBDRIVER || (phone && !/^(first|plays|workshop|field|broken)/.test(name))) return; // a simulated phone takes long over one
  const file = `${OUT}/${what}-${name}-screen.png`;
  try {
    await promisify(execFile)(...(phone ? ['xcrun', ['simctl', 'io', 'booted', 'screenshot', file]] : ['screencapture', ['-x', file]]), { timeout: 60_000 });
  } catch (err) {
    console.log(`no picture of the screen: ${String(err).slice(0, 120)}`);
  }
};
/**
 * A tap as a person's. A simulated phone on a slow machine may hold it so long that it is no tap any more, so what the page was given is
 * looked at, and another way is tried: the driver's own press, then a finger's. What was needed is said. @param {string} css
 */
const ways = {};
let sounds = false, canvases = true;
const tap = async (css) => {
  await page.presses();
  for (const way of ['press', 'finger', 'finger again']) {
    if (way === 'press') await page.locator(css).click();
    else {
      const at = await page.evaluate((c) => { const r = document.querySelector(c).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, css);
      await page.drag([at], kind);
    }
    await sleep(phone ? 1200 : 150);
    const got = await page.presses();
    ways[way] = (ways[way] ?? 0) + 1;
    if (got.some((x) => x.startsWith('click'))) return;
    note(`a tap on ${css} (${way}) was no click`, got.join(', ') || 'nothing came');
  }
  // the sound needs a person's tap, which came through before this; the rest is asked of the page itself, and said
  if (!sounds) throw new Error(`no tap came through on ${css}`);
  ways.script = (ways.script ?? 0) + 1;
  await page.evaluate((c) => document.querySelector(c).click(), css);
};
const shutAll = () => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].reverse().forEach((d) => d.close()));
const loud = () => { const s = window.patchdeck.sound; const b = s?.made.get('master')?.blocks[0]; return b !== undefined ? (s.engine.reading(b)?.rms ?? 0) : 0; };
const kind = phone ? 'touch' : 'mouse';

try {
  note('the browser', JSON.stringify({ name: page.got.browserName, version: page.got.browserVersion, platform: page.got.platformName, device: page.got['safari:deviceName'] }));
  if (!phone) await page.size(1280, 860);

  await part('a canvas of a plain page', async () => {
    await page.goto(`data:text/html,${encodeURIComponent('<!doctype html><style>canvas{border:2px solid;margin:8px}</style><canvas id="a" width="120" height="120"></canvas><canvas id="b" width="120" height="120"></canvas><script>for (const [id, o] of [["a", {}], ["b", { willReadFrequently: true }]]) { const c = document.getElementById(id).getContext("2d", o); c.fillStyle = "red"; c.fillRect(20, 20, 80, 80); }</' + 'script>')}`);
    await sleep(1000);
    note('a canvas of a plain page', `see ${what}-canvas.png: two red squares where this machine shows a canvas`);
    canvases = await page.evaluate(() => { try { return document.getElementById('a').getContext('2d').getImageData(50, 50, 1, 1).data[0] > 200; } catch { return false; } });
    await shot('canvas');
  });

  // the files come from the network here, for the first time. The driver may be too slow to be early: then that is only said
  await part('a tap before the app is there', async () => {
    await page.evaluate((url) => void setTimeout(() => (location.href = url)), URL_);
    for (let i = 0; i < 100; i += 1) if (await page.evaluate(() => !!document.getElementById('first-play') && !!window.pdEarly).catch(() => false)) break; else await sleep(50);
    const early = await page.evaluate(() => !window.patchdeck?.ready);
    await page.locator('#first-play').click();
    const key = await page.evaluate(() => window.pdEarly.key);
    if (!early || !key) return note('a tap before the app is there', `not tried: the app was there first (${early}, ${key || 'no key kept'})`);
    await page.waitForFunction(() => window.patchdeck?.sound?.ctx.state === 'running' && window.patchdeck.rig.get('deck:A')?.deck?.playing, null, { timeout: 60_000 });
    check('a tap on Play before the app is there starts the music', true, key);
  });

  await part('the page opens', async () => {
    await page.goto(URL_);
    await ready();
    const at = await page.evaluate(() => ({ agent: navigator.userAgent, size: [innerWidth, innerHeight], first: document.getElementById('first').checkVisibility(), caps: window.patchdeck.caps }));
    check('the page opens with its first screen', at.first, `${at.size.join(' x ')}; ${at.agent}`);
    note('what the app found this browser to have', JSON.stringify(at.caps));
    await shot('first');
  });

  await part('one tap is music', async () => {
    await tap('#first-play');
    await page.waitForFunction(() => window.patchdeck.sound && window.patchdeck.rig.get('deck:A')?.deck?.playing, null, { timeout: 40_000 });
    const a = await page.evaluate(() => { const { ctx, engine } = window.patchdeck.sound; return { state: ctx.state, time: ctx.currentTime, rate: ctx.sampleRate, late: [ctx.baseLatency, ctx.outputLatency], frame: engine.frame }; });
    await sleep(2500);
    const b = await page.evaluate(() => window.patchdeck.sound.ctx.currentTime);
    sounds = a.state === 'running' && b > a.time + 1;
    note('the sound of this machine', JSON.stringify({ ...a, after: b }));
    check('one tap starts the sound, and its clock runs', sounds, `${a.state}, ${a.time} s, then ${b} s`);
    await page.waitForFunction(`() => (${loud})() > 0.003`, null, { timeout: 15_000 });
    check('the song is heard in the engine', true, String(await page.evaluate(`(${loud})()`)));
    await shot('plays');
    note('pictures in a second while it plays', await page.evaluate(() => new Promise((done) => { let n = 0; const from = performance.now(); const next = (now) => (now - from > 3000 ? done(Math.round(n / ((now - from) / 1000))) : ((n += 1), requestAnimationFrame(next))); requestAnimationFrame(next); })));
  });

  await part('the waves of the songs', async () => {
    if (!canvases) return note('the waves of the songs', 'not looked at: this machine draws no canvas, not even on a plain page');
    // the pixels the page drew, and a picture of a plain page with a canvas, which says whether this machine shows a canvas at all
    const drawn = await page.evaluate(() => [...document.querySelectorAll('#desk [data-part="songs"] canvas')].filter((c) => c.checkVisibility() && c.width).map((c) => { const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] > 20; return Math.round((n / (data.length / 4)) * 100); }));
    check('the waves of both songs are drawn', drawn.length >= 2 && drawn.every((x) => x > 1), `share of each picture that is drawn, in %: ${drawn.join(', ')}`);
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
      window.patchdeck.notes.keep();
    });
    await page.waitForSelector('.nt-page svg .abcjs-note', { timeout: 20_000 });
    check('sheet music is drawn', true, `${await page.evaluate(() => document.querySelectorAll('.nt-page svg .abcjs-note').length)} notes in sight`);
    await shot('sheet');
    await page.evaluate(() => { const n = window.patchdeck.notes; n.view.value = 'simple'; n.show(); });
    await tap('#sheet-notes button[name="change"]');
    const box = (i) => page.evaluate((k) => { const el = document.querySelector(`.nt-note[data-n="${k}"]`); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, Number(document.querySelector('.nt-cell').getAttribute('height'))]; }, i);
    const [x, y] = await box(1);
    await page.drag([[x, y]], kind);
    await sleep(200);
    const said = await page.evaluate(() => document.querySelector('.nt-said').textContent);
    const [x2, y2, row] = await box(1);
    await page.drag([[x2 - 2, y2], [x2 - 2, y2 - row / 2], [x2 - 2, y2 - row]], kind);
    await sleep(200);
    const drawn = await page.evaluate(() => Math.round(69 + 12 * Math.log2(window.patchdeck.book.piece.parts[0].notes[1].hz / 440)));
    await shot('edit');
    await tap('.nt-row5:not([hidden]) [data-change="undo"]');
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
    await tap('#sheet-work [data-work="help"]');
    check('a recording is opened, and what is in it is said', /a hum/.test(heard) && /a noise/.test(heard), heard);
    if (sounds) {
      await tap('#sheet-work [data-work="play"]');
      await page.waitForFunction(() => window.patchdeck.workshop.place > 0.4, null, { timeout: 30_000 });
      await shot('workshop');
      check('it plays while it is worked on', true, `at ${await page.evaluate(() => window.patchdeck.workshop.place)} s`);
      await tap('#sheet-work [data-work="play"]');
    }
    await page.evaluate(() => window.patchdeck.workshop.go('save'));
    await tap('#sheet-work [data-work="save"]');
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
    // how far the app is with keeping itself: a first visit on a slow machine takes its time, and what is missing is said
    note('the app keeps itself', JSON.stringify(await page.evaluate(async () => {
      const from = Date.now();
      let reg;
      do {
        reg = await navigator.serviceWorker?.getRegistration();
        if (reg?.active) break;
        await new Promise((r) => setTimeout(r, 500));
      } while (Date.now() - from < 75_000);
      const held = [];
      for (const name of await caches.keys()) held.push(`${name}: ${(await (await caches.open(name)).keys()).length} files`);
      return { seconds: (Date.now() - from) / 1000, states: ['installing', 'waiting', 'active'].filter((k) => reg?.[k]).map((k) => `${k}: ${reg[k].state}`), held };
    })));
    await page.reload();
    await ready();
    await sleep(2500);
    const is = await page.evaluate(() => { const { tracks, recorder, book } = window.patchdeck; return { songs: tracks.list.size, takes: recorder.list.length, notes: book.count, worker: !!navigator.serviceWorker?.controller }; });
    check('after a reload the songs, the recordings and the notes are there, and the app keeps itself for no network', is.songs >= was.songs && is.takes === was.takes && is.notes === was.notes && is.worker, JSON.stringify({ was, is }));
  });

  // the whole desk, sheet by sheet: nothing cut, nothing out of reach, no page that scrolls. On a Mac in three sizes of window.
  // cure.css, where there is one, holds what is changed in the app since the page was put online: with it the page is looked at again
  const CURE = new URL('cure.css', import.meta.url);
  const cure = existsSync(CURE) ? readFileSync(CURE, 'utf8') : '';
  const sizes = phone ? [null] : [[1280, 860], [1000, 620], [760, 900]];
  for (const [size, with_] of [...(cure ? sizes.slice(0, 1).map((x) => [x, '']) : []), ...sizes.map((x) => [x, cure])]) await part(`everything fits${size ? ` at ${size.join(' x ')}` : ''}${with_ && ', cured'}`, async () => {
    if (size) await page.size(...size);
    await page.goto(`${URL_}?demo`);
    await ready();
    if (with_) await page.evaluate((css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }, with_);
    const bad = [];
    let states = 0;
    const tag = `${size?.[0] ?? 'all'}${with_ && '-cured'}`;
    await everyState(page, async (state) => {
      states += 1;
      const wrong = await fitsNow(page);
      const name = state.replace(/\W+/g, '-');
      if (wrong.length) { bad.push(`${state}: ${wrong.join('; ')}`); if (bad.length < (with_ ? 12 : 4)) await shot(`${tag}-${name}`); }
      else if (/^(songs|pads|desk|workshop, clean|written notes, sheet|settings|instrument, its sheet 1)$/.test(state)) await shot(`${tag}-${name}`);
      if (state === 'desk') note(`the cards at ${tag}`, await page.evaluate(() => [...document.querySelectorAll('#sheet-desk .pd-cap')].filter((k) => k.querySelector('small')).map((k) => { const r = k.getBoundingClientRect(), f = k.firstElementChild, g = document.createRange(); g.selectNodeContents(f); const x = g.getBoundingClientRect(); return `${f.firstChild.textContent.slice(0, 9)} key ${r.width.toFixed(1)}x${r.height.toFixed(1)} face ${f.getBoundingClientRect().height.toFixed(1)} words ${(x.top - r.top).toFixed(1)}..${(r.bottom - x.bottom).toFixed(1)} small ${f.querySelector('small').getBoundingClientRect().height.toFixed(1)}`; }).join('; ')));
    });
    const at = await page.evaluate(() => `${innerWidth} x ${innerHeight}`);
    const name = `everything fits in ${states} states at ${at}${with_ && ', cured'}`;
    if (cure && !with_) note(`${name}: what is online has`, bad.join(' | ') || 'no fault');
    else check(name, !bad.length, bad.join(' | '));
  });
  // iOS enlarges a page to a field with small letters, and then it has to be pinched back. Only a phone does that
  if (phone) await part('a field does not enlarge the page', async () => {
    await page.evaluate(() => { const s = document.getElementById('sheet-work'); s.dispatchEvent(new CustomEvent('pd-opens')); s.showModal(); });
    await page.locator('#sheet-work input[type="file"]').setInputFiles({ name: 'short.wav', mimeType: 'audio/wav', buffer: wavFile(2, (t) => 0.1 * Math.sin(2000 * t)) });
    await page.waitForFunction(() => window.patchdeck.workshop.work, null, { timeout: 30_000 });
    await page.evaluate(() => window.patchdeck.workshop.go('save'));
    const big = [];
    for (const css of ['#sheet-work input[type="text"], #sheet-work input:not([type])', '#sheet-work select[name="step"]']) {
      await page.locator(css).click();
      await sleep(2500);
      big.push([css, await page.evaluate((c) => [getComputedStyle(document.querySelector(c)).fontSize, document.activeElement?.localName, visualViewport.scale], css)]);
      await shot(`field-${big.length}`);
      await page.evaluate(() => document.activeElement?.blur());
      await sleep(500);
    }
    check('a field does not enlarge the page', big.every(([, x]) => x[2] < 1.01), JSON.stringify(big));
  });
  await part('no script error (the whole desk)', async () => { const e = await page.evaluate(() => window.pdErrors); check('no script error (the whole desk)', !e.length, e.join(' | ')); });
} finally {
  note('the taps that were needed', JSON.stringify(ways));
  await page.close();
  const tried = results.filter((r) => r.ok !== null);
  writeFileSync(`${OUT}/${what}.json`, JSON.stringify(results, null, 1));
  console.log(`\n${tried.filter((r) => r.ok).length} of ${tried.length} checks passed on ${what}`);
  process.exitCode = tried.every((r) => r.ok) && tried.length > 8 ? 0 : 1;
}
