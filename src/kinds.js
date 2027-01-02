// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The kinds of module that make or change sound in their own way:
// pads, drum machine, synth, looper, effects, microphone, outside input and tab input. Each is taught to the rig once, here; its element only shows it and sets its
// controls. (Deck, EQ, filter, channel, crossfader and master are in rig.js. Recorder, visuals and
// controller only watch, so they need no kind.) The pads, the drum machine and the synth have their
// sound (sound.js; what each element may use is listed at each kind); the made-up signal still moves
// them on the demo desk. So do the looper (listed at its kind) and the effects:
//   fx      wet (what the effect adds, per band; on the made-up signal), sweep (where the flanger's comb is,
//           0 to 1; with sound, the engine's). Its sound half is in sound.js; time is in beats of the
//           desk's tempo (rig.bpm), and engaged (On) starts off, so adding the unit changes nothing heard.

import { BANDS, BAND_NAMES, axis, bandOf } from "@chethandvg/design-system/core.js";
import { CONTROLS, FX, LOOP_BARS, LOOP_LAYERS, NOTES } from "@chethandvg/web-audio-kit/table.js";
import { Shots } from "./signal.js";
import { LINES, bands, define, inputsOf, send } from "./rig.js";
import { PLACE, degreesOf, homeOf, placeName } from "./space.js";
import { tabRule } from "./tabs.js";
import { num, says, t } from "./text.js";
import { sayBars, sayBpm } from "./units.js";

/** A control from 0 to 1 as a time in seconds, from very short to two seconds, finer at the short end. */
export const timeOf = (v) => 0.005 + v * v * 2;

// --- pads ----------------------------------------------------------------------------------------

/**
 * The built-in sounds by number, as the engine makes them (web-audio-kit's KIT), each with the
 * frequency its light takes its colour from, how fast it dies away on the demo desk (seconds), and the decibels it is
 * turned by on the pads, so that no pad is far louder than the kick (tests/unit/loudness.test.mjs).
 * The first eight are what a phone shows first.
 */
export const PAD_SOUNDS = [
  { name: t("sound.kick"), hz: 60, decay: 0.22 },
  { name: t("sound.snare"), hz: 1800, decay: 0.16 },
  { name: t("sound.hat"), hz: 9000, decay: 0.06 },
  { name: t("sound.clap"), hz: 1200, decay: 0.14 },
  { name: t("sound.tom"), hz: 120, decay: 0.3, db: -4 },
  { name: t("sound.rim"), hz: 2600, decay: 0.05, db: 1.9 },
  { name: t("sound.shaker"), hz: 7000, decay: 0.09, db: -2 },
  { name: t("sound.voice"), hz: 400, decay: 0.8, db: -2 },
  { name: t("sound.bass"), hz: 80, decay: 0.45, db: -1.5 },
  { name: t("sound.stab"), hz: 500, decay: 0.3 },
  { name: t("sound.cowbell"), hz: 800, decay: 0.2, db: -1.5 },
  { name: t("sound.bell"), hz: 3200, decay: 0.9, db: -2 },
  { name: t("sound.sub"), hz: 40, decay: 0.6, db: -1 },
  { name: t("sound.zap"), hz: 5000, decay: 0.12, db: -4.5 },
  { name: t("sound.crash"), hz: 6000, decay: 1.4, db: -7 },
  { name: t("sound.air"), hz: 12000, decay: 0.7, db: -4 },
];
/** Pads in a bank; bank 1 holds the built-in sounds, bank 2 the person's own (engine sounds 16 to 31). */
export const PADS = 16;
/** The grid a hit waits for, in beats of the desk's clock (0: at once). */
export const SNAPS = [0, 0.25, 1, 4];
/** Loop roll: the length each pad repeats, in beats (pads 1 to 4 on deck A, 5 to 8 on deck B). */
export const ROLL_BEATS = [0.125, 0.25, 0.5, 1];
/** Cues and Loop roll: the deck of a pad (four pads a deck), or undefined past the decks. */
export const deckOfPad = (/** @type {number} */ index) => ["A", "B", "C", "D"][Math.floor(index / 4)];

