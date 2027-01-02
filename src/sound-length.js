// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
// @ts-check
//
// How long a song is, from the first bytes of its own file: WAV, FLAC and MP3. Nothing is decoded and no player of the browser's is
// asked: a player may answer late or never (Safari on a simulated iPhone, now and then), and a song whose length is not known is
// not analysed before it is played.
// Forms: WAV, RIFF as in Microsoft's "Multimedia Programming Interface" (1991); FLAC, RFC 9639 section 8.2; MP3, the frame header of
// ISO/IEC 11172-3 section 2.4.1.3 and 13818-3, ID3v2.4 section 3.1 (the size of the tag before it), and the frame counts that encoders
// write into the first frame ("Xing" or "Info", "VBRI").

/** kbit/s of layer III by the header's four bits: MPEG-1, and MPEG-2 and 2.5. */
const RATES = [
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
];
const HERTZ = [44100, 48000, 32000];
/** How far into a file the first frame is looked for, and how much of it is read at once. */
const READ = 65536;

/** @param {Blob} file @param {number} from @param {number} [length] */
const bytesOf = async (file, from, length = READ) => new DataView(await file.slice(from, from + length).arrayBuffer());
/** @param {DataView} v @param {number} at */
const word = (v, at) => (at + 4 <= v.byteLength ? String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)) : "");

/** @param {Blob} file @param {DataView} first */
async function wav(file, first) {
  let rate = 0; // bytes a second
  for (let at = 12, n = 0; at + 8 <= file.size && n < 64; n += 1) {
    const v = at + 24 <= first.byteLength ? new DataView(first.buffer, at, 24) : await bytesOf(file, at, 24);
    const size = v.getUint32(4, true);
    if (word(v, 0) === "fmt " && v.byteLength >= 20) rate = v.getUint32(16, true);
    // a recording that was cut off, or written as a stream, says more than is there
    if (word(v, 0) === "data") return rate > 0 ? Math.min(size, file.size - at - 8) / rate : null;
    at += 8 + size + (size % 2);
  }
  return null;
}

/** @param {DataView} v @param {number} at where "fLaC" stands */
function flac(v, at) {
  if (at + 26 > v.byteLength || (v.getUint8(at + 4) & 0x7f) !== 0) return null; // the stream's own facts always come first
  const hertz = v.getUint32(at + 18) >>> 12;
  const samples = (v.getUint8(at + 21) & 0x0f) * 2 ** 32 + v.getUint32(at + 22);
  return hertz && samples ? samples / hertz : null; // no count: the encoder wrote into a pipe
}

/** One frame header of layer III, or null where none stands. @param {DataView} v @param {number} at */
function frame(v, at) {
  if (at + 4 > v.byteLength || v.getUint8(at) !== 0xff) return null;
  const [b, c, d] = [v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)];
  const version = (b >> 3) & 3; // 3: MPEG-1, 2: MPEG-2, 0: MPEG-2.5
  const [kbit, hz] = [c >> 4, (c >> 2) & 3];
  if ((b & 0xe6) !== 0xe2 || version === 1 || kbit === 0 || kbit === 15 || hz === 3) return null;
  const one = version === 3;
  const hertz = HERTZ[hz] / (one ? 1 : version === 2 ? 2 : 4);
  const samples = one ? 1152 : 576;
  const bits = RATES[one ? 0 : 1][kbit] * 1000;
  return { hertz, samples, bits, size: Math.floor((samples * bits) / 8 / hertz) + ((c >> 1) & 1), side: one ? (d >> 6 === 3 ? 17 : 32) : d >> 6 === 3 ? 9 : 17, kind: b & 0xfe };
}

/** @param {Blob} file @param {DataView} v @param {number} from where `v` begins in the file @param {number} start where the sound may begin in `v` */
async function mp3(file, v, from, start) {
  for (let at = start; at + 4 <= v.byteLength; at += 1) {
    const f = frame(v, at);
    const after = f && frame(v, at + f.size);
    if (!f || !after || after.kind !== f.kind || after.hertz !== f.hertz) continue; // two in a row: no chance pattern
    const counts = at + 4 + f.side;
    const frames = /^(Xing|Info)$/.test(word(v, counts)) ? (v.getUint32(counts + 4) & 1 ? v.getUint32(counts + 8) : 0) : word(v, at + 36) === "VBRI" ? v.getUint32(at + 50) : 0;
    if (frames) return (frames * f.samples) / f.hertz;
    // no count: every frame read must be of one rate, then the size says it
    for (let next = at, g = frame(v, next); g; g = frame(v, (next += g.size))) if (g.bits !== f.bits) return null;
    const tail = file.size >= 128 ? await bytesOf(file, file.size - 128, 4) : v;
    return ((file.size - from - at - (word(tail, 0).startsWith("TAG") ? 128 : 0)) * 8) / f.bits;
  }
  return null;
}

/**
 * The length in seconds as the file itself says it, or null: another kind of file, or one that does not say it.
 * @param {Blob} file
 * @returns {Promise<number | null>}
 */
export async function headerSeconds(file) {
  try {
    let v = await bytesOf(file, 0);
    if (word(v, 0) === "RIFF" && word(v, 8) === "WAVE") return await wav(file, v);
    // a tag with the title and a picture may stand before the sound: its size in four times seven bits
    let from = 0;
    if (word(v, 0).startsWith("ID3") && v.byteLength >= 10) {
      from = 10 + [6, 7, 8, 9].reduce((sum, i) => sum * 128 + (v.getUint8(i) & 0x7f), 0) + (v.getUint8(5) & 0x10 ? 10 : 0);
      v = await bytesOf(file, from);
    }
    if (word(v, 0) === "fLaC") return flac(v, 0);
    return from || /^audio\/(mpeg|mp3)$/.test(file.type) || /\.mp3$/i.test(/** @type {File} */ (file).name ?? "") ? await mp3(file, v, from, 0) : null;
  } catch {
    return null; // the file went away while it was read
  }
}
