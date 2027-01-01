// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The instruments a desk can play (the kind "instrument", instrument.js): which there are, by web-audio-kit's ids, what
// each is called, its family in the list and the surface it is played on; and how a chosen one gets into the sound engine.
//   SOUNDS        every instrument, the thirteen made ones and the thirteen recorded ones
//   Packs         the page's one store of the recorded packs: their list (web-audio-kit's manifest, read when an instrument
//                 is first on the desk) and their files, fetched only when chosen and kept on the device from then on
//   want          a module's chosen sound is brought into its block of the engine: fetched or made while the old sound
//                 plays on, then handed over; `module.loading` says how far it is, `module.refused` why it could not be
// The recorded packs are files beside the app (vite.config.js copies them into the build where they are there). A site
// without them has the made instruments, and the module says so.

import { MADE_INSTRUMENTS, PACKS_BASE, chooseInstrument, packUrl, readManifest } from "@chethandvg/web-audio-kit/instruments.js";
import { MADE } from "@chethandvg/web-audio-kit/table.js";
import { num, t, words } from "./text.js";
import { sayLength } from "./units.js";
import { whyOf } from "./why.js";

/**
 * How each instrument is offered: its family (the group it stands in in the list) and its surface:
 *   keys     a keyboard of two octaves
 *   grid     a grid of notes, only those of the key where one is kept
 *   strings  strings to strum: `chord` a guitar's six in a chord of the key, `scale` one string a note of the key, `drone`
 *            the four of a tanpura (the fifth, twice the upper root, the root)
 *   heads    drum heads: `kit` one for each drum of the pack, `scale` a drum tuned to eight notes of the key
 * @typedef {{ family: keyof typeof FAMILY_NAMES, look: "keys" | "grid" | "strings" | "heads", tuned?: "chord" | "scale" | "drone" | "kit", count?: number, up?: boolean }} Offer
 * @type {Readonly<Record<string, Offer>>}
 */
export const SOUNDS = Object.freeze({
  "fluid-piano": { family: "keys", look: "keys" },
  "organ-synth": { family: "keys", look: "keys" },
  "harmonium-synth": { family: "keys", look: "keys" },
  "fluid-nylon-guitar": { family: "plucked", look: "strings", tuned: "chord" },
  "fluid-steel-guitar": { family: "plucked", look: "strings", tuned: "chord" },
  "pluck-synth": { family: "plucked", look: "strings", tuned: "chord" },
  "harp-synth": { family: "plucked", look: "strings", tuned: "scale", count: 15, up: true },
  "fluid-sitar": { family: "plucked", look: "strings", tuned: "scale", count: 8 },
  "sitar-synth": { family: "plucked", look: "strings", tuned: "scale", count: 8 },
  "tanpura-synth": { family: "plucked", look: "strings", tuned: "drone" },
  "fluid-violin": { family: "bowed", look: "keys" },
  "fluid-cello": { family: "bowed", look: "keys" },
  "fluid-strings": { family: "bowed", look: "keys" },
  "fluid-bass": { family: "bass", look: "keys" },
  "bass-synth": { family: "bass", look: "keys" },
  "fluid-flute": { family: "wind", look: "keys" },
  "voice-synth": { family: "wind", look: "keys" },
  "vcsl-marimba": { family: "bars", look: "grid" },
  "vcsl-vibraphone": { family: "bars", look: "grid" },
  "bars-synth": { family: "bars", look: "grid" },
  "bells-synth": { family: "bars", look: "grid" },
  "chimes-synth": { family: "bars", look: "grid" },
  "kalimba-synth": { family: "bars", look: "grid" },
  "vcsl-drum-kit": { family: "drums", look: "heads", tuned: "kit" },
  "vcsl-hand-drums": { family: "drums", look: "heads", tuned: "kit" },
  "tabla-synth": { family: "drums", look: "heads", tuned: "scale", count: 8 },
});
/** What a saved desk's `sound` may hold: none yet, or an instrument's id. */
export const SOUND_IDS = Object.freeze(["", ...Object.keys(SOUNDS)]);

