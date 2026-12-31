// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A body colour as a small file: the Design Tokens Format (2025.10) holding only a theme's seeds (design-system's SEED_NAMES,
// tokens.css), and the rules a theme of one's own must keep. The file check, a shared body colour (share.js) and the editor's
// sliders (theme-edit.js) all ask the same code here, so the editor never makes what the app refuses. The ramp is not in the
// file: how frequency becomes colour is a person's choice for their own eyes, not part of a theme. No page in it: it runs in Node.
//   THEME_SCHEMA   the file's JSON Schema (scripts/schema.mjs writes schema/theme.schema.json from it)
//   themeFileOf    the seeds a page wears (design-system's themeSeeds, CSS text) as the file
//   seedsOf        the file read back: the seeds as CSS text for design-system's setSeeds, or why it cannot be worn
//   lookOf, seedsFrom   the seeds as numbers (a Look), and back to CSS text
//   brokenBy, brokenSaid, passes   the rules a Look breaks, one of them in words, and whether it breaks none
// The rules, on every ramp a person may choose, as a screen shows them (design-system's seeds.js works them out on numbers, and
// its tests hold them to a real page): text 4.5 : 1, marks and lights 3 : 1; no light stronger or more colourful than the
// strongest of the four built-in themes (MOST_LIGHT_SPAN, MOST_LIGHT_C), so a theme cannot raise the flashing amplitude, and none
// so near an unlit lamp that it no longer shows (LEAST_LIGHT_SPAN); no light and no unlit lamp in a saturated red (SATURATED_RED), so nothing pulses in one (DESIGN.md section 2); a slow time under
// 300 ms; colours a screen can show; a spring that runs forward in time.
//
// The file: { "$description"?, "$extensions": { "io.github.chethandvg.patchdeck": { format "patchdeck.theme", version 1, name,
// named? (one of the four built-in themes: the file is that theme, and the Body colour choice takes it) } }, "seed": { body, ink
// (colors in oklch), light (0 or 1: a light body), lit, rest-l, light-c (numbers), radius, thick (dimensions in px), grain, drop
// (numbers), slow (a duration), spring (a cubicBezier; left out where the page's spring is a linear() easing, which the format
// has no type for: the page that opens it keeps its own) } }, each token { "$type", "$value" }. Numbers are read in any form a
// page computes them in (".46", "0.28s"); the colours come from design-system's themeSeeds in oklch.

import { SEED_NAMES } from "@chethandvg/design-system/core.js";
import { RAMPS, seedContrast, seedLight } from "@chethandvg/design-system/seeds.js";
import { check } from "./schema.js";
import { joined, num, t } from "./text.js";

export const THEME_FORMAT = "patchdeck.theme";
export const THEME_VERSION = 1;
/** The key of Patchdeck's own fields among the file's $extensions (the format asks for a key of one's own, in reverse domain notation). */
export const EXT = "io.github.chethandvg.patchdeck";
/** The design system's four themes, by the value the Body colour choice gives each. */
export const THEMES = Object.freeze(["olive", "putty", "graphite", "clay"]);
/**
 * The largest light span (how far a full light's lightness lies from an unlit lamp's) of the four built-in themes, over every
 * frequency place and ramp, as the page shows it: graphite's at the top of the blue-yellow ramp, whose tilt adds 0.09 (0.83 +
 * 0.09 - 0.26).
 */
export const MOST_LIGHT_SPAN = 0.66;
/**
 * How far a full light must lie from an unlit lamp at the least, on its own side of it (brighter on a dark body, stronger as ink is
 * on a light one), at every frequency place: nearer than this a lamp that is lit looks like one that is not, and the desk no longer
 * shows the sound. The built-in themes' least is clay's 0.295.
 */
