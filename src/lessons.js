// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The door to the lessons: the key Lessons in Settings, and on a device's first visit one quiet line in the header, whose first key
// opens the first lesson, with its music, in one press (no browser lets a page sound with none), and whose second opens the
// list. Nothing opens by itself. The lessons, their words and everything they need are fetched only when a person asks for
// them (src/lessons/index.js), so the page's first load does not carry them.

import { firstVisit } from "./device.js";
import { Door } from "./door.js";

class PdLessons extends Door {
  static label = /** @type {const} */ ("lessons.name");
  static how = /** @type {const} */ ("lessons.how");
  static failed = /** @type {const} */ ("lessons.failed");
  static load = () => import("./lessons/index.js").then((m) => m.Lessons);
}
if (!customElements.get("pd-lessons")) customElements.define("pd-lessons", PdLessons);

// before the page first waits for anything, so that nothing in the header moves once Start sound works. A guest's page has no
// lessons (app.css), and is no visit to the person's own desk: the line waits for that
const line = document.getElementById("first");
if (line && !document.documentElement.hasAttribute("data-pd-guest") && firstVisit()) {
  line.hidden = false;
  for (const key of line.querySelectorAll("button")) key.addEventListener("click", () => /** @type {PdLessons} */ (document.getElementById("lessons")).open(key, key.dataset.lesson));
}
