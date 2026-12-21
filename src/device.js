// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The device module (DJ build plan, 8.6): everything that can differ between devices lives here and
// nowhere else. The sound part (starting sound on a tap, the "playback" session, starting again,
// the output delay, the memory per track, the loading chunks, the routes of the headphone cue) is
// web-audio-kit's and is used as it is; this file adds what the app needs besides: reading files and
// folders, keeping access to them, lasting storage and what the browser says of its room, keeping the
// screen awake, the lock screen's controls, the largest file a device reads, the Library's copies, and
// the headphone route the person chose for this device, with each route in words, and the ways to turn the desk to
// landscape (the Rotate key) with the person's choice for this device.
// What can only be asked inside a worker is in device-worker.js, its second part.
// - A difference is found by checking what the browser can do, never by its name.
// - Limits are values in one settings table (web-audio-kit's rows plus the app's columns): a result
//   from a new device changes a value there, not code.

import { say } from "@chethandvg/design-system/units.js";
import { MIB } from "./room.js";
import { num, t, words } from "./text.js";
import { DEFAULT_ROUTE, ROUTES, SETTINGS, outputDelay, capabilities as soundCapabilities, deviceClass, engineLimits, samplesOf, settings as soundSettings } from "@chethandvg/web-audio-kit/device.js";

export { DEFAULT_ROUTE, ROUTES, askOutputs, askPlayback, audioOutputs, connectRoute, deviceClass, engineLimits, loopBars, loopFrames, loopRoom, outputDelay, routesHere, setOutputOffset, startFromTap, watchSound } from "@chethandvg/web-audio-kit/device.js";

/**
 * The app's columns of the settings table.
 * @typedef {object} AppSettings
 * @property {number} maxFileMB The largest file read into memory: the browser's decoder needs the whole
 *   file and its decoded sound at once. A guess until measured on each kind of device (no device has
 *   been measured with a file this large).
 * @property {number} analysisSeconds Track analysis finds the tempo and the key on this much of the
 *   start of a track (its peaks still cover all of it), which bounds the analysis worker's memory.
 *   Measured in node by track-analysis (analysis:WASM-MEMORY): with 120 s the worker stayed between
 *   135 and 139 MiB for rendered tracks of 5 to 60 minutes; with 60 s, 68 to 70 MiB. Real music can
 *   take more: Genesis took 262.6 MiB with 120 s (Node, 10 Dec 2026). Not measured on a phone.
 * @property {number} analysisMB The most memory (MiB) one track's analysis may take here, as analysis.js
 *   counts it (analysisBytes: every copy, as if none were freed before the end, and the worker). A track
 *   over it is not analysed here, nor one longer than a deck holds; its deck still plays it. The
 *   standard row lets a 16-bit WAV as long as a deck holds through (10 minutes: 1173.5 MiB, computed);
 *   the small row an MP3 as long as its deck holds (6 minutes at 192 kbit/s: 558.5 MiB) and a 16-bit
 *   WAV of 5 minutes (634.7 MiB), not one of 6 (715.5 MiB). Guesses for each kind of device until
 *   memory is measured on one. It does not count a deck's load of the same track running at the same
 *   time, which reads and decodes the file as well and comes on top: a load asks for its track's
 *   analysis only once the deck has the track, but an analysis already under way (the track was just
 *   added) runs on beside it.
 * @property {number} keepKeyDecks The most decks that keep their key at once (Keep key, level 5; the most decks a desk
 *   holds is the sound part's `decks`): each
 *   runs a key-keeping stage in the sound engine. Measured on the laptop (web-audio-kit's four-deck timing
 *   run): four key-kept decks take well under a quarter of a block on average, also with all four starting
 *   at once; the single worst block then reached 1.0 ms natively (38 % of a block at 48 kHz), and once 2.2 ms
 *   with the tempo moved on every block, so a device half as fast could miss a block when four decks jump
 *   at once. The standard row allows four. The small row's two is a guess for slower devices until one is
 *   measured; no phone has been measured.
 * @property {number} analysisStallSeconds A worker that analyses a track and gives no sign (progress,
 *   a result, an error) for this long has failed: it is ended and the next track goes on. Progress
 *   comes every tenth of a track; the last step (the tempo and the key) gives none, so it is waited
 *   for this long plus one second for each second analysed (analysisSeconds). A guess, longer on a
 *   small device; not measured on a phone.
 */

