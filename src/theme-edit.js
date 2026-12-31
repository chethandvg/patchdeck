// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the body colour editor (theme-editor.js) does to a theme, on its seeds as numbers (theme-file.js, Look), with no page: it
// runs in Node. Every change goes through the rules a theme file must pass (theme-file.js, passes), so nothing it gives is ever
// refused.
//   SLIDERS     each slider of the editor: what it changes, from where to where, in what steps, in which part of the editor
//   reach       a slider pulled to a value: as far as the rules let it go on the way there, and the rule that stopped it
//   recolour    the same for a whole colour at once (a colour code typed)
//   readable    the nearest theme that passes, for one that does not or a wish the sliders stopped short of
//   mixLooks, farApart   between two themes, for the desk's calm change from one to the other
//   Steps       the way back: Undo and Back to the start
//   hueWords    a hue's name, so that no colour is said by numbers alone

import { num, t, words } from "./text.js";
import { brokenBy, passes, MOST_LIGHT_C, RULES, SLOWEST_MS } from "./theme-file.js";

/** @typedef {import("./theme-file.js").Look} Look */
/** @typedef {import("./theme-file.js").Broken} Broken */

/** The parts of the editor, in their order, each one's sliders below. */
export const PARTS = Object.freeze(["body", "ink", "light", "shape", "motion"]);

/** The two springs a cap may move with, as the design system has them: no bounce (graphite's) and the full one (its own where a browser has no linear()). */
const [STRAIGHT, BOUNCY] = [[0.2, 0.8, 0.2, 1], [0.3, 1.5, 0.5, 1]];
const bounceOf = (/** @type {number[]} */ spring) => Math.min(1, Math.max(0, (spring[1] - STRAIGHT[1]) / (BOUNCY[1] - STRAIGHT[1])));

/** A number without the noise of adding steps up. @param {number} v */
const tidy = (v) => +v.toFixed(4);
const share = (/** @type {number} */ v) => t("kit.unit.percent", { v: num(v * 100, { digits: 0 }) });
/** Hue names by where each begins (oklch degrees), so that every hue has one. @type {readonly (readonly [number, string])[]} */
const HUES = Object.freeze([[18, "red"], [48, "orange"], [80, "yellow"], [118, "green"], [170, "teal"], [215, "blue"], [285, "violet"], [330, "pink"]]);
const HUE_WORDS = /** @type {Record<string, string>} */ (words({ red: "theme.hue.red", orange: "theme.hue.orange", yellow: "theme.hue.yellow", green: "theme.hue.green", teal: "theme.hue.teal", blue: "theme.hue.blue", violet: "theme.hue.violet", pink: "theme.hue.pink" }));
/** The name of a hue. @param {number} h Degrees. */
export const hueWords = (h) => HUE_WORDS[/** @type {string} */ ((HUES.findLast(([from]) => (h % 360) >= from) ?? HUES[HUES.length - 1])[1])];

/** @param {"body" | "ink"} of @param {number} i @returns {Pick<Slider, "get" | "set">} */
const channel = (of, i) => ({
  get: (look) => look[of][i],
  set: (look, v) => ({ ...look, [of]: look[of].map((x, k) => (k === i ? v : x)) }),
});
/** @param {"lit" | "rest-l" | "light-c" | "radius" | "thick" | "grain" | "drop" | "slow"} name @returns {Pick<Slider, "get" | "set">} */
const seed = (name) => ({ get: (look) => look[name], set: (look, v) => ({ ...look, [name]: v }) });
const px = (/** @type {number} */ v) => t("theme.px", { v: num(v, { digits: v % 1 ? 1 : 0 }) });
const colour = (/** @type {"body" | "ink"} */ of, /** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ most) => ({
  [`${of}-l`]: { part: of, name: "theme.lightness", min: from, max: to, step: 0.01, fine: 0.002, typed: 100, said: share, ...channel(of, 0) },
  [`${of}-c`]: { part: of, name: "theme.colour", min: 0, max: most, step: 0.005, fine: 0.001, typed: 100 / most, said: (/** @type {number} */ v) => share(v / most), ...channel(of, 1) },
  [`${of}-h`]: { part: of, name: "theme.hue", min: 0, max: 360, step: 5, fine: 1, typed: 1, said: (/** @type {number} */ v) => t("theme.hue.said", { v: num(v, { digits: 0 }), name: hueWords(v) }), ...channel(of, 2) },
});

