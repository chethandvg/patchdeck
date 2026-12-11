// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Writes the licence texts of the other authors' crates compiled into the WebAssembly the app ships:
// public/licenses/analysis.txt for track-analysis's (the analysis worker) and public/licenses/engine.txt
// for web-audio-kit's (the sound engine on the audio thread). Each of those crates may be used under the
// MIT licence, whose notice must travel with every copy, so each crate's own MIT text (with its
// copyright line) is copied as it is. The crates are what cargo builds for that WebAssembly, build-time
// macros left out; the project's own crates are left out too (from a folder, or with a repository under
// github.com/chethandvg/, as they are once they come from crates.io).
// Usage: node scripts/notices.mjs           (needs cargo, and ../track-analysis and ../web-audio-kit beside this folder)
//        node scripts/notices.mjs --check   fails if a file is not what those crates give now (check.sh)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const BUILDS = [
  { crate: '../track-analysis/bindings/wasm', file: 'public/licenses/analysis.txt', what: "Patchdeck's track analysis (the WebAssembly of track-analysis, run in the app's analysis worker)", short: 'the analysis' },
  { crate: '../web-audio-kit/bindings/wasm', file: 'public/licenses/engine.txt', what: "Patchdeck's sound engine (the WebAssembly of web-audio-kit, run on the browser's audio thread; its key keeping uses the FFT of these crates)", short: 'the engine' },
];
const OWN = 'github.com/chethandvg/';
const MIT = ['LICENSE-MIT', 'LICENSE-MIT.md', 'LICENSE', 'LICENSE.txt', 'LICENSE.md'];
/** A text file with its lines ended by LF: some crates ship CRLF, and the repository keeps every text file with LF (.gitattributes). */
const read = (/** @type {string} */ f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/**
 * The licence file's text for the crates cargo builds into one WebAssembly.
 * @param {{ crate: string, what: string }} build
 */
function noticesOf({ crate, what }) {
  const run = (/** @type {string[]} */ args) => execFileSync('cargo', args, { cwd: crate, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  const tree = run(['tree', '--target', 'wasm32-unknown-unknown', '-e', 'normal,no-proc-macro', '--prefix', 'none', '--format', '{p}|{l}']);
  const { packages } = JSON.parse(run(['metadata', '--format-version', '1', '--filter-platform', 'wasm32-unknown-unknown']));
  const wanted = new Map();
  for (const line of tree.split('\n')) {
    const [p, licence] = line.replace(' (*)', '').split('|');
    if (!p || p.includes('(')) continue; // a crate from a folder: the project's own
    const [name, version] = p.trim().split(' v');
    wanted.set(`${name} ${version}`, { name, version, licence: licence.trim() });
  }
  const parts = [...wanted.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, version, licence }) => ({ name, version, licence, pkg: packages.find((/** @type {any} */ p) => p.name === name && p.version === version) }))
    .filter(({ pkg }) => !pkg?.repository?.includes(OWN))
    .map(({ name, version, licence, pkg }) => {
      if (!pkg) throw new Error(`no metadata for ${name} ${version}`);
      const dir = dirname(pkg.manifest_path);
      const file = MIT.map((f) => join(dir, f)).find((f) => existsSync(f) && /Permission is hereby granted/.test(read(f)));
      if (!file) throw new Error(`no MIT licence text in ${name} ${version}`);
      const more = ['LICENSE-UNICODE'].map((f) => join(dir, f)).filter(existsSync).map((f) => `\n${read(f).trim()}\n`);
      return `${name} ${version} (${licence}), used under the MIT licence${more.length ? ' and the Unicode licence' : ''}:\n\n${read(file).trim()}\n${more.join('')}`;
    });
  const head = `Licences of the other authors' code in ${what}.\nWritten by scripts/notices.mjs from the crates cargo builds into it. ${parts.length} crates.\n`;
  return { text: [head, ...parts].join(`\n${'-'.repeat(78)}\n\n`), count: parts.length };
}

const check = process.argv.includes('--check');
let stale = 0;
for (const build of BUILDS) {
  const { text, count } = noticesOf(build);
  const FILE = build.file;
  if (!check) {
    mkdirSync(dirname(FILE), { recursive: true });
    writeFileSync(FILE, text);
    console.log(`${FILE}: ${count} crates`);
    continue;
  }
  const now = existsSync(FILE) ? read(FILE) : '';
  if (now === text) {
    console.log(`${FILE}: up to date with the ${count} crates built into ${build.short}`);
    continue;
  }
  const listed = (/** @type {string} */ t) => new Set(t.split('\n').filter((l) => l.includes(', used under the MIT licence')).map((l) => l.split(' (')[0]));
  const [want, have] = [listed(text), listed(now)];
  const missing = [...want].filter((c) => !have.has(c));
  const extra = [...have].filter((c) => !want.has(c));
  console.error(`${FILE} is not what the crates built into ${build.short} give now (run npm run notices): missing ${missing.join(', ') || 'none'}; not built ${extra.join(', ') || 'none'}${missing.length + extra.length ? '' : '; a licence text differs'}`);
  stale += 1;
}
if (stale) process.exit(1);
