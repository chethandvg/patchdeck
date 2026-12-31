// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The packed app (dist/, `npm run build` first) in real browser engines with Playwright, served on
// port 8892 by scripts/serve.mjs with "Cache-Control: max-age=600", as GitHub Pages sends. In
// Chromium and Firefox (muted): add tracks (file picker, folder, drop, the sound of a video, the
// owner's Genesis render), start the sound, load, play, set the level, move the place, Cue (the
// exact place), change to level 2, crossfade, the curve, the limiter, a power switch, unload; every
// continuous control by keys, a drag, the wheel and a double click (what the engine heard on the
// way); a too large, a too long (by its header) and a broken file get a plain message; the four
// body colours, kept after a reload; no light flashes with fast music; reload and the list comes
// back; remove one, several and all (a track removed from a kept folder stays removed; folders told
// apart by the browser, not by name; a file that left its folder is picked again), and the files
// are untouched; pictures at 320, 390, 601, 768, 834 and 1280 px and on the long and tall forms, with no sideways
// scroll and no target under 44 px (56 px on the long and tall forms) and the master Level's
// numbers apart; a keyboard walk; reduced motion; the offline load after a first visit; a new
// version arriving while pages are open; no script errors. In Chromium also a finger (touch input)
// on the tall form. Level 3, the channel strip (part "strip"): the engine's blocks follow it, the
// EQ's knobs and cuts, the filter, Edge, the channel's Gain and Level by keys, a drag, the wheel and
// a double click (what the engine heard), the meter's number from the engine, levels 2 and 3 back
// and forth while a track plays, pictures at every size, the keyboard walk; in Chromium also a
// finger on the tall form. WebKit on Windows has no audio, so there only the page, its pictures, its
// targets, its keys (none over another, no word cut, nothing past its module's frame) and its message are checked. Tracks are analysed in a worker as they are added (tempo, beat
// grid, key): the level 1 checks wait for the test track's analysis, so its place goes by beats.
// Level 4, Match ("waves", Chromium and Firefox), on level 2's modules with form-4 decks: tracks are
// analysed in the worker while the page keeps drawing (its longest pause measured), a track loaded
// before its analysis takes its grid where it is (a nudge held meanwhile keeps its key and the focus),
// one whose analysis then fails, or that leaves the list while it is analysed, gets the engine's waveform,
// tempo ("as analysed") and key are shown, Sync brings two tracks of known tempo to one tempo with their
// beats together (measured against their true beats; also load, Sync, then Play from the track's
// start), a nudge by pointer, by keys and by two quick taps comes back to the exact speed, a hand on
// the Tempo fader ends Sync, a chosen tempo reading gives the deck its grid and is kept, the close-up
// waveform follows the sound's own clock for 60 s without drifting, no light (the waveform's stripes
// included) flashes, pictures at every size, and a reload uses the kept analyses.
// Form 5, the deck of level 5 ("deck5", Chromium and Firefox), on a desk of two form-5 decks with the
// level 4 strip and two analysed tracks: cue points set, jumped to and cleared by a mouse, by keys (and
// in Chromium by a finger), kept with the track's analysis by its fingerprint across a reload; loops of
// beats from the grid that hold the engine's place inside them, halved, doubled, left, and a loop by In
// and Out; Keep key on and off, its state in words, and the device's limit of key-kept decks; at every
// size no sideways scroll and no target under the least, measured with the analysed tracks on the decks.
// Level 6, Play along ("beats", Chromium and Firefox), with analysed tracks of known tempo on both decks: the
// players' blocks and the two gains that sum the master's inputs; a pad sounds at once with Snap off, and with
// Snap on its hit begins on the first frame of a beat of the desk's clock, which follows the playing deck, so
// the hit lands on the deck's own beat; the drum machine starts with Play and its play column moves; the
// computer's keys play the synth, and the time from a key to its sound as the browser reports its output is
// measured; a sound of one's own goes onto a pad of the second bank; levels 4 and 6 back and forth while both
// decks play; no light flashes; pictures at every size; the keyboard walk reaches the players.
// Level 5, the headphone cue ("cue", Chromium and Firefox): the routes the browser offers, the Cue keys,
// the Cue to Master blend, Phones and the route by keys, a drag, the wheel and a double click (what the
// engine heard), the route kept after a reload, fast changes of the headphones' output (one second output
// plays, the newest), levels 4 and 5, a deck silenced by its strip paused going
// down to level 2, pictures at every size with analysed tracks, the keyboard walk, no flashing; a finger
// in Chromium. WebKit measures level 5's page at every size too.
// Results: tests/results/browser.json; pictures: _shots/ (a failed check's: _shots/failed/).
// Level 7's frame ("desk", tests/browser/desk.mjs; all three browsers, WebKit without sound): four decks, the free desk and
// edit mode, the full rig's time on the audio thread, the four forms with four decks and edit mode on; and, first, a deck's
// one height while tracks come and go (every deck's Play and every module, at levels 1 and 4 to 7), and Start sound still
// while the page starts on a slowed processor (Chromium).
// The hardware controller ("controller", tests/browser/controller.mjs; Chromium and Firefox with a stand-in MIDI device in the
// page, WebKit without Web MIDI): a mapped hardware control and a hand on the keyboard give the same rig changes and engine
// messages, Map mode by keys, mouse and finger, lights, pickup, the jog, keeping, export and import, the module's layout.
// Usage: npm run build && node tests/browser/run.mjs [browsers] [parts]: chromium, firefox, webkit; the parts are in the
// table PARTS at the end of this file (no browser named: all three; no part named: every part). The parts that measure no
// time run side by side, then the others one at a time (queue.mjs; docs/how-it-is-verified.md, "Running the checks"): PATCHDECK_TEST_JOBS is
// how many at once, PATCHDECK_SHOTS=1 writes the pictures, PATCHDECK_TEST_PORT is the server's port. Each browser's and
// part's time is in tests/results/browser-times.json. Level 5's effects unit is the part "fx" (Chromium
// and Firefox): its block in the engine, Effect, Time, Amount and On by keys, a drag, the wheel, a double click
// and (Chromium) a finger, the desk's one clock (the deck that leads), no flashing, pictures at every size
// with analysed tracks on both decks, the keyboard walk; WebKit measures level 5's desk at every size too.
// Level 7's recorder and visuals are the part "recvis" (tests/browser/recvis.mjs, its own comment says what it checks).
// Levels 1 to 7 and Free are the parts "levels" (every size) and "walk" (the levels changed while both decks play).
// The looper is the part "looper" (tests/browser/looper.mjs, whose first lines say what it checks). Level 7's whole
// path is the part "rig7" (tests/browser/rig7.mjs, Chromium and Firefox). That every word on the page comes from the text
// table is the part "words" (tests/browser/words.mjs; all three browsers, WebKit without sound).
// The part "update" in WebKit is only that a first visit offers no update.
// Match, the deck's loudness switch, is the part "match" (tests/browser/match.mjs, whose first lines say what it checks; all
// three browsers, WebKit without sound).
// The Library and offline use are the part "library" (tests/browser/library.mjs, whose first lines say what it checks; all
// three browsers, WebKit the layout only).
// Save and share is the part "share" (tests/browser/share.mjs, whose first lines say what it checks; all three browsers, WebKit
// without sound).
// The Rotate key is the part "turn" (tests/browser/turn.mjs, whose first lines say what it checks; all three browsers with touch,
// WebKit without sound).
// The live inputs are the part "inputs" (tests/browser/inputs.mjs, whose first lines say what it checks; Chromium and Firefox with
// their own stand-in devices, WebKit the layout only).
// The instrument and the Credits are the part "instrument" (tests/browser/instrument.mjs, whose first lines say what it checks; all
// three browsers, WebKit without sound).
// The ground of events is the part "link" (tests/browser/link.mjs, whose first lines say what it checks; Chromium and Firefox).
// Every phone a speaker, and the delay tool, are the part "speaker" (tests/browser/speaker.mjs, whose first lines say what it
// checks; Chromium and Firefox).
// The Event module, the host's screen, is the part "event" (tests/browser/event.mjs, whose first lines say what it checks;
// Chromium and Firefox).
// The guest's page is the part "guest" (tests/browser/guest.mjs, whose first lines say what it checks; Chromium and Firefox).
// The lessons are the parts "lessons" and "everylesson" (tests/browser/lessons.mjs, whose first lines say what they check; Chromium and
// Firefox).
// The tab input, a pad's own sound from the microphone and the locked highest level are the part "tab" (tests/browser/tab.mjs, whose
// first lines say what it checks; all three browsers, the tab's sound in Chromium alone).
// The body colour editor and the visitor mode are the part "theme" (tests/browser/theme.mjs, whose first lines say what it checks;
// Chromium and Firefox).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { gainOf } from '@chethandvg/design-system/core.js';
import { LIGHT_FLOOR_DB } from '../../src/levels.js';
import { NUDGE, NUDGE_TAP_MS } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { sumsOf } from '../../src/sound.js';
import { wavHeader } from '../../src/take.js';
import { serve } from '../../scripts/serve.mjs';
import { MATCH, beatTrack, trueOffsetMs } from '../beat-track.mjs';
import { judge, lightsOver } from './lights.mjs';
import { DEFAULT_JOBS, MARGIN_MB, item, launch, pictureOfFailure, picturesSaved, runItems } from './queue.mjs';
import { deskRun } from './desk.mjs';
import { recvisRun } from './recvis.mjs';
import { looperRun } from './looper.mjs';
import { controllerRun } from './controller.mjs';
import { rig7Run } from './rig7.mjs';
import { wordsRun } from './words.mjs';
import { inputsRun } from './inputs.mjs';
import { matchRun } from './match.mjs';
import { libraryRun } from './library.mjs';
import { shareRun } from './share.mjs';
import { turnRun } from './turn.mjs';
import { instrumentRun } from './instrument.mjs';
import { spaceRun } from './space.mjs';
import { linkRun } from './link.mjs';
import { speakerRun } from './speaker.mjs';
import { eventRun } from './event.mjs';
import { guestRun } from './guest.mjs';
import { everyLessonRun, lessonsRun } from './lessons.mjs';
import { helpRun } from './help.mjs';
import { tabRun } from './tab.mjs';
import { themeRun } from './theme.mjs';

const here = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const PORT = Number(process.env.PATCHDECK_TEST_PORT ?? 8892); // another port lets a second worktree's run stand beside this one
const URL_ = `http://127.0.0.1:${PORT}/`;
const FILES = here('tests/results/files');
const SHOTS = here('_shots');
const CACHE = 'max-age=600'; // as GitHub Pages sends
const GENESIS = 'D:/Projects/Bussiness Projects/beginning of life/code/output/genesis-rust-v0.1.0/genesis.wav';
// the phone, laptop, long and tall forms; 601, 768 and 834 px are narrow laptops (portrait tablets), where two
// decks beside the mixer would leave each deck a thin column (forms.js stacks them), and 2560 by 1000 and
// 3000 by 1010 are long boxes too small for the long row with the channel strips (forms.js, LONG_STRIPS)
const SIZES = [[320, 700], [390, 844], [601, 900], [768, 1024], [834, 1112], [1280, 800], [2560, 1000], [3000, 1010], [3440, 1080], [1080, 1920]];
/** A file name as long as a real library's (113 characters before its extension): a deck's title must not grow the desk. */
const LONG_NAME = 'Somebody and Somebody Else - A Really Quite Long Track Title From A Real Library (Extended Club Mix, 2026 Remaster).wav';
/**
 * Level 5's desk (setups.js): the form-5 decks, the strips, the effects unit between the crossfader and
 * the master, and the headphone section.
 */
const LEVEL5 = setupOf(5);
const level5 = (page) => page.evaluate((setup) => window.patchdeck.useSetup(setup, 5), LEVEL5);
/** The longest the page may stop between two frames while tracks are analysed, in ms (measured: see the waves run's figures). */
const MOST_PAUSE_MS = 250;
/** The ids of the two gains that sum the master's four inputs at level 6 (sound.js, sumsOf: named by what they sum). */
const MIXES = sumsOf('master', [].concat(setupOf(6).modules.find((m) => m.type === 'master').in), 2).gains.map((g) => g.id);
/** PATCHDECK_SHOTS=1: the pictures of every size are written to _shots/. No check reads one; every size is laid out and measured without them too. */
const WRITE_SHOTS = process.env.PATCHDECK_SHOTS === '1';

/** One check of the part that calls it (queue.mjs, item). A failed one saves a picture of each page its browser has open. */
function check(browser, name, ok, detail = '') {
  const here = item();
  here.results.push({ browser, check: name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${browser} (${here.part}, ${((Date.now() - here.started) / 1000).toFixed(1)} s): ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) pictureOfFailure(`${SHOTS}/failed/${browser}-${here.part}-${here.results.length}`);
}

/** Firefox and WebKit make no picture higher than this (px). */
const HIGHEST = 32767;
/** A picture of the page (or of one element of it) as _shots/`file`.png, where pictures are asked for: of a whole page too high for one, what the window shows. */
const shot = async (target, file, options = {}) => {
  if (!WRITE_SHOTS) return;
  const fullPage = !!options.fullPage && (await target.evaluate(() => document.documentElement.scrollHeight)) <= HIGHEST;
  await target.screenshot({ path: `${SHOTS}/${file}.png`, ...options, ...(options.fullPage && { fullPage }) });
};

// --- the test files -----------------------------------------------------------------------------
/** A 16-bit stereo WAV of `seconds`, each sample v(t). */
function wavOf(seconds, v, sr = 44100) {
  const n = Math.round(seconds * sr);
  const data = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-32768, Math.min(32767, Math.round(v(i / sr) * 32767)));
    data.writeInt16LE(s, i * 4);
    data.writeInt16LE(s, i * 4 + 2);
  }
  return Buffer.concat([wavHeader({ format: 's16', sampleRate: sr, frames: n }), data]);
}

/** A low pulse, a mid tone and high ticks, so that every band sounds. */
const wav = (seconds, { mid = 1000, seed = 0 } = {}) =>
  wavOf(seconds, (t) => 0.35 * Math.sin(2 * Math.PI * 60 * t) * Math.exp(-(t % 0.5) * 8) + 0.15 * Math.sin(2 * Math.PI * (mid + seed) * t) + 0.08 * Math.sin(2 * Math.PI * 7000 * t) * Math.exp(-((t + 0.25) % 0.5) * 30));
/** Fast music for the flashing test: `rate` kicks a second (55 Hz, with a mid knock) and hats twice as often. */
const beats = (seconds, rate) =>
  wavOf(seconds, (t) => {
    const k = t % (1 / rate);
    return 0.7 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-k * 14) + 0.25 * Math.sin(2 * Math.PI * 900 * t) * Math.exp(-k * 20) + 0.12 * Math.sin(2 * Math.PI * 7500 * t) * Math.exp(-((t + 1 / rate / 4) % (1 / rate / 2)) * 60);
  });
const RATES = [4, 8];

function makeFiles() {
  mkdirSync(`${FILES}/folder`, { recursive: true });
  writeFileSync(`${FILES}/test-track.wav`, wav(20));
  for (const rate of RATES) writeFileSync(`${FILES}/beats-${rate}.wav`, beats(12, rate));
  writeFileSync(`${FILES}/kept-one.wav`, wav(8, { mid: 1200 }));
  writeFileSync(`${FILES}/folder/folder-a.wav`, wav(4, { mid: 500 }));
  writeFileSync(`${FILES}/folder/folder-b.wav`, wav(5, { mid: 1500 }));
  for (const m of MATCH) writeFileSync(`${FILES}/${m.name}`, wavOf(70, beatTrack(m.bpm, { first: m.first })));
  cpSync(`${FILES}/${MATCH[0].name}`, `${FILES}/${LONG_NAME}`); // the levels run's deck A: the same track under a long name
  writeFileSync(`${FILES}/broken.mp3`, Buffer.from(Array.from({ length: 20000 }, (_, i) => (i * 7919) % 251)));
  writeFileSync(`${FILES}/notes.txt`, 'not music\n');
  // the sound of a video: 6 s of black picture (H.264) with the test track's sound (AAC), made by ffmpeg
  if (!existsSync(`${FILES}/clip.mp4`)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=10:d=6', '-i', `${FILES}/test-track.wav`, '-t', '6', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '96k', '-shortest', `${FILES}/clip.mp4`]);
  }
  // Apple Lossless in .m4a (the browsers' decoders refuse it; the kit's reader reads it), 7 s, and
  // Dolby Digital Plus (E-AC-3) in .m4a, which no tested browser reads, 4 s: both made by ffmpeg
  if (!existsSync(`${FILES}/alac-track.m4a`)) {
    writeFileSync(`${FILES}/alac-source.wav`, wav(7, { mid: 800 }));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/alac-source.wav`, '-c:a', 'alac', `${FILES}/alac-track.m4a`]);
    rmSync(`${FILES}/alac-source.wav`);
  }
  if (!existsSync(`${FILES}/song-eac3.m4a`)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/test-track.wav`, '-t', '4', '-c:a', 'eac3', '-f', 'mp4', `${FILES}/song-eac3.m4a`]);
  }
  // an MP3 cut after 300 bytes: a format every tested browser plays, in a file none of them decodes
  if (!existsSync(`${FILES}/cut.mp3`)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/test-track.wav`, '-t', '2', '-c:a', 'libmp3lame', `${FILES}/whole.mp3`]);
    writeFileSync(`${FILES}/cut.mp3`, readFileSync(`${FILES}/whole.mp3`).subarray(0, 300));
    rmSync(`${FILES}/whole.mp3`);
  }
  // Apple Lossless at 96 kHz in stereo, 4 s (a deck keeps it at 96 kHz: twice the room of 48 kHz),
  // and in mono at 48 kHz, 7 s (a deck holds twice as long of mono): both made by ffmpeg
  for (const [file, args] of [['alac-96k.m4a', ['-t', '4', '-ar', '96000']], ['alac-mono.m4a', ['-t', '7', '-ar', '48000', '-ac', '1']]]) {
    if (!existsSync(`${FILES}/${file}`)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${FILES}/test-track.wav`, ...args, '-c:a', 'alac', `${FILES}/${file}`]);
  }
}

const state = (path) => {
  const s = statSync(path);
  return { size: s.size, mtimeMs: s.mtimeMs, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
};

// --- helpers in the page ------------------------------------------------------------------------
/**
 * Waits until the page has started. In a part that runs beside others the page's warning of a busy audio thread is off
 * (the settings table's warnShare): there the thread waits for the other browsers too, and the warning's three lines
 * would make the header taller than it is when the part runs alone. (No check of those parts is about the warning.)
 */
const ready = async (page) => {
  await page.waitForFunction(() => window.patchdeck?.ready, null, { timeout: 20000 });
  if (!item().alone) await page.evaluate(() => void (window.patchdeck.row.warnShare = Infinity));
};
/**
 * The files whose address matches `re` are out of the page's reach, until the function it gives is called. The page's own fetch
 * says so: what the service worker asks for in Firefox passes no route of Playwright's. @returns {Promise<() => Promise<void>>}
 */
const outOfReach = async (page, re) => {
  await page.evaluate((src) => {
    const real = window.fetch;
    window.fetch = (url, init) => (new RegExp(src).test(String(url)) ? Promise.reject(new TypeError('no network')) : real(url, init));
    window.inReach = () => (window.fetch = real);
  }, re.source);
  return () => page.evaluate(() => void window.inReach());
};
const until = (page, fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms });
const rowOf = (page, name) => page.locator('pd-tracks li').filter({ has: page.locator('.pd-tr-name', { hasText: name }) });
/** What a track's row says before its loudness ("…, loudness −14.3 LUFS" comes last); null for a row that says no loudness. */
const beforeLoudness = (row) => /^(.*), loudness −\d+\.\d LUFS$/.exec(row ?? '')?.[1] ?? null;
const msg = (page) => page.locator('pd-tracks [name="msg"]').textContent();
/** Waits until the list's message matches `re`, and gives it. */
const told = async (page, re) => (await until(page, (src) => new RegExp(src).test(document.querySelector('pd-tracks [name="msg"]').textContent), re.source), msg(page));
const names = (page) => page.$$eval('pd-tracks li .pd-tr-name', (els) => els.map((e) => e.textContent));
const control = (page, id, name) => page.evaluate(([i, n]) => window.patchdeck.rig.get(i)?.controls[n], [id, name]);
/** The value the engine holds for `name` of block k of module `id`; k "out" is the engine's output (block 0: the headphones). */
const engineValue = (page, id, k, name) => page.evaluate(([i, kk, n]) => { const s = window.patchdeck.sound; return s.blocks.value(kk === 'out' ? 0 : s.made.get(i).blocks[kk], n); }, [id, k, name]);
/** The readings of several modules' last blocks, from one message of the engine. */
const readingsOf = (page, ids) => page.evaluate((list) => { const s = window.patchdeck.sound; return list.map((i) => s.engine.reading(s.made.get(i).blocks.at(-1))); }, ids);
const reading = (page, id, k = -1) => page.evaluate(([i, kk]) => { const s = window.patchdeck.sound; const b = s.made.get(i).blocks; return s.engine.reading(b.at(kk)); }, [id, k]);
/** A deck as the page has it: its place in beats and in seconds of the track, its tempo, its beat grid, its cue point (beats and seconds). */
const deckOf = (page, id) => page.evaluate((i) => { const d = window.patchdeck.rig.get(i)?.deck; return d && { title: d.track.title, loaded: d.track.loaded, seconds: d.track.seconds, beat: d.beat, time: d.time, bpm: d.bpm, grid: d.grid, analysed: d.track.analysed, cue: d.cue, cueTime: d.track.t0 + (d.cue * 60) / d.track.bpm, playing: d.playing }; }, id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Waits until `fn` holds in the page, at most `ms`: the pause this step was always given, so a page that answers later
 * than that fails its check as before. (until() is for a state the run cannot go on without.)
 */
const soon = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms }).catch((err) => {
  if (err.name !== 'TimeoutError') throw err;
});
/** Waits until the page has drawn: a module follows the rig once a frame, and one that comes into view is drawn from the frame after it is seen. */
const drawn = (page) => page.evaluate(() => new Promise((done) => {
  let left = 4;
  const frame = () => ((left -= 1) ? requestAnimationFrame(frame) : done());
  requestAnimationFrame(frame);
}));
// --- states the page is waited for, as soon() and until() take them ---
/** The status region (what a screen reader hears) holds these words. */
const SAID = (words) => (document.querySelector('[role="status"].dj-sr')?.textContent ?? '').includes(words);
/** The engine has this value for a control of module `id`'s first block. */
const HEARS = ([id, name, value]) => { const s = window.patchdeck.sound; return s.blocks.value(s.made.get(id).blocks[0], name) === value; };
/**
 * What PLAYS and STANDS take: the deck, and a name of the wait's own for the reading they keep between two polls, so
 * that a wait compares only readings it took itself (one a wait before it left, such as the place where a deck stood
 * before Cue moved it, held a later wait at its first poll).
 */
let waits = 0;
const waitOn = (id) => [id, (waits += 1)];
/** The deck plays in the engine: its place has moved between two readings. Takes waitOn(id). */
const PLAYS = ([id, wait]) => { const s = window.patchdeck.sound; const r = s.engine.reading(s.made.get(id).blocks[0]); const read = (window.waitRead ??= {}); const was = read[wait]; read[wait] = { frame: r.frame, position: r.position }; return !!was && r.frame > was.frame && r.position > was.position; };
/** The deck stands in the engine: it is paused, and its place is the same in two readings. Takes waitOn(id). */
const STANDS = ([id, wait]) => { const s = window.patchdeck.sound; const r = s.engine.reading(s.made.get(id).blocks[0]); const read = (window.waitRead ??= {}); const was = read[wait]; if (r.frame !== was?.frame) read[wait] = { frame: r.frame, position: r.position }; return !window.patchdeck.rig.get(id).deck.playing && !!was && r.frame > was.frame && r.position === was.position; };
/** The deck stands at its cue point in the engine: it is paused, and the engine's place is within 1 ms of the cue point. */
const CUED = (id) => { const p = window.patchdeck; const d = p.rig.get(id).deck; const t = d.track; return !d.playing && Math.abs(p.sound.engine.reading(p.sound.made.get(id).blocks[0]).position / t.sampleRate - (t.t0 + (d.cue * 60) / t.bpm)) < 0.001; };
/**
 * An init script: notes in the page whether Update was offered (#update shown), as window.offered, and calls the test's
 * offerSeen where it exposed one, so that offers are counted across loads.
 */
const OFFERS = () => {
  window.offered = false;
  new MutationObserver((list) => {
    if (window.offered || !list.some((m) => m.target.id === 'update' && !m.target.hidden)) return;
    window.offered = true;
    window.offerSeen?.();
  }).observe(document, { subtree: true, attributeFilter: ['hidden'] });
};
/** The fingerprint of the track of the list called `name`. */
const idOf = (page, name) => page.evaluate((n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n)?.id, name);
/** Waits until the track called `name` is in the list and its analysis has finished (made, or failed); gives its state. */
const analysed = async (page, name, ms = 120000) => {
  await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), name);
  const id = await idOf(page, name);
  try {
    await until(page, (i) => ['done', 'failed'].includes(window.patchdeck.analyses.state(i)), id, ms);
  } catch {
    // say where it stood, so a stall can be told from a slow machine
    const where = await page.evaluate((i) => { const a = window.patchdeck.analyses; return { state: a.state(i), progress: a.progress.get(i), problem: String(a.problem ?? ''), runs: a.runs, worker: !!a.worker, sound: !!window.patchdeck.sound }; }, id);
    throw new Error(`the analysis of ${name} did not finish in ${ms / 1000} s: ${JSON.stringify(where)}`);
  }
  const state = await page.evaluate((i) => window.patchdeck.analyses.state(i), id);
  if (state === 'failed') console.log(`     ${item().browser} ${item().part}: the analysis of ${name} failed: ${await page.evaluate(() => window.patchdeck.analyses.problem)}`);
  return state;
};

/** A mouse drag by (dx, dy) from a place on the element (`at`: 0 to 1 across it, the middle by default), scrolled into view. */
async function drag(page, locator, dx, dy = 0, at = 0.5) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const x = box.x + box.width * at;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

/** The middle of an element (or a place across it, `at` from 0 to 1), scrolled into view. */
async function pointOn(locator, at = 0.5) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  return { x: box.x + box.width * at, y: box.y + box.height / 2 };
}

/** One notch of the wheel (up, or down), after the pointer has rested on the element (the kit waits about a third of a second). */
async function wheelOn(page, locator, up = true) {
  const p = await pointOn(locator);
  await page.mouse.move(p.x, p.y);
  await sleep(450); // the rest itself: the wheel is the control's once the pointer has rested on it for 350 ms
  await page.mouse.wheel(0, up ? -100 : 100);
  await sleep(100); // a window: the notch's step lands in it, or, where a notch must do nothing, nothing does
}

/** A finger's drag through the DevTools protocol (Chromium): real touch input, the browser's own pointer events and capture. Taps use page.touchscreen. */
async function fingerDrag(cdp, { x, y }, dx, dy = 0, steps = 12) {
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ ...p, id: 1 })) });
  await send('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) await send('touchMove', [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }]);
  await send('touchEnd', []);
}

/** From now on, every message the page sends to the engine (block, control, value). */
const record = (page) => page.evaluate(() => {
  const s = window.patchdeck.sound;
  if (!s.testSent) {
    const commit = s.blocks.commit.bind(s.blocks);
    s.blocks.commit = (batch) => (batch.forEach((m) => s.testSent.push([m.block, m.control, m.value])), commit(batch));
  }
  s.testSent = [];
});
/** The values sent to `name` of block k of module `id` since record(); k "out" is the engine's output (block 0). */
const sentTo = (page, id, k, name) => page.evaluate(([i, kk, n]) => { const s = window.patchdeck.sound; const b = kk === 'out' ? 0 : s.made.get(i).blocks.at(kk); return s.testSent.filter((m) => m[0] === b && m[1] === n).map((m) => m[2]); }, [id, k, name]);

/**
 * A double click near one end of a continuous control that goes back to its default: what the engine
 * heard (DESIGN.md section 2: the sound must not pass through the tapped value on its way to the
 * default). Then a single click there: the engine hears it once no second click can come.
 */
async function doubleClickHeard(page, locator, [id, controlName], [k, name], at) {
  const p = await pointOn(locator, at);
  await record(page);
  await page.mouse.dblclick(p.x, p.y);
  await sleep(500); // past the 350 ms in which a second click may come: all the two clicks sent, and nothing after it
  const double = await sentTo(page, id, k, name);
  const home = await control(page, id, controlName);
  await record(page);
  await page.mouse.click(p.x, p.y);
  const early = await sentTo(page, id, k, name);
  await sleep(500); // as above: the single click is sent once no second can come
  return { double, home, early, single: await sentTo(page, id, k, name) };
}

/**
 * The numbers of a control's scale that show, as boxes on the page. They are drawn by CSS (::after),
 * so each box is found from its mark and the width of its text in its own font: under the mark on a
 * flat run, to its left on an upright one. Gives the pairs less than 4 px apart (about a space), and
 * the smallest gap.
 */
const crowdedNumbers = (page, sel) => page.evaluate((s) => {
  const probe = document.body.appendChild(document.createElement('span'));
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;line-height:1';
  const boxes = [...document.querySelectorAll(`${s} .dj-ticks i[data-n]`)].flatMap((i) => {
    const after = getComputedStyle(i, '::after');
    if (Number(after.opacity) < 0.5 || after.content === 'none') return [];
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'fontStyle']) probe.style[k] = after[k];
    probe.textContent = i.dataset.n;
    const { width: w, height: h } = probe.getBoundingClientRect();
    const m = i.getBoundingClientRect();
    const [cx, cy] = [m.left + m.width / 2, m.top + m.height / 2];
    return [i.closest('[data-flat]') ? { n: i.dataset.n, l: cx - w / 2, r: cx + w / 2, t: m.bottom + 5, b: m.bottom + 5 + h } : { n: i.dataset.n, l: m.left - 6 - w, r: m.left - 6, t: cy - h / 2, b: cy + h / 2 }];
  });
  probe.remove();
  const close = [];
  let least = Infinity;
  boxes.forEach((p, k) => boxes.slice(k + 1).forEach((q) => {
    const gap = Math.max(q.l - p.r, p.l - q.r, q.t - p.b, p.t - q.b);
    least = Math.min(least, gap);
    if (gap < 4) close.push(`${p.n} and ${q.n} (${gap.toFixed(1)} px)`);
  }));
  return { shown: boxes.map((b) => b.n), close, least };
}, sel);

/**
 * Every target under the size the form asks for (44 px, 56 px where whole hands work it): keys, the continuous controls, the settings summary, the list's boxes (their labels are their targets).
 * `within`: only those inside elements it matches (the modules a part is about).
 */