/**
 * A slider of the editor. `typed`: what its value is multiplied by in its number field (a lightness of 0.42 is typed 42); `said`:
 * its value in words.
 * @typedef {{ part: string, name: import("./text.js").TextKey, min: number, max: number, step: number, fine: number, typed: number, said: (v: number) => string, get: (look: Look) => number, set: (look: Look, v: number) => Look }} Slider
 */
/** @type {Readonly<Record<string, Slider>>} */
export const SLIDERS = Object.freeze(/** @type {any} */ ({
  ...colour("body", 0.2, 0.96, 0.16),
  ...colour("ink", 0.05, 1, 0.16),
  lit: { part: "light", name: "theme.lit", min: 0.2, max: 0.96, step: 0.01, fine: 0.002, typed: 100, said: share, ...seed("lit") },
  rest: { part: "light", name: "theme.rest", min: 0.1, max: 0.96, step: 0.01, fine: 0.002, typed: 100, said: share, ...seed("rest-l") },
  chroma: { part: "light", name: "theme.chroma", min: 0, max: MOST_LIGHT_C, step: 0.005, fine: 0.001, typed: 100 / MOST_LIGHT_C, said: (/** @type {number} */ v) => share(v / MOST_LIGHT_C), ...seed("light-c") },
  radius: { part: "shape", name: "theme.radius", min: RULES.radius.min, max: RULES.radius.max, step: 1, fine: 0.5, typed: 1, said: px, ...seed("radius") },
  thick: { part: "shape", name: "theme.thick", min: RULES.thick.min, max: RULES.thick.max, step: 1, fine: 0.5, typed: 1, said: px, ...seed("thick") },
  grain: { part: "shape", name: "theme.grain", min: 0, max: 1, step: 0.05, fine: 0.01, typed: 100, said: share, ...seed("grain") },
  drop: { part: "shape", name: "theme.drop", min: 0, max: RULES.drop.max, step: 0.01, fine: 0.005, typed: 100, said: share, ...seed("drop") },
  slow: { part: "motion", name: "theme.slow", min: 100, max: SLOWEST_MS, step: 10, fine: 5, typed: 1, said: (/** @type {number} */ v) => t("unit.ms", { v: num(v, { digits: 0 }) }), ...seed("slow") },
  // a theme without a spring a file can hold (the design system's own, a linear() easing) keeps it until this slider is moved
  bounce: { part: "motion", name: "theme.bounce", min: 0, max: 1, step: 0.05, fine: 0.01, typed: 100, said: share, get: (/** @type {Look} */ look) => (look.spring ? tidy(bounceOf(look.spring)) : 1), set: (/** @type {Look} */ look, /** @type {number} */ v) => ({ ...look, spring: STRAIGHT.map((x, i) => tidy(x + (BOUNCY[i] - x) * v)) }) },
}));

/** A value on the slider's own grid, between its ends. @param {Slider} s @param {number} v */
const onGrid = (s, v) => tidy(Math.min(s.max, Math.max(s.min, s.min + Math.round((v - s.min) / s.fine) * s.fine)));

/**
 * A slider pulled to `want`: as far as every step on the way there passes, so it stops at the first limit it meets, whatever lies
 * behind. `stopped`: the rules the next place would break; none where it arrived. `wish`: the theme that was asked for.
 * @param {Look} look A theme that passes. @param {string} id @param {number} want @param {number} [room] More contrast than the rules ask (theme-file.js, passes).
 * @returns {{ look: Look, value: number, wish: Look, stopped: Broken[] }}
 */
