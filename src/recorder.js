// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The recorder: the master exactly as heard, written to the device piece by piece,
// never the whole take in memory. One Recorder for the page:
//   - a take in "f32" (the master's own samples, bit for bit) or "s16" (signal-core's writer, TPDF dither, a seed
//     per piece) goes from the engine's recording tap (web-audio-kit, Engine.tap) straight to the recorder's
//     worker (record.worker.js), which writes it into the origin's private storage (takes/<name>.wav);
//   - "small" is the browser's own recorder (MediaRecorder) on the engine's second output, the master in
//     stereo: a small file, not exact (its start and its sound are the browser's);
//   - beside each take, takes/<name>.json: what was played (deck, track, start and stop in the take), the
//     markers (placed where the sound was heard at the press, through the output's delay), the strip (one
//     column a second of the master's three bands, as the lights see them), the credits it owes (`credits`: a recorded
//     instrument that needs one sounded in it, or a looper's layer that holds one), whether a sound in it was placed for
//     headphones (`phones`: the Space module), and how the take was made;
//   - the take stops cleanly, keeping what was written, when storage runs out, at the 4 GiB limit of a WAV file,
//     when the recorder module leaves the desk or is switched off, and when the person presses Record again;
//   - takes are listed, saved into a folder the person picks (where the browser can) or downloaded, and deleted
//     (Delete asks for a second press); a take whose page closed while it recorded is mended at the next visit.
// Only single events are said aloud (recording, stopped and why, saved); never the time or the size.
import { Peaks, MASTER_OUTPUT } from "@chethandvg/web-audio-kit/host.js";
import { announce } from "@chethandvg/design-system";
import { askLastingStorage, heardAt, keepFormat, keptFormat, smallType } from "./device.js";
import { download, saveInFolder } from "./download.js";
import { creditsHeard } from "./instrument.js";
import { lightOfLevel } from "./levels.js";
import { FOLDERS, MIB, isFull, privateFolder } from "./room.js";
import { kindWords } from "./names.js";
import { LINES, sounding } from "./rig.js";
import { tabRule } from "./tabs.js";
import { maxFrames } from "./take.js";
import { t, words } from "./text.js";
import { roomWords, sayBytes, sayLength } from "./units.js";
import { because, plain } from "./why.js";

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
 * @property {string[]} credits The credit lines it owes.
 * @property {boolean} phones A sound in it was placed for headphones (the Space module): it is made for them.
 */

/** The small file's extension, from its type. @param {string} mime */
const extOf = (mime) => (mime.startsWith("audio/mp4") ? "m4a" : mime.startsWith("audio/ogg") ? "ogg" : "webm");
/** Whether the desk makes sound for headphones now: its Space module is on, places a sound and is set to them. @param {import("./rig.js").Rig} rig */
const forPhones = (rig) => [...rig.modules.values()].some((m) => m.type === "space" && m.on && m.inputs.length > 0 && m.controls.ears === "phones");
/** Seconds to three decimals, as the sidecar keeps them. @param {number} s */
const at3 = (s) => Math.round(s * 1000) / 1000;
/** A light to three decimals, for the strip. @param {number} v */
const lv3 = (v) => Math.round(v * 1000) / 1000;
const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
/** A take's name from its start: "take-2026-12-11-1830-05". @param {Date} d */
export const takeName = (d) => `take-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}-${two(d.getSeconds())}`;

/** What a reason to stop means, in words. */
export const STOP_WORDS = words({ full: "recorder.stop.full", limit: "recorder.stop.limit", error: "recorder.stop.error", module: "recorder.stop.module", sound: "recorder.stop.sound" });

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
export const FORMAT_WORDS = words({ f32: "recorder.format.exact.what", s16: "recorder.format.16bit.what", small: "recorder.format.small.what" });

