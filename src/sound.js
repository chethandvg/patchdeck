// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The sound half of the rig (DJ build plan, 5.2). The rig stays the single truth; the engine
// (web-audio-kit) mirrors it through the message format:
//   - each kind's sound half below says which engine blocks it is made of, in signal order, and what
//     every control and the power switch become (`values`);
//   - a "change" of the rig (a level, a module added or removed, a power switch) is followed in the
//     order that makes no click (#reconcile), each step landing before the next is sent: what leaves is
//     silenced (a deck or a player) or passes its input (switched off); what comes is made switched off,
//     so it passes its input exactly (a deck or a player is silent); then every cable moves in one batch,
//     so every reader hears the same sound before and after it; only then does what came switch on, with
//     the engine's glide, and what left goes;
//   - a "set" of a control sends only the values that differ from what the engine already holds;
//   - the engine's readings fill module.out, as the made-up signal did, so lights, meters and cables
//     do not change when real sound arrives; a deck's place in its track comes from them too, and a
//     kind's other readings (the master's level and limiter, the channel's pre-fader light and clip)
//     from its half's `read`;
//   - a module whose kind sums more than two inputs (the master takes the effects and the
//     three players), and each side of a crossfader that takes more than one deck (four decks: A and C
//     on its left), get gain blocks in front that sum them two by two (`mix`, sumsOf). Each such gain is
//     named by its module and what it sums, so a change of the inputs keeps the gains that still sum the
//     same sounds. Every such gain is alike (it passes the sum of its two inputs), so one that is no longer
//     wanted sums again for a new one, its cables moved in the same batch as all the others: a change holds
//     no more of them than the larger of the two desks (blocksAtPeak), and sums whose groups change (a
//     crossfader taken out: both its sides go into the effects unit's sum) are heard the same throughout;
//   - where a change makes more blocks of a kind than the engine has free (a desk that places other sounds, opened over
//     one that places as many), a new one takes the very block of one that leaves, in the frame the cables move: until
//     then it passes its input, from then on it is a new block. So any desk this device holds can follow any other;
//   - the desk's clock (the engine's output block: `tempo` and `beat`) follows the deck that leads (one
//     that plays with a beat grid, not synced first): the pads' snap and the drum machine's steps keep
//     time with the music. While that deck repeats (its loop, or a loop roll of the pads) the clock takes
//     only its tempo and counts on. With no such deck it runs on at its last tempo;
//   - the players' events (a pad's hit, a cue jump or a loop roll of the pads, a synth note) are messages
//     of their own (hit, cueJump, roll, note); the pads and the drum machine get the built-in sounds as
//     they are made, and a person's own sound for a pad of the second bank (loadSound);
//   - the looper's actions (record, overdub, undo, clear) are messages of their own too (loop); its room
//     (four layers of the settings table's loopSeconds) is made on the audio thread as it is added;
//   - a live input's module (the microphone, the outside input) holds an input block, which plays what its port is fed
//     (inputs.js opens and closes it; portOf says which port). The microphone's voice joins the music in a talk-over: the
//     music is that block's input a, so the chain's first blocks stand beside the flow, not in it (`takes`);
//   - the Space module has no block in the flow of its own: each sound it places gets one block (`place`) between the sound
//     and whoever takes it. Where a module takes several placed sounds, their blocks stand in one chain, each with the one
//     before it (at first, the sum of the sounds that are not placed) on input b, so they share one field and one pair of
//     ears, and need no gain that sums them (sumsOf). What only listens (the looper) takes a sound before its place.

import { BAND_NAMES, BEATS_PER_BAR, clamp, follow, gainOf, peakOf } from "@chethandvg/design-system/core.js";
import { CONTROLS, KINDS as BLOCK_KINDS } from "@chethandvg/web-audio-kit/table.js";
import { Rig as Blocks } from "@chethandvg/web-audio-kit/rig.js";
import { ROUTES, engineLimits, heardAt, loopBars, loopRoom, resample, tooLateToCue } from "./device.js";
import { stepSounds } from "./instrument.js";
import { stopWanting, want } from "./instruments.js";
import { DELAYS_KEPT, DRUM_ROWS, FX_EFFECTS, PADS, PAD_SOUNDS, WAVE_NAMES, dipDb, followLoop, paint, stepNotes, talks, timeOf } from "./kinds.js";
import { heardLight, heardOf, lightOfLevel, widen } from "./levels.js";
import { OVERVIEW_PER_SECOND, overview } from "./overview.js";
import { CUTS, filterControl } from "./response.js";
import { bands, deckRate, inputsOf, kindOf, leaderOf, matchGain, matchRate, phaseShift, tempoBpm, tempoOf, wrapLoop } from "./rig.js";
import { COLUMNS_PER_BEAT } from "./signal.js";
import { degreesOf, placeName, spotOf } from "./space.js";
import { joined, says, t } from "./text.js";
import { bpmNumber, sayBpm, sayLength } from "./units.js";
import { because } from "./why.js";

/**
 * @typedef {import("./rig.js").Module} Module
 * @typedef {import("./rig.js").Rig} AppRig
 * @typedef {import("@chethandvg/web-audio-kit/host.js").Engine} Engine
 * @typedef {import("@chethandvg/web-audio-kit/host.js").Reading} Reading
 * @typedef {[number | "out", string, number]} Value [index of the block in the chain, or "out" for the engine's output (block 0: the headphones), control, value]
 * @typedef {object} Half The sound half of a kind.
 * @property {string[]} chain Engine kinds, in signal order; the first takes the module's inputs, the last is heard.
 * @property {number} [takes] The place in the chain of the block that takes the module's inputs, where that is not the first: the
 *   blocks before it are a source of their own, which it takes on input b (the microphone's voice, into its talk-over).
 * @property {boolean} [sides] The inputs are spec.left (input a) and spec.right (input b), as a crossfader's.
 * @property {(module: Module) => Value[]} values Every control's value in the engine, for the module as it is now.
 * @property {(module: any, readings: Reading[], seconds: number, sound: Sound) => void} [read] The kind's other readings, from those of its blocks.
 */

/** A light of a level (lightOfLevel) from an RMS level, with the slow fall of every light. @param {number} now @param {number} rms @param {number} seconds */
const lamp = (now, rms, seconds) => follow(now, lightOfLevel(rms), seconds);

/**
 * A live input's own light, number and Clip sign (module.voice), from its input block's reading times its Level: what
 * comes in, also while Talk or Hear is off, so that a person sees it before anyone hears it.
 * @param {any} m @param {Reading} r @param {number} seconds
 */
function inputLight(m, r, seconds) {
  const gain = gainOf(m.controls.level);
  const v = m.voice;
  const now = { low: lightOfLevel(r.low * gain), mid: lightOfLevel(r.mid * gain), high: lightOfLevel(r.high * gain) };
  for (const band of BAND_NAMES) v.lit[band] = follow(v.lit[band], now[band], seconds);
  widen(v, now, seconds);
  v.rms = r.rms * gain;
  v.clip = r.peak * gain > 1;
}

/** The share of its ceiling a limiter keeps to under a highest level, a place of the master's Level fader (Rig.most), less what sounds beside the desk has of it (Rig.beside). @param {{ most?: number, aside?: number }} master */
const ceilingOf = ({ most = 1, aside = 0 }) => clamp(Math.min(1, gainOf(most)) - aside, CONTROLS.ceiling.min, 1);

/**
 * Keeps that sound `key` of a player ("pads|3") begins to be heard at `at`, on the context's clock. On an output that is far behind
 * the next one is on its way before the last one is heard: each keeps its own time.
 * @param {Map<string, number[]>} hits @param {string} key @param {number} at @param {number} now
 */
function strike(hits, key, at, now) {
  const times = [...(hits.get(key) ?? []), at].sort((a, b) => a - b);
  while (times.length > 1 && times[1] <= now) times.shift();
  hits.set(key, times);
}
/** When the sound `key` heard last began, or the first one that is still on its way; undefined for none. @param {Map<string, number[]>} hits @param {string} key @param {number} now */
function struck(hits, key, now) {
  const times = hits.get(key);
  while (times && times.length > 1 && times[1] <= now) times.shift();
  return times?.[0];
}

