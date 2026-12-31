// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide (src/guide/, guide.html, Help): it speaks of every kind of module the free desk takes, its page holds every word
// of it with no script, every name it takes from the app is there, and nothing of it is asked for by the desk's first load.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { capabilities } from '../../src/device.js';
import { KINDS, addModule } from '../../src/free.js';
import { fillGuide, guideMarkup } from '../../src/guide/markup.js';
import { GUIDE, MODULES, PICTURES, VALUES } from '../../src/guide/table.js';
import { setupOf } from '../../src/setups.js';

const read = (/** @type {string} */ path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const markup = guideMarkup();

test('every kind of module the free desk takes has its place in the guide, once', () => {
  const told = MODULES.map((m) => m.kind).filter((kind) => kind !== 'library'); // the Library is no module of the desk
  assert.deepEqual([...told].sort(), Object.keys(KINDS).sort(), 'a new kind needs a row in MODULES (src/guide/table.js says how)');
  assert.equal(new Set(told).size, told.length);
});

test('guide.html holds the whole guide as the table gives it, so it reads with no script', () => {
  const page = read('guide.html');
  assert.equal(fillGuide(page), page, 'run node scripts/text.mjs --write');
  assert.ok(page.includes(markup) && markup.length > 10000);
  assert.match(page, /<title[^>]*>How to play Patchdeck<\/title>/);
  assert.match(page, /<meta name="description"[^>]*content="[^"]{60,}"/);
});

test('no name is left open: every [key] and every {value} of its texts is filled, and no value is without a number', () => {
  assert.doesNotMatch(markup, /\[[\w.]+\]|\{\w+\}|\bguide\.\w+|undefined|NaN/);
  for (const [name, value] of Object.entries(VALUES)) assert.ok(typeof value === 'string' || Number.isFinite(value), name);
});

test('every way to a chapter leads to one, and no two parts have one name', () => {
  const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  const ways = [...markup.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ways.length, GUIDE.length + MODULES.length);
  for (const id of ways) assert.ok(ids.includes(id), id);
});

test('every picture it has a place for can be drawn, and each shows a module that stands on its desk', () => {
  const places = [...markup.matchAll(/data-picture="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...places].sort(), Object.keys(PICTURES).sort());
  const free = /** @type {any} */ (addModule(setupOf(7), 'space'));
  for (const [name, { show, level }] of Object.entries(PICTURES)) {
    const desk = (level ? setupOf(level) : free).modules.map((/** @type {any} */ m) => m.id);
    for (const id of show) assert.ok(desk.includes(id), `${name}: ${id}`);
  }
});

test('what it says a browser can do is what the app asks', () => {
  const asked = capabilities(/** @type {any} */ ({}));
  const cells = [...markup.matchAll(/data-can="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(cells.length >= 10);
  for (const name of cells) assert.ok(name in asked, name);
});

test('the desk asks for nothing of the guide: no source outside src/guide/ imports from it', () => {
  const dirs = ['src', ...readdirSync(new URL('../../src/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory() && !['guide', 'text'].includes(d.name)).map((d) => `src/${d.name}`)];
  for (const dir of dirs) for (const file of readdirSync(new URL(`../../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.js'))) assert.doesNotMatch(read(`${dir}/${file}`), /(?:from|import)\s*\(?["'][./]*guide\//, `${dir}/${file}`);
  assert.match(read('index.html'), /<a [^>]*href="\.\/guide\.html"/, 'Help is a link a search engine can follow');
});