export function reach(look, id, want, room = 0) {
  const s = SLIDERS[id];
  const from = s.get(look);
  const to = onGrid(s, want);
  const way = Math.sign(to - from);
  const at = (/** @type {number} */ v) => (v === from ? look : s.set(look, v));
  /** The next place on the way, never past its end. @param {number} v @param {number} by */
  const on = (v, by) => {
    const next = onGrid(s, v + way * by);
    return (to - next) * way <= 0 ? to : next;
  };
  let value = from;
  for (const by of [s.step, s.fine]) while (value !== to && passes(at(on(value, by)), room)) value = on(value, by);
  return { look: at(value), value, wish: at(to), stopped: value === to ? [] : brokenBy(at(on(value, s.fine)), room) };
}

/** How far a colour typed goes in one look at the way there: small enough that no rule is stepped over. */
const COLOUR_STEP = 0.01;

/** A colour's [l, c, h] as a place in oklab, and back. @param {number[]} lch */
const labOf = ([l, c, h]) => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
/** @param {number[]} lab @param {number} hue The hue a grey keeps. @returns {[number, number, number]} */
function lchOf([l, a, b], hue) {
  const c = Math.hypot(a, b);
  return [tidy(l), tidy(c), c < 1e-3 ? hue : +(((Math.atan2(b, a) * 180) / Math.PI + 360) % 360).toFixed(2)];
}
/** @param {number[]} a @param {number[]} b @param {number} k @returns {[number, number, number]} */
function mixColours(a, b, k) {
  const [x, y] = [labOf(a), labOf(b)];
  return k >= 1 ? /** @type {[number, number, number]} */ ([...b]) : lchOf(x.map((v, i) => v + (y[i] - v) * k), b[1] < 1e-3 ? a[2] : b[2]);
}
const apart = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.hypot(...labOf(a).map((v, i) => v - labOf(b)[i]));

/**
 * The body or the ink given a whole colour: straight there, as far as every colour on the way passes. A colour past the sliders' ends
 * is brought to them first.
 * @param {Look} look @param {"body" | "ink"} of @param {number[]} lch
 * @returns {{ look: Look, wish: Look, stopped: Broken[] }}
 */
export function recolour(look, of, lch) {
  const to = /** @type {[number, number, number]} */ (["l", "c", "h"].map((k, i) => (i === 2 ? +(lch[2] % 360).toFixed(2) : tidy(Math.min(SLIDERS[`${of}-${k}`].max, Math.max(SLIDERS[`${of}-${k}`].min, lch[i]))))));
  const wish = { ...look, [of]: to };
  const steps = Math.max(1, Math.ceil(apart(look[of], to) / COLOUR_STEP));
  let good = look;
  for (let i = 1; i <= steps; i += 1) {
    const next = { ...look, [of]: mixColours(look[of], to, i / steps) };
    if (!passes(next)) return { look: good, wish, stopped: brokenBy(next) };
    good = next;
  }
  return { look: good, wish, stopped: [] };
}

// --- the nearest theme that passes ------------------------------------------------------------------------------------

/** What the rules read of a theme, each as numbers of about one size: the two colours in oklab, then the light. */
const placeOf = (/** @type {Look} */ look) => [...labOf(look.body), ...labOf(look.ink), look.lit, look["rest-l"], look["light-c"]];
/** How far two themes lie apart, by what the rules read of them. @param {Look} a @param {Look} b */
export const distance = (a, b) => Math.hypot(...placeOf(a).map((v, i) => v - placeOf(b)[i]));

/** A theme within every slider's ends and the file's own bounds: what `readable` begins from. @param {Look} look @returns {Look} */
function within(look) {
  let out = look;
  for (const s of Object.values(SLIDERS)) {
    const v = s.get(out);
    if (v < s.min || v > s.max) out = s.set(out, Math.min(s.max, Math.max(s.min, v)));
  }
  return out;
}

