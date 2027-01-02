// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Draws notes as coloured bars: the simple view of Written notes (notes-view.js). Each note stands on the row of its name, as long
// as it lasts, in the colour of its pitch. It knows no page, no desk and no words of the app, so another program can draw with it too.
//   looksOf(note)              the colour and the height of a note of a `score@1`
//   notesIn(part, from, to)    the notes that sound in some bars
//   drawBars(parts, options)   the picture, as markup; the page gives the classes their look (notes.css): nt-head, nt-name, nt-num, nt-row,
//                              nt-beat, nt-bar, nt-note (with --f, the place of its pitch, and --lv, its strength) and nt-line, the line
//                              of now, which stands at --now (0 to 1) of the page. To change notes on it (`touch`): each note says which
//                              one it is (data-part, data-n), and each row is a band that can be touched (nt-cell: data-part, data-row)
//   LEFT                       where the bars begin (px); they go to the picture's right edge

import { axis } from "@chethandvg/design-system/core.js";
import { esc } from "@chethandvg/design-system/text.js";

/** A note to draw: its place and length in beats, 0 to 1 how hard, 0 to 1 the place of its colour, and how high its row stands.
 * @typedef {{ beat: number, beats: number, velocity: number, hue: number, height: number, name: (flat: boolean) => string }} Drawn
 * @typedef {{ name: string, notes: readonly Drawn[], rows?: readonly { name: string, height: number }[] }} DrawnPart `rows`: the rows it has,
 *   from high to low, also those with no note; left out, one for every name on the page.
 */

/** About where each drum sounds (Hz): its colour, and its row. */
const DRUM_HZ = Object.freeze({ kick: 60, snare: 1800, rim: 2600, clap: 1200, "hat-closed": 9000, "hat-open": 8000, shaker: 7000, "tom-low": 110, "tom-high": 160, ride: 5200, crash: 6000 });

/** What is the same for every note: its colour and its height. @param {{ hz?: number, drum?: import("@chethandvg/web-audio-kit/score.js").Drum }} n */
export function looksOf(n) {
  const hz = n.hz ?? DRUM_HZ[/** @type {keyof typeof DRUM_HZ} */ (n.drum)];
  return { hue: axis(hz), height: Math.log2(hz) };
}

/** Whether a key writes its black keys as flats (notation.js, keyOfScore). @param {{ root: number, minor: boolean }} key */
export const isFlatKey = ({ root, minor }) => (minor ? [0, 2, 3, 5, 7, 10] : [1, 3, 5, 8, 10]).includes(root);

/** The notes of a part that sound in the bars from `from` up to `to`. @param {DrawnPart} part @param {number} from @param {number} to @param {number} [bar] Beats in a bar. */
export const notesIn = (part, from, to, bar = 4) => part.notes.filter((n) => n.beat + n.beats > from * bar + 1e-6 && n.beat < to * bar - 1e-6);

/** Where the bars begin: the names stand before them (px). */
export const LEFT = 84;
/** The narrowest a bar is drawn (px). */
const NARROWEST = 112;
/** How many bars fit beside each other. @param {number} width */
export const barsFor = (width) => [8, 4, 2, 1].find((n) => n <= Math.floor((width - LEFT) / NARROWEST)) ?? 1;

/**
 * @param {readonly DrawnPart[]} parts
 * @param {{ from: number, bars: number, bar?: number, width: number, height: number, flat?: boolean, touch?: boolean }} options `from`: the first bar, from 0;
 *   `bar`: its beats; `height`: what the picture should fill (it grows past it rather than be too small to read).
 */
export function drawBars(parts, { from, bars, bar = 4, width, height, flat = false, touch = false }) {
  const all = parts.map((part) => {
    const notes = notesIn(part, from, from + bars, bar);
    /** @type {Map<string, number>} */
    const names = new Map();
    for (const r of part.rows ?? []) names.set(r.name, r.height);
    for (const n of notes) if (!names.has(n.name(flat))) names.set(n.name(flat), n.height);
    return { part, notes, names: (part.rows ? [...names] : [...names].sort((a, b) => b[1] - a[1])).map(([name]) => name) };
  });
  const top = 20;
  const head = parts.length > 1 ? 22 : 0;
  const rows = all.reduce((n, p) => n + Math.max(1, p.names.length), 0);
  const row = Math.min(38, Math.max(touch ? 24 : 19, Math.floor((height - top - parts.length * head) / rows)));
  const px = (width - LEFT) / bars;
  const tall = top + parts.length * head + rows * row;
  const r = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  const line = (/** @type {string} */ name, /** @type {number} */ x1, /** @type {number} */ x2, /** @type {number} */ y1, /** @type {number} */ y2) => `<line class="${name}" x1="${r(x1)}" x2="${r(x2)}" y1="${r(y1)}" y2="${r(y2)}"/>`;
  let out = "";
  for (let b = 0; b <= bars * bar; b++) out += line(b % bar ? "nt-beat" : "nt-bar", LEFT + (b * px) / bar, LEFT + (b * px) / bar, top - 4, tall);
  for (let b = 0; b < bars; b++) out += `<text class="nt-num" x="${r(LEFT + b * px + 4)}" y="12">${from + b + 1}</text>`;
  let y = top;
  for (const [p, { part, notes, names }] of all.entries()) {
    if (head) out += `<text class="nt-head" x="0" y="${y + 15}">${esc(part.name)}</text>`;
    y += head;
    names.forEach((name, i) => (out += `<text class="nt-name" x="0" y="${r(y + (i + 0.5) * row)}">${esc(name)}</text>${line("nt-row", LEFT, width, y + (i + 1) * row, y + (i + 1) * row)}${touch ? `<rect class="nt-cell" data-part="${p}" data-row="${esc(name)}" x="${LEFT}" y="${r(y + i * row)}" width="${r(width - LEFT)}" height="${row}"/>` : ""}`));
    for (const n of notes) {
      const x = LEFT + Math.max(0, n.beat / bar - from) * px;
      const end = LEFT + Math.min(bars, (n.beat + n.beats) / bar - from) * px;
      out += `<rect class="nt-note dj-lit"${touch ? ` data-part="${p}" data-n="${part.notes.indexOf(n)}"` : ""} x="${r(x + 1)}" y="${r(y + names.indexOf(n.name(flat)) * row + 3)}" width="${r(Math.max(4, end - x - 2))}" height="${row - 6}" rx="4" style="--f:${Math.round(n.hue * 100) / 100};--lv:${r(0.5 + 0.5 * n.velocity)}"/>`;
    }
    y += Math.max(1, names.length) * row;
  }
  return `<svg viewBox="0 0 ${width} ${tall}" width="${width}" height="${tall}" aria-hidden="true">${out}</svg><i class="nt-line" style="--left:${LEFT}px;--wide:${width - LEFT}px"></i>`;
}