/** Each instrument's name; one the engine makes says so, "(synth)". */
export const SOUND_NAMES = /** @type {Readonly<Record<string, string>>} */ (
  words({
    "fluid-piano": "instrument.sound.piano",
    "organ-synth": "instrument.sound.organ",
    "harmonium-synth": "instrument.sound.harmonium",
    "fluid-nylon-guitar": "instrument.sound.nylon",
    "fluid-steel-guitar": "instrument.sound.steel",
    "pluck-synth": "instrument.sound.pluck",
    "harp-synth": "instrument.sound.harp",
    "fluid-sitar": "instrument.sound.sitar",
    "sitar-synth": "instrument.sound.sitarlike",
    "tanpura-synth": "instrument.sound.tanpura",
    "fluid-violin": "instrument.sound.violin",
    "fluid-cello": "instrument.sound.cello",
    "fluid-strings": "instrument.sound.strings",
    "fluid-bass": "instrument.sound.bass",
    "bass-synth": "instrument.sound.bassmade",
    "fluid-flute": "instrument.sound.flute",
    "voice-synth": "instrument.sound.voice",
    "vcsl-marimba": "instrument.sound.marimba",
    "vcsl-vibraphone": "instrument.sound.vibraphone",
    "bars-synth": "instrument.sound.bars",
    "bells-synth": "instrument.sound.bells",
    "chimes-synth": "instrument.sound.chimes",
    "kalimba-synth": "instrument.sound.kalimba",
    "vcsl-drum-kit": "instrument.sound.kit",
    "vcsl-hand-drums": "instrument.sound.hands",
    "tabla-synth": "instrument.sound.tabla",
  })
);
/** The families, in the order the list shows them. */
export const FAMILY_NAMES = words({ keys: "instrument.family.keys", plucked: "instrument.family.plucked", bowed: "instrument.family.bowed", bass: "instrument.family.bass", wind: "instrument.family.wind", bars: "instrument.family.bars", drums: "instrument.family.drums" });

/** The drums of the recorded packs, by the note each is on (the drum kit's as General MIDI has them). */
export const DRUM_NAMES = /** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */ (
  Object.freeze({
    "vcsl-drum-kit": words({ 36: "drum.kick", 37: "drum.stick", 38: "drum.snare", 39: "drum.clap", 40: "drum.rimshot", 41: "drum.tom", 42: "drum.hat.closed", 44: "drum.hat.pedal", 46: "drum.hat.open", 49: "drum.cymbal", 51: "drum.ride", 53: "drum.bell" }),
    "vcsl-hand-drums": words({ 60: "drum.bongo.high", 61: "drum.bongo.low", 62: "drum.bongo.muted", 63: "drum.conga", 64: "drum.conga.muted", 65: "drum.quinto", 66: "drum.tumba", 67: "drum.darbuka.1", 68: "drum.darbuka.2", 69: "drum.darbuka.3", 70: "drum.darbuka.4", 71: "drum.darbuka.5", 72: "drum.frame.large", 73: "drum.frame.small", 74: "drum.frame.muted", 75: "drum.cajon.1", 76: "drum.cajon.2", 77: "drum.cajon.3" }),
  })
);

/**
 * By how many decibels each instrument is turned, so that all are as loud as each other under the same hand: of themselves
 * they are up to 19 dB apart. Measured, not chosen (the design folder's sound-quality/even.mjs plays each on the engine):
 * the loudest 0.4 s of its first notes and a chord, by the broadcast standard (ITU-R BS.1770), come to -17 LUFS at the
 * usual level. A kit's drums have a number each: its loudest 0.1 s comes to -12 LUFS, or its peak to -4 dBFS.
 * @type {Readonly<Record<string, number | Readonly<Record<number | "rest", number>>>>}
 */