export class Recorder extends EventTarget {
  /**
   * @param {{ row: Settings, caps: Record<string, any>, folder?: string, worker?: () => Worker }} o `folder`: where its takes are (room.js, FOLDERS): it lists, gives and deletes those of this folder alone.
   */
  constructor({ row, caps, folder = FOLDERS.takes, worker = () => new Worker(new URL("./record.worker.js", import.meta.url), { type: "module" }) }) {
    super();
    this.row = row;
    this.caps = caps;
    this.takes = folder;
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
      w.postMessage({ type: "folder", name: this.takes });
    }
    return this.#worker;
  }

  /** The take's frame now, in the engine's frames, and its seconds. */
  get seconds() {
    const take = this.take;
    return take && this.sound ? Math.max(0, (this.sound.now() - take.first) / take.rate) : 0;
  }

  /** Whether a take of this format can be made here now, and if not why, in words: another tab's sound is open (tabs.js), or what the browser lacks. @param {string} format */
  can(format) {
    const held = this.rig && !this.take ? tabRule(this.rig, "record") : "";
    if (held) return held;
    if (!this.sound && !this.caps.audioWorklet) return t("recorder.cannot.sound");
    if (format === "small") return this.caps.mediaRecorder && smallType(this.row) ? "" : t("recorder.cannot.small");
    if (!this.caps.privateFiles || this.device?.syncFiles === false) return t("recorder.cannot.write");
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
      const offError = this.#onError((m) => (!name || !m.name || m.name === name) && (set.delete(done), offError(), reject(because(m.words))));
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
    const take = this.take;
    if (!take || m.name !== take.name) return;
    if (m.type === "progress") {
      Object.assign(this.state, { bytes: m.bytes, room: m.room, seconds: take.format === "small" ? this.seconds : m.frames / take.rate });
      this.#changed();
    } else if (m.type === "stopped") {
      take.reason = m.reason;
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
    const take = this.take;
    return take ? roomWords(this.state.bytes, this.state.room - this.row.recordMarginMB * MIB, take.format, take.rate, this.row.smallBitsPerSecond) : "";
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
      const take = this.take;
      if (take && sound.ctx.state !== "running") this.mark(t("recorder.marker.stopped"), Math.max(0, (sound.frameAt.frame - take.first) / take.rate));
    });
  }

  /**
   * Starts a take.
   * @param {string} [format] "f32", "s16" or "small"; left out, the recorder's.
   */
  async start(format = this.format) {
    const s = this.sound;
    if (!s) throw because(t("recorder.nosound"));
    if (this.take || this.state.busy) return;
    await this.probe();
    const why = this.can(format);
    if (why) throw plain(why);
    this.state.busy = true;
    try {
      const rate = s.ctx.sampleRate;
      const name = await this.#nameFor(new Date());
      const mime = format === "small" ? smallType(this.row) : "";
      const ext = mime ? extOf(mime) : "wav";
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      askLastingStorage();
      const take = { name, format, mime, ext, rate, seed, startedAt: new Date().toISOString(), first: 0, reason: "", markers: /** @type {{ at: number, label: string }[]} */ ([]), marked: 0, played: /** @type {any[]} */ ([]), strip: { low: /** @type {number[]} */ ([]), mid: /** @type {number[]} */ ([]), high: /** @type {number[]} */ ([]) }, column: -1, credits: /** @type {Set<string>} */ (new Set()), phones: false, open: new Map(), timer: 0, media: /** @type {any} */ (null), counts: null };
      const opened = await this.#ask("opened", { type: "open", name, format, ext, sampleRate: rate, pieceFrames: this.row.recordPieceFrames, seed, headerSeconds: this.row.recordHeaderSeconds, marginBytes: this.row.recordMarginMB * MIB, module: format === "s16" ? s.wasm.module : undefined, limitFrames: this.limitFrames || maxFrames(format === "s16" ? "s16" : "f32") }, [], name);
      if (format === "small") {
        const dest = s.ctx.createMediaStreamDestination();
        s.engine.node.connect(dest, MASTER_OUTPUT);
        const media = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: this.row.smallBitsPerSecond });
        media.ondataavailable = (e) => e.data.size && this.worker.postMessage({ type: "small", name, blob: e.data });
        take.media = { media, dest };
        media.start(1000);
        take.first = Math.round(s.now());
      } else {
        const { port, started } = s.engine.tap({ frames: this.row.tapFrames, pool: this.row.tapPool });
        this.worker.postMessage({ type: "take", port }, [port]);
        take.first = (await started).frame;
      }
      take.column = take.first;
      this.take = take;
      this.peaks = new Peaks();
      Object.assign(this.state, { recording: true, name, seconds: 0, bytes: 0, room: opened.room, reason: "", problem: "" });
      // the decks that play and the outside inputs that are heard as the take starts were played from its start
      for (const m of this.rig?.modules.values() ?? []) if (sounding(m)) this.#transport(m.id, true, 0);
      const listed = this.#meta("recording");
      take.timer = setInterval(() => this.#meta("recording"), this.row.recordHeaderSeconds * 1000);
      announce(t(format === "small" ? "recorder.began.small" : format === "s16" ? "recorder.began.16bit" : "recorder.began.exact"));
      this.#changed();
      listed.then(() => this.take === take && this.refresh()); // the list is read from the takes' small files: not before this one's is there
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
    const take = this.take;
    if (!take) return Promise.resolve();
    if (why && !take.reason) take.reason = why;
    return (this.stopping ??= (async () => {
      const s = /** @type {Sound} */ (this.sound);
      let r = { frames: Math.round(this.seconds * take.rate), bytes: this.state.bytes, gaps: 0, doubles: 0, grown: 0 };
      try {
        const closed = this.#ask("closed", null, [], take.name);
        if (take.media) {
          const { media, dest } = take.media;
          await new Promise((resolve) => {
            media.addEventListener("stop", resolve, { once: true });
            media.stop();
          });
          s.engine.node.disconnect(dest);
          this.worker.postMessage({ type: "close", name: take.name });
        } else {
          // The audio thread ends the tap only while it runs: a stopped sound has the worker close the take itself.
          const ended = await Promise.race([s.engine.untap(), new Promise((res) => setTimeout(() => res(null), 3000))]);
          if (!ended) this.worker.postMessage({ type: "close", name: take.name, force: true });
        }
        r = await closed;
      } catch (err) {
        // the worker failed: the take ends here all the same, with what the worker last said
        this.state.problem = plainly(String(/** @type {any} */ (err)?.message ?? err));
        take.reason ||= "error";
      }
      clearInterval(take.timer);
      take.counts = r;
      const end = take.format === "small" ? this.seconds : r.frames / take.rate;
      for (const id of [...take.open.keys()]) this.#transport(id, false, end);
      this.take = null;
      this.last = take;
      this.stopping = null;
      Object.assign(this.state, { recording: false, seconds: end, bytes: r.bytes, reason: take.reason });
      await this.#meta(take.reason ? "stopped" : "done", take, end);
      announce(take.reason ? t("recorder.ended.itself", { why: STOP_WORDS[/** @type {keyof typeof STOP_WORDS} */ (take.reason)] ?? take.reason, length: sayLength(end) }) : t("recorder.ended", { length: sayLength(end), size: sayBytes(r.bytes) }));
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
    const take = this.take;
    const s = this.sound;
    if (!take || !s) return null;
    // the sound heard at this moment was made the output's delay ago
    const when = at ?? (s.frameOfTime(s.ctx.currentTime - this.delayMs / 1000) - take.first) / take.rate;
    const m = { at: at3(Math.max(0, Math.min(when, this.seconds))), label: label ?? t("recorder.marker.named", { number: (take.marked += 1) }) };
    take.markers.push(m);
    if (label === undefined) announce(t("recorder.marker.at", { marker: m.label, time: sayLength(m.at) }));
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
    const take = this.take;
    if (!take || v[0] < take.first) return;
    const s = /** @type {Sound} */ (this.sound);
    // as the engine says it, not as the last frame saw it: a page in the background draws none
    if (this.rig) for (const line of creditsHeard(this.rig, (m) => (s.engine.reading(s.made.get(m.id)?.blocks[0] ?? 0)?.state ?? 0) > 0)) take.credits.add(line);
    take.phones ||= !!this.rig && forPhones(this.rig);
    this.peaks.add(v);
    if (v[0] - take.column < take.rate) return;
    take.column += take.rate;
    const m = this.peaks.mean(0);
    take.strip.low.push(lv3(lightOfLevel(m.low)));
    take.strip.mid.push(lv3(lightOfLevel(m.mid)));
    take.strip.high.push(lv3(lightOfLevel(m.high)));
    this.#changed();
  }

  /**
   * A deck starts or stops: its entry in the list of what was played opens or closes.
   * @param {string} id
   * @param {boolean} playing
   * @param {number} [at] Seconds of the take; left out, now.
   */
  #transport(id, playing, at = this.seconds) {
    const take = this.take;
    if (!take) return;
    const was = take.open.get(id);
    if (was) {
      was.to = at3(at);
      take.open.delete(id);
    }
    const m = this.rig?.get(id);
    // an outside input has no track: its name stands for what came through it, with no fingerprint
    const line = !!m && LINES.has(m.type);
    if (!playing || (!line && !m?.deck?.track?.loaded)) return;
    const entry = { deck: m.spec.deck ?? id, title: line ? kindWords(m.type) : m.deck.track.title, fingerprint: line ? "" : m.deck.track.id, from: at3(at), to: /** @type {number | null} */ (null) };
    take.played.push(entry);
    take.open.set(id, entry);
  }

  /** The desk changed: a deck that left closes its entry; a take stops when no recorder that is on stands on the desk. */
  #desk() {
    const take = this.take;
    const rig = this.rig;
    if (!take || !rig) return;
    for (const id of [...take.open.keys()]) if (!rig.get(id)) this.#transport(id, false);
    if (![...rig.modules.values()].some((m) => m.type === "recorder" && m.on)) this.stop("module");
  }

  /**
   * Writes the take's sidecar (takes/<name>.json).
   * @param {string} state
   * @param {any} [take]
   * @param {number} [seconds]
   */
  #meta(state, take = this.take, seconds = this.seconds) {
    if (!take) return Promise.resolve();
    const c = take.counts ?? {};
    const json = {
      version: 1,
      name: take.name,
      format: take.format,
      mime: take.format === "small" ? take.mime : take.format === "s16" ? "audio/wav; 16-bit PCM" : "audio/wav; 32-bit float",
      file: `${take.name}.${take.ext}`,
      sampleRate: take.rate,
      channels: 2,
      bits: take.format === "s16" ? 16 : take.format === "f32" ? 32 : null,
      exact: take.format === "f32",
      frames: take.format === "small" ? null : Math.round(seconds * take.rate),
      seconds: at3(seconds),
      bytes: c.bytes ?? this.state.bytes,
      startedAt: take.startedAt,
      state,
      stopReason: take.reason,
      dither: take.format === "s16" ? { kind: "tpdf", by: "signal-core write_wav 0.1.1 (web-audio-kit eng_wav16)", rule: "clip(round_half_even((x + d / 32768) * 32767))", seed: take.seed, pieceFrames: this.row.recordPieceFrames, pieceSeed: "seed + piece number, from 0", lastPieceFrames: c.lastPieceFrames ?? null, lastPiece: "the last piece was dithered as lastPieceFrames frames (null: every piece whole); storage that ran out may have kept fewer of them" } : null,
      firstFrame: take.first,
      gaps: c.gaps ?? 0,
      doubles: c.doubles ?? 0,
      grown: c.grown ?? 0,
      played: take.played.map((/** @type {any} */ p) => ({ ...p, to: p.to ?? null })),
      markers: take.markers,
      credits: [...take.credits],
      phones: take.phones,
      strip: { perSecond: 1, ...take.strip },
    };
    return this.#ask("meta-done", { type: "meta", name: take.name, json: JSON.stringify(json), final: state !== "recording" }, [], take.name).catch(() => {});
  }

  /**
   * Takes in a sound that another part of the app wrote among the takes (the sound workshop): its small file, and the list again.
   * @param {string} name @param {{ seconds: number, rate: number, channels: number, frames: number, bytes: number }} made
   * @param {{ credits?: readonly string[], phones?: boolean }} [from] What goes with the takes it was made from: the credits it owes, and whether it is made for headphones.
   */
  async adopt(name, { seconds, rate, channels, frames, bytes }, { credits = [], phones = false } = {}) {
    const json = { version: 1, name, format: "s16", mime: "audio/wav; 16-bit PCM", file: `${name}.wav`, sampleRate: rate, channels, bits: 16, exact: false, frames, seconds: at3(seconds), bytes, startedAt: new Date().toISOString(), state: "stopped", stopReason: "", dither: { kind: "tpdf", by: "web-audio-kit workshop.js" }, gaps: 0, doubles: 0, grown: 0, played: [], markers: [], credits: [...credits], phones };
    await this.#ask("meta-done", { type: "meta", name, json: JSON.stringify(json), final: true }, [], name);
    await this.refresh();
  }

  /** The folder of takes in the origin's private storage (room.js). */
  folder() {
    return privateFolder(this.takes);
  }

  /** Deletes every take of the folder: a practice desk begins with none, also after one whose page closed in the middle of a lesson. */
  async clear() {
    if (!this.caps.privateFiles) return;
    const dir = /** @type {any} */ (await this.folder());
    for await (const name of dir.keys()) await dir.removeEntry(name).catch(() => {}); // one that another page still writes stays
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
      list.push({ name: j.name, format: j.format, file: j.file, seconds: j.state === "recording" && j.name === this.take?.name ? this.state.seconds : j.seconds, bytes: file?.size ?? 0, state: j.state, stopReason: j.stopReason ?? "", startedAt: j.startedAt, markers: j.markers?.length ?? 0, played: j.played?.length ?? 0, credits: j.credits ?? [], phones: j.phones === true });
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
   * Gives a take's file to the person (download.js): the sound, or (`list`) the sidecar with what was played and the markers.
   * @param {string} name
   * @param {boolean} [list]
   */
  async download(name, list = false) {
    const info = this.list.find((x) => x.name === name);
    if (!info) return;
    const fname = list ? `${name}.json` : info.file;
    download(fname, await (await (await this.folder()).getFileHandle(fname)).getFile());
  }

  /** A take's two files as they lie in storage: its sound, and its sidecar with what was played, the markers and the credits it owes. @param {string} name @returns {Promise<File[]>} */
  async files(name) {
    const info = this.list.find((x) => x.name === name);
    if (!info) return [];
    const from = await this.folder();
    return Promise.all([info.file, `${name}.json`].map(async (f) => (await from.getFileHandle(f)).getFile()));
  }

  /**
   * Saves a take (its sound and its sidecar, side by side) into a folder the person picks (download.js, saveInFolder), streamed
   * from storage.
   * @param {string} name
   */
  async save(name) {
    const files = this.caps.folderSave ? await this.files(name) : [];
    if (!files.length) return false;
    await saveInFolder(files, "patchdeck-takes");
    announce(t("recorder.saved", { take: name }));
    return true;
  }

  /** Deletes a take and its sidecar from the device's storage. @param {string} name */
  async remove(name) {
    const info = this.list.find((x) => x.name === name);
    if (!info || name === this.take?.name) return;
    const dir = await this.folder();
    for (const f of [info.file, `${name}.json`]) await dir.removeEntry(f).catch(() => {});
    announce(t("recorder.deleted", { take: name }));
    await this.refresh();
  }
}