const smallTargets = (page, within = '') => page.evaluate((w) => {
  const min = document.documentElement.hasAttribute('data-dj-touch') ? 56 : 44;
  const small = [];
  let n = 0;
  for (const el of document.querySelectorAll('button:not(.dj-native), dj-knob, dj-fader, dj-place, summary, input[type=checkbox]')) {
    if (w && !el.closest(w)) continue;
    const target = el.matches('input') ? (el.closest('label') ?? el) : el;
    if (!target.getClientRects().length || target.closest('[hidden], [inert]')) continue;
    n += 1;
    const r = target.getBoundingClientRect();
    if (Math.min(r.width, r.height) < min - 0.5) small.push(`${el.getAttribute('aria-label') ?? target.localName}: ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return { min, n, small };
}, within);

/** The modules of level 5's headphone cue: the channels (their Cue keys) and the master (its headphones). The decks of form 5 (cue points, loops) are measured by the part "deck5". */
const CUE_MODULES = 'dj-channel, dj-master';

/**
 * Plays `rate` events a second on both decks, so that every cable carries it, and checks the flashing
 * limits (lights.mjs): no light longer than 80 px moves its luminance by 0.1 or more, and the lights
 * that flash more than three times a second cover less than a quarter of a 10 degree field.
 */
async function flashCheck(page, name, rate, where) {
  await analysed(page, `beats-${rate}.wav`); // its analysis rebuilds the decks: it comes before the measurement
  for (const deck of ['deck:A', 'deck:B']) {
    if ((await deckOf(page, deck)).title !== `beats-${rate}`) {
      await rowOf(page, `beats-${rate}.wav`).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, t]) => window.patchdeck.rig.get(d).deck.track.title === t && window.patchdeck.rig.get(d).deck.track.loaded, [deck, `beats-${rate}`]);
    }
    if (!(await deckOf(page, deck)).playing) await page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
    await until(page, (d) => window.patchdeck.rig.get(d).deck.playing, deck);
  }
  // both from the start, so the 12 s tracks cannot end while the lights are read
  await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); }));
  await sleep(1500); // the lights settle: their slow stages follow the seek by time
  const m = await lightsOver(page, 3);
  const { ok, detail } = judge(m);
  check(name, `no flashing with ${rate} events a second (${where})`, ok, detail);
  return m;
}

/** Every Tab stop from the top: what it is, whether it shows its focus ring, and which module or part it is in. */
async function keyboardWalk(page, most = 90) {
  await page.evaluate(() => {
    // start from the top of the page in every browser: a stop that is there for a moment only. Firefox starts Tab from where
    // an earlier click left the selection (a panel's summary, which the walk then missed), so no selection stays
    getSelection()?.removeAllRanges();
    const mark = Object.assign(document.createElement('span'), { tabIndex: 0 });
    document.body.prepend(mark);
    mark.focus();
    mark.remove();
  });
  const stops = [];
  for (let i = 0; i < most; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const range = el.classList.contains('dj-native') ? el.closest('dj-knob, dj-fader, dj-place, dj-ring') : null;
      const power = el.classList.contains('dj-power');
      const kit = range ?? el.closest('dj-choice, dj-grid, dj-button');
      const own = getComputedStyle(el).outlineStyle !== 'none';
      const ring = range ? range.hasAttribute('data-focus') : el.matches(':focus-visible') && (own || (kit && getComputedStyle(el.querySelector(':scope > .dj-cap') ?? el, power ? null : '::after').outlineStyle !== 'none'));
      // a control laid out by its parts (display: contents, as the deck's Tempo fader) is seen by its body, where its ring is drawn
      const r = (range && !range.getClientRects().length ? range.querySelector(':scope > .dj-c-body') : range ?? el).getBoundingClientRect();
      const kind = power ? 'power switch' : el.matches('input[type=checkbox]') ? 'checkbox' : el.localName === 'summary' ? 'summary' : el.classList.contains('pd-key') ? 'list key' : (kit ?? el).localName;
      const where = el.closest('[module]')?.getAttribute('module') ?? (el.closest('pd-tracks') ? 'tracks' : el.closest('.pd-top') ? 'header' : '?');
      const named = (range ?? kit)?.getAttribute('name') ?? ''; // a module's controls are told apart by their names
      return { kind, where, ring: !!ring, shown: r.width > 0 && r.height > 0 && !el.closest('[inert]'), id: `${where}|${kind}|${named}|${range?.getAttribute('label') ?? el.getAttribute('aria-label') ?? (el.labels?.[0] ?? el).textContent?.trim().slice(0, 24)}` };
    });
    if (!stop) continue;
    if (stops.some((s) => s.id === stop.id)) break; // round once
    stops.push(stop);
  }
  return stops;
}

// --- one browser ----------------------------------------------------------------------------------
async function audioRun(name, type, launch) {
  const before = Object.fromEntries([`${FILES}/test-track.wav`, `${FILES}/clip.mp4`, `${FILES}/alac-track.m4a`, `${FILES}/alac-96k.m4a`, `${FILES}/alac-mono.m4a`, `${FILES}/song-eac3.m4a`, `${FILES}/cut.mp3`, `${FILES}/broken.mp3`, `${FILES}/notes.txt`, `${FILES}/folder/folder-a.wav`, `${FILES}/folder/folder-b.wav`, ...RATES.map((r) => `${FILES}/beats-${r}.wav`), GENESIS].map((p) => [p, state(p)]));
  const browser = await type.launch(launch);
  check(name, 'browser', true, `${name} ${browser.version()}, Playwright, muted`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  const chromiumLike = name === 'chromium';
  try {
    await page.goto(URL_);
    await ready(page);
    check(name, 'the page loads, with level 1 and an empty list', (await page.locator('dj-deck[module="deck:A"]').isVisible()) && (await page.locator('pd-tracks li').count()) === 0);

    // --- add: the file picker, a folder, a drop ---
    const picked = [`${FILES}/test-track.wav`, `${FILES}/clip.mp4`, `${FILES}/alac-track.m4a`, `${FILES}/alac-96k.m4a`, `${FILES}/alac-mono.m4a`, `${FILES}/song-eac3.m4a`, `${FILES}/cut.mp3`, `${FILES}/broken.mp3`, `${FILES}/notes.txt`, GENESIS];
    if (chromiumLike) {
      // The browser's own pickers cannot be driven by automation: the input behind them takes the
      // files, and pickers that answer with real kept handles (from the browser's private file store) stand in.
      await page.setInputFiles('pd-tracks input[name="pick"]', picked);
      await until(page, () => window.patchdeck.tracks.list.size >= 4);
      const b64 = (p) => readFileSync(p).toString('base64');
      await page.evaluate(async ([one, a, b]) => {
        const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
        const root = await navigator.storage.getDirectory();
        const put = async (dir, n, s) => {
          const w = await (await dir.getFileHandle(n, { create: true })).createWritable();
          await w.write(bytes(s));
          await w.close();
        };
        await put(root, 'kept-one.wav', one);
        const dir = await root.getDirectoryHandle('Music test', { create: true });
        await put(dir, 'folder-a.wav', a);
        await put(dir, 'folder-b.wav', b);
        window.showOpenFilePicker = async () => [await root.getFileHandle('kept-one.wav')];
        window.showDirectoryPicker = async () => dir;
      }, [b64(`${FILES}/kept-one.wav`), b64(`${FILES}/folder/folder-a.wav`), b64(`${FILES}/folder/folder-b.wav`)]);
      await page.click('pd-tracks dj-button[name="files"] button');
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'kept-one.wav'));
      await page.click('pd-tracks dj-button[name="folder"] button');
    } else {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('pd-tracks dj-button[name="files"] button')]);
      await chooser.setFiles(picked);
      await until(page, () => window.patchdeck.tracks.list.size >= 4);
      const [dirChooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('pd-tracks dj-button[name="folder"] button')]);
      await dirChooser.setFiles(`${FILES}/folder`).catch(() => dirChooser.setFiles([`${FILES}/folder/folder-a.wav`, `${FILES}/folder/folder-b.wav`]));
    }
    await until(page, () => [...window.patchdeck.tracks.list.values()].filter((e) => e.name.startsWith('folder-')).length === 2);
    check(name, 'a whole folder adds its music', true, chromiumLike ? 'a kept folder handle' : 'a folder through the file input, for this visit');
    const dropped = wav(3, { mid: 700 }).toString('base64');
    await page.evaluate((s) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'dropped.wav', { type: 'audio/wav' }));
      const el = document.querySelector('pd-tracks');
      for (const type of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, dropped);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'dropped.wav'));
    const listed = await names(page);
    const want = ['test-track.wav', 'clip.mp4', 'alac-track.m4a', 'alac-96k.m4a', 'alac-mono.m4a', 'song-eac3.m4a', 'cut.mp3', 'broken.mp3', 'genesis.wav', 'folder-a.wav', 'folder-b.wav', 'dropped.wav', ...(chromiumLike ? ['kept-one.wav'] : [])];
    check(name, 'add by picker, folder and drop; a text file is left out', want.every((n) => listed.includes(n)) && !listed.includes('notes.txt'), listed.join(', '));
    await until(page, () => ['test-track.wav', 'alac-track.m4a', 'alac-96k.m4a', 'alac-mono.m4a'].every((n) => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === n)?.querySelector('.pd-tr-len').textContent), null, 15000).catch(() => {});
    const lengths = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.querySelector('.pd-tr-len').textContent])));
    check(name, 'lengths from the files\' headers (Apple Lossless from its MP4 header, since a media element gives none)', lengths['test-track.wav'] === '0:20' && lengths['clip.mp4'] === '0:06' && lengths['alac-track.m4a'] === '0:07' && lengths['alac-96k.m4a'] === '0:04' && lengths['alac-mono.m4a'] === '0:07', JSON.stringify(lengths));
    const licences = await page.evaluate(async () => {
      const text = async (/** @type {string} */ p) => (await fetch(p)).text();
      const sw = await text('sw.js');
      return { apache: /Apache License\s+Version 2\.0, January 2004[\s\S]*END OF TERMS AND CONDITIONS/.test(await text('licenses/Apache-2.0.txt')), apple: (await text('licenses/NOTICE-web-audio-kit.txt')).includes('Copyright (c) 2011 Apple Inc. All rights reserved.'), kept: sw.includes('./licenses/Apache-2.0.txt') && sw.includes('./licenses/NOTICE-web-audio-kit.txt') };
    });
    check(name, 'the Apache-2.0 text and the notice with Apple\'s copyright line are served with the app and kept offline', licences.apache && licences.apple && licences.kept, JSON.stringify(licences));
    // Tracks are analysed in the worker as they are added; the test track's is the first. (It pulses twice a
    // second, but the tracker may read a related tempo: the checks below follow the grid it gives.)
    const state0 = await analysed(page, 'test-track.wav');
    const beatRow = await rowOf(page, 'test-track.wav').locator('.pd-tr-beat').textContent();
    check(name, 'tracks are analysed once added: the test track\'s row shows its tempo', state0 === 'done' && /^\d+\.\d BPM/.test(beatRow), `${state0}: "${beatRow}"`);

    // --- start, load, play ---
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    check(name, 'one Start tap starts the sound', true, await page.evaluate(() => `${window.patchdeck.sound.ctx.sampleRate} Hz, module handed over as ${window.patchdeck.sound.engine.handoff}`));
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    const a0 = await deckOf(page, 'deck:A');
    check(name, 'load a generated test track onto deck A', a0.title === 'test-track' && Math.abs(a0.seconds - 20) < 0.01, `${a0.seconds.toFixed(3)} s`);
    const over = await page.evaluate(() => { const t = window.patchdeck.rig.get('deck:A').deck.track; return { columns: t.columns, perBeat: t.columns / t.beats, grid: t.grid, bpm: t.bpm }; });
    check(name, 'with its beat grid at once: the whole-track bar is drawn from the analysis, 24 columns a beat', over.grid && Math.abs(over.perBeat - 24) < 0.05, JSON.stringify(over));
    const per = 60 / over.bpm; // seconds a beat
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await sleep(700); // real time: the deck plays, and the lights rise to its sound
    const p1 = (await reading(page, 'deck:A')).position;
    await sleep(500); // the window the speed is measured over
    const p2 = (await reading(page, 'deck:A')).position;
    const rate = (p2 - p1) / 0.5 / (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate));
    check(name, 'Play: the deck plays (its place moves at its speed)', rate > 0.8 && rate < 1.2, `${rate.toFixed(3)} s of track per second`);
    const lit = await page.evaluate(() => window.patchdeck.rig.get('master').out);
    check(name, 'the engine\'s readings light the master', lit.low > 0.3 && lit.mid > 0.3, `low ${lit.low.toFixed(2)}, mid ${lit.mid.toFixed(2)}, high ${lit.high.toFixed(2)}`);
    const awake = await page.evaluate(() => window.patchdeck.awake.held);
    check(name, 'the screen wake lock while playing (measured, not required)', true, awake ? 'held' : 'not held (refused by this browser or not offered)');

    // --- the level: keys, a drag, both skins ---
    const rmsBefore = await page.evaluate(() => window.patchdeck.rig.get('master').rms);
    await page.focus('dj-master dj-knob[name="level"] input');
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
    const lv = await control(page, 'master', 'level');
    const gain = await engineValue(page, 'master', 0, 'gain');
    await sleep(400); // the level's glide and the meter's memory of the sound before it
    const rmsAfter = await page.evaluate(() => window.patchdeck.rig.get('master').rms);
    check(name, 'set the level with the keys: the engine follows and the sound is quieter', lv < 0.5 && Math.abs(gain - gainOf(lv)) < 1e-12 && rmsAfter < rmsBefore, `level ${lv.toFixed(3)}, gain ${gain.toFixed(4)}, RMS ${rmsBefore.toFixed(4)} -> ${rmsAfter.toFixed(4)}`);
    const knob = page.locator('dj-master dj-knob[name="level"] .dj-c-body');
    await drag(page, knob, 70);
    const lv2 = await control(page, 'master', 'level');
    check(name, 'the level, slider skin: a drag to the right raises it', lv2 > lv, `${lv.toFixed(3)} -> ${lv2.toFixed(3)}`);
    await page.click('#settings summary');
    await page.getByRole('radio', { name: 'Knobs' }).click();
    const skin = await page.evaluate(() => document.documentElement.getAttribute('data-dj-controls'));
    await page.click('#settings summary'); // the open panel lies over the desk, and may cover the knob
    await drag(page, knob, 40, -40);
    const lv3 = await control(page, 'master', 'level');
    check(name, 'the level, knob skin (a choice): a drag up and right raises it', skin === 'knobs' && lv3 > lv2, `${lv2.toFixed(3)} -> ${lv3.toFixed(3)}`);
    await wheelOn(page, knob, false);
    const lv4 = await control(page, 'master', 'level');
    check(name, 'the level, knob skin: one notch of the wheel down after the pointer rests is one step, and the engine follows', Math.abs(lv3 - lv4 - 0.025) < 1e-9 &&Math.abs((await engineValue(page, 'master', 0, 'gain')) - gainOf(lv4)) < 1e-12, `${lv3.toFixed(3)} -> ${lv4.toFixed(3)}`);
    await page.click('#settings summary');
    await page.getByRole('radio', { name: 'Sliders' }).click();
    await page.focus('dj-master dj-knob[name="level"] input');
    await page.keyboard.press('Delete'); // back to the default, 0 dB
    check(name, 'Delete puts the level back to 0 dB', (await control(page, 'master', 'level')) === 0.5);
    await page.click('#settings summary');
    const levelKey = 'dj-master dj-knob[name="level"] input';
    await wheelOn(page, knob);
    const lv5 = await control(page, 'master', 'level');
    check(name, 'the level, slider skin: one notch of the wheel after the pointer rests is one step, and the engine follows', lv5 === 0.525 && Math.abs((await engineValue(page, 'master', 0, 'gain')) - gainOf(lv5)) < 1e-12, `0.5 -> ${lv5}`);
    await page.focus(levelKey);
    await page.keyboard.press('Delete');
    // A double click near the quiet end goes back to 0 dB, and the engine never hears the quiet place on the way (DESIGN.md 2).
    const lvClick = await doubleClickHeard(page, knob, ['master', 'level'], [0, 'gain'], 0.08);
    check(name, 'a double click on the level: back to 0 dB, and the engine never hears the clicked place', lvClick.home === 0.5 && lvClick.double.every((g) => g === 1) && lvClick.early.length === 0 && lvClick.single.length === 1 && lvClick.single[0] < 0.5, `double click sent ${JSON.stringify(lvClick.double)}; then one click sent ${JSON.stringify(lvClick.early)} at once and ${JSON.stringify(lvClick.single.map((g) => +g.toFixed(4)))} after the double-click window`);
    await page.focus(levelKey);
    await page.keyboard.press('Delete');

    // --- the place in the track (by the beats of its grid) ---
    const bar = page.locator('dj-deck[module="deck:A"] dj-wave[name="over"]');
    const bb = await bar.boundingBox();
    const heardAt = async () => (await reading(page, 'deck:A')).position / (await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate));
    await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height / 2);
    await sleep(600); // past the double-click window (350 ms), then the engine lands there; it plays on meanwhile
    const placed = await deckOf(page, 'deck:A');
    const middle = await page.evaluate(() => { const t = window.patchdeck.rig.get('deck:A').deck.track; return (t.t0 + t.seconds) / 2; }); // the middle of the bar: from the bar start before the track to its end
    const heard = await heardAt();
    check(name, 'a tap on the whole-track bar moves the place (deck and engine agree)', Math.abs(placed.time - middle) < 1.5 && Math.abs(heard - placed.time) < 0.3, `deck ${placed.time.toFixed(2)} s, engine ${heard.toFixed(2)} s, the middle of the bar ${middle.toFixed(2)} s`);
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    const k0 = (await deckOf(page, 'deck:A')).beat;
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await drawn(page);
    const k1 = (await deckOf(page, 'deck:A')).beat;
    const said = await page.getAttribute('dj-deck[module="deck:A"] dj-wave[name="over"] input', 'aria-valuetext');
    check(name, 'the arrow keys move the place a beat each, said in bars and beats', k1 - k0 > 4.5 && k1 - k0 < 6 && /^Bar \d+, beat [1-4] of \d+ bars$/.test(said ?? ''), `${(k1 - k0).toFixed(2)} beats; "${said}"`);
    // The wheel moves the place only while the slider has the focus: a seek is heard.
    const wheelPlace = async () => {
      const [b0, t] = [(await deckOf(page, 'deck:A')).time, Date.now()];
      await wheelOn(page, bar);
      await sleep(200); // a window: what the notch adds to the music's own run, or that it adds nothing
      return (await deckOf(page, 'deck:A')).time - b0 - (Date.now() - t) / 1000; // what the wheel added to the music's own run, in seconds
    };
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    const focusedJump = await wheelPlace();
    await page.evaluate(() => document.activeElement?.blur());
    const restedJump = await wheelPlace();
    check(name, 'the place: one notch of the wheel is a beat while it has the focus, and nothing when it has not', Math.abs(focusedJump - per) < 0.3 && Math.abs(restedJump) < 0.3, `with the focus ${focusedJump.toFixed(2)} s (a beat is ${per.toFixed(3)} s), without ${restedJump.toFixed(2)} s`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.focus('dj-deck[module="deck:A"] dj-wave[name="over"] input');
    await page.keyboard.press('Home'); // the 20 s track plays on from its start, through level 2's checks

    // --- Cue: paused away from the cue point, Cue sets the cue point on the nearest beat (the track has
    // a beat grid); while playing, Cue goes back there and waits ---
    const playKey = 'dj-deck[module="deck:A"] dj-button[name="play"] button';
    const cueKey = 'dj-deck[module="deck:A"] dj-button[name="cue"] button';
    await sleep(1300); // real time: the track plays on, away from its cue point
    await page.click(playKey); // pause
    await soon(page, STANDS, waitOn('deck:A'), 300);
    await drawn(page);
    const stopped = (await deckOf(page, 'deck:A')).beat;
    await page.click(cueKey);
    await soon(page, CUED, 'deck:A', 300);
    const cue0 = await deckOf(page, 'deck:A');
    const cueHeard = await heardAt();
    check(name, 'Cue while paused: the cue point is the beat nearest to where the deck stopped, and the engine is there', cue0.cue === Math.round(stopped) && Math.abs(cueHeard - cue0.cueTime) < 0.001, `paused at beat ${stopped.toFixed(4)}; cue point beat ${cue0.cue} (${cue0.cueTime.toFixed(4)} s); engine ${cueHeard.toFixed(4)} s`);
    await page.click(playKey);
    await sleep(1000); // real time: it plays on, away from the cue point
    await page.click(cueKey); // while playing: back to the cue point, and wait there
    await sleep(400); // a window: it goes back, and waits there
    const cued = await deckOf(page, 'deck:A');
    const cuedHeard = await heardAt();
    check(name, 'Cue while playing: back to the cue point, and it waits there', !cued.playing && Math.abs(cued.beat - cue0.cue) < 0.01 && Math.abs(cuedHeard - cue0.cueTime) < 0.05, `deck beat ${cued.beat.toFixed(4)}, engine ${cuedHeard.toFixed(4)} s, cue point ${cue0.cueTime.toFixed(4)} s, playing ${cued.playing}`);
    await page.click(playKey); // plays on, through level 2's checks

    // --- a too large file and a broken one: plain messages ---
    await page.evaluate(() => (window.patchdeck.row.maxFileMB = 0.001));
    await rowOf(page, 'folder-a.wav').locator('button[data-act="load"]').first().click();
    await until(page, () => /more than this device reads at once/.test(document.querySelector('pd-tracks [name="msg"]').textContent));
    check(name, 'a file larger than the device\'s limit gets a plain message', true, await msg(page));
    await page.evaluate(() => (window.patchdeck.row.maxFileMB = 1024));
    // a track longer than a deck holds is refused by its header's length, before it is read and decoded
    const minutesWere = await page.evaluate(() => [window.patchdeck.row.trackMinutes, (window.patchdeck.row.trackMinutes = 1)][0]);
    const said0 = Date.now();
    await rowOf(page, 'genesis.wav').locator('button[data-act="load"]').first().click();
    await until(page, () => /longer than a deck holds/.test(document.querySelector('pd-tracks [name="msg"]').textContent));
    const tookMs = Date.now() - said0;
    await page.evaluate((m) => (window.patchdeck.row.trackMinutes = m), minutesWere);
    check(name, 'a track longer than a deck holds (by its header) gets a plain message, and the deck keeps its track', (await deckOf(page, 'deck:A')).title === 'test-track', `${await msg(page)} (${tookMs} ms)`);
    await rowOf(page, 'broken.mp3').locator('button[data-act="load"]').first().click();
    await until(page, () => /cannot read the sound/.test(document.querySelector('pd-tracks [name="msg"]').textContent));
    check(name, 'a file the browser cannot decode gets a plain message', (await deckOf(page, 'deck:A')).title === 'test-track', await msg(page));
    await rowOf(page, 'song-eac3.m4a').locator('button[data-act="load"]').first().click();
    const named = await told(page, /song-eac3\.m4a” holds/);
    check(name, 'a file the browser cannot read is named: Dolby Digital Plus (E-AC-3) in .m4a', named === '“song-eac3.m4a” holds Dolby Digital Plus (E-AC-3), which this browser cannot read. It was not loaded.' && (await deckOf(page, 'deck:A')).title === 'test-track', named);
    await rowOf(page, 'cut.mp3').locator('button[data-act="load"]').first().click();
    const damaged = await told(page, /cut\.mp3” holds/);
    check(name, 'a damaged file of a format the browser plays (MP3 cut short) is not blamed on the browser', damaged === '“cut.mp3” holds MP3, which this browser plays, but its sound could not be read: the file may be damaged or cut short. It was not loaded.' && (await deckOf(page, 'deck:A')).title === 'test-track', damaged);
    // an Apple Lossless file longer than a deck holds is refused by its MP4 header, before it is read or decoded
    await page.evaluate(() => Object.assign(window.patchdeck, { via: '' }, { minutesWere: window.patchdeck.row.trackMinutes }) && (window.patchdeck.row.trackMinutes = 0.05));
    await rowOf(page, 'alac-track.m4a').locator('button[data-act="load"]').first().click();
    const longAlac = await told(page, /alac-track\.m4a” is longer than a deck holds/);
    const notDecoded = await page.evaluate(() => window.patchdeck.via === '');
    await page.evaluate(() => (window.patchdeck.row.trackMinutes = window.patchdeck.minutesWere));
    check(name, 'an Apple Lossless file longer than a deck holds is refused by its header, never decoded', notDecoded && (await deckOf(page, 'deck:A')).title === 'test-track', `${longAlac} (decoded: ${!notDecoded})`);
    // 96 kHz: 4 s fit a deck of 6 s in minutes, not in samples (a deck keeps it at 96 kHz): our reader
    // refuses it by the deck's room before it asks for memory, and the message names the rate
    await page.evaluate(() => Object.assign(window.patchdeck, { via: '' }) && (window.patchdeck.row.trackMinutes = 0.1));
    await rowOf(page, 'alac-96k.m4a').locator('button[data-act="load"]').first().click();
    const hires = await told(page, /alac-96k\.m4a” does not fit/);
    const hiresNotDecoded = await page.evaluate(() => window.patchdeck.via === '');
    await page.evaluate(() => (window.patchdeck.row.trackMinutes = window.patchdeck.minutesWere));
    check(name, 'a 96 kHz Apple Lossless file that fits a deck in minutes but not in samples is refused before decoding, and the message says why', hiresNotDecoded && /^“alac-96k\.m4a” does not fit a deck on this device: at 96 kHz it takes the room of 0\.\d minutes, more than the 0\.1 minutes a deck holds\. It was not loaded\.$/.test(hires) && (await deckOf(page, 'deck:A')).title === 'test-track', hires);

    // --- pictures of level 1, with a deck playing ---
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
      await shot(page, `${name}-level1-${w}x${h}`, { fullPage: m.form !== 'long' });
      check(name, `level 1: no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw && (m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
      const t = await smallTargets(page);
      check(name, `level 1: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
      const nums = await crowdedNumbers(page, 'dj-master dj-knob[name="level"]');
      check(name, `level 1: the master Level's numbers stand apart at ${w} by ${h}`, nums.shown.length >= 2 && nums.close.length === 0, nums.close.join('; ') || `shown: ${nums.shown.join(' ')}; the closest ${nums.least.toFixed(1)} px apart`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- level 2: two decks and the crossfader ---
    await page.getByRole('radio', { name: '2 Blend' }).click();
    await until(page, () => window.patchdeck.sound.made.has('cross') && window.patchdeck.sound.made.has('deck:B') && !window.patchdeck.sound.pending);
    const kept = await deckOf(page, 'deck:A');
    check(name, 'level 2: deck A keeps its track and keeps playing', kept.loaded && kept.playing, `${kept.title} at ${kept.beat.toFixed(1)} s`);
    const t0 = Date.now();
    await rowOf(page, 'genesis.wav').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 60000);
    const g = await deckOf(page, 'deck:B');
    check(name, 'load the owner\'s Genesis render onto deck B', g.title === 'genesis', `${g.seconds.toFixed(2)} s of sound, read, sent to the engine and measured for the overview in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    for (const [id, at] of [['deck:A', 0.1], ['deck:B', 0.6]]) { // both decks from a place where they sound (Genesis: 185 s on)
      const box = await page.locator(`dj-deck[module="${id}"] dj-wave[name="over"]`).boundingBox();
      await page.mouse.click(box.x + box.width * at, box.y + box.height / 2);
    }
    if (!(await deckOf(page, 'deck:A')).playing) await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await sleep(500); // real time: both decks play on from their new places
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('Home');
    await sleep(500); // the crossfader's glide and the meters' memory of the sound before it
    // The readings of all blocks come from one moment; the crossfader at an end passes that deck's sound exactly.
    const total = (r) => Math.hypot(r.low, r.mid, r.high);
    const same = (r, s) => Math.abs(total(r) - total(s)) <= 0.03 * total(s);
    const say = (r) => `${total(r).toFixed(4)} (low ${r.low.toFixed(4)}, mid ${r.mid.toFixed(4)}, high ${r.high.toFixed(4)})`;
    let [xr, ar, br] = await readingsOf(page, ['cross', 'deck:A', 'deck:B']);
    check(name, 'the crossfader at A (Home key): only deck A is heard', (await engineValue(page, 'cross', 0, 'x')) === 0 && total(ar) > 1e-4 && same(xr, ar) && !same(xr, br), `cross ${say(xr)}; A ${say(ar)}; B ${say(br)}`);
    await page.keyboard.press('End');
    await sleep(500); // as above
    [xr, ar, br] = await readingsOf(page, ['cross', 'deck:A', 'deck:B']);
    check(name, 'the crossfader at B (End key): only deck B is heard, and deck B is above the light floor', (await engineValue(page, 'cross', 0, 'x')) === 1 && total(br) > 10 ** (LIGHT_FLOOR_DB / 20) && same(xr, br) && !same(xr, ar), `x ${await engineValue(page, 'cross', 0, 'x')}; cross ${say(xr)}; A ${say(ar)}; B ${say(br)}`);
    const run = await page.locator('dj-crossfader dj-fader .dj-c-body').boundingBox();
    await drag(page, page.locator('dj-crossfader dj-fader .dj-c-body'), -(run.width - 4), 0, 0.99); // from the B end to the A end, inside the window
    const xv = await control(page, 'cross', 'value');
    check(name, 'the crossfader, a drag toward A', xv < 0.05 && (await engineValue(page, 'cross', 0, 'x')) === xv, `value ${xv.toFixed(3)}`);
    const xFader = page.locator('dj-crossfader dj-fader .dj-c-body');
    await wheelOn(page, xFader);
    const xw = await control(page, 'cross', 'value');
    check(name, 'the crossfader: one notch of the wheel after the pointer rests is one step, and the engine follows', Math.abs(xw - xv - 0.01) < 1e-9 && (await engineValue(page, 'cross', 0, 'x')) === xw, `${xv.toFixed(3)} -> ${xw.toFixed(3)}`);
    const xClick = await doubleClickHeard(page, xFader, ['cross', 'value'], [0, 'x'], 0.3);
    check(name, 'a double click on the crossfader: back to the middle, and the engine never hears the clicked place', xClick.home === 0.5 && xClick.double.every((x) => x === 0.5) && xClick.double.length === 1 && xClick.early.length === 0 && xClick.single.length === 1 && xClick.single[0] > 0.1 && xClick.single[0] < 0.45,`double click sent ${JSON.stringify(xClick.double)}; then one click sent ${JSON.stringify(xClick.early)} at once and ${JSON.stringify(xClick.single.map((x) => +x.toFixed(3)))} after the double-click window`);
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('Home');
    await page.getByRole('radio', { name: 'Sharp' }).click();
    const sharp = await engineValue(page, 'cross', 0, 'curve');
    await page.keyboard.press('ArrowLeft');
    const smooth = await engineValue(page, 'cross', 0, 'curve');
    check(name, 'the curve: a tap on Sharp, an arrow back to Smooth', sharp === 1 && smooth === 0 && (await control(page, 'cross', 'curve')) === 'smooth', `after the tap ${sharp}, after the arrow ${smooth}; focus on ${await page.evaluate(() => document.activeElement?.textContent?.trim())}`);

    // --- the limiter, a power switch, the sound of a video, unload ---
    await page.click('dj-master dj-button[name="limit"] button');
    const off = await engineValue(page, 'master', 1, 'on');
    await page.keyboard.press('Enter');
    const on = await engineValue(page, 'master', 1, 'on');
    check(name, 'the Limiter switch (a tap, then Enter)', off === 0 && on === 1);
    await page.click('dj-deck[module="deck:B"] .dj-power');
    await sleep(300); // the fade out and the meter's memory of the sound before it
    const silentB = await reading(page, 'deck:B');
    const powerOff = await engineValue(page, 'deck:B', 0, 'on');
    await page.click('dj-deck[module="deck:B"] .dj-power');
    check(name, 'a deck\'s power switch: off is silent', powerOff === 0 && silentB.low + silentB.mid + silentB.high < 1e-6, `B low ${silentB.low}`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button'); // pause B
    await rowOf(page, 'clip.mp4').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.title === 'clip' && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 30000);
    const v = await deckOf(page, 'deck:B');
    check(name, 'the sound of a video file (MP4: H.264 picture, AAC sound) plays on a deck', Math.abs(v.seconds - 6) < 0.1, `${v.seconds.toFixed(3)} s`);
    // Apple Lossless: the browser's decoder refuses it, the kit's reader reads it (in a worker), and it plays
    await rowOf(page, 'alac-track.m4a').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.title === 'alac-track' && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 30000);
    const al = await deckOf(page, 'deck:B');
    const alVia = await page.evaluate(() => window.patchdeck.via);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await soon(page, PLAYS, waitOn('deck:B'), 300);
    const b0 = (await reading(page, 'deck:B')).position;
    await sleep(700); // the window its place moves in
    const b1 = (await reading(page, 'deck:B')).position;
    const alPlaying = (await deckOf(page, 'deck:B')).playing;
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button'); // pause B
    check(name, 'an Apple Lossless (ALAC) .m4a, which the browser cannot read, loads through the kit\'s reader and plays on a deck', alVia === 'alac reader' && Math.abs(al.seconds - 7) < 0.001 && alPlaying && b1 > b0, `read by the ${alVia}; ${al.seconds.toFixed(3)} s; the place moved ${b0} -> ${b1}`);
    // mono: a deck holds twice as long of it; 7 s of mono at 48 kHz load on a deck of 4.5 s (1.56 times its minutes)
    await page.evaluate(() => Object.assign(window.patchdeck, { via: '' }, { minutesWere: window.patchdeck.row.trackMinutes }) && (window.patchdeck.row.trackMinutes = 0.075));
    await rowOf(page, 'alac-mono.m4a').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.title === 'alac-mono' && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 30000).catch(() => {});
    const mono = await deckOf(page, 'deck:B');
    const monoSaid = await msg(page);
    await page.evaluate(() => (window.patchdeck.row.trackMinutes = window.patchdeck.minutesWere));
    check(name, 'a mono Apple Lossless file between 1.1 and 2 times a deck\'s minutes loads (a deck holds twice as long of mono)', mono.title === 'alac-mono' && mono.loaded && Math.abs(mono.seconds - 7) < 0.001 && (await page.evaluate(() => window.patchdeck.via)) === 'alac reader', `${mono.seconds?.toFixed(3)} s; ${monoSaid}`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="unload"] button');
    check(name, 'Unload takes the track off the deck', !(await deckOf(page, 'deck:B')).loaded);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    check(name, 'Play on an empty deck says so and does not play', !(await deckOf(page, 'deck:B')).playing);
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.loaded);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('PageUp');

    // --- pictures, sideways scroll, reduced motion, the keyboard walk ---
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form, touch: document.documentElement.hasAttribute('data-dj-touch') }));
      await shot(page, `${name}-${w}x${h}`, { fullPage: m.form !== 'long' });
      check(name, `no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw, `${m.sw} / ${m.cw}${m.touch ? ', whole hands' : ''}`);
      if (m.form === 'long') check(name, 'the long form: one row, nothing scrolls', m.sh <= m.ch, `${m.sh} / ${m.ch}`);
      const t = await smallTargets(page);
      check(name, `no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    check(name, 'keyboard walk: every stop shows its focus ring and is on screen', bad.length === 0, bad.length ? bad.join('; ') : `${stops.length} stops`);
    const reached = new Set(stops.map((s) => s.where));
    const kinds = new Set(stops.map((s) => s.kind));
    check(name, 'keyboard walk: every module is reached', ['header', 'deck:A', 'deck:B', 'cross', 'master', 'tracks'].every((w) => reached.has(w)), [...reached].join(', '));
    check(name, 'keyboard walk: every kind of control is reached', ['dj-knob', 'dj-fader', 'dj-place', 'dj-button', 'dj-choice', 'power switch', 'list key', 'checkbox', 'summary'].every((k) => kinds.has(k)), [...kinds].join(', '));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await soon(page, () => !document.getElementById('system').hidden, null, 200);
    const calm = await page.evaluate(() => ({ shown: !document.getElementById('system').hidden, pressed: document.querySelector('#pause').pressed }));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    check(name, 'the system\'s reduced motion is followed (the page says so)', calm.shown, JSON.stringify(calm));

    // --- fast music: no light flashes (DESIGN.md section 2); the four body colours ---
    await page.setInputFiles('pd-tracks input[name="pick"]', RATES.map((r) => `${FILES}/beats-${r}.wav`));
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-8.wav'));
    await page.focus('dj-crossfader dj-fader input');
    await page.keyboard.press('Delete'); // the middle: both decks are heard
    for (const colour of ['Putty', 'Graphite', 'Clay', 'Olive']) {
      await page.click('#settings summary');
      await page.getByRole('radio', { name: colour }).click();
      await page.click('#settings summary');
      const theme = await page.evaluate(() => document.documentElement.dataset.djTheme);
      check(name, `a tap on the body colour ${colour}`, theme === colour.toLowerCase(), theme);
      if (colour === 'Putty' || colour === 'Olive') for (const rate of RATES) await flashCheck(page, name, rate, `${colour}, 1280 by 800`);
    }
    for (const [w, h] of [[3440, 1080], [1080, 1920]]) {
      await sizeTo(page, w, h);
      await flashCheck(page, name, 4, `Olive, ${w} by ${h}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- reload: the list comes back ---
    const beforeReload = await names(page);
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.tracks.list.size > 0);
    const back = await names(page);
    const statuses = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.dataset.status])));
    check(name, 'reload: the list comes back (names, lengths, fingerprints from IndexedDB)', beforeReload.join() === back.join(), JSON.stringify(statuses));
    const colour = await page.evaluate(() => [document.documentElement.dataset.djTheme, document.getElementById('theme').value]);
    check(name, 'reload: the body colour chosen last (Olive) is kept', colour[0] === 'olive' && colour[1] === 'olive', colour.join(', '));
    await page.click('#settings summary');
    await page.getByRole('radio', { name: 'System' }).click();
    await page.click('#settings summary');
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    if (chromiumLike) {
      // (a track of a kept folder gets no copy by itself: the browser keeps access to its folder)
      check(name, 'reload: a picked file is read from the copy the Library kept, with no question; a kept folder needs no picking', statuses['kept-one.wav'] === 'stored' && ['folder', 'ready'].includes(statuses['folder-a.wav']), `kept-one: ${statuses['kept-one.wav']}, folder-a: ${statuses['folder-a.wav']}`);
      await rowOf(page, 'kept-one.wav').locator('button[data-act="load"]').first().click();
    } else {
      check(name, 'reload: a browser that cannot keep access to a file reads it from the copy the Library kept', statuses['test-track.wav'] === 'stored', `test-track: ${statuses['test-track.wav']}`);
      await rowOf(page, 'test-track.wav').locator('button[data-act="load"]').first().click();
    }
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    check(name, 'after a reload a track loads and plays again', (await deckOf(page, 'deck:A')).playing, (await deckOf(page, 'deck:A')).title);

    // --- remove: one, a playing one, several, all ---
    await rowOf(page, 'dropped.wav').locator('button[data-act="remove"]').click();
    const said1 = await told(page, /Removed “dropped\.wav”/);
    check(name, 'remove one track; the list says the file stays', !(await names(page)).includes('dropped.wav') && /still on your device/.test(said1), said1);
    const onA = (await deckOf(page, 'deck:A')).title;
    await rowOf(page, `${onA}.wav`).locator('button[data-act="remove"]').click();
    await told(page, new RegExp(`Removed “${onA}\\.wav”`));
    const q1 = (await reading(page, 'deck:A')).position;
    await sleep(500); // the window its place must move in
    const q2 = (await reading(page, 'deck:A')).position;
    check(name, 'a track playing on a deck keeps playing after it is removed from the list', (await deckOf(page, 'deck:A')).playing && q2 > q1, `${onA}: ${q1} -> ${q2}`);
    const boxes = page.locator('pd-tracks li input[type="checkbox"]');
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    const left = (await names(page)).length;
    await page.click('pd-tracks button[name="chosen"]');
    await told(page, /Removed 2 tracks/);
    check(name, 'remove several chosen tracks', (await names(page)).length === left - 2, `${left} -> ${(await names(page)).length}`);
    if (chromiumLike) {
      // A track removed from a kept folder stays removed: after a reload (the folder is read again at
      // once) and a load from that folder. Adding the folder again on purpose brings it back.
      await rowOf(page, 'folder-b.wav').locator('button[data-act="remove"]').click();
      await told(page, /Removed “folder-b\.wav”/);
      await page.reload();
      await ready(page);
      await until(page, () => window.patchdeck.tracks.list.size > 0);
      await rowOf(page, 'folder-a.wav').locator('button[data-act="load"]').first().click();
      await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.title === 'folder-a' && window.patchdeck.rig.get('deck:A').deck.track.loaded);
      const shown = await names(page);
      const stored = await page.evaluate(async () => (await window.patchdeck.tracks.store.all('tracks')).map((e) => e.name));
      check(name, 'a track removed from a kept folder stays removed (a reload, then a load from that folder)', shown.includes('folder-a.wav') && !shown.includes('folder-b.wav') && !stored.includes('folder-b.wav'), shown.join(', '));
      await page.evaluate(() => (window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Music test')));
      await page.click('pd-tracks dj-button[name="folder"] button');
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'folder-b.wav'));
      check(name, 'adding that folder again on purpose brings the removed track back', true, (await names(page)).join(', '));
      check(name, 'the same folder picked again (a new handle) is kept once: the browser says it is the same', (await page.evaluate(() => window.patchdeck.tracks.folders.length)) === 1);
      // a different folder with the same name (as on a USB drive) is kept beside the first
      await page.evaluate(async (c) => {
        const root = await navigator.storage.getDirectory();
        const usb = await (await root.getDirectoryHandle('usb', { create: true })).getDirectoryHandle('Music test', { create: true });
        const w = await (await usb.getFileHandle('usb-c.wav', { create: true })).createWritable();
        await w.write(Uint8Array.from(atob(c), (ch) => ch.charCodeAt(0)));
        await w.close();
        window.showDirectoryPicker = async () => usb;
      }, wav(2, { mid: 900 }).toString('base64'));
      await page.click('pd-tracks dj-button[name="folder"] button');
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'usb-c.wav'));
      const keptNames = await page.evaluate(() => window.patchdeck.tracks.folders.map((f) => f.name));
      check(name, 'a different folder with the same name is kept beside the first', keptNames.length === 2 && keptNames.every((n) => n === 'Music test'), keptNames.join(', '));
      // folder-a.wav leaves its folder outside the app: after a reload its row says so, and Pick file reads it again
      await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('Music test')).removeEntry('folder-a.wav'));
      await page.reload();
      await ready(page);
      await until(page, () => document.querySelector('pd-tracks li[data-status="missing"]'));
      const leftSaid = await rowOf(page, 'folder-a.wav').locator('.pd-tr-state').textContent();
      const leftStatus = await rowOf(page, 'folder-a.wav').getAttribute('data-status');
      const [pickA] = await Promise.all([page.waitForEvent('filechooser'), rowOf(page, 'folder-a.wav').locator('button[data-act="find"]').click()]);
      await pickA.setFiles(`${FILES}/folder/folder-a.wav`);
      await until(page, () => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === 'folder-a.wav')?.dataset.status === 'ready');
      const rows = await page.$$eval('pd-tracks li', (lis) => Object.fromEntries(lis.map((li) => [li.querySelector('.pd-tr-name').textContent, li.dataset.status])));
      check(name, 'a file that left its kept folder: after a reload its row says so, and Pick file reads it again', leftStatus === 'missing' && /pick the file again/.test(leftSaid) && rows['folder-b.wav'] === 'ready' && rows['usb-c.wav'] === 'ready', `"${leftSaid}"; then ${JSON.stringify(rows)}`);
      const focusAfter = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? '');
      check(name, 'after Pick file the focus stays on its row (the row\'s new first key)', /^Load folder-a\.wav onto deck/.test(focusAfter), `the focus is on ${focusAfter}`);
    }
    await page.click('pd-tracks button[name="clear"]');
    const armed = await page.textContent('pd-tracks button[name="clear"]');
    await page.click('pd-tracks button[name="clear"]');
    await until(page, () => window.patchdeck.tracks.list.size === 0);
    check(name, 'remove all (asks for a second press)', /Press again/.test(armed), armed);
    await page.reload();
    await ready(page);
    await sleep(500); // a window: no removed track may come back in it
    check(name, 'after a reload the removed tracks stay removed', (await page.locator('pd-tracks li').count()) === 0);

    // --- offline after the first visit ---
    const sw = await page.evaluate(async () => {
      if (!navigator.serviceWorker) return 'no service worker';
      await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10000))]);
      return navigator.serviceWorker.controller ? 'controls the page' : 'registered';
    });
    await context.setOffline(true);
    let offline = '';
    try {
      await page.reload();
      await ready(page);
      await page.click('#start button');
      await until(page, () => !!window.patchdeck.sound, null, 15000);
      offline = 'the page loaded and the sound started';
    } catch (err) {
      offline = `failed: ${err.message.split('\n')[0]}`;
    }
    await context.setOffline(false);
    check(name, 'offline after the first visit: the app opens and the sound starts', offline.startsWith('the page'), `${sw}; ${offline}`);
  } catch (err) {
    check(name, 'the run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  const expected = consoleErrors.filter((t) => /broken\.mp3|decod|Media resource|blob:/i.test(t));
  check(name, 'no script errors', errors.length === 0, errors.join(' | ') || `console: ${consoleErrors.length - expected.length} unexpected, ${expected.length} from the broken test file`);
  if (consoleErrors.length > expected.length) check(name, 'no unexpected console errors', false, consoleErrors.filter((t) => !expected.includes(t)).join(' | '));
  await browser.close();
  const after = Object.entries(before).filter(([p, s]) => JSON.stringify(state(p)) !== JSON.stringify(s)).map(([p]) => p);
  check(name, 'every file used is untouched (size, time and SHA-256)', after.length === 0, after.join(', ') || `${Object.keys(before).length} files`);
}

/** A deck's place as the engine last read it, in seconds of its track. */
const heardOf = (page, id) => page.evaluate((i) => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get(i).blocks[0]).position / window.patchdeck.rig.get(i).deck.track.sampleRate; }, id);

