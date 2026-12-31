// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What keeps the app's text tables (src/text/<language>.json) true, as plain functions: scripts/text.mjs runs them over the
// sources (the app's and the design system's), tests/unit/text.test.mjs shows each one failing on a planted fault, and
// tests/browser/words.mjs runs bareWords and openNames on the built page.
//   tableProblems(table, lang, like)   the table's own form: keys in order, no "|" (it parts a choice's options), every plural
//                                entry with the forms its language has, and {n} only in one (a count; a number that is a
//                                label is {number}); with `like` (the English table), the same keys and the same {names}
//   keyUse(table, files, kit)    keys nothing uses, and keys used that the table does not hold
//   astray(table, late, files, home)   keys of a table fetched only when it is asked for (the lessons', the guide's) that a
//                                source outside its folder holds, and keys that stand in both tables
//   nameUse(table, files, kit)   calls whose values do not match the {names} of their text (and n for a count)
//   codeJoins(files)             texts put together in code ("${said} ${t("x")}", said + " " + t("x"), [t("x"), said].join(". "))
//                                instead of through joined() or a key
//   codeWhys(files)              an error's own message shown to the person instead of its reason in the table's words (src/why.js)
//   codeWords(files)             words written in the code itself (two or more in a row) rather than taken from the table
//   openNames(texts)             texts on a page that still show a {name}
//   looseWords(css)              words a style sheet would draw itself (content: "...")
//   fillPage(html, textOf)       a page's markup with the words of its data-t attributes put in
//   bareWords(texts, data)       words on a marked page (?text=marked) that did not come from the table
//   keysOf(texts)                the keys of the table's texts on a marked page

import { parseAst } from 'vite';

/** The {names} of an entry, over all its plural forms, in order. @param {string | Record<string, string>} entry @returns {string[]} */
const namesIn = (entry) => [...new Set(Object.values(typeof entry === 'string' ? { other: entry } : entry).flatMap((text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])))].sort();
const namesOf = (/** @type {string | Record<string, string>} */ entry) => namesIn(entry).join(' ');

/**
 * @param {Record<string, string | Record<string, string>>} table
 * @param {string} lang Its language, as its file is named ("en"): the browser's rules say which plural forms that one has.
 * @param {Record<string, string | Record<string, string>>} [like] The table it translates.
 * @returns {string[]}
 */
export function tableProblems(table, lang, like) {
  const out = [];
  const forms = new Intl.PluralRules(lang).resolvedOptions().pluralCategories.sort().join(' ');
  const keys = Object.keys(table);
  keys.forEach((key, i) => i && key < keys[i - 1] && out.push(`"${key}" stands after "${keys[i - 1]}": run node scripts/text.mjs --write`));
  for (const [key, entry] of Object.entries(table)) {
    const texts = typeof entry === 'string' ? [entry] : Object.values(entry);
    if (typeof entry !== 'string' && Object.keys(entry).sort().join(' ') !== forms) out.push(`"${key}" has the plural forms ${Object.keys(entry).sort().join(' ')}; "${lang}" has ${forms}`);
    if (texts.some((text) => text.includes('|'))) out.push(`"${key}" holds a "|", which parts the options of a choice`);
    if (typeof entry === 'string' && forms !== 'other' && /\{n\}/.test(entry)) out.push(`"${key}" fills {n} in one text: a count needs its plural forms; a number that is a label is {number}`);
    if (texts.some((text) => !text)) out.push(`"${key}" is empty`);
    if (like && !Object.hasOwn(like, key)) out.push(`"${key}" is no key of the English table`);
    else if (like && namesOf(entry) !== namesOf(like[key])) out.push(`"${key}" fills {${namesOf(entry)}}, the English {${namesOf(like[key])}}`);
  }
  if (like) for (const key of Object.keys(like)) if (!Object.hasOwn(table, key)) out.push(`"${key}" is missing`);
  return out;
}

