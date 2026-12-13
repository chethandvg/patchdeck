// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder (level 7; DJ build plan 5.8): the master exactly as heard, written to the device piece by piece,
// never the whole take in memory. One Recorder for the page:
//   - a take in "f32" (the master's own samples, bit for bit) or "s16" (signal-core's writer, TPDF dither, a seed
//     per piece) goes from the engine's recording tap (web-audio-kit, Engine.tap) straight to the recorder's
//     worker (record.worker.js), which writes it into the origin's private storage (takes/<name>.wav);
//   - "small" is the browser's own recorder (MediaRecorder) on the engine's second output, the master in
//     stereo: a small file, not exact (its start and its sound are the browser's);
//   - beside each take, takes/<name>.json: what was played (deck, track, start and stop in the take), the
//     markers (placed where the sound was heard at the press, through the output's delay), the strip (one
//     column a second of the master's three bands, as the lights see them), and how the take was made;
//   - the take stops cleanly, keeping what was written, when storage runs out, at the 4 GiB limit of a WAV file,
//     when the recorder module leaves the desk or is switched off, and when the person presses Record again;
//   - takes are listed, saved into a folder the person picks (where the browser can) or downloaded, and deleted
//     (Delete asks for a second press); a take whose page closed while it recorded is mended at the next visit.
// Only single events are said aloud (recording, stopped and why, saved); never the time or the size.
import { Peaks, MASTER_OUTPUT } from "@chethandvg/web-audio-kit/host.js";
import { announce } from "@chethandvg/design-system";
import { askLastingStorage, heardAt, keepFormat, keptFormat, smallType } from "./device.js";
import { lightOfLevel } from "./levels.js";
import { isFull, maxFrames, roomWords, sayBytes, sayLength } from "./take.js";

/** @typedef {import("./sound.js").Sound} Sound */
/** @typedef {import("./device.js").Settings} Settings */
/**
 * A take in the list.
 * @typedef {object} TakeInfo
 * @property {string} name
 * @property {string} format "f32", "s16" or "small"
 * @property {string} file The sound file's name in takes/.
 * @property {number} seconds
 * @property {number} bytes
 * @property {string} state "recording", "done", "stopped" or "recovered"
 * @property {string} stopReason
 * @property {string} startedAt
 * @property {number} markers
 * @property {number} played
 */

const MIB = 1048576;
/** The small file's extension, from its type. @param {string} mime */
const extOf = (mime) => (mime.startsWith("audio/mp4") ? "m4a" : mime.startsWith("audio/ogg") ? "ogg" : "webm");
/** Seconds to three decimals, as the sidecar keeps them. @param {number} s */
const at3 = (s) => Math.round(s * 1000) / 1000;
/** A light to three decimals, for the strip. @param {number} v */
const lv3 = (v) => Math.round(v * 1000) / 1000;
const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
/** A take's name from its start: "take-2026-12-11-1830-05". @param {Date} d */
export const takeName = (d) => `take-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}-${two(d.getSeconds())}`;

/** What a reason to stop means, in words. */
export const STOP_WORDS = Object.freeze({
  full: "the device's storage for this site is full",
  limit: "a WAV file holds at most 4 GiB",
  error: "the device refused to write more",
  module: "the recorder left the desk or was switched off",
  sound: "the sound stopped working",
});

/**
 * A problem the worker or the browser gave, in plain words for the person (STOP_WORDS); its own text goes to the
 * console.
 * @param {string} text
 */
export const plainly = (text) => {
  console.warn("Patchdeck: the recorder:", text);
  return STOP_WORDS[isFull({ message: text }) ? "full" : "error"];
};

/** What each format is, in words. */
export const FORMAT_WORDS = Object.freeze({
  f32: "Exact: the master as heard, sample for sample (32-bit float WAV).",
  s16: "16-bit WAV: each sample rounded to 16 bits with a little dither noise (TPDF, signal-core's writer).",
  small: "Small: the browser's own recorder (compressed). Not exact: its start and its sound are the browser's.",
});

