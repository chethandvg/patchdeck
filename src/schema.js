// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// One checker for the app's small JSON files (a controller's mapping, a setup): a value against a JSON
// Schema (2020-12), for the part of the standard the app's schemas use: type, const, enum, required,
// properties, additionalProperties, items, minItems, maxItems, minLength, maxLength, pattern, minimum,
// maximum, allOf and if/then (and else). Words that only describe ($schema, $id, title, description,
// default) are read past. Each problem is said in plain words with where it is ("binds[3].from.channel");
// a value with no problem gives an empty list. A schema written for the app keeps to this list: each
// schema's test walks it for any other keyword. toText writes every such file the one way.

import { list, t } from "./text.js";

const isObject = (/** @type {any} */ v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** Each JSON type: how a value is told to be one, and its name in words. @type {Record<string, [(v: any) => boolean, string]>} */
const TYPES = {
  object: [isObject, t("schema.object")],
  array: [Array.isArray, t("schema.list")],
  string: [(/** @type {any} */ v) => typeof v === "string", t("schema.text")],
  number: [(/** @type {any} */ v) => typeof v === "number" && Number.isFinite(v), t("schema.number")],
  integer: [Number.isInteger, t("schema.whole")],
  boolean: [(/** @type {any} */ v) => typeof v === "boolean", t("schema.boolean")],
  null: [(/** @type {any} */ v) => v === null, t("schema.null")],
};

/**
 * Whether a value of a file is the schema's value `b` (a list or an object by its content). Only where the schema's own value
 * is a list or an object is the file's written out to compare: a value nested thousands deep never meets a plain const or
 * enum's JSON.stringify, which would throw.
 * @param {any} a @param {any} b
 */
export const same = (a, b) => a === b || (typeof b === "object" && b !== null && typeof a === "object" && a !== null && JSON.stringify(a) === JSON.stringify(b));
const said = (/** @type {any} */ v) => JSON.stringify(v);
/** A value as its file's text, the one form of every small file the app writes: JSON with 2-space indents and a final newline. @param {unknown} value */
export const toText = (value) => `${JSON.stringify(value, null, 2)}\n`;

/**
 * The problems of `value` against `schema`, in plain words; an empty list when there are none.
 * @param {any} schema
 * @param {any} value
 * @param {string} [at] Where the value is, for the words ("" is the whole file).
 * @returns {string[]}
 */
export function check(schema, value, at = "") {
  if (schema === true || schema == null) return [];
  const where = at || t("schema.file");
  if (schema === false) return [t("schema.notallowed", { where })];
  if (schema.type !== undefined) {
    const types = /** @type {string[]} */ ([]).concat(schema.type);
    if (!types.some((type) => TYPES[type]?.[0](value))) return [t("schema.should", { where, what: types.map((type) => TYPES[type]?.[1] ?? type).reduce((a, b) => t("app.or", { a, b })) })];
  }
  /** @type {string[]} */
  const out = [];
  if ("const" in schema && !same(value, schema.const)) out.push(t("schema.should", { where, what: said(schema.const) }));
  if (schema.enum && !schema.enum.some((/** @type {any} */ v) => same(value, v))) out.push(t("schema.oneof", { where, what: list(schema.enum.map(said)) }));
  if (typeof value === "string") {
    const n = [...value].length; // JSON Schema counts characters, not UTF-16 units
    if (schema.minLength !== undefined && n < schema.minLength) out.push(n ? t("schema.short", { where, n, least: schema.minLength }) : t("schema.empty", { where }));
    if (schema.maxLength !== undefined && n > schema.maxLength) out.push(t("schema.long", { where, n, most: schema.maxLength }));
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(value)) out.push(schema.description ? t("schema.form.what", { where, value: said(value), what: schema.description }) : t("schema.form", { where, value: said(value) }));
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) out.push(t("schema.least", { where, value: said(value), least: schema.minimum }));
    if (schema.maximum !== undefined && value > schema.maximum) out.push(t("schema.most", { where, value: said(value), most: schema.maximum }));
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) out.push(t("schema.few", { where, n: value.length, least: schema.minItems }));
    if (schema.maxItems !== undefined && value.length > schema.maxItems) out.push(t("schema.many", { where, n: value.length, most: schema.maxItems }));
    if (schema.items !== undefined) value.forEach((item, i) => out.push(...check(schema.items, item, `${where}[${i}]`)));
  }
  if (isObject(value)) {
    const known = schema.properties ?? {};
    // own properties only: a name every object inherits (toString, constructor, __proto__) is neither known nor there
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) out.push(t("schema.missing", { where, what: said(key) }));
    for (const [key, v] of Object.entries(value)) {
      const inner = at ? `${at}.${key}` : key;
      if (Object.hasOwn(known, key)) out.push(...check(known[key], v, inner));
      else if (schema.additionalProperties === false) out.push(t("schema.unknown", { where, what: said(key) }));
      else if (schema.additionalProperties !== undefined) out.push(...check(schema.additionalProperties, v, inner));
    }
  }
  for (const part of schema.allOf ?? []) out.push(...check(part, value, at));
  if (schema.if !== undefined) {
    const branch = check(schema.if, value, at).length ? schema.else : schema.then;
    if (branch !== undefined) out.push(...check(branch, value, at));
  }
  return out;
}