/**
 * Both decks from one reading of the engine (the same frame): each one's place in seconds of its track
 * with the true tempo and first beat of its test track, their tempos as they play, and their places in
 * the beats of their own grids. `apart` gives how far their beats are apart, in ms: by the true beats,
 * and by the two grids.
 */
const together = async (page) => {
  const x = await page.evaluate((tracks) => {
    const { sound: s, rig } = window.patchdeck;
    const [a, b] = ['deck:A', 'deck:B'].map((i) => rig.get(i).deck);
    const [ra, rb] = ['deck:A', 'deck:B'].map((i) => s.engine.reading(s.made.get(i).blocks[0]));
    return {
      same: ra.frame === rb.frame,
      a: { time: ra.position / a.track.sampleRate, ...tracks[0] },
      b: { time: rb.position / b.track.sampleRate, ...tracks[1], rate: b.rate },
      tempos: [a.track.bpm * a.rate, b.track.bpm * b.rate],
      grids: [a.beatAt(ra.position), b.beatAt(rb.position), 60 / (b.track.bpm * b.rate)],
    };
  }, MATCH.map(({ bpm, first }) => ({ bpm, first })));
  const d = x.grids[0] - x.grids[1];
  return { ...x, truth: trueOffsetMs(x.a, x.b), grid: (d - Math.round(d)) * x.grids[2] * 1000 };
};

/**
 * Level 4, Match (form-4 decks, each through its EQ, filter and channel to the crossfader and the
 * master): the analysis in its worker while the page keeps drawing, tempo and key, a grid that arrives
 * while its track plays, Sync against the true beats of two tracks of known tempo, the whole path from
 * deck to master in the engine and the master's two meters, the nudge by pointer and by keys, a hand on
 * the Tempo fader, a Tempo reading by click and by arrows, the close-up waveform against the sound's own
 * clock for 60 s, flashing, pictures, the keyboard, a reload that uses the kept analyses, and the
 * waveform of a track whose analysis cannot come.
 */
