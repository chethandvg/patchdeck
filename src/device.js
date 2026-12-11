// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The device module (DJ build plan, 8.6): everything that can differ between devices lives here and
// nowhere else. The sound part (starting sound on a tap, the "playback" session, starting again,
// the output delay, the memory per track, the loading chunks) is web-audio-kit's and is used as it
// is; this file adds what the app needs besides: reading files and folders, keeping access to them,
// lasting storage, keeping the screen awake, and the largest file a device reads.
// - A difference is found by checking what the browser can do, never by its name.
// - Limits are values in one settings table (web-audio-kit's rows plus the app's columns): a result
//   from a new device changes a value there, not code.

import { SETTINGS, capabilities as soundCapabilities, deviceClass, engineLimits, samplesOf, settings as soundSettings } from "@chethandvg/web-audio-kit/device.js";

export { askPlayback, deviceClass, engineLimits, outputDelay, setOutputOffset, startFromTap, watchSound } from "@chethandvg/web-audio-kit/device.js";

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
 * @property {number} analysisStallSeconds A worker that analyses a track and gives no sign (progress,
 *   a result, an error) for this long has failed: it is ended and the next track goes on. Progress
 *   comes every tenth of a track; the last step (the tempo and the key) gives none, so it is waited
 *   for this long plus one second for each second analysed (analysisSeconds). A guess, longer on a
 *   small device; not measured on a phone.
 */

/** @typedef {import("@chethandvg/web-audio-kit/device.js").DeviceSettings & AppSettings} Settings */

/** @type {Readonly<Record<"standard" | "small", Readonly<AppSettings>>>} */
const APP_COLUMNS = Object.freeze({
  standard: Object.freeze({ maxFileMB: 1024, analysisSeconds: 120, analysisMB: 1280, analysisStallSeconds: 60 }),
  small: Object.freeze({ maxFileMB: 256, analysisSeconds: 60, analysisMB: 640, analysisStallSeconds: 120 }),
});

/** The one settings table: one row per kind of device. @type {Readonly<Record<"standard" | "small", Readonly<Settings>>>} */
export const TABLE = Object.freeze({
  standard: Object.freeze({ ...SETTINGS.standard, ...APP_COLUMNS.standard }),
  small: Object.freeze({ ...SETTINGS.small, ...APP_COLUMNS.small }),
});

/**
 * This device's row of the table, with the person's own output offset and any `override`.
 * @param {Partial<Settings>} [override]
 * @param {{ nav?: any, store?: Storage | null }} [where]
 * @returns {Settings}
 */
export function deviceSettings(override = {}, where = {}) {
  return /** @type {Settings} */ (soundSettings({ ...APP_COLUMNS[deviceClass(where.nav)], ...override }, where));
}

/**
 * What this browser offers, checked by looking, not by name: the sound part and the app's part.
 * @param {any} [g] The global object.
 */
export function capabilities(g = globalThis) {
  const nav = g.navigator ?? {};
  const input = g.HTMLInputElement?.prototype ?? {};
  const item = g.DataTransferItem?.prototype ?? {};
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
    moduleWorker: typeof g.Worker === "function",
    /** A decoder that needs no sound to start and decodes at a rate of our choice (the analysis's). */
    offlineDecoder: typeof g.OfflineAudioContext === "function",
  };
}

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
 * Whether a file is small enough to read into memory here.
 * @param {{ size: number }} file
 * @param {Settings} row
 */
export const fitsMemory = (file, row) => file.size <= row.maxFileMB * 1024 * 1024;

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
 * Files whose sound the app can try to read: by their type, or by their name where the device
 * gives no type. Whether the browser can really decode one is found by trying (decodeFile).
 */
export const MUSIC_EXTENSIONS = Object.freeze(["mp3", "m4a", "aac", "wav", "wave", "flac", "ogg", "oga", "opus", "weba", "webm", "mp4", "m4v", "mov", "aif", "aiff", "aifc", "caf", "mka", "mkv", "3gp"]);

/** @param {{ name: string, type?: string }} file */
export function isMusic(file) {
  if (/^(audio|video)\//.test(file.type ?? "")) return true;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return file.name.includes(".") && MUSIC_EXTENSIONS.includes(ext);
}

/** The rows of the table, by name (for the tests and the settings page). */
export { SETTINGS };
