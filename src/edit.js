// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The free desk on the page (DESIGN.md section 9, edit mode). Every edit is a new setup from free.js, loaded
// through Rig.load, so the sound follows it with no click:
//   placeModules   every module of the rig has its element, in its group's place on the desk (a deck on the stage,
//                  a part of a strip in its deck's strip, the crossfader, effects units and master in the mixer,
//                  the players in their row); modules of the mixer and the players stand in the order of the list
//   orderDesk      with three or four decks, the decks, their strips (and the sockets where a deck can go), the mixer
//                  and the players stand in the page in the order they are seen in each form (desk.css), so the
//                  keys reach them in that order
//   editDesk       Edit desk (at Free) puts the desk in edit mode (data-dj-edit: each module shows its grip and,
//                  but the master, Remove): the edit bar says what can be done and holds "Add a module", the list
//                  free.js's addable gives (one this device does not hold is said so, with why); empty sockets
//                  stand where a deck or a player can go; a grip moves its module by the arrow keys, by a drag onto
//                  a neighbour, or by its keys Move back and Move on (a press of the grip shows them); a Remove key
//                  takes its module out where the engine holds the change (free.js, removable; else it says why),
//                  and the focus goes on to the next module's grip; the free desk is kept on the device (half a
//                  second after the last change; at once when the page leaves the free desk (flush); and as the page is
//                  hidden, closed or reloaded, put aside in the device's small storage too, for the next page
//                  (keepLeftDesk)

import { announce } from "@chethandvg/design-system";
import { keepLeft, takeLeft } from "./device.js";
import { KINDS, addModule, addable, itemWords, moveModule, removable, removeWords, toSaved } from "./free.js";
import { removeModule } from "./rig.js";

/** Where the free desk is kept: the settings store, under this key (no new store, so no database version). */
export const FREE_KEY = "desk:free";

/** A kind's name: its element's label, so each name has one source. @param {string} type */
export const labelOf = (type) => /** @type {any} */ (customElements.get(KINDS[type]?.tag ?? ""))?.label ?? type;

/** @param {string} id */
const at = (id) => `[module="${CSS.escape(id)}"]`;

/** The order each element of the mixer and the players' row was first seen in: the page's own order, where the levels keep them. */
const homes = new WeakMap();
let seen = 0;

/**
 * Every module of the rig has its element in its group's place on the desk; an element is made where one is missing
 * (a second effects unit, a second drum machine). On the free desk the mixer's and the players' elements stand in the
 * order of the list, in the page itself, so the keys reach them in the order they are seen and a grip's move shows; at
 * a level they stand in the page's own order, as the levels were laid out. The watchers (recorder, visuals, controller)
 * stand in a row of their own.
 * @param {HTMLElement} desk
 * @param {import("./rig.js").Rig} rig
 */
export function placeModules(desk, rig) {
  const specs = rig.setup?.modules ?? [];
  for (const spec of specs) {
    const kind = KINDS[spec.type];
    if (!kind || desk.querySelector(at(spec.id))) continue;
    const el = document.createElement(kind.tag);
    el.setAttribute("module", spec.id);
    homeOf(desk, kind.group, spec.deck).append(el);
  }
  const free = /** @type {{ level?: number } | undefined} */ (rig.setup)?.level === 0;
  const index = new Map(specs.map((s, i) => [s.id, i]));
  for (const box of desk.querySelectorAll(".pd-mix, .pd-play, .pd-watch")) {
    // only the modules on the desk: one that has left finishes its way out where it stands
    const els = /** @type {HTMLElement[]} */ ([...box.children].filter((el) => index.has(el.getAttribute("module") ?? "")));
    for (const el of els) if (!homes.has(el)) homes.set(el, (seen += 1));
    const rank = (/** @type {HTMLElement} */ el) => (free ? (index.get(el.getAttribute("module") ?? "") ?? 0) * 1000 : 0) + homes.get(el);
    const want = [...els].sort((x, y) => rank(x) - rank(y));
    if (want.some((el, i) => el !== els[i])) box.prepend(...want); // only when the order differs: a moved module is built again
  }
}

/**
 * The parts of the desk in the order they are seen, with three or four decks, by form (desk.css): "markup" is the
 * page's own order (the phone's one column, and every desk of one or two decks).
 */