/** Themes known to pass for a dark and for a light body (first the design system's olive and putty, then a deeper and a paler one), the ground `readable` stands on. */
const SAFE = Object.freeze([
  [{ body: 0.425, bodyC: 0.042, ink: 0.94, inkC: 0.035, lit: 0.8, rest: 0.26, lightC: 0.145 }, { body: 0.24, bodyC: 0.02, ink: 0.8, inkC: 0.02, lit: 0.78, rest: 0.4, lightC: 0.1 }],
  [{ body: 0.875, bodyC: 0.02, ink: 0.29, inkC: 0.035, lit: 0.46, rest: 0.76, lightC: 0.13 }, { body: 0.95, bodyC: 0.01, ink: 0.36, inkC: 0.02, lit: 0.42, rest: 0.66, lightC: 0.1 }],
]);
/** The sliders `readable` may move, and the smallest and the first move it tries. */
const FREE = Object.freeze(["body-l", "body-c", "ink-l", "ink-c", "lit", "rest", "chroma"]);
const [FIRST, LAST] = [0.08, 0.002];
/** The contrast each pair gets over its least where that can be had: right at a rule the next slider, a hue's too, would stop at once. */
export const ROOM = 0.2;

/**
 * The nearest theme that passes: `wish` itself where it does; else, for a dark and for a light body, two themes known to pass are
 * brought to it as near as the rules allow, by single moves and moves of two seeds together, ever smaller, and the nearest of the
 * four is taken. The hues stay as wished. `hold`: a slider whose value the person asked for: it stays exactly there if any theme
 * with it passes. Each pair gets a little more contrast than it needs (ROOM) where the values held allow it.
 * @param {Look} wish @param {string[]} [hold] @returns {Look}
 */
export function readable(wish, hold = []) {
  const aim = within(wish);
  if (passes(aim)) return aim;
  const roomy = nearest(aim, hold, ROOM);
  if (roomy && roomy.far < LOST) return roomy.look;
  return nearest(aim, hold, 0)?.look ?? aim;
}

/** Added to the distance of a theme that could not keep a value held: any that keeps it is nearer. */
const LOST = 10;
/** @param {Look} aim @param {string[]} hold @param {number} room */
function nearest(aim, hold, room) {
  let best = null;
  for (const [light, safe] of [aim.light, 1 - aim.light].flatMap((l) => SAFE[l].map((one) => /** @type {const} */ ([l, one])))) {
    /** @type {Look} */
    let at = { ...aim, light, body: [safe.body, Math.min(aim.body[1], safe.bodyC), aim.body[2]], ink: [safe.ink, Math.min(aim.ink[1], safe.inkC), aim.ink[2]], lit: safe.lit, "rest-l": safe.rest, "light-c": Math.min(aim["light-c"], safe.lightC) };
    // the hues are the person's: a light that is too red with them is the only thing they can break, and less colour cures it
    for (const s of [SLIDERS.chroma, SLIDERS["ink-c"], SLIDERS["body-c"]]) if (!passes(at, room)) at = s.set(at, 0);
    if (!passes(at, room)) continue;
    // what the person holds goes first, straight to where it was asked for, the others giving way
    for (const id of hold) at = pressed(at, id, SLIDERS[id].get(aim), room);
    const free = FREE.filter((id) => !hold.includes(id));
    at = nearer(at, aim, free, room);
    const kept = hold.every((id) => Math.abs(SLIDERS[id].get(at) - SLIDERS[id].get(aim)) < 1e-6);
    const far = distance(at, aim) + (kept ? 0 : LOST);
    if (!best || far < best.far) best = { look: at, far };
  }
  return best;
}

/** A slider brought to `want` with the others giving way: where it stops, the ink, the light and the lamp move away from the body until it can go on. @param {Look} look @param {string} id @param {number} want @param {number} room */
function pressed(look, id, want, room) {
  let at = look;
  for (let turn = 0; turn < 40; turn += 1) {
    const got = reach(at, id, want, room);
    at = got.look;
    if (!got.stopped.length) return at;
    // more room: ink and danger as far from the body as they go, the light with them, the colours let go a little
    const out = at.light ? { "ink-l": -0.05, lit: -0.04, chroma: -0.02, "ink-c": -0.02, "body-c": -0.02, rest: -0.04 } : { "ink-l": 0.05, lit: 0.04, chroma: -0.02, "ink-c": -0.02, "body-c": -0.02, rest: 0.04 };
    const was = at;
    for (const [other, by] of Object.entries(out)) if (other !== id) at = reach(at, other, SLIDERS[other].get(at) + by, room).look;
    if (at === was) return at;
  }
  return at;
}

