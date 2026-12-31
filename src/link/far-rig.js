// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rig of a guest's page: the host's desk with no sound and no engine. mirror.js keeps its modules and controls as the
// host's are and sends the host what a hand does; this file gives it what a desk's elements read besides:
//   levels       each module's three bands as the host tells them ("light"), with the desk's own rise and fall on top (rig.js,
//                step, which asks `rig.far` where a desk asks its sound engine)
//   what a hand  a pad, a key or a string lights at once under the finger, as the made-up signal lights it (kinds.js, the
//   does         notes of the synth and the instrument): its sound comes from the host, on its beat
//   decks        FarDeck: the host's track by what "now" says of it (decks.js), its place counted on between two words
//   loopers      the layers "now" tells; a layer's picture is painted here from the levels while it records
//   instruments  the light of the notes played here; what sound one has is the host's word (mirror.js)

import { BAND_NAMES, clamp } from "@chethandvg/design-system/core.js";
import { stepSounds } from "../instrument.js";
import { layer, paint } from "../kinds.js";
import { Rig, bands, kindOf, wrapLoop } from "../rig.js";
import { NO_TRACK } from "../sound.js";
import { loopMs, placeAt, waveFrom } from "./decks.js";

/** Levels older than this are none (ms): the link rests. */
const LIGHT_MS = 1000;
/** What a hand just did on a deck stands this long before the host's word on that deck counts again (ms): a word that left before the hand's move arrived would undo it for a moment. */
const HAND_MS = 400;
/** Of a looper's layer, by the first letter "now" says. */
const LAYERS = /** @type {const} */ ({ w: "waiting", r: "recording", h: "heard" });

/** A deck as its element, the ring and the waveform read one (design-system, index.js: "A deck"), told by the host. */
class FarDeck {
  /** The desk leaves its close-up away: the small picture has too few slots for one (main.js, fit). */
  far = true;
  /** @type {any} */
  track = NO_TRACK;
  beat = 0;
  cue = 0;
  ended = false;
  /** Set by mirror.js: a hand took the music to a place. @type {(beat: number) => void} */
  asked = () => {};
  #playing = false;
  #rate = 1;
  /** The place at a time of this page, which step() counts on from. */
  #from = { beat: 0, at: 0 };
  /** @type {import("./decks.js").DeckSaid | null | undefined} the host's word that is not shown yet */
  #said = undefined;
  #hand = -Infinity;

  /** @param {any} module @param {import("./guest.js").Guest} guest */
  constructor(module, guest) {
    this.module = module;
    this.guest = guest;
  }

  get grid() {
    return !!this.track.grid;
  }
  get bpm() {
    return this.track.bpm * this.#rate;
  }
  get left() {
    return this.bpm > 0 ? Math.max(0, ((this.track.beats - this.beat) * 60) / this.bpm) : 0;
  }
  get bar() {
    return Math.floor(this.beat / 4) + 1;
  }
  get rate() {
    return this.#rate;
  }
  get playing() {
    return this.#playing;
  }
  set playing(on) {
    this.#from = { beat: this.beat, at: performance.now() };
    this.#playing = on && this.track.loaded;
  }

  /** A hand does something on this deck here: it shows at once. */
  hand() {
    this.#hand = performance.now();
  }

  /** To a place, in beats. @param {number} beat */
  seek(beat) {
    if (!this.track.loaded) return;
    this.hand();
    this.beat = clamp(beat, this.track.from, this.track.beats);
    this.#from = { beat: this.beat, at: performance.now() };
    this.asked(this.beat);
  }

  /** The host's word on this deck; null: it holds no track. @param {import("./decks.js").DeckSaid | null} said */
  told(said) {
    this.#said = said;
  }