const READING = Object.freeze({
  markup: ["waves", "deck:C", "strip:C", "deck:A", "strip:A", "mix", "strip:B", "deck:B", "strip:D", "deck:D", "play"],
  pairs: ["waves", "deck:A", "deck:B", "deck:C", "deck:D", "strip:A", "strip:B", "strip:C", "strip:D", "mix", "play"],
  pairsRow: ["waves", "deck:A", "deck:B", "deck:C", "deck:D", "strip:C", "strip:A", "strip:B", "strip:D", "mix", "play"],
  across: ["waves", "deck:C", "deck:A", "deck:B", "deck:D", "strip:C", "strip:A", "strip:B", "strip:D", "mix", "play"],
  long: ["waves", "deck:C", "deck:A", "strip:C", "strip:A", "strip:B", "strip:D", "deck:B", "deck:D", "mix", "play"],
});

/**
 * Puts the parts of the desk in the page in the order they are seen (READING: row by row, each from the left), so the
 * keys reach them in that order: two by two (laptop and tall) the decks, then the strips, then the mixer; on the long
 * display the decks and strips of its first row, then the mixer under them; a deck's socket stands where its deck does.
 * Moves only what stands out of that order (a module moved in the page is built again).
 * @param {HTMLElement} desk
 * @param {{ form: string, four: boolean, across: boolean, stripRow: boolean }} how The arrangement (main.js, fit).
 */
export function orderDesk(desk, { form, four, across, stripRow }) {
  const reading = !four || form === "phone" ? READING.markup : form === "long" ? READING.long : form === "laptop" && across ? READING.across : stripRow ? READING.pairsRow : READING.pairs;
  const els = reading.flatMap((part) => {
    const [kind, letter] = part.split(":");
    const sel = { waves: "pd-waves", mix: ".pd-mix", play: ".pd-play", strip: `.pd-strip[data-deck="${letter}"]`, deck: `dj-deck[module="deck:${letter}"], :scope > .pd-socket[data-deck="${letter}"]` }[kind];
    return /** @type {HTMLElement[]} */ ([...desk.querySelectorAll(`:scope > ${sel}`)]);
  });
  // each part goes right after the one before it, unless it stands there already: so few are moved (each is built again)
  const listed = new Set(els);
  const nextOf = (/** @type {Element} */ el) => {
    let x = el.nextElementSibling;
    while (x && !listed.has(/** @type {HTMLElement} */ (x))) x = x.nextElementSibling;
    return x;
  };
  els.forEach((el, i) => {
    if (i && nextOf(els[i - 1]) !== el) els[i - 1].after(el);
  });
}

/** The element a module of `group` stands in. @param {HTMLElement} desk @param {string} group @param {string} [letter] */
function homeOf(desk, group, letter) {
  if (group === "deck") return desk;
  if (group !== "strip") return /** @type {HTMLElement} */ (desk.querySelector({ mix: ".pd-mix", play: ".pd-play", watch: ".pd-watch" }[group] ?? ".pd-play"));
  let strip = desk.querySelector(`.pd-strip[data-deck="${letter}"]`);
  if (!strip) {
    strip = Object.assign(document.createElement("div"), { className: "pd-strip" });
    strip.setAttribute("data-deck", String(letter));
    desk.querySelector(".pd-play")?.before(strip);
  }
  return /** @type {HTMLElement} */ (strip);
}

/**
 * The free desk a page put aside as it went (editDesk, leave: its last change was not kept yet), kept now, before any desk
 * is read; nothing where there is none. A page calls it once as it starts.
 * @param {{ put: (store: string, key: string, value: any) => Promise<unknown> }} store
 */
export async function keepLeftDesk(store) {
  const json = takeLeft();
  if (json === null) return;
  try {
    await store.put("settings", FREE_KEY, JSON.parse(json));
  } catch (err) {
    console.warn("Patchdeck: the free desk put aside as the last page went was not kept:", err);
  }
}

/**
 * Edit mode and the keeping of the free desk.
 * @param {{ rig: import("./rig.js").Rig, desk: HTMLElement, bar: HTMLElement, toggle: any, store: { put: (store: string, key: string, value: any) => Promise<unknown> }, limits: Record<string, number>, laid: () => void }} parts
 *   `bar` the edit bar (its list goes in [name="add"]), `toggle` the Edit desk key, `limits` the engine's (engineLimits),
 *   `laid` called once the sockets stand (the desk's arrangement counts them).
 * @returns {{ editing: () => boolean, edit: (on: boolean) => void, sockets: () => number, flush: () => void }}
 */