// What an element may use on the pads' state, besides `controls`, `out` and `lit`:
//   lights[n]     sound n's light, 0 to 1 (n = 16 · bank + pad): the sound's own level, fading as it fades
//   sounds[n]     { name, f, mine }: its name, the hue of its light (0 to 1), and whether it is the person's own
//   press(pad, at), lift(pad)   a pad of the bank shown, by mode: Samples plays its sound (on the next snapped beat,
//                 or at once; with Snap off and `at`, on that engine frame: a guest's hit, link/desk.js), Cues takes its deck to a cue point (sets it when empty), Loop roll repeats the
//                 last part of a beat of its deck while held. Each returns what to say, or "".
//   rolling(pad)  a loop roll of the pad's deck is held
define("pads", {
  controls: { level: 0.8, bank: "0", mode: "samples", snap: "0.25" },
  setup(module, rig) {
    module.shots = new Shots(PAD_SOUNDS); // the made-up signal's, for the demo desk
    module.lights = new Float32Array(2 * PADS);
    module.sounds = [...PAD_SOUNDS.map((s) => ({ name: s.name, f: axis(s.hz), mine: false })), ...Array.from({ length: PADS }, () => ({ name: "", f: 0.5, mine: true }))];
    /** The deck module a pad of Cues or Loop roll works, if it is on the desk. @param {number} pad */
    const deckModule = (pad) => /** @type {any} */ ([...rig.modules.values()].find((m) => m.type === "deck" && m.spec.deck === deckOfPad(pad)));
    module.press = (/** @type {number} */ pad, /** @type {number | undefined} */ at) => {
      if (!module.on) return "";
      const { mode, bank, snap } = module.controls;
      if (mode === "samples") {
        const n = +bank * PADS + pad;
        rig.book?.hit(module, n);
        if (rig.sound) rig.sound.hit(module, n, at);
        else if (n < PADS) module.shots.hit(n);
        return "";
      }
      const deck = deckModule(pad);
      if (!deck || !rig.may(deck.id)) return t("pads.nodeck", { number: pad + 1 });
      if (mode === "cues") {
        const i = pad % 4;
        const set = deck.cues[i] == null;
        if (rig.sound) rig.sound.cueJump(deck, i, +snap);
        else deck.mark(i);
        return set ? t("pads.cue.set", { number: i + 1, deck: deck.spec.deck }) : "";
      }
      return rig.sound ? rig.sound.roll(deck, ROLL_BEATS[pad % 4], module) : "";
    };
    module.lift = (/** @type {number} */ pad) => {
      if (module.controls.mode === "roll") rig.sound?.unroll(deckModule(pad));
    };
    module.rolling = (/** @type {number} */ pad) => !!rig.sound?.rolls.has(deckModule(pad)?.id);
  },
  process(module, _input, seconds) {
    module.shots.step(seconds);
    module.shots.sounds.forEach((/** @type {any} */ s, /** @type {number} */ i) => (module.lights[i] = s.level));
    send(module, module.shots.bands, () => (module.on ? module.controls.level : 0));
  },
});

// --- drum machine --------------------------------------------------------------------------------

export const DRUM_STEPS = 16;
/** The rows: the engine's built-in sounds 0 to 3 (the colour of each row's light is its sound's). */
export const DRUM_ROWS = PAD_SOUNDS.slice(0, 4);
// Four ready patterns, one line a row (Kick, Snare, Hat, Clap), one mark a sixteenth.
export const DRUM_PATTERNS = [
  ["x...x...x...x...", "....x.......x...", "..x...x...x...x.", "................"],
  ["x..x..x...x..x..", "....x.......x...", "x.x.x.x.x.x.x.x.", "............x..."],
  ["x.....x.x.......", "....x.......x..x", "..x...x...x.x.x.", "....x.......x..."],
  ["x...x...x...x...", "....x..x....x...", "xxxxxxxxxxxxxxxx", "....x.......x.x."],
].map((rows) => rows.map((row) => [...row].reduce((mask, mark, i) => (mark === "x" ? mask | (1 << i) : mask), 0)));
/** Whether step `step` of a row's mask plays. @param {number} mask @param {number} step */
export const plays = (mask, step) => ((mask >> step) & 1) === 1;

// What an element may use on the drum machine's state, besides `controls` (play: it runs; steps: each row's
// 16 steps as a mask, bit i for step i + 1; pattern; kept: the steps of each pattern, edits included; swing;
// fill; mutes) and `out` and `lit`. It is added stopped: a drum machine that started by itself would play
// over the music unasked.
//   step          the step the music is at (0 to 15), -1 at rest
//   rowLights[r]  row r's light, 0 to 1
//   toggle(row, step), load(pattern)
define("drums", {
  controls: { level: 0.8, play: false, swing: 0, pattern: "0", fill: false, mutes: [false, false, false, false], steps: DRUM_PATTERNS[0], kept: DRUM_PATTERNS },
  setup(module, rig) {
    module.shots = new Shots(DRUM_ROWS);
    module.step = -1;
    module.rowLights = new Float32Array(DRUM_ROWS.length);
    // a pattern is a slot: picking another keeps the steps of this one, edits included
    module.load = (/** @type {number} */ pattern) => {
      const kept = module.controls.kept.map((/** @type {number[]} */ rows) => [...rows]);
      kept[+module.controls.pattern] = [...module.controls.steps];
      rig.set(module.id, "kept", kept);
      rig.set(module.id, "pattern", String(pattern));
      rig.set(module.id, "steps", [...kept[pattern]]);
    };
    module.toggle = (/** @type {number} */ row, /** @type {number} */ step) => {
      const steps = [...module.controls.steps];
      steps[row] ^= 1 << step;
      rig.set(module.id, "steps", steps);
    };
  },
  process(module, _input, seconds, rig) {
    const { level, swing, fill, mutes, steps } = module.controls;
    const runs = module.on && module.controls.play;
    const place = rig.beat * 4; // in sixteenths
    let step = Math.floor(place) % DRUM_STEPS;
    // Swing: every second sixteenth comes late, by up to a third of a step (the engine's law).
    if (step % 2 === 1 && place % 1 < swing / 3) step -= 1;
    if (runs && step !== module.step) {
      DRUM_ROWS.forEach((_row, row) => {
        if ((plays(steps[row], step) || (fill && row === 1)) && !mutes[row]) module.shots.hit(row, step % 4 === 0 ? 1 : 0.8);
      });
    }
    module.step = runs ? step : -1;
    module.shots.step(seconds);
    module.shots.sounds.forEach((/** @type {any} */ s, /** @type {number} */ i) => (module.rowLights[i] = s.level));
    send(module, module.shots.bands, () => (module.on ? level : 0));
  },
});

