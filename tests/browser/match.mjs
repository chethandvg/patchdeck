// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Match, the deck's loudness switch (the part "match"; Chromium and Firefox with sound, WebKit, which has no sound on
// Windows, the page only). At level 2, and at level 1, where it shows too:
//   - without a track it is marked disabled, stays a tab stop, and its line and a press say why;
//   - three files of one sound at three levels, and the quietest with a burst at -1 dBFS every second, are analysed: the
//     list says each one's loudness, the one the meter reads from the file's own samples in Node (track-analysis,
//     ITU-R BS.1770), within 0.1 LU;
//   - Space and Enter switch it (aria-pressed), the engine's deck gets the gain of the rule (rig.js, matchMove), and the
//     line says the decibels; a quiet track is turned up, a very quiet one by the most Match adds, one whose peaks stand
//     high only until they reach the limiter's ceiling;
//   - what is heard, from every reading the engine sends of the master in two seconds: the two tracks, 11 dB apart as
//     they are, leave it within 0.5 dB of each other with Match on (one sound at two levels, so a decibel is a loudness
//     unit here);
//   - a loudness that arrives while Match is on is said; Match with no track says what it waits for; it stays on down
//     at level 1 and back; a reload reads the kept analyses and the list says the loudness again;
//   - at 320, 390 and 1280 px, at level 2 with tracks on both decks and at level 1 with a track, Match on: no sideways
//     scroll, no target under the least, no key over another, no word cut, the line clear of both keys, and Match in
//     the keyboard walk with its ring.
import { readFileSync } from 'node:fs';
import init from '@chethandvg/track-analysis/web';
import { analyzeChannels } from '@chethandvg/track-analysis/worker';
import { MATCH_MAX_BOOST_DB, matchGain, matchMove } from '../../src/rig.js';

/** The sound of every file: five partials on whole sixtieths of a second, so each of the engine's readings holds whole waves and its level stands still. */
const PARTS = [[120, 1], [240, 0.7], [480, 0.5], [1320, 0.35], [3540, 0.2]];
const sound = (level) => (/** @type {number} */ t) => (level / 2.75) * PARTS.reduce((s, [hz, g]) => s + g * Math.sin(2 * Math.PI * hz * t), 0);
/**
 * The files, loudest first: their names, and the sound of each, at a level (1 is the loudest the sound goes without
 * clipping); the last is the quietest with a burst of 2 ms at -1 dBFS every second, whose peaks stand far above its loudness.
 */
const FILES = [['match-loud.wav', sound(0.75)], ['match-soft.wav', sound(0.21)], ['match-quiet.wav', sound(0.06)], ['match-peaky.wav', (t) => (t % 1 < 0.002 ? 0.89 : sound(0.06)(t))]];
const SIZES = [[320, 700], [390, 844], [1280, 800]];
const said = (n) => n.toFixed(1).replace('-', '−'); // as the table writes a number: its own minus sign