/** `at` brought nearer to `aim` by the sliders `free`, one or two at a time, never through a theme that does not pass. @param {Look} at @param {Look} aim @param {string[]} free @param {number} room */
function nearer(at, aim, free, room) {
  let far = distance(at, aim);
  const move = (/** @type {Look} */ look, /** @type {string} */ id, /** @type {number} */ by) => {
    const s = SLIDERS[id];
    const [v, to] = [s.get(look), s.get(aim)];
    // a move toward the aim never goes past it
    const next = Math.abs(to - v) <= Math.abs(by) && Math.sign(to - v) === Math.sign(by) ? to : v + by;
    return s.set(look, tidy(Math.min(s.max, Math.max(s.min, next))));
  };
  /** Takes the move where it is nearer and passes. @param {Look} look */
  const take = (look) => {
    const d = distance(look, aim);
    if (d >= far - 1e-6 || !passes(look, room)) return false;
    [at, far] = [look, d];
    return true;
  };
  for (let by = FIRST; by >= LAST; by /= 2) {
    for (let moved = true; moved; ) {
      moved = false;
      for (const id of free) for (const way of [by, -by]) while (take(move(at, id, way))) moved = true;
      if (moved) continue;
      for (let i = 0; i < free.length; i += 1) for (let j = i + 1; j < free.length; j += 1) for (const x of [by, -by]) for (const y of [by, -by]) if (take(move(move(at, free[i], x), free[j], y))) moved = true;
    }
  }
  return at;
}

// --- between two themes, and the way back -------------------------------------------------------------------------------

/** A theme between two: `k` 0 is `a`, 1 is exactly `b`. @param {Look} a @param {Look} b @param {number} k @returns {Look} */
export function mixLooks(a, b, k) {
  if (k >= 1) return b;
  const out = /** @type {any} */ ({ ...b, body: mixColours(a.body, b.body, k), ink: mixColours(a.ink, b.ink, k) });
  for (const name of /** @type {const} */ (["lit", "rest-l", "light-c", "radius", "thick", "grain", "drop"])) out[name] = tidy(a[name] + (b[name] - a[name]) * k);
  return out;
}
/** How far apart two themes look at their most: whether the desk may glide from one to the other or fades (theme-editor.js). A dark and a light body are as far apart as can be. @param {Look} a @param {Look} b */
export const farApart = (a, b) => (a.light !== b.light ? 1 : Math.max(apart(a.body, b.body), apart(a.ink, b.ink), Math.abs(a.lit - b.lit), Math.abs(a["rest-l"] - b["rest-l"])));
export const same = (/** @type {Look} */ a, /** @type {Look} */ b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Moves of one slider this close together (ms) are one step of Undo. */
const ONE_MOVE_MS = 1200;
/** The most steps kept. */
const MOST_STEPS = 200;

/** The way back through an editing: Undo takes back one step at a time; the start is where it began. */
export class Steps {
  /** @type {Look[]} */
  #before = [];
  #last = { by: "", at: -Infinity };

  /** @param {Look} start */
  constructor(start) {
    this.start = start;
  }

  /** The theme is about to change by `by` (a slider's name, or "" for a change of its own): `look` is what it is now. @param {Look} look @param {string} by @param {number} at The time, ms. */
  note(look, by, at) {
    const goes = by !== "" && by === this.#last.by && at - this.#last.at < ONE_MOVE_MS;
    this.#last = { by, at };
    if (goes) return;
    this.#before.push(look);
    if (this.#before.length > MOST_STEPS) this.#before.shift();
  }

  /** Whether there is a step to take back. */
  get any() {
    return this.#before.length > 0;
  }

  /** The theme before the last step, or null. */
  undo() {
    this.#last = { by: "", at: -Infinity };
    return this.#before.pop() ?? null;
  }
}