export const LEAST_LIGHT_SPAN = 0.2;
/** The most colourful full light of the four built-in themes (graphite's chroma): a theme's light-c may not be more. */
export const MOST_LIGHT_C = 0.15;
/** WCAG 2.0's saturated red: a colour whose red share R / (R + G + B) is 0.8 or more, R, G and B the screen's linear values (as in relative luminance; design-system's themeLight). */
export const SATURATED_RED = 0.8;
/** A state change takes under 300 ms (DESIGN.md section 2): a theme's slow time may not be longer. */
export const SLOWEST_MS = 300;

/** Each seed's token in the file: its name (the seed's, without "--seed-" or "--dj-"), its type and bounds. */
export const RULES = Object.freeze({
  body: { type: "color" },
  ink: { type: "color" },
  light: { type: "number", enum: [0, 1] },
  lit: { type: "number", min: 0, max: 1 },
  "rest-l": { type: "number", min: 0, max: 1 },
  "light-c": { type: "number", min: 0, max: MOST_LIGHT_C },
  radius: { type: "dimension", min: 0, max: 24 },
  thick: { type: "dimension", min: 0, max: 16 },
  grain: { type: "number", min: 0, max: 1 },
  drop: { type: "number", min: 0, max: 0.3 },
  slow: { type: "duration" },
  spring: { type: "cubicBezier", optional: true }, // a linear() spring (the browsers that have it) has no type in the format: left out
});
/** A seed's token name in the file. @param {string} seed */
const tokenOf = (seed) => seed.replace(/^--(seed|dj)-/, "");
/** @param {string} seed */
const ruleOf = (seed) => {
  const rule = /** @type {Record<string, any>} */ (RULES)[tokenOf(seed)];
  if (!rule) throw new Error(`theme-file.js has no rule for the seed ${seed}`); // a seed the design system added: give it one
  return rule;
};

/** The JSON Schema of a token's $value, by its type. @param {any} rule */
function valueSchema(rule) {
  if (rule.type === "color") {
    return {
      type: "object",
      required: ["colorSpace", "components"],
      additionalProperties: false,
      properties: { colorSpace: { const: "oklch" }, components: { type: "array", minItems: 3, maxItems: 3, items: { type: "number", minimum: 0, maximum: 360 } }, alpha: { const: 1 }, hex: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" } },
    };
  }
  if (rule.type === "dimension") return { type: "object", required: ["value", "unit"], additionalProperties: false, properties: { value: { type: "number", minimum: rule.min, maximum: rule.max }, unit: { const: "px" } } };
  if (rule.type === "duration") return { type: "object", required: ["value", "unit"], additionalProperties: false, properties: { value: { type: "number", minimum: 0 }, unit: { enum: ["ms", "s"] } } };
  if (rule.type === "cubicBezier") return { type: "array", minItems: 4, maxItems: 4, items: { type: "number", minimum: -2, maximum: 3 } };
  return rule.enum ? { enum: rule.enum } : { type: "number", minimum: rule.min, maximum: rule.max };
}

/** The file's JSON Schema (draft 2020-12): the one source of its rules. */
export const THEME_SCHEMA = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://github.com/chethandvg/patchdeck/schema/theme.schema.json",
  title: "A Patchdeck body colour",
  description:
    "A theme's seeds as design tokens (Design Tokens Format 2025.10). Version 1 is the form Patchdeck 1.0 keeps: a later version reads every version-1 file as this one does, keeps the meaning of every token, adds tokens only as optional ones under a new version number, and still reads a token under the name it has here.",
  type: "object",
  required: ["$extensions", "seed"],
  additionalProperties: false,
  properties: {
    $description: { type: "string", maxLength: 400 },
    $extensions: {
      type: "object",
      required: [EXT],
      properties: {
        [EXT]: {
          type: "object",
          required: ["format", "version", "name"],
          additionalProperties: false,
          properties: { format: { const: THEME_FORMAT }, version: { const: THEME_VERSION }, name: { type: "string", minLength: 1, maxLength: 80 }, named: { enum: THEMES } },
        },
      },
    },
    seed: {
      type: "object",
      required: SEED_NAMES.map(tokenOf).filter((name) => !/** @type {any} */ (RULES)[name].optional),
      additionalProperties: false,
      properties: {
        $description: { type: "string", maxLength: 400 },
        ...Object.fromEntries(
          SEED_NAMES.map((seed) => {
            const rule = ruleOf(seed);
            return [tokenOf(seed), { type: "object", required: ["$type", "$value"], additionalProperties: false, properties: { $type: { const: rule.type }, $value: valueSchema(rule), $description: { type: "string", maxLength: 400 } } }];
          }),
        ),
      },
    },
  },
});

