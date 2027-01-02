// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The packed app (dist/, `npm run build` first) in real browsers with Playwright, muted, served on port 8892 by scripts/serve.mjs with
// "Cache-Control: max-age=600", as GitHub Pages sends. Each part is used as a person uses it, by its keys, and what comes of it is
// looked at; what the parts compute is proven in Node on the same engine (tests/unit).
//   first, whole, hands            play.mjs       the first minutes; everything at once; every control by keys, mouse and finger
//   together                       together.mjs   playing together by code, by link and without internet
//   link, speaker                  link.mjs, speaker.mjs   the ground under it: clocks, hits in time, every phone a speaker
//   fit                            fit.mjs        everything fits on every window, and nothing scrolls but a list
//   turn, lessons, words, visitors pages.mjs      the page turned sideways; every lesson; every word; the visitor mode
//   library                        library.mjs    songs kept and played without a network, 500 of them, full storage, an update meanwhile
//   recorder, share, inputs, controller, parts    features.mjs
//   help, theme, update            help.mjs, theme.mjs, update.mjs
// What they share is kit.mjs; how they are run, beside each other or alone, is queue.mjs (docs/how-it-is-verified.md, "Running the
// checks"). WebKit on Windows has no sound and no connection between devices: there a part looks at what the page shows and says.
// Results: tests/results/browser.json and browser-times.json; the picture of a failed check: _shots/failed/.
// Usage: npm run build && node tests/browser/run.mjs [browsers] [parts] (none named: all). PATCHDECK_TEST_JOBS is how many run at
// once, PATCHDECK_SHOTS=1 writes pictures, PATCHDECK_TEST_PORT is the server's port.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../../scripts/serve.mjs';
import { controllerRun, inputsRun, partsRun, recorderRun, shareRun } from './features.mjs';
import { fitRun } from './fit.mjs';
import { helpRun } from './help.mjs';
import { CACHE, PORT, SHOTS, WRITE_SHOTS, check, h, here, makeFiles } from './kit.mjs';
import { libraryRun } from './library.mjs';
import { linkRun } from './link.mjs';
import { changeRun } from './change.mjs';
import { notesRun } from './notes.mjs';
import { workshopRun } from './workshop.mjs';
import { lessonsRun, turnRun, visitorsRun, wordsRun } from './pages.mjs';
import { firstRun, handsRun, wholeRun } from './play.mjs';
import { DEFAULT_JOBS, MARGIN_MB, launch, runItems } from './queue.mjs';
import { speakerRun } from './speaker.mjs';
import { themeRun } from './theme.mjs';
import { togetherRun } from './together.mjs';
import { firstVisitRun, updateRun } from './update.mjs';
import { waitsRun } from './waits.mjs';

const SOUND = ['chromium', 'firefox'];
const ALL = [...SOUND, 'webkit'];
/**
 * The parts, in the order of the results, with the browsers each runs in. `alone`: what it measures that takes time (how
 * long something takes, frames, flashing, a clock, late blocks of the audio thread), so that it runs with nothing beside it
 * (docs/how-it-is-verified.md, "Running the checks"); `long`: it takes longest, so it starts first. WebKit has no sound and no
 * connection between devices on Windows: there a part looks at what the page shows and says.
 */
const PARTS = [
  { part: 'first', run: firstRun, browsers: ALL, alone: 'how soon a tap is music; flashing, frame by frame' },
  { part: 'waits', run: waitsRun, browsers: ALL },
  { part: 'whole', run: wholeRun, browsers: SOUND, alone: 'late blocks of the audio thread; from a press to its hit' },
  { part: 'hands', run: handsRun, browsers: SOUND, alone: "a hand's drag, which the controls time" },
  { part: 'together', run: togetherRun, browsers: ALL, alone: 'how soon a friend is in, and a hit of theirs is heard' },
  { part: 'fit', run: fitRun, browsers: ALL, long: true },
  { part: 'turn', run: turnRun, browsers: ALL, alone: "a hand's drag, which the controls time" },
  { part: 'library', run: libraryRun, browsers: ALL, alone: "a song's place by the clock; how long 500 songs take to open, to sort and to search" },
  { part: 'recorder', run: recorderRun, browsers: SOUND, alone: 'every sample the speakers got' },
  { part: 'share', run: shareRun, browsers: ALL },
  { part: 'notes', run: notesRun, browsers: ALL },
  { part: 'change', run: changeRun, browsers: ALL },
  { part: 'workshop', run: workshopRun, browsers: ALL },
  { part: 'inputs', run: inputsRun, browsers: SOUND },
  { part: 'controller', run: controllerRun, browsers: ALL },
  { part: 'parts', run: partsRun, browsers: SOUND, alone: 'flashing, frame by frame' },
  { part: 'link', run: linkRun, browsers: SOUND, alone: "a friend's clock against the host's; a hit in time for its beat" },
  { part: 'speaker', run: speakerRun, browsers: SOUND, alone: 'when two outputs start and where they are, by their own clocks' },
  { part: 'lessons', run: lessonsRun, browsers: SOUND, long: true },
  { part: 'help', run: helpRun, browsers: ALL },
  { part: 'words', run: wordsRun, browsers: ALL },
  { part: 'visitors', run: visitorsRun, browsers: SOUND },
  { part: 'theme', run: themeRun, browsers: SOUND, alone: "the page's calm way to a colour under a quick hand, frame by frame" },
  { part: 'update', run: updateRun, browsers: SOUND },
  { part: 'update', run: firstVisitRun, browsers: ['webkit'] },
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
