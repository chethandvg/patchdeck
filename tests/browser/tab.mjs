// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The tab input, a pad's own sound from the microphone and the locked highest level (the part "tab" of tests/browser/run.mjs), on
// a free desk with one deck, the pads, the looper and the recorder. In Chromium the browser's own dialog, which nobody can answer
// here, is stood in for by a stream made on the page (a tone and a picture), and the microphone by the browser's made-up one; then
// the real dialog is answered for once by Chromium itself, where the full browser is there to start (its headless form gives no
// sound of the tab). Firefox and WebKit cannot give a tab's sound: there the page says so, and the layout is measured.
//   - the Add list offers it where the browser can, and says why where it cannot; nothing is asked before Open;
//   - Open: the picture has ended before anything could show it, the sound is live; the meter moves, nobody hears it before Hear;
//   - while it is open Record, the looper and the pads' Record each say why and record nothing; opened while a take runs, it says
//     why and asks the browser for nothing, and opens once the take has ended;
//   - a tab with no sound, a window, a no, and the browser's own end of the sharing, each in words;
//   - the pads' Record: the microphone opens by the press, closes as the take ends, the sound is heard back, kept on the pad
//     touched last, or thrown away;
//   - a level locked by a code: the master stops there by keys, says so, also after a reload and on a level's desk; a wrong code
//     opens nothing, the right one does; the code is nowhere in the device's storage;
//   - at every size nothing scrolls sideways, no target is too small, no key lies over another; no script errors.

