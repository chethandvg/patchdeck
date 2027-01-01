# Patchdeck

**Music you make together, in your browser. One tap plays; a friend points their phone at yours and plays along.**

**[Open Patchdeck](https://chethandvg.github.io/patchdeck/)** · [How to play it](https://chethandvg.github.io/patchdeck/guide.html) · [The documents](#the-documents)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/desk-dark.jpg">
  <img src="docs/desk-light.jpg" alt="Patchdeck on a computer and on a phone: two songs with their pictures, the slider between them, and the drums.">
</picture>

- **One tap is music.** No account, nothing to install. Two songs play on one beat, and a slider goes from one to the other. Your own songs are a tap away.
- **Play together.** Tap **Play together**, and a friend's camera reads the code on your screen. They are in, and pick what to play: the drums, the keys, the beat. A link works from far away, and two phones side by side need no internet at all.
- **It grows with you.** Behind **More** and **Add** there is a full DJ desk: four songs, marks and repeats, effects, loops, a synth, 26 instruments, recording, 3D sound, a light show, MIDI controllers.
- **Made for the phone in your hand,** upright or on its side, and for a computer. After the first visit it works with no network.
- **Your music stays with you.** Songs are read on your device and never uploaded.
- **Colour is sound.** Every light is what you hear at that place: its colour is the pitch, its strength the loudness. Nothing flashes.
- **Free,** for everyone who does not sell it ([the licence](#licence)).
- **Every claim is checked.** Each thing we say of it is listed with the test that holds it, and what nobody has tried yet is [listed just as plainly](docs/how-it-is-verified.md#not-tested).

[![CI](https://github.com/chethandvg/patchdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/chethandvg/patchdeck/actions/workflows/ci.yml)
[![Licence](https://img.shields.io/badge/licence-PolyForm--Noncommercial--1.0.0-blue)](LICENSE)

Part of **[Frequencies of Life](https://chethandvg.github.io/frequencies-of-life/)**, open code for the rhythms of life in which every claim says how it is known: proved, verified, tested, referenced or assumed.

## Your first five minutes

1. **Tap the large key.** Music plays.
2. **Move the slider** from A to B. The second song is on the beat already.
3. **Tap Drums** in the row at the foot, and play along. Then **Keys**: every note fits the song.
4. **Tap Play together** and let a friend's camera read the code.
5. **Tap Add** when you want more. Small [lessons](docs/playing.md#lessons) in the menu show each part on a practice desk.

## What has not been tried

Everything here was tested on one Windows laptop with the sound muted: in Chromium and Firefox, and the page without sound in WebKit. **No phone, no iPhone and no Safari has run this version,** nobody has listened to it, nobody has played together on two real devices, and no real MIDI controller, turntable, microphone or DJ sound card has been connected. [The full list](docs/how-it-is-verified.md#not-tested).

## The documents

| For whom | Read |
|---|---|
| You want to play | [How to play it](https://chethandvg.github.io/patchdeck/guide.html), also in the app as **Help** |
| You want every detail | [Playing](docs/playing.md): each part exactly, with its limits · [Playing together](docs/events.md): you, your friends, and every phone a speaker |
| You want to build on it | [How it is put together](docs/how-it-is-put-together.md) · [Adding a module](docs/adding-a-module.md) · [File formats and messages](docs/file-formats.md) |
| You want to know if it is true | [How it is verified, and what is not tested](docs/how-it-is-verified.md) · [the claims](#claims-and-evidence) |
| You want to help | [CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md) |

Every sound is computed by the project's own engine, [web-audio-kit](https://github.com/chethandvg/web-audio-kit), with the maths of [mixing-core](https://github.com/chethandvg/mixing-core). [track-analysis](https://github.com/chethandvg/track-analysis) finds each song's tempo, beats and key. The desk is built from the [design system](https://github.com/chethandvg/design-system).

## Run it locally

Until design-system, web-audio-kit and track-analysis are on npm, the app takes them from their folders beside this one: `../design-system`, `../web-audio-kit/bindings/wasm` (with its engine built in `pkg/`) and `../track-analysis/bindings/wasm` (with its WebAssembly built in `pkg/web` by `npm run build` there, which needs Rust's `wasm32-unknown-unknown` target and the `wasm-bindgen` CLI). `npm run notices` and the check list also need cargo and that folder.

```bash
npm ci
npm run build          # packs the app into dist/, with the recorded instruments where this machine has them (scripts/packs.mjs)
npm run serve          # http://127.0.0.1:8892/ : the packed app, as GitHub Pages would serve it
npm run dev            # http://localhost:8891/ : while working on it
bash check.sh          # the whole check list (docs/how-it-is-verified.md)
```

## Claims and evidence

Each line is one claim, how it is known, and the test that holds it. The same list, for programs, is [claims.yaml](claims.yaml).

Levels: **P** machine-checked proof (Lean 4) · **V** verified numerics · **T** tested · **R** referenced (DOI or PMID) · **M** model assumption.

<details>
<summary><b>Show every claim</b></summary>

<!-- claims-table:start -->
| Claim | Level | Statement | Evidence |
|---|---|---|---|
| `patchdeck:FIRST-TAP` | T | One tap is music. In Chromium and Firefox the first screen asks for nothing but a tap; two songs the page makes itself then play within six seconds, on one beat, the second not heard until the slider goes over to it, and nothing was asked of any other server. | [`tests/unit/starters.test.mjs`](tests/unit/starters.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:FITS` | T | Everything fits. In Chromium, Firefox and WebKit, at fifteen sizes of window from 320 by 454 to 1900 by 900 (phones with the browser's bars, upright and on their side, and computers), in every part, sheet and page of a full desk: the page never scrolls, every key is in sight or in a list that scrolls to it, none lies over another, a tap in its middle reaches it, each is large enough for a finger, and no word is cut but the names of songs and people. | [`tests/browser/fit.mjs`](tests/browser/fit.mjs), [`tests/browser/theme.mjs`](tests/browser/theme.mjs), [`tests/browser/together.mjs`](tests/browser/together.mjs) |
| `patchdeck:HANDS` | T | Every control answers the keys, a mouse and, in Chromium, a finger: one after another, over 130 controls of a full desk were reached the way a person reaches them and moved, and each changed the desk or said in words why not. A tap that follows a quick flick at once is never lost. | [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:ROTATE` | T | One press turns the page sideways at once, for a phone whose own turning is locked, and one turns it back; kept over a reload. In Chromium, Firefox and WebKit every part fits on the turned page, and a drag of 40 px along a control gives the same value there as on a page that lies sideways by itself. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/browser/pages.mjs`](tests/browser/pages.mjs) |
| `patchdeck:WHOLE-DESK` | T | Everything at once keeps time: with four songs, an effect, the beat, a loop, the space and the light show running for 15 seconds in Chromium and Firefox, no block of sound was late and the engine refused nothing. | [`tests/unit/time/desk-time.test.mjs`](tests/unit/time/desk-time.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:NO-FLASH` | T | No light flashes. With music of 4 and 8 events a second, read frame by frame in Chromium and Firefox, no light longer than 80 px moved its relative luminance by a tenth, and what flashed more than three times a second covered less than a quarter of a 10 degree field (21,824 square px); the light show keeps the same limits. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/unit/recvis.test.mjs`](tests/unit/recvis.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:TEXT-TABLE` | T | Every word on the page comes from its text table. With ?text=marked, which marks each text of the table, every state of a full desk was opened and every control worked in Chromium, Firefox and WebKit, and no word shown or spoken was unmarked; words planted on the page were found. | [`tests/unit/text.test.mjs`](tests/unit/text.test.mjs), [`tests/browser/pages.mjs`](tests/browser/pages.mjs) |
| `patchdeck:TEXT-KEYS` | T | The text table and the code hold the same keys: none that nothing uses and none asked for that is not there; a key planted in the table, and one asked for in each way a module or a page asks, are each found. | [`tests/unit/text.test.mjs`](tests/unit/text.test.mjs) |
| `patchdeck:RIG-MIRROR` | T | The engine follows the desk: on the real engine (web-audio-kit's WebAssembly, in Node) each part added, moved or taken away changes the engine's wiring to the same, and the engine refuses nothing. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:EDIT-NO-CLICK` | T | Every kind of part is added, switched and taken away while the music plays with no click, nothing heard twice and no gap: on the real engine in Node, with two tones, a held note and the beat running, the largest step between neighbouring samples stayed under web-audio-kit's no-click bound. | [`tests/unit/desk.test.mjs`](tests/unit/desk.test.mjs), [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:CROSSFADER-ENDS` | T | At an end the slider passes only that song: with a 100 Hz tone on A and a 6 kHz tone on B, the other song's band read under 1e-5. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:LIMITER` | T | With the limiter on, a full-scale 200 Hz tone at +3 dB left the master with a peak of 0.966, and the master said it was limiting; switched off and at 0 dB, it said it was not. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:EQ-CUT` | T | Taking a band out takes it out: on the real engine in Node, with a tone in the band's middle at about -9 dBFS, Low took a 60 Hz tone to -59 dBFS, High an 8 kHz tone to -53 dBFS and Mid an 800 Hz tone to -43 dBFS. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:FILTER-MIDDLE` | T | In the middle the filter passes the sound unchanged: on the real engine in Node, what left it read as what reached it, number for number. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:GAIN-3DB` | T | A song's Boost at its top is exactly +3 dB: the engine's gain is 10^(3/20) to the last bit, and a 0.9 tone at +3 dB lights Clip where at 0 dB it does not. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:METER-CLIP` | T | A channel's meter says the level of what leaves it, within 0.02 dB of a tone's RMS, and its Clip sign misses no short clip (on the real engine in Node). | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:MASTER-LR` | T | The master's left and right meters each show their own channel, within 0.01 of the light of its RMS (on the real engine in Node, with another tone on each side). | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:HEADPHONES` | T | Listen first sends one song to the headphones only, before its volume, whatever the slider does; where the browser offers no way to do that, the page says so and how to do it with a cable. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs), [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:FX` | T | The effect stands between the slider and the master: on the real engine in Node it comes and goes with no click, and while it is off, what leaves it reads as what reaches it. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:SILENCED-PAUSE` | T | A song that its own controls had silenced is paused, not suddenly heard, when those controls leave the desk. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs), [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs) |
| `patchdeck:HIGHEST-LEVEL` | T | A locked highest level holds for every hand, a friend's, a controller's and a loaded desk's too, and the limiter stays on. | [`tests/unit/tab.test.mjs`](tests/unit/tab.test.mjs) |
| `patchdeck:FILES-UNTOUCHED` | T | Adding, playing and removing songs leaves every file as it was: in Chromium and Firefox its size, time and SHA-256 were the same after. | [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:UNREADABLE-NAMED` | T | A file whose sound the browser cannot read says what is inside it, and blames the browser only when it lacks that format; Apple Lossless, which most browsers lack, is read by web-audio-kit's own reader. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs) |
| `patchdeck:DECK-ROOM` | T | A song's length is checked one way everywhere, by its header before it is read, by the readers before they ask for memory, and after decoding. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs) |
| `patchdeck:LIST-KEPT` | T | After a reload the list comes back with the same songs in the same order; songs removed stay removed, also one from a kept folder when the folder is read again. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs), [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:FOLDERS-APART` | T | Kept folders are told apart by the browser, not by their names, and a song whose file is gone asks for it. | [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs) |
| `patchdeck:LIBRARY-OFFLINE` | T | A song the app keeps plays with no network: in Chromium and Firefox, after a reload with the network off, it loaded with no question for a file and played, its place moving 0.9 to 1.1 s a second. | [`tests/unit/library.test.mjs`](tests/unit/library.test.mjs), [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:LIBRARY-FREE` | T | Removing a song frees the copy the app kept and touches nothing else: in Chromium and Firefox the copy was gone, the sum of kept bytes fell by exactly its size, and the deck that played it played on. | [`tests/unit/library.test.mjs`](tests/unit/library.test.mjs), [`tests/unit/read-worker.test.mjs`](tests/unit/read-worker.test.mjs), [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:LIBRARY-500` | T | A list of 500 songs stays quick: in Chromium and Firefox it was drawn within a second of being read, put in another order within 150 ms and searched within 100 ms of the page's own work. | [`tests/unit/library.test.mjs`](tests/unit/library.test.mjs), [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:KEY-FIT` | T | Which songs fit the playing one is decided by one rule each for tempo and key: a speed within 8 % of it, also at half or double, and a key that sounds well with it. | [`tests/unit/library.test.mjs`](tests/unit/library.test.mjs), [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:ANALYSED-ONCE` | T | Songs are analysed once, in a worker of their own, which ends when nothing waits; a song loaded before its analysis takes its beats when they come, where it is. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs), [`tests/unit/app.test.mjs`](tests/unit/app.test.mjs) |
| `patchdeck:ANALYSIS-FITS` | T | A song is analysed only once its length is known, when it is no longer than a deck holds and when its analysis fits the memory the device's row of the settings table allows. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs) |
| `patchdeck:CUE-EXACT` | T | The start mark lands exactly: on a song with a beat grid, on the beat nearest to where it stopped; on one without, at the exact place. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs) |
| `patchdeck:TEMPO-EXACT` | T | Speed sets the song's speed in the engine exactly: on the real engine at 48 kHz, five speeds on a 48 kHz and a 44.1 kHz song were within 1e-9. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs) |
| `patchdeck:NUDGE-EXACT` | T | A nudge bends the speed by 4 % while it is held and comes back to the exact speed, bit for bit (on the real engine in Node). | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs) |
| `patchdeck:SYNC` | T | Same beat brings two songs of different speeds to one, with their beats together: two rendered songs of 120 and 124 BPM were 3.78 ms apart by their true beats, the error of the two analysed first beats; in Chromium and Firefox three songs on it were within a fiftieth of a beat after 15 seconds. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:TEMPO-READINGS` | T | A speed is the analysis's reading, said 'as analysed', until the person chooses another of the readings it offers: half, double, 2/3, 3/2, 3/4 and 4/3 of it from 40 to 240 BPM, each with its own grid. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs) |
| `patchdeck:MATCH` | T | Same loudness brings a song to -18 LUFS as far as two limits allow: turned up by at most 6 dB, and no further than its sample peaks reach the limiter's ceiling (-0.3 dBFS). | [`tests/unit/match.test.mjs`](tests/unit/match.test.mjs), [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:WAVE-CLOCK` | T | The close-up picture of a song keeps step with the sound's own clock: its place is the engine's, carried on by the audio context's time. | [`tests/unit/waves.test.mjs`](tests/unit/waves.test.mjs) |
| `patchdeck:DECK-5` | T | Marks land on the beat and take the music there; repeats hold the song's place inside them, also halved, doubled and set by hand, and leaving one plays on; Keep the key keeps a song's key at another speed, on as many songs as the device holds. | [`tests/unit/deck5.test.mjs`](tests/unit/deck5.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:FOUR-DECKS` | T | A desk takes four songs: one added takes the next free letter and goes to its side of the slider, A and C to the left, B and D to the right. | [`tests/unit/desk.test.mjs`](tests/unit/desk.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:PLAYERS-PATH` | T | The pads, the beat and the synth are each one block of web-audio-kit's engine, and reach the master beside the songs (the engine's wiring, in Node). | [`tests/unit/players.test.mjs`](tests/unit/players.test.mjs) |
| `patchdeck:PAD-SNAP` | T | A pad sounds at once with On the beat off, and with it on a hit begins on the first frame of the desk's next snapped beat (on the real engine in Node). | [`tests/unit/players.test.mjs`](tests/unit/players.test.mjs) |
| `patchdeck:DESK-CLOCK` | T | The desk's clock follows the song that leads, its speed and its jumps too; the pads, the beat, the loops and the effect all keep time with it. | [`tests/unit/players.test.mjs`](tests/unit/players.test.mjs) |
| `patchdeck:DESK-TEMPO` | T | The effect keeps time with the desk's one clock: with no song the desk and the engine both say 120 BPM, and a song analysed at 87.3456 BPM reaches the engine unrounded. | [`tests/unit/sound.test.mjs`](tests/unit/sound.test.mjs) |
| `patchdeck:ROLL-RETURNS` | T | A repeat held on a pad leaves the song where it would have been: on the real engine in Node, 0 frames from there after 60 repeats. | [`tests/unit/players.test.mjs`](tests/unit/players.test.mjs) |
| `patchdeck:SYNTH-KEYS` | T | The synth's keys have pitch-math's pitches through the engine: key 69 is 440 Hz exactly, and the others equal 440 times 2^((k - 69)/12) within 1e-12. | [`tests/unit/players.test.mjs`](tests/unit/players.test.mjs) |
| `patchdeck:LOOPER` | T | The loops record what hands and the beat play from the desk's next bar, on its first frame, and play it from their next turn; one more can go on top, and Undo takes the newest away. | [`tests/unit/looper.test.mjs`](tests/unit/looper.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:LOOPER-FOLLOW` | T | The loops on the page are the engine's: switched off, undone and recorded over within one block, the page and the engine still hold the same layers (on the real engine in Node). | [`tests/unit/looper.test.mjs`](tests/unit/looper.test.mjs) |
| `patchdeck:LOOPER-CARRIER` | T | A looper that is not made yet carries nothing, so nothing is heard twice while it comes. | [`tests/unit/looper.test.mjs`](tests/unit/looper.test.mjs) |
| `patchdeck:INSTRUMENT-SURFACE` | T | An instrument holds only notes it can play: for each of the 26 sounds, at every octave and in each of 72 keys, every note lies inside the instrument and, in a key, belongs to it. | [`tests/unit/instrument.test.mjs`](tests/unit/instrument.test.mjs) |
| `patchdeck:INSTRUMENT-KEY` | T | With Only notes that fit, an instrument plays the key of the song that leads, as it sounds: a song 8 % faster with its key not kept moves the instrument's tuning by exactly 1.08. | [`tests/unit/instrument.test.mjs`](tests/unit/instrument.test.mjs) |
| `patchdeck:INSTRUMENT-LOAD` | T | An instrument's sound is fetched only when it is chosen, and the one before it stays until the new one is at hand; once fetched it is there without a network. | [`tests/unit/instrument.test.mjs`](tests/unit/instrument.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:INSTRUMENT-HANDS` | T | The computer's keys and a MIDI keyboard play one part at a time, and no note sticks when they go to another. | [`tests/unit/instrument.test.mjs`](tests/unit/instrument.test.mjs), [`tests/unit/control.test.mjs`](tests/unit/control.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:INSTRUMENT-CREDIT` | T | A recording says the credit it owes: one in which a sound under a licence was heard names its makers, and one without owes nothing. | [`tests/unit/instrument.test.mjs`](tests/unit/instrument.test.mjs) |
| `patchdeck:PADS-OWN-TAKE` | T | A pad's own sound comes from a file or the microphone, which opens by Record alone and is closed when the take ends. | [`tests/unit/tab.test.mjs`](tests/unit/tab.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:SPACE-HEARD` | T | A placed sound is heard at its place: pulled to the right in Chromium and Firefox it was heard on the right only, and its song's controls work as before. | [`tests/unit/space.test.mjs`](tests/unit/space.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:SPACE-PICTURE` | T | The picture shows where the sound is: on the real engine in Node, on a circle in 4 beats, how far right it was heard was within 0.05 of what the reading said. | [`tests/unit/space.test.mjs`](tests/unit/space.test.mjs) |
| `patchdeck:SPACE-NO-CLICK` | T | Placing, moving and taking back sounds makes no click and no gap, over 44 changes on speakers and headphones (on the real engine in Node). | [`tests/unit/space.test.mjs`](tests/unit/space.test.mjs) |
| `patchdeck:SPACE-KEPT` | T | The places belong to the desk, and what it is heard on to the device. | [`tests/unit/space.test.mjs`](tests/unit/space.test.mjs) |
| `patchdeck:INPUT-MIC` | T | The microphone is heard only while Talk is on or the key is held, and the music dips behind it. | [`tests/unit/inputs.test.mjs`](tests/unit/inputs.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:INPUT-LINE` | T | Another player is asked for without the voice's processing, and is heard only through Hear. | [`tests/unit/inputs.test.mjs`](tests/unit/inputs.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:INPUT-NO-CLICK` | T | Adding, switching and taking away the microphone and another player while a song plays makes no click and no gap, and lets nothing through that is not to be heard (on the real engine in Node). | [`tests/unit/inputs.test.mjs`](tests/unit/inputs.test.mjs) |
| `patchdeck:INPUT-CLOSES` | T | No live input opens by itself and none is left open: only Open asks the browser, and in Chromium and Firefox its capture had ended once the input was closed. | [`tests/unit/inputs.test.mjs`](tests/unit/inputs.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:INPUT-SAYS` | T | The page says what the browser really applied to a live input, not what was asked. | [`tests/unit/inputs.test.mjs`](tests/unit/inputs.test.mjs) |
| `patchdeck:TAB-NEVER-KEPT` | T | The sound of another tab is never recorded and never sent on: one rule is asked by all who would take a sound. | [`tests/unit/tab.test.mjs`](tests/unit/tab.test.mjs) |
| `patchdeck:TAB-OPENS` | T | Another tab's sound comes in only by its Open key, with the browser's own dialog every time, and its picture is let go at once. | [`tests/unit/tab.test.mjs`](tests/unit/tab.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:RECORD-EXACT` | T | A recording is the master exactly as heard: in Chromium and Firefox an exact take, compared frame by frame with what the speakers got, differed in no sample. | [`tests/unit/recvis.test.mjs`](tests/unit/recvis.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:RECORD-LIST` | T | Beside each recording stands what was played in it, when, and the markers that were set. | [`tests/unit/recvis.test.mjs`](tests/unit/recvis.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:RECORD-FULL` | T | A recording stops cleanly when the device is full, keeps what was written, and says why. | [`tests/unit/recvis.test.mjs`](tests/unit/recvis.test.mjs) |
| `patchdeck:VISUALS-STILL` | T | The light show moves with the music and is still in silence. | [`tests/unit/recvis.test.mjs`](tests/unit/recvis.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:MIDI-FORMS` | T | Each form of MIDI value gives exactly the value it should at its ends and middle, and every step rises. | [`tests/unit/controller.test.mjs`](tests/unit/controller.test.mjs) |
| `patchdeck:MIDI-GUESS` | T | Join reads a hardware control by the shape of what it sends, and says so when it cannot be sure, rather than guess. | [`tests/unit/controller.test.mjs`](tests/unit/controller.test.mjs) |
| `patchdeck:MIDI-JOINED` | T | A knob joined to a slider moves it and a key joined to Play plays, with its light told; kept over a reload, through being unplugged, and as a file (in Chromium and Firefox, with a stand-in controller in the page). | [`tests/unit/controller.test.mjs`](tests/unit/controller.test.mjs), [`tests/unit/control.test.mjs`](tests/unit/control.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:MAPPING-FILE` | T | What was joined is a small JSON file with a JSON Schema; broken files are refused in words. | [`tests/unit/controller.test.mjs`](tests/unit/controller.test.mjs) |
| `patchdeck:FREE-KEPT` | T | A desk is saved and loads back the same: every kind of part, its controls and its power went through a file and the schema with no difference; in Chromium and Firefox the desk was there again after a reload. | [`tests/unit/desk.test.mjs`](tests/unit/desk.test.mjs), [`tests/browser/play.mjs`](tests/browser/play.mjs) |
| `patchdeck:FREE-WHOLE` | T | Only changes are offered that leave a whole desk: nothing silent, nothing heard twice, each song on its side (random walks of the changes the page offers, in Node). | [`tests/unit/desk.test.mjs`](tests/unit/desk.test.mjs) |
| `patchdeck:SHARE-ROUNDTRIP` | T | A desk, a colour and a controller's joins come back exactly through a file, a link and a QR code; in all three browsers another page asked first, then had the same desk. | [`tests/unit/share.test.mjs`](tests/unit/share.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:SHARE-REFUSE` | T | A broken or tampered file or link is refused with words that say why, and none throws. | [`tests/unit/share.test.mjs`](tests/unit/share.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:SHARE-REST` | T | A desk this device cannot fully run gives the rest, and says what it leaves out. | [`tests/unit/share.test.mjs`](tests/unit/share.test.mjs) |
| `patchdeck:SHARE-PRIVATE` | T | What a link shares never reaches the site, and a saved desk holds no song: no request of a page opened with a link held what stands after its #. | [`tests/unit/share.test.mjs`](tests/unit/share.test.mjs), [`tests/browser/features.mjs`](tests/browser/features.mjs) |
| `patchdeck:SHARE-SIZE` | T | A desk is small enough for a QR code: the fullest one fits a code at error correction M. | [`tests/unit/share.test.mjs`](tests/unit/share.test.mjs) |
| `patchdeck:TOGETHER` | T | Two people play together in a few taps. In Chromium and Firefox, with two pages that find each other over a relay of the tests' own: who opens the code on the host's screen is in without a question and picks what to play, a pad they hit sounds at the host's, and who has the link waits for the host's yes. | [`tests/unit/event.test.mjs`](tests/unit/event.test.mjs), [`tests/unit/guest.test.mjs`](tests/unit/guest.test.mjs), [`tests/unit/screens.test.mjs`](tests/unit/screens.test.mjs), [`tests/browser/together.mjs`](tests/browser/together.mjs) |
| `patchdeck:TOGETHER-OFFLINE` | T | Two phones without internet find each other by QR codes both ways, each read by the other's camera (in Chromium and Firefox, with a stand-in camera). | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs), [`tests/unit/event.test.mjs`](tests/unit/event.test.mjs), [`tests/browser/together.mjs`](tests/browser/together.mjs), [`tests/browser/link.mjs`](tests/browser/link.mjs) |
| `patchdeck:EVENT-ASKS-FIRST` | T | Nothing of playing together is loaded and no server is asked before somebody asks for it. | [`tests/unit/event.test.mjs`](tests/unit/event.test.mjs) |
| `patchdeck:EVENT-STAYS` | T | Another desk drops no friend: who plays a part that leaves the desk stays, listens, and has it again when it is back. | [`tests/unit/event.test.mjs`](tests/unit/event.test.mjs) |
| `patchdeck:EVENT-HOST` | T | The host's keys do what they say: Mute, Take it back, the whole desk, Send out, a new code, and the end, which each friend is told. | [`tests/unit/event.test.mjs`](tests/unit/event.test.mjs), [`tests/unit/screens.test.mjs`](tests/unit/screens.test.mjs), [`tests/browser/together.mjs`](tests/browser/together.mjs) |
| `patchdeck:GUEST-PAGE` | T | A friend's page leaves their own desk as it was: once they leave, it is there again; a reload in between brings them back to the same part. | [`tests/unit/guest.test.mjs`](tests/unit/guest.test.mjs), [`tests/unit/screens.test.mjs`](tests/unit/screens.test.mjs), [`tests/browser/together.mjs`](tests/browser/together.mjs) |
| `patchdeck:LINK-FORM` | T | Nothing that is sent is taken unless the schema takes it. | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs) |
| `patchdeck:LINK-ROLES` | T | A friend does only what they were given, and what the table does not name is refused. | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs), [`tests/unit/event.test.mjs`](tests/unit/event.test.mjs), [`tests/browser/link.mjs`](tests/browser/link.mjs) |
| `patchdeck:LINK-CLOCK` | T | The stated error of a friend's clock is never passed; between two pages in Chromium and Firefox it was under 50 ms. | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs), [`tests/browser/link.mjs`](tests/browser/link.mjs) |
| `patchdeck:LINK-ON-BEAT` | T | A friend's hit asked for a beat sounds on that beat's frame, or the next step where it came too late. | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs), [`tests/browser/link.mjs`](tests/browser/link.mjs) |
| `patchdeck:LINK-SEALED` | T | A relay sees no name, no address and no invite: the tests' own relay wrote down every text, and none held one. | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs), [`tests/browser/link.mjs`](tests/browser/link.mjs) |
| `patchdeck:LINK-JOIN` | T | The host's music reaches a friend's page as sound, Opus in stereo at 128 kbit/s, and a broken connection comes back by itself. | [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs), [`tests/browser/link.mjs`](tests/browser/link.mjs) |
| `patchdeck:SPEAKER-SAME` | T | Every device that plays along holds the same samples. | [`tests/unit/speaker.test.mjs`](tests/unit/speaker.test.mjs), [`tests/browser/speaker.mjs`](tests/browser/speaker.mjs) |
| `patchdeck:SPEAKER-TOGETHER` | T | Devices stay together: between two pages on one computer in Chromium and Firefox, both outputs started within 20 ms and stayed so for ten seconds, by their own clocks. | [`tests/unit/speaker.test.mjs`](tests/unit/speaker.test.mjs), [`tests/browser/speaker.mjs`](tests/browser/speaker.mjs) |
| `patchdeck:SPEAKER-HONEST` | T | A device that cannot say it is within 10 ms of the host's time does not begin, and says why; one that is past 15 ms falls silent and joins again. | [`tests/unit/speaker.test.mjs`](tests/unit/speaker.test.mjs), [`tests/unit/link.test.mjs`](tests/unit/link.test.mjs) |
| `patchdeck:SPEAKER-CHECK` | T | The check finds how late each device is, or says that it was not heard. | [`tests/unit/speaker.test.mjs`](tests/unit/speaker.test.mjs), [`tests/browser/speaker.mjs`](tests/browser/speaker.mjs) |
| `patchdeck:DELAY-TAP` | T | Tap to find the delay gives the middle of 12 taps, or a reason why not. | [`tests/unit/speaker.test.mjs`](tests/unit/speaker.test.mjs), [`tests/browser/speaker.mjs`](tests/browser/speaker.mjs) |
| `patchdeck:LESSONS-CHECK` | T | Every lesson passes its own check, and only by what it asks for; in Chromium and Firefox each was walked to its end by Show me, but the one that needs a hardware controller, and in Firefox the one that needs another tab's sound. | [`tests/unit/lessons.test.mjs`](tests/unit/lessons.test.mjs), [`tests/browser/pages.mjs`](tests/browser/pages.mjs) |
| `patchdeck:LESSONS-EVENT` | T | The lessons about playing together need no second device and ask no server. | [`tests/unit/lessons.test.mjs`](tests/unit/lessons.test.mjs), [`tests/browser/pages.mjs`](tests/browser/pages.mjs) |
| `patchdeck:LESSONS-COVER` | T | Every kind of part has a lesson, or is named in the short list of those that wait. | [`tests/unit/lessons.test.mjs`](tests/unit/lessons.test.mjs) |
| `patchdeck:LESSONS-MUSIC` | T | The app's own two songs are what it says of them: their speed, beats, key and loudness, read by the track analysis. | [`tests/unit/lessons.test.mjs`](tests/unit/lessons.test.mjs), [`tests/unit/starters.test.mjs`](tests/unit/starters.test.mjs) |
| `patchdeck:LESSONS-KEPT` | T | A lesson leaves the person's own desk as it was. | [`tests/unit/lessons.test.mjs`](tests/unit/lessons.test.mjs), [`tests/unit/screens.test.mjs`](tests/unit/screens.test.mjs) |
| `patchdeck:GUIDE-COVER` | T | The guide speaks of every kind of part, once. | [`tests/unit/help.test.mjs`](tests/unit/help.test.mjs) |
| `patchdeck:GUIDE-PAGE` | T | The guide opens over the desk while the music plays on, fetches nothing before, closes with Escape with the focus where it was, has every word without a script, and opens without a network (Chromium; the others but for the last). | [`tests/unit/help.test.mjs`](tests/unit/help.test.mjs), [`tests/browser/help.mjs`](tests/browser/help.mjs) |
| `patchdeck:DOCS-HOLD` | T | No document leads nowhere: links, headings, code and examples that the documents show are held against the files. | [`tests/unit/docs.test.mjs`](tests/unit/docs.test.mjs) |
| `patchdeck:UPDATE-WAITS` | T | A new version waits for a tap, and its offline copy is the new version, byte for byte; a page left open on the old one keeps working, also without a network (Chromium; Firefox but for the last). | [`tests/browser/update.mjs`](tests/browser/update.mjs) |
| `patchdeck:UPDATE-QUIET` | T | A new version never lands while music is made: in Chromium and Firefox a tap on Update said to stop first, and no page loaded while a song or the beat played. | [`tests/browser/library.mjs`](tests/browser/library.mjs) |
| `patchdeck:THEME-RULES` | T | The colour editor never gives a colour the app would refuse: it stops at the rule and says which, and a hand that throws a colour back and forth never makes the page flash. | [`tests/unit/theme.test.mjs`](tests/unit/theme.test.mjs), [`tests/browser/theme.mjs`](tests/browser/theme.mjs) |
| `patchdeck:VISITORS-BACK` | T | The visitor mode goes back to its start with no hand for the time stated, and ends only by Staff held and its code. | [`tests/unit/visitors.test.mjs`](tests/unit/visitors.test.mjs), [`tests/browser/pages.mjs`](tests/browser/pages.mjs) |
| `patchdeck:VISITORS-REACH` | T | Visitors reach only what was allowed, and nothing that reaches the device. | [`tests/unit/visitors.test.mjs`](tests/unit/visitors.test.mjs), [`tests/unit/tab.test.mjs`](tests/unit/tab.test.mjs), [`tests/unit/control.test.mjs`](tests/unit/control.test.mjs), [`tests/browser/pages.mjs`](tests/browser/pages.mjs) |
| `patchdeck:VISITORS-USHER` | T | In the visitor mode with friends' phones allowed, nobody is needed at the host's screen. | [`tests/unit/visitors.test.mjs`](tests/unit/visitors.test.mjs) |
| `patchdeck:RIG-TIME` | T | The fullest desk keeps a block's time: four songs at four speeds, two with their key kept, jumps, two effects, every step of the beat, 16 pads, 8 notes and a loop, rendered on the real engine in Node in less than the time it lasts, with the margin the settings table asks for. | [`tests/unit/time/desk-time.test.mjs`](tests/unit/time/desk-time.test.mjs) |
<!-- claims-table:end -->

</details>

## Cite

If you use this work, please cite it. GitHub's **Cite this repository** button gives APA and BibTeX from [CITATION.cff](CITATION.cff).

## Licence

Code: free for non-commercial use under the PolyForm Noncommercial License 1.0.0 ([LICENSE](LICENSE)). For commercial use, see [COMMERCIAL.md](COMMERCIAL.md). Copyright notices are in [NOTICE](NOTICE). The app is served with the licence texts of what it ships: the fonts' in `public/fonts/`, and web-audio-kit's Apache-2.0 text with Apple's notice for its ALAC decoder in `public/licenses/`. The recorded instruments carry their own (`instruments/CREDITS.txt` on the site: Fluid (R3) SoundFont, MIT; Versilian Community Sample Library, CC0). The app's **Credits** show them all.

The QR codes of Save and share are made with uqr (MIT) and read with jsQR (Apache-2.0); their notices are in [`public/licenses/qr.txt`](public/licenses/qr.txt), and the Apache-2.0 text in `public/licenses/Apache-2.0.txt`. The fonts Unbounded and Martian Mono are shipped with the app under the SIL Open Font License 1.1 (their texts are in [`public/fonts/`](public/fonts)). The track analysis's WebAssembly contains compiled code of other authors' crates (stratum-dsp, rustfft, serde and others), each used under the MIT licence; their texts are in [`public/licenses/analysis.txt`](public/licenses/analysis.txt). The sound engine's WebAssembly (web-audio-kit, with mixing-core's key keeping) contains compiled code of rustfft, realfft and the crates they use (num-complex, num-integer, num-traits, primal-check, strength_reduce, transpose), each used under the MIT licence; their texts are in [`public/licenses/engine.txt`](public/licenses/engine.txt). Both files are written by `npm run notices` and compared with cargo's list of those crates by the check list.

Playing together signs what goes to the relays with [@noble/secp256k1](https://github.com/paulmillr/noble-secp256k1) 3.3.0 (MIT); its notice is in [`public/licenses/link.txt`](public/licenses/link.txt).