/** Every node of a parsed source, its comments left out (the parser gives none). @param {any} node @returns {Generator<any>} */
export function* nodesOf(node) {
  if (Array.isArray(node)) for (const one of node) yield* nodesOf(one);
  else if (node && typeof node === 'object') {
    if (typeof node.type === 'string') yield node;
    for (const part of Object.values(node)) if (part && typeof part === 'object') yield* nodesOf(part);
  }
}
/** The text of a node that is one whole text: "x", or `x` with nothing filled in; else undefined. @param {any} node @returns {string | undefined} */
export const textOf = (node) => (node?.type === 'Literal' && typeof node.value === 'string' ? node.value : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : undefined);

/**
 * The whole texts a key can be: "x", or a choice between whole texts (a ? "x" : "y", a || "x", a ?? "x", nested); else
 * undefined. @param {any} node @returns {string[] | undefined}
 */
function textsOf(node) {
  const own = textOf(node);
  if (own !== undefined) return [own];
  const [one, two] = node?.type === 'ConditionalExpression' ? [node.consequent, node.alternate] : node?.type === 'LogicalExpression' && node.operator !== '&&' ? [node.left, node.right] : [];
  if (!one) return undefined;
  const [a, b] = [textsOf(one), textsOf(two)];
  return a && b ? [...a, ...b] : undefined;
}

/** Where the key stands in a call of t, html, att, text (the design system's, and text.js's own calls) and joined; the values follow it. */
const KEY_AT = new Map([['t', 0], ['html', 0], ['att', 1], ['text', 0], ['joined', 1]]);

/**
 * The names a call's values give: { a, b: 1 } gives a and b, no values none. Undefined where they cannot be told from the
 * source (a spread, a computed name, values in a variable). @param {any} node
 */
function namesGiven(node) {
  if (!node) return [];
  if (node.type !== 'ObjectExpression') return undefined;
  const names = node.properties.map((p) => (p.type === 'Property' && !p.computed ? (p.key.type === 'Identifier' ? p.key.name : String(p.key.value)) : undefined));
  return names.includes(undefined) ? undefined : names;
}

/**
 * The keys a source names: `quoted`, its whole texts (a page: its data-t attributes); `asked`, those it asks for by t("x"),
 * html("x"), att("label", "x"), text("x") and joined(texts, "x"), or by a choice between whole keys there (t(a ? "x" :
 * "y")); and `given`, each key with the names its values give, where the source says them (joined gives a and b; also the
 * texts of words({ x: "key" }) and choices([[value, "key"]]), and a page's data-t, which are given none). A script is
 * parsed, so a comment names nothing, whatever stands in it; a page's comments are cut out.
 * @param {string} name @param {string} text
 * @returns {{ quoted: string[], asked: string[], given: [string, string[]][] }}
 */
function keysIn(name, text) {
  const quoted = [];
  const asked = [];
  /** @type {[string, string[]][]} */
  const given = [];
  if (name.endsWith('.html')) {
    for (const [, key] of text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\bdata-t(?:-[a-z-]+)?="([^"]*)"/g)) asked.push(key);
    return { quoted: asked, asked, given: asked.map((key) => [key, []]) };
  }
  for (const node of nodesOf(parseAst(text))) {
    const own = textOf(node);
    if (own !== undefined) quoted.push(own);
    if (node.type !== 'CallExpression' || node.callee.type !== 'Identifier') continue;
    const [first] = node.arguments;
    const at = KEY_AT.get(node.callee.name);
    const joins = node.callee.name === 'joined';
    // joined(texts) joins by "kit.sentences", and gives every key its {a} and {b}
    const keys = at === undefined ? undefined : joins && !node.arguments[at] ? ['kit.sentences'] : textsOf(node.arguments[at]);
    if (keys) {
      asked.push(...keys);
      const names = joins ? ['a', 'b'] : namesGiven(node.arguments[at + 1]);
      if (names) given.push(...keys.map((key) => /** @type {[string, string[]]} */ ([key, names])));
    } else if (node.callee.name === 'words' && first?.type === 'ObjectExpression') {
      for (const p of first.properties) if (textOf(p.value) !== undefined) given.push([/** @type {string} */ (textOf(p.value)), []]);
    } else if (node.callee.name === 'choices' && first?.type === 'ArrayExpression') {
      for (const pair of first.elements) if (textOf(pair?.elements?.[1]) !== undefined) given.push([/** @type {string} */ (textOf(pair.elements[1])), []]);
    }
  }
  return { quoted, asked, given };
}