async function wavesRun(name, type, launch) {
  const browser = await type.launch(launch);
  check(name, 'browser (level 4, Match)', true, `${name} ${browser.version()}, Playwright, muted`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const [A, B] = MATCH;
  const said = () => page.evaluate(() => document.querySelector('[role="status"].dj-sr')?.textContent ?? '');
  // what a deck shows when it is looked at: a module off screen does not draw (the desk of level 4 is taller than the window)
  const shown = async (deck) => {
    await page.locator(`dj-deck[module="${deck}"] dj-readout[name="bpm"]`).scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return page.evaluate((m) => ['bpm', 'tone'].map((n) => document.querySelector(`dj-deck[module="${m}"] dj-readout[name="${n}"] .dj-r-value`).textContent.replace(/\s+/g, ' ').trim()), deck);
  };
  try {
    await page.goto(`${URL_}?level=4`);
    await ready(page);
    const parts = await page.evaluate(() => ['deck:A', 'deck:B'].every((d) => ['tempo', 'slower', 'faster', 'sync', 'wave', 'bpm', 'tone'].every((n) => document.querySelector(`dj-deck[module="${d}"] [name="${n}"]`))));
    check(name, 'form-4 decks: the Tempo fader with its two nudge keys, Sync, tempo, key and the close-up waveform', parts);

    // --- tracks are analysed in a worker while the page keeps drawing: the longest gap between two frames.
    // The sound starts first, so the stretch holds the analyses and the two decks' loading and playing:
    // in Firefox the first start of the sound pauses the page by itself (Patchdeck 0.1 does so too; with
    // nothing else going on, gaps of 191, 94 and 186 ms in three runs, and 265, 252 and 108 ms with a
    // track being added, on 10 Dec 2026) ---
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    await sleep(500); // the pause of the sound's own first start is over: it is not part of the stretch
    await page.evaluate(() => {
      const p = (window.pauses = { most: 0, frames: 0, longest: 0, stop: false });
      let last = performance.now();
      const tick = (now) => {
        p.most = Math.max(p.most, now - last);
        p.frames += 1;
        last = now;
        if (!p.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) new PerformanceObserver((list) => list.getEntries().forEach((e) => (p.longest = Math.max(p.longest, e.duration)))).observe({ type: 'longtask' });
    });
    const t0 = Date.now();
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${A.name}`, GENESIS]);
    await analysed(page, A.name);
    const running = await page.evaluate((g) => window.patchdeck.analyses.state(g), await idOf(page, 'genesis.wav'));
    // the second track is added while Genesis is analysed, and loaded at once: it plays before its analysis
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${B.name}`]);
    await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), B.name);
    await rowOf(page, A.name).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await rowOf(page, B.name).locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.track.loaded));
    await drawn(page);
    const [a1, b1, shownA, shownB] = [await deckOf(page, 'deck:A'), await deckOf(page, 'deck:B'), await shown('deck:A'), await shown('deck:B')];
    check(name, 'a track with its analysis has its beat grid at once: tempo with one decimal, "as analysed" until a reading is chosen, and the key shown', a1.grid && a1.bpm === 120 && shownA[0] === '120.0 BPM, as analysed' && shownA[1] === 'Am', `deck A: ${shownA.join('; ')}`);
    check(name, 'a track loaded before its analysis says so in words', running === 'running' && !b1.analysed && !b1.grid && /being analysed/.test(shownB[0]), `Genesis ${running}; deck B: ${shownB.join('; ')}`);
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    // The + nudge of deck B is held with the Space key while B's analysis arrives: the deck is not built
    // again, so the key keeps the focus, and letting go ends the nudge (a rebuild had lost both)
    await page.focus('dj-deck[module="deck:B"] dj-button[name="faster"] button');
    await page.keyboard.down('Space');
    const marked = await page.evaluate(() => (document.activeElement.dataset.mark = 'held'));
    await until(page, () => window.patchdeck.rig.get('deck:B').deck.track.analysed, null, 120000);
    await sleep(300); // a window: a deck built again in it would lose the key and the focus
    const during = await page.evaluate(() => ({ kept: document.activeElement?.dataset.mark === 'held' && document.activeElement.isConnected, on: document.activeElement?.closest('dj-button')?.getAttribute('name') ?? document.activeElement?.tagName }));
    const rateBheld = await engineValue(page, 'deck:B', 0, 'rate');
    await page.keyboard.up('Space');
    await sleep(300); // a window: the nudge ends, and nothing comes after it
    const rateBlet = await engineValue(page, 'deck:B', 0, 'rate');
    check(name, 'its analysis arrives while a nudge is held: the deck keeps the focus on the key, and letting go comes back to the exact speed', marked && during.kept && rateBheld === 1 + NUDGE && rateBlet === 1, `focus on ${during.on}${during.kept ? ' (the same key)' : ' (another element)'}; speed held ${rateBheld}, let go ${rateBlet}`);
    const b2 = await deckOf(page, 'deck:B');
    const heardB = await heardOf(page, 'deck:B');
    check(name, 'its analysis arrives while it plays: the beat grid comes in and the deck stays where it is in the music', b2.grid && b2.bpm === 124 && b2.playing && b2.time > 1 && Math.abs(b2.time - heardB) < 0.1, `${b2.bpm} BPM at ${b2.time.toFixed(3)} s; the engine at ${heardB.toFixed(3)} s`);
    for (const n of ['genesis.wav', B.name]) await analysed(page, n);
    const p = await page.evaluate(() => Object.assign(window.pauses, { stop: true, runs: window.patchdeck.analyses.runs, worker: !!window.patchdeck.analyses.worker }));
    check(name, `three tracks analysed in a worker, one after the other, and the worker ended; the page never stopped for ${MOST_PAUSE_MS} ms or more`, p.runs === 3 && !p.worker && p.most < MOST_PAUSE_MS, `${p.runs} analyses (Genesis, 5 min 8 s, and two of 70 s) done ${((Date.now() - t0) / 1000).toFixed(1)} s after they were added, two decks loading and playing meanwhile; the longest gap between two frames ${p.most.toFixed(0)} ms over ${p.frames} frames${p.longest ? `; the longest task ${p.longest.toFixed(0)} ms` : ' (this browser reports no long tasks)'}`);
    const rows = await page.$$eval('pd-tracks li', (lis) => lis.map((li) => `${li.querySelector('.pd-tr-name').textContent}: ${li.querySelector('.pd-tr-beat').textContent}`));
    check(name, 'the list shows each track\'s tempo and key, in the deck\'s words ("as analysed" until a reading is chosen), and then its loudness', rows.some((r) => beforeLoudness(r) === `${A.name}: 120.0 BPM (as analysed), key Am`) && rows.some((r) => beforeLoudness(r) === `${B.name}: 124.0 BPM (as analysed), key Am`), rows.join('; '));

    // --- Sync: deck B takes deck A's tempo, and its beats are moved onto deck A's ---
    const before = await together(page);
    await page.click('dj-deck[module="deck:B"] dj-button[name="sync"] button');
    await until(page, () => window.patchdeck.rig.get('deck:B').controls.sync);
    await sleep(700); // real time: the move lands, and the beats stay together
    const after = await together(page);
    const syncSaid = await said();
    const pressed = await page.evaluate(() => document.querySelector('dj-deck[module="deck:B"] dj-button[name="sync"]').pressed);
    check(name, 'Sync: deck B takes deck A\'s tempo and their beats line up (against the two tracks\' true beats)', after.same && pressed && Math.abs(after.tempos[1] / after.tempos[0] - 1) < 1e-9 && Math.abs(after.grid) < 0.01 && Math.abs(after.truth) < 10 && /Sync to deck A, 120\.0 BPM; beats lined up/.test(syncSaid), `${after.tempos.map((t) => t.toFixed(9)).join(' and ')} BPM; beats apart before ${before.truth.toFixed(1)} ms, after ${after.truth.toFixed(2)} ms by the true beats (${after.grid.toExponential(1)} ms by the two grids); said "${syncSaid}"`);

    // --- the whole path at level 4: each deck through its EQ, filter and channel (two gains) to the crossfader, then the master ---
    const path = await page.evaluate(() => {
      const s = window.patchdeck.sound;
      const of = (id) => s.made.get(id)?.blocks ?? [];
      const ins = (block) => s.blocks.inputs(block);
      const chains = ['A', 'B'].map((d) => {
        const [[deck], [split], [filter], [trim, level]] = [`deck:${d}`, `eq:${d}`, `filter:${d}`, `ch:${d}`].map(of);
        return ins(split)[0] === deck && ins(filter)[0] === split && ins(trim)[0] === filter && ins(level)[0] === trim;
      });
      const [cross] = of('cross');
      const [gain, limiter] = of('master');
      const master = window.patchdeck.rig.get('master');
      return { chains, cross: ins(cross).join() === [of('ch:A')[1], of('ch:B')[1]].join(), master: ins(gain)[0] === cross && ins(limiter)[0] === gain && ins(0)[0] === limiter, rms: master.rms, lr: master.lr };
    });
    check(name, 'level 4: each deck goes through its EQ, filter and channel to the crossfader and the master, and the master\'s two meters show the sound', path.chains.every(Boolean) && path.cross && path.master && path.rms > 0.01 && path.lr?.length === 2 && path.lr.every((v) => v > 0.2), JSON.stringify(path));
    const lowOpen = await bandPower(page, 'ch:A', 'low');
    await page.click('dj-eq[module="eq:A"] dj-button[name="cut-low"] button');
    await sleep(100); // the cut's glide is over before its band is measured
    const lowCut = await bandPower(page, 'ch:A', 'low');
    await page.click('dj-eq[module="eq:A"] dj-button[name="cut-low"] button');
    const lowDepth = 10 * Math.log10(lowOpen / Math.max(lowCut, 1e-24));
    // (the match tracks' clap and chord leave sound near the 250 Hz crossover, which the meter's low band still reads: the test track's 60 Hz pulse went down by more than 30 dB at level 3)
    check(name, 'level 4: Cut Low on deck A\'s EQ takes the low band of what leaves its channel down by more than 10 dB while the decks play in sync', lowDepth > 10 && (await control(page, 'deck:B', 'sync')), `${lowDepth.toFixed(1)} dB down`);

    // --- the nudge: held by the pointer, then by the Space key; the speed comes back exactly ---
    const rateB = () => engineValue(page, 'deck:B', 0, 'rate');
    const base = await rateB();
    const plus = await pointOn(page.locator('dj-deck[module="deck:B"] dj-button[name="faster"]'));
    const n0 = await together(page);
    await page.mouse.move(plus.x, plus.y);
    await page.mouse.down();
    await sleep(600); // the nudge is held this long
    const bent = await rateB();
    await page.mouse.up();
    await sleep(300); // a window: the nudge ends, and nothing comes after it
    const back = await rateB();
    const n1 = await together(page);
    const stillSynced = await control(page, 'deck:B', 'sync');
    check(name, 'a nudge held with the pointer: 4 % faster, then exactly the speed before; Sync stays on', bent === base * (1 + NUDGE) && back === base && stillSynced, `speed ${base} -> ${bent} -> ${back}; deck B's beats moved ${(n0.truth - n1.truth).toFixed(1)} ms ahead`);
    await page.focus('dj-deck[module="deck:B"] dj-button[name="slower"] button');
    await page.keyboard.down('Space');
    await sleep(400); // the nudge is held this long
    const bentKey = await rateB();
    await page.keyboard.up('Space');
    await sleep(300); // a window: the nudge ends, and the key's click adds none
    const backKey = await rateB();
    check(name, 'a nudge held with the Space key: 4 % slower, then exactly the speed before (no extra nudge from its click)', bentKey === base * (1 - NUDGE) && backKey === base, `speed ${base} -> ${bentKey} -> ${backKey}`);
    // two clicks with no press (a screen reader's taps) 150 ms apart: the bend lasts from the second one
    const taps = await page.evaluate(([nudgeMs]) => new Promise((done) => {
      const { sound: s } = window.patchdeck;
      const rate = () => s.blocks.value(s.made.get('deck:B').blocks[0], 'rate');
      const key = document.querySelector('dj-deck[module="deck:B"] dj-button[name="faster"] button');
      const seen = [];
      key.click();
      setTimeout(() => key.click(), 150);
      setTimeout(() => seen.push(rate()), 150 + nudgeMs - 70); // after the first tap's time, before the second's
      setTimeout(() => (seen.push(rate()), done(seen)), 150 + nudgeMs + 250);
    }), [NUDGE_TAP_MS]);
    check(name, 'two quick taps on a nudge key (no press): the bend lasts until a nudge\'s time after the second, then the exact speed', taps[0] === base * (1 + NUDGE) && taps[1] === base, `speed ${150 + NUDGE_TAP_MS - 70} ms after the first tap ${taps[0]}, then ${taps[1]}`);
    await page.focus('dj-deck[module="deck:B"] dj-fader[name="tempo"] input');
    await page.keyboard.press('ArrowUp');
    await soon(page, SAID, 'Deck B: Sync off', 300);
    const handSaid = await said();
    check(name, 'a hand on the Tempo fader ends Sync, and says so', !(await control(page, 'deck:B', 'sync')) && (await rateB()) > base && /Deck B: Sync off/.test(handSaid), `"${handSaid}"`);

    // --- the tempo's readings: the analysis's own and its alternatives; a choice is kept, and the deck is not built again ---
    await page.evaluate(() => window.patchdeck.rig.set('deck:B', 'tempo', 0.5)); // the Tempo fader back in the middle: the deck shows its track's tempo
    const readingKeys = (deck) => page.$$eval(`dj-deck[module="${deck}"] dj-choice[name="reading"] [role="radio"]`, (ks) => ks.map((k) => `${k.textContent.trim()}${k.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
    const offered = await readingKeys('deck:B');
    const pickReading = async (label) => {
      await page.locator('dj-deck[module="deck:B"] dj-choice[name="reading"] [role="radio"]', { hasText: new RegExp(`^${label.replace('.', '\\.')}$`) }).click();
      await until(page, (l) => window.patchdeck.rig.get('deck:B').deck.track.bpm.toFixed(1) === l && window.patchdeck.rig.get('deck:B').deck.track.tempo.chosen >= 0, label);
      await until(page, ([n, l]) => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === n)?.querySelector('.pd-tr-beat').textContent.startsWith(`${l} BPM,`), [B.name, label]);
      await drawn(page);
      return { shown: (await shown('deck:B'))[0], keys: await readingKeys('deck:B'), focus: await page.evaluate(() => document.activeElement?.closest('dj-choice')?.getAttribute('name') ?? document.activeElement?.tagName), row: await rowOf(page, B.name).locator('.pd-tr-beat').textContent(), grid: await page.evaluate(() => window.patchdeck.rig.get('deck:B').deck.grid) };
    };
    const half = await pickReading('62.0');
    const own = await pickReading('124.0');
    // arrow keys pass readings on their way: only the one the choice rests on is taken, so a synced deck moves once
    await page.evaluate(() => {
      window.tempoPicks = 0;
      document.addEventListener('pd-tempo', () => (window.tempoPicks += 1));
    });
    await page.focus('dj-deck[module="deck:B"] dj-choice[name="reading"] [role="radio"][aria-checked="true"]');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await sleep(900); // a window: a reading is taken once the choice has rested on it for 0.4 s; a second one taken would show
    const rested = await page.evaluate(() => ({ picks: window.tempoPicks, bpm: window.patchdeck.rig.get('deck:B').deck.track.bpm }));
    check(name, 'Tempo reading by arrow keys: the readings passed on the way are not taken, only the one the choice rests on', rested.picks === 1 && rested.bpm < 124, JSON.stringify(rested));
    await pickReading('124.0');
    check(name, 'Tempo reading: the analysis\'s reading and its alternatives are offered; a choice gives the deck that tempo and its grid, the list says it, and the focus stays', offered.length >= 5 && offered.includes('62.0') && offered.includes('124.0') && !offered.some((k) => k.endsWith('*')) && half.grid && half.shown === '62.0 BPM' && half.keys.includes('62.0*') && half.focus === 'reading' && own.shown === '124.0 BPM' && beforeLoudness(own.row) === '124.0 BPM, key Am' && own.focus === 'reading', `offered ${offered.join(' ')}; chose 62.0: "${half.shown}", row "${half.row}"; chose 124.0: "${own.shown}", row "${own.row}", focus on ${own.focus}`);

    // --- load, Sync, then Play: deck B stands at its track's start; the short way for its beats would be back past it ---
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button'); // pause
    await rowOf(page, B.name).locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => { const d = window.patchdeck.rig.get('deck:B').deck; return d.track.loaded && d.track.grid && !d.playing && Math.abs(d.beat - d.track.from) < 1e-9; });
    await page.click('dj-deck[module="deck:B"] dj-button[name="sync"] button');
    await until(page, () => /line up once both play/.test(document.querySelector('[role="status"].dj-sr')?.textContent ?? ''));
    const short = await page.evaluate(() => new Promise((done) => {
      const { rig } = window.patchdeck;
      const [a, b] = ['deck:A', 'deck:B'].map((i) => rig.get(i).deck);
      const way = () => { const d = a.beat - b.track.from; return d - Math.round(d); };
      const look = () => (way() < -0.3 && way() > -0.42 ? (document.querySelector('dj-deck[module="deck:B"] dj-button[name="play"] button').click(), done(way())) : requestAnimationFrame(look));
      look();
    }));
    await sleep(900); // real time: the move lands, and the beats stay together
    const started = await together(page);
    check(name, 'load, Sync, then Play: a deck at its track\'s start lines its beats up by moving on a beat, not back past the start', started.same && Math.abs(started.grid) < 0.01 && Math.abs(started.truth) < 10 && (await control(page, 'deck:B', 'sync')), `the short way was ${short.toFixed(3)} beats back; beats apart ${started.truth.toFixed(2)} ms by the true beats (${started.grid.toExponential(1)} ms by the two grids)`);

    // --- the close-up waveform against the sound's own clock, for 60 s ---
    await page.evaluate(() => {
      const { sound: s, rig } = window.patchdeck;
      const a = rig.get('deck:A');
      a.deck.seek(a.deck.track.from);
      const block = s.made.get('deck:A').blocks[0];
      const wave = document.querySelector('dj-deck[module="deck:A"] dj-wave[name="wave"]');
      const log = (window.drift = { sr: s.ctx.sampleRate, rate: a.deck.track.sampleRate, t0: a.deck.track.t0, per: 60 / a.deck.track.bpm, readings: [], frames: [] });
      setTimeout(() => {
        s.engine.on('r', () => {
          const r = s.engine.reading(block);
          log.readings.push(r.frame - s.ctx.currentTime * log.sr); // the engine's frame against the context's clock, late by the message's way
        });
        const step = rig.step.bind(rig);
        rig.step = (sec) => {
          step(sec);
          const r = s.engine.reading(block);
          if (r) log.frames.push([s.ctx.currentTime, a.deck.beat, r.frame, r.position, a.deck.rate, parseFloat(wave.sf.key)]);
        };
      }, 500);
    });
    await sleep(61000); // the 60 s the waveform is measured over (from half a second in)
    const drift = await page.evaluate(() => {
      const l = window.drift;
      const lead = Math.max(...l.readings); // the reading that came soonest
      const errs = l.frames.map(([t, beat, frame, position, rate]) => {
        const now = t * l.sr + lead; // the engine's frame now, by the context's clock
        const expect = ((position + (now - frame) * rate * (l.rate / l.sr)) / l.rate - l.t0) / l.per;
        return [t, ((beat - expect) * l.per * 1000) / rate];
      });
      const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
      const t0 = errs[0][0];
      const first = errs.filter(([t]) => t - t0 >= 1 && t - t0 < 11).map(([, e]) => e);
      const last = errs.filter(([t]) => t - t0 >= 50).map(([, e]) => e);
      const drawn = l.frames.slice(1).filter((f, i) => Math.abs(f[5] - l.frames[i][1]) < 0.002).length / (l.frames.length - 1);
      return { seconds: errs.at(-1)[0] - t0, frames: errs.length, first: mean(first), last: mean(last), worst: Math.max(...errs.map(([, e]) => Math.abs(e - mean(first)))), drawn };
    });
    // The drawn place is taken anew from every reading, so the mean moves only with the readings' way to
    // the page (measured up to 3.1 ms); a speed error of 0.02 % would move it 10 ms in the 49 s between
    // the middles of the two stretches.
    check(name, 'the close-up waveform keeps step with the sound\'s own clock for 60 s: no drift', drift.seconds > 59 && Math.abs(drift.last - drift.first) < 10 && drift.drawn > 0.9, `${drift.seconds.toFixed(1)} s, ${drift.frames} frames: ahead of the clock by ${drift.first.toFixed(2)} ms on average in the first 10 s and ${drift.last.toFixed(2)} ms in the last 10 s (drift ${(drift.last - drift.first).toFixed(2)} ms); the most a frame strayed ${drift.worst.toFixed(1)} ms; the waveform drew the deck's place in ${(drift.drawn * 100).toFixed(0)} % of frames`);

    // --- flashing: the two match tracks (two beats a second), with both close-up waveforms read in stripes ---
    await page.evaluate(() => { const b = window.patchdeck.rig.get('deck:B'); b.deck.seek(b.deck.track.from); });
    await sleep(1500); // the lights settle: their slow stages follow the seek by time
    const lights = await lightsOver(page, 3);
    const { ok, detail } = judge(lights);
    check(name, 'no flashing with form-4 decks playing, their close-up waveforms included', ok && lights.waves.length === 2 && lights.waves.every((n) => n > 0), `${lights.waves.join(' and ')} waveform stripes; ${detail}`);

    // --- pictures, sideways scroll, targets; the keyboard reaches every key of both decks ---
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
      await shot(page, `${name}-match-${w}x${h}`, { fullPage: m.form !== 'long' });
      check(name, `level 4: no sideways scroll at ${w} by ${h} (${m.form} form${m.form === 'long' ? ', and nothing scrolls' : ''})`, m.sw <= m.cw && (m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
      const t = await smallTargets(page);
      check(name, `form-4 decks: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
      // no key of a deck lies over another, and no key's word is cut
      const keys = await page.evaluate(() => {
        const out = [];
        for (const deck of document.querySelectorAll('dj-deck')) {
          const boxes = [...deck.querySelectorAll('dj-button')].filter((k) => k.getClientRects().length).map((k) => ({ name: k.getAttribute('aria') ?? k.getAttribute('label') ?? k.dataset.way, r: k.getBoundingClientRect(), cap: k.querySelector('.dj-cap') }));
          boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
            const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (w > 1 && h > 1) out.push(`${deck.getAttribute('module')}: ${a.name} over ${b.name}`);
          }));
          for (const k of boxes) if (k.cap && k.cap.scrollWidth > k.cap.clientWidth + 1) out.push(`${deck.getAttribute('module')}: ${k.name}'s word is cut`);
        }
        return { out, n: document.querySelectorAll('dj-deck dj-button').length };
      });
      check(name, `form-4 decks: no key over another and no word cut at ${w} by ${h}`, keys.out.length === 0, keys.out.join('; ') || `${keys.n} keys`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 260);
    const keys = ['Tempo', 'Nudge slower (hold)', 'Nudge faster (hold)', 'Sync', 'Play', 'Cue'];
    const missing = ['deck:A', 'deck:B'].flatMap((d) => keys.filter((k) => !stops.some((s) => s.where === d && s.id.includes(k))).map((k) => `${d} ${k}`));
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    check(name, 'the keyboard reaches every key of both decks, each with its focus ring', missing.length === 0 && bad.length === 0, missing.concat(bad).join('; ') || `${stops.length} stops`);

    // --- a reload uses the kept analyses ---
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.tracks.list.size >= 3);
    const kept = await page.evaluate(async (ns) => {
      const pd = window.patchdeck;
      const ids = ns.map((n) => [...pd.tracks.list.values()].find((e) => e.name === n)?.id);
      const got = await Promise.all(ids.map((i) => pd.analyses.get(i)));
      const rowOf = (n) => [...document.querySelectorAll('pd-tracks li')].find((li) => li.querySelector('.pd-tr-name').textContent === n);
      return { states: ids.map((i) => pd.analyses.state(i)), tempos: got.map((a) => a?.tempo?.bpm ?? null), chosen: got.map((a) => a?.tempo?.chosen), peaks: got.map((a) => a?.peaks?.length ?? 0), runs: pd.analyses.runs, rows: ns.slice(0, 2).map((n) => rowOf(n)?.querySelector('.pd-tr-beat').textContent) };
    }, [A.name, B.name, 'genesis.wav']);
    // --- a track whose analysis cannot come (this browser cannot analyse, or it failed this visit) still gets its waveform: the engine measures it ---
    const waveOf = (deck) => page.evaluate((d) => { const t = window.patchdeck.rig.get(d).deck.track; return { loaded: t.loaded, columns: t.columns, lit: [t.low, t.mid, t.high].some((b) => b.some((v) => v > 0)), analysing: t.analysing }; }, deck);
    await page.evaluate(() => (window.patchdeck.analyses.parts.able = false));
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`]);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'test-track.wav'));
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => { const t = window.patchdeck.rig.get('deck:A').deck.track; return t.loaded && t.title === 'test-track'; });
    const unable = await waveOf('deck:A');
    await page.evaluate(() => Object.assign(window.patchdeck.analyses.parts, { able: true, stallSeconds: 0.001 }));
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/clip.mp4`]);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'clip.mp4'));
    const clip = await idOf(page, 'clip.mp4');
    await until(page, (i) => window.patchdeck.analyses.state(i) === 'failed', clip, 30000);
    await rowOf(page, 'clip.mp4').locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => { const t = window.patchdeck.rig.get('deck:B').deck.track; return t.loaded && t.title === 'clip'; });
    const failed = await waveOf('deck:B');
    check(name, 'a track whose analysis cannot come still gets its waveform, measured by the engine: a browser that cannot analyse, and an analysis that failed this visit', [unable, failed].every((w) => w.loaded && w.columns > 0 && w.lit && !w.analysing), `cannot analyse: ${JSON.stringify(unable)}; failed: ${JSON.stringify(failed)}`);
    // --- the common order: a track is loaded at once while its analysis runs, and then the analysis fails (here a worker that falls
    // silent: a stall on a slow device, or a worker out of memory), or the track leaves the list while it is analysed: the engine
    // measures its waveform once the analysis will not come ---
    await page.evaluate(() => {
      const p = window.patchdeck.analyses.parts;
      window.patchdeck.partsWere = { worker: p.worker, stallSeconds: p.stallSeconds };
      Object.assign(p, { stallSeconds: 4, worker: () => new Worker(URL.createObjectURL(new Blob([''], { type: 'text/javascript' }))) });
    });
    const whileAnalysed = async (file, deck) => {
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${file}`]);
      await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n), file);
      const id = await idOf(page, file);
      await until(page, (i) => window.patchdeck.analyses.state(i) === 'running', id);
      await rowOf(page, file).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck.track; return k.loaded && k.title === t; }, [deck, file.replace(/\.[^.]+$/, '')]);
      return { id, loaded: await waveOf(deck) };
    };
    const measured = (deck) => until(page, (d) => window.patchdeck.rig.get(d).deck.track.columns > 0, deck, 15000).catch(() => {});
    const late = await whileAnalysed('kept-one.wav', 'deck:A');
    await until(page, (i) => window.patchdeck.analyses.state(i) === 'failed', late.id, 30000);
    await measured('deck:A');
    const lateWave = await waveOf('deck:A');
    const gone = await whileAnalysed('beats-4.wav', 'deck:B');
    await rowOf(page, 'beats-4.wav').locator('button[data-act="remove"]').click();
    await until(page, () => ![...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-4.wav'));
    await measured('deck:B');
    const goneWave = await waveOf('deck:B');
    // as on a later visit, the track's only file is its kept copy (its file of this visit set aside): it leaves the list
    // while it is analysed, and the engine still measures its waveform from the copy, which goes once the deck has it
    const keeps = await page.evaluate(() => !!window.patchdeck.tracks.keeper && window.patchdeck.tracks.keepNew);
    let fromCopy = null;
    if (keeps) {
      const file = 'beats-8.wav';
      await page.evaluate(() => (window.patchdeck.analyses.parts.stallSeconds = 10)); // the load and the removal come well inside it
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${file}`]);
      await until(page, (n) => [...window.patchdeck.tracks.list.values()].some((e) => e.name === n && e.stored !== undefined), file, 15000);
      const id = await idOf(page, file);
      await until(page, (i) => window.patchdeck.analyses.state(i) === 'running', id);
      await page.evaluate((i) => window.patchdeck.tracks.files.delete(i), id);
      await rowOf(page, file).locator('button[data-act="load"][data-deck="deck:A"]').click();
      await until(page, (t) => { const k = window.patchdeck.rig.get('deck:A').deck.track; return k.loaded && k.title === t; }, file.replace(/\.[^.]+$/, ''));
      const loaded = await waveOf('deck:A');
      await rowOf(page, file).locator('button[data-act="remove"]').click();
      await until(page, (n) => ![...window.patchdeck.tracks.list.values()].some((e) => e.name === n), file);
      await measured('deck:A');
      const wave = await waveOf('deck:A');
      // the copy is deleted once the deck has its waveform (within 5 s)
      const left = await page.evaluate(async (i) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library', { create: true });
        for (let n = 0; n < 50; n += 1) {
          if (!(await dir.getFileHandle(i).then(() => true, () => false))) return false;
          await new Promise((r) => setTimeout(r, 100));
        }
        return true;
      }, id);
      fromCopy = { loaded, wave, left };
    }
    check(name, 'a track loaded while its analysis runs gets its waveform from the engine once the analysis will not come: it failed after the load, or the track left the list while it was analysed', [late.loaded, gone.loaded].every((w) => w.columns === 0 && w.analysing) && [lateWave, goneWave].every((w) => w.loaded && w.columns > 0 && w.lit && !w.analysing), `failed after the load: ${JSON.stringify(late.loaded)}, then ${JSON.stringify(lateWave)}; left the list: ${JSON.stringify(gone.loaded)}, then ${JSON.stringify(goneWave)}`);
    check(name, 'a track whose only file is its kept copy, loaded while it is analysed and then removed: the engine measures its waveform from the copy, and the copy is deleted after that', !keeps || (fromCopy.loaded.columns === 0 && fromCopy.loaded.analysing && fromCopy.wave.loaded && fromCopy.wave.columns > 0 && fromCopy.wave.lit && !fromCopy.wave.analysing && !fromCopy.left), keeps ? JSON.stringify(fromCopy) : 'no copies are kept in this browser');
    check(name, 'a reload uses the kept analyses: none is made again, the chosen reading is kept, and the list shows tempo and key', kept.states.every((s) => s === 'done') && kept.runs === 0 && kept.tempos[0] === 120 && kept.tempos[1] === 124 && kept.chosen[0] === -1 && kept.chosen[1] >= 0 && kept.peaks.every((n) => n > 0) && beforeLoudness(kept.rows[0]) === '120.0 BPM (as analysed), key Am' && beforeLoudness(kept.rows[1]) === '124.0 BPM, key Am', JSON.stringify(kept));
  } catch (err) {
    check(name, 'the level 4 run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'level 4: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/** WebKit on Windows has no AudioContext: the page, its message and its layout only. */
async function pageRun(name, type) {
  const browser = await type.launch();
  check(name, 'browser', true, `${name} ${browser.version()}, Playwright`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // no new version comes in this part, so Update is never offered: on the first visit (WebKit offered it there while
  // other WebKit browsers visited beside it) or after
  let offers = 0;
  await page.exposeFunction('offerSeen', () => (offers += 1));
  await page.addInitScript(OFFERS);
  try {
    await page.goto(URL_);
    await ready(page);
    const caps = await page.evaluate(() => window.patchdeck.caps);
    const text = await page.textContent('#status');
    check(name, 'no audio here: the page says so plainly and the list still works', !caps.audioWorklet || !caps.audioContext || !caps.wasmSimd ? /cannot run the sound engine/.test(text) : true, `audioContext ${caps.audioContext}, audioWorklet ${caps.audioWorklet}: "${text}"`);
    // every level at every size, in every browser (the levels' desks differ: level 2 stacks under 940 px, 3 and 4 under 1240)
    for (const level of [1, 2, 3, 4, 5, 6, 7]) {
      if (level > 1) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(`${URL_}?level=${level}`);
        await ready(page);
      }
      const at = level === 1 ? '' : `level ${level}: `;
      for (const [w, h] of [...SIZES, [3840, 1080]]) {
        await sizeTo(page, w, h);
        const m = await layoutNow(page);
        await shot(page, `${name}-${level === 1 ? '' : `level${level}-`}${w}x${h}`, { fullPage: m.form !== 'long' });
        // the long row of levels 5 and 6 scrolls down where it is higher than the box (forms.js, FULL_LONG)
        const still = level > 1 && level < 5 && m.form === 'long';
        check(name, `${at}no sideways scroll at ${w} by ${h} (${m.form} form${still ? ', and nothing scrolls' : ''})`, m.sw <= m.cw && (!still || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
        check(name, `${at}no target under ${m.t.min} px at ${w} by ${h}`, m.t.small.length === 0, m.t.small.join('; ') || `${m.t.n} targets`);
        check(name, `${at}no key over another, no word cut and nothing past its module's frame at ${w} by ${h}`, m.keys.out.length === 0, m.keys.out.join('; ') || `${m.keys.n} keys`);
      }
    }
  } catch (err) {
    check(name, 'the run finished', false, err.message.split('\n')[0]);
  }
  check(name, 'Update is never offered where no new version came: the first visit, then every level', offers === 0, `offered ${offers} times`);
  // WebKit reports a round of size notices left for the next frame when level 4 goes from the long form to
  // the tall one: the deck's container queries settle one layout later (848 then 865 px high), while no
  // observer's callback changes a size (measured, every callback wrapped). It is a notice, not a script
  // error, so it is listed and counted; a page that kept looping would report it on every frame, so more
  // than one per resize of the run fails.
  const deferred = errors.filter((e) => e === 'ResizeObserver loop completed with undelivered notifications.');
  const real = errors.filter((e) => !deferred.includes(e));
  check(name, 'no script errors', real.length === 0 && deferred.length <= 4 * SIZES.length, [...real, ...(deferred.length ? [`size notices left for the next frame: ${deferred.length}`] : [])].join(' | '));
  await browser.close();
}

/** Chromium: a finger (touch input through the DevTools protocol) on the tall form, worked with whole hands. */
async function fingerRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  const doubleTap = async (locator, at) => {
    await tap(locator, at);
    await sleep(150); // the time between the two taps of a hand
    await tap(locator, at);
  };
  try {
    await page.goto(`${URL_}?level=2`);
    await ready(page);
    const form = await page.evaluate(() => `${document.getElementById('app').dataset.form} form${document.documentElement.hasAttribute('data-dj-touch') ? ', whole hands' : ''}`);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`]);
    await until(page, () => window.patchdeck.tracks.list.size === 1);
    await analysed(page, 'test-track.wav'); // its beat grid is there before it is loaded
    await tap(page.locator('#start button'));
    await until(page, () => !!window.patchdeck.sound);
    await tap(rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]'));
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await tap(page.locator('dj-deck[module="deck:A"] dj-button[name="play"] button'));
    check(name, 'a finger: Start sound, Load A and Play by taps', form === 'tall form, whole hands' && (await deckOf(page, 'deck:A')).playing, form);
    const level = page.locator('dj-master dj-knob[name="level"] .dj-c-body');
    const l0 = await control(page, 'master', 'level');
    await fingerDrag(cdp, await pointOn(level), 40);
    const l1 = await control(page, 'master', 'level');
    check(name, 'a finger drags the level sideways; the engine follows', l1 > l0 && Math.abs((await engineValue(page, 'master', 0, 'gain')) - gainOf(l1)) < 1e-12, `${l0} -> ${l1.toFixed(3)}`);
    await record(page);
    await doubleTap(level, 0.1);
    await sleep(500); // past the 350 ms in which a second tap may come: all the two taps sent, and nothing after it
    const gains = await sentTo(page, 'master', 0, 'gain');
    check(name, 'a finger\'s double tap puts the level back to 0 dB; the engine hears only that', (await control(page, 'master', 'level')) === 0.5 && gains.length === 1 && gains[0] === 1, `sent ${JSON.stringify(gains)}`);
    const fader = page.locator('dj-crossfader dj-fader .dj-c-body');
    await fingerDrag(cdp, await pointOn(fader), -60);
    const x1 = await control(page, 'cross', 'value');
    await record(page);
    await doubleTap(fader, 0.9);
    await sleep(500); // as above
    const xs = await sentTo(page, 'cross', 0, 'x');
    check(name, 'a finger drags the crossfader, and a double tap puts it back to the middle; the engine hears only that', x1 < 0.45 && (await control(page, 'cross', 'value')) === 0.5 && xs.length === 1 && xs[0] === 0.5, `dragged to ${x1.toFixed(3)}; the double tap sent ${JSON.stringify(xs)}`);
    await tap(page.getByRole('radio', { name: 'Sharp' }));
    check(name, 'a finger\'s tap on a choice (the curve, Sharp)', (await engineValue(page, 'cross', 0, 'curve')) === 1);
    const t = Date.now();
    await tap(page.locator('dj-deck[module="deck:A"] dj-wave[name="over"]'), 0.75);
    await sleep(400); // past the double-tap window (350 ms): the tap is told, and the music plays on
    const placed = (await deckOf(page, 'deck:A')).time;
    const aimed = await page.evaluate(() => { const k = window.patchdeck.rig.get('deck:A').deck.track; return k.t0 + 0.75 * (k.seconds - k.t0); }); // three quarters of the bar, from the bar start before the track
    check(name, 'a finger\'s tap on the whole-track bar moves the place', Math.abs(placed - aimed - (Date.now() - t) / 1000) < 1.5, `${placed.toFixed(2)} s of 20, the tap at ${aimed.toFixed(2)} s`);
  } catch (err) {
    check(name, 'the finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (finger run)', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/** The mean power of one band (or 'rms': of all of it) of what leaves module `id` over `ms`, from every reading of its last block meanwhile. */
const bandPower = (page, id, band, ms = 1500) => page.evaluate(([i, b, t]) => new Promise((resolve) => {
  const s = window.patchdeck.sound;
  const block = s.made.get(i).blocks.at(-1);
  let [sum, n] = [0, 0];
  const off = s.engine.on('r', () => {
    sum += s.engine.reading(block)[b] ** 2;
    n += 1;
  });
  setTimeout(() => (off(), resolve(sum / Math.max(1, n))), t);
}), [id, band, ms]);

/** The blocks of each module of the strip, and the crossfader's inputs, as the engine holds them. */
const strips = (page) => page.evaluate(() => {
  const s = window.patchdeck.sound;
  const kinds = Object.fromEntries(['eq:A', 'filter:A', 'ch:A', 'eq:B', 'filter:B', 'ch:B'].map((id) => [id, (s.made.get(id)?.blocks ?? []).map((b) => s.blocks.blocks[b].kind).join('+')]));
  const cross = s.made.get('cross').blocks[0];
  const level = (id) => s.made.get(id)?.blocks.at(-1) ?? -1;
  return { kinds, crossReads: s.blocks.inputs(cross).join() === [level('ch:A'), level('ch:B')].join(), refused: s.engine.refused, rejected: s.engine.rejected };
});

/** Level 3, the channel strip: every control of the EQ, the filter and the channel, the levels back and forth, pictures, the keyboard walk; a finger in Chromium. */
async function stripRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const key = async (sel, ...keys) => {
    await page.focus(`${sel} input`);
    for (const k of keys) await page.keyboard.press(k);
  };
  try {
    await page.goto(`${URL_}?level=3`);
    await ready(page);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`]);
    await until(page, () => window.patchdeck.tracks.list.size === 1);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    await rowOf(page, 'test-track.wav').locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await soon(page, PLAYS, waitOn('deck:A'), 600);
    const s0 = await strips(page);
    const want = { 'eq:A': 'split', 'filter:A': 'filter', 'ch:A': 'gain+gain', 'eq:B': 'split', 'filter:B': 'filter', 'ch:B': 'gain+gain' };
    check(name, 'level 3: each strip is a split, a filter and two gains in the engine, and the crossfader reads the two channels', JSON.stringify(s0.kinds) === JSON.stringify(want) && s0.crossReads, JSON.stringify(s0));

    // --- the EQ: keys on Low, a Cut by a click and by Space, the halo of its band ---
    const eqLow = 'dj-eq[module="eq:A"] dj-knob[name="low"]';
    await key(eqLow, 'End');
    const lowTop = await engineValue(page, 'eq:A', 0, 'low');
    await key(eqLow, 'Home');
    const lowOff = await engineValue(page, 'eq:A', 0, 'low');
    await key(eqLow, 'Delete');
    check(name, 'the EQ\'s Low by keys: End is +3 dB, Home is off, Delete back to 0 dB; the engine follows', lowTop === gainOf(1) && lowOff === 0 && (await engineValue(page, 'eq:A', 0, 'low')) === 1, `${lowTop}, ${lowOff}`);
    await sleep(300); // the knob's glide is over before its band is measured
    const open = await bandPower(page, 'eq:A', 'low');
    await page.click('dj-eq[module="eq:A"] dj-button[name="cut-low"] button');
    await sleep(100); // the cut's glide is over before its band is measured
    const cut = await bandPower(page, 'eq:A', 'low');
    const kill = await engineValue(page, 'eq:A', 0, 'kill_low');
    await page.keyboard.press('Space');
    const back = await engineValue(page, 'eq:A', 0, 'kill_low');
    const depth = 10 * Math.log10(open / Math.max(cut, 1e-24));
    check(name, 'Cut Low (a click, then Space): the low band of what leaves the EQ falls by more than 30 dB (its mean power over 1.5 s), and comes back', kill === 1 && back === 0 && (await control(page, 'eq:A', 'cutLow')) === false && depth > 30, `${depth.toFixed(1)} dB down`);
    const halo = await page.evaluate(() => [...document.querySelectorAll('dj-eq[module="eq:A"] dj-knob[name="low"] .dj-lit')].map((n) => +getComputedStyle(n).getPropertyValue('--lv')));
    check(name, 'the Low knob\'s light is the low band after the EQ (lit while it plays)', halo.length === 1 && halo[0] > 0, JSON.stringify(halo));
    const eqMid = page.locator('dj-eq[module="eq:A"] dj-knob[name="mid"] .dj-c-body');
    await drag(page, eqMid, -40);
    const midDragged = await control(page, 'eq:A', 'mid');
    await wheelOn(page, eqMid);
    const midWheeled = await control(page, 'eq:A', 'mid');
    check(name, 'the EQ\'s Mid: a drag to the left lowers it, a notch of the wheel raises it a step; the engine follows', midDragged < 0.5 && Math.abs(midWheeled - midDragged - 0.025) < 1e-9 && (await engineValue(page, 'eq:A', 0, 'mid')) === gainOf(midWheeled), `${midDragged.toFixed(3)} -> ${midWheeled.toFixed(3)}`);
    const midClick = await doubleClickHeard(page, eqMid, ['eq:A', 'mid'], [0, 'mid'], 0.2);
    check(name, 'a double click on Mid: back to 0 dB, and the engine never hears the clicked place', midClick.home === 0.5 && midClick.double.every((g) => g === 1) && midClick.early.length === 0 && midClick.single.length === 1 && midClick.single[0] < 1, `double click sent ${JSON.stringify(midClick.double)}; one click sent ${JSON.stringify(midClick.single.map((g) => +g.toFixed(4)))}`);

    // --- the filter and Edge ---
    const filter = page.locator('dj-filter[module="filter:A"] dj-knob[name="filter"] .dj-c-body');
    await drag(page, filter, -60);
    const fv = await control(page, 'filter:A', 'filter');
    const fe = await engineValue(page, 'filter:A', 0, 'filter');
    const said = await page.getAttribute('dj-filter[module="filter:A"] dj-knob[name="filter"] input', 'aria-valuetext');
    check(name, 'the filter: a drag to the left makes a low-pass; the engine follows and the control says its cutoff', fv < 0.5 && Math.abs(fe - (fv - 0.5) * 2) < 1e-12 && /^Low pass \d/.test(said ?? ''), `${fv.toFixed(3)} -> ${fe.toFixed(3)}, "${said}"`);
    await sleep(400); // the filter's glide and the meters' memory of the sound before it
    const [shut, into] = await readingsOf(page, ['filter:A', 'eq:A']);
    check(name, 'the filter as a low-pass takes the high band of what reaches it down', shut.high < 0.5 * into.high, `high ${into.high.toExponential(2)} -> ${shut.high.toExponential(2)}`);
    const fClick = await doubleClickHeard(page, filter, ['filter:A', 'filter'], [0, 'filter'], 0.85);
    check(name, 'a double click on the filter: back to the middle, and the engine never hears the clicked place', fClick.home === 0.5 && fClick.double.every((v) => v === 0) && fClick.early.length === 0 && fClick.single.length === 1 && fClick.single[0] > 0, `double click sent ${JSON.stringify(fClick.double)}; one click sent ${JSON.stringify(fClick.single)}`);
    await key('dj-filter[module="filter:A"] dj-knob[name="filter"]', 'Delete');
    await sleep(400); // as above
    const [mid, eqOut] = await readingsOf(page, ['filter:A', 'eq:A']); // one reading of both
    // The same samples: the same peak, and band levels within 1e-9 (each block's meter still remembers, in its last digits, the low-pass it measured before).
    check(name, 'the filter back in the middle: what leaves it reads as what reaches it (the same peak; band levels within 1e-9)', mid.frame === eqOut.frame && mid.peak === eqOut.peak && ['low', 'mid', 'high'].every((b) => Math.abs(mid[b] - eqOut[b]) <= 1e-9 * Math.max(eqOut[b], 1e-12)), `${JSON.stringify(mid)} / ${JSON.stringify(eqOut)}`);
    await key('dj-filter[module="filter:A"] dj-knob[name="edge"]', 'ArrowRight', 'Shift+ArrowRight');
    const edge = await control(page, 'filter:A', 'edge');
    check(name, 'Edge by keys: a step and a fine step; the engine follows', Math.abs(edge - 0.2275) < 1e-9 && (await engineValue(page, 'filter:A', 0, 'edge')) === edge, `${edge}`);

    // --- the channel: Gain, Level, the meter ---
    await key('dj-channel[module="ch:A"] dj-knob[name="gain"]', 'End');
    const top = await engineValue(page, 'ch:A', 0, 'gain');
    check(name, 'the channel\'s Gain at its top (End): exactly +3 dB in the engine', top === 10 ** (3 / 20), `${top}`);
    await key('dj-channel[module="ch:A"] dj-knob[name="gain"]', 'Delete');
    const levelRun = page.locator('dj-channel[module="ch:A"] dj-fader[name="level"] .dj-c-body');
    await drag(page, levelRun, 0, 60);
    const lv = await control(page, 'ch:A', 'level');
    check(name, 'the channel\'s Level: a drag down lowers it; the engine follows', lv < 1 && (await engineValue(page, 'ch:A', 1, 'gain')) === lv, `${lv.toFixed(3)}`);
    await wheelOn(page, levelRun, false);
    const lw = await control(page, 'ch:A', 'level');
    check(name, 'the channel\'s Level: a notch of the wheel down is a step', Math.abs(lv - lw - 0.025) < 1e-9 && (await engineValue(page, 'ch:A', 1, 'gain')) === lw, `${lv.toFixed(3)} -> ${lw.toFixed(3)}`);
    const lClick = await doubleClickHeard(page, levelRun, ['ch:A', 'level'], [1, 'gain'], 0.5);
    check(name, 'a double click on Level: back to the top (0 dB), and the engine hears only that', lClick.home === 1 && lClick.double.every((g) => g === 1) && lClick.early.length === 0 && lClick.single.length === 1 && lClick.single[0] < 1, `double click sent ${JSON.stringify(lClick.double)}; one click sent ${JSON.stringify(lClick.single.map((g) => +g.toFixed(4)))}`);
    await key('dj-channel[module="ch:A"] dj-fader[name="level"]', 'End');
    await sleep(500); // the fader's glide and the meter's memory of the sound before it
    const meter = await page.evaluate(() => ({ text: document.querySelector('dj-channel[module="ch:A"] dj-meter .dj-c-value').textContent, rms: window.patchdeck.rig.get('ch:A').rms }));
    check(name, 'the channel\'s meter says the engine\'s measured level', meter.rms > 0 && meter.text !== 'Off' && /dB$/.test(meter.text), `${meter.text} (RMS ${meter.rms?.toFixed(4)})`);
    await key('dj-channel[module="ch:A"] dj-fader[name="level"]', 'Home');
    await sleep(400); // as above: nothing may be left
    const silent = await reading(page, 'ch:A');
    await key('dj-channel[module="ch:A"] dj-fader[name="level"]', 'End');
    check(name, 'Level at the bottom (Home) lets nothing through', silent.low + silent.mid + silent.high < 1e-9, JSON.stringify(silent));

    // --- levels 2 and 3 while the track plays ---
    await page.getByRole('radio', { name: '2 Blend' }).click();
    await until(page, () => !window.patchdeck.sound.made.has('eq:A') && !window.patchdeck.sound.pending, null, 10000);
    const at2 = await strips(page);
    const playing2 = (await deckOf(page, 'deck:A')).playing;
    await page.getByRole('radio', { name: '3 Shape' }).click();
    await until(page, () => window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending, null, 10000);
    const at3 = await strips(page);
    const stats = await page.evaluate(() => window.patchdeck.sound.engine.stats());
    check(name, 'levels 3 -> 2 -> 3 while the track plays: the strips go and come back, nothing refused, no late block', playing2 && (await deckOf(page, 'deck:A')).playing && Object.values(at2.kinds).every((k) => k === '') && JSON.stringify(at3.kinds) === JSON.stringify(want) && at3.crossReads && at3.refused === 0 && at3.rejected === 0 && stats.late === 0, `late ${stats.late} (most ${stats.maxLateMs?.toFixed(1)} ms behind), refused ${at3.refused}`);

    // --- fast music at level 3: no light flashes, the strips' pass strips and meters included, in two body colours and on the long and tall forms ---
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/beats-8.wav`]);
    await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-8.wav'));
    for (const [colour, w, h] of [['Putty', 1280, 800], ['Olive', 1280, 800], ['Olive', 3440, 1080], ['Olive', 1080, 1920]]) {
      if ((await page.evaluate(() => document.documentElement.dataset.djTheme)) !== colour.toLowerCase()) {
        await page.click('#settings summary');
        await page.getByRole('radio', { name: colour }).click();
        await page.click('#settings summary');
      }
      await sizeTo(page, w, h);
      const m = await flashCheck(page, name, 8, `level 3, ${colour}, ${w} by ${h}`);
      check(name, `level 3 (${colour}, ${w} by ${h}): the flashing measure read the four pass strips and the three meters`, m.passes === 4 && m.meter.meters === 3, `${m.passes} pass strips, ${m.meter.meters} meters (${m.meter.pixels} pixels)`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- pictures, targets, the keyboard walk ---
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
      await shot(page, `${name}-level3-${w}x${h}`, { fullPage: m.form !== 'long' });
      check(name, `level 3: no sideways scroll at ${w} by ${h} (${m.form} form)`, m.sw <= m.cw && (m.form !== 'long' || m.sh <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}`);
      const t = await smallTargets(page);
      check(name, `level 3: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 140);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const reached = new Set(stops.map((s) => s.where));
    check(name, 'level 3: keyboard walk: every stop shows its focus ring and every module of the strips is reached', bad.length === 0 && ['eq:A', 'filter:A', 'ch:A', 'eq:B', 'filter:B', 'ch:B'].every((w) => reached.has(w)), bad.join('; ') || `${stops.length} stops; ${[...reached].join(', ')}`);
  } catch (err) {
    check(name, 'the strip run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (strip run)', errors.length === 0, errors.join(' | '));
  await context.close();
  if (name === 'chromium') await stripFinger(name, browser);
  await browser.close();
}

/** The players of level 6 (part "beats"). */
async function beatsRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const playerReading = (id) => reading(page, id, 0);
  try {
    await page.goto(`${URL_}?level=6`);
    await ready(page);
    const [m120, m124] = MATCH;
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${m120.name}`, `${FILES}/${m124.name}`, `${FILES}/beats-8.wav`]);
    await page.click('#start button');
    await until(page, (m) => !!window.patchdeck.sound && window.patchdeck.sound.made.has('synth') && window.patchdeck.sound.made.has(m[1]) && !window.patchdeck.sound.pending, MIXES);
    await page.evaluate(() => window.patchdeck.sound.loading);
    const kinds = await page.evaluate((m) => { const s = window.patchdeck.sound; return Object.fromEntries(['pads', 'drums', 'synth', ...m].map((id) => [id, s.made.get(id)?.blocks.map((b) => s.blocks.blocks[b].kind).join('+')])); }, MIXES);
    check(name, 'level 6: the pads, the drum machine and the synth are blocks of the engine, and two gains sum the master\'s four inputs', JSON.stringify(kinds) === JSON.stringify({ pads: 'pads', drums: 'drums', synth: 'synth', [MIXES[0]]: 'gain', [MIXES[1]]: 'gain' }), JSON.stringify(kinds));
    for (const [m, deck] of [[m120, 'deck:A'], [m124, 'deck:B']]) {
      await analysed(page, m.name);
      await rowOf(page, m.name).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      // the title and the grid come before the sound is read: wait for the track to be loaded, or Play is refused
      await until(page, ([d, t]) => window.patchdeck.rig.get(d).deck.track.title === t && window.patchdeck.rig.get(d).deck.track.grid && window.patchdeck.rig.get(d).deck.track.loaded, [deck, m.name.replace('.wav', '')]);
    }

    // --- a pad, Snap off: at once; its light (a module draws only while it is on screen) ---
    await page.locator('dj-pads').scrollIntoViewIfNeeded();
    await page.getByRole('radio', { name: 'Off' }).first().click();
    const before = (await playerReading('pads')).position;
    await page.locator('dj-pads dj-grid .dj-cell').nth(0).click();
    await until(page, (b) => window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get('pads').blocks[0]).position > b, before, 5000);
    await sleep(60); // the light rises with the hit's sound: read this long after its first frame
    const padLight = await page.evaluate(() => +getComputedStyle(document.querySelector('dj-pads dj-grid .dj-cell .dj-pipe')).getPropertyValue('--lv'));
    check(name, 'a pad with Snap off sounds (the pads\' reading names when its hit began) and its light rises with its sound', padLight > 0, `light ${padLight.toFixed(3)}`);

    // --- Snap a beat while deck A plays: the hit lands on the deck's own beat ---
    // a Play key drawn while its deck was off screen can show an older state (a module draws only on screen): a press
    // acts on the deck itself, so it starts a stopped deck whatever the key shows, and the next press stops it
    const stale = await page.evaluate(() => {
      const key = document.querySelector('dj-deck[module="deck:A"] dj-button[name="play"]');
      const deck = window.patchdeck.rig.get('deck:A').deck;
      key.pressed = true; // as left from before
      key.button.click();
      const started = deck.playing;
      key.button.click();
      return { started, stopped: !deck.playing, shown: key.pressed };
    });
    check(name, 'Play acts on the state of the deck, not on what its key showed: a stopped deck whose key still showed it playing starts at the press, and the next press stops it', stale.started && stale.stopped && stale.shown === false, JSON.stringify(stale));
    // what deck A's transport and its keys did from here (said if the wait below times out)
    await traceTransport(page, ['deck:A']);
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await until(page, () => window.patchdeck.sound.leadName() === 'A' && performance.now() - window.patchdeck.sound.alignedAt > 400, null, 10000).catch(async (e) => {
      // say why: what deck A's transport did since Play was pressed, then two seconds of the desk's clock against deck A
      const log = await page.evaluate(() => ({ log: window.transportLog, loaded: window.patchdeck.rig.get('deck:A').deck.track.loaded, pressed: document.querySelector('dj-deck[module="deck:A"] dj-button[name="play"]').pressed, said: document.querySelector('.dj-sr[role="status"]')?.textContent ?? '' }));
      const trace = await page.evaluate(async () => {
        const s = window.patchdeck.sound;
        const deck = window.patchdeck.rig.get('deck:A');
        const rows = [];
        for (let i = 0; i < 20; i += 1) {
          const out = s.engine.reading(0);
          const r = s.engine.reading(s.made.get('deck:A').blocks[0]);
          rows.push({ lead: s.leadName(), bpm: s.deskBpm, age: Math.round(performance.now() - s.alignedAt), alignFrame: s.alignFrame, out: [out.frame, +out.position.toFixed(4)], deck: [r.frame, +deck.deck.beatAt(r.position).toFixed(4)], playing: deck.deck.playing, rate: deck.deck.track.bpm });
          await new Promise((go) => setTimeout(go, 100));
        }
        return rows;
      });
      throw new Error(`${e.message.split('\n')[0]} | ${JSON.stringify(log)} | ${JSON.stringify(trace)}`);
    });
    await page.getByRole('radio', { name: '1 beat' }).first().click();
    const hits = [];
    for (let i = 0; i < 4; i += 1) {
      const last = (await playerReading('pads')).position;
      await page.locator('dj-pads dj-grid .dj-cell').nth(1 + i).click();
      await until(page, (b) => window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get('pads').blocks[0]).position > b, last, 5000);
      await sleep(80); // a few readings on: the hit's frame, the desk's place and the deck's all known
      hits.push(await page.evaluate(() => {
        const s = window.patchdeck.sound;
        const at = s.engine.reading(s.made.get('pads').blocks[0]).position;
        const out = s.engine.reading(0);
        const r = s.engine.reading(s.made.get('deck:A').blocks[0]);
        const d = window.patchdeck.rig.get('deck:A').deck;
        const per = (60 * s.ctx.sampleRate) / s.deskBpm;
        const desk = out.position + (at - out.frame) / per; // the desk's place on the hit's first frame
        const speed = d.rate * (d.track.sampleRate / s.ctx.sampleRate);
        const deck = d.beatAt(r.position + (at - r.frame) * speed); // the deck's own beat there
        const first = Math.ceil(out.frame + (Math.round(desk) - out.position) * per - 1e-6);
        return { at, first, desk, deck, apartMs: (Math.abs(deck - Math.round(deck)) * 60000) / (d.track.bpm * d.rate) };
      }));
    }
    check(name, 'Snap 1 beat: each hit begins on the first frame of a beat of the desk\'s clock, and that is deck A\'s own beat (within 1 ms)', hits.every((h) => h.at === h.first && h.apartMs < 1), JSON.stringify(hits.map((h) => ({ at: h.at, desk: +h.desk.toFixed(6), deck: +h.deck.toFixed(6), ms: +h.apartMs.toFixed(3) }))));

    // --- Loop roll by a bare click (a screen reader, a switch or the voice press a pad and lift it at once) ---
    await page.getByRole('radio', { name: 'Loop roll' }).click();
    const bare = (i) => page.evaluate((n) => document.querySelectorAll('dj-pads dj-grid .dj-cell')[n].click(), i);
    await bare(1); // deck A, a quarter beat
    await sleep(600); // a window: the roll must hold, and repeat, until the pad is pressed again
    const latched = await page.evaluate(() => ({ rolling: window.patchdeck.sound.rolls.has('deck:A'), count: window.patchdeck.sound.rolls.get('deck:A')?.count ?? 0, said: document.querySelector('.dj-sr[role="status"]')?.textContent ?? '' }));
    await bare(1);
    await soon(page, () => !window.patchdeck.sound.rolls.has('deck:A') && /stopped/.test(document.querySelector('[role="status"].dj-sr')?.textContent ?? ''), null, 300);
    const unlatched = await page.evaluate(() => ({ rolling: window.patchdeck.sound.rolls.has('deck:A'), said: document.querySelector('.dj-sr[role="status"]')?.textContent ?? '' }));
    check(name, 'Loop roll by a bare click (a screen reader or a switch): the roll holds until the pad is pressed again, and the page says so', latched.rolling && latched.count > 0 && /again/.test(latched.said) && !unlatched.rolling && /stopped/.test(unlatched.said), JSON.stringify({ latched, unlatched }));
    await page.getByRole('radio', { name: 'Samples' }).click();

    // --- the drum machine: Play; the play column; its steps on deck A's beats ---
    await page.click('dj-drums dj-button[name="play"] button');
    const cols = new Set();
    let loudest = 0; // its sounds have silence between them: the loudest reading over the time
    for (let i = 0; i < 40; i += 1) {
      cols.add(await page.evaluate(() => [...document.querySelectorAll('dj-drums dj-grid .dj-cell')].findIndex((c) => c.hasAttribute('data-now'))));
      loudest = Math.max(loudest, (await playerReading('drums')).rms);
      await sleep(40); // 40 looks over the bar: its play column and its loudest reading
    }
    check(name, 'the drum machine plays once Play is down: the play column crosses the grid and it sounds', cols.size >= 6 && loudest > 0, `columns seen ${[...cols].sort((a, b) => a - b).join(' ')}; loudest RMS ${loudest.toFixed(4)}`);
    const steps = await page.evaluate(() => {
      const s = window.patchdeck.sound;
      const [out, dr] = [s.engine.reading(0), s.engine.reading(s.made.get('drums').blocks[0])];
      return { step: dr.position, beat: out.position, same: out.frame === dr.frame };
    });
    check(name, 'the step the drum machine played last is the one the desk\'s place is in (sixteenths of deck A\'s bars)', steps.same && Math.floor(((steps.beat * 4) % 16 + 16) % 16) === steps.step || Math.floor(((steps.beat * 4) % 16 + 16) % 16) === (steps.step + 1) % 16, JSON.stringify(steps));
    await page.click('dj-drums dj-button[name="play"] button');

    // --- the synth: the computer's keys; the time from a key to its sound ---
    await page.locator('dj-synth').scrollIntoViewIfNeeded();
    await page.locator('dj-synth .dj-m-name').click(); // the page has the keys, no control has them
    const delays = [];
    for (const k of ['z', 'c', 'b', 'q', 'e']) {
      await page.keyboard.down(k);
      await sleep(250); // the key is held this long
      const lit = await page.evaluate(() => [...document.querySelectorAll('dj-synth dj-grid .dj-pipe')].some((p) => +getComputedStyle(p).getPropertyValue('--lv') > 0));
      const m = await page.evaluate(() => { const sy = window.patchdeck.rig.get('synth'); return { rms: window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get('synth').blocks[0]).rms, delay: sy.delayMs, notes: [...sy.notes.values()].map((n) => +n.level.toFixed(3)), started: sy.started, pressedAt: sy.pressedAt }; });
      delays.push({ key: k, lit, ...m });
      await page.keyboard.up(k);
      await sleep(100); // the time between two keys of a hand
    }
    check(name, 'the computer\'s keys play the synth: each key sounds and lights its key on the keyboard', delays.every((d) => d.rms > 0 && d.lit), JSON.stringify(delays.map((d) => ({ key: d.key, rms: +d.rms.toFixed(4), lit: d.lit, notes: d.notes, started: d.started, pressedAt: d.pressedAt }))));
    const ms = delays.map((d) => d.delay).filter((d) => typeof d === 'number');
    const caps = await page.evaluate(() => ({ outputTimestamp: typeof AudioContext.prototype.getOutputTimestamp === 'function', baseLatency: window.patchdeck.sound.ctx.baseLatency, outputLatency: window.patchdeck.sound.ctx.outputLatency }));
    // A sample cannot be heard before the output delay the browser reports. The page sees the context's clock
    // move in steps (a whole output buffer at a time, not a block of 128 frames: in the stamped run of 11 Dec 2026
    // Chromium gave 54.8 ms against its 58 ms), so 15 ms less is allowed.
    const least = ((caps.baseLatency ?? 0) + (caps.outputLatency ?? 0)) * 1000 - 15;
    check(name, 'the time from a key to its sound is measured from the browser\'s own report of its output (a number for every key, no more than 15 ms under the output delay it reports)', ms.length === delays.length && ms.every((d) => d >= least && d < 1000), `${ms.map((d) => d.toFixed(1)).join(', ')} ms; ${JSON.stringify(caps)}`);
    const said = await page.textContent('dj-synth [name="delay"]');
    const middle = Math.max(0, Math.round([...ms].sort((a, b) => a - b)[(ms.length - 1) >> 1]));
    check(name, 'the synth says the time from a key to its sound: the middle value of the last five keys', new RegExp(`^Key to sound: ${middle} ms, the middle of the last ${ms.length} keys`).test(said ?? ''), `${said}; the five: ${ms.map((d) => d.toFixed(1)).join(', ')}`);
    // a German keyboard: the key in Z's place gives "y"; by its place (the event's code) it plays the lowest key
    const placeKey = (type) => page.evaluate((t) => document.dispatchEvent(new KeyboardEvent(t, { key: 'y', code: 'KeyZ', bubbles: true })), type);
    await placeKey('keydown');
    await soon(page, () => [...window.patchdeck.rig.get('synth').notes.values()].some((n) => n.held), null, 150);
    const placed = await page.evaluate(() => [...window.patchdeck.rig.get('synth').notes].filter(([, n]) => n.held).map(([k]) => k));
    await placeKey('keyup');
    check(name, "the computer's keys play by their place: on a German keyboard the key in Z's place (it types \"y\") plays the lowest key", JSON.stringify(placed) === '[0]', JSON.stringify(placed));
    // a bare click on a key (a screen reader, a switch) holds its note for half a second
    await sleep(400); // the last note's release is over
    await page.evaluate(() => document.querySelectorAll('dj-synth dj-grid .dj-cell')[4].click());
    await sleep(250); // inside the half second its note is held
    const bareHeld = await page.evaluate(() => window.patchdeck.rig.get('synth').notes.get(4)?.held === true);
    await sleep(600); // past it
    const bareLet = await page.evaluate(() => window.patchdeck.rig.get('synth').notes.get(4)?.held !== true);
    check(name, 'a bare click on a synth key (a screen reader or a switch) holds its note for half a second, then lets it go', bareHeld && bareLet, JSON.stringify({ bareHeld, bareLet }));

    // --- the faces follow the Mode, the Bank and the octave at once (they stayed until something else on the desk changed), and what changed them keeps the focus ---
    const faced = async (module, part, key) => {
      await page.press(`${module} dj-${part === 'up' || part === 'down' ? 'button' : 'choice'}[name="${part}"] ${part === 'up' || part === 'down' ? 'button' : '[aria-checked="true"]'}`, key);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      return page.evaluate((m) => {
        const cells = [...document.querySelectorAll(`${m} dj-grid .dj-cell`)];
        const more = m === 'dj-pads' ? [cells[8].getAttribute('aria-label'), document.querySelector('dj-pads dj-button[name="own"]').hidden ? '' : 'Your sound'] : [document.querySelector('dj-synth dj-readout[name="octave"]').textContent.replace(/[^\d+−]/g, '')];
        return [cells[0].getAttribute('aria-label'), ...more, document.activeElement?.closest('[name]')?.getAttribute('name')].join(' | ');
      }, module);
    };
    const faces = [];
    for (const [part, key] of [['mode', 'ArrowRight'], ['mode', 'ArrowRight'], ['mode', 'ArrowRight'], ['bank', 'ArrowRight'], ['bank', 'ArrowLeft']]) faces.push(await faced('dj-pads', part, key));
    for (const part of ['up', 'down']) faces.push(await faced('dj-synth', part, 'Enter'));
    const wanted = ['Deck A, Cue 1 | Pad 9: no deck C on this desk |  | mode', 'Deck A, loop roll 1/8 beat | Pad 9: no deck C on this desk |  | mode', 'Kick | Bass |  | mode', 'Pad 1: empty | Pad 9: empty | Your sound | bank', 'Kick | Bass |  | bank', /^C4\b.* \| \+1 \| up$/, /^C3\b.* \| 0 \| down$/];
    check(name, 'the pads show what they do once the Mode or the Bank is chosen, the synth its octave, and the key that changed them keeps the focus', faces.every((f, i) => (typeof wanted[i] === 'string' ? f === wanted[i] : wanted[i].test(f))), faces.join('; '));

    // --- a sound of one's own on a pad of the second bank ---
    await page.getByRole('radio', { name: 'Off' }).first().click();
    await page.getByRole('radio', { name: 'Your sounds' }).click();
    await page.locator('dj-pads dj-grid .dj-cell').nth(2).click();
    await page.setInputFiles('dj-pads input[name="file"]', [`${FILES}/kept-one.wav`]);
    await until(page, () => window.patchdeck.rig.get('pads').sounds[18].name === 'kept-one', null, 15000);
    const ownBefore = (await playerReading('pads')).position;
    await page.locator('dj-pads dj-grid .dj-cell').nth(2).click();
    await until(page, (b) => window.patchdeck.sound.engine.reading(window.patchdeck.sound.made.get('pads').blocks[0]).position > b, ownBefore, 5000);
    const cell = await page.locator('dj-pads dj-grid .dj-cell').nth(2).getAttribute('aria-label');
    check(name, 'a sound of one\'s own goes onto pad 3 of the second bank, takes its name and plays', /kept-one/.test(cell ?? ''), cell);
    await page.getByRole('radio', { name: 'Built-in' }).click();

    // --- levels 4 and 6 while both decks play ---
    await page.click('dj-deck[module="deck:B"] dj-button[name="play"] button');
    await page.getByRole('radio', { name: '4 Match' }).click();
    await until(page, (m) => !window.patchdeck.sound.made.has('pads') && !window.patchdeck.sound.made.has(m[0]) && !window.patchdeck.sound.pending, MIXES, 15000);
    await page.getByRole('radio', { name: '6 Play along' }).click();
    await until(page, (m) => window.patchdeck.sound.made.has(m[1]) && !window.patchdeck.sound.pending, MIXES, 15000);
    const st = await page.evaluate(async () => ({ stats: await window.patchdeck.sound.engine.stats(), refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected, playing: ['deck:A', 'deck:B'].map((d) => window.patchdeck.rig.get(d).deck.playing) }));
    check(name, 'levels 6 -> 4 -> 6 while both decks play: the players and the two gains go and come back, nothing refused, no late block', st.refused === 0 && st.rejected === 0 && st.stats.late === 0 && st.playing.every(Boolean), JSON.stringify({ refused: st.refused, rejected: st.rejected, late: st.stats.late, maxLateMs: st.stats.maxLateMs, workMs: st.stats.maxLateWorkMs, soundMs: st.stats.maxLateSoundMs, playing: st.playing })); // workMs: the engine's own work over the stretch it fell behind in, against that stretch's sound

    // --- no light flashes at level 6, with the drum machine running ---
    await page.click('dj-drums dj-button[name="play"] button');
    const m = await flashCheck(page, name, 8, 'level 6, the drum machine playing');
    const mine = m.lights.filter((l) => /^(pads|drums|synth) /.test(l.name)).length;
    check(name, 'level 6: the flashing measure read the lights of the pads, the drum machine and the synth', mine >= 16 + 64 + 4 + 24, `${mine} of their lights`);
    await page.click('dj-drums dj-button[name="play"] button');

    // --- a loop roll held while the level changes the decks on the desk, by a hand off the screen and by the mouse: let go, it ends ---
    // (the pads' cells are made again then: the cell held went with them, its lift was lost, and deck A rolled on until its
    // pad was pressed again; the recheck of wave 6's text lane)
    const toLevel = async (n) => {
      await page.getByRole('radio', { name: `${n} ${setupOf(n).name}`, exact: true }).evaluate((el) => el.click()); // not by the mouse: it may hold a pad
      await until(page, (l) => window.patchdeck.rig.setup.level === l && !window.patchdeck.sound.pending, n, 15000);
    };
    /** What a roll's pad and its deck were doing (said if a wait below times out). */
    const rollState = () => page.evaluate(() => {
      const p = window.patchdeck;
      const cells = [...document.querySelectorAll('dj-pads dj-grid .dj-cell')];
      return { level: p.rig.setup.level, pads: [p.rig.get('pads').on, p.rig.get('pads').controls.mode], playing: p.rig.get('deck:A')?.deck.playing, face: cells[1]?.getAttribute('aria-label'), down: cells.flatMap((c, i) => (c.hasAttribute('data-down') ? [i] : [])), rolls: [...p.sound.rolls].map(([id, r]) => [id, r.count]) };
    });
    const traced = (what) => async (e) => {
      throw new Error(`${e.message.split('\n')[0]} | ${what} | ${JSON.stringify(await rollState())}`);
    };
    await page.locator('dj-pads').scrollIntoViewIfNeeded();
    // Loop roll chosen and pad 2 held by a hand off the screen in the same moment (one hand on the screen, the other on a
    // controller): the faces are made as the mode is chosen, so the pad is not let go when they are (a frame later, it was)
    await page.evaluate(() => {
      [...document.querySelectorAll('dj-pads dj-choice[name="mode"] [role="radio"]')].find((r) => /loop roll/i.test(r.textContent ?? ''))?.click();
      document.querySelector('dj-pads dj-grid').holdCell(1, true);
    });
    const rolledOn = [];
    for (const [hand, to] of [['a hand off the screen', 7], ['the mouse', 6]]) {
      if (hand === 'the mouse') {
        // the pads stand still before the mouse goes to them: the modules of level 7 grow in around them
        const cell = page.locator('dj-pads dj-grid .dj-cell').nth(1);
        await cell.scrollIntoViewIfNeeded();
        let box = await cell.boundingBox();
        for (let i = 0; i < 20; i += 1) {
          await sleep(100);
          const now = await cell.boundingBox();
          if (now.x === box.x && now.y === box.y) break;
          box = now;
        }
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
      }
      await until(page, () => (window.patchdeck.sound.rolls.get('deck:A')?.count ?? 0) > 0, null, 5000).catch(traced(`the roll held by ${hand}`));
      await toLevel(to);
      if (hand === 'the mouse') await page.mouse.up();
      else await page.evaluate(() => document.querySelector('dj-pads dj-grid').holdCell(1, false));
      await sleep(400); // the click that may follow the mouse's lift must not start a roll either
      rolledOn.push(await page.evaluate(([h, l]) => ({ hand: h, to: l, rolls: [...window.patchdeck.sound.rolls.keys()], down: document.querySelectorAll('dj-pads dj-grid .dj-cell[data-down]').length }), [hand, to]));
    }
    check(name, 'a loop roll held while the level changes the decks on the desk (6 to 7 by a hand off the screen, 7 to 6 by the mouse) ends with its pad, and no pad shows itself down', rolledOn.every((r) => r.rolls.length === 0 && r.down === 0), JSON.stringify(rolledOn));
    await page.getByRole('radio', { name: 'Samples' }).click();

    // --- pictures, targets, the keyboard walk (with analysed tracks on the decks) ---
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const box = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, form: document.getElementById('app').dataset.form, players: ['dj-pads', 'dj-drums', 'dj-synth'].map((t) => Math.round(document.querySelector(t).getBoundingClientRect().width)) }));
      await shot(page, `${name}-level6-${w}x${h}`, { fullPage: true });
      check(name, `level 6: no sideways scroll at ${w} by ${h} (${box.form} form), the players shown`, box.sw <= box.cw && box.players.every((x) => x > 0), `${box.sw} / ${box.cw}; players ${box.players.join(', ')} px wide`);
      // the players' targets (the level 5 deck's own, its cue points and loop keys, are measured by the part "deck5")
      const t = await smallTargets(page, 'dj-pads, dj-drums, dj-synth');
      check(name, `level 6: no target of the players under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 260);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const reached = new Set(stops.map((s) => s.where));
    check(name, 'level 6: keyboard walk: every stop shows its focus ring, and the pads, the drum machine and the synth are reached', bad.length === 0 && ['pads', 'drums', 'synth'].every((w) => reached.has(w)), bad.join('; ') || `${stops.length} stops; ${[...reached].join(', ')}`);
  } catch (err) {
    check(name, 'the beats run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (beats run)', errors.length === 0, errors.join(' | '));
  await context.close();
  await fingerRoll(name, browser);
  await browser.close();
}

/**
 * A finger on pad 2 while the pads' Mode changes (a controller, or the other hand), on a page of its own with a touch screen.
 * The browser's click on the lift lands on the pad made since, and was taken for a bare press (a screen reader's): Samples to
 * Loop roll latched a roll on deck A, Loop roll to Cues set cue point 2 (the recheck of wave 6's text lane). Chromium holds the
 * finger through the DevTools protocol; Playwright has no held touch in Firefox, only a tap, so there Mode changes as the
 * tap goes down.
 */
async function fingerRoll(name, browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = name === 'chromium' ? await context.newCDPSession(page) : null;
  try {
    await page.goto(`${URL_}?level=6`);
    await ready(page);
    const [m120] = MATCH;
    await page.setInputFiles('pd-tracks input[name="pick"]', `${FILES}/${m120.name}`);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
    await analysed(page, m120.name);
    await rowOf(page, m120.name).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, (t) => { const d = window.patchdeck.rig.get('deck:A').deck; return d.track.title === t && d.track.grid && d.track.loaded; }, m120.name.replace('.wav', ''));
    await page.click('dj-deck[module="deck:A"] dj-button[name="play"] button');
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.playing, null, 10000);
    /** Chooses a Mode as control.js does (a click on its option key). */
    const mode = (label) => page.evaluate((l) => [...document.querySelectorAll('dj-pads dj-choice[name="mode"] [role="radio"]')].find((r) => r.textContent?.trim() === l)?.click(), label);
    const state = () => page.evaluate(() => {
      const p = window.patchdeck;
      return { mode: p.rig.get('pads').controls.mode, rolls: [...p.sound.rolls].map(([id, r]) => [id, r.count]), cue2: p.rig.get('deck:A').cues[1], said: document.querySelector('.dj-sr[role="status"]')?.textContent ?? '' };
    });
    const out = [];
    for (const [from, to] of [['Samples', 'Loop roll'], ['Loop roll', 'Cues']]) {
      await mode(from);
      await sleep(100);
      const cell = page.locator('dj-pads dj-grid .dj-cell').nth(1);
      await cell.scrollIntoViewIfNeeded();
      await sleep(300);
      const box = await cell.boundingBox();
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      if (cdp) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, id: 1 }] });
        if (from === 'Loop roll') await until(page, () => (window.patchdeck.sound.rolls.get('deck:A')?.count ?? 0) > 0, null, 5000).catch(async (e) => { throw new Error(`${e.message.split('\n')[0]} | the finger's roll | ${JSON.stringify(await state())}`); });
        else await sleep(150);
        await mode(to);
        await sleep(150);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.evaluate((l) => document.querySelector('dj-pads dj-grid').addEventListener('pointerdown', () => [...document.querySelectorAll('dj-pads dj-choice[name="mode"] [role="radio"]')].find((r) => r.textContent?.trim() === l)?.click(), { once: true }), to);
        await page.touchscreen.tap(at.x, at.y);
      }
      await sleep(600); // a roll latched by the lift would have begun by now (the next quarter beat at 120 BPM is 125 ms away)
      out.push({ from, to, ...(await state()) });
    }
    const how = cdp ? 'held, then Mode changed' : 'a tap, Mode changed as it goes down';
    check(name, `a finger on a pad while Mode changes (${how}): Samples to Loop roll, its lift starts no roll; Loop roll to Cues, the roll ends and the lift sets no cue point`, out.length === 2 && out.every((r) => r.mode === (r.to === 'Cues' ? 'cues' : 'roll') && r.rolls.length === 0 && r.cue2 == null && !/until you press|set$/.test(r.said)), JSON.stringify(out));
    if (cdp) {
      // two fingers drumming: finger 1 on pad 1, then finger 1's lift and finger 2's press on pad 2 sent together (touchEnd
      // and touchStart at once: Chromium then gives finger 2's press before finger 1's click), three times in each Mode. Each
      // press sounds once and lets go, nothing is a bare press (a screen reader's), and no roll stays on (the text lane's
      // recheck: double hits, an extra cue point, a roll that latched on)
      const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      const padAt = async (i) => {
        const b = await page.locator('dj-pads dj-grid .dj-cell').nth(i).boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      const drums = {};
      for (const label of ['Loop roll', 'Cues', 'Samples']) {
        await mode(label);
        await sleep(150);
        await page.evaluate(() => {
          const p = window.patchdeck;
          for (const id of [...p.sound.rolls.keys()]) p.sound.unroll(p.rig.get(id));
          window.drummed = [];
          const grid = document.querySelector('dj-pads dj-grid');
          if (!grid.drumHeard) grid.addEventListener('dj-cell', (e) => window.drummed.push(`${e.detail.index}${e.detail.on ? '+' : '-'}${e.detail.bare ? 'b' : ''}`));
          grid.drumHeard = true;
        });
        const [p, q] = [await padAt(0), await padAt(1)];
        for (let k = 0; k < 3; k += 1) {
          await touch('touchStart', [{ ...p, id: 1 }]);
          await sleep(60);
          await Promise.all([touch('touchEnd', []), touch('touchStart', [{ ...q, id: 2 }])]);
          await sleep(60);
          await touch('touchEnd', []);
          await sleep(250);
        }
        await sleep(600); // a roll latched by a lift would have begun by now
        drums[label] = await page.evaluate(() => ({ heard: window.drummed.join(' '), rolls: [...window.patchdeck.sound.rolls].map(([id, r]) => `${id}x${r.count}`), said: document.querySelector('.dj-sr[role="status"]')?.textContent ?? '' }));
      }
      check(name, "two fingers drumming, finger 1's lift and finger 2's press sent together, in Loop roll, Cues and Samples: each press sounds once and lets go, none is a bare press, and no roll stays on", Object.values(drums).every((d) => { const e = d.heard.split(' '); return e.length === 12 && !d.heard.includes('b') && e.filter((x) => x.endsWith('+')).length === 6 && ['0', '1'].every((c) => e.filter((x) => x[0] === c).join(' ') === `${c}+ ${c}- ${c}+ ${c}- ${c}+ ${c}-`) && d.rolls.length === 0 && !/until you press/.test(d.said); }), JSON.stringify(drums));
    }
    if (cdp) {
      // the pads leave the desk (level 6 to 5) while the finger holds a roll: the roll ends with them, and the lift tells the
      // module on its way out nothing (its listener found no state: a script error, caught below)
      await mode('Loop roll');
      await sleep(100);
      const box = await page.locator('dj-pads dj-grid .dj-cell').nth(1).boundingBox();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] });
      await until(page, () => (window.patchdeck.sound.rolls.get('deck:A')?.count ?? 0) > 0, null, 5000);
      await page.getByRole('radio', { name: `5 ${setupOf(5).name}`, exact: true }).evaluate((el) => el.click());
      await until(page, () => window.patchdeck.rig.setup.level === 5 && !window.patchdeck.sound.pending, null, 15000);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(600);
      const left = await page.evaluate(() => ({ pads: !!window.patchdeck.rig.get('pads'), rolls: [...window.patchdeck.sound.rolls.keys()], playing: window.patchdeck.rig.get('deck:A').deck.playing }));
      check(name, 'a finger holding a loop roll as the pads leave the desk (level 6 to 5): the roll ends with them, deck A plays on, and the lift tells no one', !left.pads && left.rolls.length === 0 && left.playing, JSON.stringify(left));
    }
  } catch (err) {
    check(name, 'the finger roll run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (finger roll run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/**
 * Level 5's effects unit ("fx", Chromium and Firefox): its engine block stands between the crossfader and
 * the master and, added, changes nothing heard; Effect and Time by keys and clicks, Amount by keys, a drag,
 * the wheel and a double click (what the engine heard), On by a click and by keys; the desk's one clock
 * follows the deck that leads, not the crossfader, and the time is said at its tempo; engaged,
 * the echo adds to what reaches it; no light flashes with fast music; pictures and targets at every size
 * and on the long and tall forms, with analysed tracks on both decks; the keyboard walk reaches it. In
 * Chromium also a finger on the tall form.
 */
async function fxRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const key = async (sel, ...keys) => {
    await page.focus(sel);
    for (const k of keys) await page.keyboard.press(k);
  };
  const fxv = (c) => engineValue(page, 'fx:1', 0, c);
  try {
    await page.goto(URL_);
    await ready(page);
    await level5(page);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${MATCH[0].name}`, `${FILES}/${MATCH[1].name}`, `${FILES}/beats-8.wav`]);
    await until(page, () => window.patchdeck.tracks.list.size === 3);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('fx:1') && !window.patchdeck.sound.pending);
    const wiring = await page.evaluate(() => {
      const s = window.patchdeck.sound;
      const [fx, cross, master] = ['fx:1', 'cross', 'master'].map((i) => s.made.get(i).blocks);
      return { kind: s.blocks.blocks[fx[0]].kind, fxIn: s.blocks.inputs(fx[0])[0], cross: cross[0], masterIn: s.blocks.inputs(master[0])[0], fx: fx[0], engage: s.blocks.value(fx[0], 'engage') };
    });
    check(name, 'level 5: the effects unit is an fx block between the crossfader and the master, added out (engage 0)', wiring.kind === 'fx' && wiring.fxIn === wiring.cross && wiring.masterIn === wiring.fx && wiring.engage === 0, JSON.stringify(wiring));
    // every analysis done first (none runs while the tempo and the lights are measured), then both decks
    // loaded, then both started: the 70 s tracks must not end while a slow browser analyses the others
    for (const n of [MATCH[0].name, MATCH[1].name, 'beats-8.wav']) await analysed(page, n);
    for (const [i, deck] of [[0, 'deck:A'], [1, 'deck:B']]) {
      await rowOf(page, MATCH[i].name).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, ([d, n]) => window.patchdeck.rig.get(d).deck.track.loaded && window.patchdeck.rig.get(d).deck.track.grid && window.patchdeck.rig.get(d).deck.track.title === n, [deck, MATCH[i].name.replace('.wav', '')]);
    }
    for (const deck of ['deck:A', 'deck:B']) {
      await page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
      await until(page, (d) => window.patchdeck.rig.get(d).deck.playing, deck, 10000).catch(async () => {
        throw new Error(`${deck} did not start: ${JSON.stringify(await deckOf(page, deck))}`);
      });
    }
    await sleep(800); // real time: both decks' sound comes through the crossfader and the unit
    // Out, it passes what reaches it: one reading of both, the same peak.
    const [out0, in0] = await readingsOf(page, ['fx:1', 'cross']);
    check(name, 'the effects unit out (not engaged) passes what reaches it: the same peak and bands in one reading', out0.frame === in0.frame && out0.peak === in0.peak && ['low', 'mid', 'high'].every((b) => Math.abs(out0[b] - in0[b]) <= 1e-9 * Math.max(in0[b], 1e-12)), `${JSON.stringify(out0)} / ${JSON.stringify(in0)}`);

    // --- the desk's tempo: the desk's one clock, which follows the deck that leads, not the crossfader ---
    const tempo = async (x) => {
      await key('dj-crossfader dj-fader[name="value"] input', x === 0 ? 'Home' : 'End');
      // the rig takes the tempo on its next frame: a slow headless browser may draw only a few frames a second
      await until(page, () => { const p = window.patchdeck; const lead = p.sound.leadName(); return lead !== '' && Math.abs(p.sound.deskBpm - p.rig.get(`deck:${lead}`).deck.bpm) < 1e-6 && document.querySelector('dj-fx .fx-say').textContent.includes(`${p.rig.bpm.toFixed(1)} BPM`); }, null, 5000).catch(() => {});
      return page.evaluate(() => { const p = window.patchdeck; return { bpm: p.rig.bpm, desk: p.sound.deskBpm, lead: p.sound.leadName(), a: p.rig.get('deck:A').deck.bpm, b: p.rig.get('deck:B').deck.bpm, cross: p.rig.get('cross').controls.value, say: document.querySelector('dj-fx .fx-say').textContent }; });
    };
    const onA = await tempo(0);
    const onB = await tempo(1);
    check(name, "the effects keep time with the desk's one clock: it follows the deck that leads (A: it plays and is not synced), not the crossfader (at A, then at B), and the unit says the time at it", onA.lead === 'A' && onB.lead === 'A' && Math.abs(onA.desk - onA.a) < 1e-6 && Math.abs(onB.desk - onA.a) < 1e-6 && onA.bpm === onA.desk && Math.abs(onA.a - MATCH[0].bpm) < 2 && onB.say.includes(`${onB.desk.toFixed(1)} BPM`) && /^Echo every 1\/2 beat: \d+ ms/.test(onB.say), `${JSON.stringify(onA)} / ${JSON.stringify(onB)}`);
    await key('dj-crossfader dj-fader[name="value"] input', 'Delete');

    // --- Effect and Time: keys and clicks ---
    const effectKey = 'dj-fx dj-choice[name="effect"] [role="radio"][aria-checked="true"]';
    await key(effectKey, 'ArrowRight');
    const e1 = await fxv('effect');
    await page.keyboard.press('ArrowRight');
    const e2 = await fxv('effect');
    await page.keyboard.press('Home');
    const e0 = await fxv('effect');
    await page.getByRole('radio', { name: 'Reverb' }).click();
    const eClick = [await fxv('effect'), await control(page, 'fx:1', 'effect')];
    await page.getByRole('radio', { name: 'Echo' }).click();
    check(name, 'Effect by keys (arrow, arrow, Home) and by a click: echo, reverb, flanger in the engine', e1 === 1 && e2 === 2 && e0 === 0 && eClick[0] === 1 && eClick[1] === 'reverb' && (await fxv('effect')) === 0, `${e1}, ${e2}, ${e0}, ${eClick}`);
    const timeGroup = page.locator('dj-fx dj-choice[name="time"]');
    await timeGroup.getByRole('radio', { name: '3/4' }).click();
    const t34 = await fxv('beats');
    await key('dj-fx dj-choice[name="time"] [role="radio"][aria-checked="true"]', 'ArrowRight');
    const t1 = await fxv('beats');
    await page.keyboard.press('End');
    const t2 = await fxv('beats');
    await page.keyboard.press('Home');
    const tq = await fxv('beats');
    await timeGroup.getByRole('radio', { name: '1/2' }).click();
    check(name, 'Time in beats by a click (3/4) and keys (arrow to 1, End to 2, Home to 1/4): the engine follows', t34 === 0.75 && t1 === 1 && t2 === 2 && tq === 0.25 && (await fxv('beats')) === 0.5, `${t34}, ${t1}, ${t2}, ${tq}`);

    // --- Amount: keys, a drag, the wheel, a double click ---
    const amountSel = 'dj-fx dj-knob[name="amount"] input';
    await key(amountSel, 'End');
    const aTop = await fxv('amount');
    await page.keyboard.press('Home');
    const aOff = await fxv('amount');
    await page.keyboard.press('Delete');
    const aHome = await fxv('amount');
    const amount = page.locator('dj-fx dj-knob[name="amount"] .dj-c-body');
    await drag(page, amount, 40);
    const aDragged = await control(page, 'fx:1', 'amount');
    await wheelOn(page, amount, false);
    const aWheeled = await control(page, 'fx:1', 'amount');
    check(name, 'Amount by keys (End 100 %, Home 0 %, Delete back to 50 %), a drag to the right and a notch of the wheel down; the engine follows', aTop === 1 && aOff === 0 && aHome === 0.5 && aDragged > 0.5 && aWheeled < aDragged && (await fxv('amount')) === aWheeled && (await page.getAttribute(amountSel, 'aria-valuetext')) === `${Math.round(aWheeled * 100)} %`, `${aTop}, ${aOff}, ${aHome}, ${aDragged.toFixed(3)}, ${aWheeled.toFixed(3)}`);
    const aClick = await doubleClickHeard(page, amount, ['fx:1', 'amount'], [0, 'amount'], 0.9);
    check(name, 'a double click on Amount: back to 50 %, and the engine never hears the clicked place', aClick.home === 0.5 && aClick.double.every((v) => v === 0.5) && aClick.early.length === 0 && aClick.single.length === 1 && aClick.single[0] > 0.5, `double click sent ${JSON.stringify(aClick.double)}; one click sent ${JSON.stringify(aClick.single)}`);
    await key(amountSel, 'End');

    // --- On: a click, Space, Enter; engaged, the echo adds to what reaches it ---
    await page.click('dj-fx dj-button[name="engaged"] button');
    const on1 = await fxv('engage');
    await sleep(1500); // real time: the echoes add up over a few beats
    // over 1.5 s, three beats: in one reading of a moment the echo may fall on the sound's own quiet or loud (1.03 to 5.9
    // times louder in twelve runs)
    const [out1, in1] = (await Promise.all(['fx:1', 'cross'].map((id) => bandPower(page, id, 'rms')))).map((p) => ({ rms: Math.sqrt(p) }));
    await page.keyboard.press('Space');
    const on2 = await fxv('engage');
    await page.keyboard.press('Enter');
    const on3 = await fxv('engage');
    check(name, 'On by a click, Space and Enter: the engine follows (1, 0, 1)', on1 === 1 && on2 === 0 && on3 === 1, `${on1}, ${on2}, ${on3}`);
    check(name, 'engaged at full amount, the echo adds to what reaches it: what leaves the unit is louder than what enters it', out1.rms > 1.05 * in1.rms, `out ${out1.rms.toFixed(4)}, in ${in1.rms.toFixed(4)}`);
    const pressed = await page.getAttribute('dj-fx dj-button[name="engaged"] button', 'aria-pressed');
    check(name, 'On says its state to a screen reader (aria-pressed) and has a name', pressed === 'true' && (await page.getAttribute('dj-fx dj-button[name="engaged"] button', 'aria-label')) === 'Effect on', `aria-pressed ${pressed}`);
    await page.getByRole('radio', { name: 'Flanger' }).click();
    await soon(page, () => window.patchdeck.rig.get('fx:1').sweep > 0, null, 500);
    const sweep = await page.evaluate(() => window.patchdeck.rig.get('fx:1').sweep);
    check(name, "the flanger's comb comes from the engine's reading (where it is in its sweep)", sweep > 0 && sweep <= 1, `${sweep}`);
    await page.getByRole('radio', { name: 'Echo' }).click();

    // --- fast music with the echo engaged: no light flashes, in two forms ---
    for (const [w, h] of [[1280, 800], [1080, 1920]]) {
      await sizeTo(page, w, h);
      const m = await flashCheck(page, name, 8, `level 5, the echo engaged, ${w} by ${h}`);
      check(name, `level 5 (${w} by ${h}): the flashing measure read the effects unit's view`, m.views === 1, `${m.views} views`);
    }

    // --- pictures, targets, the keyboard walk, with analysed tracks on both decks ---
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form, fx: document.querySelector('dj-fx').getBoundingClientRect().width }));
      await shot(page, `${name}-level5-${w}x${h}`, { fullPage: m.form !== 'long' });
      // the long row of levels 5 and 6 scrolls down where it is higher than the box (forms.js, FULL_LONG)
      check(name, `level 5: no sideways scroll at ${w} by ${h} (${m.form} form), the effects unit shown`, m.sw <= m.cw && m.fx > 0, `${m.sw} / ${m.cw}${m.form === 'long' ? `; height ${m.sh} / ${m.ch}` : ''}; effects unit ${Math.round(m.fx)} px wide`);
      const t = await smallTargets(page);
      check(name, `level 5: no target under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 160);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const atFx = stops.filter((s) => s.where === 'fx:1').map((s) => s.kind);
    check(name, 'level 5: keyboard walk: every stop shows its focus ring, and the effects unit\'s power, Effect, Time, Amount and On are reached', bad.length === 0 && ['power switch', 'dj-choice', 'dj-knob', 'dj-button'].every((k) => atFx.includes(k)) && atFx.filter((k) => k === 'dj-choice').length === 2, bad.join('; ') || `${stops.length} stops; at the effects unit: ${atFx.join(', ')}`);
  } catch (err) {
    check(name, 'the fx run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (fx run)', errors.length === 0, errors.join(' | '));
  await context.close();
  if (name === 'chromium') await fxFinger(name, browser);
  await browser.close();
}

/** A finger on level 5's effects unit, on the tall form (whole hands): a tap on On, on a Time and an Effect, a drag on Amount, a double tap. */
async function fxFinger(name, browser) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  try {
    await page.goto(URL_);
    await ready(page);
    await level5(page);
    await tap(page.locator('#start button'));
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('fx:1') && !window.patchdeck.sound.pending);
    await tap(page.locator('dj-fx dj-button[name="engaged"] button'));
    await tap(page.locator('dj-fx dj-choice[name="time"]').getByRole('radio', { name: '2', exact: true }));
    await tap(page.getByRole('radio', { name: 'Reverb' }));
    check(name, 'a finger: taps on On, on Time 2 and on Reverb (tall form, whole hands)', (await engineValue(page, 'fx:1', 0, 'engage')) === 1 && (await engineValue(page, 'fx:1', 0, 'beats')) === 2 && (await engineValue(page, 'fx:1', 0, 'effect')) === 1);
    const amount = page.locator('dj-fx dj-knob[name="amount"] .dj-c-body');
    await fingerDrag(cdp, await pointOn(amount), -50);
    const av = await control(page, 'fx:1', 'amount');
    await record(page);
    await tap(amount, 0.85);
    await sleep(150); // the time between the two taps of a hand
    await tap(amount, 0.85);
    await sleep(500); // past the 350 ms in which a second tap may come: all the two taps sent, and nothing after it
    const sent = await sentTo(page, 'fx:1', 0, 'amount');
    check(name, 'a finger drags Amount sideways, and a double tap puts it back to 50 %; the engine hears only that', av < 0.5 && (await control(page, 'fx:1', 'amount')) === 0.5 && sent.length === 1 && sent[0] === 0.5, `dragged to ${av.toFixed(3)}; the double tap sent ${JSON.stringify(sent)}`);
  } catch (err) {
    check(name, 'the fx finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (fx finger run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/** A finger on level 3's strip, on the tall form (whole hands): a tap on Cut, a drag on an EQ band, a double tap on the filter. */
async function stripFinger(name, browser) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  try {
    await page.goto(`${URL_}?level=3`);
    await ready(page);
    await tap(page.locator('#start button'));
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    await tap(page.locator('dj-eq[module="eq:B"] dj-button[name="cut-high"] button'));
    check(name, 'a finger: a tap on Cut High (tall form, whole hands)', (await engineValue(page, 'eq:B', 0, 'kill_high')) === 1);
    const high = page.locator('dj-eq[module="eq:B"] dj-knob[name="high"] .dj-c-body');
    await fingerDrag(cdp, await pointOn(high), -50);
    const hv = await control(page, 'eq:B', 'high');
    check(name, 'a finger drags High sideways; the engine follows', hv < 0.5 && (await engineValue(page, 'eq:B', 0, 'high')) === gainOf(hv), `${hv.toFixed(3)}`);
    const filter = page.locator('dj-filter[module="filter:B"] dj-knob[name="filter"] .dj-c-body');
    await fingerDrag(cdp, await pointOn(filter), 60);
    const fv = await control(page, 'filter:B', 'filter');
    await record(page);
    await tap(filter, 0.15);
    await sleep(150); // the time between the two taps of a hand
    await tap(filter, 0.15);
    await sleep(500); // past the 350 ms in which a second tap may come: all the two taps sent, and nothing after it
    const sent = await sentTo(page, 'filter:B', 0, 'filter');
    check(name, 'a finger drags the filter to a high-pass, and a double tap puts it back to the middle; the engine hears only that', fv > 0.5 && (await control(page, 'filter:B', 'filter')) === 0.5 && sent.length === 1 && sent[0] === 0, `dragged to ${fv.toFixed(3)}; the double tap sent ${JSON.stringify(sent)}`);
  } catch (err) {
    check(name, 'the strip finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (strip finger run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/** The mean RMS level of what leaves the master (the engine's output block) over `ms`, from its readings. */
const mixLevel = (page, ms = 1000) => page.evaluate((t) => new Promise((resolve) => {
  const s = window.patchdeck.sound;
  let [sum, n] = [0, 0];
  const off = s.engine.on('r', () => {
    sum += s.engine.reading(0).rms ** 2;
    n += 1;
  });
  setTimeout(() => (off(), resolve(Math.sqrt(sum / Math.max(1, n)))), t);
}), ms);

/**
 * Level 5, the headphone cue: a fresh device on Master only, the engine's four channels and a destination
 * of two; the routes offered follow what the browser can do; the channels' Cue keys (a click, Space, Enter), the
 * Cue to Master blend and the Phones level (keys, a drag, the wheel, a double click: what the engine heard),
 * the route choice with its words, kept after a reload; levels 4 and 5 back and forth; a deck its strip
 * had silenced is paused going down to level 2, in words; pictures at every size with analysed tracks on
 * both decks, targets, the keyboard walk, no flashing; in Chromium also a finger on the tall form.
 */
async function cueRun(name, type, launch) {
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const key = async (sel, ...keys) => {
    await page.focus(`${sel} input`);
    for (const k of keys) await page.keyboard.press(k);
  };
  const cueKey = (deck) => `dj-channel[module="ch:${deck}"] dj-button[name="cue"] button`;
  const blendSel = 'dj-master dj-fader[name="cueMix"]';
  const phonesSel = 'dj-master dj-knob[name="phones"]';
  const words = () => page.textContent('dj-master [name="routeText"]');
  try {
    await page.goto(`${URL_}?level=5`);
    await ready(page);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`, `${FILES}/kept-one.wav`]);
    await until(page, () => window.patchdeck.tracks.list.size === 2);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    for (const [file, deck] of [['test-track.wav', 'deck:A'], ['kept-one.wav', 'deck:B']]) {
      await rowOf(page, file).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, (d) => window.patchdeck.rig.get(d).deck.track.loaded, deck);
      await page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
    }
    await drawn(page);

    // --- the outputs and the routes this browser offers, by what it can do ---
    const out = await page.evaluate(() => {
      const s = window.patchdeck.sound;
      const d = s.ctx.destination;
      const able = { four: d.maxChannelCount >= 4, device: 'setSinkId' in AudioContext.prototype && typeof navigator.mediaDevices?.enumerateDevices === 'function' };
      return { dest: [d.channelCount, d.channelInterpretation, d.channelCountMode], max: d.maxChannelCount, able, routes: window.patchdeck.rig.routes, keys: [...document.querySelectorAll('dj-master dj-choice[name="route"] [role="radio"]')].map((k) => k.textContent.trim()), route: s.blocks.value(0, 'route'), chosen: window.patchdeck.rig.get('master').controls.route };
    });
    const offered = ['master', 'split', ...(out.able.four ? ['four'] : []), ...(out.able.device ? ['device'] : [])];
    check(name, 'level 5 on a fresh device: Master only is the route (the speakers as at level 4, in stereo) and the engine has it; the destination gets two channels', out.dest.join() === '2,discrete,explicit' && out.chosen === 'master' && out.route === 0, JSON.stringify(out));
    check(name, 'the routes offered follow what the browser can do (four channels only with four outputs, a second device only where a context can choose its output)', JSON.stringify(out.routes) === JSON.stringify(offered) && out.keys.length === offered.length, `${out.routes.join(', ')}; keys ${out.keys.join(', ')}; maxChannelCount ${out.max}`);
    check(name, 'the headphone section says the route in words, and that Bluetooth is too late for cueing', /Cue does nothing/.test(await words()) && /Bluetooth is too late for cueing \(about 0\.4 s/.test(await page.textContent('dj-master [name="late"]')));
    const labels = await page.evaluate(() => ({ channel: [...document.querySelectorAll('dj-channel dj-button[name="cue"] button')].map((b) => b.textContent.trim()), deck: [...document.querySelectorAll('dj-deck dj-button[name="cue"] button')].map((b) => b.textContent.trim()) }));
    check(name, 'the channels\' Cue keys say "Cue (phones)", apart from the decks\' Cue keys (the cue point)', labels.channel.length === 2 && labels.channel.every((t) => /^Cue \(phones\)$/i.test(t)) && labels.deck.every((t) => /^Cue$/i.test(t)), JSON.stringify(labels));

    // --- the Cue keys: a click, Space, Enter; the engine's cue send follows, after Gain and before Level ---
    await page.click(cueKey('B'));
    const on = [await engineValue(page, 'ch:B', 0, 'cue'), await control(page, 'ch:B', 'cue')];
    await key('dj-channel[module="ch:B"] dj-fader[name="level"]', 'Home');
    await sleep(700); // the fader's glide is over and the lamp has followed: it must still be lit by the sound before the fader
    const lamp = await page.evaluate(() => +getComputedStyle(document.querySelector('dj-channel[module="ch:B"] dj-button[name="cue"] .dj-lit')).getPropertyValue('--lv'));
    check(name, 'Cue B by a click: the engine sends channel B after Gain to the headphones, and its lamp is lit with Level at the bottom', on[0] === 1 && on[1] === true && lamp > 0, `cue ${on.join(', ')}; lamp ${lamp.toFixed(3)}`);
    await page.focus(cueKey('B'));
    await page.keyboard.press('Space');
    const off = await engineValue(page, 'ch:B', 0, 'cue');
    await page.keyboard.press('Enter');
    check(name, 'Cue B by keys: Space lets go, Enter cues again', off === 0 && (await engineValue(page, 'ch:B', 0, 'cue')) === 1);
    await key('dj-channel[module="ch:B"] dj-fader[name="level"]', 'End');

    // --- the Cue to Master blend: keys, a drag, the wheel, a double click ---
    await key(blendSel, 'End');
    const top = [await engineValue(page, 'master', 'out', 'blend'), await page.getAttribute(`${blendSel} input`, 'aria-valuetext')];
    await key(blendSel, 'Home');
    const bottom = [await engineValue(page, 'master', 'out', 'blend'), await page.getAttribute(`${blendSel} input`, 'aria-valuetext')];
    await key(blendSel, 'Delete');
    const middle = [await engineValue(page, 'master', 'out', 'blend'), await page.getAttribute(`${blendSel} input`, 'aria-valuetext')];
    check(name, 'Cue to Master by keys: End is the master only, Home the cue only, Delete the middle; said in words; the engine follows', top[0] === 1 && bottom[0] === 0 && middle[0] === 0.5 && top[1] === 'Master only' && bottom[1] === 'Cue only' && middle[1] === 'Middle', JSON.stringify([top, bottom, middle]));
    const blend = page.locator(`${blendSel} .dj-c-body`);
    await drag(page, blend, -50);
    const dragged = await control(page, 'master', 'cueMix');
    await wheelOn(page, blend);
    const wheeled = await control(page, 'master', 'cueMix');
    check(name, 'Cue to Master: a drag toward Cue lowers it, a notch of the wheel raises it a step; the engine follows', dragged < 0.5 && Math.abs(wheeled - dragged - 0.01) < 1e-9 && (await engineValue(page, 'master', 'out', 'blend')) === wheeled, `${dragged.toFixed(3)} -> ${wheeled.toFixed(3)}`);
    const bClick = await doubleClickHeard(page, blend, ['master', 'cueMix'], ['out', 'blend'], 0.85);
    check(name, 'a double click on Cue to Master: back to the middle, and the engine never hears the clicked place', bClick.home === 0.5 && bClick.double.length === 1 && bClick.double[0] === 0.5 && bClick.early.length === 0 && bClick.single.length === 1 && bClick.single[0] > 0.5, `double click sent ${JSON.stringify(bClick.double)}; one click sent ${JSON.stringify(bClick.single)}`);

    // --- Phones: keys, a drag, a double click ---
    await key(phonesSel, 'End');
    const loud = await engineValue(page, 'master', 'out', 'phones');
    await key(phonesSel, 'Delete');
    const zero = await engineValue(page, 'master', 'out', 'phones');
    const phones = page.locator(`${phonesSel} .dj-c-body`);
    await drag(page, phones, -40);
    const pv = await control(page, 'master', 'phones');
    check(name, 'Phones by keys (End +3 dB, Delete 0 dB) and a drag; the engine follows', loud === gainOf(1) && zero === 1 && pv < 0.5 && (await engineValue(page, 'master', 'out', 'phones')) === gainOf(pv), `${loud}, ${zero}, ${pv.toFixed(3)}`);
    const pClick = await doubleClickHeard(page, phones, ['master', 'phones'], ['out', 'phones'], 0.85);
    check(name, 'a double click on Phones: back to 0 dB, and the engine never hears the clicked place', pClick.home === 0.5 && pClick.double.length === 1 && pClick.double[0] === 1 && pClick.early.length === 0 && pClick.single.length === 1 && pClick.single[0] > 1, `double click sent ${JSON.stringify(pClick.double)}; one click sent ${JSON.stringify(pClick.single)}`);

    // --- the route: a click, the arrow keys; its words; kept on the device after a reload ---
    await page.getByRole('radio', { name: 'Split' }).click();
    await drawn(page);
    const splitWords = await words();
    await page.getByRole('radio', { name: 'Master only' }).click();
    await drawn(page);
    const master = [await engineValue(page, 'master', 'out', 'route'), await words()];
    await page.keyboard.press('ArrowRight');
    const split = [await control(page, 'master', 'route'), await engineValue(page, 'master', 'out', 'route')];
    check(name, 'the route by a click (Master only: the master in stereo, said in words) and by an arrow key (Split)', master[0] === 0 && /Cue does nothing/.test(master[1]) && split[0] === 'split' && split[1] === 1, JSON.stringify([master, split]));
    check(name, 'Split names the cable it needs, a DJ split cable, and says a plain headphone splitter will not do', /DJ split cable \(speakers on its left plug\), not a plain headphone splitter/.test(splitWords), splitWords);
    if (out.able.device) {
      await page.getByRole('radio', { name: 'Second device' }).click();
      await drawn(page);
      const dev = await page.evaluate(() => ({ text: document.querySelector('dj-master [name="routeText"]').textContent, row: !document.querySelector('dj-master [name="sinkRow"]').hidden }));
      await page.click('dj-master dj-button[name="find"] button');
      await sleep(800); // a window: Find outputs answers, and the main output must stay as it is
      check(name, 'Second device (where a context can choose its output): marked experimental with the drift said, the microphone question of Find outputs said in sight, the main output stays the master in stereo, Find outputs answers', /Experimental/.test(dev.text) && /drift/.test(dev.text) && /Find outputs: the browser asks once for the microphone/.test(dev.text) && dev.row && (await engineValue(page, 'master', 'out', 'route')) === 0, `${dev.text.slice(0, 60)}…`);
    }
    await page.getByRole('radio', { name: 'Split' }).click();
    await page.reload();
    await ready(page);
    const kept = await control(page, 'master', 'route');
    await page.locator('dj-master dj-choice[name="route"]').scrollIntoViewIfNeeded();
    await drawn(page); // a module follows the rig while it is on screen
    const shown = await page.getAttribute('dj-master dj-choice[name="route"] [role="radio"][aria-checked="true"]', 'aria-label').catch(() => null) ?? (await page.textContent('dj-master dj-choice[name="route"] [role="radio"][aria-checked="true"]'))?.trim();
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`, `${FILES}/kept-one.wav`]); // a plain input's files hold for one visit
    await until(page, () => [...window.patchdeck.tracks.files.keys()].length === 2);
    await page.getByRole('radio', { name: 'Split' }).click();
    check(name, 'the route chosen is kept on this device: after a reload it is still Split, and the choice shows it', kept === 'split' && /Split/.test(shown ?? ''), `${kept}, shown "${shown}"`);

    // --- the sound again after the reload; levels 4 and 5 back and forth ---
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    for (const [file, deck] of [['test-track.wav', 'deck:A'], ['kept-one.wav', 'deck:B']]) {
      await rowOf(page, file).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
      await until(page, (d) => window.patchdeck.rig.get(d).deck.track.loaded, deck);
      await page.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
    }
    await page.click(cueKey('B'));
    await page.getByRole('radio', { name: '4 Match' }).click();
    await until(page, () => !window.patchdeck.sound.pending, null, 10000);
    await page.evaluate(() => window.patchdeck.sound.follow()); // the level's modules leave over a few glides (the effects unit too)
    const at4 = await page.evaluate(() => ({ keys: document.querySelectorAll('dj-channel dj-button[name="cue"]').length, section: document.querySelectorAll('dj-master .ms-phones').length }));
    const engine4 = [await engineValue(page, 'ch:B', 0, 'cue'), await engineValue(page, 'master', 'out', 'route')];
    await page.getByRole('radio', { name: '5 Mark and repeat' }).click();
    await until(page, () => !window.patchdeck.sound.pending, null, 10000);
    await page.evaluate(() => window.patchdeck.sound.follow());
    const at5 = await page.evaluate(() => ({ keys: document.querySelectorAll('dj-channel dj-button[name="cue"]').length, section: document.querySelectorAll('dj-master .ms-phones').length }));
    const engine5 = [await engineValue(page, 'ch:B', 0, 'cue'), await engineValue(page, 'master', 'out', 'route')];
    const stats = await page.evaluate(() => window.patchdeck.sound.engine.stats());
    const refused = await page.evaluate(() => [window.patchdeck.sound.engine.refused, window.patchdeck.sound.engine.rejected]);
    check(name, 'level 4 has no Cue keys and no headphones (the master in stereo); back at level 5 they return as they were (B cued); nothing refused, no late block', at4.keys === 0 && at4.section === 0 && engine4.join() === '0,0' && at5.keys === 2 && at5.section === 1 && engine5.join() === '1,1' && stats.late === 0 && refused.join() === '0,0', `${JSON.stringify([at4, engine4, at5, engine5])}; late ${stats.late} (most ${stats.maxLateMs?.toFixed(1)} ms behind); refused ${refused}`);

    // --- pictures at every size with analysed tracks on both decks, targets, the keyboard walk ---
    await analysed(page, 'test-track.wav');
    await analysed(page, 'kept-one.wav');
    await until(page, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.track.analysed), null, 60000);
    for (const [w, h] of SIZES) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form, mix: Math.round(document.querySelector('dj-master').getBoundingClientRect().bottom + scrollY) }));
      await shot(page, `${name}-cue-${w}x${h}`, { fullPage: m.form !== 'long' });
      // on the long form the crossfader and the master (with the headphones) must end within the box; the page's own height is the decks' (form 5)
      check(name, `level 5 (analysed tracks on both decks): no sideways scroll at ${w} by ${h} (${m.form} form)${m.form === 'long' ? '; the mixer column ends within the box' : ''}`, m.sw <= m.cw && (m.form !== 'long' || m.mix <= m.ch), `${m.sw} / ${m.cw}${m.form === 'long' ? `; the master ends at ${m.mix} of ${m.ch}; the page is ${m.sh} high` : ''}`);
      const t = await smallTargets(page, CUE_MODULES);
      check(name, `level 5: no target of the channels and the master under ${t.min} px at ${w} by ${h}`, t.small.length === 0, t.small.join('; ') || `${t.n} targets`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const stops = await keyboardWalk(page, 200);
    const bad = stops.filter((s) => !s.ring || !s.shown).map((s) => s.id);
    const ids = stops.map((s) => s.id).join('\n');
    const want = ['ch:A|dj-button|cue', 'ch:B|dj-button|cue', 'master|dj-fader|cueMix', 'master|dj-knob|phones', 'master|dj-choice|route'];
    check(name, 'level 5: keyboard walk: every stop shows its focus ring; both Cue keys and every headphone control are reached', bad.length === 0 && want.every((w) => ids.includes(w)), bad.join('; ') || `${stops.length} stops`);

    // --- fast music with B cued: no light flashes (the Phones control and the Cue lamps included). In Chromium
    // only: headless Firefox drew 9 to 10 frames a second here, below the 10 to 30 the wide lights were checked
    // for, and deck B's EQ Low slot and cables then moved 0.10 to 0.115 at level 4 as well, without this
    // part's modules (measured 11 Dec 2026; level 3's Firefox measures are the strip part's) ---
    if (name === 'chromium') {
      await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/beats-8.wav`]);
      await until(page, () => [...window.patchdeck.tracks.list.values()].some((e) => e.name === 'beats-8.wav'));
      await flashCheck(page, name, 8, 'level 5, deck B cued, 1280 by 800');
    }

    // --- going down to level 2 with deck B silenced by its strip: it is paused, in words, and the mix does not rise ---
    // (both decks from their start and playing: a short track may have ended by now)
    await page.evaluate(() => ['deck:A', 'deck:B'].forEach((d) => { const k = window.patchdeck.rig.get(d).deck; k.seek(k.track.from); k.playing = true; }));
    await key('dj-channel[module="ch:B"] dj-fader[name="level"]', 'Home');
    await sleep(300); // the fader's glide is over before the mix is measured
    const before = await mixLevel(page);
    await page.getByRole('radio', { name: '2 Blend' }).click();
    await until(page, () => !window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending, null, 10000);
    await sleep(300); // the change's glides are over before the mix is measured
    const after = await mixLevel(page);
    const said = await page.textContent('#status');
    const [a, b] = [await deckOf(page, 'deck:A'), await deckOf(page, 'deck:B')];
    const rise = 20 * Math.log10(after / before);
    check(name, 'level 5 to 2 with deck B\'s Level at 0: deck B is paused and the page says so; deck A plays; the mix does not rise', !b.playing && a.playing && /Deck B paused: its channel was silent/.test(said) && Math.abs(rise) < 0.5, `"${said}"; the mix ${(20 * Math.log10(before)).toFixed(2)} -> ${(20 * Math.log10(after)).toFixed(2)} dBFS (${rise.toFixed(2)} dB)`);
  } catch (err) {
    check(name, 'the cue run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (cue run)', errors.length === 0, errors.join(' | '));
  await context.close();
  await cueRace(name, browser);
  if (name === 'chromium') await cueFinger(name, browser);
  await browser.close();
}