/**
 * The desk's columns of the settings table (level 7, the free desk). How many decks, effects units, pads, drum
 * machines and synths a desk may hold are the sound part's columns (`decks`, `fx`, `pads`, `drums`, `synths`: the
 * engine's blocks, which the Add list of the free desk counts, free.js addable), beside keepKeyDecks; a second
 * number with the same meaning could disagree with them.
 * @typedef {object} DeskSettings
 * @property {number} turnWaitMs How long the Rotate key waits, after the browser said it holds the screen in landscape (the
 *   Screen Orientation lock in full screen), for the window to become wider than high; if it does not, the page turns the
 *   desk itself. A phone turns its screen within about half a second (not measured here: no phone ran this); headless
 *   Chromium says it holds landscape and never turns (measured). A guess until a phone is measured.
 * @property {number} warnShare The share of a block's time (128 frames: 2.67 ms at 48 kHz) the audio thread may take
 *   on average before the page warns, once, in words (tooBusy): above it, the slowest blocks of the desk could pass
 *   the whole block and be heard as a gap. It is at most 0.9 divided by the ratio of the slowest block to the mean on
 *   the heaviest desk a row allows (the fullest desk the Add list offers, four decks on Keep key and the looper at
 *   work), so it warns while that block still fits nine tenths of the block, on any device that is slower in the same
 *   proportion; tests/unit/time/desk-time.test.mjs checks it (npm run test:time, alone). The slowest block there is the one that comes back in every
 *   stretch (the median of the largest block of each tenth of the run): the single slowest block of a run in Node
 *   holds pauses of the system that no desk causes. Measured on the laptop (Node, 12 Dec 2026, 18 750 blocks): mean
 *   372.5 µs, the slowest block of a stretch 1062.0 µs, 2.85 times the mean, so at most 0.9 / 2.85 = 0.32; 0.2 leaves
 *   room for a run that is slower in its peaks (it holds up to 4.5 times the mean; other runs gave 3.27 and 3.45). The
 *   audio thread took a mean of 368 µs a block (0.14) in Chromium and 379.6 µs (0.14) in Firefox for level 7 with the
 *   looper playing and recording and the recorder taking the master, under the warning. The small row's is the same until a small device
 *   is measured.
 */

/** @type {Readonly<Record<"standard" | "small", Readonly<DeskSettings>>>} */
const DESK_COLUMNS = Object.freeze({
  standard: Object.freeze({ warnShare: 0.2, turnWaitMs: 1000 }),
  small: Object.freeze({ warnShare: 0.2, turnWaitMs: 1000 }),
});

/**
 * The recorder's columns of the settings table (the recorder of level 7).
 * @typedef {object} RecSettings
 * @property {"f32" | "s16"} recordFormat The format a take starts in: "f32" is the master exactly as heard (32-bit
 *   float, 1318 MiB an hour at 48 kHz); "s16" is 16-bit (659 MiB an hour at 48 kHz, 606 MiB at 44.1 kHz), for a
 *   device with less room. A guess for the small row until a device with little storage is measured.
 * @property {number} recordPieceFrames A 16-bit take is made by signal-core's write_wav in pieces of this many
 *   frames, each dithered with a seed of its own (the take's seed plus the piece's number).
 * @property {number} recordHeaderSeconds The file's header is brought up to date this often (and the room left
 *   measured): a take whose page closed keeps all but at most this much, and is recovered at the next visit.
 * @property {number} recordMarginMB A take stops by itself, keeping what was written, once less than this much
 *   room is left in the browser's storage for this site.
 * @property {readonly string[]} smallTypes The small file's types, the first the browser's recorder takes.
 * @property {number} smallBitsPerSecond The small file's bit rate (192 kbit/s: about 82 MiB an hour).
 */

/** @type {Readonly<Record<"standard" | "small", Readonly<RecSettings>>>} */
const REC_COLUMNS = Object.freeze({
  standard: Object.freeze({ recordFormat: "f32", recordPieceFrames: 32768, recordHeaderSeconds: 10, recordMarginMB: 64, smallTypes: Object.freeze(["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/ogg;codecs=opus"]), smallBitsPerSecond: 192000 }),
  small: Object.freeze({ recordFormat: "s16", recordPieceFrames: 32768, recordHeaderSeconds: 10, recordMarginMB: 64, smallTypes: Object.freeze(["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/ogg;codecs=opus"]), smallBitsPerSecond: 192000 }),
});

/**
 * The Library's columns of the settings table (0.6: music kept on the device, tracks.js).
 * @typedef {object} LibSettings
 * @property {number} libraryMarginMB A copy is kept only while this much room stays free for this site after it, and one
 *   being written stops there: the room a take of the recorder needs is not given to copies. 2048 MiB is 1.55 h of an
 *   exact take at 48 kHz (1318 MiB an hour) on the standard row; the small row's 512 MiB is 46 minutes of a 16-bit take
 *   (659 MiB an hour; both computed). Guesses until a device with little storage is measured.
 * @property {number} libraryPieceMB A copy is written in pieces of this size, each read from the file and written before
 *   the next is read, so a large file is never held whole in memory, with the room left asked before each.
 */

/** @type {Readonly<Record<"standard" | "small", Readonly<LibSettings>>>} */
const LIB_COLUMNS = Object.freeze({
  standard: Object.freeze({ libraryMarginMB: 2048, libraryPieceMB: 8 }),
  small: Object.freeze({ libraryMarginMB: 512, libraryPieceMB: 4 }),
});

/** @typedef {import("@chethandvg/web-audio-kit/device.js").DeviceSettings & AppSettings & DeskSettings & RecSettings & LibSettings} Settings */

