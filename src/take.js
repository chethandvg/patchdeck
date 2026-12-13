// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A take of the recorder as a WAV file written piece by piece, never held whole in memory (DJ build plan,
// 5.8 and 8.4). Pure code: the file is any object with write, truncate, flush, close, size and read (the
// recorder's worker hands it a handle of the origin's private storage; the tests a stand-in).
//   f32  the master exactly as heard: the engine's 32-bit floats as they are (WAVE_FORMAT_IEEE_FLOAT, an
//        18-byte fmt chunk and a fact chunk: a 58-byte header)
//   s16  16-bit: signal-core's write_wav (through the engine's eng_wav16), one piece at a time, each piece
//        with a seed of its own (the take's seed plus the piece's number): every sample is
//        clip(round_half_even((x + d/32768) * 32767)), d its TPDF dither. The standard 44-byte header. The
//        dither of a piece depends on its length, so the take says how many frames its last piece was made
//        of (lastPieceFrames): storage that ran out may have kept fewer of them.
// The header is written first with no length and brought up to date every few seconds, so a take whose page
// closed keeps all but those seconds (recover). Full storage, an error and the 4 GiB limit of a WAV file end a
// take the same way: whole frames kept, the header made to match, the file closed, the reason given.

/** @typedef {"f32" | "s16"} Format */
/**
 * @typedef {object} TakeFile What a take is written to.
 * @property {(bytes: Uint8Array, at: number) => number} write Writes at a byte offset (throws when storage is full).
 * @property {(bytes: number) => void} truncate
 * @property {() => void} flush
 * @property {() => void} close
 * @property {() => number} size
 * @property {(into: Uint8Array, at: number) => number} read
 */

export const CHANNELS = 2;
/** Bytes of the header before the samples. @param {Format} format */
export const headerBytes = (format) => (format === "s16" ? 44 : 58);
/** Bytes of one stereo frame. @param {Format} format */
export const frameBytes = (format) => (format === "s16" ? 4 : 8);
/** The largest number a WAV file's sizes hold: 4 GiB less one byte. */
export const WAV_LIMIT = 2 ** 32 - 1;
/**
 * The most frames a take of `format` holds: its RIFF size (the file less 8 bytes) must fit 32 bits. At 48 kHz a
 * float take stops at 3 h 6 min 24 s, a 16-bit take at 6 h 12 min 49 s (computed).
 * @param {Format} format
 */
export const maxFrames = (format) => Math.floor((WAV_LIMIT - (headerBytes(format) - 8)) / frameBytes(format));
/** Bytes a second at `rate`. @param {Format | "small"} format @param {number} rate @param {number} [smallBits] */
export const bytesPerSecond = (format, rate, smallBits = 192000) => (format === "small" ? smallBits / 8 : rate * frameBytes(format));

const MIB = 1048576;
/**
 * The room a take's sidecar keeps while the take records (bytes): enough for what was played, the markers and the strip
 * of the longest take a WAV file holds (6 h 12 min of 16-bit at 48 kHz: its strip is about 18 bytes a second, 393 KiB),
 * so that its rewrites never need more storage, also once storage has run out.
 */
export const SIDECAR_ROOM = 512 * 1024;
const LITTLE = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/**
 * The file's header for `frames` stereo frames.
 * @param {{ format: Format, sampleRate: number, frames: number }} take
 * @returns {Uint8Array}
 */
export function wavHeader({ format, sampleRate, frames }) {
  const s16 = format === "s16";
  const head = headerBytes(format);
  const data = frames * frameBytes(format);
  const b = new Uint8Array(head);
  const v = new DataView(b.buffer);
  const tag = (at, text) => [...text].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
  tag(0, "RIFF");
  v.setUint32(4, head - 8 + data, true);
  tag(8, "WAVEfmt ");
  v.setUint32(16, s16 ? 16 : 18, true);
  v.setUint16(20, s16 ? 1 : 3, true); // 1 integer PCM, 3 IEEE float
  v.setUint16(22, CHANNELS, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * frameBytes(format), true);
  v.setUint16(32, frameBytes(format), true);
  v.setUint16(34, s16 ? 16 : 32, true);
  if (s16) {
    tag(36, "data");
    v.setUint32(40, data, true);
  } else {
    v.setUint16(36, 0, true); // no extension
    tag(38, "fact");
    v.setUint32(42, 4, true);
    v.setUint32(46, frames, true); // frames per channel
    tag(50, "data");
    v.setUint32(54, data, true);
  }
  return b;
}