const NUMBER = "(-?\\d*\\.?\\d+(?:e-?\\d+)?)";
/** How a seed's CSS text is read, by its type. */
const READ = {
  color: new RegExp(`^oklch\\(\\s*${NUMBER}\\s+${NUMBER}\\s+${NUMBER}\\s*\\)$`, "i"),
  number: new RegExp(`^${NUMBER}$`),
  dimension: new RegExp(`^${NUMBER}px$`),
  duration: new RegExp(`^${NUMBER}(ms|s)$`),
  cubicBezier: new RegExp(`^cubic-bezier\\(\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*\\)$`),
};

/** A seed's CSS text as its token's $value; undefined where the text is in a form the format has no type for. @param {string} name @param {unknown} css @returns {any} */
function valueOf(name, css) {
  const { type } = ruleOf(name);
  const m = READ[/** @type {keyof typeof READ} */ (type)].exec(String(css ?? "").trim());
  if (!m) return undefined;
  const n = m.slice(1).filter((x) => x !== undefined && !/^(ms|s)$/.test(x)).map(Number);
  return type === "color" ? { colorSpace: "oklch", components: n } : type === "dimension" ? { value: n[0], unit: "px" } : type === "duration" ? { value: n[0], unit: m[2] } : type === "cubicBezier" ? n : n[0];
}

/**
 * The seeds a page wears (design-system's themeSeeds: each of SEED_NAMES as CSS text) as a theme file called `name`;
 * `named` where it is one of the four built-in themes. Null where a seed is in a form a file cannot hold.
 * @param {Record<string, string>} seeds @param {string} name @param {string} [named]
 */
export function themeFileOf(seeds, name, named) {
  /** @type {Record<string, any>} */
  const seed = {};
  for (const name of SEED_NAMES) {
    const value = valueOf(name, seeds[name]);
    if (value !== undefined) seed[tokenOf(name)] = { $type: ruleOf(name).type, $value: value };
    else if (!ruleOf(name).optional) return null;
  }
  return { $extensions: { [EXT]: { format: THEME_FORMAT, version: THEME_VERSION, name: [...name].slice(0, 80).join(""), ...(named && THEMES.includes(named) && { named }) } }, seed };
}

/** A token's value as CSS text, as setSeeds takes it. @param {any} rule @param {any} value */
const cssOf = (rule, value) =>
  rule.type === "color" ? `oklch(${value.components.join(" ")})` : rule.type === "dimension" ? `${value.value}px` : rule.type === "duration" ? `${value.value}${value.unit}` : rule.type === "cubicBezier" ? `cubic-bezier(${value.join(", ")})` : String(value);

/**
 * A theme's seeds as numbers, by their tokens' names: the two colours in oklch, `radius` and `thick` in px, `slow` in ms; `spring`
 * is left out where the seeds have none a file could hold.
 * @typedef {{ body: [number, number, number], ink: [number, number, number], light: number, lit: number, "rest-l": number, "light-c": number, radius: number, thick: number, grain: number, drop: number, slow: number, spring?: number[] }} Look
 */

