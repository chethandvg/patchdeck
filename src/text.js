// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The app's words. Every word the app shows or speaks is in one table per language, src/text/<language>.json (English only
// for now; docs/how-it-is-put-together.md, "Languages", says how one is added), and every module takes its words from here:
//   t("deck.play")                        a text by its key, its {names} filled from a second argument. A count `n` picks the
//                                         plural form. Keys are written whole, never put together from parts, so that
//                                         scripts/text.mjs can tell which are used
//   html("deck.play"), att("label", "deck.play"), choices([["echo", "fx.echo"], ...])   the same for markup: a text, an
//                                         attribute, the options of a dj-choice
//   words({ full: "recorder.stop.full" }) texts picked by a value the code holds
//   says(who, what)                       "Deck A: Sync off"
//   num, list                             numbers and lists as the language writes them (the design system's, Intl)
//   joined(texts, key)                    texts said one after the other, joined through the table (the design system's):
//                                         statements ("kit.sentences"), sentences with their own stops ("kit.sentences.stopped"),
//                                         problems ("kit.problems"); both(items) joins with "and" ("app.and")
//   pageAddress("screen.html")            another page of the app, in the same language
//   data-t="app.start"                    in index.html and screen.html: the text of an element; data-t-label="..." its
//                                         attribute `label` (fillText). The English written there is put in by scripts/text.mjs,
//                                         so the page's first drawing has its words
// What a person or a device named (a track, a folder, a take, a controller) is no word of the app: it is filled into a text,
// or stands in an element with translate="no", so a browser's translator leaves it as it is.
//
// The language is chosen once, here, as the page starts: ?lang=, else the first of the browser's languages that has a table,
// else English. The page imports this module before any other, so the kit's elements and every module read the right words
// from the start. ?text=marked is for the tests: it marks what came from the table (the design system's text.js), so a word on
// the page that did not shows (tests/browser/words.mjs).

import { esc, joined, language, list, num, text, useText } from "@chethandvg/design-system/text.js";
import en from "./text/en.json" with { type: "json" };

/** @typedef {keyof typeof en | keyof typeof import("@chethandvg/design-system/text.js").KIT_TEXT} TextKey A key of the app's table, or of the kit's words. */
/** @typedef {Record<string, string | number>} Values What fills a text's {names}. */

/** The languages there is a table for. */
const LANGS = Object.freeze({ en });
const ask = new URLSearchParams(globalThis.location?.search ?? "");
const wished = [ask.get("lang"), ...(globalThis.navigator?.languages ?? [])].map((l) => l?.split("-")[0].toLowerCase() ?? "");
const lang = /** @type {keyof typeof LANGS} */ (wished.find((l) => Object.hasOwn(LANGS, l)) ?? "en");
useText(LANGS[lang], { lang, marked: ask.get("text") === "marked" });

/** A text of the table (see the top). @type {(key: TextKey, values?: Values) => string} */
export const t = text;

/** A text for markup. @param {TextKey} key @param {Values} [values] */
export const html = (key, values) => esc(text(key, values));

/** An attribute for markup: att("label", "deck.play") is `label="Play"`. @param {string} name @param {TextKey} key @param {Values} [values] */
export const att = (name, key, values) => `${name}="${html(key, values)}"`;

/** The options of a dj-choice for markup, each [its value, the key of its name]. @param {readonly (readonly [string, TextKey])[]} list */
export const choices = (list) => `options="${esc(list.map(([value, key]) => `${value}:${text(key)}`).join("|"))}"`;

/**
 * Texts picked by a value the code holds: words({ full: "recorder.stop.full" }).full is that key's text.
 * @template {Record<string, TextKey>} K
 * @param {K} keys
 * @returns {{ readonly [P in keyof K]: string }}
 */
export const words = (keys) => /** @type {any} */ (Object.freeze(Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, text(key)]))));

/** What someone says: "Deck A: Sync off". @param {string} who A module's name, or a track's. @param {string} what */
export const says = (who, what) => text("app.says", { who, what });

/**
 * The address of another page of the app, asked for its words as this one was (?lang= and ?text=), so that the second screen
 * speaks as the desk does. Without them both choose by the browser's languages.
 * @param {string} page Its file beside this one: "screen.html".
 */
export function pageAddress(page) {
  const address = new URL(page, location.href);
  for (const name of ["lang", "text"]) if (ask.has(name)) address.searchParams.set(name, /** @type {string} */ (ask.get(name)));
  return address.href;
}

/** Two or more things, with "and" between each: "A and B and C". @param {string[]} items */
export const both = (items) => joined(items, "app.and");

/**
 * Fills the words of a page's own markup: the text of every element with data-t, and the attribute `x` of every one with
 * data-t-x.
 * @param {ParentNode} root
 */
function fillText(root) {
  for (const el of root.querySelectorAll("*")) {
    for (const { name, value } of [...el.attributes]) {
      if (name === "data-t") el.textContent = text(value);
      else if (name.startsWith("data-t-")) el.setAttribute(name.slice(7), text(value));
    }
  }
}
if (globalThis.document) {
  document.documentElement.lang = lang;
  fillText(document);
}

export { esc, joined, language, list, num };
