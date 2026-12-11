// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The kinds of module that make or change sound in their own way (levels 6 and 7): pads, drum machine,
// synth, looper and effects. Each is taught to the rig once, here; its element only shows it and sets its
// controls. (Deck, EQ, filter, channel, crossfader and master are in rig.js. Recorder, visuals and
// controller only watch, so they need no kind.) The pads, the drum machine and the synth have their
// sound (sound.js; what each element may use is listed at each kind); the made-up signal still moves
// them on the demo desk. The looper and the effects still move by the made-up signal only:
//   looper  layers[i] (the three bands around the loop), at (0 to 1 around the ring), record(), undo(), clear()
//   fx      wet (what the effect adds, per band; on the made-up signal), sweep (where the flanger's comb is,
//           0 to 1; with sound, the engine's). Its sound half is in sound.js; time is in beats of the
//           desk's tempo (rig.bpm), and engaged (On) starts off, so adding the unit changes nothing heard.

import { BANDS, BAND_NAMES, axis, bandOf } from "@chethandvg/design-system/core.js";
import { FX, NOTES } from "@chethandvg/web-audio-kit/table.js";
import { Shots } from "./signal.js";
import { bands, define, send } from "./rig.js";

/** A control from 0 to 1 as a time in seconds, from very short to two seconds, finer at the short end. */
export const timeOf = (v) => 0.005 + v * v * 2;

// --- pads ----------------------------------------------------------------------------------------

/**
 * The built-in sounds by number, as the engine makes them (web-audio-kit's KIT), each with the
 * frequency its light takes its colour from and how fast it dies away on the demo desk (seconds).
 * The first eight are what a phone shows first.
 */
