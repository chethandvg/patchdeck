// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The rule of the tab input (kind "tab"): the sound of another tab is never recorded and never sent on. It is decided here, in
// one function, and everyone who would take a sound asks it:
//   record     the recorder (recorder.js, can)
//   mix        the host's mix to a guest (link/host.js)
//   speakers   every phone a speaker (event/speakers.js)
//   loop       the looper's Record and Overdub (kinds.js)
//   own        a pad's own sound from the microphone, which would hear the tab through the speakers (own-take.js)
// tabRule(rig, who) says why `who` may not begin now, "" when it may: a tab input is open, or being opened, or one was and the
// desk's effects still give back the last of its sound (inputs.js, rings). tabRule(rig) says why
// a tab input may not open now, "" when it may (inputs.js asks): one of them runs, and it opens once that has ended. So the two
// never run together, whichever came first.

import { both, t, words } from "./text.js";

/** Each who would take the desk's sound: whether it does now. @type {Readonly<Record<"record" | "mix" | "speakers" | "loop" | "own", (rig: any) => boolean>>} */
const TAKES = Object.freeze({
  record: (rig) => !!rig.recorder && (rig.recorder.state.recording || rig.recorder.state.busy),
  mix: (rig) => !!rig.event?.host?.mix,
  speakers: (rig) => !!rig.event?.host?.speakers?.open,
  loop: (rig) => [...rig.modules.values()].some((m) => m.type === "looper" && m.layers?.some((/** @type {{ state: string }} */ l) => l.state !== "heard")),
  own: (rig) => !!rig.own?.taking,
});
/** Why each may not begin while a tab input is open. */
const HELD = words({ record: "tab.no.record", mix: "tab.no.mix", speakers: "tab.no.speakers", loop: "tab.no.loop", own: "tab.no.own" });
/** What each is doing, for a tab input that has to wait for it. */
const NOW = words({ record: "tab.waits.record", mix: "tab.waits.mix", speakers: "tab.waits.speakers", loop: "tab.waits.loop", own: "tab.waits.own" });

/**
 * Why `who` may not begin now, or with no `who` why a tab input may not open now; "" when it may (see the top).
 * @param {import("./rig.js").Rig} rig @param {keyof typeof TAKES} [who]
 */
export function tabRule(rig, who) {
  if (who) {
    if ([...rig.modules.values()].some((m) => m.type === "tab" && /** @type {any} */ (m).live.state !== "closed")) return HELD[who];
    return /** @type {any} */ (rig).inputs?.rings ? t("tab.rings") : "";
  }
  const now = /** @type {(keyof typeof TAKES)[]} */ (Object.keys(TAKES)).filter((k) => TAKES[k](rig));
  return now.length ? t("tab.waits", { what: both(now.map((k) => NOW[k])) }) : "";
}
