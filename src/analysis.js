// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Track analysis in the app (DJ build plan, sections 6 and 8.4): the tempo, the beat grid, the key
// and the waveform's band peaks of each track, from track-analysis's WebAssembly build in a worker,
// so the page never waits for it.
// - When: once a track's length is known and the device can afford its analysis (fitsAnalysis: no
//   longer than a deck holds, and within the device's analysis memory), or when it is first loaded if
//   it was not analysed yet; a loaded track goes to the head of the queue. One track at a time.
// - Once: the result is kept in IndexedDB under the track's fingerprint (tracks.js), with a hash of the
//   whole file, so a file that only shares the fingerprint's pieces with another is analysed on its own
//   (check). A reload uses it. Removing a track from the list removes its analysis too (tracks.js).
// - The file is read off the page (reader.js); the page decodes (a worker has no decoder), at
//   44.1 kHz, the rate stratum-dsp is tuned at, and mixes the sound to one channel in slices, the mix
//   track-analysis makes itself, so the page never stops for long and only that one channel is handed
//   to the worker; the decoded sound is let go before the worker starts. The worker does the rest.
// - The tempo and the key come from the start of the track only (the device's `analysisSeconds`); the
//   peaks cover all of it. The worker is ended once the queue is empty (its memory never shrinks), and
//   when it gives no sign for the device's `analysisStallSeconds` (it is then said to have failed).
// - The tempo is the analysis's reading until the person chooses one of the readings it offers
//   (the reading, and half, double, 2/3, 3/2, 3/4 and 4/3 of it, each with its own grid): `choose`.
// What the browser offers (a worker, a decoder at another rate) is asked of the device module.

import { decodeFile } from "@chethandvg/web-audio-kit/decode.js";
import { deckShare, headerSound } from "./device.js";

/** The rate a track is decoded at for its analysis: the one stratum-dsp is tuned at (track-analysis README, "Sample rate"). */
export const ANALYSIS_RATE = 44100;
/** The form of a kept analysis. One of another form is made again. 2: the tempo's readings and the file's hash. */
export const ANALYSIS_FORM = 2;
/** Below this the key is said to be uncertain: track-analysis's KEY_CONFIDENCE_MIN. */
export const KEY_CONFIDENCE_MIN = 0.3;
/**
 * The most readings a track's tempo can have: the tracker's own and track-analysis's six related tempos (its
 * TEMPO_RATIOS: half, double, 2/3, 3/2, 3/4 and 4/3), all of them where they lie from 40 to 240 bpm (from 80 to 120 bpm).
 * A deck lays its Tempo reading row out for this many from its first layout (modules/deck.js). The unit tests hold it to
 * track-analysis's own tempo_alternatives.
 */
export const MOST_READINGS = 7;
/** How a tempo the person has not confirmed is said: the tracker can lock onto a related tempo, and its confidence does not tell when. */
export const AS_ANALYSED = "as analysed";
/** How a key under KEY_CONFIDENCE_MIN is said. */
export const UNCERTAIN = "uncertain";
/** Frames of sound mixed for the worker at a time (4 MiB of one channel), with a pause between. */
const SLICE = 1 << 20;
const MIB = 1024 * 1024;