export const PAD_SOUNDS = [
  { name: "Kick", hz: 60, decay: 0.22 },
  { name: "Snare", hz: 1800, decay: 0.16 },
  { name: "Hat", hz: 9000, decay: 0.06 },
  { name: "Clap", hz: 1200, decay: 0.14 },
  { name: "Tom", hz: 120, decay: 0.3 },
  { name: "Rim", hz: 2600, decay: 0.05 },
  { name: "Shaker", hz: 7000, decay: 0.09 },
  { name: "Voice", hz: 400, decay: 0.8 },
  { name: "Bass", hz: 80, decay: 0.45 },
  { name: "Stab", hz: 500, decay: 0.3 },
  { name: "Cowbell", hz: 800, decay: 0.2 },
  { name: "Bell", hz: 3200, decay: 0.9 },
  { name: "Sub", hz: 40, decay: 0.6 },
  { name: "Zap", hz: 5000, decay: 0.12 },
  { name: "Crash", hz: 6000, decay: 1.4 },
  { name: "Air", hz: 12000, decay: 0.7 },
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
//   press(pad), lift(pad)   a pad of the bank shown, by mode: Samples plays its sound (on the next snapped beat,
//                 or at once), Cues takes its deck to a cue point (sets it when empty), Loop roll repeats the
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
    module.press = (/** @type {number} */ pad) => {
      if (!module.on) return "";
      const { mode, bank, snap } = module.controls;
      if (mode === "samples") {
        const n = +bank * PADS + pad;
        if (rig.sound) rig.sound.hit(module, n);
        else if (n < PADS) module.shots.hit(n);
        return "";
      }
      const deck = deckModule(pad);
      if (!deck) return `Pad ${pad + 1} has no deck on this desk`;
      if (mode === "cues") {
        const i = pad % 4;
        const set = deck.cues[i] == null;
        if (rig.sound) rig.sound.cueJump(deck, i, +snap);
        else deck.mark(i);
        return set ? `Cue ${i + 1} of deck ${deck.spec.deck} set` : "";
      }
      return rig.sound ? rig.sound.roll(deck, ROLL_BEATS[pad % 4]) : "";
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
//   press(key, at), lift(key)   a key of the keyboard; `at` is the press's time (event.timeStamp), for the delay
//   delayMs       the time from the last press to its sound at the speaker, as the browser reports its output; null before
//   delays        the same for the last presses (at most DELAYS_KEPT), newest last
define("synth", {
  controls: { level: 0.8, wave: "saw", cutoff: 0.7, edge: 0.2, attack: 0.1, decay: 0.35, sustain: 0.6, release: 0.4, octave: 0 },
  setup(module, rig) {
    module.notes = new Map();
    module.delayMs = null;
    module.pressed = 0;
    module.press = (/** @type {number} */ key, /** @type {number} */ at = performance.now()) => {
      if (!module.on) return;
      const note = LOWEST_NOTE + key + 12 * module.controls.octave;
      const hz = rig.sound ? rig.sound.noteHz(note) : hzOfNote(note);
      if (module.notes.get(key)?.held) module.notes.delete(key); // the same key held twice (a finger and a computer key)
      makeRoom(module.notes);
      module.notes.set(key, { hz, f: axis(hz), level: 0, age: 0, held: true, order: (module.pressed += 1) });
      module.pressedAt = at;
      rig.sound?.note(module, hz, true);
    };
    module.lift = (/** @type {number} */ key) => {
      const n = module.notes.get(key);
      if (!n || !n.held) return;
      Object.assign(n, { held: false, off: n.age });
      rig.sound?.note(module, n.hz, false);
    };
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
 * With NOTES sounding (held, or let go and not yet silent: a note leaves the map once silent), the oldest let go
 * leaves, or the oldest held when all are held: the engine's rule for a new note (web-audio-kit's synth).
 * @param {Map<number, { held: boolean, order: number }>} notes
 */
function makeRoom(notes) {
  if (notes.size < NOTES) return;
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
export const LOOP_LAYERS = 4;

const layer = () => ({ low: new Float32Array(LOOP_MOST), mid: new Float32Array(LOOP_MOST), high: new Float32Array(LOOP_MOST) });

/** Writes a sound that dies away into a layer at each of `beats`, repeated through the longest loop. */
function stamp(into, band, beats, every, gain, decay) {
  for (let start = 0; start < 32; start += every) {
    for (const beat of beats) {
      const first = Math.round((start + beat) * LOOP_COLUMNS);
      for (let i = 0; i < decay * LOOP_COLUMNS * 5; i += 1) {
        const at = (first + i) % LOOP_MOST;
        into[band][at] = Math.max(into[band][at], gain * Math.exp(-i / (decay * LOOP_COLUMNS)));
      }
    }
  }
}

define("looper", {
  controls: { level: 0.8, bars: 2, recording: false, playing: true },
  setup(module) {
    // Two layers are there from the start, so the ring is not empty: a low pulse and a high tick.
    const pulse = layer();
    stamp(pulse, "low", [0, 1.5, 2.5], 4, 0.9, 0.25);
    const tick = layer();
    stamp(tick, "high", [0.5, 1.5, 2.5, 3.5], 4, 0.6, 0.08);
    module.layers = [pulse, tick];
    module.at = 0;
    module.record = () => {
      if (module.layers.length < LOOP_LAYERS) module.layers.push(layer());
      module.controls.recording = module.layers.length > 0;
      module.turned = 0;
    };
    module.undo = () => {
      module.layers.pop();
      module.controls.recording = false;
    };
    module.clear = () => {
      module.layers.length = 0;
      module.controls.recording = false;
    };
  },
  process(module, input, seconds, rig) {
    const c = module.controls;
    const length = c.bars * 4 * LOOP_COLUMNS;
    const place = (rig.beat * LOOP_COLUMNS) % length;
    const at = Math.floor(place);
    module.at = place / length;
    if (module.on && c.recording) {
      const top = module.layers.at(-1);
      for (const band of BAND_NAMES) top[band][at] = Math.max(top[band][at], input[band]);
      // One turn of the ring is one take: recording stops by itself when the loop has gone round.
      module.turned = (module.turned ?? 0) + (seconds * rig.bpm) / 60 / (c.bars * 4);
      if (module.turned >= 1) c.recording = false;
    }
    const sum = (module.sum ??= bands());
    for (const band of BAND_NAMES) {
      sum[band] = 0;
      for (const sound of module.layers) sum[band] += sound[band][at];
    }
    send(module, sum, () => (module.on && c.playing ? c.level : 0));
  },
});

// --- effects unit --------------------------------------------------------------------------------

const FX_COLUMNS = 24; // a beat
const FX_PAST = 4 * FX_COLUMNS; // four beats are remembered; the longest echo is two
/** The times a DJ picks from, in beats (the engine's, mixing-core's FX_TIMES): a quarter, a half, three quarters, one and two. */
export const FX_TIMES = FX.times;
/** The three effects, in the engine's order (its `effect` control: 0, 1, 2). */
export const FX_EFFECTS = ["echo", "reverb", "flanger"];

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