/**
 * A key is used where a source holds it as one whole quoted text. A key is missing where a source asks for one that the
 * table (and the kit's) does not hold: t("x"), html("x"), att("label", "x"), text("x"), joined(texts, "x") (each also with
 * a choice between whole keys), or data-t="x" and data-t-label="x" in a page.
 * (A key asked for in any other way is typed: the type check refuses one that is not there.)
 * @param {Record<string, unknown>} table
 * @param {Record<string, string>} files Each source's text by its name (a page's ends in .html).
 * @param {Record<string, unknown>} [kit] The kit's own words (KIT_TEXT).
 * @returns {{ unused: string[], missing: string[] }}
 */
export function keyUse(table, files, kit = {}) {
  const used = new Set();
  const missing = new Map();
  for (const [name, text] of Object.entries(files)) {
    const { quoted, asked } = keysIn(name, text);
    for (const key of quoted) used.add(key);
    for (const key of asked) if (!Object.hasOwn(table, key) && !Object.hasOwn(kit, key)) missing.set(key, name);
  }
  return { unused: Object.keys(table).filter((key) => !used.has(key)), missing: [...missing].map(([key, name]) => `${key} (${name})`) };
}

/**
 * A part of the app that is fetched only when it is asked for has a table of its own (the lessons', the guide's), so a source
 * outside its folder that holds one of its keys would show the key itself; and a key that stands in the app's table too would
 * never show that part's text.
 * @param {Record<string, unknown>} table @param {Record<string, unknown>} late That part's table.
 * @param {Record<string, string>} files Each source's text by its path.
 * @param {string} [home] Its folder.
 * @returns {string[]}
 */
export function astray(table, late, files, home = 'src/lessons/') {
  const outside = Object.fromEntries(Object.entries(files).filter(([path]) => !path.startsWith(home)));
  const unused = new Set(keyUse(late, outside).unused);
  return [...Object.keys(late).filter((key) => !unused.has(key)).map((key) => `"${key}" is a key of the table of ${home}, asked for outside it`), ...Object.keys(late).filter((key) => Object.hasOwn(table, key)).map((key) => `"${key}" stands in both tables`)];
}

/**
 * A text's {names} against what its call gives: a name the text fills that the call does not give would stand on the page as
 * "{name}", and a count (plural forms) needs n; a name the call gives that the text does not fill is a misspelling on either
 * side. Calls whose key or values cannot be told from the source (a key in a variable, a spread, values in a variable) are
 * left alone, and so are keys the table does not hold (keyUse finds those). openNames finds what such a call leaves open, on
 * the page the browser part walks.
 * @param {Record<string, unknown>} table
 * @param {Record<string, string>} files Each source's text by its name (a page's ends in .html).
 * @param {Record<string, unknown>} [kit] The kit's own words (KIT_TEXT).
 * @returns {string[]}
 */