/** @type {Record<string, Half>} */
export const HALVES = {
  // The deck: its transport and speed, Keep key, Match (the gain that brings its track to the one loudness,
  // 1 while Match is off or the loudness is not known), and its loop in frames of its track (any fraction, so
  // the loop is exact to the sample). In and out go before the switch, so a loop turned on has its ends.
  deck: {
    chain: ["deck"],
    values: (m) => {
      const loop = m.loop;
      const rate = m.deck?.track?.sampleRate ?? 0;
      const on = !!loop?.on && loop.to > loop.from && rate > 0;
      return [
        [0, "on", m.on ? 1 : 0],
        [0, "play", m.deck?.playing ? 1 : 0],
        [0, "rate", deckRate(m)],
        [0, "keep", m.controls.keep ? 1 : 0],
        [0, "gain", m.controls.match ? matchGain(m.deck?.track?.analysis) : 1],
        ...(/** @type {Value[]} */ (on ? [[0, "loop_in", loop.from * rate], [0, "loop_out", loop.to * rate]] : [])),
        [0, "loop", on ? 1 : 0],
      ];
    },
  },
  crossfader: {
    chain: ["crossfader"],
    sides: true,
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "x", clamp(m.controls.value)],
      [0, "curve", m.controls.curve === "sharp" ? 1 : 0],
    ],
  },
  // The EQ: the engine's three-band split, a gain and a cut for each band. Off, it passes the sound.
  eq: {
    chain: ["split"],
    values: (m) => [[0, "on", m.on ? 1 : 0], ...BAND_NAMES.flatMap((band) => /** @type {Value[]} */ ([[0, band, gainOf(m.controls[band])], [0, `kill_${band}`, m.controls[CUTS[band]] ? 1 : 0]]))],
  },
  // The filter: the engine's DJ filter. Off, it passes the sound.
  filter: {
    chain: ["filter"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "filter", filterControl(m.controls.filter)],
      [0, "edge", clamp(m.controls.edge)],
    ],
  },
  // The channel: Gain, then Level, two gain blocks; between them the light of the Gain knob and the
  // Clip sign are read. Switched off, the channel is silent (its Level goes to 0) and sends nothing to
  // the headphones. With the headphones (spec.phones) its Cue key sends the sound after Gain (after the EQ and
  // the filter, before the Level fader) to the engine's cue mix.
  channel: {
    chain: ["gain", "gain"],
    values: (m) => [
      [0, "gain", gainOf(m.controls.gain)],
      [0, "cue", m.spec.phones && m.on && m.controls.cue ? 1 : 0],
      [1, "gain", m.on ? clamp(m.controls.level) : 0],
    ],
    read(m, [pre, after], seconds) {
      // the Gain slider's slot is a light longer than 80 px: the calm light of a cable (levels.js, widen)
      m.preLight ??= { wide: bands(), wideIn: bands() };
      widen(m.preLight, { low: lightOfLevel(pre.low), mid: lightOfLevel(pre.mid), high: lightOfLevel(pre.high) }, seconds);
      m.pre = m.preLight.wide;
      m.clip = pre.peak > 1; // over full scale after Gain, at any time since the last frame
      m.rms = after.rms;
    },
  },
  // The players. Each is one block of the engine; off, it is silent. The pads' snap holds only in Samples mode
  // (Cues and Loop roll snap the deck's jumps themselves).
  pads: {
    chain: ["pads"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      [0, "snap", m.controls.mode === "samples" ? +m.controls.snap : 0],
    ],
    read(m, _r, seconds, sound) {
      // each sound's light: its own measured level (its envelope, kept when it was loaded) from the frame it began to sound
      const now = sound.ctx.currentTime;
      for (let n = 0; n < m.lights.length; n += 1) {
        const hit = struck(sound.hits, `${m.id}|${n}`, now);
        const env = hit && sound.envelopes.get(`${m.id}|${n}`);
        const at = env && hit !== undefined ? Math.floor((now - hit) * ENVELOPE_RATE) : -1;
        m.lights[n] = lamp(m.lights[n], m.on && env && at >= 0 && at < env.length ? env[at] * m.controls.level : 0, seconds);
      }
    },
  },
  // The drum machine runs while it is on and its Play key is down; stopped, its block is off (silent).
  drums: {
    chain: ["drums"],
    values: (m) => [
      [0, "on", m.on && m.controls.play ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      ...DRUM_ROWS.map((_row, r) => /** @type {Value} */ ([0, `steps_${r + 1}`, m.controls.steps[r]])),
      [0, "swing", clamp(m.controls.swing)],
      [0, "mute", m.controls.mutes.reduce((mask, on, r) => (on ? mask | (1 << r) : mask), 0)],
      [0, "fill", m.controls.fill ? 1 : 0],
    ],
    read(m, [r], seconds, sound) {
      const now = sound.ctx.currentTime;
      const step = m.on && m.controls.play ? r.position : -1;
      // a row's light rises as a step of it plays and falls as its sound does (its envelope)
      if (step >= 0 && step !== m.step) {
        DRUM_ROWS.forEach((_row, row) => {
          if ((((m.controls.steps[row] >> step) & 1) === 1 || (m.controls.fill && row === 1)) && !m.controls.mutes[row]) strike(sound.hits, `${m.id}|${row}`, now + (sound.lateMs ?? 0) / 1000, now);
        });
      }
      m.step = step;
      DRUM_ROWS.forEach((_row, row) => {
        const hit = struck(sound.hits, `${m.id}|${row}`, now);
        const env = sound.envelopes.get(`${m.id}|${row}`);
        const at = env && hit !== undefined ? Math.floor((now - hit) * ENVELOPE_RATE) : -1;
        m.rowLights[row] = lamp(m.rowLights[row], m.on && env && at >= 0 && at < env.length ? env[at] * m.controls.level : 0, seconds);
      });
    },
  },
  synth: {
    chain: ["synth"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      [0, "wave", Math.max(0, WAVE_NAMES.indexOf(m.controls.wave))],
      [0, "filter", clamp(m.controls.cutoff) - 1], // Cutoff at its top passes the sound; down to a low-pass at 20 Hz
      [0, "edge", clamp(m.controls.edge)],
      [0, "attack", timeOf(m.controls.attack)],
      [0, "decay", timeOf(m.controls.decay)],
      [0, "sustain", clamp(m.controls.sustain)],
      [0, "release", timeOf(m.controls.release)],
    ],
    read(m, [r], seconds, sound) {
      // switched off, the engine's synth is silent and its voices stop: every held key is let go
      if (!m.on) for (const [key, n] of m.notes) if (n.held) m.lift(key);
      stepNotes(m, seconds); // each key's light, by the envelope's law
      // the newest note began to sound on frame r.position: the time from its key's press to the speaker
      if (r.position > (m.started ?? 0)) {
        m.started = r.position;
        if (m.pressedAt != null) {
          m.delayMs = heardAt(sound.ctx, sound.contextTime(r.position), sound.row) - m.pressedAt;
          m.delays = [...(m.delays ?? []), m.delayMs].slice(-DELAYS_KEPT);
        }
        m.pressedAt = null;
      }
    },
  },
  // The instrument: one block that holds the pack of the sound chosen (instruments.js, want: a choice that `values` cannot
  // say, so push starts it). While a new pack is handed over the block is off (web-audio-kit's chooseInstrument). Its
  // attack, release and ring are the pack's own.
  instrument: {
    chain: ["instrument"],
    values: (/** @type {any} */ m) => [
      [0, "on", m.on && !m.handing ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      [0, "snap", Number(m.controls.snap)],
      [0, "bend", m.bend],
    ],
    read(m, [r], seconds) {
      if (!m.on) m.silence(); // switched off, its voices stop
      stepSounds(m, seconds);
      // the engine's own word on whether a note sounds (the recorder keeps a recorded instrument's credit by it)
      m.sounds = m.on && r.state > 0;
    },
  },
  // The looper: the engine's looper block, its level and Play; off it is silent (its loop keeps its place). Its reading's
  // place is the first frame of the turn it is in, or of the take that waits, and its state the layers it keeps: `read`
  // takes the page's layers from them (kinds.js, followLoop) and paints the layer that records.
  looper: {
    chain: ["looper"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "level", clamp(m.controls.level)],
      [0, "play", m.controls.playing ? 1 : 0],
    ],
    read(m, [r], _seconds, sound) {
      const sr = sound.ctx.sampleRate;
      m.fits = loopBars(m.room ?? 0, sound.deskBpm, sr);
      const pos = r.position;
      // (a reading from before the last action landed tells nothing of it)
      if (r.frame > m.grace) {
        const lost = followLoop(m, pos, r.frame, r.state, sound.deskBpm);
        if (lost) sound.onsay?.(says(m.n > 1 ? t("kit.module.named", { name: t("looper.name"), which: m.n }) : t("looper.name"), lost));
      }
      const now = sound.now();
      m.wait = pos > r.frame ? Math.max(0, (pos - now) / sr) : 0; // a take waits for its bar or turn
      const frames = (m.bars * 4 * 60 * sr) / (m.loopBpm || sound.deskBpm);
      m.at = m.turnAt >= 0 && frames > 0 ? (((now - m.turnAt) / frames) % 1 + 1) % 1 : 0;
      if (m.on && sound.rig) paint(m, sound.rig.sum(m.inputs, (m.heard ??= bands())), m.inputs.map((/** @type {string} */ id) => sound.rig?.get(id)));
    },
  },
  // A gain that sums two inputs, in front of a module whose kind takes more than two, or of a crossfader's side
  // that takes more than one (sumsOf, #want).
  mix: {
    chain: ["gain"],
    values: () => [[0, "gain", 1]],
  },
  // The effects unit: the engine's fx block, its time in beats of the desk's tempo (the output's bpm,
  // which step sends). Switched off it passes the sound; On (engaged) brings the effect in, and taken
  // out an echo's repeats or a reverb's tail ring out. Its reading of place is where the flanger's comb is.
  fx: {
    chain: ["fx"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [0, "effect", Math.max(0, FX_EFFECTS.indexOf(m.controls.effect))],
      [0, "beats", Number(m.controls.time)],
      [0, "amount", clamp(m.controls.amount)],
      [0, "engage", m.controls.engaged ? 1 : 0],
    ],
    read(m, [r]) {
      m.sweep = r.position;
    },
  },
  // Switched off, the master is silent (its gain goes to 0); the engine's own "off" would pass the sound.
  // The headphones are the engine output's: with the headphones (spec.phones) the Cue to Master blend, the
  // Phones level and the route (Split: the master in mono on the left, the headphones on the right).
  // Without them the main output is the master in stereo, and the headphones' channels (3 and 4, for a
  // four-channel output or a second device) carry the master.
  // A highest level (Rig.most) is held by the limiters too, the headphones' own as well: what boosts the sound before the
  // master never gets past it.
  master: {
    chain: ["gain", "limiter"],
    values: (m) => [
      [0, "gain", m.on ? gainOf(m.controls.level) : 0],
      [1, "on", m.controls.limit ? 1 : 0],
      [1, "ceiling", ceilingOf(m)],
      ["out", "ceiling", ceilingOf(m)],
      ["out", "route", m.spec.phones ? (ROUTES[/** @type {keyof typeof ROUTES} */ (m.controls.route)] ?? 0) : 0],
      ["out", "blend", m.spec.phones ? clamp(m.controls.cueMix) : 1],
      ["out", "phones", m.spec.phones ? gainOf(m.controls.phones) : 1],
    ],
    read(m, [before, after], seconds) {
      m.rms = after.rms;
      // the left and right meters: each channel's level, lit and falling as every level light does
      m.lr ??= [0, 0];
      m.lr = [after.left, after.right].map((v, i) => follow(m.lr[i], lightOfLevel(v), seconds));
      // The limiter is at work when what leaves it is more than half a decibel under what reaches it.
      m.limiting = m.controls.limit && m.rms < before.rms * 0.944;
    },
  },
  // The microphone: its input block, a gain (its Level while the voice goes out, else nothing) and the talk-over, which takes
  // the music on input a and that voice on b. Switched off, the input is silent and the talk-over passes the music exactly.
  mic: {
    chain: ["input", "gain", "talkover"],
    takes: 2,
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [1, "gain", talks(m) ? gainOf(m.controls.level) : 0],
      [2, "on", m.on ? 1 : 0],
      [2, "talk", talks(m) ? 1 : 0],
      [2, "depth", dipDb(m.controls.depth)],
      [2, "fall", Number(m.controls.fall)],
    ],
    read(m, [live, , over], seconds) {
      inputLight(m, live, seconds);
      m.dip = over.position;
    },
  },
  // The outside input: its input block and a gain (its Level while Hear is on, else nothing). A source, as a deck is.
  line: {
    chain: ["input", "gain"],
    values: (m) => [
      [0, "on", m.on ? 1 : 0],
      [1, "gain", m.on && m.controls.hear ? gainOf(m.controls.level) : 0],
    ],
    read: (m, [live], seconds) => inputLight(m, live, seconds),
  },
  // The Space module: what the whole desk is heard on and Turn, both the engine output's, and where each sound it places is
  // now, from the reading of that sound's own block: on an output that is far behind, where it was as the sound heard now was made.
  space: {
    chain: [],
    values: (m) => [
      ["out", "ears", m.controls.ears === "phones" ? 1 : 0],
      ["out", "turn", degreesOf(m.controls.turn)],
    ],
    read(m, _r, _seconds, sound) {
      sound.rig?.sum(m.inputs, m.out);
      for (const band of BAND_NAMES) m.out[band] = Math.min(1, m.out[band]);
      for (const input of m.inputs) {
        const name = placeName(input);
        const block = sound.made.get(`${m.id}~${name}`)?.blocks[0];
        const r = block === undefined ? null : sound.engine.reading(block);
        if (!r) continue;
        if (sound.lateMs === null) m.past.delete(name);
        else if (!m.past.has(name)) m.past.set(name, []);
        const at = sound.lateMs === null ? [r.position, r.state] : heardOf(m.past.get(name), [r.position, r.state], sound.lateMs, performance.now());
        if (at) m.now.set(name, at);
      }
    },
  },
  // One sound the Space places (placesOf): the engine's space block. Off, it passes its sound and what is there already.
  place: {
    chain: ["space"],
    values: (m) => [[0, "on", m.on ? 1 : 0], ...Object.entries(m.controls).map(([control, value]) => /** @type {Value} */ ([0, control, value]))],
  },
};

HALVES.tab = HALVES.line; // another tab's sound is an outside input to the engine

/** No sound is placed. @type {ReadonlyMap<string, string>} */
const NONE = new Map();
/**
 * The sounds a desk's Space module places, each with the name its block goes by ("space~atA": by the letter, so a strip that
 * changes keeps it).
 * @param {Iterable<{ id: string, type: string, in?: string | string[] }>} specs
 * @returns {ReadonlyMap<string, string>}
 */
