// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// What the host's part and a guest's (speaker-host.js, speaker-guest.js) say alike of "every phone a speaker".

import { num, t, words } from "../text.js";

/** Why a device is not in time, or plays nothing, in the words of the host's list and of the device itself. */
export const SPEAKER_WHY = words({
  clock: "speaker.why.clock",
  output: "speaker.why.output",
  bluetooth: "speaker.why.bluetooth",
  changed: "speaker.why.changed",
  down: "speaker.why.down",
  off: "speaker.why.off",
  tap: "speaker.why.tap",
  stopped: "speaker.why.stopped",
  unchecked: "speaker.why.unchecked",
  long: "speaker.why.long",
  large: "speaker.why.large",
  bytes: "speaker.why.bytes",
  engine: "speaker.why.engine",
  full: "speaker.why.full",
  gone: "speaker.why.gone",
});
/** Why the host cannot hand a sound on. */
export const PICKED = words({ long: "speaker.pick.long", large: "speaker.large", engine: "speaker.why.engine" });

/** A time off, in milliseconds with one digit under ten. @param {number} v */
export const sayOff = (v) => t("unit.ms", { v: num(v, { digits: Math.abs(v) < 10 ? 1 : 0 }) });
