// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The ground of events (DJ build plan, section 10, M12): a host and guests who play from their own devices. No screen: the
// Event module (0.8) is the screen on top of it, and this is all it needs. The page fetches it when it is asked for
// (main.js: window.patchdeck.link(), an import()), so a desk without an event carries none of it.
//
// The host (host.js): the device that makes the sound and decides
//   const host = new Host({ rig, row, base, event: "Garden party", name: "Asha", packs: caps.compress });
//   await host.start();                 relays from now on; start({ relays: false }): by QR codes alone
//   host.link                           the invite: a link, and the text of its QR code (qr.js, qrOf)
//   host.guests, host.requests          read again at every "change"; host.nameless: links under the invite that gave no name yet
//   host.letIn(id, { role, modules }), setRole, hand(id, module, minutes), takeBack, mute, setRecord, remove, takeAllBack
//   host.settle(requestId)              a request was played, or with `true` leaves the list
//   host.takeRequests(on)               whether guests may ask for tracks at all (they may, from the start)
//   host.takeCode(text)                 a guest's QR codes, and then the codes to show it
//   host.share({ name, type, bytes, read })   a finished recording, for the guests who may take it
//   host.say(id, type, has), pour(id, source, from)   for a part of the event with messages of its own (src/event/speakers.js),
//                                   which come as "speaker" events
//   host.soundOn()                      the sound started after guests had asked for the mix
//   host.end()
// A guest (guest.js): a device that only sends what a hand does
//   const guest = new Guest({ link: location.href, name: "Ravi", row, packs: caps.compress && caps.decompress });   or { back: Guest.kept(), ... } after a reload
//   await guest.join();                 goes on until it is let in; guest.state and guest.why say how it stands
//   const rig = farRig(guest);          a rig with no sound for the host's desk (far-rig.js); the page steps it (drive)
//   mirror(guest, rig)                  from now on it shows the host's desk, and its controls work it (mirror.js)
//   guest.set, act, request, vote, listen, fetch, leave, say;  guest.showCodes, takeCode;  guest.delay, beat, timeOf, hitBeat
// Both tell of themselves by events (the top of each file). isInvite(href) tells an invite from a shared desk's link.
//
// What a person should read: WHY_WORDS (why a guest is not in), REFUSED_WORDS (why a hand's move was not taken) and LEARNS
// (what the servers that others run learn while somebody joins).

export { Host, RETURN_MS } from "./host.js";
export { Guest } from "./guest.js";
export { mirror } from "./mirror.js";
export { farRig } from "./far-rig.js";
export { inviteOf } from "./invite.js";
export { isInvite } from "../share.js";
export { PLAYABLE } from "./roles.js";
export { ROLES } from "./message.js";
export { FarClock, FarBeat, snapBeat } from "./clock.js";
export { LEARNS, REFUSED_WORDS, WHY_WORDS } from "./words.js";