const placedOn = (specs) => {
  const space = [...specs].find((m) => m.type === "space");
  return space ? new Map(inputsOf(space).map((id) => [id, `${space.id}~${placeName(id)}`])) : NONE;
};
/** The blocks of a Space module, each as a module of its own here: on as the Space is, its controls the engine's. @param {any} space @returns {Module[]} */
const placesOf = (space) => space.inputs.map((/** @type {string} */ id) => {
  const name = placeName(id);
  return /** @type {unknown} */ ({ id: `${space.id}~${name}`, type: "place", on: space.on, controls: spotOf(space.controls[name]), inputs: [id], spec: { id, type: "place" } });
});

/** Whether a kind passes its input when it is off: the block that takes its inputs does. One that does not (a deck, a player, the looper, an outside input) is silent. @param {Half} half */
const passes = (half) => !half.chain.length || BLOCK_KINDS[half.chain[half.takes ?? 0]].offIsDry;

/** A deck with no track. */
export const NO_TRACK = Object.freeze({ id: "", title: t("deck.notrack"), loaded: false, bpm: 60, t0: 0, from: 0, beats: 1, bars: 1, columns: 0, seconds: 0, sampleRate: 48000, low: new Float32Array(0), mid: new Float32Array(0), high: new Float32Array(0), grid: false, analysed: false, analysis: null, tempo: null, keyInfo: null });

/**
 * The columns of a track's waveform from an analysis's band peaks: `columns` spread evenly from `t0`
 * to `seconds` (seconds of the track; before its start there is no sound). Each is the largest peak of
 * its stretch, lit by the one rule of levels.js: a peak is taken as the RMS of a sine of that peak
 * (peak / √2), so a slot means the same loudness as a meter's light.
 * @param {import("./analysis.js").Analysis} analysis
 * @param {number} t0
 * @param {number} seconds
 * @param {number} columns
 */
function columnsOf({ peaks, pps }, t0, seconds, columns) {
  const n = Math.floor(peaks.length / 3);
  /** @type {Record<string, any>} */
  const points = { columns: n };
  /** @type {Record<string, Float32Array>} */
  const out = {};
  BAND_NAMES.forEach((band, b) => {
    const lit = (points[band] = new Float32Array(n));
    for (let i = 0; i < n; i += 1) lit[i] = lightOfLevel(peaks[3 * i + b] * Math.SQRT1_2);
    out[band] = new Float32Array(columns);
  });
  const span = (seconds - t0) / columns;
  for (let j = 0; j < columns; j += 1) {
    const [from, to] = [(t0 + j * span) * pps, (t0 + (j + 1) * span) * pps];
    for (const band of BAND_NAMES) out[band][j] = peakOf(points, band, from, to);
  }
  return out;
}

/**
 * The track a deck plays, shows and places by. With an analysis that found a tempo, its beats are those
 * of the beat grid: beat 0 is a bar start at or before the start of the track (t0 seconds, 0 or less),
 * so the bar marks fall on the grid's bars (the first beat found is taken as a bar start until the
 * person sets one), and the waveform is the analysis's band peaks, COLUMNS_PER_BEAT columns a beat.
 * Without a tempo, a "beat" is a second (tempo 60), and the waveform is the analysis's peaks, or the
 * engine's own overview (`view`, overview.js) while there is no analysis.
 * @param {{ id: string, title: string }} about
 * @param {{ seconds: number, sampleRate: number }} sound
 * @param {{ analysis?: import("./analysis.js").Analysis | null, view?: import("./overview.js").Overview | null }} from
 */
export function trackOf({ id, title }, { seconds, sampleRate }, { analysis, view }) {
  const grid = analysis?.tempo?.grid;
  const bpm = grid ? grid.bpm : 60;
  const per = 60 / bpm;
  const bar = BEATS_PER_BAR * per;
  const start = grid ? grid.first_beat + grid.bar_beat * per : 0; // a bar start in the track
  const t0 = start - bar * Math.ceil(start / bar);
  const beats = (seconds - t0) / per;
  const drawn = analysis?.peaks.length ? null : (analysis?.view ?? view); // its waveform as measured, else drawn from the analysis's peaks
  const columns = analysis?.peaks.length ? Math.max(1, Math.round(beats * (grid ? COLUMNS_PER_BEAT : OVERVIEW_PER_SECOND))) : (drawn?.columns ?? 0);
  const bands = analysis?.peaks.length ? columnsOf(analysis, t0, seconds, columns) : (drawn ?? NO_TRACK);
  return {
    id,
    title,
    loaded: true,
    seconds,
    sampleRate,
    bpm,
    t0,
    from: -t0 / per || 0, // never -0
    beats,
    bars: Math.max(1, Math.ceil(beats / BEATS_PER_BAR)),
    columns,
    low: bands.low,
    mid: bands.mid,
    high: bands.high,
    grid: !!grid,
    analysed: !!analysis,
    analysing: !analysis, // until its analysis arrives, or is known not to come (analysed with null)
    analysis: analysis ?? null,
    tempo: analysis?.tempo ?? null,
    key: analysis?.key?.name ?? "",
    keyInfo: analysis?.key ?? null,
  };
}

/** Values a second in a sound's envelope (its RMS level over each hundredth of a second), for its light. */
export const ENVELOPE_RATE = 100;

/**
 * A sound's envelope: its RMS level over each hundredth of a second, from its start.
 * @param {Float32Array} x Mono samples.
 * @param {number} rate
 */
export function envelopeOf(x, rate) {
  const per = Math.max(1, Math.round(rate / ENVELOPE_RATE));
  const out = new Float32Array(Math.ceil(x.length / per));
  for (let i = 0; i < out.length; i += 1) {
    let sum = 0;
    const end = Math.min(x.length, (i + 1) * per);
    for (let j = i * per; j < end; j += 1) sum += x[j] * x[j];
    out[i] = Math.sqrt(sum / per);
  }
  return out;
}

/** How far ahead (seconds) a message is sent that must land on an exact frame (the desk's clock, a roll's jumps). */
const AHEAD = 0.12;
/** The engine's codes for a wait that ran out (web-audio-kit's refusals), and the words a load says for each. @type {Readonly<Record<string, import("./text.js").TextKey>>} */
const ENGINE_WORDS = Object.freeze({ "load-late": "load.late", "engine-silent": "load.silent" });

/** The limit (web-audio-kit's Limits, device.js's engineLimits) that holds each kind of engine block. */
const LIMIT_OF = Object.freeze({ deck: "decks", tone: "tones", gain: "gains", split: "splits", crossfader: "crossfaders", limiter: "limiters", filter: "filters", fx: "fx", pads: "pads", drums: "drums", synth: "synths", looper: "loopers", input: "inputs", talkover: "talkovers", instrument: "instruments", space: "spaces" });

/**
 * How module `owner` takes the sound of `ids` through `room` inputs of its block (2; a crossfader's side, and a talk-over's music, 1): up to
 * `room` of them as they are; past that, gains in front of it sum them two by two from the first (the first two, then
 * that sum and the next, and so on), so its first input is the sum of all but the last `room - 1`. Each gain is named by
 * its owner and the sounds it sums ("master~fx:1+pads+drums"): an input added at the end keeps every gain there was,
 * and one taken out keeps those before it.
 * The sounds of `placed` are not summed by gains: each has a block of its own (`places`), which takes it on input a and what
 * is there already on input b, one after the other, from the first of the module's inputs on.
 * @param {string} owner
 * @param {string[]} ids
 * @param {number} room
 * @param {ReadonlyMap<string, string>} [placed] The names of the blocks of the sounds the Space places (placedOn).
 * @returns {{ gains: { id: string, a: string | null, b: string }[], places: { id: string, a: string, b: string | null }[], ports: (string | null)[] }}
 */
export function sumsOf(owner, ids, room, placed = NONE) {
  const plain = ids.filter((id) => !placed.has(id));
  const fold = Math.max(0, plain.length - room);
  const gains = [];
  let first = plain[0] ?? null;
  for (let k = 1; k <= fold; k += 1) {
    const id = `${owner}~${plain.slice(0, k + 1).join("+")}`;
    gains.push({ id, a: first, b: plain[k] });
    first = id;
  }
  const places = [];
  for (const a of ids) {
    const id = placed.get(a);
    if (!id) continue;
    places.push({ id, a, b: first });
    first = id;
  }
  return { gains, places, ports: [first, ...plain.slice(fold + 1)] };
}

/** The sums the block that takes a module's inputs needs (sumsOf): a crossfader's two sides, or its inputs (one port where the other is its own source's); `placed`: the sounds the Space places, which a module that only listens takes before their place. @param {{ id: string, type: string, in?: string | string[], left?: string[], right?: string[] }} spec @param {ReadonlyMap<string, string>} placed */
const sumsFor = (spec, placed) => {
  if (spec.type === "space") return []; // its blocks stand with those that take the sounds it places
  const there = kindOf(spec.type)?.listens ? NONE : placed;
  if (!HALVES[spec.type]?.sides) return [sumsOf(spec.id, inputsOf(spec), HALVES[spec.type]?.takes ? 1 : 2, there)];
  return [sumsOf(spec.id, spec.left ?? [], 1, there), sumsOf(spec.id, spec.right ?? [], 1, there)];
};

/**
 * @typedef {{ modules: { id: string, type: string, in?: string | string[], left?: string[], right?: string[] }[] }} Desk
 * @typedef {{ limit: string, source: boolean, sum: boolean, own: boolean }} BlockOf
 */

/**
 * The engine blocks of a setup, each by a name that a change keeps: a kind's chain by its module's id, kind and place in
 * the chain ("ch:A|channel|1"), a gain that sums by its own id (sumsOf); each with the limit that holds it, and whether
 * it is of a module that is silent when off, whose blocks leave first (a deck, a player), a gain that sums, or a gain of a
 * module's own source (the microphone's), which leaves last (#reconcile).
 * @param {Desk} setup
 * @returns {Map<string, BlockOf>}
 */
function blocksOf(setup) {
  /** @type {Map<string, BlockOf>} */
  const out = new Map();
  const placed = placedOn(setup.modules);
  for (const module of setup.modules) {
    const half = HALVES[module.type];
    if (!half) continue;
    half.chain.forEach((kind, k) => out.set(`${module.id}|${module.type}|${k}`, { limit: LIMIT_OF[/** @type {keyof typeof LIMIT_OF} */ (kind)], source: !passes(half), sum: false, own: k > 0 && k < (half.takes ?? 0) }));
    const sums = sumsFor(module, placed);
    for (const { id } of sums.flatMap((s) => s.gains)) out.set(id, { limit: "gains", source: false, sum: true, own: false });
    for (const { id } of sums.flatMap((s) => s.places)) out.set(id, { limit: LIMIT_OF.space, source: false, sum: false, own: false });
  }
  return out;
}

/** Blocks counted by the limit that holds each ("gains"). @param {Iterable<BlockOf>} list */
function countOf(list) {
  /** @type {Record<string, number>} */
  const need = {};
  for (const { limit } of list) need[limit] = (need[limit] ?? 0) + 1;
  return need;
}

/**
 * The engine blocks a setup's modules are made of, counted by the limit that holds each kind ("gains"): each
 * kind's chain, and the gains that sum a module's inputs past two and a crossfader's sides past one (sumsOf).
 * @param {Desk} setup
 */
export const blocksNeeded = (setup) => countOf(blocksOf(setup).values());

/**
 * The engine blocks held at once while the engine goes from desk `from` to desk `to` (#reconcile's order): the sources
 * that leave go first; every new block is made while the other blocks that leave still pass the sound, and takes the block
 * of one of these where the engine has no other free. So every block of `to`, and those of `from` that leave, are no source and
 * are more than what comes. The Add list and the Remove keys count this (free.js).
 * @param {Desk} from
 * @param {Desk} to
 */
