// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A link between two devices of an event that are both this page (stand-in.js): what link/peer.js uses of an
// RTCPeerConnection, with no network under it, so a lesson about events works offline, asks no server and never waits for a
// way through. Two ends of one Net find each other by the numbers in their descriptions; the ordered channel delivers all of
// it in order, the other in any order. The tests' links (tests/unit/stand-in-peer.mjs) are these, with losses and cuts.

/** Sound as a description offers it: what peer.js looks for. */
const RTP = "m=audio 9 UDP/TLS/RTP/SAVPF 111 0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\na=rtpmap:0 PCMU/8000\r\n";

export class Net {
  /** @type {Map<number, End>} */
  all = new Map();
  count = 0;
  /** @param {{ delay?: readonly [number, number] }} [o] How long a message takes, in ms (least, most). */
  constructor({ delay = [1, 4] } = {}) {
    this.delay = delay;
  }
  wait() {
    return this.delay[0] + Math.random() * (this.delay[1] - this.delay[0]);
  }
  /** Whether a message of the channel that never sends again is lost. */
  loses() {
    return false;
  }
  /** Whether a way leads from one end to the other. */
  get through() {
    return true;
  }
  /** The mix that one end sends arrives at the other. @param {End} end @param {MediaStreamTrack | null} track */
  brings(end, track) {
    if (track) end.ontrack?.({ track, streams: [] });
  }
  /** @returns {End} */
  connect = () => new End(this);
}

class Channel {
  readyState = "connecting";
  bufferedAmount = 0;
  /** @type {((e: { data: any }) => void) | undefined} */
  onmessage;
  /** @type {(() => void) | undefined} */
  onopen;
  /** @type {(() => void) | undefined} */
  onclose;
  #next = 0;
  /** @type {(() => void)[]} */
  #queue = [];

  /** @param {End} end @param {{ ordered?: boolean }} options */
  constructor(end, { ordered = true }) {
    this.end = end;
    this.ordered = ordered;
  }

  /** @param {any} data */
  send(data) {
    if (this.readyState !== "open") throw new Error("InvalidStateError");
    const { net, other } = this.end;
    if (!this.ordered && net.loses()) return;
    const to = other?.channels.find((c) => c.ordered === this.ordered);
    const at = performance.now() + net.wait();
    this.#next = this.ordered ? Math.max(this.#next, at) : at;
    const body = typeof data === "string" ? data : data.slice().buffer;
    const deliver = () => {
      if (to?.readyState === "open") to.onmessage?.({ data: body });
    };
    if (this.ordered) this.#queue.push(deliver);
    setTimeout(() => (this.ordered ? this.#queue.shift() : deliver)?.(), this.#next - performance.now());
  }
}

export class End {
  connectionState = "new";
  iceGatheringState = "new";
  /** @type {Channel[]} */
  channels = [];
  /** @type {End | null} */
  other = null;
  /** @type {any} */
  audio = null;
  /** @type {{ type: string, sdp: string } | null} */
  localDescription = null;
  remote = "";
  /** @type {(() => void) | undefined} */
  onconnectionstatechange;
  /** @type {((e: { track: MediaStreamTrack, streams: MediaStream[] }) => void) | undefined} */
  ontrack;

  /** @param {Net} net */
  constructor(net) {
    this.net = net;
    this.id = net.count += 1;
    net.all.set(this.id, this);
  }

  /** @param {string} _name @param {{ ordered?: boolean }} options */
  createDataChannel(_name, options) {
    const c = new Channel(this, options);
    this.channels.push(c);
    return c;
  }
  addTransceiver() {
    return (this.audio = { direction: "recvonly", receiver: { track: { kind: "audio" } }, sender: this.#sender() });
  }
  getTransceivers() {
    return this.audio ? [this.audio] : [];
  }
  /** The addresses told after the exchange (peer.js, NOBODY): there is nothing to try here. @type {{ candidate?: string }[]} */
  told = [];
  /** @param {{ candidate?: string }} candidate */
  async addIceCandidate(candidate) {
    this.told.push(candidate);
  }
  #sender() {
    const sent = { track: /** @type {MediaStreamTrack | null} */ (null), encodings: [{}] };
    return {
      sent,
      replaceTrack: async (/** @type {MediaStreamTrack | null} */ track) => {
        sent.track = track;
        if (this.other) this.net.brings(this.other, track);
      },
      getParameters: () => ({ encodings: [{ ...sent.encodings[0] }] }),
      setParameters: async (/** @type {any} */ p) => void (sent.encodings = p.encodings),
      get track() {
        return sent.track;
      },
    };
  }

  /** @param {string} type */
  #describe(type) {
    return { type, sdp: `v=0\r\no=- ${this.id} 2 IN IP4 127.0.0.1\r\n${RTP}` };
  }
  async createOffer() {
    return this.#describe("offer");
  }
  async createAnswer() {
    return this.#describe("answer");
  }
  /** @param {{ type: string, sdp: string }} d */
  async setLocalDescription(d) {
    this.localDescription = d;
    this.iceGatheringState = "complete";
    if (d.type === "answer") this.#meet();
  }
  /** @param {{ type: string, sdp: string }} d */
  async setRemoteDescription({ type, sdp }) {
    const other = this.net.all.get(Number(/^o=- (\d+) /m.exec(sdp)?.[1]));
    if (!other) throw new Error("InvalidAccessError");
    this.remote = sdp;
    this.other = other;
    if (type === "offer") this.addTransceiver();
    else this.#meet();
  }

  /** Both have both descriptions: the link opens. */
  #meet() {
    const o = this.other;
    if (!this.net.through || o?.other !== this) return;
    setTimeout(() => {
      if (this.connectionState === "closed" || o.connectionState === "closed") return;
      for (const end of [this, o]) {
        end.connectionState = "connected";
        for (const c of end.channels) c.readyState = "open";
      }
      for (const end of [this, o]) {
        end.onconnectionstatechange?.();
        for (const c of end.channels) c.onopen?.();
      }
    }, this.net.wait());
  }

  close() {
    if (this.connectionState === "closed") return;
    this.connectionState = "closed";
    for (const c of this.channels) c.readyState = "closed";
    this.net.all.delete(this.id);
    const o = this.other;
    if (o?.connectionState !== "connected") return;
    setTimeout(() => {
      for (const c of o.channels) {
        if (c.readyState !== "open") continue;
        c.readyState = "closed";
        c.onclose?.();
      }
    }, this.net.wait());
  }
}