export class Recorder extends EventTarget {
  /**
   * @param {{ row: Settings, caps: Record<string, any>, worker?: () => Worker }} o
   */
  constructor({ row, caps, worker = () => new Worker(new URL("./record.worker.js", import.meta.url), { type: "module" }) }) {
    super();
    this.row = row;
    this.caps = caps;
    this.makeWorker = worker;
    /** @type {Sound | null} */
    this.sound = null;
    /** @type {any} the desk */
    this.rig = null;
    this.format = keptFormat(row);
    /** Where the recorder stands, for the module. */
    this.state = { recording: false, busy: false, name: "", seconds: 0, bytes: 0, room: Infinity, reason: "", problem: "" };
    /** @type {TakeInfo[]} */
    this.list = [];
    /** @type {{ syncFiles: boolean } | null} what the worker can do (its probe) */
    this.device = null;
    /** @type {any} the take being recorded, and the last one */
    this.take = null;
    /** @type {any} */
    this.last = null;
    /** @type {Promise<void> | null} */
    this.stopping = null;
    /** A frame limit for tests (a lowered WAV limit); left out, the WAV limit of the format. */
    this.limitFrames = 0;
    this.peaks = new Peaks();
  }

  /** @type {Worker | null} */
  #worker = null;
  /** @type {Map<string, Set<(m: any) => void>>} */
  #wait = new Map();

  get worker() {
    if (!this.#worker) {
      const w = (this.#worker = this.makeWorker());
      w.onmessage = ({ data }) => this.#from(data);
    }
    return this.#worker;
  }

  /** The take's frame now, in the engine's frames, and its seconds. */
  get seconds() {
    const t = this.take;
    return t && this.sound ? Math.max(0, (this.sound.now() - t.first) / t.rate) : 0;
  }

  /** Whether a take of this format can be made here, and if not why, in words. @param {string} format */
  can(format) {
    if (!this.sound && !this.caps.audioWorklet) return "This browser cannot run the sound engine.";
    if (format === "small") return this.caps.mediaRecorder && smallType(this.row) ? "" : "This browser has no recorder of its own for the small file.";
    if (!this.caps.privateFiles || this.device?.syncFiles === false) return "This browser cannot write a take to the device as it goes. Choose Small.";
    return "";
  }

  /** Asks the worker what it can do (once). */
  async probe() {
    if (!this.device && this.caps.privateFiles) this.device = await this.#ask("probe", { type: "probe" }).catch(() => ({ syncFiles: false }));
    return this.device;
  }

  /** Waits for the worker's next message of `type` (about the take `name`, when given). @param {string} type @param {any} [message] @param {Transferable[]} [transfer] @param {string} [name] */
  #ask(type, message, transfer = [], name) {
    return new Promise((resolve, reject) => {
      const set = this.#wait.get(type) ?? new Set();
      this.#wait.set(type, set);
      const done = (/** @type {any} */ m) => {
        if (name && m.name !== name) return;
        set.delete(done);
        offError();
        resolve(m);
      };
      // a worker's error about this take (or about none in particular) ends the wait
      const offError = this.#onError((m) => (!name || !m.name || m.name === name) && (set.delete(done), offError(), reject(new Error(m.words))));
      set.add(done);
      if (message) this.worker.postMessage(message, transfer);
    });
  }