export function blocksAtPeak(from, to) {
  const [was, will] = [blocksOf(from), blocksOf(to)];
  const leaving = [...was].filter(([name, b]) => !will.has(name) && !b.source).map(([, b]) => b);
  const need = countOf([...will.values(), ...leaving]);
  const fresh = countOf([...will].filter(([name]) => !was.has(name)).map(([, b]) => b));
  for (const [limit, n] of Object.entries(countOf(leaving.filter((b) => !b.own)))) need[limit] -= Math.min(n, fresh[limit] ?? 0);
  return need;
}

/**
 * `ids` ordered so that each comes after every other of them that reads it (`reads(reader, id)`): an order in which
 * blocks can be removed, none while another of them still reads it.
 * @param {number[]} ids
 * @param {(reader: number, id: number) => boolean} reads
 */
export function readersFirst(ids, reads) {
  const left = new Set(ids);
  const order = [];
  while (left.size) {
    const free = [...left].filter((b) => ![...left].some((r) => r !== b && reads(r, b)));
    for (const b of free.length ? free : [...left]) {
      order.push(b);
      left.delete(b);
    }
  }
  return order;
}

/** Readings to wait for after a step that changes the wiring: two whole reading periods, so its delayed messages have landed. */
const SETTLE_READINGS = 3;
const SETTLE_MS = 300;
/** How many readings align waits at most for both decks to be seen moving. */
const MOVING_READINGS = 12;

export class Sound {
  /**
   * @param {{ ctx: AudioContext, engine: Engine, wasm: { module: WebAssembly.Module }, row: import("./device.js").Settings, packs?: import("./instruments.js").Packs | null }} parts
   */
  constructor({ ctx, engine, wasm, row, packs = null }) {
    this.ctx = ctx;
    this.engine = engine;
    this.wasm = wasm;
    this.row = row;
    this.blocks = new Blocks(engine);
    /** @type {Map<string, { type: string, blocks: number[], module?: Module }>} the engine blocks of each module, in the order they were made */
    this.made = new Map();
    /** @type {AppRig | null} */
    this.rig = null;
    /** @type {Error | null} what went wrong in the last follow of the rig (null once a follow succeeds) */
    this.problem = null;
    /** @type {((err: Error) => void) | null} told when a follow of the rig fails (the page says it in words) */
    this.onproblem = null;
    /** @type {((text: string) => void) | null} words of the engine's own doing for the page to say (a take it cancelled) */
    this.onsay = null;
    /** @type {Promise<void>} */
    this.queue = Promise.resolve();
    /** @type {Promise<void> | null} a follow that has not started yet */
    this.pending = null;
    /** @type {Map<string, number[]>} when each sound of a player last began to be heard, on the context's clock, and those still on their way ("pads|3"; strike) */
    this.hits = new Map();
    /** @type {Map<string, Float32Array>} each loaded sound's envelope, for its light ("pads|3") */
    this.envelopes = new Map();
    /** @type {Map<string, { beats: number, frames: number, next: number, count: number, last: number, by: string }>} a loop roll held, by deck, and the pads that hold it */
    this.rolls = new Map();
    /** The desk's tempo as last sent to the engine, and when the clock was last lined up (page time); the deck it follows. */
    this.deskBpm = 120;
    this.lead = "";
    this.alignedAt = -Infinity;
    /** The engine frame the last lining up lands on: readings from before it still show the old place. */
    this.alignFrame = 0;
    /** The engine frame of the latest reading, and when it arrived (page time): taken as each arrives, not at the next frame of the page, which can come 100 ms later in a slow browser. */
    this.frameAt = { frame: 0, at: 0 };
    this.engine.on("r", () => {
      const out = this.engine.reading(0);
      if (out) this.frameAt = { frame: out.frame, at: performance.now() };
    });
    /** @type {Promise<void>} sounds load one after the other */
    this.loading = Promise.resolve();
    /** The recorded instruments' packs (instruments.js); the page gives its own. */
    this.packs = packs;
    /** The 16-bit samples one instrument may hold. */
    this.instrumentRoom = engineLimits(row, ctx.sampleRate).instrumentSamples;
  }

  /** @type {any} an instance of the engine's WebAssembly on the page, once asked for */
  #page = null;

  /** An instance of the engine's WebAssembly on the page: the built-in sounds and the keys' pitches. */
  get page() {
    return (this.#page ??= new WebAssembly.Instance(this.wasm.module, {}).exports);
  }

  /** @type {Set<string>} tracks whose waveform the engine is measuring after their analysis did not come */
  #measuring = new Set();

  /** A deck was paused by the change being followed: its fade lands before any block leaves. */
  #fadeFirst = false;

  /**
   * Mirrors `rig` from now on, and builds its blocks.
   * @param {AppRig} rig
   */
  attach(rig) {
    this.rig = rig;
    rig.sound = this;
    rig.addEventListener("change", (e) => {
      // a deck paused by this change (Rig.load) fades out before any block leaves
      if (/** @type {CustomEvent} */ (e).detail.paused?.length) this.#fadeFirst = true;
      this.follow();
    });
    rig.addEventListener("set", (e) => {
      const module = rig.get(/** @type {CustomEvent} */ (e).detail.id);
      if (module) this.push(module);
    });
    // A deck starts: every synced deck that plays lines its beats up again (both must play for that). An outside input that
    // is heard is told the same way (inputs.js) and has no beat: the decks stay as the person set them.
    rig.addEventListener("transport", (e) => {
      const { id, playing } = /** @type {CustomEvent} */ (e).detail;
      if (playing && rig.get(id)?.type === "deck") this.realign();
    });
    return this.follow();
  }

  /** @type {{ ms: number, calls: number } | null} the engine's running work totals at the last blockMs */
  #work = null;

  /**
   * The audio thread's mean time per block, in ms, since the last call, from the engine's running work totals
   * (Engine.work: never reset, so the counters of stats() stay the tests'). Null on the first call, when no block
   * came between, or where the engine keeps no totals.
   */
  blockMs() {
    const w = /** @type {{ work?: { ms: number, calls: number } }} */ (/** @type {unknown} */ (this.engine)).work;
    if (!w) return null;
    const last = this.#work;
    this.#work = { ms: w.ms, calls: w.calls };
    return last && w.calls > last.calls ? (w.ms - last.ms) / (w.calls - last.calls) : null;
  }

  /** How loud the person set the desk: the master's gain now (0 while it is off). What plays beside the desk, past its engine, goes down with it (delay.js). */
  get level() {
    const master = [...(this.rig?.modules.values() ?? [])].find((m) => m.type === "master");
    return master ? (master.on ? gainOf(master.controls.level) : 0) : 1;
  }

  /** The output's delay in ms when it is too late to cue by ear (device.js), else null. */
  get lateMs() {
    return tooLateToCue(this.ctx, this.row);
  }

  /**
   * Brings the engine in line with the rig. Calls made while one waits are one call. One that fails (#reconcile: the
   * engine has no room for the change) leaves the engine whole, says so (`problem`, onproblem), and the next follow
   * starts from what the engine holds.
   */
  follow() {
    if (!this.pending) {
      const run = this.queue.then(async () => {
        this.pending = null;
        await this.#reconcile();
        this.problem = null;
      });
      this.pending = this.queue = run.catch((err) => {
        this.problem = err;
        console.error(err);
        this.onproblem?.(err);
      });
    }
    return this.pending;
  }

  /** Resolves once two whole reading periods have passed (or SETTLE_MS, if the sound is stopped). */
  /**
   * The readings of `blocks` (of one frame) once each has moved since the reading before; null when one has not after
   * MOVING_READINGS readings (a deck that is not running).
   * @param {number[]} blocks
   * @returns {Promise<Reading[] | null>}
   */
  #moving(blocks) {
    return new Promise((resolve) => {
      let [before, n] = [blocks.map((b) => this.engine.reading(b)?.position), 0];
      const off = this.engine.on("r", () => {
        const now = blocks.map((b) => this.engine.reading(b));
        if (now.every((r, i) => r && r.position !== before[i])) return off(), resolve(/** @type {Reading[]} */ (now));
        before = now.map((r) => r?.position);
        if (++n >= MOVING_READINGS) off(), resolve(null);
      });
    });
  }

  settle() {
    return new Promise((resolve) => {
      let n = 0;
      const done = () => {
        clearTimeout(timer);
        off();
        resolve(undefined);
      };
      const timer = setTimeout(done, SETTLE_MS);
      const off = this.engine.on("r", () => ++n >= SETTLE_READINGS && done());
    });
  }