const FAKE = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
/** Before the page's scripts: the dialog's stand-in. `next` is how the person answers: "tab", "silent", "window" or an error's name. */
const DIALOG = () => {
  const w = /** @type {any} */ (window);
  w.tab = { next: 'tab', asks: [], tracks: [], mics: [] };
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return;
  const real = media.getUserMedia.bind(media);
  media.getUserMedia = async (/** @type {any} */ constraints) => {
    const stream = await real(constraints);
    w.tab.mics.push(...stream.getTracks());
    return stream;
  };
  media.getDisplayMedia = async (/** @type {any} */ options) => {
    const { next } = w.tab;
    w.tab.asks.push({ audio: options.audio, video: options.video, self: options.selfBrowserSurface, screens: options.monitorTypeSurfaces, controller: !!options.controller });
    if (/Error$/.test(next)) throw new DOMException('no', next);
    const stream = document.createElement('canvas').captureStream(1);
    const [picture] = stream.getVideoTracks();
    picture.getSettings = () => ({ displaySurface: next === 'window' ? 'window' : 'browser' });
    if (next === 'tab') {
      const ctx = (w.tab.ctx ??= new AudioContext());
      const out = ctx.createMediaStreamDestination();
      const tone = new OscillatorNode(ctx, { frequency: 700 });
      tone.connect(new GainNode(ctx, { gain: 0.3 })).connect(out);
      tone.start();
      const [sound] = out.stream.getAudioTracks();
      sound.getSettings = () => ({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, suppressLocalAudioPlayback: true });
      stream.addTrack(sound);
    }
    w.tab.tracks.push(...stream.getTracks());
    return stream;
  };
};

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {any} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function tabRun(name, type, launch, h) {
  const { check, ready, until, sleep, drawn, sizeTo, layoutNow, shot, SAID, URL_, SIZES } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const can = name === 'chromium';
  const browser = await type.launch({ ...launch, ...(can && { args: [...(launch.args ?? []), ...FAKE] }) });
  say('browser (tab)', true, `${name} ${browser.version()}, Playwright, muted${can ? ', a stand-in for the dialog, its own made-up microphone' : ''}`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (can) await context.addInitScript(DIALOG);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (module, part) => page.locator(`[module="${module}"] dj-button[name="${part}"] button`);
  /** What the module says: it is brought into view first, since one out of view draws nothing. */
  const words = async () => {
    await page.locator('[module="tab:B"]').scrollIntoViewIfNeeded();
    await sleep(120);
    await drawn(page);
    return page.locator('[module="tab:B"] [name="say"]').textContent();
  };
  const hears = (re) => until(page, SAID, re, 5000).then(() => true, () => false);
  const is = (state) => until(page, (s) => window.patchdeck.rig.get('tab:B').live.state === s, state, 10000);
  const add = async (what) => {
    await page.evaluate(() => (document.querySelector('.pd-add').open = true));
    await page.locator('.pd-add-list button').filter({ hasText: what }).first().click();
    await page.evaluate(() => window.patchdeck.sound?.follow());
    await sleep(500); // a module that arrives has finished
  };
  try {
    await page.goto(`${URL_}?level=1`);
    await ready(page);
    await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => window.patchdeck.rig.setup.level === 0);
    await page.click('#edit button');
    await page.evaluate(() => (document.querySelector('.pd-add').open = true));
    const listed = (await page.locator('.pd-add-list li').allTextContents()).filter((l) => /Tab input/.test(l));
    if (!can) {
      say('the Add list says that this browser cannot give a tab\'s sound, and its key adds nothing', listed.length === 1 && /This browser cannot give a page the sound of another tab/.test(listed[0]), listed);
      // a shared desk may hold one all the same: it says so, and Open asks nothing
      await page.evaluate(() => window.patchdeck.useSetup({ level: 0, name: 'Shared', modules: [{ id: 'deck:A', type: 'deck', deck: 'A' }, { id: 'tab:B', type: 'tab', deck: 'B' }, { id: 'master', type: 'master', in: ['deck:A', 'tab:B'], phones: true }] }, 0));
      await until(page, () => !!document.querySelector('[module="tab:B"] [name="say"]')?.textContent);
      await button('tab:B', 'open').press('Enter');
      await drawn(page);
      say('on a shared desk the tab input says so too, and Open leaves it closed', /cannot give a page the sound/.test(await words()) && (await page.evaluate(() => window.patchdeck.rig.get('tab:B').live.state)) === 'closed', await words());
      await page.click('#edit button').catch(() => {});
    } else {
      for (const what of ['Tab input B', 'Channel for tab input B', 'Pads', 'Looper', 'Recorder']) await add(what);
      await page.evaluate(() => (document.querySelector('.pd-add').open = false));
      await page.click('#edit button');
      const before = await page.evaluate(() => ({ asks: window.tab.asks.length, in: window.patchdeck.rig.get('ch:B').inputs, head: document.querySelector('#inputs').textContent }));
      say('Edit, Add: the tab input stands in deck B\'s place, experimental in its own words, closed, and nothing was asked', listed.join() === 'Tab input B' && before.asks === 0 && before.in.join() === 'tab:B' && /Tab input B is closed/.test(before.head) && /Experimental\./.test(await page.locator('[module="tab:B"]').textContent()) && /Never recorded and never sent on/.test(await page.locator('[module="tab:B"]').textContent()) && /your own responsibility/.test(await page.locator('[module="tab:B"]').textContent()), { listed, before });

      // --- Open, the picture, the meter, Hear ---
      await button('tab:B', 'open').click();
      await is('open');
      await drawn(page);
      const open = await page.evaluate(() => ({ asks: window.tab.asks, tracks: window.tab.tracks.map((t) => `${t.kind} ${t.readyState}`).sort(), kept: Object.keys(JSON.parse(localStorage.getItem('patchdeck.inputs') ?? '{}')), head: document.querySelector('#inputs').textContent }));
      say('Open asks once for a tab, not this page and not a screen; its picture has ended and its sound is live; nothing of the choice is kept', open.asks.length === 1 && open.asks[0].self === 'exclude' && open.asks[0].screens === 'exclude' && open.tracks.join() === 'audio live,video ended' && !open.kept.some((k) => /tab/.test(k)) && /Tab input B is open/.test(open.head) && /The tab's sound is open\./.test(await words()), { ...open, words: await words() });
      const light = await until(page, () => window.patchdeck.rig.get('tab:B').voice.rms > 0.05, null, 10000).then(() => true, () => false);
      const reach = () => page.evaluate(() => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('ch:B').blocks.at(-1)).rms; });
      const unheard = await reach();
      await button('tab:B', 'hear').press('Enter');
      const reaches = await until(page, () => { const s = window.patchdeck.sound; return s.engine.reading(s.made.get('ch:B').blocks.at(-1)).rms > 0.05; }, null, 10000).then(() => true, () => false);
      say('the meter shows the tab before anyone hears it, and Hear lets it into its strip', light && unheard < 1e-6 && reaches, { light, unheard, reaches });

      // --- while it is open nothing takes a sound ---
      const none = {};
      await button('recorder', 'record').click();
      none.recorder = await hears('never recorded: close it to record');
      none.line = /never recorded: close it to record/.test(await page.locator('[module="recorder"] [name="say"]').textContent());
      await button('looper', 'record').click();
      none.looper = await hears('the looper takes nothing while it is');
      await page.locator('[module="pads"] dj-choice[name="bank"] [role="radio"]').nth(1).click();
      await button('pads', 'take').click();
      none.pads = await hears('nothing is recorded while it is');
      const took = await page.evaluate(() => { const p = window.patchdeck; return { take: !!p.recorder.take, layers: p.rig.get('looper').layers.length, mics: window.tab.mics.length, own: p.own.state }; });
      say('while it is open the recorder, the looper and the pads\' Record each say why, and take nothing', Object.values(none).every(Boolean) && !took.take && took.layers === 0 && took.mics === 0 && took.own === 'idle', { none, took });

      // --- the browser ends the sharing; the ways it does not open ---
      await page.evaluate(() => window.tab.tracks.findLast((t) => t.kind === 'audio').dispatchEvent(new Event('ended')));
      await is('closed');
      await drawn(page);
      const gone = await words();
      const no = {};
      for (const [next, re] of [['silent', /shared without its sound/], ['window', /a window or a screen/], ['NotAllowedError', /Nothing was shared/]]) {
        await page.evaluate((n) => (window.tab.next = n), next);
        const asks = await page.evaluate(() => window.tab.asks.length);
        await button('tab:B', 'open').click();
        await until(page, (n) => window.tab.asks.length > n && window.patchdeck.rig.get('tab:B').live.state === 'closed', asks, 5000);
        await drawn(page);
        no[next] = re.test(await words()) && (await page.evaluate(() => window.tab.tracks.every((t) => t.readyState === 'ended' || t.kind === 'audio')));
      }
      say('ended by the browser\'s own sign, shared with no sound, a window, and a no: each is said in words, and no picture stays open', /was closed, or sharing it was ended/.test(gone) && Object.values(no).every(Boolean), { gone, no });

      // --- a take that runs keeps the tab closed until it has ended ---
      await page.evaluate(() => (window.tab.next = 'tab'));
      await button('recorder', 'record').click();
      await until(page, () => window.patchdeck.recorder.state.recording, null, 10000);
      const asked = await page.evaluate(() => window.tab.asks.length);
      await button('tab:B', 'open').click();
      await drawn(page);
      const held = { words: await words(), asked: (await page.evaluate(() => window.tab.asks.length)) - asked, recording: await page.evaluate(() => window.patchdeck.recorder.state.recording) };
      await button('recorder', 'record').click();
      await until(page, () => !window.patchdeck.recorder.take, null, 10000);
      await button('tab:B', 'open').click();
      await is('open');
      say('opened while a take runs, it stays closed and says why, and the browser is not asked; once the take has ended it opens', /stays closed while a take is recorded/.test(held.words) && held.asked === 0 && held.recording, held);
      await button('tab:B', 'open').click();
      await is('closed');

      // --- a sound of one's own from the microphone ---
      const row = () => page.evaluate(() => ({ state: window.patchdeck.own.state, seconds: window.patchdeck.own.seconds, mics: window.tab.mics.map((t) => t.readyState), said: document.querySelector('[module="pads"] [name="takeSay"]').textContent, made: !document.querySelector('[module="pads"] [name="made"]').hidden }));
      await page.locator('[module="pads"] dj-grid[name="pads"] .dj-cell').nth(2).click(); // pad 3 is the one touched last
      const takes = async () => {
        await button('pads', 'take').click();
        await until(page, () => window.patchdeck.own.seconds > 0.4, null, 15000);
        await button('pads', 'take').click();
        await until(page, () => window.patchdeck.own.state === 'made', null, 5000);
        await drawn(page);
        return row();
      };
      const made = await takes();
      await button('pads', 'hear').click();
      await button('pads', 'keep').click();
      await until(page, () => window.patchdeck.own.state === 'idle', null, 10000);
      await drawn(page);
      const kept = await page.evaluate(() => { const p = window.patchdeck.rig.get('pads'); return { name: p.sounds[18].name, face: document.querySelectorAll('[module="pads"] dj-grid[name="pads"] .dj-cell')[2].textContent, focus: document.activeElement?.closest('dj-button')?.getAttribute('name') }; });
      await page.locator('[module="pads"] dj-grid[name="pads"] .dj-cell').nth(2).click();
      const lit = await until(page, () => window.patchdeck.rig.get('pads').lights[18] > 0, null, 5000).then(() => true, () => false);
      say('the pads\' Record: the microphone opens by the press and is closed when the take has ended; heard back and kept, the sound is on the pad touched last, which plays it', made.made && made.mics.join() === 'ended' && /recorded, and the microphone is closed/.test(made.said) && kept.name === 'Mine 3' && /Mine 3/.test(kept.face) && kept.focus === 'take' && lit, { made, kept, lit });
      const again = await takes();
      await button('pads', 'drop').click();
      await drawn(page);
      const dropped = await row();
      say('thrown away, nothing of it is kept, and the pad has the sound it had', again.made && dropped.state === 'idle' && !dropped.made && dropped.said === 'Thrown away.' && dropped.mics.every((s) => s === 'ended') && (await page.evaluate(() => window.patchdeck.rig.get('pads').sounds[18].name)) === 'Mine 3', dropped);
      const stats = await page.evaluate(() => ({ refused: window.patchdeck.sound.engine.refused, rejected: window.patchdeck.sound.engine.rejected, problem: window.patchdeck.sound.problem?.message ?? null }));
      say('the engine refused nothing', !stats.refused && !stats.rejected && !stats.problem, stats);
    }

    // --- the locked highest level, in every browser ---
    const level = () => page.evaluate(() => window.patchdeck.rig.get('master').controls);
    const dialog = async () => {
      await page.evaluate(() => (document.getElementById('settings').open = true));
      await page.locator('#limit dj-button[name="open"] button').click();
    };
    const code = async (text) => {
      await page.fill('#limit input[name="code"]', text);
      await page.press('#limit input[name="code"]', 'Enter');
      await until(page, () => !document.querySelector('#limit [name="go"]').disabled, null, 20000);
      return page.locator('#limit [name="said"]').textContent();
    };
    await dialog();
    await page.locator('#limit dj-fader input').press('Home');
    for (let i = 0; i < 5; i += 1) await page.locator('#limit dj-fader input').press('ArrowRight');
    const short = await code('abc');
    const done = await code('garden gate');
    const locked = await page.locator('#limit [name="now"]').textContent();
    await shot(page, `tab-${name}-limit`);
    await page.locator('#limit [name="close"]').click();
    await page.locator('[module="master"] dj-knob[name="level"] input').press('End');
    await page.locator('[module="master"] dj-button[name="limit"] button').press('Enter');
    await drawn(page);
    const top = await level();
    const most = await page.evaluate(() => window.patchdeck.rig.most);
    const shown = await page.evaluate(() => ({ value: Number(document.querySelector('[module="master"] dj-knob[name="level"] input').value), line: document.querySelector('[module="master"] [name="most"]').textContent, store: JSON.stringify({ ...localStorage }) }));
    say('a level locked by a code: too short a code locks nothing; then the master stops at it by End, the slider shows it, the Limiter stays on, and the code is nowhere in the storage', /at least/.test(short) && /It is locked/.test(done) && /^Locked: −\d+\.\d dB at most/.test(locked) && most > 0 && most < 0.5 && top.level === most && top.limit === true && Math.abs(shown.value - most) < 0.011 && /^Locked: −/.test(shown.line) && !/garden/.test(shown.store), { short, done, locked, most, top: [top.level, top.limit], value: shown.value, line: shown.line });
    await page.reload();
    await ready(page);
    await page.getByRole('radio', { name: '5 Shape it', exact: true }).or(page.locator('#level [role="radio"]').nth(4)).first().click();
    await until(page, () => window.patchdeck.rig.setup.level === 5);
    await page.locator('[module="master"] dj-knob[name="level"] input').press('End');
    await page.locator('[module="master"] dj-knob[name="phones"] input').press('End');
    await drawn(page);
    const after = await level();
    await dialog();
    const wrong = await code('garden gates');
    const still = await page.evaluate(() => window.patchdeck.rig.most);
    const right = await code('garden gate');
    await page.locator('#limit [name="close"]').click();
    await page.locator('[module="master"] dj-knob[name="level"] input').press('End');
    say('it holds after a reload and on another level, the headphones too; a wrong code opens nothing, the right one does', after.level === most && after.phones === most && /not the code/.test(wrong) && still === most && /Unlocked/.test(right) && (await level()).level === 1, { after: [after.level, after.phones], wrong, right });

    // --- sizes: the free desk with the tab input ---
    await page.getByRole('radio', { name: 'Free', exact: true }).click();
    await until(page, () => window.patchdeck.rig.setup.level === 0);
    await page.evaluate(() => { const { useSetup } = window.patchdeck; useSetup({ level: 0, name: 'Sizes', modules: [{ id: 'deck:A', type: 'deck', deck: 'A' }, { id: 'tab:B', type: 'tab', deck: 'B' }, { id: 'pads', type: 'pads', controls: { bank: '1' } }, { id: 'master', type: 'master', in: ['deck:A', 'tab:B', 'pads'], phones: true }] }, 0); });
    await sleep(700);
    for (const [w, hh] of SIZES) {
      await sizeTo(page, w, hh);
      const m = await layoutNow(page);
      say(`the tab input and the pads' own sounds at ${w} by ${hh} (${m.form} form): no sideways scroll, no target under ${m.t.min} px, no key over another, no word cut`, m.sw <= m.cw && m.t.small.length === 0 && m.keys.out.length === 0, [...m.t.small, ...m.keys.out].join('; ') || `${m.t.n} targets, page ${m.sw} by ${m.sh}`);
      await shot(page, `tab-${name}-${w}x${hh}`, { fullPage: true });
    }
  } catch (err) {
    say('the tab run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  } finally {
    say('no script errors (tab)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
  if (can) await realDialog(type, launch, h, say);
}

/** The browser's own dialog, answered by Chromium itself: only its full form has one, and only where it is installed. @param {any} type @param {any} launch @param {any} h @param {(what: string, ok: any, detail?: any) => void} say */
async function realDialog(type, launch, { ready, until, URL_ }, say) {
  const TITLE = 'A tab of the test';
  const browser = await type.launch({ ...launch, channel: 'chromium', args: [...(launch.args ?? []), `--auto-select-tab-capture-source-by-title=${TITLE}`] }).catch(() => null);
  if (!browser) return say('the browser\'s own dialog: the full Chromium is not installed here, so it was not tried', true);
  try {
    const context = await browser.newContext();
    const other = await context.newPage();
    await other.setContent(`<title>${TITLE}</title><p>Another tab</p>`);
    const page = await context.newPage();
    await page.goto(`${URL_}?level=1`);
    await ready(page);
    await page.evaluate(() => window.patchdeck.useSetup({ level: 0, name: 'Tab', modules: [{ id: 'tab:A', type: 'tab', deck: 'A' }, { id: 'master', type: 'master', in: 'tab:A' }] }, 0));
    await page.locator('[module="tab:A"] dj-button[name="open"] button').click();
    const state = await until(page, () => ((l) => (l.state === 'open' || l.why) && { state: l.state, why: l.why, name: l.name, silent: l.applied?.suppressLocalAudioPlayback })(window.patchdeck.rig.get('tab:A').live), null, 15000).then((r) => r.jsonValue(), (err) => String(err));
    say('the browser\'s own dialog, answered for the test by Chromium: another tab opens, and it no longer plays by itself', state.state === 'open' && state.silent === true, state);
  } catch (err) {
    say('the browser\'s own dialog', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
}
