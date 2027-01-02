// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A sheet: what lies over the desk for a moment and goes again, the desk's own way to show what does not have to be in sight all
// the time (More of a part, the songs, the desk's parts, Play together, the settings). It is the browser's own modal dialog, so
// Escape and a phone's Back close it, the focus stays in it and comes back to the key that opened it, and a screen reader knows.
//   <dialog class="pd-sheet" id="..." | name="..."> with one <div class="pd-box"> in it: a head (title and Close), what it
//   holds in .pd-roll, the one place of a sheet that scrolls, and under it what stays in sight
//   data-opens="songs"    on any key: opens the sheet of that id, or of that name in the key's own module
//   data-shuts            on a key in a sheet: closes it
//   moreOf(...), moreKey   a part's sheet More and its key; data-leaves in it takes the part off the desk (desk-sheet.js)
//   pagesOf(...)          pages of a sheet behind one choice of keys (data-pages); one is shown at a time. Any other choice in a
//                         sheet that looks the same (.pd-tabs) is its own sheet's business
// A tap beside the box closes it too. Only one sheet is open at a time but for one asked for from another (Another song, from
// More): that one lies over it, and a choice made there closes both (shutAll).
// The music plays on under every sheet. A sheet that is opened again stands where it stood: nothing of it is made anew.

import { announce } from "@chethandvg/design-system";
import { att, esc, html } from "./text.js";

/** The head of a sheet: its title and Close. @param {string} title @param {string} [more] markup between them */
export const sheetHead = (title, more = "") => `<header class="pd-sheet-head"><h2 tabindex="-1">${esc(title)}</h2>${more}<button type="button" class="pd-key" data-shuts>${html("sheet.close")}</button></header>`;

/** A whole sheet of a module, for its build(). @param {string} name @param {string} title @param {string} body markup @param {string} [foot] */
export const sheetOf = (name, title, body, foot = "") => `<dialog class="pd-sheet" name="${name}" aria-label="${esc(title)}"><div class="pd-box">${sheetHead(title)}${body}${foot && `<footer class="pd-sheet-foot">${foot}</footer>`}</div></dialog>`;

/** The key that opens a part's own sheet More. @param {string} label The part's name. */
export const moreKey = (label) => `<button type="button" class="pd-cap pd-more" data-opens="more" ${att("aria-label", "sheet.more.of", { name: label })}><span>${html("sheet.more")}</span></button>`;
/** A part's sheet More: what it can do beside what is on its face, and the key that takes it off the desk. @param {string} label @param {string} body markup @param {boolean} [stays] it cannot leave */
export const moreOf = (label, body, stays = false) => sheetOf("more", label, `<div class="pd-roll">${body}</div>`, stays ? "" : `<button type="button" class="pd-key" data-leaves>${html("desk.leave")}</button>`);

/** The key to what is written of what is played (notes-view.js), for More of every part that plays notes. */
export const notesKey = () => `<button type="button" class="pd-key" data-opens="sheet-notes">${html("notes.name")}</button>`;

/** Pages behind one choice. @param {string} label @param {readonly (readonly [string, string, string])[]} pages [its name, its title, its markup] */
export const pagesOf = (label, pages) =>
  `<dj-choice class="pd-tabs" data-pages label="${esc(label)}" value="${pages[0][0]}" options="${esc(pages.map(([name, title]) => `${name}:${title}`).join("|"))}"></dj-choice><div class="pd-roll">${pages.map(([name, , body], i) => `<div class="pd-page" data-page="${name}"${i ? " hidden" : ""}>${body}</div>`).join("")}</div>`;

/** Opens a sheet over the desk. @param {any} sheet */
export function openSheet(sheet) {
  if (!sheet || sheet.open) return;
  sheet.dispatchEvent(new CustomEvent("pd-opens")); // it makes itself ready before it is seen
  sheet.showModal();
  sheet.querySelector("h2")?.focus({ preventScroll: true }); // its title, not its first key: a second tap or a held key does nothing
}
/** Closes every sheet that is open, the topmost first. */
export function shutAll() {
  for (const sheet of [...document.querySelectorAll("dialog.pd-sheet[open]")].reverse()) /** @type {HTMLDialogElement} */ (sheet).close();
}
/** Shows a page of a sheet. @param {HTMLElement} sheet @param {string} name */
export function showPage(sheet, name) {
  for (const page of sheet.querySelectorAll(".pd-page")) /** @type {HTMLElement} */ (page).hidden = /** @type {HTMLElement} */ (page).dataset.page !== name;
  const tabs = /** @type {any} */ (sheet.querySelector("[data-pages]"));
  if (tabs && tabs.value !== name) tabs.value = name;
}

/** The page's one listener for every sheet, those made later too. */
export function listenSheets(root = document) {
  root.addEventListener("click", (e) => {
    const at = /** @type {HTMLElement} */ (e.target);
    const opens = /** @type {HTMLElement | null} */ (at.closest("[data-opens]"));
    if (opens) {
      const name = CSS.escape(String(opens.dataset.opens));
      return openSheet(document.querySelector(`dialog.pd-sheet#${name}`) ?? opens.closest(".dj-module")?.querySelector(`dialog.pd-sheet[name="${name}"]`));
    }
    if (at.closest("[data-shuts]") || at.matches("dialog.pd-sheet")) /** @type {HTMLDialogElement | null} */ (at.closest("dialog"))?.close();
  });
  root.addEventListener("input", (e) => {
    const tabs = /** @type {any} */ (e.target);
    const sheet = tabs.matches?.(".pd-tabs") && tabs.closest("dialog");
    if (!sheet) return;
    if (tabs.matches("[data-pages]")) showPage(sheet, tabs.value);
    announce(tabs.chosen);
  });
}