/** @type {Readonly<Record<"standard" | "small", Readonly<AppSettings>>>} */
const APP_COLUMNS = Object.freeze({
  standard: Object.freeze({ maxFileMB: 1024, analysisSeconds: 120, analysisMB: 1280, analysisStallSeconds: 60, keepKeyDecks: 4 }),
  small: Object.freeze({ maxFileMB: 256, analysisSeconds: 60, analysisMB: 640, analysisStallSeconds: 120, keepKeyDecks: 2 }),
});

/** The one settings table: one row per kind of device. @type {Readonly<Record<"standard" | "small", Readonly<Settings>>>} */
export const TABLE = Object.freeze({
  standard: Object.freeze({ ...SETTINGS.standard, ...APP_COLUMNS.standard, ...DESK_COLUMNS.standard, ...REC_COLUMNS.standard, ...LIB_COLUMNS.standard }),
  small: Object.freeze({ ...SETTINGS.small, ...APP_COLUMNS.small, ...DESK_COLUMNS.small, ...REC_COLUMNS.small, ...LIB_COLUMNS.small }),
});

/**
 * This device's row of the table, with the person's own output offset and any `override`.
 * @param {Partial<Settings>} [override]
 * @param {{ nav?: any, store?: Storage | null }} [where]
 * @returns {Settings}
 */
export function deviceSettings(override = {}, where = {}) {
  const row = deviceClass(where.nav);
  return /** @type {Settings} */ (soundSettings({ ...APP_COLUMNS[row], ...DESK_COLUMNS[row], ...REC_COLUMNS[row], ...LIB_COLUMNS[row], ...override }, where));
}

/**
 * Whether a worker can run a module (type "module"): the browser reads that option as it makes the worker, and an address
 * that is no address then stops it before it starts, so nothing runs.
 * @param {any} g The global object.
 */
function runsModules(g) {
  if (typeof g.Worker !== "function") return false;
  let reads = false;
  try {
    new g.Worker("blob://", {
      get type() {
        reads = true;
        return "module";
      },
    }).terminate();
  } catch {
    // the address is refused, as meant
  }
  return reads;
}

/**
 * What this browser offers, checked by looking, not by name: the sound part and the app's part.
 * @param {any} [g] The global object.
 */
export function capabilities(g = globalThis) {
  const nav = g.navigator ?? {};
  const input = g.HTMLInputElement?.prototype ?? {};
  const item = g.DataTransferItem?.prototype ?? {};
  const privateFiles = typeof nav.storage?.getDirectory === "function";
  const moduleWorker = runsModules(g);
  const touch = !!g.matchMedia?.("(any-pointer: coarse)").matches;
  return {
    ...soundCapabilities(g),
    /** Files picked with a handle that can be kept across visits. */
    filePicker: typeof g.showOpenFilePicker === "function",
    /** A whole folder, with a handle that can be kept across visits. */
    folderPicker: typeof g.showDirectoryPicker === "function",
    /** A folder picked through a file input: its files for this visit only. */
    folderInput: "webkitdirectory" in input,
    /** Dropped files with a handle that can be kept. */
    dropHandles: "getAsFileSystemHandle" in item,
    /** Dropped folders, read entry by entry. */
    dropEntries: "webkitGetAsEntry" in item,
    indexedDB: !!g.indexedDB,
    lastingStorage: typeof nav.storage?.persist === "function",
    wakeLock: !!nav.wakeLock,
    serviceWorker: !!nav.serviceWorker,
    fingerprint: !!g.crypto?.subtle,
    /** A worker that runs a module: track analysis runs in one. */
    moduleWorker,
    /** A decoder that needs no sound to start and decodes at a rate of our choice (the analysis's). */
    offlineDecoder: typeof g.OfflineAudioContext === "function",
    // --- the recorder and the visuals (level 7) ---
    /** The origin's private storage, where a take is written as it is recorded (a worker writes it; whether it can write a file as it grows, its probe says). */
    privateFiles,
    /** The browser's own recorder, for the small file (not exact). */
    mediaRecorder: typeof g.MediaRecorder === "function",
    /** A take saved into a folder the person picks (otherwise it is downloaded). */
    folderSave: typeof g.showDirectoryPicker === "function",
    /** A picture over the whole screen. */
    fullscreen: !!g.document?.fullscreenEnabled,
    // --- the Rotate key (0.6) ---
    /**
     * The browser can hold a screen that turns in landscape while the page is full screen (the Screen Orientation lock): full
     * screen, the lock and a touch screen are all needed. A computer's own screen does not turn, though its browser may have
     * the lock (Firefox refuses it with NotSupportedError; headless Chromium says it holds and the window stays as it was):
     * a press there would show full screen and leave it again.
     */
    orientationLock: touch && !!g.document?.fullscreenEnabled && typeof g.screen?.orientation?.lock === "function",
    /** A touch screen (any of the device's pointers is a finger): the Rotate key is offered there, whatever the window's shape. */
    touchScreen: touch,
    /** A window placed on another screen (window management); otherwise a window the person drags there. */
    screens: typeof g.getScreenDetails === "function",
    /** Pages of this site that talk to each other (the second screen's picture). */
    pagesTalk: typeof g.BroadcastChannel === "function",
    // --- the hardware controller (level 7): Web MIDI, which a browser offers only to a secure page (https, or this machine) ---
    /** MIDI controllers in and out (Chrome, Edge and Firefox on a computer, Chrome on Android; not Safari, nor any browser on an iPhone). */
    midi: typeof nav.requestMIDIAccess === "function" && g.isSecureContext !== false,
    // --- the Library (0.6) ---
    /** Copies of the person's music kept in the origin's private storage, written by a worker (reader.js): the Library's stored tracks. */
    keepCopies: privateFiles && moduleWorker,
    // --- save and share (0.6) ---
    /** A shared link packed with deflate-raw (the browser's CompressionStream), tried rather than looked up: some have the name and not the format. */
    compress: tried(() => new g.CompressionStream("deflate-raw")),
    /** A packed link unpacked (DecompressionStream with deflate-raw). */
    decompress: tried(() => new g.DecompressionStream("deflate-raw")),
    /** A QR code read by the device's camera: a page may ask for it only where it is secure (https, or this machine), and its frames are read in a module worker. */
    camera: typeof nav.mediaDevices?.getUserMedia === "function" && g.isSecureContext !== false && moduleWorker,
    /** A link put on the clipboard with Copy link; elsewhere the person copies it from its field. */
    clipboard: typeof nav.clipboard?.writeText === "function",
  };
}