export const EVENED = Object.freeze({
  "fluid-piano": 4,
  "organ-synth": -3.5,
  "harmonium-synth": -4,
  "fluid-nylon-guitar": 1,
  "fluid-steel-guitar": 2.5,
  "pluck-synth": -0.5,
  "harp-synth": 0.5,
  "fluid-sitar": 4.5,
  "sitar-synth": 3.5,
  "tanpura-synth": 2,
  "fluid-violin": 1.5,
  "fluid-cello": 2.5,
  "fluid-strings": 5.5,
  "fluid-bass": 4.5,
  "bass-synth": -2.5,
  "fluid-flute": -0.5,
  "voice-synth": -3.5,
  "vcsl-marimba": 1,
  "vcsl-vibraphone": 5,
  "bars-synth": 4,
  "bells-synth": -6,
  "chimes-synth": -0.5,
  "kalimba-synth": 0,
  "vcsl-drum-kit": { rest: 12, 39: 11.5, 46: 10.5, 49: 10.5, 51: 11.5 },
  "vcsl-hand-drums": { rest: 12, 65: 9.5, 67: 9.5, 72: 10, 73: 9 },
  "tabla-synth": 5,
});
/** The gain of a note of instrument `id` that makes it as loud as the others. @param {string} id @param {number} note */
export const evened = (id, note) => {
  const db = EVENED[id] ?? 0;
  return 10 ** ((typeof db === "number" ? db : (db[note] ?? db.rest)) / 20);
};

/** Whether the engine makes this instrument (else it is a recorded pack). @param {string} id */
export const isMade = (id) => MADE.some((m) => m.id === id);

/**
 * What the module keeps of the instrument it plays: web-audio-kit's own facts (its keys, `ring`, its release, the credit it
 * needs), and how long each key sounds by itself (seconds; Infinity where its sound is held by a loop), for the lights.
 * @param {import("@chethandvg/web-audio-kit/instruments.js").Instrument} instrument
 * @param {import("@chethandvg/web-audio-kit/instruments.js").PackInfo} [pack] A recorded one's own entry in the list.
 */
export function infoOf(instrument, pack) {
  const made = MADE.find((m) => m.id === instrument.id);
  const zone = (/** @type {number} */ note) => {
    const z = pack?.zones ?? [];
    for (let i = 0; i < z.length; i += 8) if (note >= z[i] && note <= z[i + 1]) return z[i + 5] >= 0 ? Infinity : (z[i + 4] - z[i + 3]) / /** @type {any} */ (pack).rate;
    return 0;
  };
  return { id: instrument.id, keys: instrument.keys, ring: instrument.ring, release: instrument.release, credit: instrument.credit, lasts: (/** @type {number} */ note) => (made ? (made.looped ? Infinity : made.seconds) : zone(note)) };
}
/** @typedef {ReturnType<typeof infoOf>} Info */

/** A made instrument's facts, known without the engine or the list (the demo desk plays it). @param {string} id */
export const madeInfo = (id) => {
  const made = MADE_INSTRUMENTS.find((i) => i.id === id);
  return made ? infoOf(made) : null;
};

/**
 * An instrument's facts on a guest's own rig (link/mirror.js), which has no engine and no packs: a made one's as above, a
 * recorded one's as the host tells them, with one time for all its keys.
 * @param {{ sound: string, keys: [number, number], ring: boolean, release: number, lasts?: number }} said
 * @returns {Info}
 */
export const infoHosted = ({ sound, keys, ring, release, lasts = Infinity }) => madeInfo(sound) ?? { id: sound, keys, ring, release, credit: "", lasts: () => lasts };

/** The device's store of chosen packs. Not one of the app's versions (sw.js, PREFIX), so an update never empties it. */
export const PACK_CACHE = "patchdeck.instruments";
/** Where the packs, their list and their credits are: beside the app once it is packed (vite.config.js puts them there), in web-audio-kit's folder while it is not. */
export const PACKS_HERE = /** @type {any} */ (import.meta).env?.PROD ? new URL("instruments/", document.baseURI) : PACKS_BASE;