export function nameUse(table, files, kit = {}) {
  const out = new Set();
  for (const [file, text] of Object.entries(files)) {
    for (const [key, names] of keysIn(file, text).given) {
      const entry = /** @type {string | Record<string, string> | undefined} */ (Object.hasOwn(table, key) ? table[key] : Object.hasOwn(kit, key) ? kit[key] : undefined);
      if (entry === undefined) continue;
      const wants = namesIn(entry);
      if (typeof entry !== 'string' && !wants.includes('n')) wants.push('n');
      for (const n of wants) if (!names.includes(n)) out.add(`"${key}" in ${file}: the text fills {${n}}, which the call does not give`);
      for (const n of names) if (!wants.includes(n)) out.add(`"${key}" in ${file}: the call gives ${n}, which the text does not fill`);
    }
  }
  return [...out];
}

/**
 * The texts on a page that still show a {name}: a value its call did not give (text.js writes the name then), whatever the
 * call looked like in the source. @param {{ text: string, where: string }[]} texts @returns {{ name: string, where: string }[]}
 */
export const openNames = (texts) => texts.flatMap(({ text, where }) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], where })));

/** The words a style sheet draws itself: no table reaches them. @param {string} css @returns {string[]} */
export const looseWords = (css) => [...css.matchAll(/content:\s*(["'])((?:(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\[0-9a-f]{1,6}\s?/gi, '')).filter((text) => /\p{L}/u.test(text));

const escaped = (/** @type {string} */ text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * A page's markup with its words put in from the table: the text of an element with data-t="key" (it holds nothing but that
 * text), and the attribute `x` of one with data-t-x="key", written after it. src/text.js fills the same on the page; the words
 * stand in the file too, so that the first drawing, before any script, has them, and so does whoever reads the page without
 * one (a search engine).
 * @param {string} html
 * @param {(key: string) => string} textOf
 */
export const fillPage = (html, textOf) =>
  html.replace(/<([a-z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*>([^<]*)/g, (whole, tag, attributes, text) => {
    if (!/\sdata-t[-=]/.test(attributes)) return whole;
    let filled = attributes;
    for (const [, name, key] of attributes.matchAll(/\sdata-t-([a-z-]+)="([^"]*)"/g)) {
      filled = filled.replace(new RegExp(`\\s${name}="[^"]*"`), '').replace(` data-t-${name}="${key}"`, () => ` data-t-${name}="${key}" ${name}="${escaped(textOf(key))}"`);
    }
    const own = /\sdata-t="([^"]*)"/.exec(attributes);
    return `<${tag}${filled}>${own ? escaped(textOf(own[1])) : text}`;
  });

/**
 * The words that did not come from the table, on a page opened with ?text=marked. There a text of the table stands in ⟦ ⟧ and
 * what was filled into it in ⟪ ⟫, so a letter outside ⟦ ⟧, or inside ⟪ ⟫, is a word of the code's own, unless it is data: a
 * name that a person or a device gave, which the caller knows (`data`: whole texts, or patterns). One capital letter alone is a name (deck A, the key
 * Z), not a word.
 * @param {{ text: string, where: string }[]} texts
 * @param {(string | RegExp)[]} [data]
 * @returns {{ word: string, where: string }[]}
 */
export function bareWords(texts, data = []) {
  const known = [...data].sort((a, b) => String(b).length - String(a).length);
  const out = [];
  for (const { text, where } of texts) {
    // the parts of the text that no table text covers, each whole
    const bare = [''];
    const inside = [];
    for (const c of text) {
      if (c === '⟦' || c === '⟪') {
        inside.push(c);
        bare.push('');
      } else if (c === '⟧' || c === '⟫') {
        inside.pop();
        bare.push('');
      } else if (inside.at(-1) !== '⟦') bare[bare.length - 1] += c;
    }
    for (const part of bare) {
      const rest = known.reduce((left, name) => left.replaceAll(typeof name === 'string' ? name : new RegExp(name.source, 'gu'), ' '), part);
      for (const [word] of rest.matchAll(/\p{L}+/gu)) if (!/^\p{Lu}$/u.test(word)) out.push({ word, where });
    }
  }
  return out;
}

/** The keys whose texts stand in `texts` on a page opened with ?text=marked: each is written before its text (⟦key⫶text⟧). @param {{ text: string }[]} texts */
export const keysOf = (texts) => new Set(texts.flatMap(({ text }) => [...text.matchAll(/⟦([\w.-]+)⫶/g)].map((m) => m[1])));

/** Calls whose result is words: the table's (t, text, html, att, joined, both, says) and what is made of it or says a number. */
const WORD_CALLS = new Set(['t', 'text', 'html', 'att', 'joined', 'both', 'says', 'list', 'num', 'fraction', 'sayBeats', 'whyNot', 'whyOf', 'sourceWords']);
const givesWords = (/** @type {any} */ node) => node?.type === 'CallExpression' && node.callee.type === 'Identifier' && WORD_CALLS.has(node.callee.name);
/** The line of a node in its source. @param {string} text @param {any} node */
export const lineOf = (text, node) => text.slice(0, node.start).split('\n').length;

/**
 * The parts of a text put together, in order: its own texts as strings, everything filled in as nodes. A template literal, a
 * sum with + (its brackets and templates opened).
 * @param {any} node @returns {any[]}
 */
function partsOf(node) {
  const own = textOf(node);
  if (own !== undefined) return [own];
  if (node?.type === 'ParenthesizedExpression') return partsOf(node.expression);
  if (node?.type === 'TemplateLiteral') return node.quasis.flatMap((/** @type {any} */ q, /** @type {number} */ i) => [q.value.cooked ?? '', ...(node.expressions[i] ? [node.expressions[i]] : [])]);
  if (node?.type === 'BinaryExpression' && node.operator === '+') return [...partsOf(node.left), ...partsOf(node.right)];
  return [node];
}
/** Only spaces and signs, as stand between two texts that are joined; not a colon alone (it parts a format, as a choice's "value:label") nor an attribute's "=". @param {string} between */
const signs = (between) => between !== ':' && !between.includes('=') && /^[\s\p{P}\p{S}]+$/u.test(between);

/**
 * Whether a text of these parts (partsOf) sets words beside something else with only spaces or signs between them, or two words
 * with nothing; `more`: they are added to a text that stands there already, so words among them are beside it. Markup (a text
 * with a tag) is no join. @param {any[]} list @param {boolean} [more]
 */
function setsWords(list, more = false) {
  if (list.some((p) => typeof p === 'string' && /[<>]/.test(p))) return false;
  if (more) return list.some(givesWords);
  let before = null;
  let between = '';
  for (const p of list) {
    if (typeof p === 'string') {
      between += p;
      continue;
    }
    if (before && (between ? signs(between) && (givesWords(before) || givesWords(p)) : givesWords(before) && givesWords(p))) return true;
    [before, between] = [p, ''];
  }
  return false;
}

/** What a list holds that is joined to one text: the items written out, or what each of a map gives. @param {any} node @returns {any[]} */
function itemsOf(node) {
  if (node?.type === 'ParenthesizedExpression') return itemsOf(node.expression);
  if (node?.type === 'ArrayExpression') return node.elements;
  const called = node?.type === 'CallExpression' && node.callee.type === 'MemberExpression' ? node.callee : null;
  if (called?.property.name === 'map') {
    const [give] = node.arguments;
    return give?.type === 'ArrowFunctionExpression' && give.body.type !== 'BlockStatement' ? [give.body] : [];
  }
  // what is taken out of a list or put in another order is still that list
  return ['filter', 'slice', 'reverse', 'sort'].includes(called?.property.name) ? itemsOf(called.object) : [];
}

/**
 * Texts put together in code: words (a call of WORD_CALLS) set beside something else with only spaces or signs between them,
 * as `${said} ${t("control.map.next")}`, `${deck} ${num(k + 1)}`, said + ". " + t("x"), said += t("x"), t("x").concat(said) or
 * [t("x"), said].join(". "). Another language may join them otherwise or turn them round: joined() joins through the table,
 * and a key ("{deck} {number}") says the order. Markup is no join, nor a list joined with a sign of a format ("|", a line's end).
 * @param {Record<string, string>} files Each source's text by its name (pages are passed over).
 * @returns {string[]}
 */
export function codeJoins(files) {
  const out = [];
  for (const [name, text] of Object.entries(files)) {
    if (name.endsWith('.html')) continue;
    for (const [node, [up]] of withParents(parseAst(text))) {
      let joins = false;
      if (node.type === 'AssignmentExpression' && node.operator === '+=') joins = setsWords(partsOf(node.right), true);
      else if (node.type === 'TemplateLiteral' || (node.type === 'BinaryExpression' && node.operator === '+')) {
        // a sum is read once, whole: not again from the sums inside it
        joins = !(up?.type === 'BinaryExpression' && up.operator === '+') && !(up?.type === 'AssignmentExpression' && up.operator === '+=') && setsWords(partsOf(node));
      } else if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
        const called = node.callee.property.name;
        const by = node.arguments.length ? textOf(node.arguments[0]) : ',';
        joins = (called === 'concat' && givesWords(node.callee.object)) || (called === 'join' && by !== undefined && !/[|\n<>]/.test(by) && (by === '' || signs(by)) && itemsOf(node.callee.object).some(givesWords));
      }
      if (joins) out.push(`${name}:${lineOf(text, node)}: ${text.slice(node.start, node.end).slice(0, 100)} joins texts in code: use joined() or a key of the table`);
    }
  }
  return out;
}

/** The names an error goes by where it is caught. */
const ERRORS = /^(e|ex|err|error|cause)$/;
/** The calls that speak to the person, by the name of the method or function, beside WORD_CALLS. */
const SPEAKS = new Set(['tell', 'say', 'announce']);
/** The name a call goes by: t(...), this.#say(...), list.tell(...). @param {any} node */
const calledBy = (node) => (node.callee.type === 'Identifier' ? node.callee.name : (node.callee.property?.name ?? ''));

/**
 * Errors that speak to the person in their own words. An Error's message is English for the console (codeWords passes over
 * it), and a browser's own is whatever the browser says: neither may be shown. So this finds an error's `message` inside a
 * call that says words (WORD_CALLS, SPEAKS) or put into a textContent, but where the error is asked first whether its message is
 * for the person (`err?.plain ? err.message : ...`, `err.worded`); and an Error made from words of the table without saying so (src/why.js:
 * plain, because), whose words would then never be shown. The table's reason for any error is whyOf(err).
 * @param {Record<string, string>} files Each source's text by its name (pages are passed over).
 * @returns {string[]}
 */
export function codeWhys(files) {
  const out = [];
  for (const [name, text] of Object.entries(files)) {
    if (name.endsWith('.html') || name.endsWith('src/why.js')) continue;
    for (const [node, up] of withParents(parseAst(text))) {
      const line = () => `${name}:${lineOf(text, node)}: ${text.slice(node.start, node.end).slice(0, 80)}`;
      if (node.type === 'NewExpression' && /Error$/.test(node.callee.name ?? '') && node.arguments.some(givesWords)) out.push(`${line()} holds words of the table and does not say so: use plain() or because() (src/why.js)`);
      if (node.type !== 'MemberExpression' || node.computed || node.property.name !== 'message' || node.object.type !== 'Identifier' || !ERRORS.test(node.object.name)) continue;
      const asked = up.some((n, i) => n.type === 'ConditionalExpression' && n.consequent === [node, ...up][i] && /\.(plain|worded)\b/.test(text.slice(n.test.start, n.test.end)));
      const shown = up.some((n) => (n.type === 'CallExpression' && (WORD_CALLS.has(calledBy(n)) || SPEAKS.has(calledBy(n)))) || (n.type === 'AssignmentExpression' && n.left.property?.name === 'textContent'));
      if (shown && !asked) out.push(`${line()} shows an error in its own words: say why with whyOf() (src/why.js)`);
    }
  }
  return out;
}

/** Property names whose values are a file's own data, which no one reads on the page: a schema's words, a take's notes. */
const DATA_KEYS = new Set(['title', 'description', '$comment', 'mime', 'by', 'rule', 'pieceSeed', 'lastPiece']);
/** Two words or more in a row, neither part of a name, a selector, a port or an attribute ("in:left out:bottom", ".pd-add summary"). */
const WORDS = /(?<![\p{L}\p{N}:=.#_-])\p{L}{2,}\s+\p{L}{2,}(?![\p{L}\p{N}:=(_-])/u;

/** A style written as CSS declarations ("position:fixed;inset:0 auto auto 0"): property names and values, no words. */
const STYLE = /^\s*[\w-]+\s*:[^;:]*(;\s*[\w-]+\s*:[^;:]*)*;?\s*$/;

/** Every node of a parsed source with the nodes it stands in, nearest first. @param {any} node @param {any[]} up @returns {Generator<[any, any[]]>} */
function* withParents(node, up = []) {
  if (Array.isArray(node)) {
    for (const one of node) yield* withParents(one, up);
    return;
  }
  if (!node || typeof node !== 'object') return;
  let within = up;
  if (typeof node.type === 'string') {
    yield [node, up];
    within = [node, ...up];
  }
  for (const part of Object.values(node)) if (part && typeof part === 'object') yield* withParents(part, within);
}

/**
 * Words written in the code itself: a string or a part of a template with two words or more in a row, which the table does
 * not reach. Passed over: what goes to the console, an Error's message (it reaches hooks.problem and the console, never the
 * person: codeWhys sees to that), a file's own data (DATA_KEYS: a schema's title and
 * description, a take's notes), import paths, property names and styles written as CSS; in markup only the text between
 * tags and the words of aria-label, title, placeholder and alt count.
 * @param {Record<string, string>} files Each source's text by its name (pages are passed over).
 * @returns {string[]}
 */
export function codeWords(files) {
  const out = [];
  for (const [name, text] of Object.entries(files)) {
    if (name.endsWith('.html')) continue;
    for (const [node, up] of withParents(parseAst(text))) {
      const own = node.type === 'Literal' && typeof node.value === 'string' ? node.value : node.type === 'TemplateElement' ? (node.value.cooked ?? '') : undefined;
      if (own === undefined) continue;
      const [parent] = up;
      if (/^(Import|Export)/.test(parent?.type ?? '') || parent?.type === 'ImportExpression' || (parent?.type === 'Property' && parent.key === node)) continue;
      if (parent?.type === 'Property' && DATA_KEYS.has(parent.key.name ?? parent.key.value)) continue;
      if (up.some((n) => (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'console') || (n.type === 'NewExpression' && /Error$/.test(n.callee.name ?? '')))) continue;
      // in markup (a template with a tag, or a string with one), only its text and its spoken attributes
      const markup = up.find((n) => n.type === 'TemplateLiteral' && n.quasis.some((/** @type {any} */ q) => /[<>]/.test(q.value.cooked ?? '')));
      const source = markup ? markup.quasis.map((/** @type {any} */ q) => q.value.cooked ?? '').join('\u0000') : own;
      if (markup && node !== markup.quasis[0]) continue; // a template's markup is read once, whole
      const bits = markup || /[<>]/.test(source) ? [...source.matchAll(/>([^<>]*)</g), ...source.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"\u0000]*)"/g)].map((m) => m[1]) : [source];
      for (const bit of bits) if (WORDS.test(bit) && !STYLE.test(bit)) out.push(`${name}:${lineOf(text, node)}: "${bit.trim().slice(0, 80)}" is written in the code: put it in the table`);
    }
  }
  return out;
}