// --- synth ---------------------------------------------------------------------------------------

/** The frequency of a note number (69 is the A at 440 Hz): on the demo desk; with sound, pitch-math's (the engine's eng_note_hz). */
export const hzOfNote = (note) => 440 * 2 ** ((note - 69) / 12);
/** The keyboard's lowest note (C3) before the octave shift, and its keys: two octaves. */
export const LOWEST_NOTE = 48;
export const KEYS = 24;
/** The octave shift's reach either way. */
export const OCTAVES = 2;
/** How many of the last presses' times from a key to its sound the synth keeps (the page shows their middle value). */
export const DELAYS_KEPT = 5;
/** The waves, in the engine's order (web-audio-kit's WAVES). */
export const WAVE_NAMES = ["sine", "saw", "square", "triangle"];

// How much of a wave's sound lies well above its note (a sine has none): the demo desk's light.
const BRIGHT = { sine: 0, triangle: 0.2, square: 0.5, saw: 0.6 };

/**
 * One note's level by the envelope's law (signal-core's adsr, as the engine plays it): a straight line up
 * over the attack, down to the sustain level over the decay, then from wherever it is to 0 over the release.
 * @param {{ age: number, held: boolean, level: number, from?: number, off?: number }} n `age` and `off` in seconds
 * @param {{ attack: number, decay: number, sustain: number, release: number }} c The controls (times as timeOf takes them)
 */
export function envelopeAt(n, c) {
  const [a, d, r] = [timeOf(c.attack), timeOf(c.decay), timeOf(c.release)];
  const held = (/** @type {number} */ t) => (t < a ? t / a : t < a + d ? 1 + ((c.sustain - 1) * (t - a)) / d : c.sustain);
  if (n.held || n.off === undefined) return held(n.age);
  const from = held(n.off);
  return Math.max(0, from * (1 - (n.age - n.off) / r));
}

// What an element may use on the synth's state, besides `controls` and `out` and `lit`:
//   notes         Map: key (0 to 23 of the keyboard) -> { hz, f, level, held, order }; with NOTES sounding, a new
//                 key takes the place of the oldest let go, or of the oldest held when all are held (the engine's
//                 rule, so that a key's light goes out when its note does)
//   press(key, at, velocity), lift(key, only), silence()   a key of the keyboard (keyboard)
//   keyAt(i), keyOf(note)   the key computer key i plays (KEY_CODES), and the key a MIDI keyboard's note plays
//   delayMs       the time from the last press to its sound at the speaker, as the browser reports its output; null before
//   delays        the same for the last presses (at most DELAYS_KEPT), newest last
define("synth", {
  controls: { level: 0.8, wave: "saw", cutoff: 0.7, edge: 0.2, attack: 0.1, decay: 0.35, sustain: 0.6, release: 0.4, octave: 0 },
  setup(module, rig) {
    module.delayMs = null;
    keyboard(module, rig, (key) => {
      const note = LOWEST_NOTE + key + 12 * module.controls.octave;
      return rig.sound ? rig.sound.noteHz(note) : hzOfNote(note);
    });
    module.keyAt = (/** @type {number} */ i) => i;
    module.keyOf = (/** @type {number} */ note) => note - LOWEST_NOTE - 12 * module.controls.octave;
  },
  process(module, _input, seconds) {
    const c = module.controls;
    const sum = (module.sum ??= bands());
    for (const band of BAND_NAMES) sum[band] = 0;
    for (const [key, n] of stepNotes(module, seconds)) {
      sum[bandOf(n.hz)] += n.level;
      // A brighter wave also sounds well above its note; Cutoff decides how much of that passes.
      const above = bandOf(n.hz * 8);
      if (above !== bandOf(n.hz)) sum[above] += n.level * BRIGHT[/** @type {keyof typeof BRIGHT} */ (c.wave)] * c.cutoff;
      if (!n.held && n.level <= 0) module.notes.delete(key);
    }
    send(module, sum, () => (module.on ? c.level : 0));
  },
});

/**
 * What every module played by notes has (the synth, the instrument): the notes that sound, by key, and
 *   press(key, at, velocity)  a key goes down: its note, or null for a key that plays nothing now. `at` is the press's time
 *                             (event.timeStamp), for the synth's delay; `velocity` is how hard, 1 the usual (a computer
 *                             key's; an instrument says what a finger's place and a MIDI keyboard's number are)
 *   lift(key, only)           it is let go; with `only`, just where the key still holds that very note
 *   silence()                 every key held is let go
 *   sound(key, hz, velocity, frame), hush(key, note, frame)   the same for a written note that is played again (notes-play.js), on its
 *                             engine frame, whatever key is kept to now
 * What a hand plays is written down where the page writes notes (rig.book, notes.js).
 * A kind whose sounds are not equally loud of themselves says by what each key's is made so: `evened(key)`, a gain (the
 * instrument's, instruments.js). Only the engine gets it: the note, its light and a guest keep how hard the key was struck.
 * `touch(velocity)`: which of a note's recordings that is, where there are several (the engine's control).
 * @param {any} module @param {import("./rig.js").Rig} rig
 * @param {(key: number) => number | null} hzOf What a key plays now, in Hz; null for nothing.
 * @param {number} [most] The notes it sounds at once.
 */
