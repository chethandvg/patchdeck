// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide's pictures: the app's own modules, on the made-up signal of the demo desk (signal.js), in the reader's body
// colour. So a picture can never show another module than the app has. They are stills: the music is played ahead to one
// moment, each module draws until its lights have settled on it, and then it draws no more (nothing moves beside the text, and
// a phone that plays music under the guide has nothing more to do). They take no hand and no focus, and are told as pictures (markup.js).

import { unwatch } from "@chethandvg/design-system";
import "../modules/deck.js";
import "../modules/fx.js";
import "../modules/mixer.js";
import "../modules/strip.js";
import "../modules/players.js";
import "../modules/looper.js";
import "../modules/visuals.js";
import "../modules/space.js";
import { capabilities, deviceSettings, engineLimits } from "../device.js";
import { KINDS, addModule, placeSound } from "../free.js";
import { Rig } from "../rig.js";
import { setupOf } from "../setups.js";
import { PICTURES } from "./table.js";

/** The moment the pictures show: this many seconds into the made-up music, on a beat. */
const PLAYED = 15.6;
const FRAME = 1 / 60;
/** How long a module draws until its lights and its picture stand (its light stages, the calm light's two slow stages). */
const SETTLE = 90;

/** How the controls stand on the free desk of the pictures: worked, as in the middle of a set. @type {Readonly<Record<string, { controls: Record<string, any> }>>} */
const MOMENT = Object.freeze({
  "eq:A": { controls: { low: 0.3 } },
  "filter:A": { controls: { filter: 0.7 } },
  cross: { controls: { value: 0.35 } },
  "fx:1": { controls: { engaged: true, amount: 0.6 } },
  drums: { controls: { play: true } },
  space: { controls: { atA: [0.38, 0.5, 0.6, 0, 0.5, 0.5], atPads: [0.66, 0.5, 0.42, 0, 0.5, 0.5] } },
});

/** The made-up tracks name their parts (Intro, Drop); no song of a person's own does, so a deck in a picture shows none (modules/deck.js). @param {Rig} rig */
function asReal(rig) {
  for (const m of rig.modules.values()) if (m.deck) delete (/** @type {any} */ (m.deck.track)).sections;
  return rig;
}

/** A desk with its music played to PLAYED: a level's, or the free desk with everything the pictures show. @param {number | undefined} level */
function deskOf(level) {
  if (level) return played(new Rig(setupOf(level)));
  /** @type {any} */
  let setup = addModule(setupOf(7), "space");
  for (const id of ["ch:A", "pads"]) setup = placeSound(setup, id, true) ?? setup;
  const rig = new Rig();
  rig.limits = engineLimits(deviceSettings(), 48000); // what this device can do, as on its own desk
  if (capabilities().chooseOutput) rig.routes = [...rig.routes, "device"];
  rig.load({ ...setup, modules: setup.modules.map((/** @type {any} */ m) => ({ ...m, ...MOMENT[m.id] })) });
  /** @type {any} */ (rig.get("looper")).record();
  /** @type {any} */ (rig.get("synth")).press(4);
  return played(rig);
}
/** @param {Rig} rig */
function played(rig) {
  for (let t = 0; t < PLAYED; t += FRAME) rig.step(FRAME);
  return asReal(rig);
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Draws every picture under `root`, one a frame, so that the page can be read and scrolled meanwhile. @param {HTMLElement} root */
export async function drawPictures(root) {
  /** @type {Map<number | undefined, Rig>} */
  const rigs = new Map();
  /** @type {HTMLElement[]} */
  const pictures = [];
  for (const place of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll("[data-picture]"))) {
    const { show, level } = PICTURES[place.dataset.picture ?? ""];
    const rig = rigs.get(level) ?? deskOf(level);
    rigs.set(level, rig);
    const stage = /** @type {any} */ (document.createElement("dj-stage"));
    stage.inert = true;
    stage.rig = rig;
    stage.innerHTML = show.map((id) => [id, KINDS[/** @type {any} */ (rig.get(id)).type].tag]).map(([id, tag]) => `<${tag} module="${id}"></${tag}>`).join("");
    place.append(stage);
    pictures.push(stage);
  }
  // made after the modules: a canvas that gets a new size is emptied first (the kit's surface), then drawn again here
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
/** The modules of a picture and what in them draws by itself (waveforms, meters, sliders). @param {Element | null} stage @returns {any[]} */
const partsOf = (stage) => [...(stage?.querySelectorAll("*") ?? [])].filter((el) => typeof /** @type {any} */ (el).frame === "function");