  /** @type {Set<(m: any) => void>} */
  #errors = new Set();
  /** @param {(m: any) => void} fn */
  #onError(fn) {
    this.#errors.add(fn);
    return () => this.#errors.delete(fn);
  }

  /** @param {any} m A message of the worker. */
  #from(m) {
    if (m.type === "error") {
      m = { ...m, words: plainly(m.words) };
      this.state.problem = m.words;
      for (const fn of [...this.#errors]) fn(m);
    }
    for (const fn of [...(this.#wait.get(m.type) ?? [])]) fn(m);
    const t = this.take;
    if (!t || m.name !== t.name) return;
    if (m.type === "progress") {
      Object.assign(this.state, { bytes: m.bytes, room: m.room, seconds: t.format === "small" ? this.seconds : m.frames / t.rate });
      this.#changed();
    } else if (m.type === "stopped") {
      t.reason = m.reason;
      this.state.reason = m.reason;
      this.stop(m.reason).catch((err) => console.warn("Patchdeck: the take did not end:", err));
    }
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }

  /** The person's format, kept on this device. @param {string} format */
  setFormat(format) {
    this.format = format;
    keepFormat(format);
    this.#changed();
  }

  /** The size so far and the room left, in words. */
  get sizeSaid() {
    const t = this.take;
    return t ? roomWords(this.state.bytes, this.state.room - this.row.recordMarginMB * MIB, t.format, t.rate, this.row.smallBitsPerSecond) : "";
  }

  /**
   * The sound is on: the recorder can start.
   * @param {Sound} sound
   * @param {import("./rig.js").Rig} rig The desk the sound follows (what was played comes from its decks).
   */
  attach(sound, rig) {
    if (this.sound === sound) return;
    this.sound = sound;
    this.rig = rig;
    sound.engine.on("r", ({ v }) => this.#reading(v));
    rig.addEventListener("transport", (/** @type {CustomEvent} */ e) => this.#transport(e.detail.id, e.detail.playing));
    rig.addEventListener("change", () => this.#desk());
    // the sound stopped (a pause, a call, the device locked): a marker where the engine's frames stood still
    sound.ctx.addEventListener("statechange", () => {
      const t = this.take;
      if (t && sound.ctx.state !== "running") this.mark("Sound stopped", Math.max(0, (sound.frameAt.frame - t.first) / t.rate));
    });
  }

  /**
   * Starts a take.
   * @param {string} [format] "f32", "s16" or "small"; left out, the recorder's.
   */
  async start(format = this.format) {
    const s = this.sound;
    if (!s) throw new Error("the sound has not started");
    if (this.take || this.state.busy) return;
    await this.probe();
    const why = this.can(format);
    if (why) throw Object.assign(new Error(why), { plain: true });
    this.state.busy = true;
    try {
      const rate = s.ctx.sampleRate;
      const name = await this.#nameFor(new Date());
      const mime = format === "small" ? smallType(this.row) : "";
      const ext = mime ? extOf(mime) : "wav";
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      askLastingStorage();
      const t = { name, format, mime, ext, rate, seed, startedAt: new Date().toISOString(), first: 0, reason: "", markers: /** @type {{ at: number, label: string }[]} */ ([]), played: /** @type {any[]} */ ([]), strip: { low: /** @type {number[]} */ ([]), mid: /** @type {number[]} */ ([]), high: /** @type {number[]} */ ([]) }, column: -1, open: new Map(), timer: 0, media: /** @type {any} */ (null), counts: null };
      const opened = await this.#ask("opened", { type: "open", name, format, ext, sampleRate: rate, pieceFrames: this.row.recordPieceFrames, seed, headerSeconds: this.row.recordHeaderSeconds, marginBytes: this.row.recordMarginMB * MIB, module: format === "s16" ? s.wasm.module : undefined, limitFrames: this.limitFrames || maxFrames(format === "s16" ? "s16" : "f32") }, [], name);
      if (format === "small") {
        const dest = s.ctx.createMediaStreamDestination();
        s.engine.node.connect(dest, MASTER_OUTPUT);
        const media = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: this.row.smallBitsPerSecond });
        media.ondataavailable = (e) => e.data.size && this.worker.postMessage({ type: "small", name, blob: e.data });
        t.media = { media, dest };
        media.start(1000);
        t.first = Math.round(s.now());
      } else {
        const { port, started } = s.engine.tap({ frames: this.row.tapFrames, pool: this.row.tapPool });
        this.worker.postMessage({ type: "take", port }, [port]);
        t.first = (await started).frame;
      }
      t.column = t.first;
      this.take = t;
      this.peaks = new Peaks();
      Object.assign(this.state, { recording: true, name, seconds: 0, bytes: 0, room: opened.room, reason: "", problem: "" });
      // the decks that play as the take starts were played from its start
      for (const m of this.rig?.modules.values() ?? []) if (m.type === "deck" && m.deck?.playing) this.#transport(m.id, true, 0);
      this.#meta("recording");
      t.timer = setInterval(() => this.#meta("recording"), this.row.recordHeaderSeconds * 1000);
      announce(`Recording ${format === "small" ? "a small file" : format === "s16" ? "16-bit" : "the exact master"}`);
      this.#changed();
      this.refresh();
    } finally {
      this.state.busy = false;
    }
  }

  /**
   * Ends the take: the tap ends after the last block rendered (or the browser's recorder gives its last piece), the
   * worker closes the file, the sidecar is written. A take that stopped by itself keeps what was written.
   * @param {string} [why] Why it stopped by itself (STOP_WORDS); left out, the person stopped it.
   */
  stop(why = "") {
    const t = this.take;
    if (!t) return Promise.resolve();
    if (why && !t.reason) t.reason = why;
    return (this.stopping ??= (async () => {
      const s = /** @type {Sound} */ (this.sound);
      let r = { frames: Math.round(this.seconds * t.rate), bytes: this.state.bytes, gaps: 0, doubles: 0, grown: 0 };
      try {
        const closed = this.#ask("closed", null, [], t.name);
        if (t.media) {
          const { media, dest } = t.media;
          await new Promise((resolve) => {
            media.addEventListener("stop", resolve, { once: true });
            media.stop();
          });
          s.engine.node.disconnect(dest);
          this.worker.postMessage({ type: "close", name: t.name });
        } else {
          // The audio thread ends the tap only while it runs: a stopped sound has the worker close the take itself.
          const ended = await Promise.race([s.engine.untap(), new Promise((res) => setTimeout(() => res(null), 3000))]);
          if (!ended) this.worker.postMessage({ type: "close", name: t.name, force: true });
        }
        r = await closed;
      } catch (err) {
        // the worker failed: the take ends here all the same, with what the worker last said
        this.state.problem = plainly(String(/** @type {any} */ (err)?.message ?? err));
        t.reason ||= "error";
      }
      clearInterval(t.timer);
      t.counts = r;
      const end = t.format === "small" ? this.seconds : r.frames / t.rate;
      for (const id of [...t.open.keys()]) this.#transport(id, false, end);
      this.take = null;
      this.last = t;
      this.stopping = null;
      Object.assign(this.state, { recording: false, seconds: end, bytes: r.bytes, reason: t.reason });
      await this.#meta(t.reason ? "stopped" : "done", t, end);
      announce(t.reason ? `Recording stopped: ${STOP_WORDS[/** @type {keyof typeof STOP_WORDS} */ (t.reason)] ?? t.reason}. ${sayLength(end)} kept.` : `Recording stopped: ${sayLength(end)}, ${sayBytes(r.bytes)}`);
      this.#changed();
      await this.refresh();
    })());
  }

  /**
   * A take's name from its start, another than every take kept (two takes may start in the same second: the
   * second is "take-...-2"). A take keeps its sidecar from its start, so the sidecars say which names are taken.
   * @param {Date} d
   */
  async #nameFor(d) {
    const dir = await this.folder();
    const base = takeName(d);
    for (let n = 1; ; n += 1) {
      const name = n === 1 ? base : `${base}-${n}`;
      if (!(await dir.getFileHandle(`${name}.json`).then(() => true, () => false))) return name;
    }
  }

  /**
   * A marker where the sound was heard at the press (the output's delay taken off, as the device module says it), or at `at` seconds of the take.
   * @param {string} [label]
   * @param {number} [at]
   */
  mark(label, at) {
    const t = this.take;
    const s = this.sound;
    if (!t || !s) return null;
    // the sound heard at this moment was made the output's delay ago
    const when = at ?? (s.frameOfTime(s.ctx.currentTime - this.delayMs / 1000) - t.first) / t.rate;
    const m = { at: at3(Math.max(0, Math.min(when, this.seconds))), label: label ?? `Marker ${t.markers.filter((/** @type {any} */ k) => k.label.startsWith("Marker")).length + 1}` };
    t.markers.push(m);
    if (label === undefined) announce(`${m.label} at ${sayLength(m.at)}`);
    this.#changed();
    return m;
  }

  /** How long after the engine makes a sound it is heard, in ms (the device module's heardAt: the browser's figures and the person's offset). */
  get delayMs() {
    const s = this.sound;
    return s ? heardAt(s.ctx, s.ctx.currentTime, this.row) - performance.now() : 0;
  }

  /** The markers of the take being recorded, else of the last one. */
  get markers() {
    return (this.take ?? this.last)?.markers ?? [];
  }

  /** The strip of the take being recorded (else of the last one): one column a second of the master's three bands. */
  get strip() {
    return (this.take ?? this.last)?.strip ?? null;
  }

  /** A reading of the engine: the strip's column for each whole second of the take (the output's bands over every reading of it). @param {Float64Array} v */
  #reading(v) {
    const t = this.take;
    if (!t || v[0] < t.first) return;
    this.peaks.add(v);
    if (v[0] - t.column < t.rate) return;
    t.column += t.rate;
    const m = this.peaks.mean(0);
    t.strip.low.push(lv3(lightOfLevel(m.low)));
    t.strip.mid.push(lv3(lightOfLevel(m.mid)));
    t.strip.high.push(lv3(lightOfLevel(m.high)));
    this.#changed();
  }

  /**
   * A deck starts or stops: its entry in the list of what was played opens or closes.
   * @param {string} id
   * @param {boolean} playing
   * @param {number} [at] Seconds of the take; left out, now.
   */
  #transport(id, playing, at = this.seconds) {
    const t = this.take;
    if (!t) return;
    const was = t.open.get(id);
    if (was) {
      was.to = at3(at);
      t.open.delete(id);
    }
    const m = this.rig?.get(id);
    if (!playing || !m?.deck?.track?.loaded) return;
    const entry = { deck: m.spec.deck ?? id, title: m.deck.track.title, fingerprint: m.deck.track.id, from: at3(at), to: /** @type {number | null} */ (null) };
    t.played.push(entry);
    t.open.set(id, entry);
  }

  /** The desk changed: a deck that left closes its entry; a take stops when no recorder that is on stands on the desk. */
  #desk() {
    const t = this.take;
    const rig = this.rig;
    if (!t || !rig) return;
    for (const id of [...t.open.keys()]) if (!rig.get(id)) this.#transport(id, false);
    if (![...rig.modules.values()].some((m) => m.type === "recorder" && m.on)) this.stop("module");
  }

  /**
   * Writes the take's sidecar (takes/<name>.json).
   * @param {string} state
   * @param {any} [t]
   * @param {number} [seconds]
   */
  #meta(state, t = this.take, seconds = this.seconds) {
    if (!t) return Promise.resolve();
    const c = t.counts ?? {};
    const json = {
      version: 1,
      name: t.name,
      format: t.format,
      mime: t.format === "small" ? t.mime : t.format === "s16" ? "audio/wav; 16-bit PCM" : "audio/wav; 32-bit float",
      file: `${t.name}.${t.ext}`,
      sampleRate: t.rate,
      channels: 2,
      bits: t.format === "s16" ? 16 : t.format === "f32" ? 32 : null,
      exact: t.format === "f32",
      frames: t.format === "small" ? null : Math.round(seconds * t.rate),
      seconds: at3(seconds),
      bytes: c.bytes ?? this.state.bytes,
      startedAt: t.startedAt,
      state,
      stopReason: t.reason,
      dither: t.format === "s16" ? { kind: "tpdf", by: "signal-core write_wav 0.1.1 (web-audio-kit eng_wav16)", rule: "clip(round_half_even((x + d / 32768) * 32767))", seed: t.seed, pieceFrames: this.row.recordPieceFrames, pieceSeed: "seed + piece number, from 0", lastPieceFrames: c.lastPieceFrames ?? null, lastPiece: "the last piece was dithered as lastPieceFrames frames (null: every piece whole); storage that ran out may have kept fewer of them" } : null,
      firstFrame: t.first,
      gaps: c.gaps ?? 0,
      doubles: c.doubles ?? 0,
      grown: c.grown ?? 0,
      played: t.played.map((/** @type {any} */ p) => ({ ...p, to: p.to ?? null })),
      markers: t.markers,
      strip: { perSecond: 1, ...t.strip },
    };
    return this.#ask("meta-done", { type: "meta", name: t.name, json: JSON.stringify(json), final: state !== "recording" }, [], t.name).catch(() => {});
  }

  /** The folder of takes in the origin's private storage. */
  async folder() {
    return (await navigator.storage.getDirectory()).getDirectoryHandle("takes", { create: true });
  }

  /**
   * Reads the list of takes again; with `mend`, a take whose page closed while it recorded is mended first.
   * @param {{ mend?: boolean }} [o]
   */
  async refresh({ mend = false } = {}) {
    if (!this.caps.privateFiles) return this.list;
    const dir = await this.folder();
    /** @type {TakeInfo[]} */
    const list = [];
    for await (const [name, handle] of /** @type {any} */ (dir).entries()) {
      if (!name.endsWith(".json") || handle.kind !== "file") continue;
      let j;
      try {
        j = JSON.parse(await (await handle.getFile()).text());
      } catch {
        continue;
      }
      if (mend && j.state === "recording" && j.name !== this.take?.name) j = await this.#mend(j);
      const file = await dir.getFileHandle(j.file).then((h) => h.getFile()).catch(() => null);
      list.push({ name: j.name, format: j.format, file: j.file, seconds: j.state === "recording" && j.name === this.take?.name ? this.state.seconds : j.seconds, bytes: file?.size ?? 0, state: j.state, stopReason: j.stopReason ?? "", startedAt: j.startedAt, markers: j.markers?.length ?? 0, played: j.played?.length ?? 0 });
    }
    this.list = list.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
    this.#changed();
    return this.list;
  }

  /** Mends one take that never finished, and keeps it as "recovered". @param {any} j */
  async #mend(j) {
    try {
      if (j.format !== "small") {
        const r = await this.#ask("recovered", { type: "recover", name: j.name, format: j.format, sampleRate: j.sampleRate }, [], j.name);
        Object.assign(j, { frames: r.frames, seconds: at3(r.frames / j.sampleRate) });
      }
      Object.assign(j, { state: "recovered" });
      await this.#ask("meta-done", { type: "meta", name: j.name, json: JSON.stringify(j), final: true }, [], j.name);
    } catch {
      // held by another page of the app that still records it: left as it is
    }
    return j;
  }

  /**
   * Gives a take's file to the person: the sound, or (`list`) the sidecar with what was played and the markers.
   * @param {string} name
   * @param {boolean} [list]
   */
  async download(name, list = false) {
    const info = this.list.find((x) => x.name === name);
    if (!info) return;
    const fname = list ? `${name}.json` : info.file;
    const file = await (await (await this.folder()).getFileHandle(fname)).getFile();
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement("a"), { href: url, download: fname });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /**
   * Saves a take (its sound and its sidecar, side by side) into a folder the person picks, streamed from storage.
   * @param {string} name
   */
  async save(name) {
    const info = this.list.find((x) => x.name === name);
    if (!info || !this.caps.folderSave) return false;
    const to = await /** @type {any} */ (globalThis).showDirectoryPicker({ id: "patchdeck-takes", mode: "readwrite" });
    const from = await this.folder();
    for (const f of [info.file, `${name}.json`]) {
      const src = await (await from.getFileHandle(f)).getFile();
      const w = await (await to.getFileHandle(f, { create: true })).createWritable();
      await src.stream().pipeTo(w);
    }
    announce(`${name} saved`);
    return true;
  }

  /** Deletes a take and its sidecar from the device's storage. @param {string} name */
  async remove(name) {
    const info = this.list.find((x) => x.name === name);
    if (!info || name === this.take?.name) return;
    const dir = await this.folder();
    for (const f of [info.file, `${name}.json`]) await dir.removeEntry(f).catch(() => {});
    announce(`${name} deleted`);
    await this.refresh();
  }
}

