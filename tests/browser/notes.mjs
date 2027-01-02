// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Written notes in real browsers, by hand as a person does it (the part "notes" of tests/browser/run.mjs): Write from the menu,
// keys and pads tapped, what is written shown as bars and as sheet music, played again, saved as a file another program reads,
// opened again, printed, kept over a reload, cleared. WebKit has no sound on Windows, so no instrument
// either: there the pads' notes are written and shown all the same.
import { readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { midiFile, readMidi } from '@chethandvg/web-audio-kit/midi-file.js';
import { readScore } from '@chethandvg/web-audio-kit/score.js';

/** Opens the sheet of written notes by the menu. */
const openNotes = async (page) => {
  await page.locator('.pd-menu').click();
  await page.locator('#sheet-menu [data-opens="sheet-notes"]').click();
  await page.locator('#sheet-notes [name="write"]').waitFor({ state: 'visible' });
};
const key = (page, name) => page.locator(`#sheet-notes button[name="${name}"]`);
/** What is written: each part's name with its notes. */
const written = (page) => page.evaluate(() => Object.fromEntries([...window.patchdeck.book.parts.values()].map((p) => [p.module || p.name, p.notes.map((n) => ({ ...n }))])));

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function notesRun(name, type, launch, h) {
  const { URL_, check, ready, until, sleep, soon } = h;
  const sounds = name !== 'webkit';
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, acceptDownloads: true, colorScheme: 'dark' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const others = [];
  page.on('request', (r) => !r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url()) && others.push(r.url()));
  try {
    await page.goto(URL_);
    await ready(page);
    if (sounds) {
      await page.locator('#first-play').tap();
      await until(page, () => window.patchdeck.sound && window.patchdeck.rig.get('deck:A').deck.playing);
    } else await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });

    await openNotes(page);
    const empty = await page.evaluate(() => ({ says: document.querySelector('.nt-none').checkVisibility(), play: document.querySelector('#sheet-notes [name="play"]').disabled }));
    await key(page, 'write').click();
    const on = await page.evaluate(() => ({ writes: window.patchdeck.book.writing, sheet: !!document.querySelector('dialog[open]'), lamp: document.getElementById('notes-on').checkVisibility() }));
    check(name, 'Write closes the sheet, so that one can play, and a key at the top says that it is on', empty.says && empty.play && on.writes && !on.sheet && on.lamp, JSON.stringify({ empty, on }));

    await page.locator('#dock [data-part="instrument"]').click();
    if (sounds) await until(page, () => window.patchdeck.rig.get('instrument').info && !window.patchdeck.rig.get('instrument').loading);
    const keys = page.locator('dj-instrument [name="keys"] button');
    const count = sounds ? await keys.count() : 0;
    for (const i of sounds ? [0, 2, 4, 2] : []) {
      await keys.nth(Math.min(i, count - 1)).tap();
      await sleep(260);
    }
    await page.locator('#dock [data-part="pads"]').click();
    for (const i of [0, 1, 2]) {
      await page.locator('dj-pads [name="pads"] button').nth(i).tap();
      await sleep(260);
    }
    const now = await written(page);
    const played = now.instrument ?? [];
    const tapped = played.length === (sounds ? 4 : 0) && now.pads?.length === 3 && (!sounds || (played[1].key === played[3].key && played[2].hz > played[0].hz));
    const [all, per] = sounds ? [7, '4,3'] : [3, '3'];
    check(name, 'every key and every pad that was tapped is written, in its order, each as long as it was held', tapped && now.pads.map((n) => n.drum).join() === 'kick,snare,hat-closed' && [...played, ...now.pads].every((n, i, list) => n.beats > 0 && (i === 0 || n.beat > list[i - 1].beat)), JSON.stringify(now).slice(0, 300));

    await page.locator('#notes-on').click();
    await key(page, 'write').click();
    await until(page, () => !window.patchdeck.book.writing && document.querySelectorAll('.nt-page .nt-note').length > 0);
    // all pages together show every note
    const shown = async (sel) => {
      while (!(await key(page, 'back').isDisabled())) await key(page, 'back').click();
      let n = 0;
      for (let i = 0; i < 40; i += 1) {
        n += await page.evaluate((s) => document.querySelectorAll(s).length, sel);
        if (await key(page, 'on').isDisabled()) return n;
        await key(page, 'on').click();
      }
      return n;
    };
    const bars = await shown('.nt-page .nt-note');
    const words = await page.evaluate(() => document.querySelector('.nt-page').getAttribute('aria-label'));
    check(name, 'the simple view shows every note, and says them in words', bars >= all && /\w+: .+\./.test(words), `${bars} bars; ${words}`);

    await page.evaluate(() => { const v = document.querySelector('#sheet-notes [name="view"]'); const k = [...v.querySelectorAll('[role="radio"], .dj-key')].at(-1); k.click(); });
    await until(page, () => !!document.querySelector('.nt-page[data-view="sheet"] svg .abcjs-note'), null, 15000);
    await sleep(200);
    while (!(await key(page, 'back').isDisabled())) await key(page, 'back').click();
    await sleep(200);
    const sheet = await page.evaluate(() => { const svg = document.querySelector('.nt-page svg'); const page_ = document.querySelector('.nt-page').getBoundingClientRect(); const r = svg.getBoundingClientRect(); const inside = [...svg.querySelectorAll('.abcjs-note')].every((n) => { const b = n.getBoundingClientRect(); return b.right <= page_.right + 1 && b.left >= page_.left - 1; }); return { w: r.width, page: page_.width, inside, n: svg.querySelectorAll('.abcjs-note').length }; });
    check(name, 'the sheet music is drawn inside the panel', sheet.w <= sheet.page + 1 && sheet.inside && sheet.n > 0, JSON.stringify(sheet));

    // one part alone
    await page.locator('#sheet-notes [name="part"]').selectOption({ index: 1 });
    await sleep(300);
    const one = await page.evaluate(() => window.patchdeck.notes.ids?.length);

    const save = async (act) => {
      await page.locator('#sheet-notes [data-opens="sheet-notes-save"]').click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.locator(`#sheet-notes-save [data-act="${act}"]`).click()]);
      const bytes = await readFile(await file.path());
      await page.locator('#sheet-notes-save [data-shuts]').click();
      return { name: file.suggestedFilename(), bytes };
    };
    const single = readMidi((await save('midi')).bytes);
    await page.locator('#sheet-notes [name="part"]').selectOption({ index: 0 });
    const midi = await save('midi');
    const file = await save('file');
    const back = readMidi(midi.bytes);
    const own = readScore(file.bytes.toString('utf8'));
    const counts = (s) => s.parts.map((p) => p.notes.length).join();
    check(name, 'the MIDI file and the notes file hold what was played, one part or all', one === 1 && single.parts.length === 1 && counts(back) === counts(own) && counts(own) === per && midi.name.endsWith('.mid') && file.name.endsWith('.json'), `${counts(back)} and ${counts(own)}; ${midi.name}, ${file.name}`);

    if (sounds) {
      await page.evaluate(() => { const s = window.patchdeck.sound; window.sentNotes = []; const send = s.engine.send.bind(s.engine); s.engine.send = (m, o) => { for (const x of [m].flat()) if (x.control === 'note_on' || x.control === 'hit') window.sentNotes.push(x); return send(m, o); }; });
      await key(page, 'play').click();
      const lit = await soon(page, () => [...window.patchdeck.rig.get('instrument').notes.values()].some((n) => n.level > 0.05), null, 12000).then(() => true, () => false);
      await until(page, () => !window.patchdeck.player.playing, null, 30000);
      const sent = await page.evaluate(() => window.sentNotes.map((m) => m.control));
      const problem = await page.evaluate(() => window.patchdeck.problem);
      check(name, 'Play plays them again on the desk: every key and every pad, and the keys light', lit && sent.filter((c) => c === 'note_on').length === 4 && sent.filter((c) => c === 'hit').length === 3 && !problem, `${sent.join()} ${problem}`);
    }

    // printed: the page is the sheet music alone
    await page.evaluate(() => { window.print = () => (window.printed = (window.printed ?? 0) + 1); });
    await page.locator('#sheet-notes [data-opens="sheet-notes-save"]').click();
    await page.locator('#sheet-notes-save [data-act="print"]').click();
    await until(page, () => window.printed === 1, null, 10000);
    await page.emulateMedia({ media: 'print' });
    const paper = await page.evaluate(() => ({ seen: [...document.body.children].filter((c) => c.checkVisibility()).map((c) => c.className), notes: document.querySelectorAll('.nt-print .abcjs-note').length, title: document.querySelector('.nt-print text')?.textContent ?? '' }));
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    check(name, 'Print gives the sheet music and nothing else', paper.seen.join() === 'nt-print' && paper.notes >= all && /20\d\d/.test(paper.title), JSON.stringify(paper));

    // a file of somebody else's, then the page opened again, then a new page
    await page.locator('#sheet-notes-save input[type="file"]').setInputFiles({ name: 'tune.mid', mimeType: 'audio/midi', buffer: midi.bytes });
    await until(page, () => window.patchdeck.book.parts.has('file:1'), null, 5000);
    await sleep(300);
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.book.count > 0, null, 8000);
    const kept = await page.evaluate(() => ({ n: window.patchdeck.book.count, title: window.patchdeck.book.title }));
    await page.evaluate(() => { document.getElementById('first').hidden = true; document.getElementById('frame').inert = false; });
    await openNotes(page);
    await page.locator('#sheet-notes [data-opens="sheet-notes-save"]').click();
    await page.locator('#sheet-notes-save input[type="file"]').setInputFiles({ name: 'none.mid', mimeType: 'audio/midi', buffer: Buffer.from('no music in here') });
    await until(page, () => /MIDI/.test(document.getElementById('toasts').textContent), null, 5000);
    const still = await page.evaluate(() => window.patchdeck.book.count);
    await page.locator('#sheet-notes-save [data-act="clear"]').click();
    const sure = await page.evaluate(() => window.patchdeck.book.count);
    await page.locator('#sheet-notes-save [data-act="clear"]').click();
    const gone = await page.evaluate(() => window.patchdeck.book.count);
    await page.locator('#sheet-notes [data-opens="sheet-notes-save"]').click();
    await page.locator('#sheet-notes-save [data-act="before"]').click();
    const again = await page.evaluate(() => window.patchdeck.book.count);
    check(name, 'what a new page took away comes back by one key', again === all, `${again}`);
    check(name, 'a MIDI file opens, the notes are there again after a reload, a file without notes changes nothing, and New page asks first', kept.n === all && still === all && sure === all && gone === 0, JSON.stringify({ kept, still, sure, gone }));
    // a link with notes in it: shown at once, played by the desk, and what stood there before is put aside
    const tune = midiFile({ schema: 'score@1', title: 'By link', tempo: [{ beat: 0, bpm: 120 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 4, parts: [{ name: 'Tune', role: 'lead', notes: [60, 64, 67].map((midi, i) => ({ beat: i, beats: 1, hz: 440 * 2 ** ((midi - 69) / 12), midi, velocity: 0.8, pan: 0 })) }], made_by: { software: 'a test', version: '1' } });
    await sleep(400); // both books are on their way to the device
    await page.goto('about:blank');
    await page.goto(`${URL_}#notes=${deflateRawSync(tune).toString('base64url')}`);
    await ready(page);
    await until(page, () => document.getElementById('sheet-notes').open && document.querySelectorAll('.nt-page .nt-note').length === 3, null, 8000);
    const link = await page.evaluate(() => ({ title: window.patchdeck.book.title, hash: location.hash, before: window.patchdeck.notes.before?.parts.flatMap((p) => p.notes).length }));
    let played3 = true;
    if (sounds) {
      await key(page, 'play').click();
      played3 = await soon(page, () => window.patchdeck.player.playing, null, 12000).then(() => true, () => false);
      await until(page, () => !window.patchdeck.player.playing, null, 20000);
    }
    await page.goto('about:blank');
    await page.goto(`${URL_}#notes=nothing`);
    await ready(page);
    await until(page, () => document.getElementById('toasts').textContent.length > 20, null, 8000);
    const broken = await page.evaluate(() => window.patchdeck.book.count);
    check(name, 'a link brings its notes, the desk plays them, the earlier ones are put aside, and a broken link changes nothing', link.title === 'By link' && link.hash === '' && link.before === all && played3 && broken === 3, JSON.stringify({ link, played3, broken }));
    check(name, 'no script error, and nothing is asked of another server', !errors.length && !others.length, [...errors, ...others].join(' | '));
  } finally {
    await browser.close();
  }
}
