// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A very small page for the tests of what a screen does with a press, in Node: elements with attributes, the few selectors the
// app's screens use, events that go up, the focus, and boxes a test lays itself. It draws nothing and lays nothing out: how a
// screen looks, and that a real browser agrees, is the browser parts' (tests/browser). It puts the names a page has in place and
// leaves style sheets out: import it, and only then load (await import) what needs a page.
//   El          an element; box: where it stands (a test sets it), else nowhere
//   press(el, { at, key })   a click: `at` [x, y] by a pointer, with no `at` by the keyboard
import { registerHooks } from 'node:module';

registerHooks({ load: (url, context, next) => (/\.css$/.test(url) ? { format: 'module', source: '', shortCircuit: true } : next(url, context)) });

const VOID = new Set(['input', 'br', 'img', 'source', 'meta', 'link']);

/** Whether an element fits one plain selector: a name, classes, attributes (with their value), :is() of such. */
function fits(el, selector) {
  let rest = selector.trim();
  for (let m; (m = /:is\(([^()]*)\)/.exec(rest)); rest = rest.replace(m[0], '')) if (!m[1].split(',').some((s) => fits(el, s))) return false;
  rest = rest.replace(/:[a-z-]+(\([^()]*\))?/g, '');
  const m = /^([a-z0-9-]*|\*)((?:#[\w-]+|\.[\w-]+|\[[^\]]+\])*)$/.exec(rest);
  if (!m) throw new Error(`the stand-in page knows no selector ${selector}`);
  if (m[1] && m[1] !== '*' && el.localName !== m[1]) return false;
  return (m[2].match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) ?? []).every((part) => {
    if (part[0] === '#') return el.id === part.slice(1);
    if (part[0] === '.') return el.className.split(' ').includes(part.slice(1));
    const [, name, , value] = /^\[([\w-]+)(="([^"]*)")?\]$/.exec(part);
    return el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value);
  });
}
/** The same for a list of selectors, each with the ones it stands under. */
const matches = (el, selectors) => selectors.split(/,(?![^(]*\))/).some((s) => {
  const parts = s.trim().split(/\s*>\s*|\s+/);
  let at = el;
  if (!fits(at, parts.pop())) return false;
  while (parts.length) {
    const want = parts.pop();
    do at = at.parentElement; while (at && !fits(at, want));
    if (!at) return false;
  }
  return true;
});

