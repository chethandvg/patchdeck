// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The ways a page can give a person a file, found in the sources as they are parsed (so a comment names nothing, and it does
// not matter how a call is written out): every file leaves the app through src/download.js, and tests/unit/app.test.mjs holds
// every other source against this.
//   - a download link: the property or the attribute `download` set in any way, or written in markup;
//   - a picker that writes: showSaveFilePicker, or a folder or a kept handle asked to be written ("readwrite", or a choice this
//     cannot read from the source), and the stream that writes into what was picked (createWritable);
//   - an address that holds the file: a blob's (createObjectURL) or a data: address that is gone to or opened;
//   - the system's share sheet given files (navigator.share; a link or a text given to it is no file), and the old saving calls
//     (msSaveBlob, saveAs).
// The private files of the origin (a worker's createSyncAccessHandle) and IndexedDB's "readwrite" are no file of the person's.

import { parseAst } from 'vite';
import { lineOf, nodesOf, textOf } from './text-check.mjs';

/** Names that only a way to save has. */
const SAVES = new Set(['showSaveFilePicker', 'createWritable', 'msSaveBlob', 'msSaveOrOpenBlob', 'saveAs', 'createObjectURL']);
/** A link in markup that downloads. */
const LINK = /<a\b[^>]*\sdownload\b/i;
/** The name of a property: x.name, x["name"], { name: ... }. @param {any} node @param {any} key */
const nameOf = (node, key) => (node.computed ? textOf(key) : (key.name ?? key.value));

/** What this node of a source does to save a file, or "". @param {any} node */
function savesBy(node) {
  if (node.type === 'Identifier' && SAVES.has(node.name)) return node.name;
  if (node.type === 'MemberExpression' && node.computed && SAVES.has(textOf(node.property) ?? '')) return /** @type {string} */ (textOf(node.property));
  // a template's markup is read whole, whatever is filled into it
  const written = node.type === 'TemplateLiteral' ? node.quasis.map((/** @type {any} */ q) => q.value.cooked ?? '').join('x') : node.type === 'Literal' && typeof node.value === 'string' ? node.value : '';
  if (LINK.test(written)) return 'a download link in markup';
  if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression') {
    const name = nameOf(node.left, node.left.property);
    if (name === 'download') return 'a download link';
    if (['href', 'location'].includes(name) && /^data:/.test(textOf(node.right) ?? node.right.quasis?.[0].value.cooked ?? '')) return 'a data: address';
  }
  if (node.type === 'ObjectExpression') {
    for (const p of node.properties) {
      if (p.type !== 'Property') continue;
      if (nameOf(p, p.key) === 'download') return 'a download link';
      if (nameOf(p, p.key) === 'mode' && textOf(p.value) === 'readwrite') return 'a pick that writes';
    }
  }
  if (node.type !== 'CallExpression') return '';
  const called = node.callee.type === 'MemberExpression' ? nameOf(node.callee, node.callee.property) : node.callee.name;
  const [first] = node.arguments;
  if (/^(set|toggle)Attribute(NS)?$/.test(called ?? '') && node.arguments.slice(0, 2).some((a) => textOf(a) === 'download')) return 'a download link';
  // what the sheet gets must stand in the source, without `files`: a value that cannot be read there may hold some
  if (called === 'share' && /^(navigator|nav)$/.test(node.callee.object?.name ?? node.callee.object?.property?.name ?? '')) return first?.type === 'ObjectExpression' && first.properties.every((/** @type {any} */ p) => p.type === 'Property' && nameOf(p, p.key) !== 'files') ? '' : 'the share sheet';
  if (['open', 'assign', 'replace'].includes(called) && /^data:/.test(textOf(first) ?? first?.quasis?.[0].value.cooked ?? '')) return 'a data: address';
  // a folder picker or a kept handle whose `mode` stands in the source as "read" only reads; one that cannot be read there may write
  if (called === 'showDirectoryPicker') {
    const mode = first?.type === 'ObjectExpression' && !first.properties.some((/** @type {any} */ p) => p.type !== 'Property') ? first.properties.find((/** @type {any} */ p) => nameOf(p, p.key) === 'mode') : undefined;
    if (first && textOf(mode?.value) !== 'read') return 'a folder picked to write in';
  }
  return '';
}

/**
 * Every place where a source saves a file for the person, as "name:line: how".
 * @param {Record<string, string>} files Each source's text by its name (a page's ends in .html).
 * @returns {string[]}
 */
export function savesIn(files) {
  const out = [];
  for (const [name, text] of Object.entries(files)) {
    if (name.endsWith('.html')) {
      if (LINK.test(text.replace(/<!--[\s\S]*?-->/g, ''))) out.push(`${name}: a download link in markup`);
      continue;
    }
    for (const node of nodesOf(parseAst(text))) {
      const how = savesBy(node);
      if (how) out.push(`${name}:${lineOf(text, node)}: ${how}`);
    }
  }
  return out;
}
