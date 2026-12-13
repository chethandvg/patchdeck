// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// One checker for the app's small JSON files (a controller's mapping, a setup): a value against a JSON
// Schema (2020-12), for the part of the standard the app's schemas use: type, const, enum, required,
// properties, additionalProperties, items, minItems, maxItems, minLength, maxLength, pattern, minimum,
// maximum, allOf and if/then (and else). Words that only describe ($schema, $id, title, description,
// default) are read past. Each problem is said in plain words with where it is ("binds[3].from.channel");
// a value with no problem gives an empty list. A schema written for the app keeps to this list: each
// schema's test walks it for any other keyword.

const isObject = (/** @type {any} */ v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** Each JSON type: how a value is told to be one, and its name in words. @type {Record<string, [(v: any) => boolean, string]>} */
const TYPES = {
  object: [isObject, "an object"],
  array: [Array.isArray, "a list"],
  string: [(/** @type {any} */ v) => typeof v === "string", "text"],
  number: [(/** @type {any} */ v) => typeof v === "number" && Number.isFinite(v), "a number"],
  integer: [Number.isInteger, "a whole number"],
  boolean: [(/** @type {any} */ v) => typeof v === "boolean", "true or false"],
  null: [(/** @type {any} */ v) => v === null, "null"],
};

/** @param {any} a @param {any} b */
const same = (a, b) => a === b || (typeof a === "object" && a !== null && JSON.stringify(a) === JSON.stringify(b));
const said = (/** @type {any} */ v) => JSON.stringify(v);
const plural = (/** @type {number} */ n, /** @type {string} */ one) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * The problems of `value` against `schema`, in plain words; an empty list when there are none.
 * @param {any} schema
 * @param {any} value
 * @param {string} [at] Where the value is, for the words ("" is the whole file).
 * @returns {string[]}
 */
export function check(schema, value, at = "") {
  if (schema === true || schema == null) return [];
  const where = at || "the file";
  if (schema === false) return [`${where} is not allowed`];
  if (schema.type !== undefined) {
    const types = /** @type {string[]} */ ([]).concat(schema.type);
    if (!types.some((t) => TYPES[t]?.[0](value))) return [`${where} should be ${types.map((t) => TYPES[t]?.[1] ?? t).join(" or ")}`];
  }
  /** @type {string[]} */
  const out = [];
  if ("const" in schema && !same(value, schema.const)) out.push(`${where} should be ${said(schema.const)}`);
  if (schema.enum && !schema.enum.some((/** @type {any} */ v) => same(value, v))) out.push(`${where} should be one of ${schema.enum.map(said).join(", ")}`);
  if (typeof value === "string") {
    const n = [...value].length; // JSON Schema counts characters, not UTF-16 units
    if (schema.minLength !== undefined && n < schema.minLength) out.push(n ? `${where} is ${plural(n, "character")} long: at least ${schema.minLength}` : `${where} is empty`);
    if (schema.maxLength !== undefined && n > schema.maxLength) out.push(`${where} is ${plural(n, "character")} long: at most ${schema.maxLength}`);
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(value)) out.push(`${where} (${said(value)}) is not in the right form${schema.description ? `: ${schema.description}` : ""}`);
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) out.push(`${where} is ${value}: the least is ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) out.push(`${where} is ${value}: the most is ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) out.push(`${where} has ${plural(value.length, "item")}: at least ${schema.minItems}`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) out.push(`${where} has ${plural(value.length, "item")}: at most ${schema.maxItems}`);
    if (schema.items !== undefined) value.forEach((item, i) => out.push(...check(schema.items, item, `${at || "the file"}[${i}]`)));
  }
  if (isObject(value)) {
    const known = schema.properties ?? {};
    // own properties only: a name every object inherits (toString, constructor, __proto__) is neither known nor there
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) out.push(`${where} has no ${said(key)}`);
    for (const [key, v] of Object.entries(value)) {
      const inner = at ? `${at}.${key}` : key;
      if (Object.hasOwn(known, key)) out.push(...check(known[key], v, inner));
      else if (schema.additionalProperties === false) out.push(`${where} has an unknown property ${said(key)}`);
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