  /**
   * What the rig wants: each module with a sound half, its two inputs (module ids), and the master. Inputs past what
   * its first block takes come through gains that sum them (sumsOf), each a module of its own here, just before it.
   */
  #want() {
    const rig = /** @type {AppRig} */ (this.rig);
    /** @type {Map<string, { module: Module, half: Half, a: string | null, b: string | null }>} */
    const want = new Map();
    const all = [...rig.modules.values()];
    const placed = placedOn(all.map((m) => m.spec));
    const places = new Map(all.filter((m) => m.type === "space").flatMap(placesOf).map((m) => [m.id, m]));
    for (const module of all) {
      const half = HALVES[module.type];
      if (!half) continue;
      const sums = sumsFor({ ...module.spec, in: module.inputs }, placed);
      for (const { id, a, b } of sums.flatMap((s) => s.gains)) want.set(id, { module: /** @type {Module} */ (/** @type {unknown} */ ({ id, type: "mix", on: true, controls: {}, inputs: [a, b], spec: { id, type: "mix" } })), half: HALVES.mix, a, b });
      for (const { id, a, b } of sums.flatMap((s) => s.places)) want.set(id, { module: /** @type {Module} */ (places.get(id)), half: HALVES.place, a, b });
      const [a, b] = half.sides ? sums.map((s) => s.ports[0]) : (sums[0]?.ports ?? []);
      want.set(module.id, { module, half, a: a ?? null, b: b ?? null });
    }
    const master = all.find((m) => m.type === "master")?.id ?? null;
    return { want, master };
  }

  /**
   * The engine block that carries the sound of module `id` (its last), through a kind that has no sound half yet (the
   * other lanes' modules) to what flows into it; -1 for none.
   * @param {string | null} id
   */
  #heard(id) {
    for (let hops = 0; id && hops < 32; hops += 1) {
      const made = this.made.get(id);
      if (made) return made.blocks.at(-1) ?? -1;
      // one that is silent when off (a deck, a player, the looper) carries nothing before its blocks are made: a
      // looper not made yet does not pass what it would record
      const half = HALVES[this.rig?.get(id)?.type ?? ""];
      if (half && !passes(half)) return -1;
      id = this.rig?.get(id)?.inputs[0] ?? null;
    }
    return -1;
  }

  /**
   * Which of the new modules are made only as the others leave, since the engine has not the free blocks for them: each then
   * takes a block of `leaving`. The blocks of the sources that leave first count as free, and a gain that sums again needs none
   * (blocksAtPeak counts the same). Throws, before anything changes, where these are too few as well.
   * @param {[string, { half: Half }][]} fresh
   * @param {number} spare The gains that summed and are not wanted any more.
   * @param {[string, { blocks: number[] }][]} sounds The sources that leave.
   * @param {number[]} leaving The other blocks that leave and may serve again.
   * @returns {Set<string>}
   */
  #late(fresh, spare, sounds, leaving) {
    const { blocks } = this.blocks;
    const freed = new Set(sounds.flatMap(([, made]) => made.blocks));
    const free = (/** @type {string} */ kind) => blocks.filter((b, id) => b.kind === kind && (!b.present || freed.has(id))).length;
    /** @type {Record<string, number>} */
    const need = {};
    const late = new Set();
    let again = spare;
    for (const [id, { half }] of fresh) {
      if (half === HALVES.mix && again > 0) {
        again -= 1;
        continue;
      }
      for (const kind of half.chain) need[kind] = (need[kind] ?? 0) + 1;
      if (half.chain.some((kind) => need[kind] > free(kind))) late.add(id);
    }
    for (const [kind, n] of Object.entries(need)) {
      const all = free(kind) + leaving.filter((id) => blocks[id].kind === kind).length;
      if (n > all) throw new Error(`no room for the change: it needs ${n} more ${kind} blocks, and the engine on this device has ${all} free`);
    }
    return late;
  }

  async #reconcile() {
    if (!this.rig) return;
    if (this.#fadeFirst) {
      this.#fadeFirst = false;
      await this.settle();
    }
    const { want, master } = this.#want();
    const blocks = this.blocks;
    const gone = [...this.made].reverse().filter(([id, made]) => want.get(id)?.module.type !== made.type);
    const sounds = gone.filter(([, made]) => !passes(HALVES[made.type]));
    const others = gone.filter((g) => !sounds.includes(g));
    // the gains that summed and are gone: each sums again for a new one (they are all alike), moved in the batch of 3
    const spare = others.filter(([, made]) => made.type === "mix");
    const fresh = [...want].filter(([id, w]) => this.made.get(id)?.type !== w.module.type);
    // the blocks one of those may take: all that pass their input after one glide (the gains that sum again are taken first; a
    // module's own gain, the microphone's, stays longer: step 3)
    const mixes = fresh.filter(([, w]) => w.half === HALVES.mix).length;
    const usable = others.filter((g) => !spare.slice(0, mixes).includes(g)).flatMap(([, made]) => made.blocks.filter((_block, k) => k === 0 || k >= (HALVES[made.type].takes ?? 0)));
    const late = this.#late(fresh, spare.length, sounds, usable);
    // 1. A module that is gone and is silent when off (a deck, a player, the looper) fades to silence and leaves
    //    first, so that what it fed carries silence (a crossfader switched off passes both its sides in full, and deck
    //    B was heard at full while a level went down to 1), and its blocks are free for what comes. Its source goes
    //    first: the gain of an outside input that is not heard would pass it in full as it is switched off.
    for (const [id, made] of sounds) {
      if (made.type === "instrument" && made.module) stopWanting(made.module); // a sound still on its way to it stops
      for (const block of made.blocks) await this.#drop(block);
      this.made.delete(id);
    }
    // 2. What is new, made switched off and read by nothing yet: off, a block passes its input exactly (a deck or a
    //    player is silent), so it changes nothing heard when the cables of 3 put it into the flow. A new gain that sums
    //    takes the block of one that summed and is gone, where there is one.
    /** @type {Set<{ blocks: number[] }>} */
    const again = new Set();
    /** @type {[Half, { blocks: number[] }, Value[]][]} */
    const born = [];
    for (const [id, w] of fresh) {
      if (late.has(id)) continue;
      const reuse = w.half === HALVES.mix ? spare.shift() : undefined;
      if (reuse) {
        if (this.made.get(reuse[0]) === reuse[1]) this.made.delete(reuse[0]);
        this.made.set(id, reuse[1]);
        again.add(reuse[1]);
        continue;
      }
      const values = w.half.values(w.module);
      const made = { type: w.module.type, module: w.module, blocks: /** @type {number[]} */ ([]) };
      w.half.chain.forEach((kind, k) => {
        const controls = Object.fromEntries(values.filter(([i]) => i === k).map(([, control, value]) => [control, value]));
        const before = k ? made.blocks[k - 1] : -1;
        made.blocks.push(blocks.add(kind, { ...(k === w.half.takes ? { b: before } : { a: before }), controls: { ...controls, on: 0 } }));
      });
      this.made.set(id, made);
      born.push([w.half, made, values]);
      if (w.module.type === "pads" || w.module.type === "drums") this.#kit(w.module);
      if (w.module.type === "looper") this.#makeRoom(w.module, made.blocks[0]);
    }
    // 3. The rest is one batch, timed in the engine's own frames, so it lands in this order whatever the page's timing
    //    (a browser that hands the page its readings in bursts, so that a wait for readings ends at once):
    //    - frame 0: every block of the other modules that are gone switches off, in one go: each passes what reaches it,
    //      so after one glide the whole chain passes its input and no module is heard half gone (a channel's Level
    //      gone before its Gain swelled the sound); a gain that sums passes the sum of its inputs as it is, and the
    //      microphone's own gain stays until its input is silent, or a voice that does not go out would pass it;
    //    - one glide later: every cable as the rig wants it, each port that changes cleared and then set in the same
    //      frame (no loop can form on the way). What leaves and what comes both pass their input now, so each reader
    //      hears the same sounds before and after, however the sums are grouped (a crossfader taken out: the sums of
    //      its two sides go into the effects unit's). What came switches on as the rig has it (an effect glides from
    //      its input to its sound, a deck or a player from silence), and a gain that summed and sums nothing now
    //      switches off;
    //    - two glides later: what left leaves, each after the blocks that left and read it (a crossfader made before
    //      the strips put in front of it reads them): nothing else reads it now.
    //    A new module the engine had no block for (`late`) comes in the frame of the cables: every port that still reads the
    //    block it takes is cleared there, that block goes, and it is made again, new, passing its input as the others did.
    const g = this.engine.glideFrames;
    /** @type {Set<number>} the blocks the late ones are made of, and those of them that leave for it */
    const taken = new Set();
    /** @type {number[]} */
    const claimed = [];
    /** @type {{ frame: number, block: number, control: string, value: number }[]} */
    const comes = [];
    for (const [id, w] of fresh) {
      if (!late.has(id)) continue;
      const values = w.half.values(w.module);
      const made = { type: w.module.type, module: w.module, blocks: /** @type {number[]} */ ([]) };
      w.half.chain.forEach((kind, k) => {
        let block = blocks.blocks.findIndex((b, n) => b.kind === kind && !b.present && !taken.has(n));
        if (block < 0) claimed.push((block = /** @type {number} */ (usable.find((n) => blocks.blocks[n].kind === kind && !taken.has(n)))));
        taken.add(block);
        const send = (/** @type {string} */ control, /** @type {number} */ value) => comes.push({ frame: g, block, control, value });
        send("present", 1);
        if (k) send(k === w.half.takes ? "in_b" : "in_a", made.blocks[k - 1]);
        for (const [i, control, value] of values) if (i === k && control !== "on") send(control, value);
        made.blocks.push(block);
      });
      this.made.set(id, made);
      born.push([w.half, made, values]);
    }
    const leaving = others.filter(([, made]) => !again.has(made));
    /** @type {{ frame: number, block: number, control: string, value: number }[]} */
    const batch = others
      .flatMap(([, made]) => made.blocks.filter((block, k) => (made.type === "mix" ? claimed.includes(block) : k === 0 || k >= (HALVES[made.type].takes ?? 0))))
      .filter((block) => blocks.value(block, "on") !== 0)
      .map((block) => ({ frame: 0, block, control: "on", value: 0 }));
    /** @type {[number, "in_a" | "in_b", number][]} */
    const wires = [[0, "in_a", this.#heard(master)], [0, "in_b", -1]];
    for (const [id, w] of want) {
      const { takes = 0 } = w.half;
      const first = this.made.get(id)?.blocks[takes];
      if (first === undefined || BLOCK_KINDS[w.half.chain[takes]].source) continue;
      wires.push([first, "in_a", this.#heard(w.a)]);
      if (!takes) wires.push([first, "in_b", this.#heard(w.b)]); // else the block's own source is there
    }
    // what a port reads as the cables move: nothing, where its block or the one it read is made anew there
    const reads = (/** @type {number} */ block, /** @type {"in_a" | "in_b"} */ port) => (taken.has(block) || claimed.includes(blocks.value(block, port)) ? -1 : blocks.value(block, port));
    const moved = wires.filter(([block, port, source]) => reads(block, port) !== source);
    batch.push(...moved.filter(([block]) => !taken.has(block)).map(([block, control]) => ({ frame: g, block, control, value: -1 })));
    batch.push(...claimed.flatMap((block) => blocks.readers(block)).map(([block, control]) => ({ frame: g, block, control, value: -1 })), ...claimed.map((block) => ({ frame: g, block, control: "present", value: 0 })), ...comes);
    batch.push(...moved.filter(([, , source]) => source >= 0).map(([block, control, value]) => ({ frame: g, block, control, value })));
    batch.push(...born.flatMap(([, made, values]) => made.blocks.map((block, k) => ({ frame: g, block, control: "on", value: values.find(([i, c]) => i === k && c === "on")?.[2] ?? 1 }))).filter((m) => m.value !== 0 || taken.has(m.block)));
    const out = readersFirst(leaving.flatMap(([, made]) => made.blocks).filter((block) => !claimed.includes(block)), (r, b) => blocks.value(r, "in_a") === b || blocks.value(r, "in_b") === b);
    batch.push(...out.filter((block) => blocks.value(block, "on") !== 0 && !batch.some((m) => m.block === block && m.control === "on")).map((block) => ({ frame: g, block, control: "on", value: 0 })));
    batch.push(...out.map((block) => ({ frame: 2 * g, block, control: "present", value: 0 })));
    if (batch.length) {
      blocks.commit(batch);
      await this.settle();
    }
    for (const [id, made] of leaving) if (this.made.get(id) === made) this.made.delete(id);
    // 4. Every control and power switch as the rig has them.
    for (const { module } of want.values()) this.push(module);
  }

  /**
   * Removes one block without a click; if its readers cannot take what it passes, they are cut
   * from it once it has faded out.
   * @param {number} block
   */
  async #drop(block) {
    try {
      this.blocks.remove(block);
    } catch {
      this.blocks.switch(block, false);
      await this.settle();
      this.blocks.commit(this.blocks.readers(block).map(([r, port]) => ({ frame: 0, block: r, control: port, value: -1 })));
      this.blocks.remove(block);
    }
    await this.settle();
  }

  /**
   * Sends the values of a module's controls that differ from what the engine holds, in one batch: at once, or
   * with a jump that lands on engine frame `at` (a deck's loop left with a snapped cue jump). Such a jump begins
   * two glides before its frame (seek), so the batch lands there too, before the jump switches the place: a
   * loop still on then would bring the new place back into it.
   * @param {Module} module
   * @param {number} [at]
   */
  push(module, at) {
    const made = this.made.get(module.id);
    const half = HALVES[module.type];
    if (!made || !half || made.blocks.length !== half.chain.length) return;
    if (module.deck instanceof TrackDeck) module.deck.rate = deckRate(module);
    if (module.type === "instrument") want(module, this);
    if (module.type === "space") for (const place of placesOf(module)) this.push(place);
    const batch = half
      .values(module)
      .map(([k, control, value]) => ({ frame: 0, block: k === "out" ? 0 : made.blocks[k], control, value }))
      .filter((m) => this.blocks.value(m.block, m.control) !== m.value);
    if (!batch.length) return;
    if (at === undefined) this.blocks.commit(batch);
    else this.blocks.commit(batch, { at: Math.max(0, at - 2 * this.engine.glideFrames) });
  }

  /**
   * Jumps a deck to a place in its track. A playing deck lands on `at` with that place at full level (the
   * engine fades out and switches in the two glides before; one sent later lands two glides after it arrives).
   * @param {Module} module
   * @param {number} frames The place in track frames.
   * @param {number} [at] The engine frame it lands on; left out, at once.
   */
  seek(module, frames, at) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined) return;
    const m = { frame: 0, block, control: "seek", value: Math.max(0, Math.round(frames)) };
    if (at === undefined) {
      this.blocks.commit([m]);
      return;
    }
    this.engine.send({ ...m, frame: at }); // on an exact frame (a snapped cue jump)
    this.#holdDesk(at);
  }

  /**
   * Until a jump sent for `at` has landed (on its frame, or two glides after it arrives when sent late), the
   * deck's readings still show its old place, which may be a loop that repeats: the desk counts on and lines
   * up with the deck only after the jump.
   * @param {number} [at] The engine frame the jump lands on; left out, sent now.
   */
  #holdDesk(at) {
    this.alignFrame = Math.max(this.alignFrame, (at ?? this.now() + AHEAD * this.ctx.sampleRate) + this.engine.glideFrames);
  }

  /**
   * Moves a deck's place by `frames` track frames, counted from where it is when the message lands
   * (the engine's `shift`), so the move is exact however long the message takes.
   * @param {Module} module
   * @param {number} frames
   * @param {number} [at] The engine frame it lands on; left out, at once.
   */
  shift(module, frames, at) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined || !frames) return;
    const m = { frame: 0, block, control: "shift", value: frames };
    if (at === undefined) this.blocks.commit([m]);
    else this.engine.send({ ...m, frame: at }); // on an exact frame (a loop roll's jump)
  }

  /**
   * Once a frame, before the modules read: every deck takes its place from the readings, and a synced
   * deck holds the tempo of the deck it follows (whose Tempo fader may have moved).
   * @param {number} seconds
   */
  step(seconds) {
    for (const [id, made] of this.made) {
      const module = this.rig?.get(id);
      const deck = module?.deck;
      if (!(deck instanceof TrackDeck)) continue;
      deck.follow(this.engine.reading(made.blocks[0]), seconds);
      if (module?.controls.sync) this.#hold(module);
    }
    const out = this.engine.reading(0);
    if (!out || !this.rig) return;
    this.#desk(out);
    this.#rolls();
    this.rig.bpm = this.deskBpm;
    this.rig.beat = out.position + ((performance.now() - this.frameAt.at) / 1000) * (this.deskBpm / 60);
  }

  /**
   * The context time (seconds) of engine frame `frame`: the engine counts its frames from its own first block,
   * and its readings say which context frame that was (origin); where they cannot, it is told from the
   * context's clock now against the engine's frame now.
   * @param {number} frame
   */
  contextTime(frame) {
    return (frame + this.#origin()) / this.ctx.sampleRate;
  }

  /**
   * The engine frame at context time `t` (seconds): the inverse of contextTime.
   * @param {number} t
   */
  frameOfTime(t) {
    return t * this.ctx.sampleRate - this.#origin();
  }

  /** The context's frame of engine frame 0 (the readings say it; else the context's clock now against the engine's frame now). */
  #origin() {
    return /** @type {any} */ (this.engine).origin ?? this.ctx.currentTime * this.ctx.sampleRate - this.now();
  }

  /** The engine frame now, as the page can tell: the latest reading's, moved on by the time since it arrived. */
  now() {
    // while the context is not running (suspended, interrupted) the engine's frames stand still
    if (this.ctx.state && this.ctx.state !== "running") return this.frameAt.frame;
    return this.frameAt.frame + ((performance.now() - this.frameAt.at) / 1000) * this.ctx.sampleRate;
  }

  /**
   * The engine frame of the desk's next beat on a grid of `grid` beats, at least AHEAD seconds from now, so
   * that a message sent for it lands on it (a page cannot know the engine's frame closer than that).
   * @param {number} grid
   */
  nextBeatFrame(grid) {
    return this.beatFrameAfter(grid, this.now() + AHEAD * this.ctx.sampleRate);
  }

  /**
   * The engine frame of the desk's first beat on a grid of `grid` beats at or after frame `from`, by the
   * clock's latest reading (the engine's own rule: the first frame at or after the beat's time).
   * @param {number} grid
   * @param {number} from
   */
  beatFrameAfter(grid, from) {
    return this.engine.reading(0) ? this.beatFrame(Math.ceil(this.beatOfFrame(from) / grid - 1e-9) * grid) : Math.round(from);
  }

  /** The desk's place in beats at engine frame `frame`, by the clock's latest reading (0 before the first). @param {number} frame */
  beatOfFrame(frame) {
    const out = this.engine.reading(0);
    return out ? out.position + ((frame - out.frame) * this.deskBpm) / (60 * this.ctx.sampleRate) : 0;
  }

  /** The engine frame a beat of the desk falls on (the engine's own rule: the first frame at or after its time); now, before the clock's first reading. @param {number} beat */
  beatFrame(beat) {
    const out = this.engine.reading(0);
    return out ? Math.ceil(out.frame + ((beat - out.position) * 60 * this.ctx.sampleRate) / this.deskBpm - 1e-6) : Math.round(this.now());
  }

  /**
   * The desk's clock follows the deck that leads: one that plays and has a beat grid, not synced first. Its
   * tempo is the deck's (its track's tempo times its speed) and its beats are the deck's, so that beat 0 of
   * the desk is a bar start of the track and the drum machine's pattern starts on its bars. The two places
   * are compared in one reading (the same frame); when they differ, or the tempo changed, both are sent for
   * a frame AHEAD seconds on. They land on it; should a busy page send them after it has passed, the engine
   * counts the place on from that frame, so it is still right. While the deck it follows repeats, the desk takes
   * only its tempo and counts on: so the drum machine and the pads' snap never lose the beat. A loop roll (its place
   * goes back and forth) ends with the deck back where the music would have been (unroll); a deck loop ends with
   * the deck where the loop left it, and the desk then lines up with it again, once (a loop of whole beats from a
   * beat moves the desk by whole beats, so the steps stay on the beat).
   * @param {Reading} out The output's reading: the desk's place.
   */
  #desk(out) {
    const decks = [...(this.rig?.modules.values() ?? [])].filter((m) => m.type === "deck" && m.on && m.deck instanceof TrackDeck && m.deck.playing && m.deck.track.grid);
    const lead = decks.find((m) => !m.controls.sync) ?? decks[0];
    const block = lead && this.made.get(lead.id)?.blocks[0];
    const r = block !== undefined ? this.engine.reading(block) : null;
    this.lead = lead?.spec.deck ?? "";
    if (!lead || !r || r.frame !== out.frame || out.frame <= this.alignFrame || performance.now() - this.alignedAt < 250) return;
    const rate = deckRate(lead);
    const bpm = clamp(lead.deck.track.bpm * rate, 20, 300);
    const beat = lead.deck.beatAt(r.position);
    const loop = lead.loop;
    const repeats = this.rolls.has(lead.id) || (!!loop?.on && loop.to > loop.from);
    if (bpm === this.deskBpm && (repeats || Math.abs(beat - out.position) < 0.005)) return;
    const sr = this.ctx.sampleRate;
    const at = Math.round(Math.max(r.frame, this.now()) + AHEAD * sr);
    const there = lead.deck.beatAt(r.position + (at - r.frame) * rate * (lead.deck.track.sampleRate / sr));
    const tempo = { frame: at, block: 0, control: "tempo", value: bpm };
    this.engine.send(repeats ? [tempo] : [tempo, { frame: at, block: 0, control: "beat", value: there }]);
    this.deskBpm = bpm;
    this.alignedAt = performance.now();
    this.alignFrame = at;
  }

  /** The letter of the deck the desk's clock follows now, or "" (it runs on at its own tempo). */
  leadName() {
    return this.lead ?? "";
  }

  /**
   * A new looper's room: each of its layers holds the take of a loop of the settings table's loopSeconds, made on the
   * audio thread one layer a block. Once the answer comes (module.ready) the module knows the room it got (module.room):
   * less (module.short) where the device ran short of memory, and the lengths that fit follow from it.
   * @param {any} module
   * @param {number} block
   */
  async #makeRoom(module, block) {
    Object.assign(module, { ready: false, room: null, short: false });
    const frames = loopRoom(this.row, this.ctx.sampleRate);
    let got = 0;
    try {
      got = await this.engine.room(block, frames);
    } catch (err) {
      this.problem = /** @type {Error} */ (err);
    }
    if (this.made.get(module.id)?.blocks[0] === block) Object.assign(module, { ready: true, room: got, short: got < frames, fits: loopBars(got, this.deskBpm, this.ctx.sampleRate) });
  }

  /**
   * A looper's action, sent at once: `record` (value: its length in bars, from the desk's next bar), `overdub` (the next
   * turn), `undo` or `clear` (value 1). Its rules are kinds.js's loopAction, which is the engine's.
   * @param {Module} module
   * @param {"record" | "overdub" | "undo" | "clear"} action
   * @param {number} value
   */
  loop(module, action, value) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block !== undefined) this.engine.send({ block, control: action, value });
  }

  /**
   * The engine's port of a live input's module (web-audio-kit's Engine.input takes it): its input block's number among the
   * engine's input blocks; -1 while it has none.
   * @param {Module} module
   */
  portOf(module) {
    const block = this.made.get(module.id)?.blocks[0];
    return block === undefined ? -1 : this.engine.layout.slice(0, block).filter((kind) => kind === "input").length;
  }

  /** The built-in sounds, into new pads (sounds 1 to 16) or a new drum machine (its four rows), one after the other. @param {Module} module */
  #kit(module) {
    const count = module.type === "pads" ? PADS : DRUM_ROWS.length;
    for (let n = 0; n < count; n += 1) {
      const frames = this.page.eng_kit(n, this.ctx.sampleRate);
      const gain = module.type === "pads" ? 10 ** ((PAD_SOUNDS[n].db ?? 0) / 20) : 1;
      const x = new Float32Array(this.page.memory.buffer, this.page.eng_made_ptr(), frames).map((v) => v * gain);
      this.envelopes.set(`${module.id}|${n}`, envelopeOf(x, this.ctx.sampleRate));
      this.#loadSound(module, n, { sampleRate: this.ctx.sampleRate, channels: [x] });
    }
  }

  /**
   * Loads a sound into sound `n` of a player's block, after those already on their way. The engine refuses
   * a sound while it plays: then it is tried again after a short wait, a few times.
   * @param {Module} module
   * @param {number} n
   * @param {{ sampleRate: number, channels: Float32Array[] }} sound At the engine's rate.
   */
  #loadSound(module, n, sound) {
    const run = this.loading.then(async () => {
      for (let tries = 0; tries < 20; tries += 1) {
        const block = this.made.get(module.id)?.blocks[0];
        if (block === undefined) return false;
        const done = await this.engine.load(block, sound, { sound: n });
        if (done.ok) return true;
        await new Promise((r) => setTimeout(r, 150));
      }
      return false;
    });
    this.loading = run.then(() => {}, () => {});
    return run;
  }

  /**
   * A person's own sound for sound `n` (16 to 31: the second bank) of the pads: at the engine's rate (an
   * OfflineAudioContext converts it, where it is at another), at most the settings table's soundSeconds of
   * it, the last 5 ms faded out so that a cut sound does not end with a click. Resolves with whether the
   * engine took it, and its seconds.
   * @param {Module} module
   * @param {number} n
   * @param {{ sampleRate: number, channels: Float32Array[] }} decoded
   */
  async loadSound(module, n, decoded) {
    const rate = this.ctx.sampleRate;
    const sound = decoded.sampleRate === rate ? decoded : await resample(decoded, rate);
    const most = Math.round(this.row.soundSeconds * rate);
    const channels = sound.channels.slice(0, 2).map((c) => c.slice(0, most));
    const fade = Math.min(channels[0].length, Math.round(rate * 0.005));
    for (const c of channels) for (let i = 0; i < fade; i += 1) c[c.length - 1 - i] *= i / fade;
    const mono = channels.length > 1 ? channels[0].map((v, i) => 0.5 * (v + channels[1][i])) : channels[0];
    this.envelopes.set(`${module.id}|${n}`, envelopeOf(mono, rate));
    const ok = await this.#loadSound(module, n, { sampleRate: rate, channels });
    return { ok, seconds: channels[0].length / rate, cut: sound.channels[0].length > most };
  }

  /**
   * A pad's hit: sound `n` of the pads, at once or on the desk's next snapped beat (the engine snaps it); with Snap off
   * and `at`, on that engine frame; so too with `written`, whatever Snap says (a written note that is played again). Its light
   * starts when it sounds.
   * @param {Module} module
   * @param {number} n
   * @param {number} [at]
   * @param {boolean} [written]
   */
  hit(module, n, at, written = false) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined) return;
    const snap = written ? 0 : +module.controls.snap;
    const now = this.now();
    const frame = snap > 0 ? undefined : at;
    const hit = [{ block, control: "hit", value: n }];
    this.engine.send((written ? this.#unsnapped(module, block, hit) : hit).map((m) => (frame === undefined ? m : { ...m, frame })));
    const wait = Math.max(0, (snap > 0 ? this.beatFrameAfter(snap, now) : (frame ?? now)) - now);
    const time = this.ctx.currentTime;
    strike(this.hits, `${module.id}|${n}`, time + wait / this.ctx.sampleRate + (this.lateMs ?? 0) / 1000, time);
  }

  /**
   * Cues mode: a deck's cue point `i`, as the deck's own cue pad (mark): an empty one takes the place the music
   * is at; a set one takes the music there (leaving a loop it lies outside), on the desk's next snapped beat
   * (`snap` beats; 0 at once).
   * @param {Module} deck
   * @param {number} i
   * @param {number} snap
   */
  cueJump(/** @type {any} */ deck, i, snap) {
    const d = deck.deck;
    return deck.mark(i, snap > 0 && d instanceof TrackDeck && d.playing ? this.nextBeatFrame(snap) : undefined);
  }

  /**
   * Loop roll: from the deck's next beat on a grid of `beats`, the last `beats` of it repeat while the pad is
   * held (each repeat is an exact move of the place back, sent for its frame ahead of time); let go, the
   * deck goes on where it would have been (the moves are taken back in one). Returns what to say, or "".
   * @param {Module} deck
   * @param {number} beats
   * @param {Module} pads The pads whose pad holds it: the roll ends with them (switched off, out of Loop roll, gone).
   */
  roll(deck, beats, pads) {
    const d = deck.deck;
    if (!(d instanceof TrackDeck) || !d.playing) return t("pads.roll.stopped", { deck: deck.spec.deck });
    if (!d.track.grid) return t("pads.roll.nogrid", { deck: deck.spec.deck });
    this.unroll(deck);
    const frames = ((beats * 60) / (d.track.bpm * deckRate(deck))) * this.ctx.sampleRate; // engine frames of `beats` of the deck
    const start = this.nextBeatFrame(beats);
    this.rolls.set(deck.id, { beats, frames, next: start + frames, count: 0, last: start, by: pads.id });
    this.#rolls();
    return "";
  }

  /** The pad of a loop roll is let go: the deck goes on where it would have been. @param {Module | undefined} deck */
  unroll(deck) {
    const roll = deck && this.rolls.get(deck.id);
    if (!deck || !roll) return;
    this.rolls.delete(deck.id);
    const d = deck.deck;
    const back = (roll.count * roll.beats * 60 * d.track.sampleRate) / d.track.bpm;
    // after the last jump already sent, which still lands
    const at = roll.last > this.now() ? Math.ceil(roll.last + 1) : undefined;
    if (back) this.shift(deck, back, at);
    this.#holdDesk(at); // until the deck is back, its readings still show the rolled place
  }

  /** Sends each held roll's next jumps that fall within AHEAD seconds. */
  #rolls() {
    const soon = this.now() + AHEAD * this.ctx.sampleRate;
    for (const [id, roll] of this.rolls) {
      const deck = this.rig?.get(id);
      const pads = this.rig?.get(roll.by);
      // a roll ends with its deck's playing, and with the pads (switched off, out of Loop roll, gone with the level); a deck
      // that left the desk takes its roll with it, so a deck that comes back with its name starts with none
      if (!deck?.deck?.playing || !pads?.on || pads.controls.mode !== "roll") {
        if (deck) this.unroll(deck);
        else this.rolls.delete(id);
        continue;
      }
      while (roll.next < soon) {
        const at = Math.round(roll.next);
        this.shift(deck, -(roll.beats * 60 * deck.deck.track.sampleRate) / deck.deck.track.bpm, at);
        Object.assign(roll, { count: roll.count + 1, last: at, next: roll.next + roll.frames });
      }
    }
  }

  /**
   * A note of the synth or an instrument starts, as loud as `velocity` (0 to 4, 1 a quarter of full scale), or is let go; a note is known by its
   * frequency. `frame`: the engine frame it does so on, past the module's Snap (left out: now, or as Snap says).
   * @param {Module} module
   * @param {number} hz
   * @param {boolean} on
   * @param {number} [velocity]
   * @param {number} [frame]
   * @param {number} [touch] How hard it is struck (0 to 1), where the instrument was recorded softly and hard.
   */
  note(module, hz, on, velocity = 1, frame = undefined, touch = undefined) {
    const block = this.made.get(module.id)?.blocks[0];
    if (block === undefined) return;
    const begin = [{ block, control: "velocity", value: velocity }, ...(touch === undefined ? [] : [{ block, control: "touch", value: touch }]), { block, control: "note_on", value: hz }];
    this.engine.send((on ? (frame === undefined ? begin : this.#unsnapped(module, block, begin)) : [{ block, control: "note_off", value: hz }]).map((m) => (frame === undefined ? m : { ...m, frame })));
  }

  /** Messages that start something on a frame of its own, past the module's Snap. @param {Module} module @param {number} block @param {any[]} messages */
  #unsnapped(module, block, messages) {
    const snap = Number(module.controls.snap ?? 0);
    return snap > 0 ? [{ block, control: "snap", value: 0 }, ...messages, { block, control: "snap", value: snap }] : messages;
  }

  /** How long a note started now waits for the desk's beat (its module's Snap), or for `frame`, in seconds, as the page can tell; the engine lands it on the frame. @param {Module} module @param {number} [frame] */
  waits(module, frame) {
    if (frame !== undefined) return Math.max(0, frame - this.now()) / this.ctx.sampleRate;
    const snap = module.type === "instrument" ? Number(module.controls.snap) : 0;
    const now = this.now();
    return snap > 0 ? Math.max(0, this.beatFrameAfter(snap, now + this.engine.glideFrames) - now) / this.ctx.sampleRate : 0;
  }

  /** The pitch of a key (69 is the A at 440 Hz) from pitch-math, through the engine's eng_note_hz. @param {number} key */
  noteHz(key) {
    return this.page.eng_note_hz(key);
  }

  /** Every synced deck that plays lines its beats up again: a deck started, or a beat grid changed. */
  realign() {
    for (const module of this.rig?.modules.values() ?? []) if (module.controls.sync && module.deck?.playing) this.align(module).catch(() => {});
  }

  /** @param {Module} module A synced deck. */
  #hold(module) {
    const leader = leaderOf(/** @type {AppRig} */ (this.rig), module);
    const match = leader && module.deck.track.grid ? matchRate(module.deck.track.bpm, tempoBpm(leader)) : null;
    const tempo = match && tempoOf(match.rate);
    if (match && tempo !== module.controls.tempo) this.rig?.set(module.id, "tempo", tempo);
  }

  /**
   * Sync (DESIGN.md section 8, the deck): the deck takes the tempo of the deck it follows (leaderOf),
   * from both beat grids, and holds it while Sync is on; when both play, its beats are moved onto the
   * other's. Resolves with what the deck says (says() puts its name before it); Sync stays off when it cannot work.
   * @param {Module} module
   * @returns {Promise<string>}
   */
  async sync(module) {
    const rig = /** @type {AppRig} */ (this.rig);
    const { track } = module.deck;
    const off = (/** @type {string} */ why) => (rig.set(module.id, "sync", false), why);
    if (!track.loaded) return off(t("deck.sync.notrack"));
    if (!track.grid) return off(t(track.analysed ? "deck.sync.nobeat" : track.analysing ? "deck.sync.analysing" : "deck.sync.notanalysed"));
    const leader = leaderOf(rig, module);
    if (!leader) return off(t("deck.sync.alone"));
    const letter = (/** @type {Module} */ m) => m.spec.deck ?? m.id;
    const match = matchRate(track.bpm, tempoBpm(leader));
    if (!match) return off(t("deck.sync.far", { deck: letter(leader), theirs: sayBpm(tempoBpm(leader)), ours: bpmNumber(track.bpm) }));
    rig.set(module.id, "sync", true);
    rig.set(module.id, "tempo", tempoOf(match.rate));
    const moved = await this.align(module);
    // a tempo the person has not chosen is the analysis's reading, which can be a related tempo
    const read = [module, leader].filter((m) => !(m.deck.track.tempo?.chosen >= 0)).map(letter);
    const beats = t(moved == null ? "deck.sync.beats.later" : "deck.sync.beats.now");
    const said = t(match.times === 1 ? "deck.sync.to" : match.times === 2 ? "deck.sync.to.twice" : "deck.sync.to.half", { deck: letter(leader), bpm: sayBpm(track.bpm * match.rate), beats });
    return joined([said, read.length === 1 ? t("deck.sync.read.one", { deck: read[0] }) : read.length === 2 && t("deck.sync.read.two", { a: read[0], b: read[1] })]);
  }

  /**
   * Moves a synced deck's beats onto those of the deck it follows, once both play: their tempos match,
   * so their beats keep their distance from then on, and that distance is read from one reading of both
   * (the same frame) and taken away by an exact move of the place. Resolves with the beats moved, or
   * null when it could not be done (Sync off, a deck stopped, no reading).
   * @param {Module} module
   * @returns {Promise<number | null>}
   */
  async align(module) {
    await this.settle(); // the tempo has landed
    const leader = this.rig && leaderOf(this.rig, module);
    const able = () => leader && module.controls.sync && module.deck.playing && leader.deck.playing;
    if (!able()) return null;
    // a reading of both from after the start landed: one where both places have moved since the reading before (readings
    // that come in a heap after a stalled page can all be from before it, and their distance is off by the frames till
    // the start: a block, 2.7 ms, in a Firefox run)
    const read = await this.#moving([module, leader].map((m) => /** @type {number} */ (this.made.get(m.id)?.blocks[0])));
    const match = leader && matchRate(module.deck.track.bpm, tempoBpm(leader));
    if (!read || !match || !able()) return null;
    const [mine, theirs] = read;
    const d = phaseShift(module.deck.beatAt(mine.position), leader.deck.beatAt(theirs.position), match.times, module.deck.track.from);
    module.deck.shift(d);
    return d;
  }

  /**
   * An analysis arrived, or the person chose another reading of its tempo: every deck that holds that
   * track takes its beat grid and waveform, and stays where it is in the music; synced decks line their
   * beats up again. With null, the analysis will not come (it failed, its track left the list, it does
   * not fit this device, or this browser cannot analyse): the decks stop waiting for it and say so, and
   * a deck that holds the track with no waveform (it was loaded while the analysis was coming, so the
   * engine measured none) gets the engine's, from the track decoded once more by `again`: only now, so
   * that a track is not held twice while its analysis runs.
   * @param {string} id
   * @param {import("./analysis.js").Analysis | null} analysis
   * @param {() => Promise<{ sampleRate: number, channels: Float32Array[] }>} [again]
   */
  async analysed(id, analysis, again) {
    let moved = false;
    for (const deck of this.#holding(id)) {
      if (!analysis) {
        if (deck.track.analysing) deck.track = { ...deck.track, analysing: false };
      } else if (deck.track.analysis !== analysis) {
        deck.regrid(trackOf(deck.track, deck.track, { analysis }));
        moved = true;
      }
    }
    if (moved) this.realign();
    const bare = () => this.#holding(id).filter((deck) => !deck.track.analysis && !deck.track.columns);
    if (analysis || !again || this.#measuring.has(id) || !bare().length) return;
    this.#measuring.add(id); // once, however many ways the news comes
    try {
      const view = await overview(this.wasm.module, await again());
      for (const deck of bare()) deck.regrid({ ...trackOf(deck.track, deck.track, { analysis: null, view }), analysing: false });
    } finally {
      this.#measuring.delete(id);
    }
  }

  /** The decks that hold track `id` now. @param {string} id @returns {TrackDeck[]} */
  #holding(id) {
    return [...(this.rig?.modules.values() ?? [])].map((m) => m.deck).filter((deck) => deck instanceof TrackDeck && deck.track.loaded && deck.track.id === id);
  }

  /**
   * Writes what leaves a module now into module.out, from the engine's readings of its last block,
   * and the kind's other readings (its half's `read`: the master's and the channel's `rms`, the
   * master's `limiting` and `lr` (its left and right meters), the channel's `pre` and `clip`). Each reading's peak is the largest since
   * the last frame, so that a clip between two frames is never missed, and its bands are their levels over every reading since the last
   * frame, so that a slow page's lights see all of the sound and not only the moments it draws (levels.js, widen).
   * @param {Module} module
   * @param {number} [seconds] Since the last frame.
   */
  out(module, seconds = 0) {
    const made = this.made.get(module.id);
    const r = made?.blocks.map((block) => {
      const reading = this.engine.reading(block);
      if (reading) Object.assign(reading, { peak: this.engine.peak(block) }, this.engine.mean(block));
      return reading;
    });
    const last = r?.at(-1);
    for (const band of BAND_NAMES) module.out[band] = last ? lightOfLevel(last[band]) : 0;
    heardLight(module, this.lateMs, performance.now()); // on an output that is far too late (Bluetooth) the lights wait for its sound
    if (r && (last || !r.length) && made.blocks.length === HALVES[module.type]?.chain.length) HALVES[module.type].read?.(module, r, seconds, this);
  }

  /**
   * Loads a decoded track onto a deck: the deck is paused first (the engine takes a track only while
   * the deck cannot be heard), and the track goes to the engine in paced chunks. With its analysis the
   * deck has its beat grid and waveform at once. Without one, the analysis comes later (analysed), and
   * its peaks draw the waveform; only a track whose analysis will not come (`coming` false) has the
   * engine measure the overview meanwhile, so the page does not do that work (and hold that memory)
   * twice.
   * @param {Module} module A deck.
   * @param {{ sampleRate: number, channels: Float32Array[] }} decoded
   * @param {{ id: string, title: string }} about The track's fingerprint and name.
   * @param {import("./analysis.js").Analysis | null} [analysis]
   * @param {boolean} [coming] Its analysis is on its way.
   */
  async load(module, decoded, about, analysis = null, coming = false) {
    await this.follow();
    const block = this.made.get(module.id)?.blocks[0];
    const deck = module.deck;
    if (block === undefined || !(deck instanceof TrackDeck)) throw because(t("load.nodeck", { deck: module.spec.deck ?? "" }));
    if (deck.playing) {
      deck.playing = false;
      await this.settle();
    }
    const reading = { ...NO_TRACK, id: about.id, title: about.title, loading: true };
    deck.take(reading);
    let view;
    try {
      const [sent, drawn] = await Promise.all([this.engine.load(block, decoded, { chunkSamples: this.row.chunkSamples, window: this.row.loadWindow }), analysis || coming ? null : overview(this.wasm.module, decoded)]);
      if (!sent.ok) throw because(t(sent.replaced ? "load.replaced" : "load.refused"));
      view = drawn;
    } catch (/** @type {any} */ err) {
      if (deck.track === reading) deck.take(NO_TRACK); // a track loaded onto it meanwhile stays
      throw ENGINE_WORDS[err.code] ? because(t(ENGINE_WORDS[err.code], { time: sayLength(err.values.seconds) })) : err;
    }
    const frames = decoded.channels[0].length;
    const seconds = frames / decoded.sampleRate;
    deck.take({ ...trackOf(about, { seconds, sampleRate: decoded.sampleRate }, { analysis, view }), analysing: !analysis && coming });
    return { seconds, frames };
  }
}

