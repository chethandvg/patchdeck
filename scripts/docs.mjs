// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Keeps the documents true, with no network: every Markdown file git knows of (or would take) in the folders named, else in this
// repository. It fails on
//   - a link to a file or a heading that is not there; a link to github.com/chethandvg/<repo> is looked up in the folder of
//     that name beside this one, where there is one, and any other address is left alone;
//   - code that is not what the file holds: a block that begins ```js from=src/rig.js stands in that file, line for line;
//   - an example that its schema refuses: a block that begins ```json schema=schema/setup.schema.json (src/schema.js checks it);
//   - a place named in words that is not there, in a document or in the code: docs/playing.md, "Lessons"; the README's
//     sections, and another repository's (web-audio-kit's README, "Limits");
//   - a list of contents that is not the page's headings (between <!-- contents --> and <!-- /contents -->; --write makes it).
// Usage: node scripts/docs.mjs [--write] [folder ...]     (check.sh names this folder and the libraries beside it)

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../src/schema.js";

const OWN = "https://github.com/chethandvg/";
const args = process.argv.slice(2);
const writing = args.includes("--write");
const here = resolve(fileURLToPath(new URL("..", import.meta.url)));
const beside = dirname(here);
const asked = args.filter((a) => a !== "--write").map((a) => resolve(a));
const repos = asked.length ? asked.filter((dir) => existsSync(dir)) : [here];
for (const dir of asked) if (!existsSync(dir)) console.log(`(${dir} is not on this machine: its documents are not checked)`);

/** @type {string[]} */
const problems = [];
/** @type {Map<string, string>} */
const kept = new Map();
const read = (/** @type {string} */ file) => kept.get(file) ?? (kept.set(file, readFileSync(file, "utf8").replaceAll("\r\n", "\n")), /** @type {string} */ (kept.get(file)));
const filesOf = (/** @type {string} */ dir, /** @type {string[]} */ ...kinds) => execFileSync("git", ["-C", dir, "ls-files", "-co", "--exclude-standard", "--", ...kinds], { encoding: "utf8" }).split("\n").filter((f) => f && existsSync(join(dir, f)));

/** The text with its code left out, each line kept in its place. @param {string} text */
const withoutCode = (text) => text.replace(/^(\s*)(```+)[^\n]*\n[\s\S]*?^\s*\2`*\s*$/gm, (block) => block.replace(/[^\n]/g, "")).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, "")).replace(/(`+)(?!`)[^\n]*?[^`]\1(?!`)/g, (code) => "x".repeat(code.length));
/** The headings of a document: depth, words, and the name GitHub gives the place. @param {string} text */
function headings(text) {
  /** @type {Map<string, number>} */
  const met = new Map();
  const bare = withoutCode(text).split("\n");
  return text.split("\n").flatMap((line, i) => {
    const m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (!m || !/^#/.test(bare[i])) return [];
    const words = m[2].replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]|<[^>]+>/g, "");
    const name = words.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "").replace(/\s/g, "-");
    const n = met.get(name) ?? 0;
    met.set(name, n + 1);
    return [{ depth: m[1].length, words, name: n ? `${name}-${n}` : name }];
  });
}
/** Whether `file` has the place `name`: a heading, or an element with that id. @param {string} file @param {string} name */
const hasPlace = (file, name) => headings(read(file)).some((h) => h.name === name) || new RegExp(`\\s(?:id|name)="${name.replace(/[^\w-]/g, "")}"`).test(read(file));