/**
 * @typedef {{ first_beat: number, bpm: number, bar_beat: number }} Grid track-analysis's beat grid:
 *   beat k at first_beat + k · 60 / bpm seconds; beat bar_beat starts a bar.
 * @typedef {{ bpm: number, num: number, den: number, grid: Grid }} Reading A tempo the track may have:
 *   num/den times the tracker's, with its own grid (1/1 is the tracker's own).
 * @typedef {object} Tempo
 * @property {number} bpm The tempo used: the chosen reading's, else the tracker's.
 * @property {Grid} grid Its grid.
 * @property {number} confidence The tracker's (stratum-dsp's grid stability; it does not tell right reads from wrong ones).
 * @property {Reading[]} readings The tracker's reading first, then the alternatives track-analysis offers (40 to 240 bpm).
 * @property {number} chosen The reading the person chose, or -1 while it is the analysis's own.
 * @typedef {object} Analysis What is kept of a track's analysis.
 * @property {number} form ANALYSIS_FORM.
 * @property {number} seconds The length of the decoded sound.
 * @property {number} pps Peak points a second.
 * @property {Float32Array} peaks [low, mid, high] for each point: the largest absolute sample of each band
 *   of the mono mix in it (mixing-core's three-band split).
 * @property {Tempo | null} tempo
 * @property {{ name: string, tonic: number, minor: boolean, confidence: number } | null} key
 * @property {number} maxSeconds The tempo and the key were found on this much of the start.
 * @property {string} fileHash SHA-256 of the whole file it was made from (reader.js).
 * @typedef {"queued" | "running" | "failed" | "done"} State
 * @typedef {object} Parts What an Analyses needs from the page (main.js gives them from the device module).
 * @property {boolean} able The browser can analyse (device.js canAnalyse).
 * @property {number} maxSeconds The device's analysisSeconds.
 * @property {number} stallSeconds The device's analysisStallSeconds: a worker silent this long has failed.
 * @property {() => BaseAudioContext} decoder A decoder at ANALYSIS_RATE.
 * @property {() => Worker} worker A new analysis worker (analyse.worker.js).
 * @property {(file: Blob, hash: boolean) => Promise<{ bytes: ArrayBuffer, hash: string }>} read Reads a file's bytes, and its hash when asked (reader.js).
 */

/**
 * What is kept of a result of track-analysis's `analyze`.
 * @param {any} result
 * @param {number} maxSeconds
 * @param {string} [fileHash]
 * @returns {Analysis}
 */
export function kept(result, maxSeconds, fileHash = "") {
  const { tempo, key, peaks } = result;
  const own = tempo && { bpm: tempo.bpm, num: 1, den: 1, grid: tempo.grid };
  return {
    form: ANALYSIS_FORM,
    seconds: result.duration_s,
    pps: peaks.points_per_second,
    peaks: peaks.values,
    tempo: tempo && { bpm: tempo.bpm, grid: tempo.grid, confidence: tempo.confidence, readings: [own, ...tempo.alternatives.map(({ bpm, num, den, grid }) => ({ bpm, num, den, grid }))], chosen: -1 },
    key: key && { name: key.name, tonic: key.tonic, minor: key.minor, confidence: key.confidence },
    maxSeconds,
    fileHash,
  };
}

/**
 * The analysis with reading `i` chosen by the person: its tempo and grid are used from now on.
 * @param {Analysis} analysis
 * @param {number} i
 * @returns {Analysis}
 */
export function withReading(analysis, i) {
  const tempo = /** @type {Tempo} */ (analysis.tempo);
  const r = tempo.readings[i];
  if (!r) throw new RangeError(`no tempo reading ${i}`);
  return { ...analysis, tempo: { ...tempo, bpm: r.bpm, grid: r.grid, chosen: i } };
}

/**
 * What the track list keeps of an analysis, so that it says what the deck says, on later visits too.
 * @param {Analysis} a
 */
export const factsOf = (a) => ({ bpm: a.tempo?.bpm ?? null, tempoSure: (a.tempo?.chosen ?? -1) >= 0, key: a.key?.name ?? "", keySure: !!a.key && a.key.confidence >= KEY_CONFIDENCE_MIN });

/**
 * The tempo and key of a track in words, as the list shows them ("120.0 BPM (as analysed), key Am").
 * @param {{ bpm?: number | null, tempoSure?: boolean, key?: string, keySure?: boolean }} f
 */
export const sayFacts = (f) => `${f.bpm ? `${f.bpm.toFixed(1)} BPM${f.tempoSure ? "" : ` (${AS_ANALYSED})`}` : "No steady beat"}${f.key ? `, key ${f.key}${f.keySure ? "" : ` (${UNCERTAIN})`}` : ""}`;

/** The analysis worker's WebAssembly memory per second of `analysisSeconds`, in MiB: Genesis took 262.6 MiB with 120 s (Node, 10 Dec 2026), a rendered beat 136.1 MiB. */
const WORKER_MIB_PER_SECOND = 2.25;
/** The rest: the worker itself, the page's other work meanwhile. */
const OTHER_MIB = 96;