/**
 * A deck that plays a real track in the engine. It offers what the kit's waveform and place slider
 * and the deck element read (track, beat, playing, bpm, cue, seek, left), like the made-up Deck.
 * Its place is counted in the beats of the track's beat grid, from a bar start at or before the start
 * of the track (trackOf); without a grid the track's tempo is taken as 60, so one "beat" is one
 * second, and the place slider says minutes and seconds. The place always comes from the engine's
 * clock (its readings); between two readings it is carried on at the deck's speed.
 */
export class TrackDeck {
  #playing = false;
  #base = 0; // the place (beats) at #baseAt
  #baseAt = 0; // page time, ms
  #frame = -1; // the engine frame of the last reading taken
  #seekAt = -Infinity;
  #rate = 1;

  /** @param {Module} module @param {AppRig} rig */
  constructor(module, rig) {
    this.module = module;
    this.rig = rig;
    /** @type {any} */
    this.track = NO_TRACK;
    this.beat = 0;
    this.cue = 0;
    /** True once the track has played to its end (the deck then stops). */
    this.ended = false;
  }

  /** A beat grid: Cue and the marks go on the beat; without one they take the exact place. */
  get grid() {
    return !!this.track.grid;
  }

  /** The place in the track, in seconds. */
  get time() {
    return this.track.t0 + this.beat * this.#per;
  }