export class El extends EventTarget {
  children = [];
  parentElement = null;
  box = { left: 0, top: 0, right: 0, bottom: 0 };
  #attributes = new Map();
  #text = '';
  #value;
  constructor(name = 'div') {
    super();
    this.localName = name;
    this.style = { setProperty() {} };
    const key = (k) => `data-${String(k).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    this.dataset = new Proxy({}, { get: (_, k) => this.getAttribute(key(k)) ?? undefined, set: (_, k, v) => (this.setAttribute(key(k), v), true), has: (_, k) => this.hasAttribute(key(k)), deleteProperty: (_, k) => (this.removeAttribute(key(k)), true) });
  }
  getAttribute(name) { return this.#attributes.get(name) ?? null; }
  setAttribute(name, value) { this.#attributes.set(name, String(value)); }
  removeAttribute(name) { this.#attributes.delete(name); }
  hasAttribute(name) { return this.#attributes.has(name); }
  toggleAttribute(name, on = !this.hasAttribute(name)) { on ? this.setAttribute(name, '') : this.removeAttribute(name); return on; }
  get attributes() { return [...this.#attributes].map(([name, value]) => ({ name, value })); }
  get id() { return this.getAttribute('id') ?? ''; }
  set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(v) { this.setAttribute('class', v); }
  get name() { return this.getAttribute('name') ?? ''; }
  set name(v) { this.setAttribute('name', v); }
  get open() { return this.hasAttribute('open'); }
  get childElementCount() { return this.children.length; }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { this.toggleAttribute('hidden', !!v); }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get isConnected() { let e = this; while (e.parentElement) e = e.parentElement; return e === document.documentElement; }
  get textContent() { return this.#text + this.children.map((k) => k.textContent).join(''); }
  set textContent(v) { this.replaceChildren(); this.#text = String(v); }
  set innerHTML(markup) { this.textContent = ''; parse(this, markup); }
  addText(v) { this.#text += v; }
  append(...added) { for (const el of added) (el.remove(), (el.parentElement = this), this.children.push(el)); }
  prepend(...added) { const had = this.children; this.children = []; this.append(...added); this.children.push(...had); }
  after(...added) { const { parentElement: up } = this; const had = up.children.splice(up.children.indexOf(this) + 1); up.append(...added); up.children.push(...had); }
  insertAdjacentHTML(_where, markup) { const holder = new El(); parse(holder, markup); this.append(...holder.children); }
  replaceChildren(...added) { for (const el of this.children) el.parentElement = null; this.children = []; this.#text = ''; this.append(...added); drop(); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((k) => k !== this); this.parentElement = null; }
  contains(el) { for (; el; el = el.parentElement) if (el === this) return true; return false; }
  closest(selector) { for (let e = this; e; e = e.parentElement) if (matches(e, selector)) return e; return null; }
  matches(selector) { return matches(this, selector); }
  querySelectorAll(selector) { return this.children.flatMap((k) => [...(matches(k, selector) ? [k] : []), ...k.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  getBoundingClientRect() { return { ...this.box }; }
  focus() { if (this.isConnected) focused = this; }
  get options() { return this.querySelectorAll('option'); }
  get selectedOptions() { return this.options.filter((o) => o.getAttribute('value') === this.value); }
  get value() { return this.#value ?? (this.localName === 'select' ? (this.options.find((o) => o.hasAttribute('selected')) ?? this.options[0])?.getAttribute('value') : this.getAttribute('value')) ?? ''; }
  set value(v) { this.#value = String(v); }
  get clientWidth() { return 1000; }
  /** A picture that takes everything and shows nothing: each of its points is black. */
  getContext() { const of = (w, h) => ({ data: Uint8ClampedArray.from({ length: 4 * w * h }, (_, i) => (i % 4 === 3 ? 255 : 0)) }); return new Proxy({}, { get: (_, name) => (name === 'createImageData' ? of : name === 'getImageData' ? (_x, _y, w, h) => of(w, h) : () => {}), set: () => true }); }
  showModal() { this.setAttribute('open', ''); }
  close() { if (!this.open) return; this.removeAttribute('open'); this.dispatchEvent(new Event('close')); }
  select() {}
  scrollIntoView() {}
  /** An event that goes up: every element on the way hears it, with the first as its target. */
  dispatchEvent(event) {
    if (!event.bubbles) return super.dispatchEvent(event);
    for (let el = this; el; el = el.parentElement) {
      const copy = Object.assign(new Event(event.type, { cancelable: event.cancelable }), { detail: event.detail, clientX: event.clientX, clientY: event.clientY });
      Object.defineProperty(copy, 'target', { value: this });
      EventTarget.prototype.dispatchEvent.call(el, copy);
    }
    return true;
  }
}

/** An element of the design system: here it is only there. */
class Kit extends El {
  lamp() {}
  set() {}
  show() {}
  glow() {}
}

/** Markup as the app's templates write it. */
function parse(root, markup) {
  let at = root;
  for (const [, close, name, attributes, text] of markup.matchAll(/<(\/?)([a-z0-9-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g)) {
    if (text !== undefined) {
      if (text.trim()) at.addText(text);
    } else if (close) at = at === root ? root : at.parentElement;
    else {
      const el = document.createElement(name);
      for (const [, key, , value] of attributes.matchAll(/([\w-]+)(="([^"]*)")?/g)) el.setAttribute(key, value ?? '');
      el.parentElement = at;
      at.children.push(el);
      if (!VOID.has(name)) at = el;
    }
  }
}

let focused = null;
/** What had the focus and is gone leaves it to the page. */
const drop = () => focused && !focused.isConnected && (focused = null);
const known = new Map();
const [html, body] = [new El('html'), new El('body')];
html.append(body);
const document = Object.assign(new EventTarget(), {
  documentElement: html, body, scrollingElement: html, hidden: false,
  createElement: (name) => (name.startsWith('dj-') ? new Kit(name) : known.has(name) ? new (known.get(name))() : new El(name)),
  getElementById: (id) => html.querySelector(`[id="${id}"]`),
  querySelector: (s) => html.querySelector(s), querySelectorAll: (s) => html.querySelectorAll(s),
  head: new El('head'),
});
Object.defineProperty(document, 'activeElement', { get: () => (drop(), focused ?? body) });
Object.assign(globalThis, {
  document,
  HTMLElement: class extends El { constructor() { super([...known].find(([, C]) => new.target === C)?.[0] ?? 'div'); } },
  customElements: { get: (name) => known.get(name), define: (name, C) => known.set(name, C) },
  matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  location: new URL('https://example.org/patchdeck/'),
  history: { state: null, replaceState() {} },
  CSS: { escape: (x) => x, supports: () => true },
  getComputedStyle: () => ({ getPropertyValue: () => '', color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)' }),
  requestAnimationFrame: (fn) => setTimeout(() => fn(performance.now()), 16).unref(),
  ImageData: class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } },
  ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  MutationObserver: class { observe() {} disconnect() {} },
  addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
});

/** A press on a key: at a place of the page by a pointer (`at`), else by the keyboard. */
export function press(el, { at } = {}) {
  el.dispatchEvent(Object.assign(new Event('click', { bubbles: true, cancelable: true }), { detail: at ? 1 : 0, clientX: at?.[0] ?? 0, clientY: at?.[1] ?? 0 }));
}