/** The loudness the meter reads from a 16-bit stereo WAV's own samples (its 44-byte header skipped). @param {Buffer} wav */
function loudnessOf(wav) {
  const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) / 2);
  const channels = [0, 1].map((c) => Float32Array.from({ length: pcm.length / 2 }, (_, i) => pcm[2 * i + c] / 32768));
  return analyzeChannels(44100, channels).loudness;
}

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function matchRun(name, type, launch, h) {
  const { check, ready, until, sleep, drawn, sizeTo, layoutNow, keyboardWalk, analysed, rowOf, wavOf, SAID, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, what, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const withSound = name !== 'webkit';
  const browser = await type.launch(launch);
  say('browser (Match)', true, `${name} ${browser.version()}, Playwright, muted`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const at = (deck) => `dj-deck[module="deck:${deck}"]`;
  /** Match on a deck as the page shows it and as the rig and the engine hold it. */
  const match = (deck) => page.evaluate((d) => {
    const p = window.patchdeck;
    const el = document.querySelector(`dj-deck[module="deck:${d}"]`);
    const button = el.querySelector('dj-button[name="match"] button');
    const line = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    const made = p.sound?.made.get(`deck:${d}`);
    return {
      shown: button.getClientRects().length > 0,
      pressed: button.getAttribute('aria-pressed'),
      disabled: button.getAttribute('aria-disabled'),
      label: button.getAttribute('aria-label'),
      line: line?.querySelector('.dk-said')?.textContent ?? null,
      control: p.rig.get(`deck:${d}`).controls.match,
      gain: made ? p.sound.blocks.value(made.blocks[0], 'gain') : null,
    };
  }, deck);
  const level = async (n, words) => {
    await page.getByRole('radio', { name: words, exact: true }).click();
    await until(page, (l) => window.patchdeck.rig.setup.level === l && !window.patchdeck.sound?.pending, n, 15000);
    await drawn(page);
  };
  /** Presses a key of the keyboard on a deck's Match, focused as a Tab would. */
  const press = async (deck, key) => {
    await page.locator(`${at(deck)} dj-button[name="match"] button`).focus();
    await page.keyboard.press(key);
    await drawn(page);
  };
  /** Whether the status region (what a screen reader hears) comes to say these words: an announcement lands a moment after its press. */
  const hears = (words) => until(page, SAID, words, 5000).then(() => true, () => false);
  /**
   * The master's level over two seconds of sound, in dB: the mean power of every reading the engine sends in them, each
   * weighed by the frames it covers (a reading covers whole blocks, so a little more or less than a sixtieth of a second).
   */
  const heard = () => page.evaluate(() => new Promise((done) => {
    const s = window.patchdeck.sound;
    const block = s.made.get('master').blocks.at(-1);
    const from = s.engine.reading(block).frame;
    let [sum, n, last] = [0, 0, from];
    const off = s.engine.on('r', () => {
      const r = s.engine.reading(block);
      if (r.frame <= last) return;
      sum += r.rms * r.rms * (r.frame - last);
      n += 1;
      last = r.frame;
      if (last - from < 2 * s.ctx.sampleRate) return;
      off();
      done({ db: 10 * Math.log10(sum / (last - from)), n });
    });
  }));
  /** One deck alone at the master, from its track's start: the crossfader at its end, the other deck paused. */
  const alone = async (deck, other, end) => {
    await page.evaluate(([d, o, x]) => {
      const r = window.patchdeck.rig;
      r.get(`deck:${o}`).play(false);
      r.set('cross', 'value', x);
      const k = r.get(`deck:${d}`);
      k.deck.seek(k.deck.track.from);
      k.play(true);
    }, [deck, other, end]);
    await until(page, ([d, x]) => { const s = window.patchdeck.sound; const r = s.engine.reading(s.made.get(`deck:${d}`).blocks[0]); return s.blocks.value(s.made.get('cross').blocks[0], 'x') === x && r.rms > 0; }, [deck, end], 10000);
    await sleep(300); // the start's fade and the crossfader's glide have passed
  };
  try {
    await page.goto(`${URL_}?level=2`);
    await ready(page);
    // --- no track: disabled, a tab stop, and it says why ---
    const none = await match('A');
    say('level 2, no track: Match shows on the deck, off and marked disabled, named "Match loudness", and its line says it needs a track', none.shown && none.pressed === 'false' && none.disabled === 'true' && none.label === 'Match loudness' && none.line === 'Match needs a track on this deck' && none.control === false, none);
    await press('A', 'Enter');
    const refused = { said: await hears('Deck A: Match needs a track on this deck'), ...(await match('A')) };
    say('a press on it while it is disabled leaves it off and says why', refused.pressed === 'false' && refused.control === false && refused.said, refused);
    for (const [w, hh] of SIZES) {
      await sizeTo(page, w, hh);
      const m = await layoutNow(page);
      say(`level 2 with no tracks at ${w} by ${hh}: no sideways scroll, no target under ${m.t.min} px, no key over another, no word cut, nothing past its frame`, m.sw <= m.cw && m.t.small.length === 0 && m.keys.out.length === 0, `${m.sw} / ${m.cw}; ${m.t.small.join('; ') || `${m.t.n} targets`}; ${m.keys.out.join('; ') || `${m.keys.n} keys`}`);
    }
    await sizeTo(page, 1280, 800);
    const stops = await keyboardWalk(page);
    const stop = stops.filter((s) => s.kind === 'dj-button' && s.id.includes('|match|'));
    say('the keyboard walk reaches Match on both decks, with its focus ring, though it is disabled', stop.length === 2 && stop.every((s) => s.ring && s.shown), stop.map((s) => `${s.id} ring ${s.ring}`).join('; ') || `${stops.length} stops, none of Match`);
    await level(1, '1 Play');
    const one = await match('A');
    say('level 1, one deck: Match shows on it too, off and marked disabled, and its line says it needs a track', one.shown && one.pressed === 'false' && one.disabled === 'true' && one.line === none.line, one);
    await level(2, '2 Blend');
    if (!withSound) return;

    // --- the files: what the list says of each ---
    await init({ module_or_path: readFileSync(new URL('../../node_modules/@chethandvg/track-analysis/pkg/web/track_analysis_wasm_bg.wasm', import.meta.url)) });
    const files = FILES.map(([file, v]) => ({ name: file, mimeType: 'audio/wav', buffer: wavOf(12, v) }));
    const want = files.map((f) => loudnessOf(f.buffer));
    const [loud, soft] = want;
    await page.setInputFiles('pd-tracks input[name="pick"]', files);
    await page.click('#start button');
    await until(page, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending, null, 30000);
    for (const [file] of FILES) await analysed(page, file);
    await until(page, (names) => names.every((n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n)?.lufs !== undefined), FILES.map((f) => f[0]));
    const rows = await page.evaluate((names) => Promise.all(names.map(async (n) => {
      const p = window.patchdeck;
      const [id, e] = [...p.tracks.list.entries()].find(([, x]) => x.name === n);
      const li = [...document.querySelectorAll('pd-tracks li')].find((x) => x.querySelector('.pd-tr-name')?.textContent === n);
      return { lufs: e.lufs, peakDbfs: (await p.analyses.get(id)).peakDbfs, row: li.querySelector('.pd-tr-beat').textContent };
    })), FILES.map((f) => f[0]));
    /** How the rule moves file i (its loudness and peak as the page's analysis has them). */
    const moved = (i) => matchMove({ loudness: rows[i].lufs, peakDbfs: rows[i].peakDbfs });
    const gainOf = (i) => matchGain({ loudness: rows[i].lufs, peakDbfs: rows[i].peakDbfs });
    say('the list says each track\'s loudness after its tempo and key, the one the meter reads from the file in Node within 0.1 LU', rows.every((r, i) => Math.abs(r.lufs - want[i]) < 0.1 && r.row.endsWith(`, loudness ${said(r.lufs)} LUFS`)), rows.map((r, i) => `${r.row} (the page ${r.lufs.toFixed(3)}, Node ${want[i].toFixed(3)})`).join('; '));

    // --- the switch, by keys ---
    const load = async (file, deck) => {
      await rowOf(page, file).locator(`button[data-act="load"][data-deck="deck:${deck}"]`).click();
      await until(page, ([d, t]) => { const k = window.patchdeck.rig.get(`deck:${d}`).deck.track; return k.loaded && k.title === t && !!k.analysis; }, [deck, file.replace('.wav', '')], 30000);
      await drawn(page);
    };
    await load(FILES[0][0], 'A');
    await load(FILES[1][0], 'B');
    const ready0 = await match('A');
    say('with an analysed track on the deck Match can be switched: not disabled, and its line says it is off', ready0.disabled === 'false' && ready0.pressed === 'false' && ready0.line === 'Match off: each track plays at its own loudness' && ready0.gain === 1, ready0);
    await press('A', ' ');
    const on = await match('A');
    const down = `Match on: this track is turned down by ${said(-moved(0).db)} dB`;
    say('Space switches Match on: pressed, the engine\'s deck has the gain that brings the track to −18 LUFS, and the line says by how many dB', on.pressed === 'true' && on.control === true && on.gain === gainOf(0) && on.line === down && (await hears(`Deck A: ${down}`)), { ...on, want: gainOf(0), down });
    await press('A', 'Enter');
    const off = await match('A');
    say('Enter switches it off: the gain is 1 again, and the line and the announcement say so', off.pressed === 'false' && off.control === false && off.gain === 1 && off.line === ready0.line && (await hears(`Deck A: ${ready0.line}`)), off);

    // --- what is heard, at the master ---
    await alone('A', 'B', 0);
    const offA = await heard();
    await alone('B', 'A', 1);
    const offB = await heard();
    await page.click(`${at('B')} dj-button[name="match"] button`);
    await press('A', 'Enter');
    const up = await match('B');
    say('a mouse click switches Match on too; a quiet track is turned up, and the line says so', up.pressed === 'true' && up.gain === gainOf(1) && up.gain > 1 && up.line === `Match on: this track is turned up by ${said(moved(1).db)} dB`, up);
    await alone('B', 'A', 1);
    const onB = await heard();
    await alone('A', 'B', 0);
    const onA = await heard();
    const apart = { off: offA.db - offB.db, on: onA.db - onB.db, files: loud - soft, movedA: onA.db - offA.db, movedB: onB.db - offB.db, readings: [offA.n, offB.n, onA.n, onB.n] };
    say('at the master, from the engine\'s readings: the two tracks are as far apart as their files with Match off, and within 0.5 dB of each other with Match on; each moved by the rule\'s dB within 0.1', Math.abs(apart.off - apart.files) < 0.1 && Math.abs(apart.on) < 0.5 && Math.abs(apart.movedA - moved(0).db) < 0.1 && Math.abs(apart.movedB - moved(1).db) < 0.1 && Math.min(...apart.readings) >= 100, Object.fromEntries(Object.entries(apart).map(([k, v]) => [k, Array.isArray(v) ? v : +v.toFixed(3)])));
    await page.evaluate(() => ['A', 'B'].forEach((d) => window.patchdeck.rig.get(`deck:${d}`).play(false)));

    // --- the next track, an analysis that arrives, no track ---
    await load(FILES[2][0], 'A');
    const most = await match('A');
    say('the next track on the deck: Match stays on; a very quiet track is turned up by the most Match adds, and the line says so', most.pressed === 'true' && most.gain === 10 ** (MATCH_MAX_BOOST_DB / 20) && most.line === `Match on: this track is quiet. It is turned up by ${said(MATCH_MAX_BOOST_DB)} dB, the most Match adds`, most);
    // the page's own path for an analysis that arrives (main.js: sound.analysed): first the track without its loudness, then with it
    const id = await page.evaluate((n) => [...window.patchdeck.tracks.list.values()].find((e) => e.name === n).id, FILES[2][0]);
    await page.evaluate(async (i) => { const p = window.patchdeck; await p.sound.analysed(i, { ...(await p.analyses.get(i)), loudness: null }); }, id);
    await drawn(page);
    const waits = await match('A');
    await page.evaluate(async (i) => { const p = window.patchdeck; await p.sound.analysed(i, await p.analyses.get(i)); }, id);
    await drawn(page);
    const arrived = { said: await hears(`Deck A: ${most.line}`), ...(await match('A')) };
    say('Match on a track whose loudness is not known yet plays it as it is and says what it waits for; when the loudness arrives the gain goes to the engine and the change is said', waits.pressed === 'true' && waits.disabled === 'false' && waits.gain === 1 && waits.line === 'Match on: it starts once this deck has a track whose loudness is known' && arrived.gain === most.gain && arrived.line === most.line && arrived.said, { waits, arrived });
    await page.click(`${at('A')} dj-button[name="unload"] button`);
    await until(page, () => !window.patchdeck.rig.get('deck:A').deck.track.loaded);
    await drawn(page);
    const empty = await match('A');
    await press('A', 'Enter');
    const emptyOff = await match('A');
    say('the track unloaded: Match stays on for the next one and can still be switched off; off, it is disabled again', empty.pressed === 'true' && empty.disabled === 'false' && empty.gain === 1 && empty.line === waits.line && emptyOff.pressed === 'false' && emptyOff.disabled === 'true' && emptyOff.line === none.line, { empty, emptyOff });

    // --- a quiet track whose peaks stand high: turned up only until they reach the limiter's ceiling, and the line says so ---
    await load(FILES[3][0], 'A');
    await press('A', ' ');
    const peaky = await match('A');
    say('a quiet track whose peaks stand high is turned up only until they reach the limiter\'s ceiling (its gain the rule\'s), and the line says its peaks hold it', moved(3).held === 'peaks' && moved(3).db < MATCH_MAX_BOOST_DB && peaky.pressed === 'true' && peaky.gain === gainOf(3) && peaky.line === `Match on: this track is quiet. Its peaks let it be turned up by only ${said(moved(3).db)} dB`, { ...peaky, rule: moved(3), peakDbfs: rows[3].peakDbfs });

    // --- the levels, and the sizes (Match stays on for the next track) ---
    await load(FILES[0][0], 'A');
    /** At each size: the layout, and Match's line on each deck there whole, inside its deck and clear of both keys. */
    const sized = async (decks, what) => {
      for (const [w, hh] of SIZES) {
        await sizeTo(page, w, hh);
        const m = await layoutNow(page);
        const rowOk = await page.evaluate((ds) => ds.map((d) => {
          const el = document.querySelector(`dj-deck[module="deck:${d}"]`);
          const box = (sel) => el.querySelector(sel).getBoundingClientRect();
          const [line, key, unload, frame] = [box('.dk-match-say .dk-said'), box('dj-button[name="match"]'), box('dj-button[name="unload"]'), el.getBoundingClientRect()];
          const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
          const p = el.querySelector('.dk-match-say');
          return { deck: d, clear: !over(line, key) && !over(line, unload), inside: line.left >= frame.left - 1 && line.right <= frame.right + 1 && line.bottom <= frame.bottom + 1, whole: p.scrollWidth <= p.clientWidth + 1 && p.scrollHeight <= p.clientHeight + 1, key: `${Math.round(key.width)}x${Math.round(key.height)}`, line: `${Math.round(line.width)}x${Math.round(line.height)}` };
        }), decks);
        say(`${what} and Match on at ${w} by ${hh} (${m.form} form): no sideways scroll, no target under ${m.t.min} px, no key over another, no word cut; Match's line is whole, inside the deck and clear of both keys`, m.sw <= m.cw && m.t.small.length === 0 && m.keys.out.length === 0 && rowOk.every((r) => r.clear && r.inside && r.whole), `${m.sw} / ${m.cw}; ${m.t.small.join('; ') || `${m.t.n} targets`}; ${m.keys.out.join('; ') || `${m.keys.n} keys`}; ${JSON.stringify(rowOk)}`);
      }
      await sizeTo(page, 1280, 800);
    };
    await level(1, '1 Play');
    const below = await match('A');
    await sized(['A'], 'level 1 with an analysed track');
    await level(2, '2 Blend');
    const back = await match('A');
    say('down at level 1 Match shows and stays on (the engine keeps its gain), and back at level 2 too', below.shown && below.pressed === 'true' && below.control === true && below.gain === gainOf(0) && back.shown && back.pressed === 'true' && back.gain === below.gain, { below, back });
    await sized(['A', 'B'], 'level 2 with analysed tracks on both decks');

    // --- a reload: the kept analyses are read, and the list says the loudness again ---
    await page.reload();
    await ready(page);
    await until(page, (n) => window.patchdeck.tracks.list.size === n, FILES.length);
    const kept = await page.evaluate(async (names) => {
      const p = window.patchdeck;
      const out = [];
      for (const n of names) {
        const [id, e] = [...p.tracks.list.entries()].find(([, x]) => x.name === n);
        const li = [...document.querySelectorAll('pd-tracks li')].find((x) => x.querySelector('.pd-tr-name')?.textContent === n);
        out.push({ lufs: e.lufs, row: li.querySelector('.pd-tr-beat').textContent, state: p.analyses.state(id), form: (await p.analyses.get(id))?.form, loudness: (await p.analyses.get(id))?.loudness });
      }
      return { out, runs: p.analyses.runs };
    }, FILES.map((f) => f[0]));
    say('after a reload the list says each loudness again from what was kept, and no track is analysed again', kept.runs === 0 && kept.out.every((k, i) => k.state === 'done' && k.form === 3 && k.loudness === rows[i].lufs && k.lufs === rows[i].lufs && k.row === rows[i].row), kept);
  } catch (err) {
    say('the Match run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  } finally {
    say('no script errors (Match)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
}
