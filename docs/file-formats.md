# File formats

Patchdeck writes three small files: a desk, a body colour and a controller mapping. Each has one JSON form, and the same form travels in a link and in a QR code. Two more forms are messages, not files: what the devices of an event say to each other, and what the page says to the sound engine.

| What | Its JSON Schema | Who writes it |
|---|---|---|
| A desk (a setup) | [`schema/setup.schema.json`](../schema/setup.schema.json) | Save and share |
| A body colour (a theme) | [`schema/theme.schema.json`](../schema/theme.schema.json) | Save and share |
| A controller mapping | [`schema/mapping.schema.json`](../schema/mapping.schema.json) | Save and share, and the Controller module |
| A message of an event | [`schema/event.schema.json`](../schema/event.schema.json) | the host and its guests |
| A message to the sound engine | [web-audio-kit's `message.schema.json`](https://github.com/chethandvg/web-audio-kit/blob/main/bindings/wasm/schema/message.schema.json) | the page |

The first four schemas are written from the code by `node scripts/schema.mjs`, and `node scripts/schema.mjs --check` fails when they differ. Any program that reads JSON Schema 2020-12 can check a file with them.

<!-- contents -->

- [The three files (frozen at 1.0)](#the-three-files-frozen-at-10)
- [One of each](#one-of-each)
- [Sizes](#sizes)
- [The messages of an event](#the-messages-of-an-event)
- [The messages to the sound engine](#the-messages-to-the-sound-engine)
- [Notes files](#notes-files)
- [Made by other authors](#made-by-other-authors)

<!-- /contents -->

## The three files (frozen at 1.0)

Each kind has one JSON form, one JSON Schema (`schema/<kind>.schema.json`, written by `scripts/schema.mjs` from the code and checked by the app's one checker, `src/schema.js`) and one format id. All three are at version 1, and Patchdeck 1.0 keeps them:

| Kind | Format id | Its version | Schema |
|---|---|---|---|
| A desk | `patchdeck.setup` | `version`: 1 | `schema/setup.schema.json` (`SETUP_SCHEMA`, `src/free.js`) |
| A body colour | `patchdeck.theme` (in `$extensions["io.github.chethandvg.patchdeck"]`, beside `version` and `name`) | 1 | `schema/theme.schema.json` (`THEME_SCHEMA`, `src/theme-file.js`) |
| A controller mapping | `patchdeck.mapping` | `version`: 1 | `schema/mapping.schema.json` (`MAPPING_SCHEMA`, `src/mapping.js`) |

- **A desk:** `format`, `version`, `name` (1 to 80 characters), and `modules` in the order the sound flows, each with `id`, `type`, `deck`, `in`, `left` and `right` (a crossfader's sides), `phones`, `on` (written only when false) and `controls` (only those that differ from the kind's default). Where a module stands follows from its kind, so a desk holds no layout; the headphones' route and output stay with the device.
- **The Space in a desk:** its `in` lists the sounds it places (the last part of a strip, a player, the looper), and each place that is not a new one's is a control named by the deck's letter or the player ("atA", "atPads2"): six shares from 0 to 1, its side (0.5 straight ahead), height (0.5 level), distance (0.5 is 1 m), movement (none, circle, fly-past), length (1 to 64 beats, seven steps) and size.
- **A body colour:** the Design Tokens Format (2025.10) with a theme's seeds only, in the group `seed`: `body` and `ink` (colours in oklch), `light` (0 or 1, a light body), `lit`, `rest-l`, `light-c`, `grain`, `drop` (numbers), `radius` and `thick` (dimensions in px), `slow` (a duration) and `spring` (a cubicBezier; left out where the theme's spring is a `linear()` easing, which the format has no type for: the page that opens it keeps its own). `named` names one of the four themes. The ramp is not in it: how frequency becomes colour is a person's choice for their own eyes.
- **A link:** the app's own address (never a host written in the code), then `#<kind>.<packing>.<data>`: `kind` is `setup`, `theme` or `mapping`; packing `z` is deflate-raw of the compact UTF-8 JSON, `b` the JSON as it is; `data` is base64url without padding. A QR code holds exactly this link.
- **Limits:** a file of at most 256 KiB, a link of at most 65,536 characters after its `#` (a longer one is not made: the file holds it), and a link unpacks to at most 256 KiB (it is refused as soon as it unpacks past that, so a link that would unpack to far more costs nothing).
- **What a later version must keep:** it reads every version-1 file and link as this one does; it keeps the meaning of every field, and each kind's default for anything left out; it adds fields only as optional ones under a new version number, and a version this app does not know is refused in words that name both versions; it still reads a kind, a control or a token under the name it has here (a renamed one is read under its old name too); the link form stays, with packings `z` and `b` as they are and any new packing under a new letter; a QR code holds only the link.

## One of each

These three are whole files: save one, and **Save and share**, **Open a file or picture** takes it.

**A desk.** Two songs, with the slider between them a quarter of the way over and the limiter off. Everything else is at its default, so it is not written.

```json schema=schema/setup.schema.json
{
  "format": "patchdeck.setup",
  "version": 1,
  "name": "My first blend",
  "modules": [
    { "id": "deck:A", "type": "deck", "deck": "A" },
    { "id": "deck:B", "type": "deck", "deck": "B" },
    { "id": "cross", "type": "crossfader", "in": ["deck:A", "deck:B"], "left": ["deck:A"], "right": ["deck:B"], "controls": { "value": 0.25 } },
    { "id": "master", "type": "master", "in": ["cross"], "controls": { "limit": false } }
  ]
}
```

**A body colour.** The built-in Olive.

```json schema=schema/theme.schema.json
{
  "$extensions": { "io.github.chethandvg.patchdeck": { "format": "patchdeck.theme", "version": 1, "name": "Olive", "named": "olive" } },
  "seed": {
    "body": { "$type": "color", "$value": { "colorSpace": "oklch", "components": [0.425, 0.042, 124] } },
    "ink": { "$type": "color", "$value": { "colorSpace": "oklch", "components": [0.94, 0.035, 96] } },
    "light": { "$type": "number", "$value": 0 },
    "lit": { "$type": "number", "$value": 0.8 },
    "rest-l": { "$type": "number", "$value": 0.26 },
    "light-c": { "$type": "number", "$value": 0.145 },
    "radius": { "$type": "dimension", "$value": { "value": 12, "unit": "px" } },
    "thick": { "$type": "dimension", "$value": { "value": 8, "unit": "px" } },
    "grain": { "$type": "number", "$value": 1 },
    "drop": { "$type": "number", "$value": 0.165 },
    "slow": { "$type": "duration", "$value": { "value": 280, "unit": "ms" } },
    "spring": { "$type": "cubicBezier", "$value": [0.3, 1.5, 0.5, 1] }
  }
}
```

**A mapping.** A fader that works the master's level, and a key that starts deck A and lights with it.

```json schema=schema/mapping.schema.json
{
  "format": "patchdeck.mapping",
  "version": 1,
  "name": "Small box",
  "port": "Small box MIDI",
  "binds": [
    { "from": { "kind": "cc", "channel": 1, "number": 7 }, "to": { "module": "master", "part": "level" } },
    { "from": { "kind": "note", "channel": 1, "number": 36 }, "to": { "module": "deck:A", "part": "play" }, "lights": true }
  ]
}
```

## Sizes

(Measured in Node on 1 Jan 2027 with the site's own address, `https://chethandvg.github.io/patchdeck/`, as each link's start; `tests/unit/share.test.mjs`): a desk of one song is 262 bytes as a file, and a full one of 30 modules 3052; as a packed link 195 and 571 characters, and its QR code version 10 and version 19, both at error correction M (15 % of the code may be lost). The largest desk the standard row holds (34 modules, everything the app would still add, six of its sounds placed), every control off its default (40 seeded sets of values), is 10646 to 10681 bytes with a name of 80 Kannada characters: a packed link of 2247 to 2308 characters, a QR code of version 40 at M. With a name of 80 characters of 4 bytes each (no name of 80 characters is longer) it is 10754 to 10789 bytes and 2656 to 2719 characters, and its code is of version 38 or 39 at L. A mapping of 64 joins is a code of version 24, and one code holds up to 457 of them; a larger mapping goes as a file.

## The messages of an event

A host and a guest speak over a direct link between their devices, one JSON object a message: `v` is the version (1), `t` the type, and the rest what that type holds. The one source is `TYPES` in `src/link/message.js`; the schema says what each type holds and, in its title, who may send it.

```json schema=schema/event.schema.json lines
{ "v": 1, "t": "hello", "name": "Ada" }
{ "v": 1, "t": "set", "module": "pads", "control": "press", "value": 3, "beat": 128, "n": 41 }
{ "v": 1, "t": "set", "module": "cross", "control": "value", "value": 0.4, "n": 42 }
{ "v": 1, "t": "refused", "type": "set", "why": "module", "module": "master", "control": "level" }
```

The first is a guest that says its name. The second is a guest's hand on pad 4 of the bank shown, to be heard on beat 128 of the host's desk. The third moves the crossfader. The last is the host's answer to a guest that reached for the master.

| From a guest | What for |
|---|---|
| `hello` | its name, once it is linked |
| `set` | what a hand did: a control, or an act of the module such as a pad's `press` |
| `probe` | the clock: how long a message takes, and how the two clocks differ |
| `request`, `vote` | asks for a track; votes for one |
| `listen` | wants the mix as sound, or no longer |
| `fetch`, `halt` | the host's recording: from this piece on; stop |
| `speak`, `load`, `sync` | every phone a speaker: takes part, wants the pieces of the sound, says how it stands |
| `bye` | leaves |

| From the host | What for |
|---|---|
| `welcome`, `you` | the event's name; what this guest may do now |
| `place` | the key with which it comes back after a broken link |
| `desk` | the desk it plays on: a saved desk, as above |
| `set` | a control that moved, so that every screen shows it |
| `beat`, `echo` | the desk's beat; the answer to a `probe` |
| `now`, `light` | what plays, without its sound; how strong each light is |
| `requests` | the list of wishes, with their votes; `off`: this event takes none now |
| `refused` | what it did not do, and why |
| `recording` | a recording that can be fetched |
| `speakers`, `play`, `sweep`, `offset` | every phone a speaker: the sound picked, when it plays, the check, a phone's correction |
| `bye` | the event is over, or this guest is out of it |

- **Nothing is trusted.** A text over its size is refused before it is read: 4096 characters from a guest, 65,536 from the host. So is a type nobody knows, one the other side may not send, anything a type does not have, and more messages a second than hands make (`RATES`). What a guest's role allows is asked after that, by the code that applies the message (`src/link/roles.js`).
- **Times** are milliseconds of the host's clock, except `at` in `probe` and `echo`, which is the guest's own clock; beats are places on the host's desk.
- **The pieces** of a recording and of a sound for the phones are binary: 4 bytes for its id, 4 for the piece's number (little end first), then at most 16,376 bytes. Only a host sends them.
- **Not frozen yet.** A device with another version is told so in words. The form is fixed with Patchdeck 1.0.

## The messages to the sound engine

The page tells the engine one thing at a time: set this control of this block to this value, at this frame.

```json
{ "frame": 96000, "block": 21, "control": "on", "value": 0 }
```

Adding, removing, switching and wiring are controls too. [web-audio-kit's README](https://github.com/chethandvg/web-audio-kit#the-message-format) lists every control of every block. In Patchdeck only `src/sound.js` sends them: a module says what its controls are worth ([adding-a-module.md](adding-a-module.md#2-the-sound-which-blocks-of-the-engine)), never when or how.

## Notes files

[Written notes](playing.md#written-notes) saves two files. Neither is one of the three above: both are formats that others read too.

- `patchdeck-notes.mid` is a standard MIDI file (format 1, 960 ticks a quarter note): a first track with the title and the tempo, then one track a part, the drums on channel 10. It is written by web-audio-kit, whose tests hold it against a second writer of this project, message by message.
- `patchdeck-notes.json` is a [`score@1`](https://github.com/chethandvg/biological-harmony), the project's own format for composed music: every note with its beat, its length, its pitch in Hz or its drum, and how hard it was played, exactly as it was played.

**Open a file** reads both, and MIDI files of other programs (formats 0 and 1, up to 8 MB). A file that is neither is refused, and what is written stays.

## Made by other authors

QR codes are made with [uqr](https://github.com/unjs/uqr) 0.1.3 (MIT; a port of Project Nayuki's QR code generator) and read with [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (Apache-2.0) in a worker, one way for a picture and a camera's frames. Their notices are in [`public/licenses/qr.txt`](../public/licenses/qr.txt). The browser's own barcode reader is not used: most desktop browsers lack it, so it would be a second way that could not be tried here.