export function keyboard(module, rig, hzOf, most = NOTES) {
  const notes = (module.notes = new Map());
  let pressed = 0;
  /** @param {number} key @param {number} hz @param {number} velocity @param {number} [frame] */
  const begin = (key, hz, velocity, frame) => {
    const had = notes.get(key);
    if (had?.held) {
      // the same key held twice (a finger and a computer key): the later note is the one that is held on, and the first is let go
      // where the key sounds another pitch by now (the tuning follows the deck's tempo)
      notes.delete(key);
      if (had.hz !== hz) rig.sound?.note(module, had.hz, false, 1, frame);
    }
    makeRoom(notes, most);
    const wait = rig.sound?.waits(module, frame) ?? 0; // for the desk's beat (the instrument's Snap): its light waits with it
    const n = { hz, f: axis(hz), level: 0, age: -wait, wait, held: true, velocity, order: (pressed += 1) };
    notes.set(key, n);
    rig.sound?.note(module, hz, true, velocity * (module.evened?.(key) ?? 1), frame, module.touch?.(velocity));
    return n;
  };
  module.press = (/** @type {number} */ key, /** @type {number} */ at = performance.now(), velocity = 1) => {
    const hz = module.on ? hzOf(key) : null;
    if (hz === null) return null;
    module.pressedAt = at;
    const n = begin(key, hz, velocity);
    rig.book?.down(module, key, n);
    return n;
  };
  module.sound = (/** @type {number} */ key, /** @type {number} */ hz, /** @type {number} */ velocity, /** @type {number} */ frame) => (module.on && !module.handing ? begin(key, hz, velocity, frame) : null);
  module.hush = (/** @type {number} */ key, /** @type {unknown} */ only, /** @type {number} */ frame) => end(key, only, frame);
  /** @param {number} key @param {unknown} only @param {number} [frame] */
  const end = (key, only, frame) => {
    const n = notes.get(key);
    if (!n?.held || (only && only !== n)) return false;
    // one let go before its beat sounds for as long as it was held (the engine's rule)
    Object.assign(n, { held: false, off: n.age < 0 ? n.age + n.wait : n.age });
    rig.sound?.note(module, n.hz, false, 1, frame);
    return true;
  };
  module.lift = (/** @type {number} */ key, /** @type {unknown} */ only) => {
    if (end(key, only)) rig.book?.up(module, key);
  };
  module.silence = () => {
    for (const [key, n] of notes) if (n.held) module.lift(key);
  };
}

/**
 * With `most` notes sounding (held, or let go and not yet silent: a note leaves the map once silent), the oldest let go
 * leaves, or the oldest held when all are held: the engine's rule for a new note (web-audio-kit's synth).
 * @param {Map<number, { held: boolean, order: number }>} notes @param {number} most
 */
function makeRoom(notes, most) {
  if (notes.size < most) return;
  const [key] = [...notes].reduce((a, b) => ((Number(b[1].held) - Number(a[1].held) || b[1].order - a[1].order) < 0 ? b : a));
  notes.delete(key);
}

/**
 * Moves every note of the synth on by `seconds` and gives it its level by the envelope's law; a note let go
 * and come to silence leaves. Returns the notes.
 * @param {any} module
 * @param {number} seconds
 */
export function stepNotes(module, seconds) {
  for (const [key, n] of module.notes) {
    n.age += seconds;
    n.level = module.on ? envelopeAt(n, module.controls) : 0;
    if (!n.held && n.level <= 0) module.notes.delete(key);
  }
  return module.notes;
}

// --- looper --------------------------------------------------------------------------------------

export const LOOP_COLUMNS = 12; // a beat
const LOOP_MOST = 8 * 4 * LOOP_COLUMNS; // the longest loop: eight bars
export { LOOP_BARS, LOOP_LAYERS };
/** Milliseconds within which Clear's second press clears. */
export const CLEAR_MS = 3000;
/** Milliseconds Clear's second press must come after the first to count: a new press, not a held key's repeat or a bounce. */
export const CLEAR_GAP_MS = 300;
/** Seconds of sound after an action in which a reading of the engine may still be from before it landed. */
const LOOP_GRACE = 0.1;

/**
 * A layer: the picture of its sound (its three bands round the loop, LOOP_COLUMNS columns a beat, `columns` of them
 * for its loop) and its state: "waiting" (its take waits for the bar or the turn), "recording" or "heard". With sound,
 * `from` is the engine frame its take starts on (-1 until a reading says).
 * @param {number} bars
 * @param {"waiting" | "recording" | "heard"} [state]
 */
