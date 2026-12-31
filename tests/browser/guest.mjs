// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guest's page (the part "guest"; src/event/guest.js), Chromium and Firefox, on this machine alone: the relays of others and
// the STUN server are replaced in the guest's page by the tests' own relay and none (LOCAL). One page holds level 6 with the
// sound started and hosts an event through the Host class; the other is a person's own page, a phone 390 px wide:
//   - at their own free desk they follow an invite: the page asks, and on a yes the guest's page stands in place of the desk;
//     nothing is asked of a relay before the person asks to join; without a name nothing is asked
//   - they wait, are let in with the pads, and see just that module; a pad lights under the finger before the host's sound, which
//     comes on a step of the grid; a slider they move moves the host's
//   - the computer's keys play the synth once it is handed over, and let its note go
//   - as co-host they have the whole desk, with the host's track, tempo and place on its deck, and the master out of reach
//   - with a deck and its channel they have those two, on a tablet and on a phone
//   - muted, nothing of the desk can be reached, and the page says why; a refused move is said in words
//   - they listen: sound arrives and its three bands light; a request and a vote reach the host
//   - a recording is fetched and saved, byte for byte
//   - loaded again, and with the link cut, they are back in their place by themselves
//   - removed, they are told; their own desk is then there again, as it was kept
//   - at 390 and 320 px nothing scrolls sideways and every key is large enough for a finger
//   - with no relay asked at all: the page's own QR codes and the host's lead into the waiting line; the event's end is told
//   - with no network at all the page opens from what the app kept, and says what is in the way
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MATCH } from '../beat-track.mjs';
import { relay } from '../relay.mjs';
import { judge, lightsOver } from './lights.mjs';

/** Two tracks with a steady beat, analysed on the host's decks (run.mjs, makeFiles). */
const [ONE, TWO] = MATCH;
const fileOf = ({ name }) => fileURLToPath(new URL(`../results/files/${name}`, import.meta.url));

