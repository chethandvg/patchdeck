// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The lesson's hand on the practice desk (a page of its own in a frame, `page` its window): finds the control a step speaks
// of, marks it with a calm outline, and for Show me moves it as the step asks, slowly and by the desk's own way: a slider's
// set, a key's Enter, a choice's option key, a grid's holdCell, as a hardware controller's hand does (control.js), so the
// module does and says what it does under any hand.

import { hold, targetAt, wordsOf } from "../control.js";
import { controlWords, moduleWords, typeOf } from "../names.js";
import { says, t } from "./text.js";
import { starterId } from "../starters.js";

/**
 * @typedef {import("./table.js").At} At
 * @typedef {import("./table.js").Move} Move
 * @typedef {{ el: any, box: HTMLElement, kind: string, words: string }} Found `el` what is worked, `box` what is outlined.
 */

/** How long a slider takes to its place, in ms; with less motion it goes in a few steps. */
const GLIDE_MS = 1600;
/** How long the outline stands before the hand moves, and between two moves, in ms. */
const WAIT_MS = 500;
/** How long a key is seen down, in ms. */
const PRESS_MS = 180;
/** The most keys that lead to a control, one after the other. */
const MOST_DOORS = 6;
/** How long what stands in a sheet may take to be there, in ms: it is fetched as the sheet opens for the first time. */
const COMES_MS = 15000;
/** How long a track that a passed step loads may take to stand on its deck, in ms. */
const LOAD_MS = 5000;

/** The sheets whose inside is made as they open, by what stands in them. */
const SHEETS = Object.freeze({ "pd-together": "sheet-together", "pd-speakers": "sheet-together" });
/** What a key of the page's own may be marked with. */
const MARKS = Object.freeze(["name", "data-act", "data-add", "data-place", "data-pick", "data-by"]);

/** What a page element outside the modules is worked as. @param {any} el */
const kindOf = (el) => ({ "dj-button": "key", select: "list", input: el.type === "checkbox" ? "click" : "text" })[/** @type {string} */ (el.localName)] ?? "click";
/** What a page element outside the modules is called: as the page itself calls it. @param {any} el */
const named = (el) => el.getAttribute("aria-label") ?? el.text ?? (el.closest("label")?.querySelector("span") ?? el).textContent.trim();

/** The control a step names, as it stands on the practice desk now; null while it is not there. @param {any} page @param {At} at @returns {Found | null} */
export function find(page, at) {
  const doc = /** @type {Document} */ (page.document);
  const stage = /** @type {HTMLElement} */ (doc.getElementById("desk"));
  const on = (/** @type {Element | null | undefined} */ el) => (el ? { el, box: /** @type {any} */ (el), kind: kindOf(el), words: named(el) } : null);
  if ("row" in at) return on(doc.querySelector(`#tracks li[data-id="${starterId(at.row)}"] [data-act="load"]`));
  if ("on" in at) {
    const place = doc.getElementById(at.on) ?? doc.querySelector(at.on);
    return on(!at.part ? place : place?.querySelector(MARKS.map((name) => `[${name}="${at.part}"]`).join()));
  }
  if (at.part === "leaves") return on(stage.querySelector(`[module="${at.module}"] [data-leaves]`));
  const target = targetAt(stage, at);
  if (target) {
    const { el, kind } = target;
    // a slider whose module lays out its parts itself has no box of its own (a deck's Tempo): its run is outlined
    const box = kind === "cell" ? el.list[/** @type {number} */ (at.cell)].button : kind === "range" && !el.getClientRects().length ? el.body : el;
    const own = named(box);
    return { el: kind === "jog" ? target.module.state.deck : el, box, kind, words: own.includes(moduleWords(at.module)) ? own : wordsOf(target) }; // a key that says its module itself: Play Song A
  }
  const el = /** @type {any} */ (stage.querySelector(`[module="${at.module}"]`))?.parts?.[at.part]; // a native list or key in a module
  return el ? { ...on(el), words: says(moduleWords(at.module), el.localName === "select" ? controlWords(typeOf(at.module), at.part) : named(el)) } : null;
}

/** A key that opens what is behind it, as something to press. @param {any} el @returns {Found | null} */
const doorOf = (el) => (el ? { el, box: el, kind: el.localName === "dj-button" ? "key" : "click", words: named(el) } : null);

