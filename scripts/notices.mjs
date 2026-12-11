// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Writes public/licenses/analysis.txt: the licence texts of the other authors' crates compiled into
// track-analysis's WebAssembly, which the app ships (its analysis worker). Each of them may be used
// under the MIT licence, whose notice must travel with every copy, so each crate's own MIT text (with
// its copyright line) is copied as it is. The crates are what cargo builds for that WebAssembly, build-
// time macros left out; the project's own crates (from a folder) are left out too.
// Usage: node scripts/notices.mjs           (needs cargo, and ../track-analysis beside this folder)
//        node scripts/notices.mjs --check   fails if the file is not what those crates give now (check.sh)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const crate = '../track-analysis/bindings/wasm';
const run = (args) => execFileSync('cargo', args, { cwd: crate, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
const tree = run(['tree', '--target', 'wasm32-unknown-unknown', '-e', 'normal,no-proc-macro', '--prefix', 'none', '--format', '{p}|{l}']);
const wanted = new Map();
for (const line of tree.split('\n')) {
  const [p, licence] = line.replace(' (*)', '').split('|');
  if (!p || p.includes('(')) continue; // a crate from a folder: the project's own
  const [name, version] = p.trim().split(' v');
  wanted.set(`${name} ${version}`, { name, version, licence: licence.trim() });
}
const { packages } = JSON.parse(run(['metadata', '--format-version', '1', '--filter-platform', 'wasm32-unknown-unknown']));
const MIT = ['LICENSE-MIT', 'LICENSE-MIT.md', 'LICENSE', 'LICENSE.txt', 'LICENSE.md'];
/** A text file with its lines ended by LF: some crates ship CRLF, and the repository keeps every text file with LF (.gitattributes). */
const read = (/** @type {string} */ f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const parts = [...wanted.values()]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(({ name, version, licence }) => {
    const pkg = packages.find((p) => p.name === name && p.version === version);
    if (!pkg) throw new Error(`no metadata for ${name} ${version}`);
    const dir = dirname(pkg.manifest_path);
    const file = MIT.map((f) => join(dir, f)).find((f) => existsSync(f) && /Permission is hereby granted/.test(read(f)));
    if (!file) throw new Error(`no MIT licence text in ${name} ${version}`);
    const more = ['LICENSE-UNICODE'].map((f) => join(dir, f)).filter(existsSync).map((f) => `\n${read(f).trim()}\n`);
    return `${name} ${version} (${licence}), used under the MIT licence${more.length ? ' and the Unicode licence' : ''}:\n\n${read(file).trim()}\n${more.join('')}`;
  });
const head = `Licences of the other authors' code in Patchdeck's track analysis (the WebAssembly of track-analysis, run in the app's analysis worker).\nWritten by scripts/notices.mjs from the crates cargo builds into it. ${parts.length} crates.\n`;
const text = [head, ...parts].join(`\n${'-'.repeat(78)}\n\n`);
const FILE = 'public/licenses/analysis.txt';
if (process.argv.includes('--check')) {
  const now = existsSync(FILE) ? read(FILE) : '';
  if (now !== text) {
    const listed = (t) => new Set(t.split('\n').filter((l) => l.includes(', used under the MIT licence')).map((l) => l.split(' (')[0]));
    const [want, have] = [listed(text), listed(now)];
    const missing = [...want].filter((c) => !have.has(c));
    const extra = [...have].filter((c) => !want.has(c));
    console.error(`${FILE} is not what the crates built into the analysis give now (run npm run notices): missing ${missing.join(', ') || 'none'}; not built ${extra.join(', ') || 'none'}${missing.length + extra.length ? '' : '; a licence text differs'}`);
    process.exit(1);
  }
  console.log(`${FILE}: up to date with the ${parts.length} crates built into the analysis`);
} else {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, text);
  console.log(`${FILE}: ${parts.length} crates`);
}