for (const repo of repos) {
  const name = basename(repo);
  const say = (/** @type {string} */ file, /** @type {string} */ what) => problems.push(`${name}/${file}: ${what}`);
  for (const file of filesOf(repo, "*.md")) {
    const path = join(repo, file);
    let text = read(path);
    // --- the list of contents ---
    const list = `<!-- contents -->\n\n${headings(text).filter((h) => h.depth === 2 || h.depth === 3).map((h) => `${"  ".repeat(h.depth - 2)}- [${h.words}](#${h.name})`).join("\n")}\n\n<!-- /contents -->`;
    const now = text.replace(/<!-- contents -->(?:[\s\S]*?<!-- \/contents -->)?/, () => list);
    if (now !== text && text.includes("<!-- contents -->")) {
      if (writing) {
        writeFileSync(path, (text = now));
        kept.set(path, now);
        console.log(`wrote ${name}/${file}`);
      } else say(file, "its list of contents is not its headings: run node scripts/docs.mjs --write");
    }
    // --- links ---
    const bare = withoutCode(text);
    const links = [...bare.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g), ...bare.matchAll(/\s(?:href|src|srcset)="([^"\s]+)"/g), ...bare.matchAll(/^\s*\[[^\]]+\]:\s*(\S+)/gm)].map((m) => m[1]);
    for (const link of new Set(links)) {
      const mine = link.startsWith(OWN) ? /^([\w.-]+)(?:\/(?:blob|tree)\/main\/([^#?]*))?\/?(#.*)?$/.exec(link.slice(OWN.length)) : null;
      if (/^[a-z][a-z+.-]*:/i.test(link) && !(mine && existsSync(join(beside, mine[1])))) continue;
      const [to, place = ""] = mine ? [join(beside, mine[1], mine[2] ?? (mine[3] ? "README.md" : "")), (mine[3] ?? "").slice(1)] : (([p, h]) => [p ? join(dirname(path), decodeURIComponent(p)) : path, h])(link.split("#"));
      if (!existsSync(to)) say(file, `the link ${link} leads to no file`);
      else if (place && to.endsWith(".md") && !hasPlace(to, decodeURIComponent(place))) say(file, `the link ${link} leads to no heading`);
    }
    // --- code and examples ---
    for (const [, info, body] of text.matchAll(/^```(\w+ [^\n]*)\n([\s\S]*?)^```\s*$/gm)) {
      const from = /\bfrom=(\S+)/.exec(info)?.[1];
      const schema = /\bschema=(\S+)/.exec(info)?.[1];
      if (from && !existsSync(join(repo, from))) say(file, `shows code of ${from}, which is not there`);
      else if (from) for (const piece of body.trimEnd().split(/\n\s*(?:\/\/|#) \.\.\.\n/)) if (!read(join(repo, from)).includes(piece)) say(file, `shows code that ${from} does not hold: ${piece.trim().split("\n")[0]}`);
      if (schema) for (const line of /\bschema=\S+ lines\b/.test(info) ? body.trim().split("\n") : [body]) for (const wrong of check(JSON.parse(read(join(repo, schema))), JSON.parse(line))) say(file, `an example that ${schema} refuses: ${wrong}`);
    }
  }
  // --- places named in words ---
  for (const file of filesOf(repo, "*.md", "*.js", "*.mjs", "*.rs", "*.yaml", "*.css", "*.html", "*.py", "*.sh")) {
    for (const [, whose, doc, section] of read(join(repo, file)).replace(/\n\s*(?:\/\/[/!]?|\*|#)?\s*/g, " ").matchAll(/(?:\b([a-z][\w-]*)(?:'s)? )?\b(README(?:\.md)?|docs\/[\w-]+\.md), (?:section )?\\?"([^"\\]+)\\?"/g)) {
      const home = whose && existsSync(join(beside, whose, "README.md")) ? join(beside, whose) : repo;
      const to = join(home, doc.startsWith("docs/") ? doc : "README.md");
      if (!existsSync(to)) say(file, `names ${doc}, which is not there`);
      else if (!headings(read(to)).some((h) => h.words.startsWith(section.replace(/[,.]$/, "")))) say(file, `names ${whose ? `${whose}'s ` : ""}${doc}, "${section}", and it has no such heading`);
    }
  }
}
for (const p of problems) console.error(p);
if (problems.length) process.exit(1);
console.log(`the documents hold together: ${repos.map((r) => `${filesOf(r, "*.md").length} of ${basename(r)}`).join(", ")}`);