export const layer = (bars, state = "waiting") => ({ state, columns: bars * 4 * LOOP_COLUMNS, low: new Float32Array(LOOP_MOST), mid: new Float32Array(LOOP_MOST), high: new Float32Array(LOOP_MOST), painted: -1, from: -1 });

/**
 * With sound, the looper's layers as the engine has them, from a reading of its block: `pos` is the first frame of the
 * turn it is in, or of the take that waits (ahead of `frame`, the reading's; -1 with no loop), and `kept` the layers it
 * keeps, negative while the newest is a take (waiting or recording). The page never guesses what the engine did: it
 * keeps as many of its own layers (their pictures) as the engine keeps, the newest going first, and one the engine
 * keeps that the page does not hold comes back as a heard layer with an empty picture. While the first take waits,
 * the loop's tempo is the desk's, `bpm` (the engine moves the take with the desk's clock until it starts). So a page
 * that draws seldom never falls a turn behind, and a switch off at any moment loses nothing.
 * @param {any} module
 * @param {number} pos
 * @param {number} frame
 * @param {number} kept
 * @param {number} bpm
 * @returns {string} why a take the engine cancelled by itself is gone ("" when none was)
 */
export function followLoop(module, pos, frame, kept, bpm) {
  const n = Math.abs(kept);
  // a take the engine dropped by itself (what the page undoes or clears it takes away before it asks), in words
  const lost = module.layers.slice(n).some((/** @type {any} */ l) => l.state !== "heard") ? lostSaid(module, bpm) : "";
  module.fading = pos >= 0 && !n; // the engine's loop is still gliding out (undo or clear)
  if (!n) {
    if (module.layers.length || module.bars) endLoop(module);
    return lost;
  }
  if (!module.layers.length) Object.assign(module, { bars: module.bars || Number(module.controls.bars), loopBpm: module.loopBpm ?? bpm });
  module.layers.length = Math.min(module.layers.length, n);
  while (module.layers.length < n) module.layers.push(layer(module.bars, "heard"));
  if (pos <= frame) module.turnAt = pos;
  const take = kept < 0 ? module.layers[n - 1] : null;
  for (const l of module.layers) l.state = l !== take ? "heard" : frame < pos ? "waiting" : "recording";
  if (!take) return lost;
  take.from = pos;
  if (n === 1 && frame < pos) module.loopBpm = bpm;
  return lost;
}

/** Why the engine cancelled a take: it is off, or the take no longer fits the room at the desk's tempo. @param {any} module @param {number} bpm */
function lostSaid(module, bpm) {
  if (!module.on) return t("looper.cancelled.off");
  if (module.layers.length === 1 && module.fits && !module.fits.includes(module.bars)) return t("looper.cancelled.fit", { bars: sayBars(module.bars), bpm: sayBpm(bpm) });
  return t("looper.cancelled");
}

/** Writes a sound that dies away into a layer at each of `beats`, repeated through the loop (the demo desk's layers). */
function stamp(into, band, beats, every, gain, decay) {
  for (let start = 0; start < into.columns / LOOP_COLUMNS; start += every) {
    for (const beat of beats) {
      const first = Math.round((start + beat) * LOOP_COLUMNS);
      for (let i = 0; i < decay * LOOP_COLUMNS * 5; i += 1) {
        const at = (first + i) % into.columns;
        into[band][at] = Math.max(into[band][at], gain * Math.exp(-i / (decay * LOOP_COLUMNS)));
      }
    }
  }
}

/**
 * On the demo desk, a new turn of the loop began: the layer that was recording is heard from now on, and the one that
 * waited for this turn records it (one take at a time).
 * @param {any} module
 */
function newTurn(module) {
  for (const l of module.layers) if (l.state === "recording") l.state = "heard";
  const waiting = module.layers.find((/** @type {any} */ l) => l.state === "waiting");
  if (waiting) waiting.state = "recording";
}

/**
 * The layer that records takes the sound heard now (`input`, per band, 0 to 1) at every column from the one it took
 * last to the one the loop is at (`at`, 0 to 1), so that a slow page leaves no gap in its picture. It also keeps the
 * credits owed for what it records (`credits`: the recorded instruments among its inputs that sound).
 * @param {any} module
 * @param {{ low: number, mid: number, high: number }} input
 * @param {any[]} [from] The modules it records.
 */
export function paint(module, input, from = []) {
  const take = module.layers.find((/** @type {any} */ l) => l.state === "recording");
  if (!take) return;
  for (const m of from) if (m?.on && m.sounds && m.info?.credit) (take.credits ??= new Set()).add(m.info.credit);
  const now = Math.min(take.columns - 1, Math.floor(module.at * take.columns));
  let i = take.painted < 0 || take.painted > now ? now : take.painted;
  for (;;) {
    for (const band of BAND_NAMES) take[band][i] = Math.max(take[band][i], input[band]);
    if (i === now) break;
    i += 1;
  }
  take.painted = now;
}

/** The loop is gone: no layers, no place. @param {any} module */
function endLoop(module) {
  Object.assign(module, { layers: [], at: 0, wait: 0, bars: 0, loopBpm: null, turnAt: -1 });
}


/**
 * What a looper's device gave its layers, said, when it is less than the settings table asks for (module.short).
 * @param {any} module
 * @param {import("./rig.js").Rig} rig
 */
