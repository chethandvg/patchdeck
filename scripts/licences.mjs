// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Lists the licence of every installed package (node_modules, also of the two linked libraries) and
// fails on GPL, LGPL or AGPL, which this project never uses. Usage: node scripts/licences.mjs
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const seen = new Map();
function scan(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const at = join(dir, name);
    if (name.startsWith('.')) continue;
    if (name.startsWith('@')) {
      scan(at);
      continue;
    }
    const real = realpathSync(at);
    const file = join(real, 'package.json');
    if (!existsSync(file) || seen.has(real)) continue;
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    seen.set(real, `${pkg.name}@${pkg.version} ${JSON.stringify(pkg.license ?? pkg.licenses ?? 'none')}`);
    scan(join(real, 'node_modules'));
  }
}
scan('node_modules');
const all = [...seen.values()].sort();
const bad = all.filter((line) => /\b(A|L)?GPL/i.test(line));
console.log(all.join('\n'));
console.log(`\n${all.length} packages; GPL, LGPL or AGPL: ${bad.length ? bad.join(', ') : 'none'}`);
process.exit(bad.length ? 1 : 0);
