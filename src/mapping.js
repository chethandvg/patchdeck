// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A controller's mapping: a small JSON file that joins hardware controls to controls on the desk. Its JSON
// Schema is MAPPING_SCHEMA (the one source; scripts/schema.mjs writes schema/mapping.schema.json from it).
// A mapping is kept on the device in the settings store (the key "mapping:" and the controller's name), and
// exported and imported as a file; check, toFile and fromFile read and write it, with any problem in words.
//
//   format   "patchdeck.mapping"      version  1      name  what the person calls it (1 to 80 characters)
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
import { check as checkSchema, toText } from "./schema.js";
import { t, words } from "./text.js";

export const FORMAT = "patchdeck.mapping";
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
        module: { type: "string", pattern: "^[a-z]+(:[A-Za-z0-9]+)?$", description: t("schema.what.module") },
        part: { type: "string", pattern: "^[a-z][a-zA-Z0-9-]*$", description: t("schema.what.part") },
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
  description:
    "Joins the controls of a MIDI controller to controls on Patchdeck's desk. Version 1 is the form Patchdeck 1.0 keeps: a later version reads every version-1 file as this one does, keeps the meaning of every field and the default of anything left out (form absolute, first coarse, lights true, turn 128), adds fields only as optional ones under a new version number, and still reads a module or a control under the name it has here.",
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
export const mappingOf = (binds, { name = "", port = "" }) => ({ format: FORMAT, version: VERSION, name: [...(name || port || t("control.mapping.mine"))].slice(0, 80).join(""), ...(port && { port: [...port].slice(0, 200).join("") }), binds });

/** A mapping as the file's text. @param {Bind[]} binds @param {{ name?: string, port?: string }} about */
export const toFile = (binds, about) => toText(mappingOf(binds, about));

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
    return { file: null, problems: [t("control.mapping.notjson")] };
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
  if (kind === "note") return t("control.source.note", { number, channel });
  if (kind === "cc") return t("control.source.cc", { number, channel });
  if (kind === "cc14") return t("control.source.cc14", { number, fine: number + 32, channel });
  return t("control.source.bend", { channel });
}

/** Each form of a control change in words: absolute (a fader or a knob), or one of an endless knob's three relative forms. */
export const FORM_WORDS = words({ absolute: "control.form.absolute", twos: "control.form.twos", sign: "control.form.sign", offset: "control.form.offset" });