/**
 * The key a person presses next on the way to a control that is not in sight: the part's in the row, the one that opens its sheet,
 * the page of the sheet, or Close of a sheet that lies over it. null: the control is in sight, or nothing leads to it.
 * @param {any} page @param {import("./table.js").At} at @param {Found | null} found @returns {Found | null}
 */
export function doorTo(page, at, found) {
  const doc = /** @type {Document} */ (page.document);
  const one = (/** @type {string} */ css, /** @type {ParentNode} */ from = doc) => from.querySelector(css);
  const open = /** @type {HTMLDialogElement[]} */ ([...doc.querySelectorAll("dialog.pd-sheet[open]")]);
  /** What opens a sheet. @param {Element} sheet @returns {Element | null} */
  const opener = (sheet) => {
    if (sheet.id === "sheet-songs") {
      const deck = one(`[module="${"deck" in at ? at.deck : "deck:A"}"]`);
      return deck?.hasAttribute("data-nosong") ? one('[name="pick"]', deck) : one('[name="another"]', /** @type {Element} */ (deck));
    }
    if (sheet.id === "sheet-together") return one("#together");
    if (sheet.id) return one(`[data-opens="${sheet.id}"]`);
    return one(`[data-opens="${sheet.getAttribute("name")}"]`, sheet.closest("[module]") ?? doc);
  };
  /** @param {Element | null | undefined} el @returns {Element | null} */
  const door = (el) => {
    if (!el) return null;
    const sheet = /** @type {HTMLDialogElement | null} */ (el.closest("dialog.pd-sheet"));
    const wrong = sheet?.id === "sheet-songs" && "deck" in at && page.patchdeck.list.deck !== at.deck;
    if (sheet?.open && !wrong) {
      const leaf = el.closest(".pd-page[hidden], .pt-home[hidden]");
      if (!leaf) return el.closest('[name="tidyBox"][hidden]') ? one('[name="tidy"]', sheet) : null;
      const tabs = /** @type {any} */ (one(".pd-tabs", sheet));
      if (!tabs) return one('[data-act="turn"]', sheet);
      return tabs.group.children[tabs.options.findIndex((/** @type {any} */ [name]) => name === /** @type {HTMLElement} */ (leaf).dataset.page)];
    }
    if (sheet) {
      const key = opener(sheet);
      return door(key) ?? key;
    }
    const part = /** @type {HTMLElement | null} */ (el.closest("#desk > [data-part]"));
    const own = part?.hidden && `[data-go="${CSS.escape(String(part.dataset.part))}"]`;
    const desk = open.find((x) => x.id === "sheet-desk");
    if (own && desk) return one(own, desk);
    if (open.length) return one("[data-shuts]", open.at(-1));
    return own ? (one(`#dock [data-part="${CSS.escape(String(part.dataset.part))}"]`) ?? one("#add")) : null;
  };
  // what a sheet makes only as it opens is not there before: the way leads to the sheet
  const inside = "on" in at ? doc.getElementById(SHEETS[/** @type {keyof typeof SHEETS} */ (at.on)] ?? at.on) : null;
  return doorOf(door(found?.box ?? (inside?.matches("dialog:not([open])") ? inside : null)));
}

/** Marks one control with the outline, and no other; one in a closed fold (the delay tool, a list of words) opens it. @param {any} page @param {Found | null} found */
export function outline(page, found) {
  for (const el of page.document.querySelectorAll("[data-pd-here]")) if (el !== found?.box) el.removeAttribute("data-pd-here");
  if (!found || found.box.hasAttribute("data-pd-here")) return;
  found.box.setAttribute("data-pd-here", "");
  const fold = found.box.closest("details");
  if (fold && found.box.localName !== "summary") fold.open = true;
}

/** Brings a control into the middle of the practice desk's window. @param {Found} found @param {boolean} calm At once (less motion). */
export const bring = ({ box }, calm) => box.scrollIntoView({ block: "center", inline: "nearest", behavior: calm ? "auto" : "smooth" });

/** Puts the keyboard's focus on a control. @param {any} page @param {Found} found */
export function focusOn(page, { box }) {
  page.focus();
  /** @type {HTMLElement} */ (box.matches("button, input, select, summary") ? box : (box.querySelector('input, button:not([tabindex="-1"])') ?? box)).focus({ preventScroll: true });
}

/** Resolves after `ms`, or rejects as the hand is called back. @param {number} ms @param {AbortSignal} signal */
const pause = (ms, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(signal.reason);
  const timer = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), { once: true });
});