/** Whether `make` runs without throwing (a capability tried, not looked up by name). @param {() => unknown} make */
const tried = (make) => {
  try {
    make();
    return true;
  } catch {
    return false;
  }
};

/** The camera that faces away from the person, for reading a QR code; the page stops its tracks when it is done. @param {any} [nav] @returns {Promise<MediaStream>} */
export const askCamera = (nav = globalThis.navigator) => nav.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });

/** Puts a text on the clipboard (Copy link). @param {string} text @param {any} [nav] */
export const copyText = (text, nav = globalThis.navigator) => nav.clipboard.writeText(text);

/** The time of one block of the engine (128 frames) at `sampleRate`, in ms. @param {number} sampleRate */
export const blockMs = (sampleRate) => (128 / sampleRate) * 1000;

/**
 * Words for a desk that asks too much of this device: the audio thread's mean `share` of a block's time over the
 * row's warnShare; null within it.
 * @param {number} share
 * @param {Settings} row
 */
export function tooBusy(share, row) {
  if (!(share > row.warnShare)) return null;
  return t("device.busy", { share: say.share(share), past: say.share(row.warnShare) });
}

/**
 * The small file's type: the first of the settings table's smallTypes the browser's recorder takes, or "" (no small file here).
 * @param {Settings} row
 * @param {any} [g]
 */
export const smallType = (row, g = globalThis) => (typeof g.MediaRecorder?.isTypeSupported === "function" ? (row.smallTypes.find((t) => g.MediaRecorder.isTypeSupported(t)) ?? "") : "");

/** True when the browser's decoder and our engine can run here at all (an audio thread). */
export const canPlay = (caps = capabilities()) => caps.audioContext && caps.audioWorklet;

/** True when tracks can be analysed here: a decoder at the analysis's rate and a worker for the work. */
export const canAnalyse = (caps = capabilities()) => caps.offlineDecoder && caps.moduleWorker && caps.indexedDB;

/**
 * A decoder that resamples to `rate` (an OfflineAudioContext: it decodes without the sound started).
 * @param {number} rate
 * @param {any} [g] The global object.
 * @returns {BaseAudioContext}
 */
export const decoderAt = (rate, g = globalThis) => new g.OfflineAudioContext(2, 1, rate);

/**
 * When the sample at context time `at` (seconds) is heard at the speaker, in page time (ms, as
 * performance.now() counts), from the browser's output timestamp (getOutputTimestamp: which context time is
 * at the output at which page time), plus the person's output offset (the settings table's outputOffsetMs).
 * Browsers fill that pair two ways (measured 11 Dec 2026, headless): Chromium's context time lags its clock
 * (currentTime) by about the output delay it reports (61 to 64 ms against 58, the pair 2 to 9 ms old), so the
 * pair says when a sample is heard; Firefox's pair is its clock moved back by its outputLatency on both sides
 * (48.08 ms each), so it says when a sample is made, and the reported delay (baseLatency and outputLatency) is
 * added. Which way is seen from the pair itself: how far its context time lags the clock beyond the pair's own
 * age; under half the reported delay, the delay is added. The answer is then taken from the pair alone, not
 * from the page's clock against currentTime, which a busy page reads at different moments. Without a
 * timestamp: the context's clock and the reported delay. Only as good as the browser's figures: with Bluetooth
 * on the owner's phone they were wrong (DJ build plan, section 17).
 * @param {AudioContext} ctx
 * @param {number} at
 * @param {Settings} row
 */
