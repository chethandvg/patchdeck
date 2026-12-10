# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Apple Lossless (ALAC) files load: web-audio-kit reads them with its own reader (a port of Apple's ALAC decoder, in a worker) where the browser cannot. Soundcheck measured that the browsers on the owner's Android phone and on the laptop refuse ALAC in .m4a.
- A file the browser cannot read says what is inside it, in plain words: "“Song.m4a” holds Dolby Digital Plus (E-AC-3), which this browser cannot read. It was not loaded." The browser is blamed only when its audio element says it does not play that format; otherwise the message says the file may be damaged or cut short. When our own reader tried and could not read it, the message says why. A file whose kind is not known keeps the old message.
- An Apple Lossless track's length comes from its MP4 header: it shows in the list, and a track longer than a deck holds is refused before it is read or decoded (web-audio-kit's readers also refuse it before they ask for its memory). The file's bytes move to the reader's worker instead of being copied.
- How long a track may be is counted one way everywhere (`deckShare` in the device module): in samples as a deck keeps them, at the track's own rate, against the kit's memory per track; by the header, by the kit's readers (`maxSamples`) and after decoding. A deck now takes mono up to twice its minutes by the header too, and a 96 kHz track that fits in minutes but not in samples is refused before it is decoded, with a message that names the rate.
- The Apache-2.0 text and the notice with Apple's copyright line for the ALAC decoder are served with the app (`public/licenses/`) and kept offline.
- Tests: the messages, the format check and the memory check in Node; in Chromium and Firefox an ALAC .m4a shows its length, loads and plays on a deck, and is refused by its header when a deck holds less; an E-AC-3 .m4a gets the message that names it; an MP3 cut short is not blamed on the browser; the licence files are served; a 96 kHz ALAC is refused before decoding with its message, and a mono ALAC of 1.56 times a deck's minutes loads.

## [0.1.0] - 2026-12-10

### Added

- Levels 1 and 2 of the desk: one Start tap, decks (load, Play and pause, Cue at the exact place, Unload, the place in the track), the crossfader (smooth and sharp) and the master (level, meter, limiter), in the Moulded look of the design system, with sliders by default and knobs as a choice, four body colours, and the phone, laptop, long and tall forms.
- The rig of the design mock-up as the single truth of the desk, mirrored by the sound engine (web-audio-kit) through its message format; the engine's readings light the desk.
- The track list: add files, a folder or the sound of a video, by picker or by drop; remove one, several or all, never touching the files; kept across visits in IndexedDB, with kept file and folder handles where the browser has them. A track removed from a kept folder stays removed when the folder is read again; adding the file or the folder again brings it back. Kept folders are told apart by the browser (each has its own id), not by their names. A track whose file has left its kept folder, or whose folder cannot be read, says so and offers Pick file. Each row's box has a target as large as every other target.
- The device module: one place and one settings table for everything that differs between devices.
- A web app manifest, a service worker of our own (offline after the first visit) and the screen wake lock while playing. A new version waits until the person taps Update or closes every page of the app; the sound engine's files are fetched when the page loads, so an open page keeps working while a new version arrives. The new version's files are fetched past the browser's own cache, so a host that lets the browser keep a file for ten minutes (GitHub Pages) cannot leave the old page in the new version's offline copy. When the sound cannot start, the page says so in plain words.
- A track whose header says it is clearly longer than a deck holds is refused before the file is read and decoded.
- Lights that follow the music: a cable reads a calmer light than a small lamp, so a long light never flashes with fast music; the Limiter's lamp stays lit for a second after the limiter last worked, instead of blinking with every kick.
- Tests in Node (on the real engine) and in Chromium, Firefox and WebKit (Playwright): every kind of control by keys, mouse, wheel, double click and (Chromium) a finger, with what the engine heard; target sizes; the four body colours; the flashing limits measured frame by frame; a new version arriving while pages are open, served as GitHub Pages serves (max-age=600).
