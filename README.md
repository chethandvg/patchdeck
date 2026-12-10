# Patchdeck

**A modular DJ desk that runs in the browser: decks, a crossfader and a master on our own sound engine, with your tracks read on your own device.**

[![CI](https://github.com/chethandvg/patchdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/chethandvg/patchdeck/actions/workflows/ci.yml)
[![Licence](https://img.shields.io/badge/licence-PolyForm--Noncommercial--1.0.0-blue)](LICENSE)

Part of **[Frequencies of Life](https://chethandvg.github.io/frequencies-of-life/)**, open code for the rhythms of life in which every claim says how it is known: proved, verified, tested, referenced or assumed.

Version 0.1 has levels 1 and 2 of the desk: **Play** (one deck and the master) and **Blend** (two decks, the crossfader and the master). Every sound is computed by the project's own engine ([web-audio-kit](https://github.com/chethandvg/web-audio-kit), with the maths of [mixing-core](https://github.com/chethandvg/mixing-core)) on the browser's audio thread; the desk is built from the [design system](https://github.com/chethandvg/design-system). Nothing is uploaded: files are read on your device, and the app works offline after the first visit.

## What you can do in 0.1

- **Start** the sound with one tap (or by loading a track).
- **The track list:** add files with the file picker (it reaches a memory card or a USB drive too) or by dropping them on the list; add a whole folder; the sound of a video file is a track too. Remove one track, several, or all. Removing never deletes or changes the file. A track that is playing on a deck keeps playing until you unload it.
- **Across visits** the list keeps each track's name, length and fingerprint. Where the browser can keep access to a file or a folder, it asks once per visit to use it again; where it cannot, the list shows the track and asks for the file again. A track you removed from a kept folder stays removed when the folder is read again; adding the file or the folder again brings it back. Kept folders are told apart by the browser, not by their names, so a USB drive's "Music" and the laptop's "Music" are two folders. A track whose file has left its folder (moved, renamed or deleted outside the app), or whose folder cannot be read now (a drive taken out), says "Not found in its folder" and offers **Pick file**.
- **Decks:** load, Play and pause, Cue, Unload, and the whole-track bar is the slider for the place in the track (a tap goes there; the arrow keys move a second). Cue keeps the exact place where the deck stopped: a track has no beat grid yet, so there is no beat to snap to.
- **The crossfader:** from A to B, with a smooth or a sharp curve.
- **The master:** the level (a short slider; knobs are a choice in Settings), the meter, and the limiter switch, whose lamp is lit while it holds the sound down.
- **Settings:** four body colours, sliders or knobs, pause motion, Learn (a sentence under each module). Your system's reduced-motion setting is followed.
- **Four forms:** phone, laptop, a long display (3440 by 1080: one row, nothing scrolls) and a tall one (1080 by 1920), the last two worked with whole hands.
- **Installable:** a web app manifest and one small service worker of our own; the screen stays awake while a deck plays, where the browser allows it. A new version waits: the page says it is ready and shows **Update**; until you tap it (or close every Patchdeck page), the open page keeps the version it was loaded with. The sound engine's files are fetched when the page loads, so Start sound needs nothing more from the network.
- A file larger than the device reads at once, a track longer than a deck holds, or a file the browser cannot decode gets a plain message. A track whose header says it is clearly longer than a deck holds is refused before it is read and decoded.
- `?demo` runs the desk on made-up music with no sound; `?level=2` opens level 2.

## Run it locally

Until design-system and web-audio-kit are on npm, the app takes them from their folders beside this one (`../design-system`, `../web-audio-kit/bindings/wasm`, with its engine built in `pkg/`).

```bash
npm ci
npm run build          # packs the app into dist/
npm run serve          # http://127.0.0.1:8892/ : the packed app, as GitHub Pages would serve it
npm run dev            # http://localhost:8891/ : while working on it
bash check.sh          # the whole check list (below)
```

## How it is put together

| Part | Where | What it does |
|---|---|---|
| The rig | `src/rig.js`, `src/setups.js` | The single truth of the desk: the modules, their wiring, every control. Levels are small lists of modules. |
| The sound half | `src/sound.js` | Each kind's engine blocks (a deck; the crossfader; the master as a gain and a limiter). The engine mirrors the rig through the message format, one wiring step at a time so that nothing clicks; its readings fill each module's `out`, so lights, meters and cables show the real sound. A deck's place comes from the engine's clock. |
| The overview | `src/overview.js` | The whole-track bar's light per band, measured by a second instance of the same engine on the page, so it uses the same three-band split as every meter. |
| The device module | `src/device.js` | Everything that can differ between devices, found by checking what the browser can do, never by its name: web-audio-kit's sound part, file and folder access, lasting storage, the screen wake lock, and one settings table of limits (decks, memory per track, loading chunks, output offset, the largest file read). |
| The track list | `src/tracks.js`, `src/track-list.js`, `src/store.js` | The list, its fingerprints and kept handles in IndexedDB, and its face. |
| The modules | `src/modules/` | The deck, the crossfader and the master, built on the design system's module frame. |
| The made-up signal | `src/signal.js`, `src/kinds.js` | The stand-in for the engine (`?demo`) and the kinds of later levels. |
| The page | `index.html`, `src/main.js`, `src/forms.js`, `src/app.css`, `src/sw.js` | The header, the four forms, settings, offline. |

## Claims and evidence

<!-- claims-table:start -->
| Claim | Level | Statement | Evidence |
|---|---|---|---|
| `patchdeck:RIG-MIRROR` | T | The engine follows the rig: on the real engine (web-audio-kit's WebAssembly, in Node), level 1 is a deck into the master's gain and limiter to the output; changing to level 2 and back adds and removes deck B and the crossfader and rewires the master, and the engine refuses nothing; the master level, its power switch, the crossfader's place and curve and the limiter switch all reach the engine. In Chromium and Firefox the same holds through the page's controls. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs), [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:NO-CLICK-LEVELS` | T | Changing from level 1 to level 2 and back while a deck plays a 440 Hz tone at 0.5 makes no click: the largest step between neighbouring output samples around each change was 1.001 times the tone's own largest step, under the bound of that step plus peak/240. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:CROSSFADER-ENDS` | T | At an end the crossfader passes only that deck: with a 100 Hz tone on A and a 6 kHz tone on B (each RMS 0.354), the output's far band read 9.0e-6 (A end) and 8.6e-7 (B end); in Chromium and Firefox the crossfader's reading equalled the heard deck's within 3 % and not the other's. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs), [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:LIMITER` | T | With the limiter on, a full-scale 200 Hz tone at +3 dB left the master with a peak of 0.966, and the master said it was limiting; switched off and at 0 dB, it said it was not. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:FILES-UNTOUCHED` | T | Adding, loading, playing and removing tracks leaves every file as it was: in Chromium and Firefox, the nine files used had the same size, modification time and SHA-256 after the run. | [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:LIST-KEPT` | T | After a reload the list comes back with the same tracks in the same order; tracks removed stay removed, also a track removed from a kept folder when the folder is read again (in Node over several visits with a stand-in folder, whether the browser still grants it or asks first; in Chromium with a kept folder of the browser's private file store, after a reload and a load from that folder); adding the file or the folder again on purpose brings it back. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:FOLDERS-APART` | T | Kept folders are told apart by the browser (isSameEntry), not by their names, and a track whose file is gone asks for it. In Node with stand-in folder handles: two different folders both named Music were both kept and each track was read from its own; the same folder picked again was kept once; a track whose file had left its folder was 'missing' once the folder was read, and readable again after its file was picked, no longer tied to that folder (kept by its own handle on a later visit where one was given); a kept file handle whose file had gone made its track 'missing', and a pick dropped the dead handle; a kept folder that could not be read (a drive taken out) let the visit open, its track 'missing'; a no to the browser's question for a kept folder made its tracks 'refused', not 'missing', and a yes on the next try read them. In Chromium with folders of the browser's private file store: the same folder picked again was kept once, a second folder of the same name was kept beside it, and after a file left its folder the track's row said so after a reload, Pick file read it again, and the focus stayed on the row's new first key. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:CUE-EXACT` | T | Cue keeps the exact place on a real track (no beat grid yet): in Chromium and Firefox, through the engine, Cue pressed while the deck was paused set the cue point where the deck had stopped (within a microsecond) and the engine stood there (within 1 ms); Cue pressed while playing took the deck back to the cue point and paused it there (the engine within 50 ms). | [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:HOME-HEARD` | T | A double click on the master level or the crossfader, and in Chromium a finger's double tap on either, sends the engine only the default (0 dB, the middle), never the place under the first click; a single click there is sent once, after the double-click window of 350 ms. Checked in Chromium and Firefox by recording every message to the engine. | [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:NO-FLASH` | T | With music of 4 and 8 events a second on both decks, read frame by frame in Chromium and Firefox at 1280 by 800 (a light and a dark body colour) and with 4 events a second at 3440 by 1080 and 1080 by 1920: no light longer than 80 px moved its relative luminance by 0.1 or more, and the lights and meter pixels that flashed more than three times a second covered less than 21,824 square px (a quarter of 341 by 256 px). In Node, a cable's light moved by less than 0.04 with 3, 4 and 8 kicks a second. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/browser/run.mjs`](tests/browser/run.mjs) |
| `patchdeck:UPDATE-WAITS` | T | A new version waits for the person, and its offline copy is the new version: in Chromium and Firefox, served with Cache-Control max-age=600 (as GitHub Pages sends), with two pages open and a new version whose hashed files all have new names, Start sound worked in the open page while the new version waited; Update reloaded that page into the new version and removed the old files; the new version's offline copy held the new files byte for byte (SHA-256) although the browser's own cache still held the old ones; the other page was told and still started its sound. In Chromium, with the browser's cache then emptied, the app opened offline. | [`tests/browser/run.mjs`](tests/browser/run.mjs) |
<!-- claims-table:end -->

Levels: **P** machine-checked proof (Lean 4) · **V** verified numerics · **T** tested · **R** referenced (DOI or PMID) · **M** model assumption.

## How it is verified

`bash check.sh` runs, in order:

- **Type check:** `tsc` (TypeScript 7.0.2) on the typed comments of `src/`. The design system's main entry has no typed comments, so `types/design-system.d.ts` describes the part the app uses.
- **Unit tests (Node):** the track list's model (also over several visits with a kept folder: a removed track stays removed; two folders of the same name are told apart; a file that left its folder, or a folder that cannot be read, asks for the file), fingerprints, the device module (with the length check by a file's header), the forms, the light of a level and the calmer light of a cable, the overview, the made-up signal on every level, and the rig with its sound half on the real engine: wiring, controls, readings, the end of a track, the level changes without a click, the crossfader, the limiter.
- **Licences:** every installed package; GPL, LGPL and AGPL fail the check.
- **The packed app in browsers** (Playwright 1.65.2, muted), served with "Cache-Control: max-age=600" as GitHub Pages sends: in Chromium and Firefox, everything listed under "What you can do", with a generated test track, the owner's Genesis render (CC BY 4.0) and an MP4 video; Cue while paused and while playing, with the places read from the engine; a too large, a too long (by its header) and a broken file get a plain message; reload; remove one, several and all; the files are untouched; pictures at 320, 390 and 1280 px wide and at 3440 by 1080 and 1080 by 1920 (in `_shots/`), with no sideways scroll, no target under 44 px (56 px on the long and tall forms) and the master Level's numbers at least 4 px apart; a keyboard walk in which every stop shows its focus ring and every module and kind of control is reached; an interaction test on every kind of control used (knob in both skins, fader, choice, key, power switch, place slider, list keys and boxes), with keys, a mouse drag, the wheel after the pointer rests, and a double click to the default, in which the engine is checked never to hear the clicked place; a tap on each of the four body colours, kept after a reload; the flashing limits with music of 4 and 8 events a second on both decks (every light read frame by frame: no light longer than 80 px moves its luminance by 0.1 or more, and what flashes more than three times a second covers less than a quarter of a 10 degree field), at 1280 by 800 in a light and a dark body colour and on the long and tall forms; a track removed from a kept folder stays removed after a reload, the same folder picked again is kept once, a second folder of the same name is kept beside it, and a file that left its folder is said so and picked again (Chromium); reduced motion; the offline load after a first visit; a new version arriving while two pages are open, whose offline copy must be the new files byte for byte although the browser's own cache still holds the old ones (in Chromium also with that cache emptied, offline); no script errors. `node tests/browser/run.mjs chromium update` runs one browser and one part (parts: audio, finger, update, page). In Chromium also a finger (touch input through the DevTools protocol) on the tall form: taps, drags of the level and the crossfader, double taps to the default (the engine hears only the default), a choice and the whole-track bar. Playwright's WebKit on Windows has no audio, so there only the page, its message, its layout and its target sizes are checked.

CI: the shared `pages-deploy` workflow runs `npm ci` and `npm run build`. It cannot build this repository until design-system and web-audio-kit are on npm, because it has no sibling folders.

## Not tested

- **No real phone has run this app.** The owner's Android phone results in the DJ build plan (section 17) came from the earlier trial pages. **iPhone and Safari are not tested** (there is no iPhone to test on).
- The browsers' own file and folder pickers cannot be driven by automation: in Chromium, the tests hand the app real kept handles from the browser's private file store instead; in Firefox, the file input behind the picker takes the files. The browser's question "once per visit" was not seen, since those handles need none.
- Listening by ear (every run was muted), Bluetooth outputs, long sessions, a background tab, a real USB drive or memory card (a drive taken out was tried only with a stand-in folder in Node), a very large folder, a large camera video, a long compressed file on a phone.
- Fingers were tried only through Chromium's touch input on a computer, not on a touch screen. Firefox and WebKit had no finger test.
- Flashing: the lights were read from their computed colours (and the meter from its pixels), not filmed from a screen; the moving close-up waveform and the whole page's scrolling were not measured. Headless Firefox drew about 10 frames a second at 3440 by 1080, so there the measurement saw what that slow drawing showed.
- The engine's audio context is made when the page loads and stays suspended until a tap. This is the usual pattern for every browser; on an iPhone it is not tested.
- The wake lock was measured, not required: held in Firefox, refused in headless Chromium.

## Cite

If you use this work, please cite it. GitHub's **Cite this repository** button gives APA and BibTeX from [CITATION.cff](CITATION.cff).

## Licence

Code: free for non-commercial use under the PolyForm Noncommercial License 1.0.0 ([LICENSE](LICENSE)). For commercial use, see [COMMERCIAL.md](COMMERCIAL.md). Copyright notices are in [NOTICE](NOTICE).

The fonts Unbounded and Martian Mono are shipped with the app under the SIL Open Font License 1.1 (their texts are in [`public/fonts/`](public/fonts)).