/**
 * Fast changes of the headphones' output, quicker than a device opens: a stand-in browser that lists two outputs and
 * whose setSinkId takes 600 ms. The arrow keys move the output choice one key a step, each a change; then Split; then
 * Second device and Split 100 ms apart. At most one second device may play at any end, and only the newest choice's
 * (once, the Speakers' still played beside the headphones', until a reload).
 */
async function cueRace(name, browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    const made = (window.__made = /** @type {any[]} */ ([]));
    const AC = window.AudioContext;
    window.AudioContext = class extends AC {
      constructor(/** @type {any[]} */ ...a) {
        super(...a);
        made.push(this);
      }
    };
    /** @this {any} */
    window.AudioContext.prototype.setSinkId = function (/** @type {string} */ id) {
      return new Promise((r) => setTimeout(() => ((this.__sink = id), r(undefined)), 600));
    };
    navigator.mediaDevices.enumerateDevices = async () => /** @type {any} */ ([{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }, { kind: 'audiooutput', deviceId: 'spk', label: 'Speakers' }, { kind: 'audiooutput', deviceId: 'hp', label: 'USB headphones' }]);
    navigator.mediaDevices.getUserMedia = async () => /** @type {any} */ ({ getTracks: () => [] });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the second devices that play: every audio context after the page's own that is not closed, by its output
  const playing = () => page.evaluate(() => /** @type {any} */ (window).__made.slice(1).filter((/** @type {any} */ c) => c.state !== 'closed').map((/** @type {any} */ c) => c.__sink ?? 'opening'));
  try {
    await page.goto(`${URL_}?level=5`);
    await ready(page);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
    await page.getByRole('radio', { name: 'Second device' }).click();
    await page.click('dj-master dj-button[name="find"] button');
    await until(page, () => document.querySelectorAll('dj-master dj-choice[name="sink"] [role="radio"]').length === 2);
    await page.getByRole('radio', { name: 'USB headphones' }).click();
    await sleep(1000); // a window: the output opens (600 ms), and no second one may be left playing
    const chosen = await playing();
    await page.getByRole('radio', { name: 'USB headphones' }).focus();
    await page.keyboard.press('ArrowLeft'); // Speakers
    await sleep(150); // the time between the two presses: the first output is still opening
    await page.keyboard.press('ArrowRight'); // back to USB headphones while Speakers still opens
    await sleep(2000); // a window: both outputs have had their time to open, and only the newest may be left
    const arrows = await playing();
    await page.getByRole('radio', { name: 'Split' }).click();
    await sleep(1000); // a window: whatever still opens has opened, and none may be left
    const split = await playing();
    await page.getByRole('radio', { name: 'Second device' }).click();
    await sleep(100); // the time between the two presses: the output is still opening
    await page.getByRole('radio', { name: 'Split' }).click();
    await sleep(1500); // a window, as above
    const quick = [await playing(), await engineValue(page, 'master', 'out', 'route')];
    check(name, 'fast changes of the headphones\' output (a device opening for 600 ms): one second device plays, the newest choice\'s; none once Split is chosen, also right after Second device', chosen.join() === 'hp' && arrows.join() === 'hp' && split.length === 0 && quick[0].length === 0 && quick[1] === 1, JSON.stringify({ chosen, arrows, split, quick }));
  } catch (err) {
    check(name, 'the cue race run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (cue race run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/** A finger on level 5's headphones, on the tall form (whole hands): a tap on a Cue key, a drag on the blend, a tap on a route. */
async function cueFinger(name, browser) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tap = async (locator, at) => {
    const p = await pointOn(locator, at);
    await page.touchscreen.tap(p.x, p.y);
  };
  try {
    await page.goto(`${URL_}?level=5`);
    await ready(page);
    await tap(page.locator('#start button'));
    await until(page, () => !!window.patchdeck.sound && window.patchdeck.sound.made.has('ch:B') && !window.patchdeck.sound.pending);
    await tap(page.locator('dj-channel[module="ch:A"] dj-button[name="cue"] button'));
    check(name, 'a finger: a tap on Cue A (tall form, whole hands)', (await engineValue(page, 'ch:A', 0, 'cue')) === 1);
    await page.getByRole('radio', { name: 'Split' }).scrollIntoViewIfNeeded();
    await layoutStill(page); // the page rests before the tap
    const key = page.getByRole('radio', { name: 'Split' });
    const at = await pointOn(key);
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[role="radio"]')?.textContent.trim() ?? document.elementFromPoint(x, y)?.outerHTML.slice(0, 80), [at.x, at.y]);
    await page.touchscreen.tap(at.x, at.y);
    await soon(page, () => window.patchdeck.rig.get('master').controls.route === 'split', null, 150);
    const got = [await control(page, 'master', 'route'), await engineValue(page, 'master', 'out', 'route')];
    check(name, 'a finger taps the route Split', got[0] === 'split' && got[1] === 1, `under the finger: ${hit}; route ${got.join(', ')}`);
    const blend = page.locator('dj-master dj-fader[name="cueMix"] .dj-c-body');
    await fingerDrag(cdp, await pointOn(blend), -60);
    const bv = await control(page, 'master', 'cueMix');
    check(name, 'a finger drags Cue to Master toward Cue; the engine follows', bv < 0.5 && (await engineValue(page, 'master', 'out', 'blend')) === bv, `${bv.toFixed(3)}`);
  } catch (err) {
    check(name, 'the cue finger run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (cue finger run)', errors.length === 0, errors.join(' | '));
  await context.close();
}

/**
 * A first visit offers no update: the version that installs then is the first one. WebKit still names it as the one that waits
 * while it takes over, so a page that asked only for a waiting version offered one on most first visits: six in a row are tried.
 */
async function firstVisitRun(name, type, launch) {
  const browser = await type.launch(launch);
  const said = [];
  for (let i = 0; i < 6; i += 1) {
    const context = await browser.newContext({ viewport: { width: 800, height: 700 } });
    const page = await context.newPage();
    await page.goto(URL_);
    await ready(page);
    await until(page, () => !!navigator.serviceWorker.controller, null, 15000);
    await sleep(500);
    said.push(await page.evaluate(() => (document.getElementById('update').hidden ? '' : document.getElementById('status').textContent)));
    await context.close();
  }
  check(name, 'six first visits, the app kept for offline use in each: none offers an update', said.every((x) => !x), said.map((x) => x || 'none').join(', '));
  await browser.close();
}

/**
 * A new version arrives while two pages are open (sw.js, main.js). It waits: the open pages keep the
 * version they were loaded with, and Start sound works in them. One page taps Update and reloads into
 * the new version. The other, now under the new service worker, is told so and still starts its sound;
 * the files of the version it was loaded with are kept, so (Chromium, with the browser's own cache emptied
 * and no network) it still loads a track the Library kept, which takes a worker file it had not asked for
 * before. The server sends max-age=600, so the browser's own cache still holds the old page and scripts:
 * the new version's offline copy must be the new files all the same, byte for byte, and the app must open
 * offline once that cache is gone. A third version then deletes the first one's files and keeps the second's.
 * A fourth version that waits and is replaced by a fifth before it ever ran is deleted when the fifth takes over, and the
 * third, in use until then, is kept. A first visit, whose worker waits only for a moment with none in use yet, is never
 * offered Update. (That an update never lands while music plays is the part "library", which measures a deck's place by the clock.)
 */
/**
 * A newer version of the packed app in a folder of its own: `from` (the packed app, or a version made from it) with every
 * hashed file renamed, as a real change renames them, and its service worker's version ending in `tag`. The caller
 * deletes the folder.
 */
function newVersion(tag, from = here('dist')) {
  const to = mkdtempSync(join(tmpdir(), `patchdeck-${tag}-`));
  cpSync(from, to, { recursive: true });
  const assets = join(to, 'assets');
  const renames = readdirSync(assets).filter((f) => /\.(js|css|wasm)$/.test(f)).map((f) => [f, f.replace(/\.(js|css|wasm)$/, `.${tag}.$1`)]);
  for (const [was, now] of renames) renameSync(join(assets, was), join(assets, now));
  for (const file of [join(to, 'index.html'), join(to, 'sw.js'), ...readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => join(assets, f))]) {
    const text = renames.reduce((t, [was, now]) => t.replaceAll(was, now), readFileSync(file, 'utf8'));
    writeFileSync(file, text.replace(/const VERSION = "([^"]+)"/, `const VERSION = "$1-${tag}"`));
  }
  return to;
}

async function updateRun(name, type, launch) {
  const v2 = newVersion('v2');
  const v3 = newVersion('v3', v2);
  const v4 = newVersion('v4', v3);
  const v5 = newVersion('v5', v4);
  // a server of its own, on a port the system picks: it changes folders under this part's pages only
  const server = await serve(0, undefined, CACHE);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const open = async () => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url);
    await ready(p);
    return p;
  };
  /** Taps Start sound; whether the sound started, and what the page says (or the technical words). */
  const start = async (p) => {
    await p.click('#start button');
    await until(p, () => !!window.patchdeck.sound || /could not start/.test(document.getElementById('status').textContent), null, 15000);
    return p.evaluate(() => [!!window.patchdeck.sound, window.patchdeck.problem || document.getElementById('status').textContent]);
  };
  try {
    // A first visit is never offered Update, also when the page sees a controller from the moment it asks for its
    // worker, before the registration says that worker is active (WebKit offered it on first visits side by side).
    // In a context of its own, so the pages below still make their own first visit.
    const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await fresh.addInitScript(() => {
      const box = ServiceWorkerContainer.prototype;
      const { get } = Object.getOwnPropertyDescriptor(box, 'controller');
      const { register } = box;
      let asked = false;
      Object.defineProperty(box, 'controller', { configurable: true, get() { return get.call(this) ?? (asked ? {} : null); } });
      box.register = function (...args) {
        asked = true;
        return register.apply(this, args);
      };
    });
    await fresh.addInitScript(OFFERS);
    const first = await fresh.newPage();
    first.on('pageerror', (e) => errors.push(`first visit: ${e.message}`));
    await first.goto(url);
    await ready(first);
    // until its worker is activated: the offer comes, if at all, when the worker is installed, before that
    const firstVisit = await first.evaluate(() => Promise.race([
      navigator.serviceWorker.ready.then(({ active: w }) => w.state === 'activated' || new Promise((done) => w.addEventListener('statechange', () => w.state === 'activated' && done(true)))),
      new Promise((done) => setTimeout(() => done(false), 15000)),
    ]).then((activated) => ({ activated, offered: window.offered, shown: !document.getElementById('update').hidden, said: document.getElementById('status').textContent })));
    await fresh.close();
    check(name, 'a first visit is never offered Update, also when the page sees its controller before the registration says its worker is active', firstVisit.activated && !firstVisit.offered && !firstVisit.shown && !/new version/.test(firstVisit.said), JSON.stringify(firstVisit));
    const a = await open();
    await until(a, () => !!navigator.serviceWorker.controller, null, 15000);
    // a track the Library keeps (its copy written and its analysis made by the first page), so the second page has read no file yet
    await a.setInputFiles('pd-tracks input[name="pick"]', `${FILES}/kept-one.wav`);
    await until(a, () => [...window.patchdeck.tracks.list.values()].some((e) => e.stored !== undefined), null, 15000);
    await analysed(a, 'kept-one.wav');
    const b = await open();
    server.root = v2;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    const offered = await a.textContent('#status');
    const [aOn, aSaid] = await start(a);
    check(name, 'a new version waits: the open page offers Update, and Start sound works there', /new version/.test(offered) && aOn, `${aSaid}; "${offered}"`);
    const reloaded = a.waitForEvent('load');
    await a.click('#update button');
    await reloaded;
    await ready(a);
    const [a2On, a2Said] = await start(a);
    const versions = () => a.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('patchdeck-')).map((k) => k.replace(/^patchdeck-[0-9a-f]+/, 'v1')));
    const kept = await versions();
    check(name, 'Update: the page reloads into the new version, its sound starts, and the files of the version before are kept for the pages still open on it', a2On && kept.join() === 'v1,v1-v2', `${a2Said}; kept: ${kept.join(', ')}`);
    const said = await b.textContent('#status');
    const [bOn, bSaid] = await start(b);
    check(name, 'a page left open while another took the update is told so, and its sound still starts', bOn && /updated in another tab/.test(said), `${bSaid}; "${said}"`);
    if (name === 'chromium') {
      // the page left on the first version loads a kept track for the first time: its file-reading worker is a file of the
      // first version only, asked for now, with the browser's own cache emptied and no network
      await (await context.newCDPSession(b)).send('Network.clearBrowserCache');
      await context.setOffline(true);
      await rowOf(b, 'kept-one.wav').locator('button[data-act="load"]').first().click();
      // the deck has the track a moment before the list says so: wait for the words the check reads
      await soon(b, () => window.patchdeck.rig.get('deck:A').deck.track.loaded && /is on deck A/.test(document.querySelector('pd-tracks [name="msg"]').textContent), null, 15000);
      const left = await b.evaluate(() => ({ loaded: window.patchdeck.rig.get('deck:A').deck.track.loaded, status: document.querySelector('pd-tracks li').dataset.status, said: document.querySelector('pd-tracks [name="msg"]').textContent }));
      await context.setOffline(false);
      check(name, 'the page left on the old version, with the browser\'s HTTP cache emptied and no network, loads a track the Library kept: the old version\'s files are still there', left.loaded && /is on deck A/.test(left.said), JSON.stringify(left));
    }
    await b.close();
    const held = await a.evaluate(async () => {
      const out = {};
      for (const key of (await caches.keys()).filter((k) => k.endsWith('-v2'))) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) {
          const sum = await crypto.subtle.digest('SHA-256', await (await cache.match(req)).arrayBuffer());
          out[decodeURIComponent(new URL(req.url).pathname)] = Array.from(new Uint8Array(sum), (x) => x.toString(16).padStart(2, '0')).join('');
        }
      }
      return out;
    });
    const stale = Object.entries(held).filter(([path, sum]) => sum !== state(join(v2, path.endsWith('/') ? `${path}index.html` : path)).sha256);
    check(name, 'Update: the offline copy is the new version, byte for byte, although the browser kept the old files (max-age=600)', Object.keys(held).length > 0 && stale.length === 0, stale.length ? `old in the new copy: ${stale.map(([p]) => p).join(', ')}` : `${Object.keys(held).length} files`);
    if (name === 'chromium') {
      // as when the ten minutes have run out: the browser's HTTP cache emptied, then no network
      await (await context.newCDPSession(a)).send('Network.clearBrowserCache');
      await context.setOffline(true);
      await a.reload().catch(() => {});
      const opened = await ready(a).then(() => true, () => false);
      await context.setOffline(false);
      check(name, 'after the update, with the browser\'s HTTP cache emptied: the app opens offline', opened);
    }
    // a third version: the first one's files go, the second's stay
    server.root = v3;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    const again = a.waitForEvent('load');
    await a.click('#update button');
    await again;
    await ready(a);
    const [a3On, a3Said] = await start(a);
    const third = await versions();
    check(name, 'a third version: the first one\'s files are deleted, the second\'s are kept, and the sound starts', a3On && third.join() === 'v1-v2,v1-v2-v3', `${a3Said}; kept: ${third.join(', ')}`);
    // a fourth version waits, and a fifth replaces it before it ever ran: when the fifth takes over, the version in use
    // (the third, which sw.js wrote down as it took over) stays, and the fourth goes with the rest
    server.root = v4;
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await until(a, () => !document.getElementById('update').hidden, null, 20000);
    server.root = v5;
    const replaced = await a.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const was = reg.waiting;
      await reg.update();
      for (let n = 0; n < 200 && !(was.state === 'redundant' && reg.waiting && reg.waiting !== was); n += 1) await new Promise((r) => setTimeout(r, 100));
      return was.state;
    });
    const fifth = a.waitForEvent('load');
    await a.click('#update button');
    await fifth;
    await ready(a);
    const fifthKept = await versions();
    check(name, 'a version that waited and was replaced before it ever ran is deleted when the newer one takes over; the version in use stays', replaced === 'redundant' && fifthKept.join() === 'v1-v2-v3,v1-v2-v3-v4-v5', `the fourth: ${replaced}; kept: ${fifthKept.join(', ')}`);
  } catch (err) {
    check(name, 'the update run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  check(name, 'no script errors (update run)', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
  for (const folder of [v2, v3, v4, v5]) rmSync(folder, { recursive: true, force: true });
}

async function deck5Run(name, type, launch) {
  const browser = await type.launch(launch);
  /** A check of this run, its detail written out. */
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  say('browser (form 5: cue points, loops, Keep key)', true, `${name} ${browser.version()}, Playwright, muted`);
  const touch = name === 'chromium';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: touch });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const [A, B] = MATCH;
  const said = () => page.evaluate(() => document.querySelector('[role="status"].dj-sr')?.textContent ?? '');
  const at = (d) => `dj-deck[module="deck:${d}"]`;
  const key = (n, d = 'A') => page.locator(`${at(d)} dj-button[name="${n}"] button`);
  const pad = (i) => page.locator(`${at('A')} dj-grid[name="cues"] .dj-cell`).nth(i);
  const cues = () => page.evaluate(() => window.patchdeck.rig.get('deck:A').cues);
  const loopOf = () => page.evaluate(() => window.patchdeck.rig.get('deck:A').loop);
  /** The engine's place of deck A, in seconds of its track. */
  const place = () => page.evaluate(() => { const s = window.patchdeck.sound; const d = window.patchdeck.rig.get('deck:A').deck; return s.engine.reading(s.made.get('deck:A').blocks[0]).position / d.track.sampleRate; });
  /** The lowest and highest engine place of deck A over `ms`. */
  const span = (ms) => page.evaluate((t) => new Promise((done) => {
    const s = window.patchdeck.sound;
    const d = window.patchdeck.rig.get('deck:A').deck;
    const block = s.made.get('deck:A').blocks[0];
    let [lo, hi] = [Infinity, -Infinity];
    const off = s.engine.on('r', () => {
      const p = s.engine.reading(block).position / d.track.sampleRate;
      [lo, hi] = [Math.min(lo, p), Math.max(hi, p)];
    });
    setTimeout(() => (off(), done({ lo, hi })), t);
  }), ms);
  // Level 4's desk with form-5 decks (a desk of the test's own; the levels as they are offered are measured by the part "levels").
  const form5 = () => page.evaluate(() => { const p = window.patchdeck; p.useSetup({ ...p.rig.setup, modules: p.rig.setup.modules.map((m) => (m.type === 'deck' ? { ...m, form: 5 } : m)) }, 4); });
  const loadBoth = async () => {
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${A.name}`, `${FILES}/${B.name}`]);
    for (const n of [A.name, B.name]) await analysed(page, n);
    await rowOf(page, A.name).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await rowOf(page, B.name).locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.track.grid));
  };
  try {
    await page.goto(`${URL_}?level=4`);
    await ready(page);
    await form5();
    const parts = await page.evaluate(() => ['deck:A', 'deck:B'].every((d) => [...Array(7).keys()].every((i) => document.querySelector(`dj-deck[module="${d}"] [name="len${i}"]`)) && ['cues', 'clear', 'in', 'out', 'half', 'double', 'loop', 'keep', 'keepSay'].every((n) => document.querySelector(`dj-deck[module="${d}"] [name="${n}"]`)) && document.querySelectorAll(`dj-deck[module="${d}"] dj-grid[name="cues"] .dj-cell`).length === 8));
    say('form-5 decks: eight cue points with Clear; loop lengths of 1/4 to 16 beats, In, Out, halve, double and Loop; Keep key with its words', parts);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    await loadBoth();
    await key('play').click();
    await sleep(1200); // real time: the deck plays on, so that its cue point is set away from the start

    // --- Keep key: on, in words, sent to the engine; the device's limit of key-kept decks ---
    await key('keep').click();
    await soon(page, SAID, 'Keep key on', 200);
    await drawn(page);
    const kept = { engine: await engineValue(page, 'deck:A', 0, 'keep'), words: await page.locator(`${at('A')} [name="keepSay"]`).textContent(), said: await said() };
    say('Keep key on: the engine keeps the key, and the deck and the voice say so in words', kept.engine === 1 && /Key kept/.test(kept.words) && /Keep key on/.test(kept.said), kept);
    await page.evaluate(() => (window.patchdeck.rig.keepKeyDecks = 1));
    await key('keep', 'B').click();
    await soon(page, SAID, 'keeps the key of one deck', 200);
    await drawn(page);
    const refused = { pressed: await key('keep', 'B').getAttribute('aria-pressed'), engine: await engineValue(page, 'deck:B', 0, 'keep'), said: await said() };
    say("Keep key past the device's limit stays off on that deck and says why", refused.pressed === 'false' && refused.engine === 0 && /keeps the key of one deck/.test(refused.said), refused);
    await page.evaluate((n) => (window.patchdeck.rig.keepKeyDecks = n), await page.evaluate(() => window.patchdeck.row.keepKeyDecks));

    // --- cue points by a mouse: set on the beat, jump there (heard at once), clear with Clear ---
    await pad(0).click();
    await soon(page, SAID, 'cue point 1 set in bar', 150);
    await drawn(page);
    const [c0] = await cues();
    const note0 = await pad(0).locator('small').textContent();
    say('a cue pad pressed takes the place, on the beat, and says its bar', c0 != null && /^bar \d+$/.test(note0) && /cue point 1 set in bar/.test(await said()), { cue: c0, note: note0 });
    await sleep(1500); // real time: the deck plays on past the cue point
    const before = await place();
    await pad(0).click();
    await until(page, (c) => { const s = window.patchdeck.sound; const d = window.patchdeck.rig.get('deck:A').deck; const p = s.engine.reading(s.made.get('deck:A').blocks[0]).position / d.track.sampleRate; return p >= c && p < c + 0.3; }, c0, 3000).catch(() => {});
    const after = await place();
    say('a set cue pad takes the music there', before > c0 + 1 && after >= c0 && after < c0 + 0.3, { cue: c0, before, after });
    await key('clear').click();
    await pad(0).click();
    await drawn(page); // the pad's note is written as the deck draws
    say('Clear, then a cue pad, empties it', (await cues())[0] === null && (await pad(0).locator('small').textContent()) === 'empty');

    // --- by keys: Space sets a point, an arrow moves, Enter sets another, Delete empties one ---
    await pad(1).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await drawn(page);
    const byKeys = await cues();
    await pad(1).focus();
    await page.keyboard.press('Delete');
    const deleted = await cues();
    say('by keys: Space and Enter set cue points, Delete empties the one in focus', byKeys[1] != null && byKeys[2] != null && deleted[1] === null && deleted[2] != null, { byKeys, deleted });

    // --- a loop of 4 beats from the grid: the engine's place stays in it; halved, doubled, left ---
    await key('len4').click();
    await soon(page, HEARS, ['deck:A', 'loop', 1], 150);
    const loop4 = await loopOf();
    const sent = { loop: await engineValue(page, 'deck:A', 0, 'loop'), from: await engineValue(page, 'deck:A', 0, 'loop_in'), to: await engineValue(page, 'deck:A', 0, 'loop_out') };
    const rate = await page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.track.sampleRate);
    const beat = 60 / A.bpm;
    say('a loop of 4 beats: from the beat at or before the place, exact in frames in the engine', loop4?.on && Math.abs(loop4.to - loop4.from - 4 * beat) < 1e-9 && sent.loop === 1 && sent.from === loop4.from * rate && sent.to === loop4.to * rate, { loop4, sent });
    const held = await span(4500);
    say("for 4.5 s the engine's place stays inside the 4-beat loop (2 s long), with Keep key on", held.lo >= loop4.from - 0.01 && held.hi < loop4.to, held);
    await key('half').click();
    await drawn(page);
    const halved = await engineValue(page, 'deck:A', 0, 'loop_out');
    await key('double').click();
    await drawn(page);
    const doubled = await engineValue(page, 'deck:A', 0, 'loop_out');
    say('halve and double change the loop\'s end in the engine, from the same start', Math.abs(halved - (loop4.from + 2 * beat) * rate) < 1e-6 && Math.abs(doubled - loop4.to * rate) < 1e-6, { halved, doubled });
    await key('loop').click();
    await soon(page, SAID, 'loop off', 150);
    const left = { engine: await engineValue(page, 'deck:A', 0, 'loop'), said: await said() };
    const past = await span(2500);
    say('Loop pressed while it loops leaves the loop: the music plays on past its end', left.engine === 0 && /loop off/.test(left.said) && past.hi > loop4.to, { left, past });

    // --- a loop by hand: In, then Out about 1.3 s later; by keys: Enter on a length key ---
    // The loop is held against the time between the two presses as the page got them, not against the 1.3 s the test
    // waits between its two calls: a click of the test's reaches the page 88 to 355 ms after its call in Firefox (it
    // waits until the key has stood still for two frames), which made the loop 0.116 to 0.249 s longer than 1.3 s there,
    // with the Library and on the files before it alike (16 loops on the laptop, 20 Dec 2026); against the presses it
    // was at most 15 ms off.
    await page.evaluate((deck) => {
      const pressed = (window.pressed = {});
      addEventListener('click', (e) => {
        const name = e.target.closest?.(`${deck} dj-button`)?.getAttribute('name');
        if (name === 'in' || name === 'out') pressed[name] = performance.now();
      }, true);
    }, at('A'));
    await key('in').click();
    await sleep(1300); // real time: about the length of the loop by hand
    await key('out').click();
    await soon(page, HEARS, ['deck:A', 'loop', 1], 150);
    const hand = { ...(await loopOf()), apart: await page.evaluate(() => (window.pressed.out - window.pressed.in) / 1000) };
    say('a loop by hand: In takes its start, Out its end (as long as the two presses were apart, within 0.05 s), and it loops', hand.on && hand.beats === null && Math.abs(hand.to - hand.from - hand.apart) < 0.05 && (await engineValue(page, 'deck:A', 0, 'loop')) === 1, hand);
    await key('len2').focus();
    await page.keyboard.press('Enter');
    await drawn(page);
    say('by keys: Enter on a length key sets a loop of that length', (await loopOf())?.beats === 1);
    if (touch) {
      // --- a finger: a tap on a cue pad sets it; on a length key, a loop; on Loop, it is left ---
      const tap = async (loc) => {
        await loc.scrollIntoViewIfNeeded();
        const b = await loc.boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        await sleep(200); // the time between two taps of a hand
      };
      await tap(pad(5));
      await tap(key('len3'));
      const byFinger = { cue: (await cues())[5], loop: await loopOf() };
      await tap(key('loop'));
      say('a finger: a tap sets a cue point, sets a loop of 2 beats, and leaves it', byFinger.cue != null && byFinger.loop?.beats === 2 && byFinger.loop.on && !(await loopOf()).on, byFinger);
    }
    await key('keep').click();
    await soon(page, HEARS, ['deck:A', 'keep', 0], 150);
    await drawn(page); // the words follow as the deck draws
    say('Keep key off: the engine plays the plain speed change, and the words say the pitch moves', (await engineValue(page, 'deck:A', 0, 'keep')) === 0 && /moves with the tempo/.test(await page.locator(`${at('A')} [name="keepSay"]`).textContent()));

    // --- the sizes, with the analysed tracks on the decks ---
    const sizes = [];
    for (const [w, h] of [[320, 700], [390, 844], [1280, 800], [1080, 1920], [3440, 1080]]) {
      await sizeTo(page, w, h);
      const m = await page.evaluate(() => ({ form: document.getElementById('app').dataset.form, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: innerHeight }));
      const t = await smallTargets(page);
      sizes.push({ size: `${w}x${h}`, ...m, small: t.small.length });
      await shot(page, `${name}-deck5-${w}x${h}`, { fullPage: w < 3000 });
    }
    say('form-5 desk with analysed tracks: no sideways scroll and no target under the least at 320, 390, 1280, tall and long', sizes.every((z) => z.sw === z.cw && z.small === 0), sizes);
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- kept by fingerprint: after a reload the same file brings its cue points back ---
    const keptCues = await cues();
    await page.reload();
    await ready(page);
    await form5();
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    await loadBoth();
    await drawn(page);
    const back = await cues();
    say("after a reload the track's cue points come back with it (IndexedDB, by fingerprint)", JSON.stringify(back) === JSON.stringify(keptCues) && back.some((c) => c != null), { kept: keptCues, back });

    // --- one list per track: A's track on both decks; a point set on each deck is on both, and kept ---
    const bothCues = () => page.evaluate(() => ['deck:A', 'deck:B'].map((d) => window.patchdeck.rig.get(d).cues));
    const sameOnBoth = async () => {
      await rowOf(page, A.name).locator('button[data-act="load"][data-deck="deck:B"]').click();
      await until(page, () => { const [a, b] = ['deck:A', 'deck:B'].map((d) => window.patchdeck.rig.get(d).deck.track); return a.id && b.id === a.id && b.grid; });
      await drawn(page);
    };
    await sameOnBoth();
    const padOf = (d, i) => page.locator(`${at(d)} dj-grid[name="cues"] .dj-cell`).nth(i);
    for (const [d, i] of [['A', 6], ['B', 7]]) {
      if ((await bothCues())[0][i] != null) await key('clear', d).click().then(() => padOf(d, i).click());
      await padOf(d, i).click();
      await drawn(page);
    }
    const shared = await bothCues();
    say('the same track on both decks: a cue point set on each deck shows on both', JSON.stringify(shared[0]) === JSON.stringify(shared[1]) && shared[0][6] != null && shared[0][7] != null, shared);
    await page.reload();
    await ready(page);
    await form5();
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${A.name}`]);
    await analysed(page, A.name);
    await rowOf(page, A.name).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await until(page, () => window.patchdeck.rig.get('deck:A').deck.track.grid);
    await sameOnBoth();
    const again = await bothCues();
    say('after a reload both points are kept for the track and both decks show them', JSON.stringify(again[0]) === JSON.stringify(shared[0]) && JSON.stringify(again[1]) === JSON.stringify(shared[0]), { shared: shared[0], again });
  } catch (err) {
    say('the form-5 run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('no script errors (form-5 run)', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/**
 * Starts a log of what the decks `ids` did from now (window.transportLog), for a wait on them that times out to say:
 * each change of their transport (playing or not, and the code that made it) and each click on them.
 * @param {import('playwright').Page} page
 * @param {string[]} ids
 */
const traceTransport = (page, ids) =>
  page.evaluate((list) => {
    const t0 = performance.now();
    window.transportLog = [];
    window.patchdeck.rig.addEventListener('transport', (e) => list.includes(e.detail.id) && window.transportLog.push({ ms: Math.round(performance.now() - t0), id: e.detail.id, playing: e.detail.playing, from: new Error().stack.split('\n').slice(2, 6).map((l) => l.trim().slice(0, 90)) }));
    // each press and click on a deck: its target, where the pointer was, where the Play key stood then (its top), and
    // whether that key is still the one the deck had when the log began (a module built again replaces its keys)
    for (const id of list) {
      const deck = document.querySelector(`dj-deck[module="${id}"]`);
      const first = deck.querySelector('dj-button[name="play"] button');
      for (const type of ['pointerdown', 'click']) {
        deck.addEventListener(type, (e) => {
          const key = deck.querySelector('dj-button[name="play"] button');
          // (and the deck's own top and the heights of its parts, to tell what moved the key)
          const parts = [...deck.querySelectorAll('.dk > *, .dk-main > *')].map((el) => `${el.classList[0] ?? el.localName}:${Math.round(el.getBoundingClientRect().height)}`).join(' ');
          window.transportLog.push({ ms: Math.round(performance.now() - t0), id, [type]: e.target.closest('[name]')?.getAttribute('name') ?? e.target.localName, at: Math.round(e.clientY), keyTop: Math.round(key?.getBoundingClientRect().top ?? -1), keyBottom: Math.round(key?.getBoundingClientRect().bottom ?? -1), deckTop: Math.round(deck.getBoundingClientRect().top), parts, sameKey: key === first, scrollY: Math.round(scrollY) });
        }, true);
      }
    }
  }, ids);

/**
 * Waits until the page's layout stands still, at most 3 s: its width, height, form and scroll, and the box of every
 * module (one that comes or goes is a change too), the same in three readings two frames apart, with no transition under way that can move a box. A change of
 * size is laid out over frames that come after it (the form, then the modules that draw their own; in WebKit a large
 * desk took 0.7 s), so a reading taken a set time after it can catch the page half way. A page that does not come to
 * rest is measured as it is, and the log says what kept it going.
 * @param {import('playwright').Page} page
 * @param {number[]} [size] The window's width and height, once it has them.
 */
const layoutStill = async (page, size) => {
  const busy = await page.evaluate(async (want) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const paint = /^(--|color|background|border-color|box-shadow|opacity|filter|outline|fill|stroke|text-)/; // light and colour: no box moves
    // (Firefox never ends the transitions of what is not shown, such as the closed settings)
    const moving = () => document.getAnimations().find((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity && !paint.test(a.transitionProperty ?? '') && a.effect.target?.checkVisibility());
    const read = () => {
      const root = document.documentElement;
      const boxes = [...document.querySelectorAll('[module], pd-tracks')].map((el) => { const r = el.getBoundingClientRect(); return [el.getAttribute('module'), ...[r.left, r.top, r.width, r.height].map((v) => v.toFixed(1))].join(); });
      return [root.scrollWidth, root.scrollHeight, document.getElementById('app').dataset.form, scrollX, scrollY, ...boxes];
    };
    let [last, same, why] = [[], 0, ''];
    for (const end = performance.now() + 3000; same < 2 && performance.now() < end; await frame()) {
      const now = read();
      const a = moving();
      why = want && (innerWidth !== want[0] || innerHeight !== want[1]) ? `the window is ${innerWidth} by ${innerHeight}` : a ? `${a.transitionProperty ?? a.animationName} of ${a.effect.target.className || a.effect.target.localName}` : [...now.filter((v, k) => v !== last[k]), ...last.slice(now.length).map((v) => `gone: ${v}`)].join('; ');
      same = why ? 0 : same + 1;
      last = now;
    }
    return same < 2 ? why : '';
  }, size);
  if (busy) console.log(`     ${item().browser} ${item().part}: the layout did not come to rest in 3 s${size ? ` at ${size.join(' by ')}` : ''} (${busy.slice(0, 200)})`);
};

/** Gives the window a size and waits until the page is laid out in it (after the pictures of a failure at the last size). */
const sizeTo = async (page, width, height) => {
  await picturesSaved();
  await page.setViewportSize({ width, height });
  await layoutStill(page, [width, height]);
};

/**
 * The page at one size (sizeTo): sideways scroll, page height, the form, the
 * targets under the least, every key (and grid cell) of a module that lies over another or has its word cut, and any
 * part of a module (a control, a key, a value's words) that ends past the module's frame (a cable's port sits on the
 * frame by design).
 * @param {import('playwright').Page} page
 */
const layoutNow = async (page) => {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, form: document.getElementById('app').dataset.form }));
  const t = await smallTargets(page);
  const keys = await page.evaluate(() => {
    const out = [];
    let n = 0;
    for (const mod of document.querySelectorAll('.pd-desk [module]')) {
      const boxes = [...mod.querySelectorAll('dj-button, .dj-cell')].filter((k) => k.getClientRects().length).map((k) => ({ name: k.getAttribute('aria') ?? k.getAttribute('label') ?? k.getAttribute('aria-label') ?? k.textContent.trim(), r: k.getBoundingClientRect(), cap: k.querySelector('.dj-cap') }));
      n += boxes.length;
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && h > 1) out.push(`${mod.getAttribute('module')}: ${a.name} over ${b.name}`);
      }));
      for (const k of boxes) if (k.cap && k.cap.scrollWidth > k.cap.clientWidth + 1) out.push(`${mod.getAttribute('module')}: ${k.name}'s word is cut`);
      const frame = mod.getBoundingClientRect();
      for (const el of mod.querySelectorAll('*')) {
        if (!el.getClientRects().length || el.closest('.dj-port')) continue;
        const r = el.getBoundingClientRect();
        const past = Math.max(r.right - frame.right, frame.left - r.left);
        if (r.width > 0 && past > 1) {
          out.push(`${mod.getAttribute('module')}: <${el.localName}${el.getAttribute('name') ? ` ${el.getAttribute('name')}` : ''}${el.className && typeof el.className === 'string' ? ` .${el.className.split(' ')[0]}` : ''}> ends ${Math.round(past)} px past its frame`);
          break;
        }
      }
    }
    return { out, n };
  });
  return { ...m, t, keys };
};

