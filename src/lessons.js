// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The door to the lessons: the key Lessons in the menu. Nothing opens by itself. The lessons, their words and everything they need are fetched only when a person asks for
// them (src/lessons/index.js), so the page's first load does not carry them.

import { Door } from "./door.js";

class PdLessons extends Door {
  static label = /** @type {const} */ ("lessons.name");
  static how = /** @type {const} */ ("lessons.how");
  static failed = /** @type {const} */ ("lessons.failed");
  static load = () => import("./lessons/index.js").then((m) => m.Lessons);
}
if (!customElements.get("pd-lessons")) customElements.define("pd-lessons", PdLessons);
