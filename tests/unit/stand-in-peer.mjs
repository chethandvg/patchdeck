// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Stand-ins for two browsers' RTCPeerConnections, as far as src/link/peer.js uses them (Node has none): the lessons' link of
// two devices in one page (src/lessons/near-link.js), whose channel here may lose what is not sent again, with networks that let
// nothing through, and cut(), which breaks a link as a lost network does. No sound: Node has no streams.
import { End, Net as Near } from '../../src/lessons/near-link.js';

export class Net extends Near {
  /** @param {{ delay?: [number, number], loss?: number, blocked?: boolean }} [o] Delay in ms (least, most); `blocked`: no way leads from one device to another. */
  constructor({ delay, loss = 0, blocked = false } = {}) {
    super({ delay });
    Object.assign(this, { loss, blocked });
  }
  loses() {
    return Math.random() < this.loss;
  }
  get through() {
    return !this.blocked;
  }
  brings() {}
  connect = () => new Connection(this);
}

class Connection extends End {
  /** The network between the two goes, and neither is told but by its own state. */
  cut() {
    for (const c of [this, this.other]) {
      if (!c || c.connectionState === 'closed') continue;
      c.connectionState = 'failed';
      for (const ch of c.channels) ch.readyState = 'closed';
      c.onconnectionstatechange?.();
    }
  }
}