export function heardAt(ctx, at, row) {
  const { totalMs, offsetMs } = outputDelay(ctx, row);
  const ts = typeof ctx.getOutputTimestamp === "function" ? ctx.getOutputTimestamp() : null;
  const [when, playing] = [/** @type {number} */ (ts?.performanceTime), /** @type {number} */ (ts?.contextTime)];
  if (!(when > 0)) return performance.now() + (at - ctx.currentTime) * 1000 + totalMs;
  const reported = totalMs - offsetMs;
  const lag = (ctx.currentTime - playing) * 1000 - (performance.now() - when);
  return when + (at - playing) * 1000 + offsetMs + (lag < reported / 2 ? reported : 0);
}

/**
 * A sound at another sample rate, converted to `rate` by the browser's offline context (its own
 * resampler, the one decodeAudioData uses).
 * @param {{ sampleRate: number, channels: Float32Array[] }} sound
 * @param {number} rate
 * @param {any} [g] The global object.
 */
export async function resample({ sampleRate, channels }, rate, g = globalThis) {
  const frames = Math.max(1, Math.round((channels[0].length * rate) / sampleRate));
  const off = new g.OfflineAudioContext(channels.length, frames, rate);
  const buffer = off.createBuffer(channels.length, channels[0].length, sampleRate);
  channels.forEach((c, i) => buffer.copyToChannel(c, i));
  const source = off.createBufferSource();
  source.buffer = buffer;
  source.connect(off.destination);
  source.start();
  const out = await off.startRendering();
  return { sampleRate: rate, channels: channels.map((_c, i) => out.getChannelData(i)) };
}

/**
 * Asks once for lasting storage, so the browser keeps the track list when space runs short.
 * @returns {Promise<"granted" | "refused" | "absent">}
 */
export async function askLastingStorage(nav = globalThis.navigator) {
  if (typeof nav?.storage?.persist !== "function") return "absent";
  try {
    return (await nav.storage.persisted?.()) || (await nav.storage.persist()) ? "granted" : "refused";
  } catch {
    return "refused";
  }
}

/**
 * What the browser says of this site's storage now, never told by its name: whether it has promised to keep it
 * ("granted": it deletes nothing to make room, and not after days without a visit), has not ("refused": not asked yet,
 * or asked and not given) or cannot be asked ("absent"); and the bytes the site uses and may use (null where the
 * browser does not say). It asks for nothing: askLastingStorage does.
 * @param {any} [nav]
 * @returns {Promise<{ lasting: "granted" | "refused" | "absent", usage: number | null, quota: number | null }>}
 */
export async function storageState(nav = globalThis.navigator) {
  const storage = nav?.storage;
  /** @type {"granted" | "refused" | "absent"} */
  let lasting = "absent";
  /** @type {{ usage?: number, quota?: number } | undefined} */
  let estimate;
  try {
    if (typeof storage?.persist === "function" && typeof storage.persisted === "function") lasting = (await storage.persisted()) ? "granted" : "refused";
  } catch {
    // a browser that will not say has promised nothing
  }
  try {
    estimate = await storage?.estimate?.();
  } catch {
    // no figures
  }
  return { lasting, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null };
}

/**
 * Whether a file is small enough to read into memory here.
 * @param {{ size: number }} file
 * @param {Settings} row
 */
export const fitsMemory = (file, row) => file.size <= row.maxFileMB * MIB;

/**
 * A sound as a deck keeps it: its frames at its own `rate`, and its channels.
 * @typedef {{ frames: number, rate: number, channels: number }} Sound
 */

/**
 * The samples one deck holds here: web-audio-kit's memory per track (engineLimits' trackSamples).
 * Every check of a track's length counts against it as a deck keeps a track (the kit's samplesOf:
 * frames times channels, at most two, at the track's own rate), so that they agree: headerSound
 * before the file is read, the limit our own readers get (decodeFile's maxSamples) before they ask
 * for memory, and fitsDeck after decoding.
 * @param {Settings} row
 * @param {number} engineRate The engine's sample rate.
 */
export const deckRoom = (row, engineRate) => engineLimits(row, engineRate).trackSamples;

/**
 * The share of one deck's room here that a sound takes: more than 1 does not fit.
 * @param {Sound} sound
 * @param {Settings} row
 * @param {number} engineRate
 */
export const deckShare = (sound, row, engineRate) => samplesOf(sound.frames, sound.channels) / deckRoom(row, engineRate);

/**
 * A decoded track as a Sound.
 * @param {{ sampleRate: number, channels: Float32Array[] }} track
 * @returns {Sound}
 */
export const soundOf = (track) => ({ frames: track.channels[0].length, rate: track.sampleRate, channels: track.channels.length });

/** A length from a media element is an estimate for some files (an MP3 without a table of contents), and the browser's decoder may trim or pad: the header refuses only past this much more than a deck holds. */
const ESTIMATE_SLACK = 1.1;

