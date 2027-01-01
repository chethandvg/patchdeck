// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What a person reads of an event, apart from the code that runs one: a page may show it before any of that is loaded (what the
// servers of others learn stands beside the key that starts an event). index.js gives these too.

import { words } from "../text.js";

/** The most characters of a person's name, and of an event's (message.js holds both sides to them). */
export const MOST_NAME = 40;
export const MOST_EVENT = 80;

/** Why a guest is not in, or is no more (guest.why). Those of "finding" go on trying. */
export const WHY_WORDS = words({
  invite: "link.why.invite",
  offline: "link.why.offline",
  nohost: "link.why.nohost",
  clock: "link.why.clock",
  refused: "link.why.refused",
  noway: "link.why.noway",
  noroute: "link.why.noroute",
  full: "link.why.full",
  closed: "link.why.closed",
  lost: "link.why.lost",
  removed: "link.why.removed",
  flood: "link.why.flood",
  ended: "link.why.ended",
  bye: "link.why.bye",
  elsewhere: "link.why.elsewhere",
});

/** Why what a guest's hand did was not taken ("refused", why). What only a broken or a foreign program sends has the words of `form`. */
export const REFUSED_WORDS = words({
  waiting: "link.no.waiting",
  muted: "link.no.muted",
  role: "link.no.role",
  module: "link.no.module",
  deck: "link.no.deck",
  over: "link.no.over",
  later: "link.no.later",
  taken: "link.no.taken",
  late: "link.no.late",
  record: "link.no.record",
  many: "link.no.many",
  gone: "link.no.gone",
  speaker: "link.no.speaker",
  version: "link.no.version",
  form: "link.no.form",
});

/** What the servers of others learn while somebody joins, for the page that asks to join or to host. */
export const LEARNS = words({ relays: "link.learns.relays", stun: "link.learns.stun", host: "link.learns.host" });