export const roomSaid = (module, rig) => (module.room ? t("looper.room", { time: t("unit.seconds", { v: num(module.room / /** @type {any} */ (rig).sound.ctx.sampleRate, { digits: 1 }) }) }) : t("looper.room.none"));

/**
 * The desk's tempo the looper records at and is compared with: with sound the engine's clock, else the rig's.
 * @param {import("./rig.js").Rig} rig
 */
export const deskBpmOf = (rig) => (/** @type {any} */ (rig).sound?.deskBpm ?? rig.bpm);

/**
 * A looper's action (record, overdub, undo, clear) by its rules, which are the engine's (web-audio-kit's looper): the page
 * tells the engine (with sound) and shows what it asked for until a reading from after it says which layers the engine
 * keeps (followLoop), or plays it on the made-up signal. Returns what to say.
 * @param {any} module
 * @param {import("./rig.js").Rig} rig
 * @param {"record" | "overdub" | "undo" | "clear"} action
 */
function loopAction(module, rig, action) {
  const sound = /** @type {any} */ (rig.sound);
  const bpm = deskBpmOf(rig);
  const taking = module.layers.some((/** @type {any} */ l) => l.state !== "heard");
  const heard = module.layers.filter((/** @type {any} */ l) => l.state === "heard").length;
  if (action !== "clear") module.clearing = 0;
  const go = (/** @type {number} */ value) => {
    sound?.loop(module, action, value);
    module.grace = sound ? sound.now() + LOOP_GRACE * sound.ctx.sampleRate : 0;
    // a layer taken away glides out in the engine and holds its place until then: Record and Overdub wait for a
    // reading from after it (followLoop)
    if (action === "undo" || action === "clear") module.fading = !!sound;
  };
  const fading = t("looper.no.fading");
  if (action === "record" || action === "overdub") {
    const held = tabRule(rig, "loop"); // another tab's sound is open: the looper takes nothing
    if (held) return held;
    if (!module.on) return t("looper.no.off");
    if (rig.makeDeck && !sound && !rig.far) return t("looper.no.sound");
  }
  if (action === "record") {
    const bars = Number(module.controls.bars);
    if (module.layers.length) return t("looper.no.loop.there");
    if (module.fading) return fading;
    if (!module.ready) return t("looper.no.ready");
    if (!module.fits.includes(bars)) {
      const most = module.fits.length ? t("looper.most", { bars: sayBars(Math.max(...module.fits)) }) : t("looper.most.none");
      return says(module.short ? roomSaid(module, rig) : t("looper.no.fit", { bars: sayBars(bars), bpm: sayBpm(bpm) }), most);
    }
    go(bars);
    Object.assign(module, { layers: [layer(bars)], bars, loopBpm: bpm, turnAt: -1, at: 0 });
    return t("looper.did.record", { bars: sayBars(bars) });
  }
  if (action === "overdub") {
    if (taking) return t(heard ? "looper.no.take.there" : "looper.no.first");
    if (!heard) return t("looper.no.loop");
    if (module.fading) return fading;
    if (module.layers.length >= LOOP_LAYERS) return t("looper.no.full", { n: LOOP_LAYERS });
    go(1);
    module.layers.push(layer(module.bars));
    return t("looper.did.overdub", { number: module.layers.length });
  }
  if (action === "undo") {
    if (!module.layers.length) return t("looper.no.undo");
    go(1);
    const gone = module.layers.pop();
    if (!module.layers.length) endLoop(module);
    return gone.state === "heard" ? t("looper.did.undo", { number: module.layers.length + 1 }) : t("looper.cancelled");
  }
  if (!module.layers.length) return t("looper.no.clear");
  const since = performance.now() - module.clearing;
  if (!module.clearing || since >= CLEAR_MS) {
    module.clearing = performance.now();
    return t("looper.clear.again");
  }
  // one that comes at once is a held key's repeat or a bounce, not a second press
  if (since < CLEAR_GAP_MS) return t("looper.clear.again");
  module.clearing = 0;
  go(1);
  endLoop(module);
  return t("looper.did.clear");
}