/** The page's recorded packs: their list, and their files. */
export class Packs {
  /** @type {Promise<import("@chethandvg/web-audio-kit/instruments.js").Manifest> | null} */
  #list = null;
  /** The list once it is here (null before, and where this site has none). @type {import("@chethandvg/web-audio-kit/instruments.js").Manifest | null} */
  list = null;
  /** What came of asking for the list: "" not asked or on its way, "there", "none" (this site has no recorded packs) or "away" (it could not be reached). */
  state = "";
  /** What get() is still keeping. @type {Promise<unknown>} */
  #keeping = Promise.resolve();
  /** Hands an instrument to the engine (web-audio-kit's; a test may give its own). */
  choose = chooseInstrument;

  /** @param {{ base?: string | URL, get?: typeof fetch, store?: CacheStorage | null }} [options] `store`: where chosen packs are kept; null keeps none. */
  constructor({ base = PACKS_HERE, get = (...a) => fetch(...a), store = null } = {}) {
    this.base = base;
    this.fetch = get;
    this.store = store;
  }

  /** The recorded packs' list, read once; asked again after it could not be reached. */
  read() {
    return (this.#list ??= readManifest(this.base, this.fetch).then(
      (list) => ((this.state = "there"), (this.list = list)),
      (err) => {
        // a server that answers "not here" has no packs (one with a page for every address answers with no list at all); no answer, or a server in trouble, is a network that is away
        this.state = (err?.code && !(err.values?.status >= 500)) || err instanceof SyntaxError ? "none" : "away";
        if (this.state === "away") this.#list = null;
        throw err;
      },
    ));
  }

  /** A pack's file: the kept one, else from the site, and kept from then on (its address names the pack's sum, so another version is another file). @type {typeof fetch} */
  get = async (url, init) => {
    const kept = await this.store?.open(PACK_CACHE).catch(() => null);
    const hit = await kept?.match(/** @type {any} */ (url)).catch(() => undefined);
    if (hit) return hit;
    const response = await this.fetch(url, init);
    if (response.ok && kept) {
      const copy = response.clone();
      const older = String(url).split("?")[0];
      // storage that is full or not allowed keeps nothing: the instrument plays all the same
      this.#keeping = Promise.resolve()
        .then(async () => {
          await kept.put(/** @type {any} */ (url), copy);
          for (const other of await kept.keys()) if (other.url.split("?")[0] === older && other.url !== String(url)) await kept.delete(other);
        })
        .catch(() => {});
    }
    return response;
  };

  /** Lets go of a kept file that did not turn out to be the pack listed. @param {string} id */
  async forget(id) {
    const pack = this.list?.packs.find((p) => p.id === id);
    await this.#keeping;
    if (pack) await (await this.store?.open(PACK_CACHE))?.delete(packUrl(pack, this.base));
  }
}

/** A sound rate with its tenths of a kHz ("44.1 kHz"), rounded up: the least that is enough. @param {number} hz */
const khz = (hz) => t("kit.unit.khz", { v: num(Math.ceil(hz / 100) / 10) });

/** What the engine says of a pack that is whole: its file is kept. */
const ENGINE_SAYS = new Set(["instrument-rate", "instrument-too-large", "load-late", "engine-silent"]);

/** Why an instrument could not be had, in words, by web-audio-kit's codes (its refusals). @param {any} err @param {string} name @param {string} state Of the packs' list. */
export function whyNot(err, name, state) {
  const { code, values = {} } = err ?? {};
  if (code === "instrument-rate") return t("instrument.not.rate", { name, rate: khz(values.rate), lowest: khz(values.lowest) });
  if (code === "instrument-too-large") return t("instrument.not.large", { name });
  if (code === "pack-differs") return t("instrument.not.differs", { name });
  if (code === "pack-missing" || state === "none") return t("instrument.not.here", { name });
  if (code === "load-late" || code === "engine-silent") return t("instrument.not.engine", { name, time: sayLength(values.seconds) });
  if (err instanceof TypeError) return t("instrument.not.network", { name }); // what a fetch with no network gives
  return t("instrument.not.other", { name, why: whyOf(err) });
}

