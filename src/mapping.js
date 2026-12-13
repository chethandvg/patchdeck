// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A controller's mapping: a small JSON file that joins hardware controls to controls on the desk. Its JSON
// Schema is MAPPING_SCHEMA (the one source; scripts/schema.mjs writes schema/mapping.schema.json from it).
// A mapping is kept on the device in the settings store (the key "mapping:" and the controller's name), and
// exported and imported as a file; check, toFile and fromFile read and write it, with any problem in words.
//
//   format   "patchdeck-mapping"      version  1      name  what the person calls it (1 to 80 characters)
//   port     the controller's input as the browser names it (at most 200 characters)
//   binds    up to 512 of:
//     from   { kind: note | cc | cc14 | bend, channel 1 to 16, number } (a note's number 0 to 127; a control
//            change's 0 to 119, as 120 to 127 are MIDI's channel modes; cc14 is a pair, its number 0 to 31
//            and its fine half that plus 32; bend has none)
//     form   for a control change: absolute (the default), twos, sign or offset (the endless knobs' forms)
//     first  for a pair: the half the controller sends first, coarse (the default, MIDI 1.0's order) or fine
//     to     { module: the desk module's id ("deck:A"), part: its control's name ("tempo"; "power" is its
//            switch, "jog" a deck's place), cell: a pad's or step's index for a grid }
//     lights false: the controller's light for it is left alone (true by default)
//     turn   a jog wheel's ticks in one turn (16 to 4096; 128 by default)

import { FORMS } from "./midi.js";
import { check as checkSchema } from "./schema.js";

export const FORMAT = "patchdeck-mapping";
export const VERSION = 1;
/** The most binds a mapping holds: more than any controller has controls. */
export const MOST_BINDS = 512;

const BIND = {
  type: "object",
  required: ["from", "to"],
  additionalProperties: false,
  properties: {
    from: {
      type: "object",
      required: ["kind", "channel"],
      additionalProperties: false,
      properties: {
        kind: { enum: ["note", "cc", "cc14", "bend"] },
        channel: { type: "integer", minimum: 1, maximum: 16 },
        number: { type: "integer", minimum: 0, maximum: 127 },
      },
      allOf: [
        { if: { properties: { kind: { const: "cc14" } } }, then: { properties: { number: { maximum: 31 } } } },
        { if: { properties: { kind: { const: "cc" } } }, then: { properties: { number: { maximum: 119, description: "120 to 127 are MIDI's channel modes, which no control sends" } } } },
        { if: { properties: { kind: { enum: ["note", "cc", "cc14"] } } }, then: { required: ["number"] } },
      ],
    },
    form: { enum: [...FORMS] },
    first: { enum: ["coarse", "fine"], description: "which half of a 14-bit pair the controller sends first (coarse when not given, as MIDI 1.0 orders them)" },
    to: {
      type: "object",
      required: ["module", "part"],
      additionalProperties: false,
      properties: {
        module: { type: "string", pattern: "^[a-z]+(:[A-Za-z0-9]+)?$", description: "a desk module's id, such as deck:A or master" },
        part: { type: "string", pattern: "^[a-z][a-zA-Z0-9-]*$", description: "a control's name, such as tempo, play or power" },
        cell: { type: "integer", minimum: 0, maximum: 127 },
      },
    },
    lights: { type: "boolean" },
    turn: { type: "integer", minimum: 16, maximum: 4096 },
  },
  allOf: [
    { if: { required: ["form"] }, then: { properties: { from: { properties: { kind: { const: "cc" } } } } } },
    { if: { required: ["first"] }, then: { properties: { from: { properties: { kind: { const: "cc14" } } } } } },
  ],
};

/** The mapping file's JSON Schema (2020-12): the one source of its rules. */
export const MAPPING_SCHEMA = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://github.com/chethandvg/patchdeck/schema/mapping.schema.json",
  title: "Patchdeck controller mapping",
  description: "Joins the controls of a MIDI controller to controls on Patchdeck's desk.",
  type: "object",
  required: ["format", "version", "name", "binds"],
  additionalProperties: false,
  properties: {
    format: { const: FORMAT },
    version: { const: VERSION },
    name: { type: "string", minLength: 1, maxLength: 80 },
    port: { type: "string", maxLength: 200 },
    binds: { type: "array", maxItems: MOST_BINDS, items: BIND },
  },
});

/** @typedef {import("./midi.js").Bind} Bind */
/** @typedef {{ format: string, version: number, name: string, port?: string, binds: Bind[] }} Mapping */

/** The problems of a mapping file, in plain words (none: an empty list). @param {any} file */
export const check = (file) => checkSchema(MAPPING_SCHEMA, file);

/**
 * A mapping as it is kept and written: its binds, its name (1 to 80 characters; "My controller" when there is
 * none) and its controller's name.
 * @param {Bind[]} binds
 * @param {{ name?: string, port?: string }} about
 * @returns {Mapping}
 */
export const mappingOf = (binds, { name = "", port = "" }) => ({ format: FORMAT, version: VERSION, name: [...(name || port || "My controller")].slice(0, 80).join(""), ...(port && { port: [...port].slice(0, 200).join("") }), binds });

/** A mapping as the file's text. @param {Bind[]} binds @param {{ name?: string, port?: string }} about */
export const toFile = (binds, about) => `${JSON.stringify(mappingOf(binds, about), null, 2)}\n`;

/**
 * A mapping file's text read: the mapping, or its problems in words.
 * @param {string} text
 * @returns {{ file: Mapping | null, problems: string[] }}
 */
export function fromFile(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return { file: null, problems: ["the file is not JSON: it is not a mapping"] };
  }
  const problems = check(file);
  return { file: problems.length ? null : file, problems };
}

/** Where the device keeps the mapping of the controller with this name (in the settings store). @param {string} port */
export const mappingKey = (port) => `mapping:${port}`;
/** Where the device keeps the controller's own settings: the input last chosen. */
export const CONTROLLER_KEY = "controller";

/** A hardware control in words. @param {import("./midi.js").Source} from */
export function sourceWords({ kind, channel, number = 0 }) {
  const on = `channel ${channel}`;
  if (kind === "note") return `Note ${number}, ${on}`;
  if (kind === "cc") return `CC ${number}, ${on}`;
  if (kind === "cc14") return `CC ${number} and ${number + 32}, ${on}`;
  return `Pitch bend, ${on}`;
}

/** Each form of a control change in words: absolute (a fader or a knob), or one of an endless knob's three relative forms. */
export const FORM_WORDS = Object.freeze({ absolute: "Absolute", twos: "Two's complement", sign: "Sign bit", offset: "Offset 64" });
