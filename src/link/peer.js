// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// One link between the host and a guest: one RTCPeerConnection (device.js makes it) with two data channels and room for the
// mix as sound, all agreed on in the one exchange of an offer (the guest's) and an answer (the host's), so nothing has to be
// agreed on again later.
//   desk   ordered, and each message sent until it arrives: roles, the desk, requests, a hand's last word
//   fast   in any order and never sent again: the clock's probes, controls while they move, levels
// The addresses a device can be reached at are gathered before the offer or the answer is given away whole, so it fits a QR
// code and needs no second word through a relay.

import { onlyOpus } from "../device.js";

/**
 * The one place the STUN servers are named. A STUN server tells a device which address the internet sees it at, so two devices
 * on different networks may find a way; on one Wi-Fi none is needed. Cloudflare's is public and free (its documentation, read
 * 22 Dec 2026). One, not several: each one learns the device's address. No TURN server (one that carries the traffic): where no
 * direct way exists the app says so.
 */
export const STUN = Object.freeze(["stun:stun.cloudflare.com:3478"]);
/** Addresses are waited for this long at most (ms): with no internet the STUN server's answer never comes. */
const GATHER_MS = 2500;
/** A link that is not heard from is lost after this long (ms): shorter gaps (a walk past a wall) mend by themselves. */
export const LOST_MS = 5000;
/** A link that is ended stays this long for its last words (ms). */
const LAST_MS = 300;
/**
 * A link answered by QR codes waits until a person has read them. Firefox gives one up 5 s after it has no address left to try,
 * which is at once where the network does not say whose a guest's hidden name (mDNS) is, as many a guest Wi-Fi; an address that
 * belongs to nobody (192.0.2.0/24, kept free for documents, RFC 5737) keeps it trying, for 11 s each (measured in Firefox, 31 Dec
 * 2026: a guest 55 s later is linked, without it none after 5 s). Chromium waits by itself, and loses nothing by it.
 */
const NOBODY = "192.0.2.1";
const NOBODY_MS = 8000;
/** What may wait to be sent (bytes): on the fast channel old news is dropped, on the other a link this far behind is given up; a recording's pieces wait while more than FILL is on its way, so the desk's words never stand long behind them. */
const FAST_MOST = 16384;
const DESK_MOST = 4194304;
const FILL = 131072;

/**
 * A description of sound with Opus asked to be stereo music: two channels, `bits` a second, no gaps in silence. The one who
 * will hear says so (RFC 7587, 6.1), so a guest's offer carries it and a host's answer repeats it.
 * @param {string} sdp @param {number} bits
 */
export function stereo(sdp, bits) {
  const type = /^a=rtpmap:(\d+) opus\/48000\/2\r?$/im.exec(sdp)?.[1];
  if (!type) return sdp;
  const want = { stereo: 1, "sprop-stereo": 1, maxaveragebitrate: bits, usedtx: 0, useinbandfec: 1 };
  const line = new RegExp(`^a=fmtp:${type} ([^\\r\\n]*)`, "m");
  const had = Object.fromEntries((line.exec(sdp)?.[1] ?? "").split(";").map((p) => p.trim().split("=")).filter(([k]) => k));
  const said = `a=fmtp:${type} ${Object.entries({ ...had, ...want }).map(([k, v]) => `${k}=${v}`).join(";")}`;
  return line.test(sdp) ? sdp.replace(line, () => said) : sdp.replace(new RegExp(`^(a=rtpmap:${type} [^\\r\\n]*)(\\r?\\n)`, "m"), (_all, map, end) => `${map}${end}${said}${end}`);
}

export class Peer {
  /**
   * @param {any} connection An RTCPeerConnection.
   * @param {{ bits: number, heard: (data: string | ArrayBuffer) => void, state: (state: "open" | "lost") => void, sound?: (stream: MediaStream) => void }} o
   *   `bits`: the mix's bit rate; `heard`: a message came; `state`: the link is open, or lost for good; `sound`: the mix arrives.
   */
  constructor(connection, { bits, heard, state, sound }) {
    this.connection = connection;
    this.bits = bits;
    this.tell = state;
    this.closed = false;
    this.opened = false;
    this.ending = false;
    /** @type {any} */
    this.timer = 0;
    /** @type {any} while a person reads codes (NOBODY) */
    this.waits = 0;
    /** @type {any} the host's sender of the mix */
    this.sender = null;
    const channel = (/** @type {string} */ name, /** @type {number} */ id, /** @type {object} */ more) => Object.assign(connection.createDataChannel(name, { negotiated: true, id, ...more }), {
      binaryType: "arraybuffer",
      onmessage: (/** @type {MessageEvent} */ e) => !this.closed && !this.ending && heard(e.data),
      onopen: () => this.#check(),
      onclose: () => this.#lost(),
    });
    this.desk = channel("desk", 0, { ordered: true });
    this.fast = channel("fast", 1, { ordered: false, maxRetransmits: 0 });
    connection.onconnectionstatechange = () => {
      clearTimeout(this.timer);
      const at = connection.connectionState;
      if (at === "failed" || at === "closed") this.#lost();
      else if (at === "disconnected") this.timer = setTimeout(() => this.#lost(), LOST_MS);
    };
    if (sound) connection.ontrack = (/** @type {RTCTrackEvent} */ { track, streams }) => sound(streams[0] ?? new MediaStream([track]));
  }

  #check() {
    if (this.closed || this.opened || this.desk.readyState !== "open" || this.fast.readyState !== "open") return;
    this.opened = true;
    clearInterval(this.waits);
    this.tell("open");
  }

