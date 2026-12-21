// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The four built-in body colours' seeds, read from design-system's tokens.css itself (each theme's block over the roles block's
// spring), and each ramp's tilt, for the tests of a shared body colour (tests/unit/share.test.mjs, tests/browser/share.mjs).
import { readFileSync } from 'node:fs';
import { SEED_NAMES } from '@chethandvg/design-system/core.js';
import { THEMES } from '../src/theme-file.js';

const tokens = () => readFileSync(new URL('../node_modules/@chethandvg/design-system/src/tokens.css', import.meta.url), 'utf8');
const props = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));

/** The tilt of each ramp's light (tokens.css, data-dj-ramp): how much lighter the top of the frequencies is than the bottom. @returns {Record<string, number>} */
export const rampTilts = () => Object.fromEntries([...tokens().matchAll(/:root\[data-dj-ramp="([\w-]+)"\]\s*\{([^}]*)\}/g)].map(([, ramp, body]) => [ramp, Number(props(body)['--dj-light-tilt'])]));

/** @returns {Record<string, Record<string, string>>} */
export function builtInSeeds() {
  const css = tokens();
  const roles = props(/\/\* --- roles[^\n]*\n\s*:root \{([^}]*)\}/.exec(css)[1]);
  return Object.fromEntries(THEMES.map((name) => {
    const block = props(new RegExp(`\\[data-dj-theme="${name}"\\]\\s*\\{([^}]*)\\}`).exec(css)[1]);
    return [name, Object.fromEntries(SEED_NAMES.map((s) => [s, block[s] ?? roles[s]]))];
  }));
}