/**
 * What a track will take of a deck by its header, counted as it will be decoded, before it is read:
 * a long compressed file (an hour of MP3 is under 60 MB) is then refused without decoding it whole.
 * Null when the header says nothing (fitsDeck checks the decoded track).
 * - An MP4 header (web-audio-kit's mp4Header) gives the length, the rate and the channels. The
 *   browser's decoder gives the engine's rate; our own readers (the row's ownReaders: Apple
 *   Lossless) keep the file's own rate, so their files are counted at the lower of the two (a
 *   browser that reads them gives the engine's rate) and exactly, and the readers then count at the
 *   file's own rate (decodeFile's maxSamples).
 * - A length alone (from a media element) is counted as stereo at the engine's rate.
 * @param {{ seconds: number | null, rate?: number | null, channels?: number | null, format?: string } | null} head
 * @param {Settings} row
 * @param {number} engineRate
 * @returns {Sound | null}
 */
export function headerSound(head, row, engineRate) {
  if (head?.seconds == null) return null;
  const own = !!head.rate && row.ownReaders.includes(head.format ?? "");
  const rate = own ? Math.min(Number(head.rate), engineRate) : engineRate;
  return { frames: Math.round((head.seconds * rate) / (own ? 1 : ESTIMATE_SLACK)), rate, channels: head.channels ?? 2 };
}

/**
 * Whether this browser plays sound of a media type (web-audio-kit's soundFormat gives it): asked of
 * an audio element (canPlayType), never told by the browser's name. True or false; null where there
 * is no audio element to ask.
 * @param {string | null | undefined} type
 * @param {any} [doc]
 * @returns {boolean | null}
 */
export function playsType(type, doc = globalThis.document) {
  const el = doc?.createElement?.("audio");
  if (!type || typeof el?.canPlayType !== "function") return null;
  return el.canPlayType(type) !== "";
}

/**
 * Whether a decoded track fits one deck here (the memory per track of the settings table).
 * @param {{ sampleRate: number, channels: Float32Array[] }} track
 * @param {Settings} row
 * @param {number} engineRate The engine's sample rate.
 */
export const fitsDeck = (track, row, engineRate) => deckShare(soundOf(track), row, engineRate) <= 1;

/**
 * Read access to a kept file or folder: asks only when it is not granted yet, and only from a tap
 * (the browser shows its own question once per visit).
 * @param {any} handle A FileSystemHandle.
 * @param {boolean} ask True inside a tap's handler.
 * @returns {Promise<boolean>}
 */
export async function access(handle, ask) {
  try {
    if ((await handle.queryPermission?.({ mode: "read" })) === "granted") return true;
    return ask && (await handle.requestPermission?.({ mode: "read" })) === "granted";
  } catch {
    return false;
  }
}

/**
 * Keeps the screen awake while `on` (a deck plays), where the browser can: the lock is taken again
 * when the page comes back into view, since the browser lets it go when the page is hidden.
 * @param {any} [nav]
 * @param {any} [doc]
 */
export function screenAwake(nav = globalThis.navigator, doc = globalThis.document) {
  /** @type {any} */
  let lock = null;
  let want = false;
  const take = async () => {
    if (!want || lock || !nav?.wakeLock || doc?.visibilityState !== "visible") return;
    try {
      lock = await nav.wakeLock.request("screen");
      lock.addEventListener?.("release", () => (lock = null));
    } catch {
      lock = null; // refused (battery saver, a hidden page): the screen may sleep
    }
  };
  doc?.addEventListener?.("visibilitychange", take);
  return {
    /** @param {boolean} on */
    set(on) {
      want = on;
      if (on) take();
      else lock?.release?.().catch(() => {});
    },
    get held() {
      return !!lock;
    },
  };
}

/**
 * The lock screen's controls and a headset's keys (Media Session), where the browser has them: what plays is named, and
 * Play and Pause there call `play(true)` and `play(false)`. `show` says what plays now: a title (the leading deck's track),
 * or null when nothing does. Where the browser has none, show does nothing.
 * @param {(on: boolean) => void} play
 * @param {any} [g] The global object.
 */
export function lockScreen(play, g = globalThis) {
  const session = g.navigator?.mediaSession;
  const able = !!session && typeof g.MediaMetadata === "function";
  if (able) {
    for (const [action, on] of /** @type {const} */ ([["play", true], ["pause", false]])) {
      try {
        session.setActionHandler(action, () => play(on));
      } catch {
        // an action this browser does not know: its key is not offered
      }
    }
  }
  let shown = "";
  return {
    able,
    /** @param {{ title: string, artist: string, playing: boolean } | null} now */
    show(now) {
      if (!able) return;
      const key = now ? `${now.title}|${now.artist}` : "";
      if (key !== shown) session.metadata = now ? new g.MediaMetadata({ title: now.title, artist: now.artist }) : null;
      shown = key;
      session.playbackState = !now ? "none" : now.playing ? "playing" : "paused";
    },
  };
}

/**
 * Files whose sound the app can try to read: by their type, or by their name where the device
 * gives no type. Whether the browser can really decode one is found by trying (decodeFile).
 */
export const MUSIC_EXTENSIONS = Object.freeze(["mp3", "m4a", "aac", "wav", "wave", "flac", "ogg", "oga", "opus", "weba", "webm", "mp4", "m4v", "mov", "aif", "aiff", "aifc", "caf", "mka", "mkv", "3gp"]);