/** Seeds as CSS text (setSeeds, themeSeeds) as numbers; null where a file could not hold them. @param {Record<string, string>} seeds @returns {Look | null} */
export function lookOf(seeds) {
  /** @type {Record<string, any>} */
  const look = {};
  for (const name of SEED_NAMES) {
    const value = valueOf(name, seeds[name]);
    const { type, optional } = ruleOf(name);
    if (value === undefined && !optional) return null;
    if (value === undefined) continue;
    look[tokenOf(name)] = type === "color" ? value.components : type === "dimension" ? value.value : type === "duration" ? value.value * (value.unit === "s" ? 1000 : 1) : value;
  }
  return /** @type {Look} */ (look);
}

/** A Look as CSS text, as setSeeds and themeFileOf take it. @param {Look} look @returns {Record<string, string>} */
export function seedsFrom(look) {
  return Object.fromEntries(SEED_NAMES.filter((name) => /** @type {any} */ (look)[tokenOf(name)] !== undefined).map((name) => {
    const rule = ruleOf(name);
    const v = /** @type {any} */ (look)[tokenOf(name)];
    return [name, cssOf(rule, rule.type === "color" ? { components: v } : rule.type === "dimension" ? { value: v, unit: "px" } : rule.type === "duration" ? { value: v, unit: "ms" } : v)];
  }));
}

/**
 * A rule a theme breaks: a colour out of range ("colour", with the token `of`), a spring that runs back in time ("spring"), a slow
 * time too long ("slow"), a light too strong ("span"), too much like an unlit lamp ("faint") or too red ("red"), or a pair with too little contrast ("contrast").
 * @typedef {{ rule: "colour" | "spring" | "slow" | "span" | "faint" | "red" | "contrast", of?: "body" | "ink", lch?: number[], ms?: number, span?: number, red?: number, a?: string, b?: string, ratio?: number, need?: number }} Broken
 */

/** Every rule a theme breaks, the cheapest asked first; the same one may come once a ramp. `room`: how much more contrast than its least each pair is to have. @param {Look} look @param {number} [room] @returns {Generator<Broken>} */
function* breaks(look, room = 0) {
  for (const of of /** @type {const} */ (["body", "ink"])) if (look[of][0] > 1 || look[of][1] > 0.4) yield { rule: "colour", of, lch: look[of] };
  const [x1, , x2] = look.spring ?? [0, 0, 0, 0];
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) yield { rule: "spring" };
  if (look.slow > SLOWEST_MS) yield { rule: "slow", ms: look.slow };
  const seeds = { body: look.body, ink: look.ink, light: look.light, lit: look.lit, restL: look["rest-l"], lightC: look["light-c"] };
  for (const [ramp, { tilt }] of Object.entries(RAMPS)) {
    const { span, red } = seedLight(seeds, ramp);
    if (span > MOST_LIGHT_SPAN + 1e-9) yield { rule: "span", span };
    // its weakest light: at the low end of a ramp that gets lighter, on a dark body; on a light one the tilt only makes it stronger
    const least = look.light ? look["rest-l"] - look.lit : look.lit - tilt / 2 - look["rest-l"];
    if (least < LEAST_LIGHT_SPAN - 1e-9) yield { rule: "faint", span: least };
    if (red >= SATURATED_RED) yield { rule: "red", red };
  }
  for (const ramp of Object.keys(RAMPS)) for (const { a, b, ratio, need } of seedContrast(seeds, ramp)) if (ratio < need + room) yield { rule: "contrast", a, b, ratio, need };
}

/** Whether a theme keeps every rule, each pair of colours with `room` more contrast than it needs. @param {Look} look @param {number} [room] */
export const passes = (look, room = 0) => !!breaks(look, room).next().done;

