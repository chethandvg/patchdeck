// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Keeps the text tables (src/text/<language>.json, and the lessons' and the guide's own, src/text/lessons/<language>.json and
// src/text/guide/<language>.json, which are fetched only with them) and the pages that show them in step with the code. With
// --write it puts each table's keys in order and the English words into index.html, screen.html and guide.html (their data-t
// attributes, and the whole guide: src/guide/markup.js); with --check it
// writes nothing and fails on: a key nothing uses, a key that is used but not there, a call that does not give the {names} its
// text fills (or gives one it does not; the design system's own calls too, against its KIT_TEXT), keys out of order, a "|" in a text, a page whose words are not the table's, a word in a style sheet, a count without the plural forms its language has, a {n} in a text
// that is no count, texts joined in code instead of through joined() or a key (codeJoins), words written in the code (codeWords), an error shown in its own words (codeWhys), and, in
// any language but English, a key or a {name} that differs from the English (the kit's words included). A key of the lessons' or the guide's table asked for outside its folder fails too: the table is not there then, and so does a [key] in the guide's words that no table holds. check.sh runs it so.
// Usage: node scripts/text.mjs --write | --check

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { KIT_TEXT, addText, text, useText } from "@chethandvg/design-system/text.js";
import { fillGuide } from "../src/guide/markup.js";
import { astray, codeJoins, codeWhys, codeWords, fillPage, keyUse, looseWords, nameUse, tableProblems } from "../tests/text-check.mjs";

const at = (/** @type {string} */ path) => new URL(`../${path}`, import.meta.url);
const read = (/** @type {string} */ path) => readFileSync(at(path), "utf8");
const under = (/** @type {string} */ dir, /** @type {string} */ ending) => readdirSync(at(dir)).filter((f) => f.endsWith(ending)).map((f) => `${dir}/${f}`);
const KIT = "node_modules/@chethandvg/design-system/src";

const PAGES = ["index.html", "screen.html", "guide.html"];
const checking = process.argv.includes("--check");
if (checking === process.argv.includes("--write")) {
  console.error("say one of --check and --write");
  process.exit(2);
}
/** @type {string[]} */
const problems = [];
/** Writes a file that should say `want`, or with --check says it does not. @param {string} path @param {string} want */
const keep = (path, want) => {
  if (read(path) === want) return;
  if (checking) problems.push(`${path} is not what the table gives: run node scripts/text.mjs --write`);
  else {
    writeFileSync(at(path), want);
    console.log(`wrote ${path}`);
  }
};

const en = JSON.parse(read("src/text/en.json"));
/** The tables fetched only when their part of the app is asked for, by its folder. */
const LATE = Object.fromEntries(["lessons", "guide"].map((part) => [`src/${part}/`, JSON.parse(read(`src/text/${part}/en.json`))]));
const late = Object.assign({}, ...Object.values(LATE));
for (const path of ["src/text", "src/text/lessons", "src/text/guide"].flatMap((dir) => under(dir, ".json"))) {
  const english = LATE[`${path.split("/").slice(0, -1).join("/").replace("/text", "")}/`] ?? { ...en, ...KIT_TEXT };
  const table = JSON.parse(read(path));
  keep(path, `${JSON.stringify(Object.fromEntries(Object.entries(table).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);
  if (checking) problems.push(...tableProblems(table, /([\w-]+)\.json$/.exec(path)?.[1] ?? "", path.endsWith("/en.json") ? undefined : english).map((p) => `${path}: ${p}`));
}
useText(en);
addText(late);
for (const page of PAGES) keep(page, fillGuide(fillPage(read(page), text)));

if (checking) {
  const sources = [...under("src", ".js"), ...under("src/modules", ".js"), ...under("src/link", ".js"), ...under("src/event", ".js"), ...under("src/lessons", ".js"), ...under("src/guide", ".js"), ...PAGES];
  const files = Object.fromEntries(sources.map((path) => [path, read(path)]));
  const all = { ...en, ...late };
  const { unused, missing } = keyUse(all, files, KIT_TEXT);
  const strays = Object.entries(LATE).flatMap(([home, table]) => astray(en, table, files, home));
  const named = Object.entries(LATE["src/guide/"]).flatMap(([key, words]) => [...words.matchAll(/\[([\w.]+)\]/g)].filter(([, name]) => !(name in all || name in KIT_TEXT)).map(([whole]) => `src/text/guide: "${key}" names ${whole}, which no table holds`));
  problems.push(...unused.map((key) => `src/text: nothing uses "${key}"`), ...missing.map((key) => `the tables have no ${key}`), ...strays, ...named, ...nameUse(all, files, KIT_TEXT), ...codeJoins(files), ...codeWords(files), ...codeWhys(files));
  // the design system's own calls, against its own words (an app's table may give them other words, never other {names})
  problems.push(...nameUse(KIT_TEXT, Object.fromEntries(under(KIT, ".js").map((path) => [path.replace("node_modules/@chethandvg/", ""), read(path)]))));
  for (const path of [...under("src", ".css"), ...under("src/modules", ".css"), ...under("src/event", ".css"), ...under("src/lessons", ".css"), ...under("src/guide", ".css")]) problems.push(...looseWords(read(path)).map((word) => `${path} draws the word "${word}" itself`));
}
for (const p of problems) console.error(p);
if (problems.length) process.exit(1);
console.log(checking ? `the text tables are in order: ${Object.keys(en).length} keys, and ${Object.keys(late).length} of the lessons and the guide, each used and given its {names}; ${PAGES.join(" and ")} show its words` : "done");