// What an element may use on the looper's state, besides `controls` (bars: the length of the next loop, 1, 2, 4 or 8;
// playing: its loop is heard; level) and `out`, `lit` and `wide`:
//   layers     its layers, oldest first (see layer): each a picture of its sound and its state
//   at         where the loop is, 0 to 1 round the ring (one turn is the loop)
//   wait       seconds until a waiting take starts (0 when none waits)
//   bars       the loop's length in bars while there is one (0 without)
//   loopBpm    the tempo the loop keeps: the desk's on its first take's first frame (null without a loop)
//   ready      the answer about its room has come (on the demo desk at once), so Record can be tried
//   room       with sound, the frames each layer has room for (null until the answer)
//   short      the device gave less room than the settings table asks for (roomSaid says what it gave)
//   fits       the lengths (LOOP_BARS) that fit its room at the desk's tempo now
//   fading     with sound, a layer taken away (undo, clear) may still glide out in the engine: Record and Overdub wait
//   clearing   when (page time, ms) Clear was first pressed: a second press from CLEAR_GAP_MS to CLEAR_MS later clears;
//              0 when none waits
//   turnAt     with sound, the engine frame the turn it is in began on (-1 without a loop)
//   record(), overdub(), undo(), clear()   each does what it says (loopAction) and returns what to say
define("looper", {
  listens: true, // it plays only its layers: the players' sound goes on its way without it
  controls: { level: 0.8, bars: 2, playing: true },
  setup(module, rig) {
    endLoop(module);
    Object.assign(module, { ready: !rig.makeDeck, room: null, short: false, fits: [...LOOP_BARS], clearing: 0, grace: 0, fading: false });
    module.record = () => loopAction(module, rig, "record");
    module.overdub = () => loopAction(module, rig, "overdub");
    module.undo = () => loopAction(module, rig, "undo");
    module.clear = () => loopAction(module, rig, "clear");
    if (rig.makeDeck) return;
    // The demo desk: two layers are there from the start, so the ring is not empty: a low pulse and a high tick.
    const pulse = layer(2, "heard");
    stamp(pulse, "low", [0, 1.5, 2.5], 4, 0.9, 0.25);
    const tick = layer(2, "heard");
    stamp(tick, "high", [0.5, 1.5, 2.5, 3.5], 4, 0.6, 0.08);
    Object.assign(module, { layers: [pulse, tick], bars: 2, loopBpm: rig.bpm });
  },
  // The made-up signal (the demo desk): turns on the desk's bars, a take records one turn, the layers are summed.
  process(module, input, _seconds, rig) {
    const bars = module.bars || Number(module.controls.bars);
    const place = ((rig.beat / 4) % bars) / bars;
    if (place < module.at) newTurn(module);
    module.at = place;
    if (module.on) paint(module, input);
    const sum = (module.sum ??= bands());
    for (const band of BAND_NAMES) {
      sum[band] = 0;
      for (const l of module.layers) if (l.state === "heard") sum[band] += l[band][Math.floor(place * l.columns)];
    }
    send(module, sum, () => (module.on && module.controls.playing ? module.controls.level : 0));
  },
});

// --- effects unit --------------------------------------------------------------------------------

const FX_COLUMNS = 24; // a beat
const FX_PAST = 4 * FX_COLUMNS; // four beats are remembered; the longest echo is two
/** The times a DJ picks from, in beats (the engine's, mixing-core's FX_TIMES): a quarter, a half, three quarters, one and two. */
export const FX_TIMES = FX.times;
/** The three effects, in the engine's order (its `effect` control: 0, 1, 2). */
export const FX_EFFECTS = ["echo", "reverb", "flanger"];
/** What has fallen to this share of itself (60 dB) has rung out. */
const RUNG_OUT = 1e-3;
/**
 * For how many beats at most an effects unit gives back a sound that has ended, until it is 60 dB down, at this Time and Amount: its
 * first echo, and then the repeats, each Amount times FX.echoFeedback the one before, or the reverb's tail, whichever is longer. An effect that has just
 * given its place to another rings out by its own Time and Amount, which were the same (mixing-core's FxUnit).
 * @param {{ time: number, amount: number }} controls
 */
export const tailBeats = ({ time, amount }) => Number(time) * (1 + Math.max(FX.reverbTailPerBeat, Math.ceil(Math.log(RUNG_OUT) / Math.log(amount * FX.echoFeedback))));

define("fx", {
  through: true, // switched off, the sound passes unchanged
  controls: { effect: "echo", amount: 0.5, time: 0.5, engaged: false },
  setup(module) {
    module.past = { low: new Float32Array(FX_PAST), mid: new Float32Array(FX_PAST), high: new Float32Array(FX_PAST) };
    module.tail = bands();
    module.wet = bands();
    module.sweep = 0;
    module.last = -1;
  },
  process(module, input, seconds, rig) {
    const { effect, amount, time, engaged } = module.controls;
    const active = module.on && engaged;
    const now = Math.floor(rig.beat * FX_COLUMNS) % FX_PAST;
    const back = Math.round(time * FX_COLUMNS);
    // Flanger: a notch travels up the spectrum and back, once in four of its times.
    const turn = (rig.beat / (time * FX.flangerSweepPerBeat)) % 1;
    module.sweep = turn < 0.5 ? turn * 2 : 2 - turn * 2;
    // The columns to write this frame: the present one, and any the last frame skipped.
    const first = module.last < 0 || module.last === now ? now : (module.last + 1) % FX_PAST;
    for (const band of BAND_NAMES) {
      const dry = input[band];
      const past = module.past[band];
      let wet = 0;
      if (effect === "echo") {
        wet = amount * past[(now - back + FX_PAST) % FX_PAST];
      } else if (effect === "reverb") {
        module.tail[band] = Math.max(module.tail[band] * Math.exp(-seconds / (0.4 + time)), dry);
        wet = amount * 0.8 * module.tail[band];
      } else {
        wet = -dry * amount * 0.85 * Math.max(0, 1 - Math.abs(BANDS[band].f - module.sweep) / 0.3);
      }
      // What is remembered: the sound plus a part of its own echo, so an echo repeats and fades.
      const kept = dry + (effect === "echo" && active ? wet * FX.echoFeedback : 0);
      for (let i = first; ; i = (i + 1) % FX_PAST) {
        past[i] = kept;
        if (i === now) break;
      }
      module.wet[band] = active ? Math.abs(wet) : 0;
      module.out[band] = Math.min(1, Math.max(0, dry + (active ? wet : 0)));
    }
    module.last = now;
  },
});

