// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The pictures on the keys of the row of parts, the bar and the lists: drawn in the key's own colour, hidden from a screen
// reader (the key says its name in words). icon("songs") is markup.

/** @type {Readonly<Record<string, readonly [string, string, string?]>>} [viewBox, shapes, "fill" where the shapes are filled] */
const SHAPES = Object.freeze({
  songs: ["24 20", '<circle cx="6" cy="7" r="4.6"/><circle cx="18" cy="7" r="4.6"/><path d="M2 17h20"/>'],
  pads: ["22 20", '<rect x="1" y="1" width="9" height="8" rx="2.4"/><rect x="12" y="1" width="9" height="8" rx="2.4"/><rect x="1" y="11" width="9" height="8" rx="2.4"/><rect x="12" y="11" width="9" height="8" rx="2.4"/>', "fill"],
  instrument: ["24 20", '<rect x="1" y="1" width="5" height="18" rx="1.8"/><rect x="7" y="1" width="5" height="18" rx="1.8"/><rect x="13" y="1" width="5" height="18" rx="1.8"/><rect x="19" y="1" width="4" height="18" rx="1.8"/>', "fill"],
  drums: ["24 18", '<rect x="1" y="1" width="4" height="7" rx="1.4"/><rect x="7" y="1" width="4" height="7" rx="1.4" opacity=".4"/><rect x="13" y="1" width="4" height="7" rx="1.4" opacity=".4"/><rect x="19" y="1" width="4" height="7" rx="1.4"/><rect x="1" y="10" width="4" height="7" rx="1.4" opacity=".4"/><rect x="7" y="10" width="4" height="7" rx="1.4"/><rect x="13" y="10" width="4" height="7" rx="1.4" opacity=".4"/><rect x="19" y="10" width="4" height="7" rx="1.4" opacity=".4"/>', "fill"],
  synth: ["24 18", '<path d="M2 9c2-8 5-8 7 0s5 8 7 0h6"/>'],
  mic: ["16 20", '<rect x="5" y="1.5" width="6" height="10" rx="3" fill="currentColor"/><path d="M1.5 9a6.5 6.5 0 0 0 13 0M8 15.5V19"/>'],
  looper: ["22 18", '<path d="M2 9a6 6 0 0 1 6-6h8M13 .8 16.400 3 13 6M20 9a6 6 0 0 1-6 6H6M9 12 5.600 15 9 17.400"/>'],
  fx: ["24 18", '<path d="M3 3v12M8 5v8M13 6.500v5M18 7.500v3M22.500 8.500v1"/>'],
  recorder: ["20 20", '<circle cx="10" cy="10" r="8"/><circle cx="10" cy="10" r="4" fill="currentColor" stroke="none"/>'],
  visuals: ["24 18", '<path d="M3 12V9M8 15V5M13 13V7M18 16V3M22.500 11V8"/>'],
  space: ["22 20", '<circle cx="11" cy="10" r="8.500"/><circle cx="11" cy="10" r="2.500" fill="currentColor" stroke="none"/><circle cx="16" cy="5.500" r="2" fill="currentColor" stroke="none"/>'],
  controller: ["24 20", '<rect x="1.500" y="2" width="21" height="16" rx="3"/><path d="M6 6v8M11 6v8M17.500 6.500v3M17.500 12.500v1.500"/>'],
  plus: ["20 20", '<path d="M10 3v14M3 10h14"/>'],
  turn: ["22 22", '<rect x="2" y="8" width="18" height="11" rx="2.600"/><path d="M6 4.500h7.500a3 3 0 0 1 2.600 1.600M6 4.500 8.400 2M6 4.500 8.400 7"/>'],
  menu: ["20 16", '<path d="M2 2h16M2 8h16M2 14h16"/>'],
  play: ["18 20", '<path d="M4 2.600v14.800c0 .9 1 1.400 1.700.9l10.500-7.400c.6-.4.6-1.400 0-1.800L5.700 1.700C5 1.200 4 1.700 4 2.600Z"/>', "fill"],
  pause: ["18 20", '<rect x="3" y="2" width="4.600" height="16" rx="1.600"/><rect x="10.400" y="2" width="4.600" height="16" rx="1.600"/>', "fill"],
  ear: ["22 20", '<path d="M3 12v-2a8 8 0 0 1 16 0v2"/><rect x="2" y="11" width="4" height="7" rx="1.800" fill="currentColor"/><rect x="16" y="11" width="4" height="7" rx="1.800" fill="currentColor"/>'],
  leave: ["20 20", '<path d="M9 3H4v14h5M12.500 6l4 4-4 4M16 10H8"/>'],
  note: ["20 20", '<path d="M7 15.500v-12l11-2v12"/><circle cx="4.500" cy="15.500" r="2.500" fill="currentColor"/><circle cx="15.500" cy="13.500" r="2.500" fill="currentColor"/>'],
});

/** A picture as markup. @param {string} name */
export const icon = (name) => {
  const [box, shapes, fill] = SHAPES[name];
  const [w, h] = box.split(" ");
  return `<svg class="pd-icon" width="${w}" height="${h}" viewBox="0 0 ${box}" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'}>${shapes}</svg>`;
};
