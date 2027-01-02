// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Draws sheet music, with abcjs (MIT). A file of its own, fetched when sheet music is first asked for: it is the larger part of
// what notes need, and who plays by the coloured bars never needs it.

// its drawing alone: abcjs can play too, which the desk's own instruments do here
import renderAbc from "abcjs/src/api/abc_tunebook_svg.js";

/**
 * Draws into `where`, in the colour of its text.
 * @param {HTMLElement} where @param {string} abc ABC notation (web-audio-kit's notation.js).
 * @param {{ width: number, scale: number }} size In CSS pixels.
 */
export function engrave(where, abc, { width, scale }) {
  const pad = 4;
  renderAbc(where, abc, { staffwidth: Math.max(160, width / scale - 2 * pad - 2), foregroundColor: "currentColor", add_classes: true, paddingtop: 2, paddingbottom: 26, paddingleft: pad, paddingright: pad, selectTypes: false, format: { titlefont: "sans-serif 16 bold", tempofont: "sans-serif 11", voicefont: "sans-serif 11 bold" } });
  // made smaller as a picture is: abcjs's own scale cuts off what lies past its width
  const svg = where.querySelector("svg");
  if (!svg) return;
  const [w, h] = ["width", "height"].map((side) => Number.parseFloat(svg.getAttribute(side) ?? "0"));
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", String(w * scale));
  svg.setAttribute("height", String(h * scale));
  where.style.height = "";
  // the page says in words what stands there
  svg.removeAttribute("aria-label");
  for (const title of [...svg.getElementsByTagName("title")]) title.remove();
}
