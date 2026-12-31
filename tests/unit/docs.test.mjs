// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The documents (docs/, README.md): scripts/docs.mjs finds each kind of fault planted in a folder of its own, and the whole
// example files of docs/file-formats.md are taken by the app's own readers, not only by their schemas.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { fromSaved } from '../../src/free.js';
import { deviceSettings, engineLimits } from '../../src/device.js';
import { read as readMessage } from '../../src/link/message.js';
import { fromFile } from '../../src/mapping.js';
import { open as readShared } from '../../src/share.js';

/** A place as a comment names it; put together here, or the checker would look for it in this repository. */
const PLACE = ['docs', 'b.md'].join('/');
const SCRIPT = fileURLToPath(new URL('../../scripts/docs.mjs', import.meta.url));
const FORMATS = readFileSync(new URL('../../docs/file-formats.md', import.meta.url), 'utf8');
/** The examples of a schema, as they stand in the document. @param {string} name */
const examplesOf = (name) => [...FORMATS.matchAll(new RegExp(`^\`\`\`json schema=schema/${name}\\.schema\\.json[^\\n]*\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map((m) => m[1]);

test('the checker finds every kind of fault, each by the file it is in, and nothing in a folder that has none', () => {
  const dir = mkdtempSync(join(tmpdir(), 'patchdeck-docs-'));
  try {
    execFileSync('git', ['init', '-q', dir]);
    mkdirSync(join(dir, 'docs'));
    const run = (/** @type {Record<string, string>} */ files) => {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      const { stderr, status } = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
      return { status, said: stderr.split('\n').filter((l) => l.includes('patchdeck-docs-')).map((l) => l.replace(/^[^/]*\//, '')) };
    };
    const good = {
      'README.md': '# A\n\n## One, two (three)\n\nSee [one](docs/b.md#over-here), [here](#one-two-three) and `[no](link.md)`.\n\n```js from=code.js\nconst a = 1;\n```\n',
      'docs/b.md': '# B\n\n<!-- contents -->\n\n- [Over here](#over-here)\n\n<!-- /contents -->\n\n## Over here\n\n[Back](../README.md)\n',
      'code.js': `// ${PLACE}, "Over here"\nconst a = 1;\nconst b = 2;\n`,
    };
    assert.deepEqual(run(good), { status: 0, said: [] });
    const faults = /** @type {[string, string, RegExp][]} */ ([
      ['README.md', '# A\n\n[gone](docs/c.md)\n', /leads to no file/],
      ['README.md', '# A\n\n[gone](docs/b.md#there)\n', /leads to no heading/],
      ['README.md', '# A\n\n<img src="docs/no.png" alt="">\n', /leads to no file/],
      ['README.md', '# A\n\n```js from=code.js\nconst a = 3;\n```\n', /does not hold/],
      ['docs/b.md', '# B\n\n<!-- contents -->\n\n<!-- /contents -->\n\n## Over here\n', /list of contents/],
      ['code.js', `// ${PLACE}, "Under there"\nconst a = 1;\n`, /has no such heading/],
    ]);
    for (const [name, text, words] of faults) {
      const { status, said } = run({ ...good, [name]: text });
      assert.equal(status, 1, String(words));
      assert.ok(said.length === 1 && said[0].startsWith(name) && words.test(said[0]), `${words}: ${JSON.stringify(said)}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('each whole file in docs/file-formats.md is taken by the app that reads it', async () => {
  const [desk] = examplesOf('setup');
  const limits = engineLimits(deviceSettings(), 48000);
  const got = fromSaved(JSON.parse(desk), limits);
  assert.ok('setup' in got, JSON.stringify(got));
  assert.equal(got.dropped.length, 0);
  assert.deepEqual(fromFile(examplesOf('mapping')[0]).problems, []);
  for (const [kind, text] of [['setup', desk], ['theme', examplesOf('theme')[0]], ['mapping', examplesOf('mapping')[0]]]) {
    const shared = await readShared(text, { limits, midi: true });
    assert.equal(shared.kind, kind, JSON.stringify(shared).slice(0, 200));
    assert.ok(!('error' in shared) || !shared.error, `${kind}: ${/** @type {any} */ (shared).error}`);
  }
  const lines = examplesOf('event')[0].trim().split('\n');
  const from = ['guest', 'guest', 'guest', 'host'];
  assert.equal(lines.length, from.length);
  lines.forEach((line, i) => assert.equal(readMessage(line, /** @type {"guest" | "host"} */ (from[i])).why, '', line));
});