/**
 * The most memory one analysis can take, in bytes, counted as if nothing were freed before it ends (the
 * browser frees copies only when its garbage collector runs): the file's bytes three times (as read, the
 * decoder's copy, the hash's copy), the decoded sound twice (the decoder's own and the one it hands
 * over: two channels at ANALYSIS_RATE, 32-bit), the one-channel mix, the worker's WebAssembly memory,
 * and the rest. Measured in Chromium (the renderer's peak commit, 10 Dec 2026): Genesis (5 min 8 s,
 * 54 MB) raised it by 750 to 794 MB in four runs (this count: 818 MB); a 10-minute 16-bit WAV by 726 to
 * 741 MB (this count: 1230 MB).
 * @param {number} seconds
 * @param {number} size The file's size, in bytes.
 * @param {number} maxSeconds The device's analysisSeconds.
 */
export const analysisBytes = (seconds, size, maxSeconds) => 3 * size + seconds * ANALYSIS_RATE * 4 * 5 + (maxSeconds * WORKER_MIB_PER_SECOND + OTHER_MIB) * MIB;

/**
 * Whether a track is analysed on this device: its length is known (from its header, or decoded), it
 * is no longer than a deck holds (counted as the device module counts every length, deckShare, as a
 * length from a header: stereo, with its slack), and its analysis fits the device's analysis memory
 * (`analysisMB`).
 * @param {number | null} seconds
 * @param {number} size The file's size, in bytes.
 * @param {import("./device.js").Settings} row The device's settings.
 */
export function fitsAnalysis(seconds, size, row) {
  const sound = headerSound({ seconds }, row, ANALYSIS_RATE);
  return !!sound && deckShare(sound, row, ANALYSIS_RATE) <= 1 && analysisBytes(/** @type {number} */ (seconds), size, row.analysisSeconds) <= row.analysisMB * MIB;
}

const pause = () => new Promise((r) => setTimeout(r, 0));

/**
 * The one-channel mix track-analysis makes of several channels (the sum of a frame's samples in channel
 * order, then divided by their number, each step rounded to 32 bits, as its mono_mix), made a slice at a
 * time with a pause between, so the page is never held up for long. It is a new array: the decoded
 * sound stays as it is, and the mix can be handed to the worker.
 * @param {Float32Array[]} channels
 */
export async function monoOf(channels) {
  const [first, ...rest] = channels;
  const c = channels.length;
  const out = new Float32Array(first.length);
  for (let a = 0; a < out.length; a += SLICE) {
    const b = Math.min(out.length, a + SLICE);
    if (c === 1) out.set(first.subarray(a, b), a);
    else
      for (let i = a; i < b; i += 1) {
        let s = first[i];
        for (const ch of rest) s = Math.fround(s + ch[i]);
        out[i] = s / c;
      }
    await pause();
  }
  return out;
}

export class Analyses extends EventTarget {
  /** @type {Map<string, Analysis>} analyses read or made this visit */
  #done = new Map();
  /** @type {Set<string>} fingerprints with a kept analysis */
  #kept = new Set();
  /** @type {Map<string, State>} */
  #state = new Map();
  /** @type {Map<string, Promise<Analysis | null>>} */
  #waits = new Map();
  /** @typedef {{ id: string, file: Blob, done: (a: Analysis | null) => void, gone?: boolean }} Job gone: its track was removed from the list meanwhile: its result is not kept */
  /** @type {Job[]} */
  #queue = [];
  /** @type {Job | null} the job running */
  #running = null;
  #n = 0;
  /** @type {Worker | null} The worker, while there is work. */
  worker = null;
  /** Analyses made in a worker this visit. */
  runs = 0;
  /** @type {Map<string, number>} the share done of the analysis running, 0 to 1 */
  progress = new Map();
  /** The last thing that went wrong, in technical words (for the tests and the console). */
  problem = "";

  /**
   * @param {import("./store.js").Store} store
   * @param {Parts} parts
   */
  constructor(store, parts) {
    super();
    this.store = store;
    this.parts = parts;
  }

  /** Reads which tracks have a kept analysis (their keys only). */
  async open() {
    this.#kept = new Set(await this.store.keys("analysis"));
    this.#changed("");
  }

