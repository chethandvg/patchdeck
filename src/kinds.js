// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The kinds of module that make or change sound in their own way (levels 6 and 7; not in app 0.1,
// which has levels 1 and 2: they still move by the made-up signal until they get their sound): pads, drum machine, synth,
// looper and effects. Each is taught to the rig once, here; its element only shows it and sets its
// controls. (Deck, EQ, filter, channel, crossfader and master are in rig.js. Recorder, visuals and
// controller only watch, so they need no kind.)
//
// What an element may use on its module's state, besides `controls`, `out` and `lit`:
//   pads    shots.sounds[i].level and .f (each pad's light), hit(index, strength)
//   drums   shots.sounds[row].level, steps[row][step] (true or false), step (the play column, -1 at rest), load(pattern)
//   synth   notes (Map: note number -> { level, f, held }), press(note), lift(note); controls.demo plays a phrase
//   looper  layers[i] (the three bands around the loop), at (0 to 1 around the ring), record(), undo(), clear()
//   fx      wet (what the effect adds, per band), sweep (where the flanger's comb is, 0 to 1)

import { BANDS, BAND_NAMES, axis, bandOf } from "@chethandvg/design-system/core.js";
import { Shots } from "./signal.js";
import { bands, define, send } from "./rig.js";

/** A control from 0 to 1 as a time in seconds, from very short to two seconds, finer at the short end. */
export const timeOf = (v) => 0.005 + v * v * 2;

// --- pads ----------------------------------------------------------------------------------------

/** Sixteen sounds: the first eight are what a phone shows. `decay` is seconds. */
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

define("pads", {
  controls: { level: 0.8, bank: 0, mode: "samples" },
  setup(module) {
    module.shots = new Shots(PAD_SOUNDS);
    module.hit = (index, strength = 1) => module.on && module.shots.hit(index, strength);
  },
  process(module, _input, seconds) {
    module.shots.step(seconds);
    send(module, module.shots.bands, () => (module.on ? module.controls.level : 0));
  },
});

// --- drum machine --------------------------------------------------------------------------------

export const DRUM_STEPS = 16;
export const DRUM_ROWS = [
  { name: "Kick", hz: 60, decay: 0.22 },
  { name: "Snare", hz: 1800, decay: 0.16 },
  { name: "Hat", hz: 9000, decay: 0.06 },
  { name: "Clap", hz: 1200, decay: 0.14 },
];
// Four ready patterns, one line a row (Kick, Snare, Hat, Clap), one mark a sixteenth.
export const DRUM_PATTERNS = [
  ["x...x...x...x...", "....x.......x...", "..x...x...x...x.", "................"],
  ["x..x..x...x..x..", "....x.......x...", "x.x.x.x.x.x.x.x.", "............x..."],
  ["x.....x.x.......", "....x.......x..x", "..x...x...x.x.x.", "....x.......x..."],
  ["x...x...x...x...", "....x..x....x...", "xxxxxxxxxxxxxxxx", "....x.......x.x."],
].map((rows) => rows.map((row) => [...row].map((mark) => mark === "x")));

define("drums", {
  controls: { level: 0.8, swing: 0, pattern: 0, fill: false, mutes: [false, false, false, false] },
  setup(module) {
    module.shots = new Shots(DRUM_ROWS);
    module.step = -1;
    module.load = (pattern) => {
      module.controls.pattern = pattern;
      module.steps = structuredClone(DRUM_PATTERNS[pattern]);
    };
    module.load(0);
  },
  process(module, _input, seconds, rig) {
    const { level, swing, fill, mutes } = module.controls;
    const place = rig.beat * 4; // in sixteenths
    let step = Math.floor(place) % DRUM_STEPS;
    // Swing: every second sixteenth comes late, by up to a third of a step.
    if (step % 2 === 1 && place % 1 < swing / 3) step -= 1;
    if (module.on && step !== module.step) {
      DRUM_ROWS.forEach((_row, row) => {
        const plays = module.steps[row][step] || (fill && row === 1); // Fill: a snare on every step while held
        if (plays && !mutes[row]) module.shots.hit(row, step % 4 === 0 ? 1 : 0.8);
      });
    }
    module.step = module.on ? step : -1;
    module.shots.step(seconds);
    send(module, module.shots.bands, () => (module.on ? level : 0));
  },
});

// --- synth ---------------------------------------------------------------------------------------

/** The frequency of a note number (69 is the A at 440 Hz). */
export const hzOfNote = (note) => 440 * 2 ** ((note - 69) / 12);

// How much of a wave's sound lies well above its note (a sine has none).
const BRIGHT = { sine: 0, triangle: 0.2, square: 0.5, saw: 0.6 };
// A short phrase in A minor, one place an eighth; 0 is a rest. Played while `controls.demo` is on.
const PHRASE = [57, 0, 60, 64, 0, 67, 64, 60];

define("synth", {
  controls: { level: 0.8, wave: "saw", cutoff: 0.7, edge: 0.2, attack: 0.1, decay: 0.35, sustain: 0.6, release: 0.4, octave: 0, demo: false },
  setup(module) {
    module.notes = new Map();
    module.press = (note) => {
      const hz = hzOfNote(note + 12 * module.controls.octave);
      if (module.on) module.notes.set(note, { hz, f: axis(hz), level: 0, age: 0, held: true });
    };
    module.lift = (note) => {
      const sounding = module.notes.get(note);
      if (sounding) sounding.held = false;
    };
  },
  process(module, _input, seconds, rig) {
    const c = module.controls;
    if (c.demo) {
      const place = Math.floor(rig.beat * 2);
      if (place !== module.place) {
        module.lift(module.played);
        module.played = PHRASE[place % PHRASE.length];
        if (module.played) module.press(module.played);
        module.place = place;
      }
    }
    const sum = (module.sum ??= bands());
    for (const band of BAND_NAMES) sum[band] = 0;
    const attack = timeOf(c.attack);
    for (const [note, sounding] of module.notes) {
      sounding.age += seconds;
      if (!sounding.held) sounding.level *= Math.exp(-seconds / timeOf(c.release));
      else if (sounding.age < attack) sounding.level = sounding.age / attack;
      else sounding.level = c.sustain + (1 - c.sustain) * Math.exp(-(sounding.age - attack) / timeOf(c.decay));
      if (!sounding.held && sounding.level < 0.002) module.notes.delete(note);
      sum[bandOf(sounding.hz)] += sounding.level;
      // A brighter wave also sounds well above its note; Cutoff decides how much of that passes.
      const above = bandOf(sounding.hz * 8);
      if (above !== bandOf(sounding.hz)) sum[above] += sounding.level * BRIGHT[c.wave] * c.cutoff;
    }
    send(module, sum, () => (module.on ? c.level : 0));
  },
});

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
export const FX_TIMES = [0.25, 0.5, 1, 2]; // in beats

define("fx", {
  through: true, // switched off, the sound passes unchanged
  controls: { effect: "echo", amount: 0.4, time: 0.5, engaged: true },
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
    const turn = (rig.beat / (time * 4)) % 1;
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
      const kept = dry + (effect === "echo" && active ? wet * 0.6 : 0);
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