/** Those of them that hold a picture too, where the device gives a file no type. */
export const VIDEO_EXTENSIONS = Object.freeze(["mp4", "m4v", "mov", "webm", "mkv", "3gp"]);

/** A file's extension in small letters ("" for none). @param {{ name: string }} file */
const extensionOf = (file) => (file.name.includes(".") ? (file.name.toLowerCase().split(".").pop() ?? "") : "");

/** @param {{ name: string, type?: string }} file */
export function isMusic(file) {
  return /^(audio|video)\//.test(file.type ?? "") || MUSIC_EXTENSIONS.includes(extensionOf(file));
}

/**
 * Whether a file is a video (its sound is a small part of it, so the Library keeps a copy of one only when asked): by its
 * type, or by its name where the device gives no type.
 * @param {{ name: string, type?: string }} file
 */
export const isVideo = (file) => (file.type ? file.type.startsWith("video/") : VIDEO_EXTENSIONS.includes(extensionOf(file)));

/** The rows of the table, by name (for the tests and the settings page). */
export { SETTINGS };

// --- the headphone cue: where the headphones are heard (web-audio-kit's routes) ---------------------

/** @typedef {keyof typeof ROUTES} Route */

/**
 * Each route in plain words: its name on the key, and what it does (said under the choice).
 * @type {Readonly<Record<Route, { name: string, words: string }>>}
 */
export const ROUTE_WORDS = Object.freeze({
  master: words({ name: "device.route.master", words: "device.route.master.what" }),
  split: words({ name: "device.route.split", words: "device.route.split.what" }),
  four: words({ name: "device.route.four", words: "device.route.four.what" }),
  device: words({ name: "device.route.device", words: "device.route.device.what" }),
});

/** Bluetooth's delay in words (DJ build plan, section 17: the owner's Android phone, Bluetooth minus its speaker, three runs). */
export const BLUETOOTH_WORDS = t("device.bluetooth", { v: num(0.4) });
/** Said under the headphones' routes where the browser cannot choose an output for its sound (no Second device). */
export const NO_SECOND_OUTPUT = t("device.route.device.none");

/** Where the headphone choices are kept on this device: they are about its outputs, not about the desk. */
export const PHONES_KEYS = Object.freeze({ route: "patchdeck.route", sink: "patchdeck.sink" });

/**
 * The route the person chose on this device, if this device still offers it; else the default
 * (Master only: the speakers stay as they were; Split is chosen on purpose).
 * @param {readonly string[]} offered routesHere's list.
 * @param {Storage | null} [store]
 * @returns {Route}
 */
export function keptRoute(offered, store = localStore()) {
  const kept = /** @type {Route} */ (store?.getItem(PHONES_KEYS.route) ?? "");
  return offered.includes(kept) ? kept : DEFAULT_ROUTE;
}

/** The output the person chose for the headphones on a second device ("" for none yet). @param {Storage | null} [store] */
export const keptSink = (store = localStore()) => store?.getItem(PHONES_KEYS.sink) ?? "";

/**
 * Keeps a headphone choice of this device: the route, or the second device's output.
 * @param {keyof typeof PHONES_KEYS} name
 * @param {string} value
 * @param {Storage | null} [store]
 */
export function keepPhones(name, value, store = localStore()) {
  keepHere(PHONES_KEYS[name], value, store);
}

/**
 * Keeps a choice about this device under `key` (storage can be blocked: the choice then holds for this visit).
 * @param {string} key
 * @param {string} value
 * @param {Storage | null} [store]
 */
function keepHere(key, value, store = localStore()) {
  try {
    store?.setItem(key, value);
  } catch {
    // the choice holds for this visit
  }
}

/** The recorder's formats: the master exactly as heard (32-bit float), 16-bit, and the browser's own small file. */
export const RECORD_FORMATS = Object.freeze(["f32", "s16", "small"]);
/** Where the recorder's format is kept on this device (a take's size is about this device's room). */
export const RECORD_KEY = "patchdeck.recordFormat";

/**
 * The recorder's format this device keeps, else the settings table's.
 * @param {Settings} row
 * @param {Storage | null} [store]
 */
export function keptFormat(row, store = localStore()) {
  const kept = store?.getItem(RECORD_KEY) ?? "";
  return RECORD_FORMATS.includes(kept) ? kept : row.recordFormat;
}

/** Where the free desk is put as the page goes, while its last change is not kept yet (edit.js, keepLeft). */
/** The Rotate key's choice, kept for this device (a phone's shape is the device's, not the desk's): "1" for landscape. */
export const TURN_KEY = "patchdeck.turn";
/** Whether the person chose landscape on this device. @param {Storage | null} [store] */
export const keptTurn = (store = localStore()) => store?.getItem(TURN_KEY) === "1";
/** Keeps the Rotate key's choice on this device. @param {boolean} on @param {Storage | null} [store] */
export const keepTurn = (on, store = localStore()) => keepHere(TURN_KEY, on ? "1" : "0", store);
/**
 * Whether the Rotate key is offered: on every touch screen, in every window higher than wide (a phone, a tablet upright, an
 * upright window on a computer), and while landscape is chosen (so it can be turned back). A laptop's wide window gains
 * nothing: its desk is landscape already.
 * @param {{ touchScreen: boolean }} caps
 * @param {{ width: number, height: number }} screenBox The window, in the screen's directions.
 * @param {boolean} chosen
 */
