// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The lessons' words: a table of their own per language, src/text/lessons/<language>.json, laid beside the app's when the
// lessons are fetched (the design system's addText), so the page's first load does not carry them. The lessons take their
// texts from here as every other module does from ../text.js, and scripts/text.mjs checks both tables the same way. A language
// the app has and the lessons do not yet says the lessons in English.

import { addText, language } from "@chethandvg/design-system/text.js";
import en from "../text/lessons/en.json" with { type: "json" };
import * as app from "../text.js";

/** @typedef {keyof typeof en | import("../text.js").TextKey} LessonKey */
/** @typedef {import("../text.js").Values} Values */

/** The languages there is a table for. @type {Readonly<Record<string, typeof en>>} */
const LANGS = Object.freeze({ en });
addText(LANGS[language()] ?? en);

/** A text of the lessons' table, or of the app's. @type {(key: LessonKey, values?: Values) => string} */
export const t = /** @type {any} */ (app.t);
/** The same for markup. @type {(key: LessonKey, values?: Values) => string} */
export const html = /** @type {any} */ (app.html);
/** The same as an attribute. @type {(name: string, key: LessonKey, values?: Values) => string} */
export const att = /** @type {any} */ (app.att);
export { esc, joined, says } from "../text.js";