/** In the guest's page, before anything runs: every relay is the tests' own, and no STUN server is asked. It counts the sockets. */
const LOCAL = (url) => {
  const { WebSocket: Socket, RTCPeerConnection: Link } = window;
  window.sockets = 0;
  window.WebSocket = class extends Socket {
    constructor() {
      super(url);
      window.sockets += 1;
    }
  };
  window.RTCPeerConnection = class extends Link {
    constructor() {
      super();
    }
  };
};

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function guestRun(name, type, launch, h) {
  const { check, ready, until, sleep, smallTargets, analysed, rowOf, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `guest: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const server = await relay();
  const browser = await type.launch(launch);
  const errors = [];
  /** Pictures for a person to look at (PATCHDECK_SHOTS=1). */
  const shot = (page, what) => h.shot(page, `guest-${name}-${what}`, { fullPage: true });
  try {
    // --- the host ---
    const host = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    host.on('pageerror', (e) => errors.push(`host: ${e.message}`));
    await host.goto(`${URL_}?level=6`);
    await ready(host);
    await host.click('#start button');
    await until(host, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending && window.patchdeck.sound.made.has('pads'), null, 30000);
    await host.evaluate(() => window.patchdeck.sound.loading);
    await host.setInputFiles('pd-tracks input[name="pick"]', [ONE, TWO].map(fileOf));
    for (const [track, deck] of [[ONE, 'A'], [TWO, 'B']]) {
      await analysed(host, track.name);
      await rowOf(host, track.name).locator(`button[data-act="load"][data-deck="deck:${deck}"]`).click();
      await until(host, (d) => window.patchdeck.rig.get(`deck:${d}`).deck.track.grid, deck, 30000);
    }
    const invite = await host.evaluate(async (url) => {
      const p = window.patchdeck;
      const { Host } = await p.link();
      const one = (window.host = new Host({ rig: p.rig, row: p.row, base: new URL('./', location.href).href, event: 'Garden party', name: 'Asha', relays: [url], connect: () => new RTCPeerConnection(), packs: p.caps.compress }));
      await one.start();
      return one.link;
    }, server.url);
    await until(host, () => window.host.finding.open === 1);
    const onHost = (fn, arg) => host.evaluate(fn, arg);
    const id = () => onHost(() => window.host.guests[0]?.id);

    // --- the person's own page, at their free desk ---
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: name === 'chromium', acceptDownloads: true });
    await context.addInitScript(LOCAL, server.url);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`guest: ${e.message}`));
    const stands = (state, ms = 25000) => until(page, (s) => window.patchdeck?.guest?.guest?.state === s, state, ms).catch(async (err) => {
      throw new Error(`the guest is not "${state}": ${JSON.stringify(await page.evaluate(() => { const g = window.patchdeck?.guest?.guest; return { state: g?.state, why: g?.why, relays: g?.relays?.state }; }))} | ${err.message}`);
    });
    const said = (part) => page.evaluate((x) => window.patchdeck.guest.parts[x].innerText, part);
    const wide = () => page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    const kept = () => page.evaluate(async () => JSON.stringify(await new Promise((ok, fail) => {
      const open = indexedDB.open('patchdeck');
      open.onerror = () => fail(open.error);
      open.onsuccess = () => {
        const ask = open.result.transaction('settings').objectStore('settings').get('desk:free');
        ask.onsuccess = () => (open.result.close(), ok(ask.result));
        ask.onerror = () => fail(ask.error);
      };
    })));
    await page.goto(`${URL_}?level=0`);
    await ready(page);
    await page.evaluate(() => window.patchdeck.rig.set('master', 'level', 0.37));
    await sleep(900); // the free desk is kept half a second after its last change
    const mine = await kept();
    await page.evaluate((href) => (location.hash = href.slice(href.indexOf('#'))), invite);
    await page.locator('pd-join dialog[open]').waitFor();
    const asked = await page.evaluate(() => [location.hash, document.activeElement?.getAttribute('name')]);
    await page.click('pd-join [name="go"]');
    await until(page, () => !!window.patchdeck?.guest);
    await page.evaluate(() => document.fonts.ready);
    const first = await page.evaluate(() => ({ desk: !!document.querySelector('#desk')?.checkVisibility(), start: !!document.querySelector('#start')?.checkVisibility(), learns: document.querySelectorAll('.gu-learnt').length, sockets: window.sockets, modules: window.patchdeck.guest.guest === null }));
    say("an invite followed at one's own desk asks first, the safe key in the focus; on a yes the guest's page stands in the desk's place, says what others learn, and has asked no relay", asked[0] === '' && asked[1] === 'stay' && !first.desk && !first.start && first.learns === 3 && first.sockets === 0 && first.modules, { asked, first });
    await shot(page, 'ask');
    const narrow = [];
    const widths = async (what) => {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await sleep(60); // a layout
        const [scroll, client] = await wide();
        const { small } = await smallTargets(page, 'pd-guest');
        if (scroll > client || small.length) narrow.push([what, width, scroll, client, small]);
      }
    };
    await widths('before joining');

    await page.click('pd-guest [name="go"]');
    const nameless = [await said('say'), await page.evaluate(() => [window.sockets, document.activeElement?.getAttribute('name')])];
    await page.fill('pd-guest [name="who"]', 'Ravi');
    await page.press('pd-guest [name="who"]', 'Enter');
    await stands('waiting');
    await shot(page, 'waiting');
    const waits = [await said('event'), await said('of'), await onHost(() => window.host.guests.map((g) => `${g.name} ${g.state}`).join())];
    say('with no name nothing is asked; with one the person stands in the waiting line, and reads whose event it is', nameless[1][0] === 0 && nameless[1][1] === 'who' && waits[0] === 'Garden party' && waits[1].includes('Asha') && waits[2] === 'Ravi waiting', { nameless, waits });

    // --- the pads ---
    await onHost(() => window.patchdeck.rig.set('pads', 'snap', '0.25'));
    await onHost((who) => window.host.letIn(who, { role: 'play', modules: ['pads'] }), await id());
    await stands('in');
    await page.locator('.gu-mine dj-pads .dj-cell').first().waitFor();
    await until(page, () => !document.querySelector('.gu-stage').inert && window.patchdeck.guest.guest.clock.sent > 24 && window.patchdeck.guest.guest.beat() !== null);
    const shown = await page.evaluate(() => [...document.querySelectorAll('pd-guest [module]')].filter((el) => el.checkVisibility()).map((el) => el.getAttribute('module')));
    await widths('with the pads');
    await shot(page, 'pads');
    const hitAt = () => onHost(() => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('pads').blocks[0]).position; });
    const rest = await hitAt();
    const lit = await page.evaluate(() => {
      const { guest: g, rig } = window.patchdeck.guest;
      const button = document.querySelectorAll('.gu-mine dj-pads .dj-cell')[2].querySelector('button') ?? document.querySelectorAll('.gu-mine dj-pads .dj-cell')[2];
      const box = button.getBoundingClientRect();
      const at = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
      const soonest = g.hitBeat(0.25);
      button.dispatchEvent(new PointerEvent('pointerdown', at));
      rig.step(0); // the light as the very next frame reads it
      const light = rig.get('pads').lights[2];
      button.dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }));
      return { light, soonest };
    });
    await until(host, (was) => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('pads').blocks[0]).position > was; }, rest, 10000);
    const hit = await onHost(() => { const s = window.patchdeck.sound; return s.beatOfFrame(s.engine.reading(s.made.get('pads').blocks[0]).position); });
    const steps = (hit - lit.soonest) / 0.25;
    say('let in with the pads, the page shows just them; a pad lights at once under the finger, and sounds at the host on a step of the grid', shown.join() === 'pads' && lit.light > 0.5 && Math.abs(steps - Math.round(steps)) < 0.002 && Math.round(steps) >= 0 && Math.round(steps) <= 2, { shown, lit, hit, steps });
    await page.locator('.gu-mine dj-pads dj-knob[name="level"] input').focus();
    await page.keyboard.press('Home');
    await until(host, () => window.patchdeck.rig.get('pads').controls.level === 0, null, 5000);
    await page.keyboard.press('End');
    await until(host, () => window.patchdeck.rig.get('pads').controls.level === 1, null, 5000);
    await sleep(1200);
    const delay = await page.evaluate(() => { const { delay: d } = window.patchdeck.guest.guest; return [document.querySelector('pd-guest [name="delay"]').textContent, d.trip]; });
    say("a slider moved by its keys moves the host's; the way to the host's speaker is shown in ms", /\d/.test(delay[0]), delay);

    // --- the synth, by the computer's keys ---
    await onHost((who) => window.host.setRole(who, 'play', ['synth']), await id());
    await page.locator('.gu-mine dj-synth').waitFor();
    await until(page, () => !document.querySelector('.gu-stage').inert && !document.querySelector('.gu-mine dj-pads'));
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.down('z');
    await until(host, () => [...window.patchdeck.rig.get('synth').notes.values()].some((n) => n.held), null, 5000);
    const own = await page.evaluate(() => [...window.patchdeck.guest.rig.get('synth').notes.entries()].map(([k, n]) => [k, n.held]));
    await page.keyboard.up('z');
    await until(host, () => ![...window.patchdeck.rig.get('synth').notes.values()].some((n) => n.held), null, 5000);
    say("another role shows at once in the first one's place, and the computer's keys play the synth at the host and let its note go", JSON.stringify(own) === '[[0,true]]', { own });

    // --- co-host: the whole desk ---
    await page.setViewportSize({ width: 1280, height: 900 });
    await onHost((who) => window.host.setRole(who, 'cohost'), await id());
    await page.locator('#desk dj-master').waitFor({ state: 'visible' });
    await until(page, () => !document.querySelector('.gu-stage').inert);
    await onHost(() => { const { rig } = window.patchdeck; rig.set('eq:A', 'cutLow', false); });
    const whole = await page.evaluate(() => ({ modules: [...document.querySelectorAll('#desk [module]')].filter((el) => el.checkVisibility()).map((el) => el.getAttribute('module')), master: document.querySelector('#desk dj-master').inert, form: document.querySelector('#app').dataset.form }));
    await page.locator('#desk [module="eq:A"] dj-button[name="cut-low"] button').click();
    await until(host, () => window.patchdeck.rig.get('eq:A').controls.cutLow === true, null, 5000);
    await shot(page, 'cohost');
    const want = await onHost(() => [...window.patchdeck.rig.modules.keys()].sort().join());
    // the deck: the host's track, its tempo, its place while it plays; a loop set from here, and a jump
    await page.locator('#desk [module="deck:A"] dj-button[name="play"] button').click();
    await until(host, () => window.patchdeck.rig.get('deck:A').deck.playing, null, 5000);
    await sleep(1500);
    const place = (where) => where.evaluate(() => { const d = (window.patchdeck.guest?.rig ?? window.patchdeck.rig).get('deck:A').deck; return { at: performance.timeOrigin + performance.now(), title: d.track.title, bpm: d.bpm, beat: d.beat, playing: d.playing }; });
    const [there, here] = [await place(host), await place(page)];
    const off = ((here.beat - there.beat) * 60000) / there.bpm - (here.at - there.at);
    await page.locator('#desk [module="deck:A"] dj-button[name="len4"] button').click();
    await until(host, () => window.patchdeck.rig.get('deck:A').loop?.on && window.patchdeck.rig.get('deck:A').loop.beats === 4, null, 5000);
    await page.evaluate(() => window.patchdeck.guest.rig.get('deck:B').deck.seek(64));
    await until(host, () => Math.abs(window.patchdeck.rig.get('deck:B').deck.beat - 64) < 0.01, null, 5000);
    await sleep(800);
    const looped = await page.evaluate(() => { const m = window.patchdeck.guest.rig.get('deck:A'); return [m.loop?.beats, m.loop?.on, document.querySelector('#desk [module="deck:A"] .dk-title').textContent, document.querySelector('#desk [module="deck:A"] [name="bpm"]').textContent]; });
    say("its deck shows the host's track, tempo and place while it plays (within 150 ms), and its loop and jump are the host's", there.title === ONE.name.replace('.wav', '') && here.title === there.title && here.playing && Math.abs(here.bpm - there.bpm) < 0.01 && Math.abs(off) < 150 && looped[0] === 4 && looped[1] && looped[3].includes('120'), { there, here, off, looped });
    say("a co-host has the host's whole desk, its keys work the host's, and the master is out of reach", whole.modules.slice().sort().join() === want && whole.master && whole.form !== 'phone', { whole, want });

    await onHost((who) => window.host.mute(who, true), await id());
    await until(page, () => document.querySelector('.gu-stage').inert);
    const muted = await said('say');
    await page.evaluate(() => window.patchdeck.guest.guest.set('eq:A', 'low', 0.1));
    await until(page, () => !document.querySelector('pd-guest [name="no"]').hidden, null, 5000);
    const no = await said('no');
    await onHost((who) => window.host.mute(who, false), await id());
    await until(page, () => !document.querySelector('.gu-stage').inert);
    say('muted, nothing of the desk can be reached and the page says so; a move that is refused is said in words', /muted/.test(muted) && /muted/.test(no), { muted, no });

    // --- a tablet with deck B and its channel, as the design's Meera has them, and a phone with the same ---
    await onHost((who) => window.host.setRole(who, 'play', ['deck:B', 'ch:B']), await id());
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.locator('.gu-mine dj-channel').waitFor();
    await until(page, () => !document.querySelector('.gu-stage').inert);
    await shot(page, 'tablet');
    const tablet = await wide();
    const [handed, beside] = await page.evaluate(() => { const [d, c] = ['dj-deck', 'dj-channel'].map((x) => document.querySelector(`.gu-mine ${x}`).getBoundingClientRect()); return [[...document.querySelectorAll('.gu-mine [module]')].map((el) => el.getAttribute('module')).join(), c.left >= d.right && c.top < d.bottom]; });
    await widths('with a deck and its channel');
    say('a deck and its channel handed over stand side by side on a tablet with nothing past its edge', handed === 'deck:B,ch:B' && beside && tablet[0] <= tablet[1], { handed, beside, tablet });

    // --- a listener: the sound, a request, a vote ---
    await page.setViewportSize({ width: 390, height: 844 });
    await onHost((who) => window.host.setRole(who, 'listen', []), await id());
    await until(page, () => ![...document.querySelectorAll('pd-guest [module]')].some((el) => el.checkVisibility()));
    await onHost(() => { const { rig } = window.patchdeck; rig.set('eq:A', 'cutLow', false); rig.set('drums', 'level', 1); rig.set('drums', 'play', true); });
    await page.locator('pd-guest dj-button[name="listen"] button').click();
    await until(page, () => window.patchdeck.guest.guest.you.sound === 'on' && !!window.patchdeck.guest.guest.stream, null, 15000);
    const line = await said('hearSay');
    const heard = await page.evaluate(async () => {
      const { meter } = window.patchdeck.guest.parts;
      let most = 0;
      for (let i = 0; i < 400 && most < 0.2; i += 1) {
        await new Promise((go) => setTimeout(go, 25));
        most = Math.max(most, ...meter.peak);
      }
      return { most, label: meter.getAttribute('aria-label') };
    });
    const lights = judge(await lightsOver(page, 3));
    say("no light of the guest's page flashes while the host's drums are heard there", lights.ok && !/ 0 lights; .* of 0 meters/.test(lights.detail), lights.detail);
    await widths('listening');
    await page.fill('pd-guest [name="title"]', 'Something slow');
    await page.press('pd-guest [name="title"]', 'Enter');
    await page.locator('pd-guest [name="wishes"] li').waitFor();
    const wished = await onHost(() => window.host.requests.map((r) => `${r.title}|${r.by}|${r.votes}`).join());
    await page.locator('pd-guest [name="wishes"] [data-way="1"]').click(); // the vote it had is taken back
    await until(host, () => window.host.requests[0].votes === 0, null, 5000);
    await shot(page, 'listen');
    say('a listener hears the mix after a tap, its bands light from what is heard, and the page says that it is late', heard.most >= 0.2 && /hear/i.test(heard.label) && line.length > 0 && (await page.locator('.gu-panel').first().innerText()).includes('echo'), { heard, line });
    say('a request stands on the list at the host with its vote, and the vote can be taken back', wished === 'Something slow|Ravi|1', { wished });

    // --- a recording ---
    const sum = await onHost(async (who) => {
      const bytes = new Uint8Array(300001).map((_, i) => (i * 31) & 255);
      window.host.setRecord(who, true);
      window.host.share({ name: 'garden.wav', type: 'audio/wav', bytes: bytes.length, read: (from, to) => bytes.slice(from, to) });
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
    }, await id());
    const get = page.locator('pd-guest [name="takes"] li button');
    await get.waitFor();
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), get.click()]);
    const saved = await readFile(await file.path());
    const line2 = await page.locator('pd-guest [name="takes"] li small').innerText();
    say("the host's recording is fetched and saved, byte for byte", file.suggestedFilename() === 'garden.wav' && saved.length === 300001 && createHash('sha256').update(saved).digest('hex') === sum, { name: file.suggestedFilename(), bytes: saved.length, line2 });

    // --- coming back ---
    await onHost((who) => window.host.setRole(who, 'play', ['pads']), await id());
    await page.locator('.gu-mine dj-pads').waitFor();
    await page.evaluate(() => window.patchdeck.guest.guest.peer.connection.close());
    await stands('back');
    const away = await page.evaluate(() => [document.querySelector('.gu-stage').inert, document.querySelector('.gu-mine dj-pads').checkVisibility()]);
    await stands('in');
    await page.reload();
    await until(page, () => !!window.patchdeck?.guest);
    await stands('in');
    await page.locator('.gu-mine dj-pads').waitFor();
    const back = await onHost(() => window.host.guests.map((g) => `${g.name} ${g.state} ${g.modules.map((m) => m.id)}`).join());
    say('its link cut, the desk stays in sight and out of reach until the guest is back by itself; loaded again, the page is back in its place', away[0] && away[1] && back === 'Ravi in pads', { away, back });

    // --- removed, and home ---
    await onHost((who) => window.host.remove(who), await id());
    await stands('ended');
    const end = [await said('say'), await page.evaluate(() => [location.hash, sessionStorage.length])];
    await shot(page, 'ended');
    await page.click('pd-guest [name="home"]');
    await until(page, () => !document.documentElement.hasAttribute('data-pd-guest') && window.patchdeck?.ready && !!window.patchdeck.useLevel, null, 30000);
    const again = [await kept(), await page.evaluate(() => [window.patchdeck.rig.get('master').controls.level, document.querySelector('#desk').checkVisibility()])];
    say("removed, the person is told; their own desk is then there again, as it was kept: no event has touched it", /taken you out/.test(end[0]) && end[1][0] === '' && end[1][1] === 0 && again[0] === mine && again[1][0] === 0.37 && again[1][1], { end, same: again[0] === mine, desk: again[1] });

    // --- with no relay at all ---
    const other = await onHost(() => window.host.link);
    await page.goto('about:blank');
    await page.goto(`${URL_}${other.slice(other.indexOf('#'))}`);
    await until(page, () => !!window.patchdeck?.guest);
    const camera = await page.evaluate(() => window.patchdeck.caps.camera);
    if (camera) {
      await page.click('pd-guest [name="alone"]');
      await page.locator('pd-guest [name="code"]').waitFor();
      await widths('with its QR codes');
      await shot(page, 'codes');
      const asks = await page.evaluate(() => window.patchdeck.guest.guest.showCodes());
      const answers = await onHost(async (texts) => {
        let got = null;
        for (const text of texts) got = await window.host.takeCode(text);
        return got.codes ?? [];
      }, asks);
      await page.evaluate(async (texts) => {
        for (const text of texts) await window.patchdeck.guest.guest.takeCode(text);
      }, answers);
      await stands('waiting');
      const alone = await page.evaluate(() => [window.sockets, document.querySelector('pd-guest [name="coded"]').hidden]);
      say('with its QR codes and the host\'s the person reaches the waiting line, the name kept from before, and no relay was asked', alone[0] === 0 && alone[1] && (await onHost(() => window.host.guests.map((g) => g.name).join())) === 'Ravi', { alone, asks: asks.length, answers: answers.length });
    }
    // --- no network at all: the app opens from what it kept, and says what is in the way
    if (camera) {
      await onHost(() => window.host.end());
      await stands('ended');
      say("the event's end is told", /ended/.test(await said('say')));
    }
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.goto('about:blank');
    await page.goto(`${URL_}${other.slice(other.indexOf('#'))}`);
    await until(page, () => !!window.patchdeck?.guest);
    await page.click('pd-guest [name="go"]');
    await until(page, () => window.patchdeck.guest.guest?.why === 'offline', null, 15000);
    const offline = [await said('say'), await page.evaluate(() => [window.patchdeck.guest.guest.state, window.patchdeck.guest.parts.codes.checkVisibility()])];
    say('while no network answers the page opens all the same, says so, goes on trying and offers the QR codes', /no internet/.test(offline[0]) && offline[1][0] === 'finding' && offline[1][1] === camera, { offline });
    say('at 320 and 390 px nothing scrolls sideways, and every key is large enough for a finger', narrow.length === 0, { narrow });
    const engine = await onHost(async () => { const s = window.patchdeck.sound; return { refused: s.engine.refused, problem: String(s.problem ?? '') }; });
    say('the engine refused nothing', !engine.refused && !engine.problem, engine);
  } catch (err) {
    say('the part ran to its end', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
}
