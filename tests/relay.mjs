// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A relay for the tests, on this machine alone: a WebSocket server (RFC 6455, as much as a relay's texts need) that speaks
// NIP-01 as the public relays do for an ephemeral event: it passes one on to whoever listens for it now, keeps none, and
// answers each with OK. It writes down every text it gets and sends (`log`), so a test can look at what a relay sees.
//   relay({ port, refuse })   resolves with { url, log, shut(words), close() }; `refuse`: the words it turns every event away
//                             with; shut: it ends every subscription, with these words, and leaves the connections open
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** A text as one frame of the server's. */
function frame(text, opcode = 1) {
  const body = Buffer.from(text);
  const head = body.length < 126 ? Buffer.from([0x80 | opcode, body.length]) : body.length < 65536 ? Buffer.from([0x80 | opcode, 126, body.length >> 8, body.length & 255]) : Buffer.alloc(10);
  if (body.length >= 65536) {
    head[0] = 0x80 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(body.length), 2);
  }
  return Buffer.concat([head, body]);
}

/** Reads the browser's frames (masked, perhaps in parts) from a socket: `take(text)` for each whole text. */
function reader(socket, take) {
  let had = Buffer.alloc(0);
  let parts = [];
  return (bytes) => {
    had = Buffer.concat([had, bytes]);
    for (;;) {
      if (had.length < 2) return;
      const [fin, opcode] = [had[0] & 0x80, had[0] & 15];
      let [size, at] = [had[1] & 127, 2];
      if (size === 126) [size, at] = had.length < 4 ? [Infinity, 4] : [had.readUInt16BE(2), 4];
      else if (size === 127) [size, at] = had.length < 10 ? [Infinity, 10] : [Number(had.readBigUInt64BE(2)), 10];
      if (had.length < at + 4 + size) return;
      const mask = had.subarray(at, at + 4);
      const body = Buffer.from(had.subarray(at + 4, at + 4 + size));
      for (let i = 0; i < body.length; i += 1) body[i] ^= mask[i & 3];
      had = had.subarray(at + 4 + size);
      if (opcode === 8) return void socket.end(frame('', 8));
      if (opcode === 9) socket.write(frame(body, 10));
      if (opcode > 7) continue;
      parts.push(body);
      if (fin) {
        const text = Buffer.concat(parts).toString();
        parts = [];
        take(text);
      }
    }
  };
}

const fits = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f['#x'] || e.tags.some(([k, v]) => k === 'x' && f['#x'].includes(v)));

/** @param {{ port?: number, refuse?: string }} [o] */
export function relay({ port = 0, refuse = '' } = {}) {
  /** @type {Map<import('node:stream').Duplex, Map<string, object[]>>} */
  const sockets = new Map();
  const log = [];
  const server = createServer((_req, res) => res.writeHead(426).end());
  server.on('upgrade', (req, socket) => {
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64')}\r\n\r\n`);
    const subs = new Map();
    sockets.set(socket, subs);
    const say = (to, m) => {
      const text = JSON.stringify(m);
      log.push(text);
      if (!to.destroyed) to.write(frame(text));
    };
    socket.on('data', reader(socket, (text) => {
      log.push(text);
      const m = JSON.parse(text);
      if (m[0] === 'REQ') {
        subs.set(m[1], m.slice(2));
        say(socket, ['EOSE', m[1]]);
      } else if (m[0] === 'CLOSE') subs.delete(m[1]);
      else if (m[0] === 'EVENT') {
        const e = m[1];
        if (refuse) return say(socket, ['OK', e.id, false, refuse]);
        let heard = 0;
        for (const [to, asked] of sockets) for (const [name, filters] of asked) if (filters.some((f) => fits(f, e))) (say(to, ['EVENT', name, e]), (heard += 1));
        say(socket, heard ? ['OK', e.id, true, ''] : ['OK', e.id, false, 'mute: no one was listening']);
      }
    }));
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => sockets.delete(socket));
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok({
      url: `ws://127.0.0.1:${server.address().port}`,
      log,
      /** How many are connected now. */
      get open() {
        return sockets.size;
      },
      shut: (words) => {
        for (const [socket, subs] of sockets) for (const name of subs.keys()) (subs.delete(name), socket.write(frame(JSON.stringify(['CLOSED', name, words]))));
      },
      close: () => {
        for (const s of sockets.keys()) s.destroy();
        server.close();
      },
    }));
  });
}