/** The rules a theme breaks, each once, by its worst case over the ramps and the frequency places. @param {Look} look @param {number} [room] As `passes` has it. @returns {Broken[]} */
export function brokenBy(look, room = 0) {
  /** @type {Map<string, Broken>} */
  const out = new Map();
  const worse = (/** @type {Broken} */ x, /** @type {Broken} */ y) => (x.ratio ?? 0) < (y.ratio ?? 0) || (x.rule === "faint" ? (x.span ?? 0) < (y.span ?? 0) : (x.span ?? 0) > (y.span ?? 0)) || (x.red ?? 0) > (y.red ?? 0);
  for (const x of breaks(look, room)) {
    const key = [x.rule, x.of, x.a, x.b].join(" ");
    const had = out.get(key);
    if (!had || worse(x, had)) out.set(key, x);
  }
  return [...out.values()];
}

/** Each token a pair names, in words. @type {Readonly<Record<string, import("./text.js").TextKey>>} */
const TOKEN_WORDS = Object.freeze({
  "--dj-ink": "share.token.ink",
  "--dj-ink-2": "share.token.ink2",
  "--dj-ink-3": "share.token.ink3",
  "--dj-body": "share.token.body",
  "--dj-well": "share.token.well",
  "--dj-raise": "share.token.raise",
  "--dj-pipe": "share.token.pipe",
  "--dj-white": "share.token.white",
  "--dj-focus": "share.token.focus",
  "--dj-focus-2": "share.token.focus2",
  light: "share.token.light",
});

/** A broken rule in words, to stand in a {why}. @param {Broken} x */
export function brokenSaid(x) {
  const [l, c, h] = x.lch ?? [0, 0, 0];
  if (x.rule === "colour") return t(x.of === "body" ? "share.theme.colour.body" : "share.theme.colour.ink", { l: num(l, { digits: 3 }), c: num(c, { digits: 3 }), h: num(h, { digits: 1 }) });
  if (x.rule === "spring") return t("share.theme.spring");
  if (x.rule === "slow") return t("share.theme.slow", { ms: num(x.ms ?? 0, { digits: 0 }), most: SLOWEST_MS });
  if (x.rule === "span") return t("share.theme.span", { span: num(x.span ?? 0, { digits: 3 }), most: num(MOST_LIGHT_SPAN, { digits: 2 }) });
  if (x.rule === "faint") return t("share.theme.faint", { span: num(Math.max(0, x.span ?? 0), { digits: 2 }), least: num(LEAST_LIGHT_SPAN, { digits: 2 }) });
  if (x.rule === "red") return t("share.theme.red", { share: num(x.red ?? 0, { digits: 2 }), most: num(SATURATED_RED, { digits: 2 }) });
  return t("share.theme.contrast", { a: t(TOKEN_WORDS[x.a ?? ""]), b: t(TOKEN_WORDS[x.b ?? ""]), ratio: num(x.ratio ?? 0, { digits: 2 }), need: num(x.need ?? 0, { digits: 1 }) });
}

/**
 * A theme file read: its seeds as CSS text (for design-system's setSeeds), its name and the built-in theme it names, or why it
 * cannot be worn, in words: what its schema refuses, or the rules it breaks (brokenBy). A file that names a built-in theme is that
 * theme, whatever its seeds, so only its form is checked.
 * @param {any} file
 * @returns {{ seeds: Record<string, string>, name: string, named?: string } | { error: string }}
 */
export function seedsOf(file) {
  const refuse = (/** @type {string[]} */ why) => ({ error: t("share.theme.cannot", { why: joined(why.slice(0, 3), "kit.problems") }) });
  const problems = check(THEME_SCHEMA, file);
  if (problems.length) return refuse(problems);
  const { seed } = file;
  const { name, named } = file.$extensions[EXT];
  const seeds = Object.fromEntries(SEED_NAMES.filter((s) => Object.hasOwn(seed, tokenOf(s))).map((s) => [s, cssOf(ruleOf(s), seed[tokenOf(s)].$value)]));
  const broken = named ? [] : brokenBy(/** @type {Look} */ (lookOf(seeds)));
  return broken.length ? refuse(broken.map(brokenSaid)) : { seeds, name, ...(named && { named }) };
}