export function editDesk({ rig, desk, bar, toggle, store, limits, laid }) {
  const list = /** @type {HTMLElement} */ (bar.querySelector('[name="add"]'));
  const free = () => /** @type {{ level?: number } | undefined} */ (rig.setup)?.level === 0;
  const editing = () => desk.hasAttribute("data-dj-edit");

  /** Puts a new module on the desk: the setup with it is loaded; its power switch takes the focus. @param {string} type @param {string} [deck] */
  const add = (type, deck) => {
    const next = addModule(rig.current(), type, { deck });
    if (!next) return;
    const id = /** @type {any} */ (next.modules.find((m) => !rig.get(m.id) && m.type === type)).id;
    rig.load(next);
    const name = itemWords({ type, id, deck, n: rig.get(id)?.n ?? 1, ok: true, why: null }, labelOf(type)).name;
    announce(`${name} added`);
    requestAnimationFrame(() => /** @type {HTMLElement | null} */ (desk.querySelector(`${at(id)} .dj-power`))?.focus());
  };

  /** The Add list, the empty sockets and the edit bar, from what the desk can take now. */
  const render = () => {
    const on = free() && editing();
    bar.hidden = !on;
    toggle.hidden = !free();
    for (const s of desk.querySelectorAll(".pd-socket")) s.remove();
    if (!on) return laid();
    const items = addable(rig.current(), limits);
    list.innerHTML = items
      .map((item) => {
        const { name, why } = itemWords(item, labelOf(item.type));
        const data = `data-type="${item.type}"${item.deck ? ` data-deck="${item.deck}"` : ""}`;
        return `<li><button type="button" class="pd-key" ${data}${item.ok ? "" : ` aria-disabled="true" aria-describedby="why-${item.id.replace(":", "-")}"`}>${name}</button>${item.ok ? "" : `<span class="pd-why" id="why-${item.id.replace(":", "-")}">${why}</span>`}</li>`;
      })
      .join("");
    // empty sockets: where a deck can go (by its letter), and at the end of the players' row
    for (const item of items.filter((i) => i.ok && i.type === "deck")) {
      desk.insertAdjacentHTML("beforeend", `<div class="pd-socket" data-deck="${item.deck}"><button type="button" class="pd-key" data-type="deck" data-deck="${item.deck}">Add deck ${item.deck}</button></div>`);
    }
    const players = items.filter((i) => i.ok && KINDS[i.type].group === "play");
    if (players.length) desk.querySelector(".pd-play")?.insertAdjacentHTML("beforeend", `<div class="pd-socket" data-group="play" style="order: 999">${players.map((i) => `<button type="button" class="pd-key" data-type="${i.type}">Add ${itemWords(i, labelOf(i.type)).name.toLowerCase()}</button>`).join("")}</div>`);
    laid();
  };

  // an Add key, in the list or in a socket; one this device does not hold says why
  const press = (/** @type {Event} */ e) => {
    const key = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest("button[data-type]"));
    if (!key) return;
    if (key.getAttribute("aria-disabled") === "true") return announce(`${key.textContent}: ${key.nextElementSibling?.textContent ?? ""}`);
    add(/** @type {string} */ (key.dataset.type), key.dataset.deck);
  };
  bar.addEventListener("click", press);
  desk.addEventListener("click", (e) => /** @type {HTMLElement} */ (e.target).closest(".pd-socket") && press(e));

  /**
   * A grip's move: past a neighbour of its group (the sound does not change); said in words either way. The key that
   * moved it (the grip, or its key Move back or Move on) keeps the focus.
   * @param {string} id @param {number} by @param {string} [key] "move" for a move key
   */
  const move = (id, by, key) => {
    const state = rig.get(id);
    const name = state ? itemWords({ type: state.type, id, n: state.n, ok: true, why: null }, labelOf(state.type)).name : id;
    const next = moveModule(rig.current(), id, by);
    if (!next) return announce(`${name} stays where it is: ${KINDS[state?.type ?? ""]?.group === "deck" || KINDS[state?.type ?? ""]?.group === "strip" ? "decks and their strips stand by their letter" : "it stands in the order the sound flows"}`);
    rig.load(next);
    /** @type {HTMLElement | null} */ (desk.querySelector(`${at(id)} ${key === "move" ? `.dj-move[data-by="${by}"]` : ".dj-grip"}`))?.focus(); // moved in the page, it was built again
    announce(`${name} moved ${by < 0 ? "back" : "on"}`);
  };
  desk.addEventListener("dj-move", (e) => {
    const id = /** @type {HTMLElement} */ (e.target).closest("[module]")?.getAttribute("module");
    const { by, key } = /** @type {CustomEvent} */ (e).detail;
    if (id) move(id, by, key);
  });

  // A Remove key (the module's own takes it out, after this): where the engine could not hold the change it stays, and
  // the page says why; else the focus goes on to the grip of the module that follows it on the desk (else the one before,
  // else Add a module), and the page says where.
  desk.addEventListener(
    "click",
    (e) => {
      const el = /** @type {any} */ (/** @type {HTMLElement} */ (e.target).closest(".dj-remove")?.closest("[module]"));
      const id = el?.getAttribute("module");
      if (!id) return;
      const verdict = removable(rig.current(), id, limits);
      if (!verdict.ok) {
        e.stopPropagation();
        announce(removeWords(verdict, el.label ?? id));
        return;
      }
      const stays = new Set(removeModule(rig.current(), id)?.modules.map((m) => m.id));
      const all = /** @type {any[]} */ ([...desk.querySelectorAll("[module]")]);
      const here = all.indexOf(el);
      const next = [...all.slice(here + 1), ...all.slice(0, here).reverse()].find((x) => stays.has(x.getAttribute("module")));
      const name = el.label ?? id;
      requestAnimationFrame(() => {
        // its grip, else (a module that stands where its kind puts it) its Remove key, else its power switch
        const keyOf = (/** @type {string} */ m) => ["dj-grip", "dj-remove", "dj-power"].map((k) => /** @type {HTMLElement | null} */ (desk.querySelector(`${at(m)} > .dj-m-head .${k}`))).find(Boolean) ?? null;
        const to = next ? keyOf(next.getAttribute("module")) : null;
        const target = to ?? /** @type {HTMLElement} */ (bar.querySelector(".pd-add summary"));
        target?.focus();
        announce(`${name} removed. The focus is on ${to ? next.label : "Add a module"}.`);
      });
    },
    { capture: true },
  );
  // a drag of a grip onto a neighbour of its group: it moves past each one on the way
  desk.addEventListener("pointerdown", (e) => {
    const grip = /** @type {HTMLElement} */ (e.target).closest(".dj-grip");
    const module = grip?.closest("[module]");
    if (!grip || !module) return;
    e.preventDefault();
    grip.setPointerCapture?.(e.pointerId);
    grip.addEventListener(
      "pointerup",
      (/** @type {PointerEvent} */ up) => {
        const over = document.elementFromPoint(up.clientX, up.clientY)?.closest("[module]");
        if (!over || over === module || over.parentElement !== module.parentElement) return;
        const id = /** @type {string} */ (module.getAttribute("module"));
        const place = () => rig.current().modules.findIndex((m) => m.id === id);
        const target = rig.current().modules.findIndex((m) => m.id === over.getAttribute("module"));
        const by = Math.sign(target - place());
        for (let k = 0; k < 16 && by && Math.sign(target - place()) === by; k += 1) {
          const next = moveModule(rig.current(), id, by);
          if (!next) break;
          rig.load(next);
        }
        announce(`${itemWords({ type: rig.get(id)?.type ?? "", id, n: rig.get(id)?.n ?? 1, ok: true, why: null }, labelOf(rig.get(id)?.type ?? "")).name} moved`);
      },
      { once: true },
    );
  });

  // the free desk is kept on the device half a second after its last change (a module, a power switch, a control);
  // a change still waiting is kept at once when the page leaves the free desk (flush, before the next desk loads), and
  // only the free desk is ever written under its key
  let keeping = 0;
  const save = () => {
    clearTimeout(keeping);
    keeping = 0;
    // once kept, what the page put aside as it went (leave) is older than the kept desk: it goes
    if (free()) store.put("settings", FREE_KEY, toSaved(rig)).then(() => takeLeft(), (err) => console.warn("Patchdeck: the free desk was not kept:", err));
  };
  const keep = () => {
    if (!free()) return;
    clearTimeout(keeping);
    keeping = /** @type {any} */ (setTimeout(save, 500));
  };
  const flush = () => keeping && save();
  // a change still waiting is kept as the page goes (hidden, or closed and reloaded, Update among them): put aside at once
  // in the device's small storage, which writes as it is called (a page that is going cannot finish a write to IndexedDB),
  // and written to IndexedDB too, which a page put away but not closed finishes; the next page takes it (keepLeftDesk)
  const leave = () => {
    if (!keeping) return;
    keepLeft(JSON.stringify(toSaved(rig)));
    save();
  };
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leave());
  addEventListener("pagehide", leave);
  rig.addEventListener("change", () => {
    render();
    keep();
  });
  rig.addEventListener("set", keep);

  const edit = (/** @type {boolean} */ on) => {
    desk.toggleAttribute("data-dj-edit", on && free());
    // the move keys are edit mode's
    if (!editing()) for (const el of desk.querySelectorAll("[data-moving]")) {
      el.removeAttribute("data-moving");
      el.querySelector(".dj-grip")?.setAttribute("aria-expanded", "false");
    }
    toggle.pressed = editing();
    render();
    if (free()) announce(editing() ? "Edit mode: add a module, move one by its grip, switch one off or remove it. The music plays on." : "Edit mode off");
  };
  toggle.addEventListener("click", () => edit(!editing()));
  return { editing, edit, sockets: () => desk.querySelectorAll(".pd-socket[data-deck]").length, flush };
}