/**
 * A browser with two analysed tracks of known tempo on level 2's decks (deck A's file has a 113-character name), for
 * the two parts below; `level` goes to a level (0: Free) by the level choice and waits until the engine has followed.
 */
async function levelsDesk(type, launch, errors) {
  const browser = await type.launch(launch);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  const [A, B] = [LONG_NAME, MATCH[1].name];
  const level = async (n) => {
    await page.getByRole('radio', { name: n ? `${n} ${setupOf(n).name}` : 'Free', exact: true }).click();
    await until(page, (l) => window.patchdeck.rig.setup.level === l && !window.patchdeck.sound.pending, n, 15000);
    await page.evaluate(() => window.patchdeck.sound.follow());
  };
  const open = async () => {
    await page.goto(`${URL_}?level=2`);
    await ready(page);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
    await page.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/${A}`, `${FILES}/${B}`]);
    for (const n of [A, B]) await analysed(page, n);
    await rowOf(page, A).locator('button[data-act="load"][data-deck="deck:A"]').click();
    await rowOf(page, B).locator('button[data-act="load"][data-deck="deck:B"]').click();
    await until(page, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.track.grid && window.patchdeck.rig.get(d).deck.track.loaded));
  };
  return { browser, page, level, open, B };
}
/** The order the levels are gone through in (level 1 last: it has deck A only; 0: Free, made from level 7's desk). */
const EVERY_LEVEL = [2, 3, 4, 5, 6, 7, 0, 1];

/**
 * Levels 1 to 7 and Free at every size (the part "levels", Chromium and Firefox), with the analysed tracks on the decks
 * (one at level 1), and at 3840 by 1080: no sideways scroll, nothing scrolls on the long form below level 5, no target
 * under the least (44 px, 56 px where whole hands work it), no key over another, no word cut and nothing past its
 * module's frame.
 */
async function levelsRun(name, type, launch) {
  const say = (what, ok, detail = '') => check(name, what, ok, detail);
  const errors = [];
  const { browser, page, level, open } = await levelsDesk(type, launch, errors);
  say('browser (levels 1 to 7 and Free together)', true, `${name} ${browser.version()}, Playwright, muted`);
  try {
    await open();
    // (level 7 and Free with tracks on all four decks are measured by the part "desk")
    for (const n of EVERY_LEVEL) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await level(n);
      for (const [w, h] of [...SIZES, [3840, 1080]]) {
        await sizeTo(page, w, h);
        const m = await layoutNow(page);
        await shot(page, `${name}-levels-${n}-${w}x${h}`, { fullPage: m.form !== 'long' });
        // the long row of levels 5 to 7 and Free may scroll down where it is higher than the box (forms.js, FULL_LONG)
        const still = m.form === 'long' && n < 5 && n > 0;
        say(`level ${n} (analysed tracks): no sideways scroll at ${w} by ${h} (${m.form} form${still ? ', and nothing scrolls' : ''})`, m.sw <= m.cw && (!still || m.sh <= m.ch), `${m.sw} / ${m.cw}; height ${m.sh} / ${m.ch}`);
        say(`level ${n}: no target under ${m.t.min} px at ${w} by ${h}`, m.t.small.length === 0, m.t.small.join('; ') || `${m.t.n} targets`);
        say(`level ${n}: no key over another, no word cut and nothing past its module's frame at ${w} by ${h}`, m.keys.out.length === 0, m.keys.out.join('; ') || `${m.keys.n} keys`);
      }
    }
  } catch (err) {
    say('the levels run finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('levels: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/**
 * The levels walked through while both decks play (the part "walk", Chromium and Firefox). The desk goes through every
 * level once, as in the part "levels". Then, with both decks playing, the level choice walks from 6 through 7 and Free
 * down to 1 and back up to 6 (each level's modules made, nothing refused, no late block; a deck its strip silenced is
 * paused on the way down), and level 6's whole path: Keep key on both decks, a loop on deck A, deck B cued to the
 * headphones on Split, the echo on, the drum machine playing and a synth key held, all in the engine at once, the desk
 * on deck A's beat; from there down to level 4 deck A leaves its loop (the page says so) and keeps its key.
 */
async function walkRun(name, type, launch) {
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const errors = [];
  const { browser, page, level, open, B } = await levelsDesk(type, launch, errors);
  const playBoth = async () => {
    for (const d of ['deck:A', 'deck:B']) {
      if (!(await page.evaluate((m) => window.patchdeck.rig.get(m)?.deck.playing, d))) await page.click(`dj-deck[module="${d}"] dj-button[name="play"] button`);
    }
  };
  try {
    await open();
    for (const n of EVERY_LEVEL) await level(n);
    // --- the level choice from 6 down to 1 and back while the decks play; B's strip silenced on the way down ---
    // (deck B leaves the desk at level 1, so it is loaded again on the way up; the late blocks are counted over
    // the walk alone, not over the loading before it)
    const loadB = async () => {
      await rowOf(page, B).locator('button[data-act="load"][data-deck="deck:B"]').click();
      await until(page, () => window.patchdeck.rig.get('deck:B')?.deck.track.grid && window.patchdeck.rig.get('deck:B').deck.track.loaded, null, 15000);
    };
    await page.setViewportSize({ width: 1280, height: 800 });
    await level(2);
    await loadB();
    await level(6);
    await playBoth();
    await sleep(1500); // real time: both decks play before the late blocks are counted
    const lateBefore = (await page.evaluate(() => window.patchdeck.sound.engine.stats())).late; // reading the stats starts them again
    const walk = [];
    for (const n of [7, 0, 7, 5, 4, 3, 2, 1, 2, 3, 4, 5, 0, 6]) {
      await level(n);
      walk.push(n);
      if (n === 2 && walk.includes(1)) await loadB();
      if (n > 1) await playBoth();
      await sleep(300); // real time: each level plays on, and its late blocks count
    }
    const made6 = await page.evaluate((ids) => ids.filter((id) => !window.patchdeck.sound.made.has(id)), setupOf(6).modules.map((m) => m.id));
    const st = await page.evaluate(async () => ({ stats: await window.patchdeck.sound.engine.stats(), refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected }));
    say('the level choice walks 6, 7, Free, 7, 5, 4, 3, 2, 1, up to 5, Free and back to 6 while both decks play: every module of level 6 made again, nothing refused, no late block over the walk', st.stats.late === 0 && st.refused === 0 && st.rejected === 0 && made6.length === 0, { walk, lateBefore, ...st, missing: made6 });
    // B silenced by its channel's Level at level 6, then down to 2: B is paused and the page says so
    await page.evaluate(() => window.patchdeck.rig.set('ch:B', 'level', 0));
    await sleep(300); // the fader's glide is over: the deck is silent before the level changes
    await level(2);
    const paused = await page.evaluate(() => ({ a: window.patchdeck.rig.get('deck:A').deck.playing, b: window.patchdeck.rig.get('deck:B').deck.playing, said: document.querySelector('#status')?.textContent ?? '' }));
    say('from level 6 down to 2, a deck its strip had silenced is paused, the other plays on, and the page says so', paused.a && !paused.b && /Deck B paused: its channel was silent/.test(paused.said), paused);
    // --- level 6's whole path ---
    await level(6);
    await page.evaluate(() => window.patchdeck.rig.set('ch:B', 'level', 1));
    await playBoth();
    for (const d of ['A', 'B']) await page.click(`dj-deck[module="deck:${d}"] dj-button[name="keep"] button`);
    await page.click('dj-deck[module="deck:A"] [name="len4"] button');
    await page.click('dj-channel[module="ch:B"] dj-button[name="cue"] button');
    await page.getByRole('radio', { name: 'Split' }).click();
    await page.click('dj-fx dj-button[name="engaged"] button');
    await page.click('dj-drums dj-button[name="play"] button');
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    await page.keyboard.down('KeyZ');
    await sleep(1500); // real time: everything plays at once
    const path = await page.evaluate(async () => {
      const p = window.patchdeck;
      const s = p.sound;
      const v = (id, c, k = 0) => s.blocks.value(k === 'out' ? 0 : s.made.get(id).blocks[k], c);
      const r = (id) => s.engine.reading(s.made.get(id).blocks.at(-1));
      // the drum machine's short sounds leave silence between its steps, so one reading may fall between two hits:
      // take its loudest reading over a second (two beats at 120 BPM)
      let drumsOut = 0;
      for (let i = 0; i < 50; i += 1) {
        drumsOut = Math.max(drumsOut, r('drums').rms);
        await new Promise((go) => setTimeout(go, 20));
      }
      return {
        keep: [v('deck:A', 'keep'), v('deck:B', 'keep')],
        loop: v('deck:A', 'loop'),
        playing: ['deck:A', 'deck:B'].map((d) => p.rig.get(d).deck.playing),
        cue: v('ch:B', 'cue'),
        route: v('master', 'route', 'out'),
        engage: v('fx:1', 'engage'),
        drums: v('drums', 'on'),
        notes: [...p.rig.get('synth').notes.values()].filter((n) => n.held).length,
        lead: s.leadName(),
        out: s.engine.reading(0).rms,
        synth: r('synth').rms,
        drumsOut,
        stats: await s.engine.stats(),
        refused: s.engine.refused,
      };
    });
    await page.keyboard.up('KeyZ');
    say("level 6's whole path at once: Keep key on both decks, a loop on A, B cued on Split, the echo on, the drum machine and a synth key sounding, the desk on deck A; nothing refused, no late block", path.keep.join() === '1,1' && path.loop === 1 && path.playing.every(Boolean) && path.cue === 1 && path.route === 1 && path.engage === 1 && path.drums === 1 && path.notes === 1 && path.lead === 'A' && path.out > 0.001 && path.synth > 0 && path.drumsOut > 0 && path.stats.late === 0 && path.refused === 0, path);
    // down to level 4, whose decks have no loop keys: deck A leaves its loop and plays on, Keep key stays, and the page says so
    await level(4);
    await sleep(300); // a window: deck A must play on without its loop
    const down = await page.evaluate(() => {
      const p = window.patchdeck;
      const v = (id, c) => p.sound.blocks.value(p.sound.made.get(id).blocks[0], c);
      return { loop: v('deck:A', 'loop'), on: p.rig.get('deck:A').loop?.on, keep: [v('deck:A', 'keep'), v('deck:B', 'keep')], playing: p.rig.get('deck:A').deck.playing, said: document.querySelector('#status')?.textContent ?? '' };
    });
    say('from level 6 down to 4, deck A leaves its loop and plays on, both decks keep their key, and the page says so', down.loop === 0 && down.on === false && down.keep.join() === '1,1' && down.playing && /Deck A left its loop/.test(down.said), down);
  } catch (err) {
    say('the walk through the levels finished', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('levels: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

const h = { check, ready, outOfReach, until, soon, sleep, drawn, sizeTo, layoutStill, traceTransport, record, sentTo, control, smallTargets, crowdedNumbers, keyboardWalk, layoutNow, fingerDrag, pointOn, drag, analysed, rowOf, wavOf, shot, SAID, STANDS, PLAYS, waitOn, URL_, SIZES, MOST_PAUSE_MS, CACHE, state, newVersion };

const SOUND = ['chromium', 'firefox'];
/**
 * The parts, in the order of the results, with the browsers each runs in. `alone`: what it measures that takes time (how
 * long something takes, frames, pauses, flashing, a clock's drift, late blocks of the audio thread), so that it runs with
 * nothing beside it (docs/how-it-is-verified.md, "Running the checks"); `long`: it takes longest, so it starts first. WebKit has no sound on Windows: its parts measure the page's layout only, and go side by side.
 */
const PARTS = [
  { part: 'audio', run: audioRun, browsers: SOUND, alone: 'flashing, frame by frame; the speed of a deck by the clock' },
  { part: 'finger', run: fingerRun, browsers: ['chromium'], alone: "a hand's double tap: two taps 150 ms apart within the app's 350 ms; a tap's place by the clock" },
  { part: 'update', run: updateRun, browsers: SOUND },
  { part: 'update', run: firstVisitRun, browsers: ['webkit'] },
  { part: 'strip', run: stripRun, browsers: SOUND, alone: 'flashing, frame by frame; late blocks' },
  { part: 'waves', run: wavesRun, browsers: SOUND, alone: "the page's longest pause; the waveform's drift over 60 s; flashing" },
  { part: 'deck5', run: deck5Run, browsers: SOUND, alone: 'a loop set by hand: In and Out pressed about 1.3 s apart, its length within 0.05 s of the time between the two presses as the page got them' },
  { part: 'beats', run: beatsRun, browsers: SOUND, alone: 'the time from a key to its sound; flashing; late blocks' },
  { part: 'cue', run: cueRun, browsers: SOUND, alone: 'flashing (Chromium); late blocks' },
  { part: 'fx', run: fxRun, browsers: SOUND, alone: 'flashing, frame by frame' },
  { part: 'levels', run: levelsRun, browsers: SOUND, long: true },
  { part: 'walk', run: walkRun, browsers: SOUND, alone: 'late blocks while the levels change and over the whole path' },
  { part: 'page', run: pageRun, browsers: ['webkit'] },
  { part: 'desk', run: deskRun, browsers: [...SOUND, 'webkit'], alone: "the full rig's time on the audio thread; places read in every frame, on a slowed processor too; flashing" },
  { part: 'recvis', run: recvisRun, browsers: [...SOUND, 'webkit'], alone: "flashing, frame by frame; a marker's place by the clock of the sound; the second screen lit and stopped in time" },
  { part: 'looper', run: looperRun, browsers: [...SOUND, 'webkit'], alone: 'flashing, frame by frame; late blocks' },
  { part: 'controller', run: controllerRun, browsers: [...SOUND, 'webkit'], alone: 'the jog within 150 ms of its last tick; the lights within 3 frames' },
  { part: 'rig7', run: rig7Run, browsers: SOUND, alone: 'late blocks of the full rig' },
  { part: 'words', run: wordsRun, browsers: [...SOUND, 'webkit'] },
  { part: 'match', run: matchRun, browsers: [...SOUND, 'webkit'] },
  { part: 'library', run: libraryRun, browsers: [...SOUND, 'webkit'], alone: "a deck's place by the clock (a kept track played with no network; five seconds under a waiting update); how long 500 tracks take to open, to sort and to search; the page's longest pause" },
  { part: 'share', run: shareRun, browsers: [...SOUND, 'webkit'], alone: 'late blocks while a shared desk loads over two playing decks; a QR code read by the camera within 3 s' },
  { part: 'turn', run: turnRun, browsers: [...SOUND, 'webkit'], alone: "a hand's drag, which the controls time (a slow drag is a fine one); the turn's cross-fade of about a second" },
  { part: 'inputs', run: inputsRun, browsers: [...SOUND, 'webkit'] },
  { part: 'instrument', run: instrumentRun, browsers: [...SOUND, 'webkit'] },
  { part: 'link', run: linkRun, browsers: SOUND, alone: "a guest's clock against the host's; a hit in time for its beat" },
  { part: 'space', run: spaceRun, browsers: [...SOUND, 'webkit'] },
  { part: 'speaker', run: speakerRun, browsers: SOUND, alone: 'when two outputs start and where they are, by their own clocks; how long a sound takes to send' },
  { part: 'event', run: eventRun, browsers: SOUND },
  { part: 'guest', run: guestRun, browsers: SOUND, alone: 'a hit in time for its beat' },
  { part: 'lessons', run: lessonsRun, browsers: SOUND },
  { part: 'everylesson', run: everyLessonRun, browsers: SOUND, long: true },
  { part: 'help', run: helpRun, browsers: [...SOUND, 'webkit'] },
  { part: 'tab', run: tabRun, browsers: [...SOUND, 'webkit'] },
  { part: 'theme', run: themeRun, browsers: SOUND, alone: "the desk's calm way to a colour under a quick hand, frame by frame; Staff held for its time" },
];
const TYPES = { chromium, firefox, webkit };
/** How each browser starts: without a sound. */
const QUIET = { chromium: { args: ['--mute-audio'] }, firefox: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } }, webkit: {} };

const asked = process.argv.slice(2);
const unknown = asked.filter((a) => !(a in TYPES) && !PARTS.some((p) => p.part === a));
if (unknown.length) throw new Error(`no browser and no part is called ${unknown.join(', ')}`);
const want = (kind, name) => !asked.some((a) => kind.includes(a)) || asked.includes(name);
const items = Object.keys(TYPES).filter((b) => want(Object.keys(TYPES), b)).flatMap((browser) =>
  PARTS.filter((p) => p.browsers.includes(browser) && want(PARTS.map((x) => x.part), p.part)).map(({ part, run, alone, long }) => ({
    browser,
    part,
    alone: browser === 'webkit' ? '' : (alone ?? ''),
    long,
    run: () => run(browser, { launch: (options) => launch(TYPES[browser], options) }, QUIET[browser], h),
  })));
const count = (name, or) => {
  const n = process.env[name] === undefined ? or : Number(process.env[name]);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole number, not ${process.env[name]}`);
  return n;
};
const jobs = Math.max(1, count('PATCHDECK_TEST_JOBS', DEFAULT_JOBS));

if (!existsSync(here('dist/index.html'))) throw new Error('build the app first: npm run build');
makeFiles();
rmSync(`${SHOTS}/failed`, { recursive: true, force: true }); // the last run's
const server = await serve(PORT, undefined, CACHE);
const run = await runItems(items, { jobs, margin: count('PATCHDECK_TEST_MARGIN_MB', MARGIN_MB), fail: (i, words) => check(i.browser, `the part ${i.part} ran to its end`, false, words) }).finally(() => server.close());

const results = items.flatMap((i) => i.results);
mkdirSync(here('tests/results'), { recursive: true });
writeFileSync(here('tests/results/browser.json'), `${JSON.stringify(results, null, 1)}\n`);
const times = { jobs, pictures: WRITE_SHOTS, seconds: run.seconds, besideSeconds: run.beside, leastFreeMB: run.leastFreeMB, browsersEnded: items.flatMap(({ browser, part, notes }) => notes.map((what) => ({ browser, part, what }))), parts: items.map(({ browser, part, alone, seconds, results: r }) => ({ browser, part, alone: !!alone, seconds, checks: r.length })) };
writeFileSync(here('tests/results/browser-times.json'), `${JSON.stringify(times, null, 1)}\n`);
console.log(`\n${items.map((i) => `${i.seconds.toFixed(1).padStart(7)} s  ${i.browser} ${i.part}${i.alone ? ' (alone)' : ''}`).join('\n')}`);
console.log(`${run.seconds.toFixed(1).padStart(7)} s  in all: ${run.beside.toFixed(1)} s side by side (at most ${jobs} at once), then one at a time; at least ${run.leastFreeMB} MB of memory stayed free`);
if (times.browsersEnded.length) console.log(`${times.browsersEnded.length} browser(s) did not close and were ended (docs/how-it-is-verified.md, "Running the checks"): ${times.browsersEnded.map((b) => `${b.browser} ${b.part}`).join(', ')}`);
const failed = results.filter((r) => !r.ok);
for (const i of items) if (i.results.some((r) => !r.ok)) console.log(`FAILED: ${i.browser} ${i.part}: ${i.results.filter((r) => !r.ok).map((r) => r.check).join('; ')}`);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length || !results.length ? 1 : 0);
