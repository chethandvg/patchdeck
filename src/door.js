// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A key in Settings that opens a part of the app which is fetched only when a person asks for it (the lessons, the body colour
// editor, the visitor mode), so the page's first load does not carry it. The part is a class made once from what the page gives
// (mount) and has open(from, what): `from` is the key that asked, which has the focus again once the part closes; `what` is
// what it opens at, for a part that has such places (a lesson).

import { att, t } from "./text.js";
import { onItsWay } from "./wait.js";
import { whyOf } from "./why.js";

/** @typedef {import("./text.js").TextKey} TextKey */

export class Door extends HTMLElement {
  /** The key's label, what it does, and what the page says where the part does not load ({why}). @type {TextKey} */
  static label;
  /** @type {TextKey} */
  static how;
  /** @type {TextKey} */
  static failed;
  /** Fetches the part's class. @type {() => Promise<new (deps: any) => { open: (from: HTMLElement, what?: string) => unknown }>} */
  static load;

  /** @type {(deps: any) => void} */
  mount = () => {};
  /** @type {Promise<any>} what the page gives, once it has it (mount) */
  #deps = new Promise((resolve) => (this.mount = resolve));
  /** @type {Promise<any> | null} */
  #part = null;

  /** @returns {typeof Door} */
  get #kind() {
    return /** @type {typeof Door} */ (this.constructor);
  }

  connectedCallback() {
    if (this.firstElementChild) return;
    this.innerHTML = `<dj-button name="open" ${att("label", this.#kind.label)} ${att("aria", this.#kind.how)}></dj-button>`;
    this.addEventListener("click", () => this.open(/** @type {HTMLElement} */ (this.querySelector("button"))));
  }

  /** The part, fetched and made once. */
  made() {
    this.#part ??= Promise.all([this.#deps, this.#kind.load()]).then(([deps, Part]) => new Part(deps));
    this.#part.catch(() => (this.#part = null)); // the next press tries again
    return this.#part;
  }

  /** @param {HTMLElement} from @param {string} [what] */
  async open(from, what) {
    try {
      await (await onItsWay(this.querySelector("button"), this.made())).open(from, what);
    } catch (err) {
      (await this.#deps).tell(t(this.#kind.failed, { why: whyOf(err) }));
    }
  }
}
