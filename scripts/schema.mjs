// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Writes schema/<name>.schema.json from each schema's one source, a JavaScript object in src/: a saved desk
// (free.js, SETUP_SCHEMA), a controller's mapping (mapping.js, MAPPING_SCHEMA), a body colour (theme-file.js,
// THEME_SCHEMA) and the messages of an event (link/message.js, EVENT_SCHEMA), draft 2020-12 (so other
// programs can check a file without running the app). With --check it writes nothing and fails on any
// difference: check.sh runs it so, and a schema changed in src/ without this file fails there.
// Usage: node scripts/schema.mjs [--check]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SETUP_SCHEMA } from "../src/free.js";
import { EVENT_SCHEMA } from "../src/link/message.js";
import { MAPPING_SCHEMA } from "../src/mapping.js";
import { toText } from "../src/schema.js";
import { THEME_SCHEMA } from "../src/theme-file.js";

/** Each schema by its file's name. */
const SCHEMAS = { setup: SETUP_SCHEMA, mapping: MAPPING_SCHEMA, theme: THEME_SCHEMA, event: EVENT_SCHEMA };

const dir = new URL("../schema/", import.meta.url);
const checking = process.argv.includes("--check");
let stale = 0;
for (const [name, schema] of Object.entries(SCHEMAS)) {
  const file = new URL(`${name}.schema.json`, dir);
  const text = toText(schema);
  if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
  if (checking) {
    console.error(`schema/${name}.schema.json is not what src/ gives: run node scripts/schema.mjs`);
    stale += 1;
    continue;
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, text);
  console.log(`wrote schema/${name}.schema.json`);
}
if (stale) process.exit(1);
console.log(checking ? `the schemas are up to date (${Object.keys(SCHEMAS).join(", ")})` : "done");