  /** @param {string} id @param {string} [what] "state", "progress", or "tempo" (a reading chosen) */
  #changed(id, what = "state") {
    this.dispatchEvent(new CustomEvent("change", { detail: { id, what } }));
  }

  /** "done" (kept, or made this visit), "queued", "running", "failed", or undefined (not asked for). @param {string} id @returns {State | undefined} */
  state(id) {
    return this.#done.has(id) || this.#kept.has(id) ? "done" : this.#state.get(id);
  }

  /** The analysis of a track, if there is one. @param {string} id @returns {Promise<Analysis | undefined>} */
  async get(id) {
    const known = this.#done.get(id);
    if (known || !this.#kept.has(id)) return known;
    const a = await this.store.get("analysis", id);
    if (a?.form === ANALYSIS_FORM) {
      this.#done.set(id, a);
      return a;
    }
    this.#kept.delete(id); // of another form, or gone: made again when asked for
    return undefined;
  }

  /**
   * The analysis of a track whose whole file has the hash `fileHash`: one made from another file (whose
   * fingerprint's pieces are the same) is dropped, so that the track is analysed again.
   * @param {string} id
   * @param {string} fileHash
   * @returns {Promise<Analysis | undefined>}
   */
  async check(id, fileHash) {
    const a = await this.get(id);
    if (!a || a.fileHash === fileHash) return a;
    this.#done.delete(id);
    this.#kept.delete(id);
    await Promise.all([this.store.remove("analysis", [id]), this.store.remove("cues", [id])]); // cue points set in another file
    return undefined;
  }

  /**
   * A track's cue points, kept beside its analysis by its fingerprint (seconds into the track; null for
   * an empty one); none kept gives [].
   * @param {string} id
   * @returns {Promise<(number | null)[]>}
   */
  async cues(id) {
    const list = await this.store.get("cues", id);
    return Array.isArray(list) ? list : [];
  }

  /** Keeps a track's cue points. @param {string} id @param {(number | null)[]} list */
  keepCues(id, list) {
    return this.store.put("cues", id, [...list]);
  }

  /**
   * The person chooses reading `i` of a track's tempo: it is kept, and every deck with the track takes it
   * (main.js, on the "tempo" change).
   * @param {string} id
   * @param {number} i
   * @returns {Promise<Analysis | undefined>}
   */
  async choose(id, i) {
    const a = await this.get(id);
    if (!a?.tempo || a.tempo.chosen === i) return a;
    const b = withReading(a, i);
    this.#done.set(id, b);
    await this.store.put("analysis", id, b);
    this.#changed(id, "tempo");
    return b;
  }

  /** Every track this knows of: kept, made, waiting or failed. */
  known() {
    return new Set([...this.#kept, ...this.#done.keys(), ...this.#state.keys()]);
  }

  /**
   * The analysis of a track: the kept one, or one made now, after the tracks before it (`first` puts it
   * at the head of the queue). Resolves with null when it cannot be made (the browser cannot analyse,
   * the sound cannot be decoded, the worker failed or fell silent); a track that failed is not tried
   * again this visit.
   * @param {string} id
   * @param {Blob} file
   * @param {boolean} [first]
   * @returns {Promise<Analysis | null>}
   */
  want(id, file, first = false) {
    const waiting = this.#waits.get(id);
    if (waiting) {
      if (first) this.#toFront(id);
      return waiting;
    }
    if (!this.can(id)) return Promise.resolve(null);
    const wait = this.get(id).then(
      (a) =>
        a ??
        new Promise((done) => {
          this.#queue[first ? "unshift" : "push"]({ id, file, done });
          this.#state.set(id, "queued");
          this.#changed(id);
          this.#next();
        }),
    );
    this.#waits.set(id, wait);
    wait.then(() => this.#waits.get(id) === wait && this.#waits.delete(id));
    return wait;
  }

  /** Whether an analysis of the track can come: the browser analyses, and it did not fail this visit. @param {string} id */
  can(id) {
    return this.parts.able && this.#state.get(id) !== "failed";
  }

  /** @param {string} id */
  #toFront(id) {
    const at = this.#queue.findIndex((job) => job.id === id);
    if (at > 0) this.#queue.unshift(...this.#queue.splice(at, 1));
  }

  /** Tracks taken off the list: their analyses are forgotten (tracks.js removes the kept ones). @param {string[]} ids */
  forget(ids) {
    for (const id of ids) {
      this.#done.delete(id);
      this.#kept.delete(id);
      this.#state.delete(id);
      this.#waits.delete(id); // added again, it is asked for again, and the run under way ends unkept
      if (this.#running?.id === id) this.#running.gone = true;
      const at = this.#queue.findIndex((job) => job.id === id);
      if (at >= 0) this.#queue.splice(at, 1)[0].done(null);
    }
  }

  async #next() {
    if (this.#running) return;
    const job = this.#queue.shift();
    if (!job) {
      this.worker?.terminate(); // its memory never shrinks: a new one for the next track
      this.worker = null;
      return;
    }
    this.#running = job;
    this.#state.set(job.id, "running");
    this.#changed(job.id);
    /** @type {Analysis | null} */
    let a = null;
    try {
      a = await this.#analyse(job.id, job.file);
      if (!job.gone) {
        await this.store.put("analysis", job.id, a);
        this.#kept.add(job.id);
        this.#done.set(job.id, a);
        this.#state.delete(job.id);
      }
    } catch (err) {
      if (!job.gone) this.#state.set(job.id, "failed");
      this.problem = String(/** @type {any} */ (err)?.message ?? err);
      a = null;
    }
    if (!job.gone) this.progress.delete(job.id);
    this.#running = null;
    job.done(job.gone ? null : a);
    this.#changed(job.id);
    this.#next();
  }

  /** The page's part, then the worker's: only the one-channel mix is still held while the worker works. @param {string} id @param {Blob} file @returns {Promise<Analysis>} */
  async #analyse(id, file) {
    const { sampleRate, mono, fileHash } = await this.#mixed(file);
    const maxSeconds = this.parts.maxSeconds;
    this.runs += 1;
    return kept(await this.#ask(id, { sampleRate, channels: [mono], maxSeconds }, [mono.buffer]), maxSeconds, fileHash);
  }

  /** The file is read off the page (reader.js), decoded, and mixed to one channel; the file's bytes and the decoded sound are let go when this returns. @param {Blob} file */
  async #mixed(file) {
    const { bytes, hash } = await this.parts.read(file, true);
    const { sampleRate, channels } = await decodeFile(this.parts.decoder(), bytes);
    return { sampleRate, mono: await monoOf(channels), fileHash: hash };
  }

  /**
   * One track to the worker; its progress is kept in `progress`. A worker that gives no sign (a progress
   * message, a result, an error) for `stallSeconds` is ended, and the analysis has failed. The last
   * step (the tempo and the key, after the peaks' last progress) gives no sign at all and is the longest
   * (measured on the owner's laptop: 6.6 s for Genesis with 120 s analysed), so it gets `stallSeconds`
   * plus one second for each second it analyses (`maxSeconds`).
   * @param {string} id
   * @param {{ sampleRate: number, channels: Float32Array[], maxSeconds: number }} message
   * @param {Transferable[]} handed What the message hands over rather than copies.
   * @returns {Promise<any>}
   */
  #ask(id, message, handed) {
    const worker = (this.worker ??= this.parts.worker());
    const n = ++this.#n;
    const stall = this.parts.stallSeconds;
    return new Promise((resolve, reject) => {
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      const watch = (seconds = stall) => {
        clearTimeout(timer);
        timer = setTimeout(() => end(new Error(`the analysis worker gave no sign for ${seconds} s`)), seconds * 1000);
      };
      const off = () => {
        clearTimeout(timer);
        worker.removeEventListener("message", heard);
        worker.removeEventListener("error", failed);
      };
      /** A worker that failed (out of memory, say) or fell silent is not used again. @param {Error} err */
      const end = (err) => {
        off();
        worker.terminate();
        if (this.worker === worker) this.worker = null;
        reject(err);
      };
      const heard = (/** @type {MessageEvent} */ e) => {
        const d = e.data;
        if (d?.id !== n) return;
        if (d.progress !== undefined) {
          watch(d.progress >= 1 ? stall + message.maxSeconds : stall);
          this.progress.set(id, d.progress);
          return this.#changed(id, "progress");
        }
        off();
        if (d.error) reject(new Error(d.error));
        else resolve(d.result);
      };
      const failed = (/** @type {ErrorEvent} */ e) => {
        e.preventDefault?.();
        end(new Error(e.message || "the analysis worker stopped"));
      };
      worker.addEventListener("message", heard);
      worker.addEventListener("error", failed);
      watch();
      worker.postMessage({ id: n, ...message }, handed);
    });
  }
}
