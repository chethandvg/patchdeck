// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A page with nothing on it, for what speaks through the design system in Node (that looks at the page as it loads): whatever is
// asked of it is there and does nothing. Import it before what needs it. A page things can stand on is stand-in-page.mjs.
/** @returns {any} */
export const nothing = () => new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? function* () {} : key === 'then' ? undefined : key === 'length' ? 0 : nothing()), set: () => true, apply: () => nothing(), construct: () => nothing() });
class Watcher {
  observe() {}
}
for (const [name, value] of Object.entries({ document: nothing(), HTMLElement: class {}, customElements: { get() {}, define() {} }, matchMedia: nothing(), devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, getComputedStyle: nothing(), requestAnimationFrame: () => 0, addEventListener() {}, IntersectionObserver: Watcher, ResizeObserver: Watcher, MutationObserver: Watcher })) /** @type {any} */ (globalThis)[name] ??= value;
