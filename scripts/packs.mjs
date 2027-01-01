// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Where the recorded instruments are on this machine, for the build (vite.config.js) and the tests. web-audio-kit's package
// has their list (instruments.json) and their credits; the packs themselves, about 9 MB, are in its folder only where they
// were cut, and never on npm. So they are looked for in the folder that PATCHDECK_PACKS names, in the package, and in
// web-audio-kit's own folder beside this one.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));

/** The folder of the list and the credits. */
export const PACKS_LIST = here('../node_modules/@chethandvg/web-audio-kit/instruments');

/** The folder that has packs; the list's own when there are none on this machine. */
export const packsFolder = () =>
  [process.env.PATCHDECK_PACKS, PACKS_LIST, here('../../web-audio-kit/bindings/wasm/instruments')].find((dir) => dir && existsSync(dir) && readdirSync(dir).some((name) => name.endsWith('.flac'))) ?? PACKS_LIST;
