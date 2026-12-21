// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A body colour as a small file: the Design Tokens Format (2025.10) holding only a theme's seeds (design-system's SEED_NAMES,
// tokens.css), so the theme editor that comes later writes the same file (DESIGN.md section 3: "a stored theme is a small
// file in the Design Tokens format"). The ramp is not in it: how frequency becomes colour is a person's choice for their own
// eyes, not part of a theme. No page in it: it runs in Node.
//   THEME_SCHEMA   the file's JSON Schema (scripts/schema.mjs writes schema/theme.schema.json from it)
//   themeFileOf    the seeds a page wears (design-system's themeSeeds, CSS text) as the file
//   seedsOf        the file read back: the seeds as CSS text for design-system's setSeeds, or why it cannot be worn
// A file is refused when its light would be stronger or more colourful than that of any of the four built-in themes
// (MOST_LIGHT_SPAN, MOST_LIGHT_C), so a theme cannot raise the flashing amplitude, and when its slow time is not under 300 ms.
// What only a page can measure is measured there, on every ramp, as the screen shows it (share-panel.js): its contrast (text
// 4.5 : 1, marks and lights 3 : 1), its light's span over every frequency place (a ramp may tilt it), and no light or unlit lamp
// in a saturated red (SATURATED_RED), so nothing pulses in one (DESIGN.md section 2).
//
// The file: { "$description"?, "$extensions": { "io.github.chethandvg.patchdeck": { format "patchdeck.theme", version 1, name,
// named? (one of the four built-in themes: the file is that theme, and the Body colour choice takes it) } }, "seed": { body, ink
// (colors in oklch), light (0 or 1: a light body), lit, rest-l, light-c (numbers), radius, thick (dimensions in px), grain, drop
// (numbers), slow (a duration), spring (a cubicBezier; left out where the page's spring is a linear() easing, which the format
// has no type for: the page that opens it keeps its own) } }, each token { "$type", "$value" }. Numbers are read in any form a
// page computes them in (".46", "0.28s"); the colours come from design-system's themeSeeds in oklch.

import { SEED_NAMES } from "@chethandvg/design-system/core.js";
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
 * 0.09 - 0.26). On a ramp without tilt a theme's span is its lit less its rest-l, which a file is checked for here.
 */
export const MOST_LIGHT_SPAN = 0.66;
/** The most colourful full light of the four built-in themes (graphite's chroma): a theme's light-c may not be more. */
export const MOST_LIGHT_C = 0.15;
/** WCAG 2.0's saturated red: a colour whose red share R / (R + G + B) is 0.8 or more, R, G and B the screen's linear values (as in relative luminance; design-system's themeLight). */
export const SATURATED_RED = 0.8;
/** A state change takes under 300 ms (DESIGN.md section 2): a theme's slow time may not be longer. */
export const SLOWEST_MS = 300;

/** Each seed's token in the file: its name (the seed's, without "--seed-" or "--dj-"), its type and bounds. */
const RULES = Object.freeze({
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

/**
 * The seeds a page wears (design-system's themeSeeds: each of SEED_NAMES as CSS text) as a theme file called `name`;
 * `named` where it is one of the four built-in themes. Null where a seed is in a form a file cannot hold.
 * @param {Record<string, string>} seeds @param {string} name @param {string} [named]
 */
export function themeFileOf(seeds, name, named) {
  /** @type {Record<string, any>} */
  const seed = {};
  for (const name of SEED_NAMES) {
    const rule = ruleOf(name);
    const m = READ[/** @type {keyof typeof READ} */ (rule.type === "color" || rule.type === "dimension" || rule.type === "duration" || rule.type === "cubicBezier" ? rule.type : "number")].exec(String(seeds[name] ?? "").trim());
    if (!m && rule.optional) continue;
    if (!m) return null;
    const n = m.slice(1).filter((x) => x !== undefined && !/^(ms|s)$/.test(x)).map(Number);
    const value = rule.type === "color" ? { colorSpace: "oklch", components: n } : rule.type === "dimension" ? { value: n[0], unit: "px" } : rule.type === "duration" ? { value: n[0], unit: m[2] } : rule.type === "cubicBezier" ? n : n[0];
    seed[tokenOf(name)] = { $type: rule.type, $value: value };
  }
  return { $extensions: { [EXT]: { format: THEME_FORMAT, version: THEME_VERSION, name: [...name].slice(0, 80).join(""), ...(named && THEMES.includes(named) && { named }) } }, seed };
}

/** A token's value as CSS text, as setSeeds takes it. @param {any} rule @param {any} value */
const cssOf = (rule, value) =>
  rule.type === "color" ? `oklch(${value.components.join(" ")})` : rule.type === "dimension" ? `${value.value}px` : rule.type === "duration" ? `${value.value}${value.unit}` : rule.type === "cubicBezier" ? `cubic-bezier(${value.join(", ")})` : String(value);

/**
 * A theme file read: its seeds as CSS text (for design-system's setSeeds), its name and the built-in theme it names, or why it
 * cannot be worn, in words: what its schema refuses, a colour out of oklch's range, a spring that runs back in time, a light
 * stronger than the built-in themes' on a ramp without tilt (MOST_LIGHT_SPAN; the page measures every ramp) or a slow time not
 * under SLOWEST_MS.
 * @param {any} file
 * @returns {{ seeds: Record<string, string>, name: string, named?: string } | { error: string }}
 */
export function seedsOf(file) {
  const refuse = (/** @type {string[]} */ why) => ({ error: t("share.theme.cannot", { why: joined(why.slice(0, 3), "kit.problems") }) });
  const problems = check(THEME_SCHEMA, file);
  if (problems.length) return refuse(problems);
  const seed = file.seed;
  const bad = [];
  for (const name of ["body", "ink"]) {
    const [l, c, h] = seed[name].$value.components;
    if (l > 1 || c > 0.4) bad.push(t(name === "body" ? "share.theme.colour.body" : "share.theme.colour.ink", { l: num(l, { digits: 3 }), c: num(c, { digits: 3 }), h: num(h, { digits: 1 }) }));
  }
  const [x1, , x2] = seed.spring?.$value ?? [0, 0, 0, 0];
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) bad.push(t("share.theme.spring"));
  const span = Math.abs(seed.lit.$value - seed["rest-l"].$value);
  if (span > MOST_LIGHT_SPAN + 1e-9) bad.push(t("share.theme.span", { span: num(span, { digits: 3 }), most: num(MOST_LIGHT_SPAN, { digits: 2 }) }));
  const slow = seed.slow.$value.value * (seed.slow.$value.unit === "s" ? 1000 : 1);
  if (slow > SLOWEST_MS) bad.push(t("share.theme.slow", { ms: num(slow, { digits: 0 }), most: SLOWEST_MS }));
  if (bad.length) return refuse(bad);
  const { name, named } = file.$extensions[EXT];
  return { seeds: Object.fromEntries(SEED_NAMES.filter((s) => Object.hasOwn(seed, tokenOf(s))).map((s) => [s, cssOf(ruleOf(s), seed[tokenOf(s)].$value)])), name, ...(named && { named }) };
}