/** A float take's samples as their bytes, little-endian. @param {Float32Array} x */
const floatBytes = (x) => {
  if (LITTLE) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  const b = new Uint8Array(x.byteLength);
  const v = new DataView(b.buffer);
  x.forEach((s, i) => v.setFloat32(4 * i, s, true));
  return b;
};

/**
 * signal-core's 16-bit writer on an instance of the engine's WebAssembly (eng_pcm_ptr and eng_wav16), for the
 * recorder's worker and the tests alike: file(x, seed) is the WAV file of the interleaved stereo frames x, pcm16
 * the same without its 44-byte header. Each gives a view of the instance's memory, good until the next call.
 * @param {any} x The instance's exports.
 * @param {number} rate
 */
export function wav16Of(x, rate) {
  const file = (/** @type {Float32Array} */ f, /** @type {number} */ seed) => {
    const n = f.length / 2;
    const p = x.eng_pcm_ptr(n); // it may grow the memory: the views are made after it
    if (!p) throw new Error("the 16-bit writer refused a piece");
    new Float32Array(x.memory.buffer, p, 2 * n).set(f);
    const at = x.eng_wav16(n, rate, seed);
    if (!at) throw new Error("the 16-bit writer refused a piece");
    return new Uint8Array(x.memory.buffer, at - 44, 44 + 4 * n);
  };
  return { file, pcm16: (/** @type {Float32Array} */ f, /** @type {number} */ seed) => file(f, seed).subarray(44) };
}

/** Whether an error says that storage is full. @param {any} err */
export const isFull = (err) => err?.name === "QuotaExceededError" || /quota|space|full/i.test(String(err?.message ?? ""));

/**
 * Writes one take. push() each buffer of the recording tap as it comes; finish() at the end. Gaps and doubles in
 * the engine's frames are counted (both must stay 0; the samples are written as they come).
 */
export class TakeWriter {
  /**
   * @param {TakeFile} file
   * @param {object} o
   * @param {Format} o.format
   * @param {number} o.sampleRate
   * @param {number} [o.pieceFrames] 16-bit: frames per piece of signal-core's writer.
   * @param {number} [o.seed] 16-bit: the take's seed; piece k is dithered with seed + k.
   * @param {number} [o.headerSeconds] How often the header is brought up to date.
   * @param {(x: Float32Array, seed: number) => Uint8Array} [o.pcm16] 16-bit samples of interleaved stereo frames (signal-core's write_wav without its header).
   * @param {number} [o.limitFrames] The most frames (maxFrames by default; less in a test).
   */
  constructor(file, { format, sampleRate, pieceFrames = 32768, seed = 0, headerSeconds = 10, pcm16, limitFrames = maxFrames(format) }) {
    if (format === "s16" && !pcm16) throw new Error("a 16-bit take needs its writer (pcm16)");
    this.file = file;
    this.format = format;
    this.sampleRate = sampleRate;
    this.pieceFrames = pieceFrames;
    this.seed = seed;
    this.pcm16 = pcm16;
    this.limitFrames = limitFrames;
    this.head = headerBytes(format);
    this.fb = frameBytes(format);
    this.everyFrames = Math.max(1, Math.round(headerSeconds * sampleRate));
    /** Frames on the file (16-bit: in whole pieces so far) and frames taken in (the piece still being filled too). */
    this.frames = 0;
    this.taken = 0;
    this.pieces = 0;
    this.piece = format === "s16" ? new Float32Array(CHANNELS * pieceFrames) : null;
    this.inPiece = 0;
    /** 16-bit: the frames the last piece on the file was made of (its dither depends on them; the file may hold fewer). */
    this.lastPieceFrames = 0;
    this.patchedAt = 0;
    /** The tap's counts: gaps and doubles in the engine's frames, the buffers the audio thread made anew, the engine frame of the first frame. */
    this.counts = { gaps: 0, doubles: 0, grown: 0, firstFrame: -1, next: -1 };
    /** @type {string} why the take stopped by itself: "full", "limit" or "error"; "" while it runs or after finish() */
    this.stopped = "";
    this.error = "";
    this.closed = false;
    file.write(wavHeader({ format, sampleRate, frames: 0 }), 0);
  }

