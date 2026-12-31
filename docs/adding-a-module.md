# Adding a module

A module is one thing on the desk: a deck, an EQ, the drum machine. This page follows a small real one, the **filter**, through every file it touches, so that you can add one of your own. The code shown is the code as it stands: `node scripts/docs.mjs` fails when a block here is no longer in its file.

<!-- contents -->

- [Before you start](#before-you-start)
- [1. The kind: what it is](#1-the-kind-what-it-is)
- [2. The sound: which blocks of the engine](#2-the-sound-which-blocks-of-the-engine)
- [3. The face: what a hand works](#3-the-face-what-a-hand-works)
- [4. Its words](#4-its-words)
- [5. Where it may stand](#5-where-it-may-stand)
- [6. Who else may work it](#6-who-else-may-work-it)
- [7. Teach it](#7-teach-it)
- [8. Prove it](#8-prove-it)

<!-- /contents -->

## Before you start

- Open an issue first ([CONTRIBUTING.md](../CONTRIBUTING.md)), so that the idea can be agreed.
- Get the app running: [how-it-is-put-together.md](../README.md#run-it-locally).
- Know the one rule behind everything here: **the rig is the truth.** The page shows the rig and changes it. The sound engine mirrors it. Neither asks the other.

A module has a name in code, its **kind** (`filter`). One module of a kind on a desk has an **id** (`filter:A` for deck A's).

## 1. The kind: what it is

A kind is taught to the rig once, with `define`. The filter's is in `src/rig.js`; the kinds of the later levels are in `src/kinds.js`.

```js from=src/rig.js
define("filter", {
  through: true,
  controls: { filter: 0.5, edge: 0.2 },
  process(module, input) {
    const pass = module.on ? filterPass(module.controls) : null;
    send(module, input, (band) => (pass ? Math.min(1, pass(hzAt(BANDS[band].f))) : 1));
  },
});
```

- `controls` are the starting values. A continuous one is a share from 0 to 1, never hertz or decibels: so a slider, a file, a guest's phone and a hardware knob all speak of it the same way. A switch is `true` or `false`, a choice is a text.
- `through` says that a filter which is switched off still passes the sound on.
- `process` is the made-up signal, for the demo desk (`?demo`) and for pictures. It makes no sound: it only moves the lights, by the same law as the engine.

Everything `define` takes is written above it in `src/rig.js`.

## 2. The sound: which blocks of the engine

Each kind has a sound half in `src/sound.js`: the engine's blocks it is made of, and what each control is worth there.

```js from=src/sound.js
  filter: {
    chain: ["filter"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "filter", filterControl(m.controls.filter)],
      [0, "edge", clamp(m.controls.edge)],
    ],
  },
```

That is all. The sound half adds the block faded in, wires it, sends each change to the frame, and takes it out without a click. Do none of that yourself.

**If the engine has no block for your sound,** it belongs into [web-audio-kit](https://github.com/chethandvg/web-audio-kit) first: one row in its table of kinds (`src/table.rs`, from which its JavaScript table and its JSON Schemas are written) and the block itself in Rust. A block is added switched off and faded in; it clicks neither when it is added, removed nor switched; switched off, it passes its input exactly; it asks for no memory while it plays; and the native and the browser's build give the same samples. Its README says how each of these is tested.

## 3. The face: what a hand works

A module's face is a web component on the design system's frame (`DjModule`), which gives it its head, its switch, its ports, its light and its place in the page. The filter's is in `src/modules/strip.js`:

```js from=src/modules/strip.js
class DjFilter extends DjModule {
  static label = t("filter.name");
  static caption = t("filter.caption");
  static ports = "in:top out:bottom";
```

- `label` is its name, `caption` the sentence that **Learn** shows.
- `build` gives the markup: the kit's controls (`<dj-knob>`, `<dj-fader>`, `<dj-button>`, `<dj-choice>`, `<dj-grid>`), never an `<input>` of your own. Write `<dj-knob>` and leave slider or knob to the person.
- `wire` joins each control to the rig with one line. The value is then right after a loaded file, a guest's move, a hardware knob or a change of level, without more code:

```js from=src/modules/strip.js
  wire(p) {
    this.bind(p.filter, "filter", say.filter);
    this.bind(p.edge, "edge");
    return [p.filter, p.pass, p.edge];
  }
```

- `draw` runs once a frame while the module is on the screen. It only reads.

```js from=src/modules/strip.js
  draw() {
    const { state, parts: p } = this;
    p.filter.glow(state.wide, this.gate(0)); // the calm light, as the EQ's
    p.edge.glow(state.wide, this.gate(2));
    p.pass.show(state.on ? filterPass(state.controls) : () => 1, heard(this), this.gate(1));
  }
```

A light longer than 80 px takes the calm light (`state.wide`), never the fast one (`state.lit`): that is what keeps the desk from flashing. Every colour, size and time in the style sheet is a token of the kit.

## 4. Its words

No word is written in code. The filter's stand in `src/text/en.json`:

```json from=src/text/en.json
  "filter.caption": "In the middle the sound passes unchanged. Turn it down and the high colours go dark first; turn it up and the low ones do. Edge adds a peak where it cuts.",
  "filter.edge": "Edge",
  "filter.name": "Filter",
```

Then `node scripts/text.mjs --write` puts the table in order. [Languages](how-it-is-put-together.md#languages) has the rest. A kind and its controls are also named in `src/names.js`, for the moments when no element is there to say it (a controller's mapping, a shared desk):

```js from=src/names.js
  filter: words({ filter: "filter.name", edge: "filter.edge" }),
```

## 5. Where it may stand

What the free desk takes is one table, `KINDS` in `src/free.js`: the element, the group it stands in, and the column of the device's settings table that says how many the device holds.

```js from=src/free.js
  filter: { tag: "dj-filter", group: "strip", limit: "filters" },
```

The Add list, Remove, the grips, saving, sharing and the count of what a device holds follow from this row. A kind that is no part of a strip and no player also needs its rule in `addModule`, in the same file: what it takes its sound from, and what takes its sound.

To put it on a level as well, add it to the level's list in `src/setups.js`, in the order the sound flows:

```js from=src/setups.js
  { id: `filter:${letter}`, type: "filter", deck: letter, in: `eq:${letter}` },
```

And its element is imported in `src/main.js`, or it never appears.

Then run `node scripts/schema.mjs`: the schema of a saved desk (`schema/setup.schema.json`) names every kind.

## 6. Who else may work it

A guest of an event works only what is named in `PLAYABLE` (`src/link/roles.js`). A kind that is left out cannot be reached from another device: that is right for a microphone or a recorder, and has to be decided for each new kind.

```js from=src/link/roles.js
  filter: { acts: {} },
```

A hardware controller needs nothing: it works the control's own element, as a hand does.

## 7. Teach it

- **A lesson:** one entry in `LESSONS` in `src/lessons/table.js`. A step is done by what the desk is and what is heard, never by a click:

```js from=src/lessons/table.js
      { say: "lesson.filter.low", at: at("filter:A", "filter"), show: { to: 0.2 }, check: (x) => x.value("filter:A", "filter") < 0.5 && x.hears("filter:A") && x.lost("filter:A", A, "high") > OUT },
```

- **The guide:** one row in `MODULES` in `src/guide/table.js`, with its texts in `src/text/guide/en.json`:

```js from=src/guide/table.js
  { kind: "filter", name: "filter.name", says: "filter.caption", more: ["guide.filter.1"], picture: "beside" },
```

## 8. Prove it

- **On the real engine, in Node** (`tests/unit/sound.test.mjs`): the filter in the middle gives the same readings as its input, number for number, and turned down it takes a high tone at least 30 dB lower. Write the like for yours. Compare it with something you know, not with its own output.
- **No click** when it is added, switched and removed: the changes of level, and the walk of edits on the free desk, go through every kind on their desks.
- **In a browser:** a part of its own in `tests/browser/`, with a line in `PARTS` (`tests/browser/run.mjs`), if it does anything the shared parts do not reach.
- **A claim** in `claims.yaml` for each thing you say of it, with the test that holds it.

These fail by themselves until you are done, and say what is missing:

| Check | What it finds |
|---|---|
| `npx tsc -p jsconfig.json` | a text that is not in the table; a wrong type |
| `node scripts/text.mjs --check` | a text nothing uses; a word written in the code; a page that shows older words |
| `node scripts/schema.mjs --check` | a schema that does not name the new kind |
| `node --test tests/unit/lessons.test.mjs` | a kind with neither a lesson nor a place on the waiting list |
| `node --test tests/unit/help.test.mjs` | a kind the guide does not speak of |
| `node --test tests/unit/share.test.mjs` | a kind that does not come back the same from a file, a link or a QR code |
| `node scripts/docs.mjs` | a document that shows older code, or leads nowhere |

Then the whole list: `bash check.sh` ([what it does, and how long it takes](how-it-is-verified.md)).
