// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide's words: a table of their own per language, src/text/guide/<language>.json, laid beside the app's (as the lessons'
// are), so the desk's first load does not carry them. A text may name a key or a module of the app by its key in the app's
// table, in square brackets: "Press [deck.play]" shows that key's own name, so a control that is renamed is renamed here too.

import { addText, language } from "@chethandvg/design-system/text.js";
import en from "../text/guide/en.json" with { type: "json" };
import * as app from "../text.js";

/** @typedef {keyof typeof en | import("../text.js").TextKey} GuideKey */

/** The languages there is a table for. @type {Readonly<Record<string, typeof en>>} */
const LANGS = Object.freeze({ en });
addText(LANGS[language()] ?? en);

/** A text of the guide's table, or of the app's, for markup. @type {(key: GuideKey, values?: import("../text.js").Values) => string} */
export const html = /** @type {any} */ (app.html);
