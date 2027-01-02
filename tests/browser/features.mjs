// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The parts of the desk that need something only a real browser has (parts of tests/browser/run.mjs). What they compute is proven in
// Node on the same engine (tests/unit); here each is used as a person uses it, by its keys, and what comes of it is looked at:
//   recorder    a take of two songs in each format, a marker in it; the file comes down, is as long as it says and has the music in
//               it; the exact one is what the speakers got, sample for sample; the list of what was played names both songs
//   share       a desk as a file, as a link and as a code read from a picture: opened elsewhere it is asked about, then it is the same
//               desk; what stands after the # never reaches the server; a colour of one's own by link
//   inputs      the microphone and another player (the browser's own stand-ins): nothing is asked before Open; the music dips behind
//               the voice; closed, the browser's capture has ended; another tab's sound, with a stand-in for the browser's dialog
//   controller  a MIDI controller's stand-in: a slider of the page picked and joined to a knob by moving it, a key to Play; kept after
//               a reload; taken away and plugged in again; out as a file
//   parts       the loops over the music; two songs of unlike loudness made alike; a sound placed around the listener and heard there; a
//               sound of one's own on a pad; a recorded instrument, also without a network; the light show, on a second screen too
//   theme       a colour of one's own made, worn, kept after a reload, and the calm way from one to the next
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MASTER_OUTPUT } from '@chethandvg/web-audio-kit/host.js';
import jsQR from 'jsqr';
import { toText } from '../../src/share.js';
import { standIn } from '../stand-in-midi.mjs';
import { compareTake, downloadTake, endCapture, readCapture, startCapture } from './compare.mjs';
import { fitsNow } from './fit.mjs';

const OUT = fileURLToPath(new URL('../results/takes', import.meta.url));