  /** The place in beats of a place in track frames (an engine reading's). @param {number} position */
  beatAt(position) {
    return (position / this.track.sampleRate - this.track.t0) / this.#per;
  }

  get playing() {
    return this.#playing;
  }

  set playing(on) {
    const go = !!on && this.track.loaded;
    if (go === this.#playing) return;
    if (go && this.beat >= this.track.beats - 0.05) this.seek(this.track.from);
    this.#rebase();
    this.#playing = go;
    this.ended = false;
    this.rig.sound?.push(this.module);
    this.rig.dispatchEvent(new CustomEvent("transport", { detail: { id: this.module.id, playing: go } }));
  }

  /** The speed: 1 is the track's own. A change keeps the place where it is. */
  get rate() {
    return this.#rate;
  }

  set rate(rate) {
    if (rate === this.#rate) return;
    this.#rebase();
    this.#rate = rate;
  }

  /** Seconds of the track per beat. */
  get #per() {
    return 60 / this.track.bpm;
  }

  get bpm() {
    return this.track.bpm * this.rate;
  }

  /** Seconds until the track ends, at the present speed. */
  get left() {
    return Math.max(0, ((this.track.beats - this.beat) * 60) / this.bpm);
  }

  get bar() {
    return Math.floor(this.beat / 4) + 1;
  }

  get progress() {
    return this.beat / this.track.beats;
  }

  /**
   * A track arrives (or NO_TRACK when it goes): the deck stops at its start with no loop and no cue points
   * (the page brings back those kept for the track, setCues), and the desk rebuilds the deck.
   * @param {any} track
   */
  take(track) {
    if (this.#playing) this.playing = false;
    this.track = track;
    this.beat = this.cue = this.#base = track.from;
    this.ended = false;
    this.module.loop = null;
    this.module.setCues?.([]);
    this.rig.sound?.push(this.module);
    this.rig.changed("track", this.module.id);
  }

  /**
   * The same track with its analysis (a beat grid, a waveform, its loudness): the deck stays where it is in the
   * music, and its cue point too; the engine takes what the analysis changes (Match's gain, which glides on a
   * deck that is heard); the desk rebuilds the deck.
   * @param {any} track
   */
  regrid(track) {
    const [time, cue] = [this.time, this.track.t0 + this.cue * this.#per];
    this.track = track;
    this.beat = this.#base = (time - track.t0) / this.#per;
    this.cue = (cue - track.t0) / this.#per;
    this.#baseAt = performance.now();
    this.rig.sound?.push(this.module);
    this.rig.changed("track", this.module.id);
  }

  /**
   * Moves the place by `beats`, exactly (the engine counts it from where it is when the message lands).
   * Like the engine, it stops at the start of the track.
   * @param {number} beats
   */
  shift(beats) {
    if (!this.track.loaded || !beats) return;
    const by = Math.max(this.track.from, this.beat + beats) - this.beat;
    this.beat += by;
    this.#base += by;
    this.#seekAt = performance.now();
    this.rig.sound?.shift(this.module, beats * this.#per * this.track.sampleRate);
  }

  /** Takes the track off the deck: it stops and is silent (its sound stays in the engine until another track is loaded). */
  unload() {
    this.take(NO_TRACK);
  }

  /**
   * Jumps to a place, in beats: at once, or on engine frame `at` (a cue jump snapped to the desk's beat).
   * @param {number} beat
   * @param {number} [at]
   */
  seek(beat, at) {
    if (!this.track.loaded) return;
    this.beat = clamp(beat, this.track.from, this.track.beats);
    this.#seekAt = performance.now() + (at === undefined || !this.rig.sound ? 0 : Math.max(0, (at - this.rig.sound.now()) / this.rig.sound.ctx.sampleRate) * 1000);
    this.#rebase();
    this.ended = false;
    this.rig.sound?.seek(this.module, this.time * this.track.sampleRate, at);
  }

  #rebase() {
    this.#base = this.beat;
    this.#baseAt = performance.now();
  }

  /**
   * Takes the place from a reading of the engine (a new one about 60 times a second) and moves
   * smoothly between readings. Just after a seek, a reading from before it is left out.
   * @param {{ frame: number, position: number } | null} r
   * @param {number} _seconds
   */
  follow(r, _seconds) {
    if (!this.track.loaded) return;
    const now = performance.now();
    const settled = now - this.#seekAt > 150;
    if (r && r.frame !== this.#frame) {
      this.#frame = r.frame;
      const at = this.beatAt(r.position);
      if (settled || Math.abs(at - this.beat) < 0.25) {
        this.#base = at;
        this.#baseAt = now;
      }
    }
    const moving = this.#playing && this.module.on;
    if (moving) this.beat = Math.min(this.track.beats, this.#base + ((now - this.#baseAt) / 1000 / this.#per) * this.rate);
    else if (settled) this.beat = this.#base;
    // between two readings a looping deck goes back at the loop's end, as the engine does
    const loop = this.module.loop;
    if (moving && loop?.on && loop.to > loop.from) this.beat = wrapLoop(this, loop, this.beat);
    if (this.#playing && this.beat >= this.track.beats) {
      this.playing = false;
      this.ended = true;
    }
  }
}