  #lost() {
    if (this.closed) return;
    this.close();
    this.tell("lost");
  }

  /** Takes a description of ours, with the stereo words where the browser lets them in; what it does not let in the other side still reads. @param {{ type: string, sdp: string }} d */
  async #ours({ type, sdp }) {
    const c = this.connection;
    try {
      await c.setLocalDescription({ type, sdp: stereo(sdp, this.bits) });
    } catch {
      await c.setLocalDescription({ type, sdp });
    }
    if (c.iceGatheringState !== "complete") {
      await new Promise((done) => {
        const timer = setTimeout(done, GATHER_MS);
        c.onicegatheringstatechange = () => c.iceGatheringState === "complete" && (clearTimeout(timer), done(undefined));
      });
    }
    return stereo(c.localDescription.sdp, this.bits);
  }

  /** A guest's offer, whole: with room for the mix, which the host fills or not. */
  async offer() {
    onlyOpus(this.connection.addTransceiver("audio", { direction: "recvonly" }));
    return this.#ours(await this.connection.createOffer());
  }

  /** The host's answer to a guest's offer, whole; `read`: a person carries it over by its codes, so the link waits for that. @param {string} sdp @param {boolean} [read] */
  async answer(sdp, read = false) {
    const c = this.connection;
    await c.setRemoteDescription({ type: "offer", sdp });
    const room = c.getTransceivers().find((/** @type {any} */ x) => x.receiver?.track?.kind === "audio");
    if (room) {
      room.direction = "sendonly";
      this.sender = room.sender;
    }
    const answer = await this.#ours(await c.createAnswer());
    if (read && !this.closed && !this.opened) {
      let n = 0;
      const more = () => {
        n += 1;
        // each with a port of its own, or it would be one it has tried
        c.addIceCandidate({ candidate: [`candidate:${n}`, 1, "udp", n, NOBODY, 9000 + n, "typ", "host"].join(" "), sdpMLineIndex: 0 }).catch(() => {});
      };
      more();
      this.waits = setInterval(more, NOBODY_MS);
    }
    return answer;
  }

  /** The guest takes the host's answer. @param {string} sdp */
  accept(sdp) {
    return this.connection.setRemoteDescription({ type: "answer", sdp });
  }

  /** The host sends the mix (a track), or stops (null). Whether it could. @param {MediaStreamTrack | null} track */
  async play(track) {
    if (!this.sender) return false;
    try {
      await this.sender.replaceTrack(track);
      const p = track && this.sender.getParameters?.();
      if (p?.encodings?.length) {
        p.encodings[0].maxBitrate = this.bits;
        await this.sender.setParameters(p);
      }
      return true;
    } catch {
      return !!this.sender.track && !!track; // a browser that sets no bit rate here has it from the description
    }
  }

  /** Sends a message; on the fast channel one that would wait is dropped. @param {string | Uint8Array} data @param {boolean} [fast] */
  send(data, fast = false) {
    const c = fast ? this.fast : this.desk;
    if (this.closed || c.readyState !== "open") return false;
    if (c.bufferedAmount > (fast ? FAST_MOST : DESK_MOST)) {
      if (!fast) this.#lost();
      return false;
    }
    try {
      c.send(data);
      return true;
    } catch {
      return false;
    }
  }

  /** Resolves when there is room for more of a recording; false once the link is closed. */
  async room() {
    const c = this.desk;
    while (!this.closed && c.bufferedAmount > FILL) {
      c.bufferedAmountLowThreshold = FILL / 2;
      await new Promise((done) => {
        const timer = setTimeout(done, 250); // a link that closes meanwhile tells nobody
        c.onbufferedamountlow = () => (clearTimeout(timer), done(undefined));
      });
    }
    return !this.closed;
  }

  /** Ends the link after its last words had time to go; nothing the other side says is heard any more. */
  end() {
    this.ending = true;
    setTimeout(() => this.close(), LAST_MS);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    clearInterval(this.waits);
    this.connection.close();
  }
}
