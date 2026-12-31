// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Every phone a speaker (0.9, experimental) and the delay tool (the part "speaker"; src/event/, src/delay.js), Chromium and Firefox, on this
// machine alone, muted: two pages of the packed app, each in a context of its own, as on two devices, over the tests' own relay.
// The two parts of an event (src/event/parts.js) are mounted alone, on a real Host and a real Guest.
//   - nothing is asked of a guest before the host opens it; it takes part by its own press; the host's key opens no microphone
//   - a track of the Library is packed, sent and held: how large it is and how long it takes (printed); the bytes are the same ones
//   - Play: when each output starts and where it is, told by each page's own clocks and compared on the wall clock of the one
//     machine: within what the two say of themselves, and under the one limit; a jump and Pause at one moment too
//   - the check: the microphone opens with the press alone and every track of it has ended after; the browser's own stand-in
//     microphone hears no sweep, which is said, and nothing is offered
//   - the delay tool: steps change what the recorder and the lights read at once, are kept, and are said; taps along with the click give an offset;
//     Escape closes it; the focus comes back
//   - the event ended, the guest's voice and its copy are gone
//   - no sideways scroll and no small target at 320, 390 and 1280 px, with both parts open
import { relay } from '../relay.mjs';

/** Stand-in devices of the browsers' own for the microphone (as in inputs.mjs). */
const FAKE = {
  chromium: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  firefox: { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } },
};
/** Every microphone track a page was given. */
const WATCH = () => {
  const real = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  const w = /** @type {any} */ (window);
  w.mics = [];
  if (real) navigator.mediaDevices.getUserMedia = async (c) => {
    const stream = await real(c);
    w.mics.push(...stream.getTracks());
    return stream;
  };
};

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {any} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function speakerRun(name, type, launch, h) {
  const { check, ready, until, sleep, wavOf, shot, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `speaker: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const fake = FAKE[name];
  const server = await relay();
  const browser = await type.launch({ ...launch, ...(fake.args && { args: [...(launch.args ?? []), ...fake.args] }), ...(fake.firefoxUserPrefs && { firefoxUserPrefs: { ...launch.firefoxUserPrefs, ...fake.firefoxUserPrefs } }) });
  const errors = [];
  const open = async (path) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(WATCH);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${URL_}${path}`);
    await ready(page);
    return page;
  };
  /** Mounts one side's part alone, above the desk. */
  const mount = (page, side, tag, x) => page.evaluate(async ([list, want, give]) => {
    const p = window.patchdeck;
    const part = (await p.parts())[list].find((one) => one.tag === want);
    await part.load();
    const el = document.createElement(want);
    const box = Object.assign(document.createElement('div'), { id: 'part' });
    box.style.cssText = 'padding:12px';
    box.append(el);
    document.querySelector('.pd-main').prepend(box);
    window.said = [];
    el.mount({ [give]: window[give], rig: p.rig, sound: p.sound, say: (text) => window.said.push(text) });
    window.part = el;
  }, [side, tag, x]);
  /** Where the voice's sound is, on the wall clock both pages share: `line` is alike on two devices that are together (ms); `began` when the frame the last word was put on is heard. */
  const heard = (page) => page.evaluate(() => {
    const v = window.part.speakers?.voice ?? window.part.speaker.voice;
    const { engine, ctx, out, row, frame, sound, deck } = v;
    const wall = (f) => performance.timeOrigin + out.heard(((f + engine.origin) / ctx.sampleRate) * 1000) + row.outputOffsetMs;
    const r = engine.reading(deck);
    const { ms, clock, out: unsteady, off } = v.own;
    return { state: v.state, line: (r.position / sound.rate) * 1000 - wall(r.frame), began: wall(frame), own: ms, clock, unsteady, off, late: v.late, bend: v.bend * 1e6 };
  });
  const both = async (pages) => {
    const [a, b] = await Promise.all(pages.map(heard));
    return { a, b, apart: a.line - b.line, start: a.began - b.began, said: a.own + b.own };
  };
  try {
    const host = await open('?level=6');
    await host.setInputFiles('pd-tracks input[name="pick"]', { name: 'Garden.wav', mimeType: 'audio/wav', buffer: Buffer.from(wavOf(120, (t) => 0.3 * Math.sin(2 * Math.PI * 220 * t) * (0.6 + 0.4 * Math.sin(t)) + 0.05 * Math.sin(2 * Math.PI * 3511 * t))) });
    await host.click('#start button');
    await until(host, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending && window.patchdeck.tracks.list.size === 1, null, 30000);
    const invite = await host.evaluate(async (url) => {
      const p = window.patchdeck;
      const { Host } = await p.link();
      const one = (window.host = new Host({ rig: p.rig, row: p.row, base: new URL('./', location.href).href, name: 'Asha', relays: [url], connect: () => new RTCPeerConnection(), packs: p.caps.compress }));
      await one.start();
      return one.link;
    }, server.url);
    await until(host, () => window.host.finding.open === 1);
    const guest = await open('?level=1');
    await guest.evaluate(async ([href, url]) => {
      const p = window.patchdeck;
      const { Guest } = await p.link();
      window.guest = new Guest({ link: href, name: 'Ravi', row: p.row, relays: [url], connect: () => new RTCPeerConnection(), packs: p.caps.compress && p.caps.decompress });
      await window.guest.join();
    }, [invite, server.url]);
    await until(guest, () => window.guest.state === 'waiting', null, 20000);
    await host.evaluate(() => window.host.letIn(window.host.guests[0].id));
    await until(guest, () => window.guest.state === 'in', null, 10000);
    await mount(host, 'HOST_PARTS', 'pd-speakers', 'host');
    await mount(guest, 'GUEST_PARTS', 'pd-speaker', 'guest');
    const key = (page, part) => page.locator(`#part [name="${part}"]`);
    say('before the host opens it a guest is asked nothing', await key(guest, 'room').isHidden());
    await key(host, 'toggle').click();
    await until(guest, () => !window.part.parts.room.hidden, null, 10000);
    say('opened, the guest is offered it and takes no part by itself', (await host.evaluate(() => window.part.speakers.list.length)) === 1 && (await guest.evaluate(() => window.part.speaker.on)) === false);
    await key(guest, 'toggle').click();
    await until(host, () => window.part.speakers.guests.size === 1, null, 10000);

    await key(host, 'pick').focus();
    const offered = await key(host, 'pick').evaluate((s) => [...s.options].map((o) => o.textContent));
    const began = await host.evaluate(() => performance.now());
    await key(host, 'send').click();
    await until(host, () => window.part.speakers.sound !== null, null, 30000);
    const packed = await host.evaluate((t) => Math.round(performance.now() - t), began);
    await until(guest, () => window.part.speaker.have === 1, null, 30000);
    const sent = await host.evaluate((t) => ({ ms: Math.round(performance.now() - t), bytes: window.part.speakers.sound.bytes, seconds: window.part.speakers.seconds, rate: window.part.speakers.sound.rate }), began);
    say('a track of the Library is read, packed, sent and held by the guest', offered.length === 1 && offered[0] === 'Garden.wav' && sent.seconds > 119, { packed, ...sent, ofSamples: +(sent.bytes / (sent.seconds * sent.rate * 4)).toFixed(3) });

    await until(guest, () => window.guest.clock.error() < 8, null, 20000);
    await key(host, 'play').click();
    const plays = (page) => until(page, () => { const v = window.part.speakers?.voice ?? window.part.speaker.voice; return v.state === 'playing' && v.engine.reading(v.deck).frame > v.frame + v.ctx.sampleRate; }, null, 20000).catch(async (err) => {
      throw new Error(`it does not play: ${JSON.stringify(await page.evaluate(() => { const v = window.part.speakers?.voice ?? window.part.speaker.voice; return { state: v.state, own: v.own, word: v.word, late: v.late, list: v.out.list.slice(-8) }; }))} | ${err.message}`);
    });
    await Promise.all([plays(host), plays(guest)]);
    const first = await both([host, guest]);
    say('Play: both outputs start at one moment by their own clocks, within what the two say of themselves', Math.abs(first.start) < first.said + 1 && Math.abs(first.start) < 20, first);
    const seen = [];
    for (let i = 0; i < 10; i += 1) {
      await sleep(1000);
      seen.push((await both([host, guest])).apart);
    }
    const last = await both([host, guest]);
    say('they stay together for ten seconds, bent by less than anybody hears', seen.every((x) => Math.abs(x) < 20) && Math.max(Math.abs(last.a.bend), Math.abs(last.b.bend)) <= 500, { apart: seen.map((x) => +x.toFixed(2)), said: last.said, bend: [last.a.bend, last.b.bend] });
    await shot(host.locator('#part'), `${name}-speaker-host`);
    await shot(guest.locator('#part'), `${name}-speaker-guest`);

    await key(host, 'on').click();
    await sleep(2500);
    await Promise.all([plays(host), plays(guest)]);
    const jumped = await both([host, guest]);
    say('a jump lands on both at one moment', Math.abs(jumped.start) < 20 && Math.abs(jumped.apart) < 20, { start: jumped.start, apart: jumped.apart });
    await key(host, 'play').click();
    const rests = (page) => until(page, () => { const v = window.part.speakers?.voice ?? window.part.speaker.voice; return v.state === 'ready' && v.engine.reading(v.deck).frame > v.frame + v.ctx.sampleRate / 5; }, null, 10000);
    await Promise.all([rests(host), rests(guest)]);
    const [p1, p2] = await Promise.all([host, guest].map((page) => page.evaluate(() => { const v = window.part.speakers?.voice ?? window.part.speaker.voice; return v.engine.reading(v.deck).position / v.sound.rate; })));
    say('Pause rests both at one place', Math.abs(p1 - p2) < 0.02, { host: p1, guest: p2 });

    const before = await host.evaluate(() => window.mics.length);
    await key(host, 'mic').click();
    await until(host, () => !window.part.speakers.checking && window.part.speakers.found !== null, null, 30000);
    const check_ = await host.evaluate(() => ({ mics: window.mics.map((t) => t.readyState), found: window.part.speakers.found, words: window.part.parts.heard.textContent }));
    say('the check opens the microphone by its press alone, closes it, and says that nothing was heard rather than guess', before === 0 && check_.mics.length === 1 && check_.mics[0] === 'ended' && check_.found[0].late === null && /did not hear/.test(check_.words) && (await guest.evaluate(() => window.part.speaker.add)) === null, check_);

    // --- the delay tool, on the guest's own page, in Settings ---
    const delays = () => guest.evaluate(() => ({ row: window.patchdeck.row.outputOffsetMs, kept: localStorage.getItem('web-audio-kit.outputOffsetMs'), how: JSON.parse(localStorage.getItem('patchdeck.offsetHow') ?? '{}').how ?? '' }));
    await guest.locator('#settings > summary').click();
    await guest.locator('#delay [name="open"]').click();
    const box = guest.locator('#delay dialog');
    await until(guest, () => /late/.test(document.querySelector('#delay [name="figures"]').textContent), null, 10000);
    for (const by of [10, 10, -1]) await box.locator(`[data-by="${by}"]`).click();
    const set = await delays();
    say('the delay tool: its steps hold at once for the whole page and are kept', set.row === 19 && set.kept === '19' && set.how === 'hand', set);
    await box.locator('[name="none"]').click();
    await box.locator('[name="click"]').click();
    await until(guest, () => !document.querySelector('#delay [name="tap"]').disabled, null, 5000);
    // a person that taps once a second, a little unevenly
    await guest.evaluate(async () => {
      const tap = document.querySelector('#delay [name="tap"]');
      const from = performance.now() + 1500;
      for (let i = 0; i < 20 && !tap.disabled; i += 1) {
        await new Promise((go) => setTimeout(go, from + i * 1000 + (i % 3) * 12 - performance.now()));
        tap.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      }
    });
    const tapped = await guest.evaluate(() => ({ said: document.querySelector('#delay [name="said"]').textContent, use: document.querySelector('#delay [name="use"]').textContent, shown: !document.querySelector('#delay [name="result"]').hidden }));
    await shot(box, `${name}-speaker-delay`);
    await box.locator('[name="use"]').click();
    const used = await delays();
    say('taps along with the click give an offset, with their spread said', tapped.shown && /half of them lay within/.test(tapped.said) && used.how === 'tap' && used.row !== 0 && Math.abs(used.row) < 1000, { ...tapped, ...used });
    await box.locator('[name="none"]').click();
    await guest.keyboard.press('Escape');
    say('Escape closes the tool alone, and the focus is back on its key', await guest.evaluate(() => !document.querySelector('#delay dialog').open && document.querySelector('#settings').open && !!document.activeElement?.closest('#delay [name="open"]')));
    await guest.locator('#settings > summary').click();

    for (const [w, tall] of [[320, 700], [390, 844], [1280, 800]]) {
      const out = [];
      for (const page of [host, guest]) {
        await page.setViewportSize({ width: w, height: tall });
        await sleep(300);
        out.push(await page.evaluate(() => {
          const el = document.scrollingElement;
          const least = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dj-target')) || 44;
          const box = document.querySelector('#part').getBoundingClientRect();
          return { over: el.scrollWidth - el.clientWidth, small: [...document.querySelectorAll('#part :is(button, select)')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < least - 0.5).map((b) => b.getAttribute('name')), past: [...document.querySelectorAll('#part *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > box.right + 1).map((e) => e.localName) };
        }));
        await shot(page.locator('#part'), `${name}-speaker-${page === host ? 'host' : 'guest'}-${w}`);
      }
      say(`both parts at ${w} px: nothing past the edge, no small target`, out.every((o) => o.over <= 0 && !o.small.length && !o.past.length), out);
    }

    await host.evaluate(() => { window.part.unmount(); window.host.end(); });
    await until(guest, () => window.guest.state === 'ended', null, 10000);
    const gone = await guest.evaluate(() => ({ on: window.part.speaker.on, voice: window.part.speaker.voice, have: window.part.speaker.have }));
    say('the event ended, the guest plays nothing and holds nothing', !gone.on && gone.voice === null && gone.have === 0, gone);
    await guest.evaluate(() => window.part.unmount());
    const engine = await host.evaluate(() => { const s = window.patchdeck.sound; return { refused: s.engine.refused, problem: String(s.problem ?? '') }; });
    say("the desk's own engine went on, and refused nothing", !engine.refused && !engine.problem, engine);
  } catch (err) {
    say('the part ran to its end', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
  say('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
}
