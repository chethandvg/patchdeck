// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide's page (guide.html), alone or in the app's Help (../help.js, a frame over the desk). Its words stand in the file
// already; this adds what only a browser can: the body colour and the controls the person chose on this device, what this
// browser can do (asked now, the way the app asks), and the pictures, which come last so that nobody waits for them to read.

import "./text.js"; // first: the words, before any element is made
import "@chethandvg/design-system/tokens.css";
import "@chethandvg/design-system/kit.css";
import "../app.css";
import "./guide.css";
import { setControls, setMotion, setSeeds, setTheme } from "@chethandvg/design-system";
import { capabilities } from "../device.js";
import { Store } from "../store.js";
import { language, t } from "../text.js";
import { Themes } from "../themes.js";
import { guideMarkup } from "./markup.js";
import { html } from "./text.js";

const guide = /** @type {HTMLElement} */ (document.getElementById("guide"));
if (language() !== "en" || t("app.title").startsWith("⟦")) guide.innerHTML = guideMarkup(); // the file holds the English

// in the app's Help: the desk is behind it, so no way back to it is needed, and Escape closes Help from in here too
const dialog = window.frameElement?.closest("dialog");
document.documentElement.toggleAttribute("data-in-app", !!dialog);
if (dialog) addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  dialog.dispatchEvent(new Event("cancel")); // as Escape on the desk's own page does (help.js keeps the place there)
  /** @type {HTMLDialogElement} */ (dialog).close();
});

const can = /** @type {Record<string, unknown>} */ (capabilities());
for (const cell of /** @type {NodeListOf<HTMLElement>} */ (guide.querySelectorAll("[data-can]"))) {
  const yes = !!can[cell.dataset.can ?? ""];
  cell.innerHTML = html(yes ? "guide.devices.yes" : "guide.devices.no");
  cell.toggleAttribute("data-yes", yes);
}

const store = new Store();
const prefs = { theme: "", ...((await store.get("settings", "prefs")) ?? {}) };
const themes = new Themes(store);
if (await themes.open(prefs)) store.put("settings", "prefs", prefs); // as the app itself does with a colour its settings held
const { seeds, theme } = themes.look(prefs.theme);
setSeeds(seeds);
setTheme(theme);
setControls(prefs.controls);
setMotion(!!prefs.motion);

const { drawPictures } = await import("./pictures.js");
await drawPictures(guide);
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); // the pictures have moved it
document.documentElement.dataset.drawn = ""; // for the tests
