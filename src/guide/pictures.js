// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide's pictures, drawn by the app's own parts on a desk of their own, with made-up songs played to one moment: so they look
// as the app does, in the person's own body colour, and no picture grows old. Each is a part as it stands on a phone, out of reach.

import { unwatch } from "@chethandvg/design-system";
import "../modules/deck.js";
import "../modules/instrument.js";
import "../modules/mixer.js";
import "../modules/players.js";
import "../modules/strip.js";
import "../modules/visuals.js";
import "../modules/parts.css";
import "../frame.css";
import { withSongs } from "../demo-songs.js";
import { deskOf } from "../desks.js";
import { deviceSettings, engineLimits } from "../device.js";
import { KINDS, addModule } from "../free.js";
import { SONGS, partOf } from "../parts.js";
import { HEADS, Rig } from "../rig.js";
import { PICTURES } from "./table.js";

/** The moment the pictures show: this many seconds into the made-up music, on a beat. */
const PLAYED = 15.6;
const FRAME = 1 / 60;
/** How long a part draws until its lights and its picture stand (its light stages, the calm light's two slow stages). */
const SETTLE = 90;
/** How the controls stand in the pictures: worked, as in the middle of a set. @type {Readonly<Record<string, { controls: Record<string, any> }>>} */
const MOMENT = Object.freeze({ cross: { controls: { value: 0.35 } }, drums: { controls: { play: true }, tucked: undefined } });

/** The desk of the pictures, with its music played to PLAYED. */
function played() {
  const setup = withSongs(/** @type {any} */ (addModule(deskOf("band"), "visuals")));
  const rig = new Rig();
  rig.limits = engineLimits(deviceSettings(), 48000);
  rig.load({ ...setup, modules: setup.modules.map((/** @type {any} */ m) => ({ ...m, ...MOMENT[m.id] })) });
  for (let t = 0; t < PLAYED; t += FRAME) rig.step(FRAME);
  return rig;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Draws every picture under `root`, one a frame, so that the page can be read and scrolled meanwhile. @param {HTMLElement} root */
export async function drawPictures(root) {
  const rig = played();
  /** @type {HTMLElement[]} */
  const pictures = [];
  for (const place of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll("[data-picture]"))) {
    const part = PICTURES[place.dataset.picture ?? ""];
    const shown = [...rig.modules.values()].filter((m) => partOf(m.id) === part && (part !== SONGS || HEADS.has(m.type) || m.type === "crossfader"));
    place.innerHTML = `<div class="pd gd-phone" data-view="upright"><dj-stage class="pd-stage" inert><section class="pd-part" data-part="${part}" data-songs="2">${shown.map((m) => `<${KINDS[m.type].tag} module="${m.id}"${HEADS.has(m.type) ? ` data-song="${m.spec.deck}"` : ""}></${KINDS[m.type].tag}>`).join("")}</section></dj-stage></div>`;
    const stage = /** @type {any} */ (place.querySelector("dj-stage"));
    stage.rig = rig;
    pictures.push(stage);
  }
  // made after the parts: a canvas that gets a new size is emptied first (the kit's surface), then drawn again here
  const resized = new ResizeObserver((entries) => new Set(entries.map((e) => e.target.closest("dj-stage"))).forEach((stage) => partsOf(stage).forEach((el) => el.frame(0))));
  await nextFrame();
  await nextFrame(); // laid out, and every canvas has its size
  for (const picture of pictures) {
    const parts = partsOf(picture);
    for (let i = 0; i < SETTLE; i += 1) for (const el of parts) el.frame(FRAME);
    resized.observe(picture);
    await nextFrame();
    parts.forEach(unwatch);
  }
}
/** What of a picture draws by itself (waveforms, meters, sliders). @param {Element | null} stage @returns {any[]} */
const partsOf = (stage) => [...(stage?.querySelectorAll("*") ?? [])].filter((el) => typeof /** @type {any} */ (el).frame === "function");