/**
 * Brings the sound chosen on an instrument module (`controls.sound`) into its block of the engine, once per choice. A newer
 * choice, or the module leaving the desk (stopWanting), ends one still on its way. Until the new sound is at hand the old one
 * plays on, and where it cannot be had it stays:
 *   module.loading   { step: "fetch" | "make" | "load", done } while one is on its way, else null
 *   module.handing   the block is being given its new pack: no note plays for that moment
 *   module.info      the instrument that plays (infoOf), or null
 *   module.refused   why the one chosen does not play, in words
 * @param {any} module
 * @param {import("./sound.js").Sound} sound
 */
export async function want(module, sound) {
  const id = module.controls.sound;
  const packs = sound.packs;
  const block = sound.made.get(module.id)?.blocks[0];
  if (!packs || block === undefined || module.asked === id) return;
  module.asked = id;
  module.stop?.abort();
  Object.assign(module, { stop: null, loading: null, refused: "" });
  if (!id) return void (module.silence(), Object.assign(module, { info: null, handing: false }));
  const stop = (module.stop = new AbortController());
  const name = SOUND_NAMES[id];
  let came = false; // the pack's file is here
  try {
    module.loading = { step: isMade(id) ? "make" : "fetch", done: null };
    const manifest = isMade(id) ? undefined : await packs.read();
    stop.signal.throwIfAborted();
    const result = await packs.choose(sound.engine, block, id, {
      module: sound.wasm.module,
      manifest,
      base: packs.base,
      room: sound.instrumentRoom,
      get: async (url, init) => {
        const response = await packs.get(url, init);
        came = response.ok;
        return response;
      },
      signal: stop.signal,
      onprogress: (p) => module.stop === stop && (module.loading = p),
      // the block's own messages go through the desk's copy of the engine; the first of them ends the old sound
      send: (list) => {
        if (sound.made.get(module.id)?.blocks[0] !== block) return;
        if (!module.handing) module.silence();
        module.handing = true;
        sound.blocks.commit(list.map((m) => ({ frame: 0, ...m })));
      },
    });
    // the engine holds it now, also where a newer choice is still on its way: until that one comes, this is what plays
    if (result.ok && module.asked) {
      const pack = manifest?.packs.find((p) => p.id === id);
      Object.assign(module, { info: infoOf(/** @type {any} */ (manifest?.instruments ?? MADE_INSTRUMENTS).find((/** @type {any} */ i) => i.id === id), pack), handing: false });
      sound.push(module);
    }
    if (module.stop !== stop) return;
    if (!result.ok) throw new Error("the engine did not take it");
    module.told?.(t("instrument.ready", { name }));
  } catch (err) {
    if (module.stop !== stop) return;
    // a file that is not the pack listed, or that no browser can decode (an error page the site once gave): the next try asks the site again
    if (came && !ENGINE_SAYS.has(/** @type {any} */ (err)?.code)) packs.forget(id).catch(() => {});
    console.warn("Patchdeck: the instrument did not load:", err);
    module.refused = whyNot(err, name, packs.state);
    module.told?.(module.refused);
  } finally {
    if (module.stop === stop) {
      Object.assign(module, { stop: null, loading: null, handing: false });
      sound.push(module);
    }
  }
}

/** The person asks again for a sound that could not be had. @param {any} module @param {import("./sound.js").Sound} sound */
export function wantAgain(module, sound) {
  module.asked = undefined;
  return want(module, sound);
}

/** An instrument module left the desk: a sound still on its way to it stops. @param {any} module */
export function stopWanting(module) {
  module.stop?.abort();
  Object.assign(module, { stop: null, loading: null });
}
