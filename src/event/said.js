// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the host's screen of an event says of a guest, and what it offers to hand over: plain functions, with no page.

import { PLAYABLE, unasked } from "../link/roles.js";
import { moduleWords } from "../names.js";
import { STRIP_KINDS } from "../rig.js";
import { list, t } from "../text.js";

/** @typedef {import("./event.js").GuestInfo} GuestInfo */
/** @typedef {import("../text.js").TextKey} TextKey */

/** The minutes a module can be handed over for, and the one offered first; 0: until it is taken back. */
export const HAND_MINUTES = Object.freeze([0, 2, 5, 10, 30]);
export const FIRST_MINUTES = 5;
/**
 * What a guest's delay means for a hand, by the longest way there and back (ms) each word is for. A choice, not measured on
 * players: 40 ms there and back is about 20 ms for a hit on its way to the host, as long as sound takes to cross 7 m of a room.
 * @type {readonly (readonly [number, TextKey])[]}
 */
const DELAYS = Object.freeze([[40, "event.delay.short"], [120, "event.delay.some"], [Infinity, "event.delay.long"]]);

/** A guest's delay in words. @param {number | null} trip The way there and back, ms. */
export const delaySaid = (trip) => (trip === null ? t("event.delay.none") : t(/** @type {[number, TextKey]} */ (DELAYS.find(([most]) => trip <= most))[1], { ms: Math.round(trip) }));

/**
 * What can be handed over on a desk now, each [its modules' ids, its name]: every module a guest may work (roles.js, PLAYABLE), and
 * before a deck the deck with its whole channel strip. To a guest of role `role`: a co-host works all but the master anyway, so
 * only that can be handed to one.
 * @param {import("../rig.js").Rig} rig @param {string} [role] @returns {[string, string][]}
 */
export function handable(rig, role = "play") {
  const all = [...rig.modules.values()].filter((m) => Object.hasOwn(PLAYABLE, m.type) && !unasked(role, m.type));
  return all.flatMap((m) => {
    const strip = m.type === "deck" ? all.filter((s) => STRIP_KINDS.includes(s.type) && s.spec.deck === m.spec.deck) : [];
    return /** @type {[string, string][]} */ ([...(strip.length ? [[[m, ...strip].map((s) => s.id).join(" "), t("event.strip", { deck: String(m.spec.deck) })]] : []), [m.id, moduleWords(m.id)]]);
  });
}

/**
 * What a guest has, each { ids, name, until }: a deck and its whole channel strip as one where they were handed over together, so
 * they are taken back together too.
 * @param {import("../rig.js").Rig} rig @param {GuestInfo["modules"]} modules @returns {{ ids: string, name: string, until: number | null }[]}
 */
export function holdings(rig, modules) {
  const left = new Map(modules.map((m) => [m.id, m.until]));
  const strips = handable(rig).filter(([ids]) => ids.includes(" "));
  return modules.flatMap(({ id, until }) => {
    // handed over in one go: both without an end, or their ends within a second
    const alike = (/** @type {string} */ x) => left.has(x) && Math.abs((left.get(x) ?? -1e9) - (until ?? -1e9)) < 1000;
    if (!left.has(id)) return [];
    const [ids, name] = strips.find(([all]) => all.startsWith(`${id} `) && all.split(" ").every(alike)) ?? [id, moduleWords(id)];
    for (const x of ids.split(" ")) left.delete(x);
    return [{ ids, name, until }];
  });
}

/** What a guest does here, in words. @param {GuestInfo} g @param {import("../rig.js").Rig} rig */
export function roleSaid(g, rig) {
  const has = list(holdings(rig, g.modules).map((h) => h.name));
  if (g.role === "cohost") return t("event.does.cohost");
  if (g.role === "listen") return t("event.does.listen");
  return has ? t("event.does.play", { modules: has }) : t("event.does.nothing");
}