/** From one value to another in GLIDE_MS, told to `set` as it goes. @param {number} from @param {number} to @param {(v: number) => void} set @param {boolean} calm @param {AbortSignal} signal */
async function glide(from, to, set, calm, signal) {
  const steps = calm ? 4 : Math.round(GLIDE_MS / 20);
  for (let k = 1; k <= steps; k += 1) {
    await pause(GLIDE_MS / steps, signal);
    set(k === steps ? to : from + ((to - from) * k) / steps);
  }
}

/** One move; `quick`: at once, with nothing to look at. @param {Found} found @param {Move} move @param {import("./walk.js").Walk} walk @param {{ calm: boolean, quick?: boolean, signal: AbortSignal }} how */
async function make({ el, kind }, move, walk, { calm, quick = false, signal }) {
  const to = typeof move.to === "function" ? move.to(walk) : move.to;
  if (to !== undefined) {
    if (kind === "range" && quick) return el.set(to);
    if (kind === "range") return glide(el.value, /** @type {number} */ (to), (v) => el.set(v), calm, signal);
    if (kind === "jog") return el.seek(/** @type {number} */ (to) * el.track.beats);
    if (kind === "choice") return el.group.children[el.options.findIndex((/** @type {any} */ [value]) => String(value) === String(to))]?.click();
    el.value = kind === "text" ? t(/** @type {import("./text.js").LessonKey} */ (to)) : to;
    for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
    return;
  }
  const cell = kind === "cell" ? /** @type {any} */ (move.at).cell : -1;
  const stands = kind === "power" ? walk.get(/** @type {any} */ (move.at).module)?.on : kind === "cell" ? el.list[cell].on : el.pressed;
  if (move.on !== undefined && move.on === stands) return;
  if (kind === "click" || kind === "power") return el.click();
  const down = (/** @type {boolean} */ on) => (kind === "cell" ? el.holdCell(cell, on) : hold(el, on));
  const { hold: held } = move;
  down(true);
  try {
    await pause(quick ? 0 : typeof held === "number" ? held * 1000 : PRESS_MS, signal);
    if (typeof held === "function" && !quick) while (!held(walk)) await pause(16, signal);
  } finally {
    down(false);
  }
}

/** The next key on the way to a control (doorTo), once there is one or the control is there. @param {any} page @param {At} at @param {AbortSignal} signal */
async function wayTo(page, at, signal) {
  for (let left = COMES_MS; ; left -= 50) {
    const found = find(page, at);
    const door = doorTo(page, at, found);
    if (door || found || left <= 0) return door;
    await pause(50, signal);
  }
}

/**
 * Show me: the step's moves one after the other, each control outlined for a moment before it moves. Rejects when it is
 * called back (`signal`); what it holds is let go.
 * @param {any} page @param {import("./walk.js").Walk} walk @param {{ calm: boolean, signal: AbortSignal }} how
 */
export async function show(page, walk, { calm, signal }) {
  const { step } = walk;
  for (const move of [step?.show ?? []].flat()) {
    const at = move.at ?? /** @type {import("./table.js").Step} */ (step).at;
    for (let n = 0; n < MOST_DOORS; n += 1) {
      const door = await wayTo(page, at, signal);
      if (!door) break;
      outline(page, door);
      await pause(WAIT_MS, signal);
      await make(door, { press: true }, walk, { calm, signal });
      await pause(PRESS_MS, signal);
    }
    const found = find(page, at);
    if (!found) return;
    outline(page, found);
    bring(found, calm);
    await pause(WAIT_MS, signal);
    // found again: the module may have been built again meanwhile (a track that came, a change of its faces)
    await make(find(page, at) ?? found, { ...move, at }, walk, { calm, signal });
  }
}

/** The moves of a step that is passed over (walk.js, missed), made at once; the next step finds the desk as this one leaves it. Rejects when it is called back. @param {any} page @param {import("./walk.js").Walk} walk @param {AbortSignal} signal */
export async function makeNow(page, walk, signal) {
  const step = /** @type {import("./table.js").Step} */ (walk.step);
  for (const move of walk.missed) {
    const at = move.at ?? step.at;
    const found = find(page, at);
    if (found) await make(found, { ...move, at }, walk, { calm: true, quick: true, signal });
  }
  if ("row" in step.at) for (let left = LOAD_MS; left > 0 && !step.check(walk); left -= 50) await pause(50, signal);
}