  /** Bytes on the file. */
  get bytes() {
    return this.head + this.frames * this.fb;
  }

  /**
   * One buffer of the tap: `frames` stereo frames from engine frame `frame`, interleaved.
   * @param {{ frame: number, frames: number, data: Float32Array, grown?: number }} m
   * @returns {boolean} false once the take has stopped (full storage, an error or the size limit).
   */
  push({ frame, frames, data, grown = 0 }) {
    if (this.stopped || this.closed) return false;
    const c = this.counts;
    c.grown = grown;
    if (frames <= 0) return true;
    if (c.next >= 0 && frame !== c.next) frame > c.next ? (c.gaps += 1) : (c.doubles += 1);
    if (c.firstFrame < 0) c.firstFrame = frame;
    c.next = frame + frames;
    let n = Math.min(frames, this.limitFrames - this.taken);
    const x = data.subarray(0, CHANNELS * n);
    try {
      if (this.format === "f32") this.#write(floatBytes(x), n);
      else {
        for (let o = 0; o < n; ) {
          const k = Math.min(n - o, this.pieceFrames - this.inPiece);
          /** @type {Float32Array} */ (this.piece).set(x.subarray(CHANNELS * o, CHANNELS * (o + k)), CHANNELS * this.inPiece);
          this.inPiece += k;
          o += k;
          if (this.inPiece === this.pieceFrames) this.#flushPiece();
        }
      }
      this.taken += n;
      if (this.taken - this.patchedAt >= this.everyFrames) this.#patch();
      if (this.taken >= this.limitFrames) return this.#stop("limit");
    } catch (err) {
      return this.#stop(isFull(err) ? "full" : "error", err);
    }
    return true;
  }

  /** Writes `frames` frames' bytes after those on the file. @param {Uint8Array} bytes @param {number} frames */
  #write(bytes, frames) {
    this.file.write(bytes, this.bytes);
    this.frames += frames;
  }

  /** Writes the 16-bit piece filled so far (signal-core's writer, seed + its number), and starts the next. */
  #flushPiece() {
    if (!this.inPiece) return;
    const n = (this.lastPieceFrames = this.inPiece);
    const x = /** @type {Float32Array} */ (this.piece).subarray(0, CHANNELS * n);
    this.#write(/** @type {(x: Float32Array, seed: number) => Uint8Array} */ (this.pcm16)(x, this.seed + this.pieces), n);
    this.pieces += 1;
    this.inPiece = 0;
  }

  /** Brings the header up to the frames on the file, and makes it last. */
  #patch() {
    this.file.write(wavHeader({ format: this.format, sampleRate: this.sampleRate, frames: this.frames }), 0);
    this.file.flush();
    this.patchedAt = this.taken;
  }

  /**
   * Ends the take by itself: at the size limit after what it took in; on full storage or an error with what is on
   * the file, cut to whole frames. Either way the header is made to match and the file closed.
   * @param {string} why
   * @param {any} [err]
   */
  #stop(why, err) {
    this.stopped = why;
    this.error = err ? String(err?.message ?? err) : "";
    if (why === "limit") this.#end();
    else this.#close(true);
    return false;
  }

  /** The 16-bit piece still being filled is written, then the file closed; full storage meanwhile keeps what is on it. */
  #end() {
    try {
      if (this.format === "s16") this.#flushPiece();
      this.#close(false);
    } catch (err) {
      this.stopped = isFull(err) ? "full" : "error";
      this.error = String(/** @type {any} */ (err)?.message ?? err);
      this.#close(true);
    }
  }

  /** @param {boolean} cut A write failed: keep the whole frames the file holds (it may hold part of that write). */
  #close(cut) {
    if (this.closed) return;
    this.closed = true;
    const { file } = this;
    try {
      if (cut) {
        this.frames = Math.max(0, Math.floor((file.size() - this.head) / this.fb));
        // a 16-bit piece refused before its first frame: the last piece on the file is the whole one before it
        if (this.piece && this.frames <= this.pieces * this.pieceFrames) this.lastPieceFrames = this.pieces ? this.pieceFrames : 0;
      }
      file.truncate(this.bytes);
      file.write(wavHeader({ format: this.format, sampleRate: this.sampleRate, frames: this.frames }), 0);
      file.flush();
    } catch (err) {
      this.error ||= String(/** @type {any} */ (err)?.message ?? err);
    } finally {
      file.close();
    }
  }

  /**
   * Ends the take from outside (the room left fell under the margin): what it took in is kept, as at the end.
   * @param {string} why
   */
  halt(why) {
    if (!this.closed) {
      this.stopped = why;
      this.#end();
    }
    return this.finish();
  }

  /** The end of the take: the 16-bit piece still being filled is written, the header made to match, the file closed. */
  finish() {
    if (!this.closed) this.#end();
    return { frames: this.frames, bytes: this.bytes, reason: this.stopped, error: this.error, lastPieceFrames: this.lastPieceFrames, ...this.counts };
  }
}