// --- the watchers: they make no sound and read rig.tap (recorder.js, picture.js); their kinds hold
// only the controls a setup keeps --------------------------------------------------------------------------
// The visuals: the picture (rings, field, ribbons), how much of the light it shows, and whose light ("master" or a
// deck's letter).
define("visuals", { listens: true, controls: { preset: "rings", strength: 1, source: "master" } });
// The recorder: its format is about the device's room, so it is kept on the device (device.js, keptFormat).
define("recorder", { listens: true, controls: {} });

// --- the live inputs: the microphone, the outside input and the tab input ----------------------------------------

/** The music's dip behind the voice, in dB, at a place of the microphone's slider (0 to 1): none at 0, the engine's own depth in the middle, twice it at the top. @param {number} v */
export const dipDb = (v) => 2 * CONTROLS.depth.default * v || 0;
/** How soon the music dips, in seconds: the engine's own time, then a soft and a slow one. */
export const DIP_FALLS = Object.freeze([CONTROLS.fall.default, 0.2, 1]);
/** Whether the voice goes out now: Talk is on, or its key is held. @param {any} module */
export const talks = (module) => module.on && (module.controls.talk || module.holding);

/** What both live inputs hold (the list below). @param {any} module */
const liveInput = (module) => Object.assign(module, { live: { state: "closed", why: "", applied: null, name: "", delay: null }, voice: { lit: bands(), wide: bands(), wideIn: bands(), rms: 0, clip: false } });

// What an element may use on the state of a live input, besides `controls`, `out`, `lit` and `wide`:
//   live     what the page's inputs (inputs.js) say of it: state "closed", "opening" or "open"; why it closed or did not open,
//            in words; and while it is open its device's name, what the browser applied, and its delay (device.js, inputDelay).
//            It is of this visit alone: no setup holds it, and a module always comes closed
//   voice    what comes in, before Talk or Hear and after Level, from the engine's readings: lit and wide (its light), rms,
//            clip (over full scale)
// The microphone (Level a gain control, 0.5 as it comes in; Talk; depth and fall, how far and how soon the music dips) also has
//   holding, hold(on)   the voice goes out while its Hold to talk key is held
//   dip      the gain the music has now behind the voice (1 at rest)
// Talk and Hear are the moment's: both are off when an input opens, and no setup keeps them (free.js, DEVICE_CONTROLS).
define("mic", {
  through: true, // switched off, the music passes unchanged and the voice does not go out
  controls: { level: 0.5, talk: false, depth: 0.5, fall: String(DIP_FALLS[0]) },
  setup(module, rig) {
    liveInput(module);
    module.holding = false;
    module.dip = 1;
    module.hold = (/** @type {boolean} */ on) => {
      if (module.holding === on) return;
      module.holding = on;
      rig.sound?.push(module);
    };
  },
  // (on the demo desk no input opens: the music passes)
  process: (module, input) => send(module, input),
});
// An outside input, and another tab's sound: two kinds with one state and one sound half.
for (const type of LINES) define(type, { controls: { level: 0.5, hear: false }, setup: liveInput, process: (module) => send(module, bands()) });

// --- the Space module: sounds at a place, 3D sound -------------------------------------------------

// One module places several sounds: they share one field, one picture and one choice of what the desk is heard on. Its spec's
// `in` lists the sounds it places (free.js, placeSound): the end of a deck's or an outside input's strip, a player, the looper.
// It only listens to them on the desk: each goes on to where it went, under its own fader before its place and under the
// crossfader, the effects and the master after it; the engine's block that places it stands on that way (sound.js, "place").
// What an element may use on its state, besides `on`, `out`, `lit` and `inputs`:
//   controls.ears      what the desk is heard on: "speakers" or "phones" (this device's own, never a desk's: DEVICE_CONTROLS)
//   controls.turn      turns every place round the listener (0.5: not turned; space.js, degreesOf)
//   controls[placeName(id)]   the place of the sound `id`: six shares (space.js); a new list each time one is set
//   now                where each sound is now by its control's name: metres to the right and to the front, from the engine's
//                      readings (its movement and Turn in them); with no engine, where it stands
define("space", {
  listens: true,
  controls: { ears: "speakers", turn: 0.5 },
  own: (spec) => Object.fromEntries(inputsOf(spec).map((id) => [placeName(id), [...PLACE]])),
  setup(module, rig) {
    module.controls.ears = rig.ears;
    /** @type {Map<string, readonly number[]>} */
    module.now = new Map();
    /** @type {Map<string, { at: number, value: number[] }[]>} the places whose sound is not heard yet, on an output that is far behind (sound.js) */
    module.past = new Map();
  },
  process(module, input) {
    send(module, input);
    for (const id of module.inputs) module.now.set(placeName(id), homeOf(module.controls[placeName(id)], degreesOf(module.controls.turn)));
  },
});
