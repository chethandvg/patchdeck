// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The ground of events (the part "link"; src/link/), Chromium and Firefox, on this machine alone: a relay of the tests' own
// (tests/relay.mjs) and no STUN server. Two pages of the packed app, each in a context of its own, as on two devices: one holds
// a full desk with the sound started and hosts an event, the other joins by its invite.
//   - the invite leads the guest through the relay to the waiting line; the relay saw no name and no address; what a guest that
//     waits sends does nothing
//   - let in with the pads: a hit it asks for the next beat sounds in the host's engine on a step of that beat's grid; the
//     drum machine it was not handed stays still
//   - it hears the mix: Opus in stereo at the stated rate, and sound arrives in its page (the drum machine plays on the host)
//   - its clock: the round trip, and an error under 50 ms; its beat is the host's within that error and 20 ms
//   - its link broken, it is back in its place by itself; loaded again, the page comes back too
//   - removed, it is told, and the old link leads nowhere
//   - with no relay at all: the codes of a real offer and a real answer, each small enough for a camera, link the two pages
import { qrOf } from '../../src/qr.js';
import { relay } from '../relay.mjs';

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function linkRun(name, type, launch, h) {
  const { check, ready, until, soon, sleep, setupOf, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `link: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const server = await relay();
  const browser = await type.launch(launch);
  const errors = [];
  const open = async (n) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL_);
    await ready(page);
    await page.evaluate((setup) => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; if (setup) window.patchdeck.useSetup(setup, { take: true }); }, n ? setupOf(n) : null);
    return page;
  };
  /** The guest's side in its page: joins by `link`, or by what the tab kept; its state is window.guest. */
  const join = (page, link, name_) => page.evaluate(async ([href, who, url]) => {
    const p = window.patchdeck;
    const { Guest } = await p.link();
    const how = href ? { link: href, name: who } : { back: Guest.kept() };
    const guest = (window.guest = new Guest({ ...how, row: p.row, relays: [url], connect: () => new RTCPeerConnection(), packs: p.caps.compress && p.caps.decompress }));
    window.refused = [];
    guest.addEventListener('refused', (e) => window.refused.push(e.detail.why));
    await guest.join();
  }, [link, name_, server.url]);
  const at = (page, state, ms = 20000) => until(page, (s) => window.guest?.state === s, state, ms).catch(async (err) => {
    throw new Error(`the guest is not "${state}": ${JSON.stringify(await page.evaluate(() => ({ state: window.guest?.state, why: window.guest?.why, link: window.guest?.ask?.peer.connection.connectionState })))} | ${err.message}`);
  });
  try {
    const host = await open(7);
    await host.evaluate(() => window.patchdeck.startSound());
    await until(host, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending && window.patchdeck.sound.made.has('pads'), null, 30000);
    await host.evaluate(() => window.patchdeck.sound.loading);
    const { able, invite } = await host.evaluate(async (url) => {
      const p = window.patchdeck;
      const { Host } = await p.link();
      const one = (window.host = new Host({ rig: p.rig, row: p.row, base: new URL('./', location.href).href, event: 'Garden party', name: 'Asha', relays: [url], connect: () => new RTCPeerConnection(), packs: p.caps.compress }));
      await one.start();
      return { able: [p.caps.peers, p.caps.sendMix], invite: one.link };
    }, server.url);
    await until(host, () => window.host.finding.open === 1);
    const guest = await open(0);
    await join(guest, invite, 'Ravi');
    await at(guest, 'waiting');
    const waiting = await host.evaluate(() => window.host.guests.map((g) => [g.name, g.state]));
    say('two pages find each other through the relay: the guest stands in the waiting line under its name', able.every(Boolean) && JSON.stringify(waiting) === '[["Ravi","waiting"]]', { able, waiting });
    const log = server.log.join('\n');
    const leaks = ['Ravi', 'Asha', 'Garden', 'candidate', 'fingerprint', invite.split('#')[1]].filter((w) => log.includes(w));
    say('the relay saw no name, no address and no invite', leaks.length === 0 && log.includes('EVENT'), { texts: server.log.length, leaks });

    const hitAt = () => host.evaluate(() => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('pads').blocks[0]).position; });
    const rest = await hitAt();
    await guest.evaluate(() => window.guest.act('pads', 'press', 2));
    await soon(guest, () => window.refused.length === 1, null, 5000);
    say('what a guest that waits sends does nothing, and it is told why', (await guest.evaluate(() => window.refused.join())) === 'waiting' && (await hitAt()) === rest);

    await host.evaluate(() => window.host.letIn(window.host.guests[0].id, { role: 'play', modules: ['pads'] }));
    await at(guest, 'in');
    await until(guest, () => window.guest.clock.sent > 24 && window.guest.beat() !== null);
    await host.evaluate(() => window.patchdeck.rig.set('pads', 'snap', '0.25'));
    await sleep(100);
    const asked = await guest.evaluate(() => (window.guest.act('drums', 'on', false), window.guest.act('pads', 'press', 2, 0.25)));
    await until(host, (was) => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('pads').blocks[0]).position > was; }, rest, 10000);
    const hit = await host.evaluate(() => { const s = window.patchdeck.sound; return s.beatOfFrame(s.engine.reading(s.made.get('pads').blocks[0]).position); });
    const steps = (hit - asked) / 0.25;
    say("let in with the pads, its hit sounds in the host's engine on a step of the grid, the one it asked for or the next", Math.abs(steps - Math.round(steps)) < 0.002 && Math.round(steps) >= 0 && Math.round(steps) <= 1, { asked, hit, steps });
    await soon(guest, () => window.refused.length === 2, null, 5000);
    const [drums, why] = [await host.evaluate(() => window.patchdeck.rig.get('drums').on), await guest.evaluate(() => window.refused.at(-1))];
    say('a module it was not handed stays as it is', drums && why === 'module', { drums, why });

    // both pages run on one machine: the beat each tells for one moment of the wall clock, compared
    const beatOf = (page, side) => page.evaluate((s) => {
      const ms = performance.now();
      const b = s === 'host' ? window.host.beat.read() : null;
      return { wall: performance.timeOrigin + ms, bpm: b?.bpm ?? 0, beat: b ? b.beat + ((ms - b.at) * b.bpm) / 60000 : window.guest.beat(ms), ...(s === 'guest' && window.guest.delay) };
    }, side);
    const [g, m] = [await beatOf(guest, 'guest'), await beatOf(host, 'host')];
    const off = ((g.beat - (m.beat - ((m.wall - g.wall) * m.bpm) / 60000)) * 60000) / m.bpm;
    say("the guest knows the host's beat within its stated error and 20 ms, and that error is under 50 ms", g.error < 50 && Math.abs(off) < g.error + 20, { off, trip: g.trip, error: g.error });

    await host.evaluate(() => { const { rig } = window.patchdeck; rig.set('drums', 'level', 1); rig.set('drums', 'play', true); });
    await guest.evaluate(() => window.patchdeck.startSound());
    await guest.evaluate(() => window.guest.listen(true));
    await until(guest, () => window.guest.you.sound === 'on' && window.guest.stream);
    const heard = await guest.evaluate(async () => {
      const g_ = window.guest;
      const el = Object.assign(new Audio(), { srcObject: g_.stream, muted: true }); // Chromium hands a far stream on only while an element plays it
      await el.play();
      const ctx = new AudioContext();
      const look = ctx.createAnalyser();
      ctx.createMediaStreamSource(g_.stream).connect(look);
      const x = new Float32Array(look.fftSize);
      let most = 0;
      for (let i = 0; i < 200 && most < 0.01; i += 1) {
        await new Promise((go) => setTimeout(go, 25));
        look.getFloatTimeDomainData(x);
        most = x.reduce((a, v) => Math.max(a, Math.abs(v)), most);
      }
      const stats = [...(await g_.peer.connection.getStats()).values()];
      const codec = stats.find((s) => s.type === 'codec' && /opus/i.test(s.mimeType));
      await ctx.close();
      return { most, channels: codec?.channels, how: codec?.sdpFmtpLine ?? '' };
    });
    say('the mix arrives in its page as sound, Opus in stereo at the stated rate', heard.most >= 0.01 && heard.channels === 2 && /(^|;)stereo=1/.test(heard.how) && /maxaveragebitrate=128000/.test(heard.how), heard);

    await guest.evaluate(() => window.guest.peer.connection.close());
    await at(guest, 'back');
    await at(guest, 'in');
    say('its link broken, the guest is back in its place by itself', (await host.evaluate(() => window.host.guests.map((x) => `${x.name} ${x.state} ${x.modules.map((y) => y.id)}`).join())) === 'Ravi in pads');
    await guest.reload();
    await ready(guest);
    await join(guest, '', '');
    await at(guest, 'in');
    say('loaded again, the page comes back into its place without asking', (await host.evaluate(() => window.host.guests.map((x) => `${x.name} ${x.state} ${x.modules.map((y) => y.id)}`).join())) === 'Ravi in pads');

    await host.evaluate(() => window.host.remove(window.host.guests[0].id));
    await at(guest, 'ended');
    const told = await guest.evaluate(() => [window.guest.why, sessionStorage.length]);
    await join(guest, invite, 'Ravi');
    await sleep(5000); // a window: long enough to be let into the line, had the old link still led there
    const old = [await guest.evaluate(() => window.guest.state), await host.evaluate(() => window.host.guests.length)];
    say('removed, it is told, keeps no way back, and the old link leads nowhere', told[0] === 'removed' && told[1] === 0 && old[0] === 'finding' && old[1] === 0, { told, old });
    const asks = await guest.evaluate(async (href) => {
      window.guest.leave();
      const p = window.patchdeck;
      const { Guest } = await p.link();
      window.guest = new Guest({ link: href, name: 'Dev', row: p.row, relays: [], connect: () => new RTCPeerConnection(), packs: p.caps.compress && p.caps.decompress });
      return window.guest.showCodes();
    }, await host.evaluate(() => window.host.link));
    const answers = await host.evaluate(async (texts) => {
      let got = null;
      for (const text of texts) got = await window.host.takeCode(text);
      return got.codes ?? [];
    }, asks);
    await guest.evaluate(async (texts) => {
      for (const text of texts) await window.guest.takeCode(text);
    }, answers);
    await at(guest, 'waiting');
    const versions = [asks, answers].map((list) => list.map((text) => qrOf(text).version));
    say('with no relay at all, QR codes both ways lead a guest to the waiting line, none past version 13', versions.flat().every((v) => v <= 13), { versions });
    const engine = await host.evaluate(async () => { window.host.end(); const s = window.patchdeck.sound; return { refused: s.engine.refused, problem: String(s.problem ?? '') }; });
    say('the engine refused nothing', !engine.refused && !engine.problem, engine);
  } catch (err) {
    say('the part ran to its end', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
}
