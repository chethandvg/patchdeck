// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sound workshop in real browsers, by hand (the part "workshop" of tests/browser/run.mjs): a recording with noise and hum is
// opened from the menu, what was heard in it is said and helped with one key; a piece is cut, music is put under it, Undo; it
// plays without a gap, Before and Now, and a slider that is moved meanwhile is heard; it is saved as a new recording whose sound is
// measured, and goes among the songs. WebKit has no sound on Windows: there nothing is played.
import { loudnessOf } from '@chethandvg/web-audio-kit/loudness.js';
import { wavSource } from '@chethandvg/web-audio-kit/workshop.js';

const RATE = 16000;
/** A WAV file of 16 bits, one channel. @param {number} seconds @param {(t: number) => number} f */
export function wavFile(seconds, f, rate = RATE) {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + 2 * n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + 2 * n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(2 * rate, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(2 * n, 40);
  for (let i = 0; i < n; i += 1) b.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, f(i / rate)))), 44 + 2 * i);
  return b;
}
let seed = 11;
const die = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 2 ** 31 - 1; };
const talks = (t) => (t > 1 && t < 4) || (t > 6 && t < 9);
/** Somebody "speaks" from 1 to 4 and from 6 to 9 s; under it noise and hum. */
const TALK = (t) => (talks(t) ? 0.05 * Math.sin(2 * Math.PI * 300 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)) : 0) + 0.002 * die() + 0.002 * Math.sin(2 * Math.PI * 50 * t) + 0.0015 * Math.sin(2 * Math.PI * 150 * t);

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function workshopRun(name, type, launch, h) {
  const { URL_, check, ready, until, sleep } = h;
  const sounds = name !== 'webkit';
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, acceptDownloads: true, colorScheme: 'dark' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // what is put into the output, and when
  await page.addInitScript(() => {
    window.starts = [];
    if (!globalThis.AudioBufferSourceNode) return;
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, from = 0, ...more) { window.starts.push({ when, from, long: this.buffer?.duration, x: this.buffer?.getChannelData(0) }); return start.call(this, when, from, ...more); };
  });
  const key = (act) => page.locator(`#sheet-work [data-work="${act}"]`);
  const said = () => page.evaluate(() => document.querySelector('.wk-say').textContent);
  const work = () => page.evaluate(() => window.patchdeck.workshop.work);
  const step = (s) => page.locator('#sheet-work [name="step"]').selectOption(s);
  const slide = (n, v) => page.evaluate(([a, b]) => { const el = document.querySelector(`#sheet-work input[name="${a}"]`); el.value = b; el.dispatchEvent(new Event('input', { bubbles: true })); }, [n, String(v)]);
  try {
    await page.goto(URL_);
    await ready(page);
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
    await page.locator('.pd-menu').click();
    await page.locator('#sheet-menu [data-opens="sheet-work"]').click();
    await page.locator('#sheet-work input[type="file"]').setInputFiles({ name: 'my talk.wav', mimeType: 'audio/wav', buffer: wavFile(10, TALK) });
    await until(page, () => window.patchdeck.workshop.work, null, 15000);
    const found = await said();
    await key('help').click();
    const helped = await work();
    check(name, 'a recording is opened, what is in it is said in plain words, and one key does what helps', /^I heard: .*a hum/.test(found) && /a noise/.test(found) && /a soft sound/.test(found) && helped.hum === 50 && helped.clean === 0.5 && helped.loud === 'speech' && (await key('help').isDisabled()), JSON.stringify({ found, helped }));

    // one choice of the workshop leaves the others as they are
    const chosen = () => page.evaluate(() => Object.fromEntries(['heard', 'clean', 'hum', 'loud'].map((n) => [n, document.querySelector(`#sheet-work dj-choice[name="${n}"]`).chosen])));
    await step('clean');
    const were = await chosen();
    await page.locator('#sheet-work dj-choice[name="clean"] [role="radio"]').nth(3).click();
    const are = await chosen();
    check(name, 'how much noise goes is chosen, and what is heard (Before or Now), the hum and the loudness stay chosen', !!were.heard && !!were.hum && !!were.loud && are.clean !== were.clean && (await work()).clean === 0.9 && are.heard === were.heard && are.hum === were.hum && are.loud === were.loud, JSON.stringify({ were, are }));
    await key('undo').click();

    // a finger marks a piece on the picture; it goes, and comes back
    await step('cut');
    const r = await page.evaluate(() => { const b = document.querySelector('.wk-wave').getBoundingClientRect(); return { x: b.left, y: b.top + b.height / 2, w: b.width }; });
    await page.mouse.move(r.x + r.w * 0.42, r.y);
    await page.mouse.down();
    await page.mouse.move(r.x + r.w * 0.58, r.y, { steps: 5 });
    await page.mouse.up();
    const marked = await said();
    await key('out').click();
    const cut = await page.evaluate(() => { const w = window.patchdeck.workshop; return { n: w.work.pieces.length, long: w.work.pieces.reduce((s, p) => s + p.to - p.from, 0), time: document.querySelector('.wk-time').textContent }; });
    await key('undo').click();
    const back = (await work()).pieces.length;
    await key('short').click();
    const short = await said();
    const pieces = (await work()).pieces;
    check(name, 'a piece that was marked with the finger is cut out, and Undo brings it back; long pauses get short with one key', /Marked: 0:04\.\d to 0:05\.\d/.test(marked) && cut.n === 2 && Math.abs(cut.long - 8.4) < 0.15 && / \/ 0:08\./.test(cut.time) && back === 1 && /^The pauses are short now: [\d.]+ s less/.test(short) && pieces.length >= 2, JSON.stringify({ marked, cut, back, short, pieces }));

    // its tone, more even, a room; one Undo takes back a whole slide
    await step('tone');
    for (const v of [1, 2, 4]) await slide('high', v);
    await key('undo').click();
    const slid = (await work()).high;
    await slide('high', 3);
    await step('even');
    await slide('even', 50);
    await step('add');
    await page.evaluate(() => (window.patchdeck.workshop.o.list = () => [{ kind: 'take', id: 'x', name: 'theme' }]));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), (async () => { await page.locator('#sheet-work [name="other"]').selectOption('file'); await key('under').click(); })()]);
    await chooser.setFiles({ name: 'theme.wav', mimeType: 'audio/wav', buffer: wavFile(14, (t) => 0.2 * Math.sin(2 * Math.PI * 1000 * t)) });
    await until(page, () => window.patchdeck.workshop.work.under, null, 15000);
    const under = await said();
    check(name, 'tone, evenness, and music under it; one Undo takes back a whole move of a slider', slid === 0 && /theme plays under it now/.test(under), JSON.stringify({ slid, under }));

    if (sounds) {
      await page.evaluate(() => (window.starts.length = 0));
      await key('play').click();
      await until(page, () => window.starts.length >= 4, null, 20000);
      await sleep(700);
      const t0 = await page.evaluate(() => window.patchdeck.workshop.place);
      const starts = await page.evaluate(() => window.starts.filter((s) => s.long > 1).map(({ x, ...s }) => ({ ...s, rms: Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length) })));
      const [b0, a0, b1, a1] = starts;
      check(name, 'it plays without a gap, as it was and as it is now side by side', Math.abs(b0.when - a0.when) < 1e-9 && Math.abs(a1.when - (a0.when + a0.long - a0.from)) < 1e-6 && Math.abs(b1.when - a1.when) < 1e-9 && a0.rms > 2 * b0.rms && t0 > 0.3, JSON.stringify({ starts: starts.slice(0, 4), t0 }));
      const n = starts.length;
      await step('tone');
      await slide('low', -6);
      await until(page, (k) => window.starts.filter((s) => s.long > 1).length > k, n, 20000);
      const on = await page.evaluate(() => ({ playing: window.patchdeck.workshop.playing, place: window.patchdeck.workshop.place }));
      await key('play').click();
      const off = await page.evaluate(() => window.patchdeck.workshop.playing);
      check(name, 'a slider that is moved while it plays is heard, and it goes on where it was', on.playing && on.place > t0 - 0.2 && !off, JSON.stringify({ on, t0, off }));
    }

    await step('save');
    await page.locator('#sheet-work [name="title"]').fill('My talk / final');
    await key('save').click();
    await until(page, () => !document.querySelector('#sheet-work [data-work="download"]').hidden, null, 30000);
    const saved = await said();
    const [down] = await Promise.all([page.waitForEvent('download'), key('download').click()]);
    const bytes = await (await import('node:fs/promises')).readFile(await down.path());
    const src = wavSource({ size: bytes.length, read: (to, at) => to.set(bytes.subarray(at, at + to.length)) });
    const sound = src.read(0, src.frames);
    const { loudness, truePeak } = loudnessOf(sound, src.rate);
    const listed = await page.evaluate(() => window.patchdeck.rig.recorder.list.map((x) => ({ name: x.name, format: x.format, seconds: x.seconds, bytes: x.bytes })));
    const heard = loudness + (sound.length === 1 ? 3.01 : 0);
    check(name, 'it is saved as a new recording, as loud as speech should be, with its name; the file is whole', /My talk final/.test(saved) && down.suggestedFilename() === 'My talk final.wav' && Math.abs(heard + 16) < 0.4 && truePeak < 0.9 && bytes.includes(Buffer.from('My talk / final')) && (listed.length === 0 || (listed[0].name === 'My talk final' && listed[0].bytes === bytes.length)), JSON.stringify({ saved, file: down.suggestedFilename(), heard, truePeak, listed }));
    // the noise is down, and the music makes room: between the words it is there, under them it is not
    const song = await page.evaluate(() => window.patchdeck.tracks.list.size);
    await key('song').click();
    const told = await until(page, (n) => window.patchdeck.tracks.list.size > n && /is in your songs/.test(document.querySelector('.wk-say').textContent), song, 15000).then(() => true, () => false);
    check(name, 'it goes among the songs with one key, and says so', told, await said());
    await page.locator('#sheet-work [data-work="other"]').click();
    const again = await page.evaluate(() => ({ keys: [...document.querySelectorAll('.wk-list .pd-key')].length, left: !!window.patchdeck.workshop.work, wait: navigator.storage.getDirectory ? null : '' }));
    check(name, 'another sound can be chosen after it', !again.left, JSON.stringify(again));
    check(name, 'no script error (workshop)', !errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}
