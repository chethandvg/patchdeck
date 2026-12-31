// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Why something failed, in the words of the table. A browser's own Error speaks English to a developer, and so do the Errors
// this code makes for the console: none of them is shown. An Error says something to the person only where its words are the
// table's, and it was made so:
//   plain(text)     a whole sentence for the person, told as it stands ("Deck A holds 10 minutes at most.")
//   because(text)   a reason, to stand in the {why} of a text that says what failed ("the deck refused the track")
//   whyOf(err)      the {why} of any error: those words, else what the browser calls it (its name) in ours; the error itself
//                   goes to the console
// tests/text-check.mjs (codeWhys) finds an error shown in any other way.

import { t, words } from "./text.js";

/** What browsers name their errors by (DOMException's names), in words. */
const NAMED = words({ NotAllowedError: "why.allowed", SecurityError: "why.allowed", QuotaExceededError: "why.full", NotFoundError: "why.missing", NotReadableError: "why.unreadable", AbortError: "why.stopped", NetworkError: "why.network", NotSupportedError: "why.unsupported" });

/** An Error whose message is a whole sentence for the person, from the table. @param {string} text */
export const plain = (text) => Object.assign(new Error(text), { plain: true });
/** An Error whose message is a reason in the table's words. @param {string} text */
export const because = (text) => Object.assign(new Error(text), { worded: true });

/** Why it failed, for the {why} of a text. @param {any} err */
export function whyOf(err) {
  if (err?.plain || err?.worded) return String(err.message);
  console.warn("Patchdeck:", err);
  return Object.hasOwn(NAMED, err?.name ?? "") ? NAMED[/** @type {keyof typeof NAMED} */ (err.name)] : t("why.unknown");
}
