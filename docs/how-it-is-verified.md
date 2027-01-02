# How it is verified, and what is not tested

Every claim about the app stands in [claims.yaml](../claims.yaml) with how it is known and the test that holds it; the README shows them as a table. This page says what the checks do, how to run them, and, just as plainly, [what nobody has tried yet](#not-tested).

<!-- contents -->

- [What the checks do](#what-the-checks-do)
- [Running the checks](#running-the-checks)
- [Not tested](#not-tested)

<!-- /contents -->

## What the checks do

`bash check.sh` runs, in order:

- **Type check:** `tsc` (TypeScript 7.0.2) on the typed comments of `src/`. The design system's main entry has no typed comments, so `types/design-system.d.ts` describes the part the app uses.
- **Unit tests (Node),** `tests/unit/`: what the app computes, on the real sound engine (web-audio-kit's WebAssembly) and the real analysis. A file for each part of the app; its first lines say what it checks. The screens of playing together, the lessons and the visitor mode run there too, on a small stand-in page (`tests/unit/stand-in-page.mjs`), with a real host and real friends behind them over stand-in links. The file that times the engine's blocks runs alone after the others.
- **The text table:** `node scripts/text.mjs --check` fails on a key that nothing uses or that is not there, on keys out of order, on a count without the plural forms its language has, on texts put together in code, and on a page that shows older words.
- **Schemas:** `node scripts/schema.mjs --check` fails when a schema in `schema/` is not what the code gives.
- **The documents:** `node scripts/docs.mjs` reads every Markdown file here and in the libraries beside this folder, with no network: a link or a heading that is not there, a document that shows code its file no longer holds, an example its schema refuses, and a place that a document names and that is not there.
- **The claims:** `claims.yaml` holds its form, and the README's table is what it says.
- **Licences:** every installed package; GPL, LGPL and AGPL fail the check. The texts of the crates in the two WebAssembly files must be what cargo builds into them now (`node scripts/notices.mjs --check`).
- **The packed app in browsers** (Playwright 1.65.2, muted), served as GitHub Pages serves it, in Chromium, Firefox and WebKit. Each part is used as a person uses it, by its keys, and what comes of it is looked at (`tests/browser/run.mjs` lists them, and the first lines of each file say all it checks):
  - the first minutes, everything playing at once, and every control by the keys, a mouse and, in Chromium, a finger (`play.mjs`);
  - what a person sees while a part of the app is still on its way, and where it does not come: each file is held back until it was looked at (`waits.mjs`);
  - playing together between two pages that find each other over a relay of the tests' own, by code, by link and by cameras alone (`together.mjs`), and the ground under it (`link.mjs`, `speaker.mjs`);
  - notes written from real taps, shown, played again, saved, printed and opened again (`notes.mjs`), and changed by finger, mouse and keyboard (`change.mjs`);
  - a recording worked on in the workshop, heard, saved and measured (`workshop.mjs`);
  - everything fits, at fifteen sizes of window, in every state of the desk (`fit.mjs`);
  - the page turned sideways, every lesson by its own Show me, every word, and the visitor mode (`pages.mjs`);
  - the songs kept and played without a network, 500 of them, full storage (`library.mjs`); recording, sharing, microphone, another player, another tab, a controller, the loops, the space and the light show (`features.mjs`); the guide, the colours and new versions (`help.mjs`, `theme.mjs`, `update.mjs`).
- **The live site in Safari itself** (`tests/safari/run.mjs`, run by `.github/workflows/safari.yml` on GitHub's Macs): on a Mac, in three sizes of window, and on simulated iPhones. One tap and the sound, pads and keys, written notes and changing one, the workshop, the recorder, a song's speed, what is there after a reload, and whether everything fits. It is not part of `check.sh`.

## Running the checks

What measures time runs with nothing beside it, and everything else runs side by side, so the list is faster and proves the same.

- **Unit tests:** `npm test` runs the files side by side (`npm run test:side`, `tests/unit/*.test.mjs`), then, alone, the file that times the engine's blocks (`npm run test:time`, `tests/unit/time/desk-time.test.mjs`). That test is found by its file, never by its title: a name pattern that matches nothing runs no test and still passes. At most two files run at once (`--test-concurrency=2`), so the step takes little memory beside the owner's programs and another lane. Measured on the laptop on 17 Dec 2026, twice each, free memory falling by: all ten at once (Node's default) 1166 MB in 107 s; four at once 807 to 886 MB in 120 s; two at once 557 to 631 MB in 162 s.
- **Browser tests:** `npm run build`, then `node tests/browser/run.mjs [browsers] [parts]`. With no browser named it takes all three, with no part named every part; `node tests/browser/run.mjs chromium update` runs one part in one browser. The parts are the table `PARTS` in `tests/browser/run.mjs`.
- **Side by side first** (`tests/browser/queue.mjs`): the parts that measure no time, and every part in WebKit, which has no sound on Windows. `PATCHDECK_TEST_JOBS` says how many at once.
- **Then one at a time,** with nothing beside them, the parts that measure time: how soon a tap is music or a friend is in, flashing frame by frame, late blocks of the audio thread, a clock against another, a hand's drag. The table `PARTS` says of each what it measures.
- **A new part** goes into the table with the browsers it runs in and, if it measures how long something takes, frames, pauses, flashing, a clock, late blocks or a hand's timing (a double tap, keys pressed a set time apart), the reason in `alone`. A part without one must pass side by side with the same numbers as alone.
- **Memory:** a part starts only while the free memory is above what its browser was measured to take (Chromium 950 MB, Firefox 1050 MB, WebKit 400 MB) plus 400 MB; until then it waits and the log says so. After half an hour with nothing running it fails by name instead of starting. `PATCHDECK_TEST_MARGIN_MB` changes the 400.
- **Nothing holds the run up for ever:** a part that reads no check for 8 minutes fails by name, with the last check it read, and its browser is ended (the longest part takes about four minutes). A browser that does not close within 15 s is ended by its process number. Its checks are all read by then, so that is no failure; the log says it, and `browser-times.json` lists it under `browsersEnded`.
- **A slower processor:** `PATCHDECK_TEST_SLOW=4 node tests/browser/run.mjs chromium lessons` walks every lesson on a processor four times slower, as an older phone's (all 33 passed on 1 Jan 2027).
- **Pictures:** every size is laid out and measured in every run; `PATCHDECK_SHOTS=1` also writes its picture to `_shots/` (about 1 GB). No check reads a picture. A failed check always saves the pages its browser has open, in `_shots/failed/`.
- **Waits:** a step waits for the state the next one needs (in `run.mjs`): `soon` for what the page must have done, at most as long as the pause it replaced, so a page that answers later fails as before; `drawn` for frames, where the page draws what is read; `sizeTo` for the layout to stand still at a new size (at most 3 s). A pause that stays has a comment that says what it measures or proves.
- **Results:** `tests/results/browser.json` (browser by browser, part by part) and `tests/results/browser-times.json` (the time of each part). `PATCHDECK_TEST_PORT` serves on another port than 8892.

CI: the shared `pages-deploy` workflow runs `npm ci` and `npm run build`, and the hygiene workflow's licence job runs `npm ci` before its report. Both fail until design-system, web-audio-kit and track-analysis are on npm (track-analysis with its built `pkg/web` inside the package), because CI has no sibling folders and no Rust. The check of `public/licenses/analysis.txt` and `public/licenses/engine.txt` against cargo (`node scripts/notices.mjs --check`) runs only in the local check list; once track-analysis and web-audio-kit are on npm, those files should come from their own releases.

## Not tested

What nobody has tried, or what the tests cannot see. But for Safari, everything ran on one Windows laptop, with the sound muted.

- **No real phone and no iPad has run this version.** Safari itself ran it on a Mac and on a simulated iPhone (above), and not everything: nobody played together there, and no song file was picked by hand. The feel of a real finger, a phone's camera and its speaker, and how fast a real iPhone is are not known. WebKit on Windows, in which everything else ran, has no sound and no connection between devices, and does not show some faults that Safari has.
- **Nobody has played together on two real devices.** Both sides were pages of one browser, with a relay of the tests' own and a stand-in camera. No public relay, no two networks, no real Wi-Fi; how many friends a device serves is a guess.
- **Nobody has heard it:** not the blend, the effects, Keep the key, the instruments, the space on headphones, nor how loud one part is against another. That the songs, the instruments and the pads are as loud as each other was measured with the meter of the standard, not by ear. The drum kit's clap and side stick stay 11 and 7 dB under its kick: their recordings begin with a spike that already fills the scale.
- **No beginner has tried it.** That it can be understood without help is what it was made for, and nobody has checked it with a person.
- **Songs:** the analysis was tried with rendered songs, one real render (Genesis) and short test files, not with a music collection. One beat grid a song: a song that changes its speed is not followed. Its key is unsure more often than the page says: the threshold was not calibrated on real music.
- **Files:** the browsers' own pickers cannot be driven by a test; kept folders were tried with stand-ins. A drive or a memory card, a very large folder and a long compressed file were not tried. Apple Lossless files were made by ffmpeg, not by Apple.
- **Hardware:** no MIDI controller or keyboard, no microphone, turntable or sound card with four outputs, no second output and no second screen has been connected; each had a stand-in.
- **From a finger to its sound:** the page can read when its output plays, not when the finger touched, so the whole way was not measured, on any phone least of all. Bluetooth's delay comes from an earlier trial page on the owner's phone.
- **Flashing** was read from the colours the page computes and from its pixels, not filmed from a screen.
- **Storage:** whether Safari keeps the songs, how much it allows and whether it deletes them after some days is not known. A full device was tried by lowering the site's quota.
- **Long hours:** a set of several hours, a tab in the background and a phone that gets hot were not tried.
- **Screen readers:** the page names every control and says every change, and the keys reach everything; no person who uses one has tried it.
- **Recording another's music** and playing it to others needs the right to do so; the app cannot know whether you have it.