/** A page of each part: its errors are kept, and a part that stops says where the page stood. */
async function pageFor(name, type, launch, h, { context = {}, script, arg } = {}) {
  const browser = await type.launch(launch);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', acceptDownloads: true, ...context });
  if (script) await ctx.addInitScript(script, arg);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push((e.stack ?? e.message).split('\n').slice(0, 4).join(' < ')));
  const say = (what, ok, detail = '') => h.check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  return { browser, ctx, page, errors, say };
}
/** Two analysed songs of known tempo on A and B, both playing. */
async function playing(page, h, songs = [h.MATCH[0].name, h.MATCH[1].name]) {
  await h.addFiles(page, songs);
  for (const s of songs) await h.analysed(page, s);
  const two = await page.evaluate(() => window.patchdeck.rig.modules.has('deck:B')); // another player may stand in a song's place
  await h.onto(page, two ? { A: songs[0], B: songs[1] } : { A: songs[0] });
  const decks = ['deck:A', ...(two ? ['deck:B'] : [])];
  await page.evaluate((all) => { all.forEach((d) => window.patchdeck.rig.get(d).play(true)); if (window.patchdeck.rig.modules.has('cross')) window.patchdeck.rig.set('cross', 'value', 0.5); }, decks);
  await h.until(page, (all) => all.every((d) => window.patchdeck.rig.get(d).deck.playing), decks);
}
const add = (page, ...kinds) => page.evaluate((all) => all.forEach((k) => window.patchdeck.deskSheet.add(k)), kinds);
const key = async (page, h, module, part) => (await h.reach(page, module, part)).locator('button').first().click();
/** The engine refused nothing of what it was told. */
const refused = (page) => page.evaluate(() => ({ refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected, problem: String(window.patchdeck.sound.problem?.message ?? '') }));
const clean = (r) => !r.refused && !r.rejected && !r.problem;

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function recorderRun(name, type, launch, h) {
  const { open, until, sleep, shut } = h;
  const { browser, page, errors, say } = await pageFor(name, type, launch, h);
  try {
    await open(page, 5);
    await add(page, 'recorder');
    await playing(page, h);
    await startCapture(page);
    for (const format of ['f32', 's16', 'small']) {
      const choice = await h.reach(page, 'recorder', 'format');
      const offered = await choice.evaluate((c, f) => c.options.some(([v]) => v === f), format);
      if (!offered) { say(`this browser records no "${format}", and says so by leaving it out`, format === 'small'); continue; }
      await choice.evaluate((c, f) => c.group.children[c.options.findIndex(([v]) => v === f)].click(), format);
      await shut(page);
      await key(page, h, 'recorder', 'record');
      await until(page, () => !!window.patchdeck.recorder.take, null, 15000);
      const take = await page.evaluate(() => { const t = window.patchdeck.recorder.take; return { name: t.name, first: t.first, seed: t.seed }; });
      await until(page, () => window.patchdeck.recorder.seconds >= 2, null, 15000);
      await key(page, h, 'recorder', 'marker');
      const marked = await page.evaluate(() => window.patchdeck.recorder.markers.length);
      await until(page, () => window.patchdeck.recorder.seconds >= 4, null, 15000);
      await key(page, h, 'recorder', 'record');
      await until(page, () => !window.patchdeck.recorder.take && !window.patchdeck.recorder.stopping, null, 20000);
      await page.evaluate(() => { document.querySelector('[module="recorder"] [data-opens="taken"]').click(); });
      const row = await page.evaluate((n) => [...document.querySelectorAll('[module="recorder"] [name="takes"] li')].find((li) => li.textContent.includes(n))?.textContent ?? '', take.name);
      const path = await downloadTake(page, until, take.name, `${OUT}/${name}-`);
      const list = JSON.parse(readFileSync(await downloadTake(page, until, take.name, `${OUT}/${name}-`, true), 'utf8'));
      const bytes = readFileSync(path);
      const facts = await page.evaluate(async (b64) => {
        const buffer = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
        const x = buffer.getChannelData(0);
        let sum = 0;
        for (const v of x) sum += v * v;
        return { seconds: buffer.duration, rms: Math.sqrt(sum / x.length) };
      }, bytes.toString('base64'));
      const songs = JSON.stringify(list);
      say(`a take (${format}) comes down as a file with the music in it, as long as it ran, and its list names both songs and the marker`, facts.seconds > 3.5 && facts.seconds < 7 && facts.rms > 0.005 && marked === 1 && h.MATCH.slice(0, 2).every((m) => songs.includes(m.name.replace('.wav', ''))) && row.length > 20, { ...facts, bytes: bytes.length, marked, row: row.slice(0, 80) });
      await shut(page);
      if (format === 'f32') {
        const capture = `${OUT}/${name}-capture.bin`;
        await endCapture(page, capture);
        const same = await compareTake({ wav: path, capture: readCapture(capture), firstFrame: take.first });
        say('the exact take is what the speakers got, sample for sample', same.differ === 0 && same.compared > 100000 && same.headerOk, same);
      }
    }
    say('the engine refused nothing (recorder)', clean(await refused(page)), await refused(page));
    say('no script error (recorder)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function shareRun(name, type, launch, h) {
  const { open, ready, until, URL_ } = h;
  const sound = name !== 'webkit';
  const { browser, ctx, page, errors, say } = await pageFor(name, type, launch, h);
  const asked = [];
  ctx.on('request', (r) => asked.push(r.url()));
  const DESK = () => window.patchdeck.rig.current();
  const openSheet = (p) => p.evaluate(() => { const d = document.getElementById('sheet-share'); if (!d.open) (d.dispatchEvent(new CustomEvent('pd-opens')), d.showModal()); });
  const part = (p, n) => p.locator(`pd-share [name="${n}"]`).first();
  const yes = async (p) => { await until(p, () => document.querySelector('pd-share dialog[name="ask"]').open, null, 15000); await p.locator('pd-share dialog[name="ask"] [name="yes"]').click(); await until(p, () => !document.querySelector('pd-share dialog[name="ask"]').open); };
  const other = async (address) => {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 664 } })).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(address);
    await ready(p);
    return p;
  };
  const bare = (d) => JSON.stringify({ ...d, name: '' });
  try {
    await open(page, 0, { sound });
    await add(page, 'looper', 'synth');
    await page.evaluate(() => { window.patchdeck.rig.set('cross', 'curve', 'sharp'); window.patchdeck.rig.set('ch:A', 'level', 0.5); });
    await openSheet(page);
    await part(page, 'name').fill('Ours');
    const [file] = await Promise.all([page.waitForEvent('download'), part(page, 'save').click()]);
    const text = readFileSync(await file.path(), 'utf8');
    const want = await page.evaluate(DESK);
    // elsewhere: asked about first, then the same desk
    const there = await other(URL_);
    await there.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
    const first = bare(await there.evaluate(DESK));
    await openSheet(there);
    await part(there, 'file').setInputFiles({ name: 'ours.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await until(there, () => document.querySelector('pd-share dialog[name="ask"]').open, null, 15000);
    const during = bare(await there.evaluate(DESK));
    await yes(there);
    const got = await there.evaluate(() => ({ parts: window.patchdeck.frame.parts.join(), curve: window.patchdeck.rig.get('cross').controls.curve, level: window.patchdeck.rig.get('ch:A').controls.level, name: window.patchdeck.rig.setup.name }));
    say('a desk saved as a file is asked about elsewhere, and then it is the same desk', /^patchdeck-.+\.json$/.test(file.suggestedFilename()) && during === first && got.parts === (await page.evaluate(() => window.patchdeck.frame.parts.join())) && got.curve === 'sharp' && got.level === 0.5, got);
    // as a link
    await part(page, 'link').click();
    await until(page, () => document.querySelector('pd-share [name="href"]').value.length > 20);
    const href = await part(page, 'href').inputValue();
    const byLink = await other(href);
    const shown = await byLink.evaluate(() => ({ open: document.querySelector('pd-share dialog[name="ask"]').open, hash: location.hash, words: document.querySelector('pd-share dialog[name="ask"]').innerText.slice(0, 120) })).catch(() => null);
    await yes(byLink);
    say('the link opens the same desk after a yes, and is taken off the address at once', shown?.hash === '' && (await byLink.evaluate(() => window.patchdeck.frame.parts.includes('looper'))) && !(await byLink.evaluate(() => document.getElementById('first').checkVisibility() && document.getElementById('frame').inert === false)), shown);
    // as a code: read here, and as a picture there
    await part(page, 'qr').click();
    await until(page, () => !document.querySelector('pd-share [name="coded"]').hidden, null, 15000);
    const code = await page.evaluate(() => { const c = document.querySelector('pd-share canvas[name="code"]'); return { data: Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), w: c.width, h: c.height }; });
    const read = jsQR(Uint8ClampedArray.from(code.data), code.w, code.h);
    const [picture] = await Promise.all([page.waitForEvent('download'), part(page, 'picture').click()]);
    const byPicture = await other(URL_);
    await byPicture.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
    await openSheet(byPicture);
    await part(byPicture, 'file').setInputFiles({ name: 'code.png', mimeType: 'image/png', buffer: readFileSync(await picture.path()) });
    await yes(byPicture);
    say('the code reads back as the link, and its picture opens the same desk', !!read && href.endsWith(new TextDecoder().decode(Uint8Array.from(read.binaryData)).split('#')[1]) && (await byPicture.evaluate(() => window.patchdeck.frame.parts.includes('looper'))));
    for (const p of [page, byPicture]) { await openSheet(p); const wrong = await fitsNow(p); say(`the sheet of sharing fits (${p === page ? 'a computer' : 'a phone'})`, !wrong.length, wrong.join(' | ')); }
    // what is no desk of ours is refused in words
    await part(byPicture, 'file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await until(byPicture, () => document.querySelector('pd-share [name="msg"]').textContent.length > 20);
    say('a file that is none is refused in words', !(await byPicture.evaluate(() => document.querySelector('pd-share dialog[name="ask"]').open)), await part(byPicture, 'msg').textContent());
    say('what stands after the # of a link reached no server', !asked.some((u) => u.includes('setup.')) && asked.every((u) => u.startsWith(URL_) || /^(data|blob):/.test(u)), asked.filter((u) => !u.startsWith(URL_)).slice(0, 3).join(' '));
    say('the file reads back as the app writes it', toText(JSON.parse(text)) === text && JSON.parse(text).name === 'Ours' && !!want, text.slice(0, 80));
    say('no script error (share)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}

/** An init script: what the page asks of the browser's inputs; a stand-in for the dialog that shares a tab. */
const INPUTS = () => {
  const w = window;
  w.asks = { mic: [], tab: 0, tracks: [] };
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return;
  const real = media.getUserMedia.bind(media);
  media.getUserMedia = async (c) => {
    w.asks.mic.push(JSON.parse(JSON.stringify(c)));
    const s = await real(c);
    w.asks.tracks.push(...s.getTracks());
    return s;
  };
  media.getDisplayMedia = async () => {
    w.asks.tab += 1;
    const stream = document.createElement('canvas').captureStream(1);
    stream.getVideoTracks()[0].getSettings = () => ({ displaySurface: 'browser' });
    const ctx = new AudioContext();
    const out = ctx.createMediaStreamDestination();
    const tone = new OscillatorNode(ctx, { frequency: 700 });
    tone.connect(new GainNode(ctx, { gain: 0.3 })).connect(out);
    tone.start();
    const [sound] = out.stream.getAudioTracks();
    sound.getSettings = () => ({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, suppressLocalAudioPlayback: true });
    stream.addTrack(sound);
    w.asks.tracks.push(...stream.getTracks());
    return stream;
  };
};
/** The level of a module's last block, the largest over `ms`. */
const loudest = (page, id, ms = 600) => page.evaluate(async ([m, t]) => {
  const s = window.patchdeck.sound;
  const end = performance.now() + t;
  let most = 0;
  while (performance.now() < end) {
    most = Math.max(most, s.engine.reading(s.made.get(m).blocks.at(-1))?.rms ?? 0);
    await new Promise((r) => setTimeout(r, 20));
  }
  return most;
}, [id, ms]);

/**
 * How loud the whole music was over the next `ms`, every sample of both channels (at most 0.6 s). The level of single blocks
 * (loudest) goes up and down by a decibel with where in its wave each of them stands: too coarse to tell two notes apart.
 */
const strength = (page, ms = 500) => page.evaluate(async ([out, t]) => {
  const { engine, ctx } = window.patchdeck.sound;
  window.strength ??= (() => {
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    const mute = new GainNode(ctx, { gain: 0 });
    engine.node.connect(split, out);
    mute.connect(ctx.destination);
    return [0, 1].map((c) => { const look = new AnalyserNode(ctx, { fftSize: 32768 }); split.connect(look, c).connect(mute); return look; });
  })();
  await new Promise((done) => setTimeout(done, t));
  const n = Math.round((t / 1000) * ctx.sampleRate);
  let sum = 0;
  for (const look of window.strength) { const x = new Float32Array(look.fftSize); look.getFloatTimeDomainData(x); for (const v of x.subarray(-n)) sum += v * v; }
  return Math.sqrt(sum / (2 * n));
}, [MASTER_OUTPUT, ms]);

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function inputsRun(name, type, launch, h) {
  const { open, until, soon, sleep, shut } = h;
  const fake = name === 'chromium' ? { args: [...(launch.args ?? []), '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } : { firefoxUserPrefs: { ...launch.firefoxUserPrefs, 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } };
  const { browser, page, errors, say } = await pageFor(name, type, { ...launch, ...fake }, h, { script: INPUTS });
  try {
    await open(page, 1);
    await add(page, 'mic', 'line');
    await playing(page, h);
    const live = () => page.evaluate(() => ({ asks: window.asks.mic.length, live: window.asks.tracks.filter((t) => t.readyState === 'live').length, mic: window.patchdeck.rig.get('mic').live.state }));
    const before = await live();
    const quiet = await loudest(page, 'master');
    await key(page, h, 'mic', 'open');
    await until(page, () => window.patchdeck.rig.get('mic').live.state === 'open', null, 15000);
    const opened = await live();
    await page.waitForTimeout(300);
    const meter = await soon(page, () => document.querySelector('[module="mic"] dj-meter') && window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get('mic').blocks[0]).rms > 1e-4, null, 5000).then(() => true, () => false);
    say('nothing asks for the microphone before Open; then it is open, and its level is seen', before.asks === 0 && before.live === 0 && opened.asks === 1 && opened.live === 1 && meter, { before, opened });
    const talk = async (on) => { await page.evaluate((x) => window.patchdeck.rig.get('mic').controls.talk === x || document.querySelector('[module="mic"] dj-button[name="talk"] button').click(), on); await sleep(1400); };
    const gain = () => page.evaluate(() => { const s = window.patchdeck.sound; const r = s.engine.reading(s.made.get('mic').blocks[0]); return r.duck ?? r.gain ?? r.dip ?? null; });
    await h.reach(page, 'mic', 'talk');
    await talk(true);
    const dipped = [await gain(), await page.evaluate(() => window.patchdeck.rig.get('mic').controls.talk)];
    await talk(false);
    const back = await gain();
    say('Talk lets the voice out and the music dips behind it, then comes back', dipped[1] === true && (dipped[0] === null || dipped[0] < 0.9) && (back === null || back > dipped[0]), { dipped, back, quiet });
    await page.evaluate(() => window.patchdeck.rig.get('mic').live.state === 'open' && document.querySelector('[module="mic"] [name="shut"]').click());
    await until(page, () => window.patchdeck.rig.get('mic').live.state === 'closed');
    await soon(page, () => window.asks.tracks.every((t) => t.readyState === 'ended'), null, 3000).catch(() => {});
    say('closed, the browser’s capture has ended', (await live()).live === 0, await live());
    // another player, where the desk took one
    const line = await page.evaluate(() => [...window.patchdeck.rig.modules.keys()].find((k) => k.startsWith('line:')) ?? '');
    if (line) {
      await key(page, h, line, 'open');
      await until(page, (id) => window.patchdeck.rig.get(id).live.state === 'open', line, 15000);
      const asks = await page.evaluate(() => window.asks.mic.at(-1).audio);
      const silent = await loudest(page, line, 300);
      await key(page, h, line, 'hear');
      await sleep(300);
      const heard = await page.evaluate((id) => window.patchdeck.rig.get(id).controls.hear, line);
      say('another player is asked for without the voice’s processing, and is heard once Hear is on', asks.echoCancellation !== true && asks.noiseSuppression !== true && heard === true, { asks, silent });
      await key(page, h, line, 'open');
    } else say('this desk takes another player beside the two songs', false);
    await shut(page);
    // another tab's sound
    const tabs = await page.evaluate(() => window.patchdeck.caps.tabSound);
    if (tabs) {
      await open(page, 1);
      await add(page, 'tab');
      const tab = await page.evaluate(() => [...window.patchdeck.rig.modules.keys()].find((k) => k.startsWith('tab:')) ?? '');
      await key(page, h, tab, 'open');
      await until(page, (id) => window.patchdeck.rig.get(id).live.state === 'open', tab, 15000);
      const shared = await page.evaluate(() => ({ asked: window.asks.tab, picture: window.asks.tracks.filter((t) => t.kind === 'video' && t.readyState === 'live').length }));
      await key(page, h, tab, 'hear');
      const heard = await loudest(page, tab, 800);
      say('another tab’s sound comes in once it is picked, its picture is let go at once, and Hear lets it out', shared.asked === 1 && shared.picture === 0 && heard > 0.01, { ...shared, heard });
      await key(page, h, tab, 'open');
      await until(page, (id) => window.patchdeck.rig.get(id).live.state === 'closed', tab);
    } else {
      const listed = await page.evaluate(() => { const d = document.getElementById('sheet-desk'); d.dispatchEvent(new CustomEvent('pd-opens')); d.showModal(); const k = document.querySelector('#sheet-desk [data-add="tab"]'); const x = { there: !!k, off: k?.getAttribute('aria-disabled') ?? '', words: k?.textContent ?? '' }; d.close(); return x; });
      say('a browser that gives no tab’s sound offers none, or says so', !listed.there || listed.off === 'true', listed);
    }
    say('the engine refused nothing (inputs)', clean(await refused(page)), await refused(page));
    say('no script error (inputs)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function controllerRun(name, type, launch, h) {
  const { open, ready, until, sleep } = h;
  const sound = name !== 'webkit';
  const { browser, page, errors, say } = await pageFor(name, type, launch, h, sound ? { script: standIn() } : {});
  try {
    await open(page, 5, { sound, path: sound ? '' : '?demo' });
    await add(page, 'controller');
    const status = () => page.evaluate(() => document.querySelector('[module="controller"] [name="status"]').textContent);
    if (!sound) {
      await page.evaluate(() => window.patchdeck.frame.show('controller'));
      await sleep(200);
      const words = await status();
      return say('a browser with no MIDI says so, and offers no key that would do nothing', words.length > 20 && !(await page.evaluate(() => document.querySelector('[module="controller"] [name="connect"]')?.checkVisibility())), words);
    }
    if (await page.evaluate(() => document.querySelector('[module="controller"] [name="connect"]')?.checkVisibility())) await key(page, h, 'controller', 'connect');
    await until(page, () => /Stand-in controller/.test(document.querySelector('[module="controller"] [name="status"]').textContent), null, 8000);
    const send = (...m) => page.evaluate((b) => window.standInMidi.send(b), m);
    /** Joins a control of the page to one of the controller: Map, the control, then the hardware moves. */
    const join = async (module, part, moves) => {
      await key(page, h, 'controller', 'map');
      await until(page, () => window.patchdeck.control?.mapping ?? document.querySelector('[module="controller"] dj-button[name="map"] button').getAttribute('aria-pressed') === 'true');
      const at = await h.reach(page, module, part);
      await (await at.evaluate((el) => el.localName === 'dj-button') ? at.locator('button').first() : at.locator('.dj-c-body').first()).click();
      for (const m of moves) { await send(...m); await sleep(30); }
      await sleep(150);
      if (await page.evaluate(() => document.querySelector('[module="controller"] dj-button[name="map"] button').getAttribute('aria-pressed') === 'true')) await page.keyboard.press('Escape');
    };
    await playing(page, h); // a song has its Play key once it is there
    await join('cross', 'value', [10, 24, 38, 52, 66, 80].map((v) => [0xb0, 20, v]));
    await join('deck:A', 'play', [[0x90, 11, 127], [0x80, 11, 0]]);
    for (const v of [64, 80, 100, 127]) { await send(0xb0, 20, v); await sleep(20); }
    const slid = await page.evaluate(() => window.patchdeck.rig.get('cross').controls.value);
    const rows = await page.evaluate(() => document.querySelectorAll('[module="controller"] [name="list"] li').length);
    say('a knob of a controller joined to the slider of the songs moves it', slid > 0.98 && rows === 2, { slid, rows, status: await status() });
    await page.evaluate(() => window.patchdeck.rig.get('deck:A').play(false));
    await send(0x90, 11, 127);
    await send(0x80, 11, 0);
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.playing, null, 3000);
    await sleep(200);
    const lit = await page.evaluate(() => window.standInMidi.sent.slice(-3));
    say('a key of it plays the song, and its light is told', lit.length > 0, lit);
    await page.evaluate(() => window.standInMidi.plug(false));
    await sleep(150);
    const away = await status();
    await page.evaluate(() => window.standInMidi.plug(true));
    await sleep(150);
    say('taken away it says so, and plugged in again it is there', away !== (await status()) && /Stand-in controller/.test(await status()), { away, now: await status() });
    const [file] = await Promise.all([page.waitForEvent('download'), key(page, h, 'controller', 'export')]);
    say('what was joined comes out as a file', JSON.parse(readFileSync(await file.path(), 'utf8')).binds.length === 2, file.suggestedFilename());
    await page.waitForTimeout(700); // the desk is kept
    await page.reload();
    await ready(page);
    await until(page, () => /Stand-in controller/.test(document.querySelector('[module="controller"] [name="status"]')?.textContent ?? ''), null, 8000);
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; }); // nothing behind the first screen answers
    await send(0xb0, 20, 127);
    for (const v of [64, 32, 0]) { await send(0xb0, 20, v); await sleep(20); }
    say('after a reload it is joined still', (await page.evaluate(() => window.patchdeck.rig.get('cross').controls.value)) < 0.02);
    say('no script error (controller)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function partsRun(name, type, launch, h) {
  const { open, ready, until, soon, sleep, shut, lightsOver, judge } = h;
  const { browser, ctx, page, errors, say } = await pageFor(name, type, launch, h);
  try {
    await open(page, 0);
    await add(page, 'looper', 'visuals', 'space');
    await playing(page, h);
    await page.evaluate(() => window.patchdeck.sound.engine.stats()); // the count of late blocks begins here

    // --- the loops ---
    await until(page, () => window.patchdeck.rig.get('looper').ready, null, 15000);
    // it catches what hands and the beat play, not the songs under them
    await page.evaluate(() => { window.patchdeck.rig.set('looper', 'bars', 1); window.patchdeck.rig.set('drums', 'play', true); });
    await key(page, h, 'looper', 'record');
    await until(page, () => window.patchdeck.rig.get('looper').layers[0]?.state === 'heard', null, 20000);
    const loud = await loudest(page, 'looper', 1000);
    await key(page, h, 'looper', 'overdub');
    await until(page, () => window.patchdeck.rig.get('looper').layers.length === 2 && window.patchdeck.rig.get('looper').layers[1].state === 'heard', null, 20000);
    await key(page, h, 'looper', 'undo');
    await until(page, () => window.patchdeck.rig.get('looper').layers.length === 1, null, 5000);
    say('the next bar you play is caught as a loop and heard from its next turn; one more on top, and Undo takes that away', loud > 1e-4, { loud });
    await page.evaluate(() => window.patchdeck.rig.set('drums', 'play', false));
    await key(page, h, 'looper', 'clear');
    await sleep(300);
    await key(page, h, 'looper', 'clear');
    say('Clear, pressed twice, empties it', await soon(page, () => window.patchdeck.rig.get('looper').layers.length === 0, null, 4000).then(() => true, () => false));

    // --- both as loud ---
    const level = async (d) => (await page.evaluate((id) => window.patchdeck.rig.set('cross', 'value', id === 'deck:A' ? 0 : 1), d), await sleep(400), loudest(page, 'master', 1500));
    await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => window.patchdeck.rig.get(d).deck.playing || window.patchdeck.rig.get(d).play(true)));
    const unlike = [await level('deck:A'), await level('deck:B')];
    for (const d of ['deck:A', 'deck:B']) await key(page, h, d, 'match');
    await sleep(500);
    const alike = await page.evaluate(() => ['deck:A', 'deck:B'].map((d) => window.patchdeck.rig.get(d).controls.match));
    say('"Same loudness" is on for both songs once they were read', alike.every(Boolean), { unlike, after: [await level('deck:A'), await level('deck:B')] });
    await shut(page);

    // --- a sound around you ---
    await page.evaluate(() => { window.patchdeck.rig.set('cross', 'value', 0); window.patchdeck.rig.get('deck:B').play(false); window.patchdeck.rig.set('deck:A', 'match', false); });
    await page.evaluate(() => window.patchdeck.frame.show('space'));
    await page.locator('[module="space"] dj-grid[name="sounds"] .dj-cell').first().click();
    await until(page, () => window.patchdeck.rig.get('space').inputs.length === 1, null, 5000);
    await page.evaluate(() => window.patchdeck.sound.follow());
    const sides = () => page.evaluate(async () => { const s = window.patchdeck.sound; const b = s.made.get('space').blocks.at(-1); let [l, r] = [0, 0]; for (let i = 0; i < 40; i += 1) { const x = s.engine.reading(0); l = Math.max(l, x.left ?? x.l ?? 0); r = Math.max(r, x.right ?? x.r ?? 0); await new Promise((go) => setTimeout(go, 25)); } return { l, r, b }; });
    const mark = page.locator('[module="space"] .sp-mark').first();
    const room = await page.locator('[module="space"] .sp-room').boundingBox();
    const from = await mark.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(room.x + room.width * 0.85, room.y + room.height / 2, { steps: 10 });
    await page.mouse.up();
    await sleep(600);
    const at = await page.evaluate(() => window.patchdeck.rig.get('space').controls);
    const right = await sides();
    say('a song placed around you and pulled to the right is heard there', right.r > 0.01 && right.r > 20 * right.l, { at: at.atA, right });
    await page.evaluate(() => window.patchdeck.rig.get('deck:B').play(true));

    // --- the light show ---
    await page.evaluate(() => window.patchdeck.frame.show('visuals'));
    await sleep(500);
    const pictures = await page.evaluate(async () => { const c = document.querySelector('[module="visuals"] pd-picture canvas'); const out = []; for (let i = 0; i < 3; i += 1) { out.push(c.toDataURL().length + c.toDataURL().slice(-60)); await new Promise((r) => setTimeout(r, 250)); } return new Set(out).size; });
    const calm = judge(await lightsOver(page, 3));
    say('the light show moves with the music and never flashes', pictures === 3 && calm.ok, calm.detail);
    const [second] = await Promise.all([ctx.waitForEvent('page'), key(page, h, 'visuals', 'second')]);
    await second.waitForLoadState();
    const shows = await soon(second, () => { const c = document.querySelector('canvas'); return !!c && c.width > 100 && c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data.some((v) => v > 30); }, null, 6000).then(() => true, () => false);
    say('a second screen shows it too', shows);
    await second.close();

    // --- a sound of one's own on a pad ---
    await page.evaluate(() => { window.patchdeck.rig.set('pads', 'mode', 'samples'); window.patchdeck.rig.set('pads', 'bank', 1); });
    await page.evaluate(() => window.patchdeck.frame.show('pads'));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), key(page, h, 'pads', 'own')]);
    await chooser.setFiles(`${h.FILES}/beats-4.wav`);
    await until(page, () => window.patchdeck.rig.get('pads').own?.some?.(Boolean) || [...(window.patchdeck.rig.get('pads').own?.values?.() ?? [])].some(Boolean) || !!window.patchdeck.rig.get('pads').sounds?.[0], null, 10000).catch(() => {});
    await shut(page);
    await page.evaluate(() => window.patchdeck.sound.hits.clear());
    await page.locator('[module="pads"] [name="pads"] button').first().click();
    say('a file of one’s own lies on a pad and plays from it', await soon(page, () => [...window.patchdeck.sound.hits.keys()].some((k) => k.startsWith('pads')), null, 3000).then(() => true, () => false));

    // --- a recorded instrument, and the same with no network ---
    const packs = await page.evaluate(async () => (await fetch('instruments/instruments.json')).ok);
    if (packs) {
      const pick = (id) => page.evaluate((n) => { const el = document.querySelector('[module="instrument"] [name="instrument"], [module="instrument"] [name="sound"]'); el.value = n; el.dispatchEvent(new Event(el.localName === 'select' ? 'change' : 'input', { bubbles: true })); }, id);
      const names = await page.evaluate(() => { const el = document.querySelector('[module="instrument"] [name="instrument"], [module="instrument"] [name="sound"]'); return el.localName === 'select' ? [...el.options].map((o) => o.value) : el.options.map(([v]) => v); });
      const piano = names.find((n) => /piano/.test(n) && !/synth/.test(n));
      await pick(piano);
      // (the one before it plays on until then)
      await until(page, (id) => { const m = window.patchdeck.rig.get('instrument'); return m.info?.id === id && !m.loading; }, piano, 20000);
      await page.evaluate(() => window.patchdeck.frame.show('instrument'));
      // its keys are made, and the line over them goes once the sound is there and they take its room
      const fourth = page.locator('[module="instrument"] [name="keys"] button').nth(3);
      await fourth.waitFor();
      for (let was = ''; was !== (was = JSON.stringify(await fourth.boundingBox())); ) await sleep(400);
      const box = await fourth.boundingBox();
      await page.mouse.move(box.x + 10, box.y + 20);
      await page.mouse.down();
      const sounds = await loudest(page, 'instrument', 500);
      await page.mouse.up();
      say('a recorded piano is fetched when it is chosen, and sounds under the hand', sounds > 1e-3, { piano, sounds });
      // near the top of a key, in its middle and near its end: softly, as usual, hard, each with the recording that goes with it
      const struck = [];
      // the whole music is listened to: the songs rest, and what was played before this has to have ended
      await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => window.patchdeck.rig.get(d).play(false)));
      let before = 1;
      for (const late = Date.now() + 15000; before > 1e-3 && Date.now() < late; ) before = await strength(page, 300);
      for (const share of [0.05, 0.57, 0.96]) {
        await page.evaluate(() => { const { sound } = window.patchdeck; window.toldTouch ??= []; if (!sound.toldBy) { sound.toldBy = sound.note; sound.note = function (...a) { if (a[2]) window.toldTouch.push({ velocity: a[3], touch: a[5] }); return this.toldBy(...a); }; } });
        const at = await fourth.boundingBox();
        await page.mouse.move(at.x + at.width / 2, at.y + at.height * share);
        await page.mouse.down();
        struck.push({ ...(await page.evaluate(() => window.toldTouch.at(-1))), heard: await strength(page) });
        await page.mouse.up();
        await sleep(900);
      }
      const rises = (k) => struck[0][k] < struck[1][k] && struck[1][k] < struck[2][k];
      say('lower on a key of the piano is harder: louder, and with a harder recording', rises('velocity') && rises('touch') && rises('heard') && before < struck[0].heard / 10 && struck[0].touch < 0.21 && struck[2].touch > 0.68, { before, struck });
      await until(page, () => !!navigator.serviceWorker.controller, null, 20000);
      await sleep(1000);
      await ctx.setOffline(true);
      await page.reload();
      await ready(page);
      await page.evaluate(() => window.patchdeck.startSound());
      const there = await soon(page, (id) => { const m = window.patchdeck.rig.get('instrument'); return m.info?.id === id && !m.loading; }, piano, 15000).then(() => true, () => false);
      say('with no network the app opens as it was left, the piano too', there && (await page.evaluate(() => window.patchdeck.frame.parts.includes('looper'))));
      await ctx.setOffline(false);
    } else say('the recorded instruments are in this build', false, 'their packs are not on this machine');
    const end = await refused(page);
    say('the engine refused nothing (parts)', clean(end), end);
    say('no script error (parts)', !errors.length, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}
