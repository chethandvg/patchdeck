// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The keys in Settings whose parts are fetched only once they are asked for (door.js): the body colour editor and the visitor mode.

import { Door } from "./door.js";

class PdTheme extends Door {
  static label = /** @type {const} */ ("theme.edit");
  static how = /** @type {const} */ ("theme.edit.how");
  static failed = /** @type {const} */ ("theme.failed");
  static load = () => import("./theme-editor.js").then((m) => m.ThemeEditor);
}
class PdVisitors extends Door {
  static label = /** @type {const} */ ("visitors.name");
  static how = /** @type {const} */ ("visitors.how");
  static failed = /** @type {const} */ ("visitors.failed");
  static load = () => import("./visitor-mode.js").then((m) => m.VisitorMode);
}
for (const [name, element] of /** @type {const} */ ([["pd-theme", PdTheme], ["pd-visitors", PdVisitors]])) {
  if (!customElements.get(name)) customElements.define(name, element);
}
