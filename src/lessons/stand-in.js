// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The other device of a lesson about events: the real guest, or the real host, of src/link/, made in the practice desk's own page
// and linked to it without a network (near-link.js). So the person sees the event as it is with a friend, no server is asked, and
// nobody else is needed. `p`: the practice page's hooks (main.js), or a test's own; `signal` ends it.
//   practiceGuest(p, signal, o)        comes to the door each time an event has begun, and again after it was turned away; once
//                                      it is handed the pads it plays them, on the beat; it takes part as a speaker as soon as
//                                      the host asks for phones, but silently: there is one loudspeaker here. `o.inside`: the
//                                      event begins by itself and lets it in; `o.doc`: the practice page's document
//   practiceHost(p, signal)            for a page that is a guest's (it was opened with NOWHERE): runs an event on the page's own
//                                      desk, answers this page's guest when it asks, and lets it pick

import { Net } from "./near-link.js";
import { t } from "./text.js";

/** An invite that is whole and leads to nobody (its version, then zeros): it opens the guest's page, and the practice host then gives that page its own. */
export const NOWHERE = `#event.b.AQ${"A".repeat(64)}`;
/** The guest comes this long after the event began or it was sent out (ms): long enough to see what stands there meanwhile. */
const COMES_MS = 1500;
/** It picks its part this long after it came (ms), and which. */
const PICKS_MS = 2600;
const PICKED = "pads";
/** How often either looks what is to be done (ms). */
const ROUND_MS = 200;
/** The guest hits the clap on every second beat, and lets go of it this much later (ms). */
const PAD = 3;
const EVERY = 2;
const UP_MS = 100;

/** The part of a guest's page that makes it a speaker (event/parts.js). */
const SPEAKER = "pd-speaker";

const now = () => performance.now();

/** Calls `round` until `signal` ends it; what it throws is said once and ends nothing. @param {() => unknown} round @param {AbortSignal} signal */
function rounds(round, signal) {
  const timer = setInterval(async () => {
    try {
      await round();
    } catch (err) {
      if (!signal.aborted) console.warn("Patchdeck: the practice event:", err);
    }
  }, ROUND_MS);
  signal.addEventListener("abort", () => clearInterval(timer));
}

/** The two find each other as they do without internet, by the texts of their QR codes. @param {any} guest @param {any} host */
async function meet(guest, host) {
  /** @type {any} */
  let answer;
  for (const text of await guest.showCodes()) answer = await host.takeCode(text);
  for (const text of answer.codes) await guest.takeCode(text);
}

/** @param {any} p @param {AbortSignal} signal @param {{ inside?: boolean, doc?: Document | null }} [o] */
export async function practiceGuest(p, signal, { inside = false, doc = null } = {}) {
  const net = new Net();
  const { event } = p;
  Object.assign(event, { alone: true, over: { connect: net.connect } });
  /** @type {any} */
  let guest = null;
  let since = now();
  let last = -Infinity; // the beat of its latest hit
  let picked = false;

  const come = async () => {
    const { Guest } = await p.link();
    const { host } = event;
    guest = new Guest({ link: await host.showCode(), name: t("lesson.event.guest"), row: p.row, relays: [], connect: net.connect, packs: p.caps.compress && p.caps.decompress, store: null });
    if (doc) speaker(p, doc, guest, signal);
    await meet(guest, host);
  };
  /** The pads are in its hands: it plays along. */
  const play = () => {
    const { role, modules, muted } = guest.you;
    const beat = guest.hitBeat(EVERY);
    if (role === "listen" || muted || !modules.some((/** @type {{ id: string }} */ m) => m.id === "pads") || beat === null || beat <= last) return;
    last = beat;
    guest.act("pads", "press", PAD, EVERY);
    const hand = guest;
    setTimeout(() => hand.act("pads", "lift", PAD), Math.max(0, hand.timeOf(beat) - hand.clock.now()) + UP_MS); // by its own page's clock
  };

  /** @type {Promise<unknown> | null} */
  let coming = null;
  rounds(() => {
    if (coming) return;
    if (!event.on || !guest || guest.state === "ended") {
      if (guest || !event.on) since = now();
      guest = null;
      picked = false;
      if (event.on && now() - since > (inside ? 0 : COMES_MS)) return (coming = come().finally(() => (coming = null)));
      return;
    }
    if (guest.state === "in") {
      if (!picked && guest.parts.length && now() - since > PICKS_MS) picked = guest.take(PICKED);
      return play();
    }
    if (inside && guest.state === "waiting") for (const g of event.host.guests) if (g.state === "waiting") event.host.letIn(g.id);
  }, signal);
  if (inside) await event.start({ event: t("lesson.event.title"), name: t("lesson.event.you") });
}

/** The guest's own part of "every phone a speaker", the element a guest's page has, out of sight and with its level at nothing. @param {any} p @param {Document} doc @param {any} guest @param {AbortSignal} signal */
function speaker(p, doc, guest, signal) {
  /** @type {any} */
  let el = null;
  const end = () => {
    el?.unmount();
    el?.remove();
    el = null;
  };
  guest.addEventListener("change", async () => {
    if (guest.state === "ended") return end();
    if (guest.state !== "in" || el) return;
    el = doc.createElement(SPEAKER);
    el.hidden = true;
    await (await p.parts()).GUEST_PARTS.find((/** @type {{ tag: string }} */ x) => x.tag === SPEAKER).load();
    if (!el || signal.aborted) return;
    doc.body.append(el);
    el.mount({ guest, rig: null, say: () => {} });
    el.parts.gain.set(0);
    const join = () => el?.speaker && el.speaker.offered && !el.speaker.on && el.parts.toggle.click();
    el.speaker.addEventListener("change", join);
    join();
  });
}

/** What the practice friend lets the person pick. */
const OFFERED = Object.freeze(["pads", "instrument"]);

/** @param {any} p @param {AbortSignal} signal */
export async function practiceHost(p, signal) {
  const net = new Net();
  const { Host } = await p.link();
  const host = new Host({ rig: p.rig, row: p.row, base: p.event.base, event: "", name: t("lesson.guest.host"), connect: net.connect, packs: p.caps.compress });
  host.picks = { offers: () => OFFERED.map((part) => ({ part, free: true, by: "" })), give: (/** @type {string} */ part) => (OFFERED.includes(part) ? part : "") };
  await host.start({ relays: false });
  p.guest.over = { link: await host.showCode(), relays: [], connect: net.connect, store: null };
  signal.addEventListener("abort", () => host.end());
  p.guest.begin();
  /** @type {any} */
  let met = null;
  let sounds = false;
  rounds(() => {
    if (!sounds && p.rig.sound) {
      sounds = true;
      host.soundOn(); // the friend may have asked for the sound before there was one
    }
    const { guest } = p.guest;
    if (guest?.ask && guest.state === "finding" && met !== guest) return meet((met = guest), host);
  }, signal);
}