  /** @param {Rig} rig */
  #show(rig) {
    const said = this.#said;
    this.#said = undefined;
    const { module } = this;
    if (!said?.track) {
      if (!this.track.loaded) return;
      Object.assign(this, { track: NO_TRACK, beat: 0, cue: 0 });
      this.#playing = false;
      Object.assign(module, { loop: null, cues: module.cues.map(() => null) });
      return rig.changed("track", module.id);
    }
    const { track: t, place } = said;
    const id = `${said.title}|${t.seconds}|${t.bpm}|${t.wave.length}`;
    const another = id !== this.track.id;
    if (another) this.track = { ...NO_TRACK, id, title: said.title, loaded: true, ...t, bars: Math.max(1, Math.ceil(t.beats / 4)), ...waveFrom(t.wave), analysed: true, tempo: { readings: [], chosen: t.chosen ? 0 : -1 }, keyInfo: t.key ? { ...t.key, confidence: t.key.sure } : null };
    this.cue = place.cue;
    this.beat = this.guest.clock.ready ? placeAt(said, this.guest.hostNow()) : place.beat;
    this.#rate = place.rate;
    this.playing = said.playing;
    module.cues = module.cues.map((/** @type {any} */ _c, /** @type {number} */ i) => ((place.cues[i] ?? -1) >= 0 ? place.cues[i] : null));
    module.loop = place.loop ? { ...place.loop, beats: place.loop.beats || null } : null;
    if (another) rig.changed("track", module.id);
  }

  /** Once a frame. @param {Rig} rig */
  step(rig) {
    const now = performance.now();
    if (this.#said !== undefined && now - this.#hand > HAND_MS) this.#show(rig);
    if (!this.#playing || !this.module.on) return void (this.#from = { beat: this.beat, at: now });
    const beat = this.#from.beat + ((now - this.#from.at) / 60000) * this.bpm;
    const { loop } = this.module;
    this.beat = Math.min(this.track.beats, loop?.on && loop.to > loop.from ? wrapLoop(this, loop, beat) : beat);
  }
}

/** @param {import("./guest.js").Guest} guest @returns {Rig} */
export function farRig(guest) {
  const rig = new Rig(undefined, { makeDeck: (module) => new FarDeck(module, guest) });
  /** @type {Record<string, number[]>} */
  let levels = {};
  let at = -Infinity;
  guest.addEventListener("light", (e) => {
    levels = /** @type {CustomEvent} */ (e).detail.bands;
    at = performance.now();
  });
  const input = bands();
  /** @type {{ decks: any, loops: any }} the host's word that is on the desk */
  const shown = { decks: null, loops: null };

  /** @param {any} module @param {import("./decks.js").LoopSaid | undefined} said */
  const looped = (module, said) => {
    if (!said) return;
    const { layers, bars, bpm } = said;
    if (shown.loops !== guest.loops) {
      module.ready = true;
      module.layers.length = Math.min(module.layers.length, layers.length);
      while (module.layers.length < layers.length) module.layers.push(layer(bars, "heard"));
      module.layers.forEach((/** @type {any} */ l, /** @type {number} */ i) => (l.state = LAYERS[/** @type {keyof typeof LAYERS} */ (layers[i])] ?? "heard"));
      Object.assign(module, { bars, loopBpm: bpm || null });
    }
    if (!bars || !bpm) return void Object.assign(module, { at: 0, wait: 0 });
    const turns = (guest.hostNow() - said.turn) / loopMs({ bars, bpm });
    module.at = turns < 0 ? 0 : turns % 1;
    module.wait = layers.includes("w") ? (((turns < 0 ? 0 : 1) - (turns < 0 ? turns : module.at)) * loopMs({ bars, bpm })) / 1000 : 0;
    if (module.on) paint(module, rig.sum(module.inputs, input));
  };

  rig.far = (module, seconds) => {
    const m = /** @type {any} */ (module);
    if (m.type === "deck") {
      if (shown.decks !== guest.decks) m.deck.told(guest.decks.find((d) => d.module === m.id) ?? null);
      m.deck.step(rig);
    } else if (m.type === "looper") looped(m, guest.loops.find((l) => l.module === m.id));
    else if (m.type === "instrument") stepSounds(m, seconds);
    else kindOf(m.type)?.process?.(m, rig.sum(m.inputs, input), seconds, rig); // what its face shows of a hand and of the beat
    const said = performance.now() - at < LIGHT_MS ? levels[m.id] : undefined;
    BAND_NAMES.forEach((band, i) => (m.out[band] = said?.[i] ?? 0));
  };
  const step = rig.step.bind(rig);
  rig.step = (seconds) => {
    step(seconds);
    Object.assign(shown, { decks: guest.decks, loops: guest.loops }); // every module has read them
  };
  return rig;
}
