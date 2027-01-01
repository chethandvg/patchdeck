// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Who plays what, when people play together: the parts a friend picks from on their own phone, and the same said by parts and not
// by modules. The host decides and keeps it (link/host.js); this only says it.
//   Picks             what can be picked now, each part with who plays it, and the module somebody gets for one: a part nobody
//                     else has, and where there is none but the desk can take one more of its kind, that one
//   partsHeld(g)      the parts a friend has; modulesOf(rig, part) the modules a part is made of (the songs: the decks, their
//                     strips and the slider, never the master)
//   badgesOf(event)   for the row of parts: who plays each, as a letter (frame.js, badges)

import { PLAYED_KINDS, partOf, partWords } from "../parts.js";
import { playable, unasked } from "../link/roles.js";
import { typeOf } from "../names.js";
import { list, t } from "../text.js";

/** @typedef {import("./event.js").GuestInfo} GuestInfo */

/** The letter a person goes by. @param {string} name */
export const letterOf = (name) => ([...name][0] ?? "?").toLocaleUpperCase();

/** The modules a part is made of, as far as somebody else may work them. @param {import("../rig.js").Rig} rig @param {string} part */
export const modulesOf = (rig, part) => [...rig.modules.values()].filter((m) => playable(m.type) && unasked("cohost", m.type) && partOf(m.id) === part).map((m) => m.id);

/** The parts a friend has. @param {GuestInfo} g */
export const partsHeld = (g) => (g.role === "play" ? [...new Set(g.modules.map((m) => partOf(m.id)))] : []);

/** What a friend does here, in words. @param {GuestInfo} g */
export function doesWords(g) {
  if (g.role === "cohost") return t("together.does.all");
  const parts = partsHeld(g);
  return parts.length ? list(parts.map(partWords)) : t("together.does.listen");
}

/** Who plays each part, for the keys of the row. @param {import("./event.js").PageEvent} event @returns {Map<string, { letter: string, name: string, id: string }[]>} */
export function badgesOf(event) {
  /** @type {Map<string, { letter: string, name: string, id: string }[]>} */
  const out = new Map();
  for (const g of event.host?.guests ?? []) for (const part of partsHeld(g)) out.set(part, [...(out.get(part) ?? []), { letter: letterOf(g.name), name: g.name, id: g.id }]);
  return out;
}

export class Picks {
  /** @param {{ rig: import("../rig.js").Rig, event: import("./event.js").PageEvent, can: (type: string) => boolean, add: (type: string) => string }} o `can`, `add`: one more of a kind on the desk (desk-sheet.js). */
  constructor({ rig, event, can, add }) {
    Object.assign(this, { rig, event, can, add });
    this.rig = rig;
    this.event = event;
    this.can = can;
    this.add = add;
  }

  /** The module of a kind that nobody but `but` has. @param {string} kind @param {string} [but] A guest's id. */
  #free(kind, but = "") {
    const held = this.event.holders();
    return [...this.rig.modules.values()].find((m) => m.type === kind && m.on && !(held.get(m.id) ?? []).some((g) => g.id !== but))?.id ?? "";
  }

  /** What a friend may pick now. */
  offers = () => {
    const held = this.event.holders();
    return PLAYED_KINDS.flatMap((part) => {
      const free = !!this.#free(part) || this.can(part);
      const by = [...held].filter(([id]) => typeOf(id) === part).flatMap(([, guests]) => guests.map((g) => g.name));
      return free || by.length ? [{ part, free, by: list([...new Set(by)]).slice(0, 200) }] : [];
    });
  };

  /** The module a friend gets for a part; "": none. @param {string} part @param {string} id */
  give = (part, id) => {
    if (!PLAYED_KINDS.includes(part)) return "";
    const free = this.#free(part, id);
    const waits = free && /** @type {any} */ (this.rig.setup)?.modules.find((/** @type {any} */ m) => m.id === free)?.tucked;
    return free && !waits ? free : this.add(part); // one that waits beside the desk comes onto it
  };
}