/**
 * Mends a take that never finished (its page closed while it recorded): whole frames kept, the header made to
 * match the file. Gives the frames it holds.
 * @param {TakeFile} file
 * @param {{ format: Format, sampleRate: number }} take
 */
export function recover(file, { format, sampleRate }) {
  const head = headerBytes(format);
  const frames = Math.max(0, Math.floor((file.size() - head) / frameBytes(format)));
  file.truncate(head + frames * frameBytes(format));
  file.write(wavHeader({ format, sampleRate, frames }), 0);
  file.flush();
  file.close();
  return frames;
}

/**
 * What the header of a WAV file says: its format, rate and frames, or null for a header this module does not write.
 * @param {Uint8Array} b At least its first 58 bytes.
 */
export function readHeader(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const text = (at) => String.fromCharCode(...b.subarray(at, at + 4));
  if (b.length < 44 || text(0) !== "RIFF" || text(8) !== "WAVE") return null;
  const format = v.getUint16(20, true) === 1 ? "s16" : v.getUint16(20, true) === 3 ? "f32" : "";
  if (!format) return null;
  const head = headerBytes(/** @type {Format} */ (format));
  if (b.length < head) return null;
  return { format, sampleRate: v.getUint32(24, true), channels: v.getUint16(22, true), riff: v.getUint32(4, true), data: v.getUint32(head - 4, true), frames: v.getUint32(head - 4, true) / frameBytes(/** @type {Format} */ (format)), head };
}

/** A size in MiB, said: "612 MiB", "1.4 GiB". @param {number} bytes */
export const sayBytes = (bytes) => (bytes >= 1024 * MIB ? `${(bytes / (1024 * MIB)).toFixed(1)} GiB` : `${Math.round(bytes / MIB)} MiB`);

/** A length in words: "2 h 10 min", "4 min", "35 s". @param {number} seconds */
export const sayLength = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return s >= 60 ? `${Math.floor(s / 60)} min` : `${s} s`;
};

/**
 * What a format takes an hour, in words: "606 MiB an hour" (16-bit at 44.1 kHz), "1318 MiB an hour" (float at 48 kHz).
 * @param {Format | "small"} format
 * @param {number} rate
 * @param {number} [smallBits]
 */
export const sizeWords = (format, rate, smallBits) => `${Math.round((bytesPerSecond(format, rate, smallBits) * 3600) / MIB)} MiB an hour`;

/**
 * The size so far and the room left, in words: "612 MiB, room for about 2 h 10 min".
 * @param {number} bytes
 * @param {number} room Bytes left (Infinity when unknown).
 * @param {Format | "small"} format
 * @param {number} rate
 * @param {number} [smallBits]
 */
export const roomWords = (bytes, room, format, rate, smallBits) => `${sayBytes(bytes)}${Number.isFinite(room) ? `, room for about ${sayLength(room / bytesPerSecond(format, rate, smallBits))}` : ""}`;