export const offersTurn = (caps, screenBox, chosen) => chosen || caps.touchScreen || screenBox.height > screenBox.width;

/**
 * Calls `fn(on)` now and whenever it changes: whether a finger is the page's pointer (the design system's targets are
 * 56 px then, by the same media query as its token), so the page lays out for 56 px cells where whole hands are not
 * marked (a phone on its side takes the laptop form).
 * @param {(on: boolean) => void} fn
 */
export function watchFinger(fn, g = globalThis) {
  const finger = g.matchMedia?.("(pointer: coarse)");
  fn(!!finger?.matches);
  finger?.addEventListener("change", () => fn(finger.matches));
}

export const LEFT_KEY = "patchdeck.deskLeft";

/**
 * Keeps `json` at once, in the device's small storage that writes as it is called: a page that is going (closed,
 * reloaded) cannot finish a write to IndexedDB (a free desk written there on pagehide was lost in Chromium and Firefox,
 * measured), so the last change is put here and the next page takes it (takeLeft). Storage can be blocked: it is then lost.
 * @param {string} json @param {Storage | null} [store]
 */
export const keepLeft = (json, store = localStore()) => keepHere(LEFT_KEY, json, store);

/** What keepLeft kept, taken away as it is read; null for nothing. @param {Storage | null} [store] @returns {string | null} */
export function takeLeft(store = localStore()) {
  try {
    const json = store?.getItem(LEFT_KEY) ?? null;
    if (json !== null) store?.removeItem(LEFT_KEY);
    return json;
  } catch {
    return null;
  }
}

/** Keeps the recorder's format on this device. @param {string} format @param {Storage | null} [store] */
export const keepFormat = (format, store = localStore()) => keepHere(RECORD_KEY, format, store);

/** Where the person's choices for the Library are kept on this device: its order, the list shown and the Keep switch are about this device's screen and storage, not about a desk. */
export const LIBRARY_KEY = "patchdeck.library";

/**
 * What the person chose for the Library on this device; {} for nothing kept, or for what cannot be read.
 * @param {Storage | null} [store]
 * @returns {Record<string, unknown>}
 */
export function keptLibrary(store = localStore()) {
  try {
    const kept = JSON.parse(store?.getItem(LIBRARY_KEY) ?? "{}");
    return kept && typeof kept === "object" && !Array.isArray(kept) ? kept : {};
  } catch {
    return {};
  }
}

/**
 * Keeps the person's choices for the Library at once, in the storage that writes as it is called: a choice made a
 * moment before the page is loaded again was lost from IndexedDB (the Keep switch, measured in Chromium).
 * @param {Record<string, unknown>} view @param {Storage | null} [store]
 */
export const keepLibrary = (view, store = localStore()) => keepHere(LIBRARY_KEY, JSON.stringify(view), store);

/**
 * Whether this output is too late to cue by ear: its delay (the browser's figure plus the device's
 * offset) over the settings table's cueLateMs. A browser can report Bluetooth wrongly (8 ms on the
 * owner's phone), so BLUETOOTH_WORDS are shown as well.
 * @param {{ baseLatency?: number, outputLatency?: number }} ctx
 * @param {Settings} row
 * @returns {number | null} The delay in ms when it is too late, else null.
 */
export function tooLateToCue(ctx, row) {
  const { totalMs } = outputDelay(/** @type {any} */ (ctx), row);
  return totalMs > row.cueLateMs ? Math.round(totalMs) : null;
}

function localStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// --- the hardware controller: Web MIDI (capabilities().midi) -------------------------------------------

/**
 * Asks the browser for its MIDI ports, without system-exclusive messages (they need a stronger permission and
 * no control on the desk uses them). Call it from a tap (Connect): a browser may ask the person first.
 * @param {any} [nav]
 * @returns {Promise<any>} A MIDIAccess.
 */
export const askMidi = (nav = globalThis.navigator) => nav.requestMIDIAccess({ sysex: false });

/**
 * Whether this page may use MIDI already, so it can connect as it loads, with no question: the browser's own
 * answer from the permissions query; false where the browser cannot say (it does not know the name "midi").
 * @param {any} [nav]
 */
export async function midiGranted(nav = globalThis.navigator) {
  try {
    return (await nav.permissions?.query({ name: "midi" }))?.state === "granted";
  } catch {
    return false;
  }
}

/** The hardware controller's states in plain words. */
export const MIDI_WORDS = Object.freeze({
  none: t("device.midi.none"),
  ask: t("device.midi.ask"),
  asking: t("device.midi.asking"),
  denied: t("device.midi.denied"),
  noInput: t("device.midi.noinput"),
  noLights: t("device.midi.nolights"),
  /** @param {string} name */
  connected: (name) => t("device.midi.connected", { name }),
  /** @param {string} name */
  unplugged: (name) => t("device.midi.unplugged", { name }),
});
