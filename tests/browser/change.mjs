// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Changing written notes by hand in real browsers (the part "change" of tests/browser/run.mjs): a note picked with a finger, drawn
// with a mouse and, in Chromium, with a finger; its keys and the keyboard; a note added on an empty place; bars played twice, cut,
// copied and put on the beat; a part's sound; Undo back to the first state; and what was changed is there after a reload.

const hz = (key) => 440 * 2 ** ((key - 69) / 12);
const PIECE = { schema: 'score@1', title: 'To change', tempo: [{ beat: 0, bpm: 100 }], meter: [{ beat: 0, beats: 4, unit: 4 }], length_beats: 16, made_by: { software: 'a test', version: '1' }, parts: [
  { name: 'Tune', role: 'lead', notes: [60, 62, 64, 67, 69, 67, 64, 60].map((midi, i) => ({ beat: i, beats: 0.75, hz: hz(midi), midi, velocity: 0.8, pan: 0 })) },
  { name: 'Beat', role: 'drums', notes: Array.from({ length: 8 }, (_, i) => ({ beat: i, beats: 0.25, drum: i % 2 ? 'snare' : 'kick', velocity: 0.8, pan: 0 })) },
] };

/** What stands in the book: each part as [beat, key, beats], to a hundredth. */
const book = (page) => page.evaluate(() => Object.fromEntries([...window.patchdeck.book.parts.values()].map((p) => [p.name, p.notes.map((n) => [n.beat, n.drum ?? Math.round(69 + 12 * Math.log2(n.hz / 440)), n.beats].map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)).join('/'))])));
const key = (page, name) => page.locator(`#sheet-notes .nt-row5:not([hidden]) [data-change="${name}"]`);
const said = (page) => page.evaluate(() => document.querySelector('.nt-said').textContent);
/** The notes drawn on the page, how many bars it shows, and the view they are in. */
const drawnNotes = (page) => page.evaluate(() => ({ notes: document.querySelectorAll('.nt-page .nt-note').length, bars: window.patchdeck.notes.shown, view: window.patchdeck.notes.view.value, waits: !!document.querySelector('.nt-page .pd-wait') }));
/** The middle of a note's bar on the screen, and how long a beat is there. */
const where = (page, part, n) => page.evaluate(([p, i]) => {
  const el = document.querySelector(`.nt-note[data-part="${p}"][data-n="${i}"]`);
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  const svg = el.ownerSVGElement;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right, row: Number(document.querySelector('.nt-cell').getAttribute('height')), beat: ((svg.getBoundingClientRect().width - 84) / (window.patchdeck.notes.shown * 4)) };
}, [part, n]);
const turnTo = async (page, i) => {
  await page.evaluate((k) => [...document.querySelectorAll('#sheet-notes .nt-tools [role="radio"], #sheet-notes .nt-tools .dj-key')][k].click(), i);
  await page.waitForTimeout(80);
};

/** @param {string} name @param {any} type @param {any} launch @param {any} h */
export async function changeRun(name, type, launch, h) {
  const { URL_, check, ready, until, sleep } = h;
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 760, height: 900 }, hasTouch: true, colorScheme: 'dark' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const open = async (piece) => {
    await page.evaluate((p) => {
      document.getElementById('first').hidden = true;
      document.getElementById('frame').inert = false;
      if (p) window.patchdeck.book.take(p);
      const sheet = document.getElementById('sheet-notes');
      sheet.dispatchEvent(new CustomEvent('pd-opens'));
      sheet.showModal();
    }, piece);
    await until(page, () => document.querySelectorAll('.nt-page .nt-note').length > 0);
  };
  try {
    await page.goto(URL_);
    await ready(page);
    await open(PIECE);
    const first = await book(page);
    await page.locator('#sheet-notes [name="part"]').selectOption({ index: 1 });
    await page.locator('#sheet-notes button[name="change"]').click();
    const hint = await said(page);
    const off = await key(page, 'up').isDisabled();

    // a finger picks; the keys
    let at = await where(page, 0, 1);
    await page.touchscreen.tap(at.x, at.y);
    await sleep(60);
    const picked = await said(page);
    await key(page, 'up').click();
    await key(page, 'on').click();
    await key(page, 'longer').click();
    const keyed = (await book(page)).Tune;
    check(name, 'a tap picks a note and says it; its keys make it higher, later and longer', /Tap a note/.test(hint) && off && /^D4, bar 1, beat 2, length 0.75$/.test(picked) && keyed.includes('1.25/63/1') && keyed.length === 8, JSON.stringify({ hint, off, picked, keyed }));

    for (let i = 0; i < 3; i += 1) await key(page, 'undo').click();
    const back = await book(page);
    check(name, 'Undo takes the changes back one by one, and then rests', JSON.stringify(back) === JSON.stringify(first) && (await key(page, 'undo').isDisabled()), JSON.stringify(back));

    // a mouse draws it up two rows and along half a beat; its end makes it longer
    at = await where(page, 0, 2);
    await page.mouse.move(at.x - 4, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + at.beat * 0.2, at.y - at.row * 0.5, { steps: 3 });
    await page.mouse.move(at.x - 4 + at.beat * 0.5, at.y - at.row * 2, { steps: 4 });
    await page.mouse.up();
    await sleep(60);
    const drawn = (await book(page)).Tune;
    const from = await page.evaluate(() => { const r = document.querySelector('.nt-picked').getBoundingClientRect(); return { x: r.right - 3, y: r.top + r.height / 2 }; });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + at.beat * 0.5, from.y, { steps: 5 });
    await page.mouse.up();
    await sleep(60);
    const pulled = (await book(page)).Tune;
    check(name, 'drawn with the mouse a note goes up along the key and later, and its end makes it longer', drawn.includes('2.5/67/0.75') && pulled.includes('2.5/67/1.25'), JSON.stringify({ drawn, pulled }));

    if (name === 'chromium') {
      // the same with a finger: the first touch picks, the second draws
      at = await where(page, 0, 0);
      await page.touchscreen.tap(at.x, at.y);
      await sleep(80);
      at = await where(page, 0, 0);
      const cdp = await context.newCDPSession(page);
      const touch = (type_, x, y) => cdp.send('Input.dispatchTouchEvent', { type: type_, touchPoints: type_ === 'touchEnd' ? [] : [{ x, y }] });
      await touch('touchStart', at.x - 4, at.y);
      for (let i = 1; i <= 6; i += 1) await touch('touchMove', at.x - 4 + (at.beat * 0.25 * i) / 6, at.y - (at.row * i) / 6);
      await touch('touchEnd');
      await sleep(80);
      const finger = (await book(page)).Tune;
      check(name, 'drawn with a finger it goes the same way, and the page stays still under it', finger.includes('0.25/62/0.75'), JSON.stringify(finger));
      await key(page, 'undo').click();
    }

    // an empty place, by a tap; then the keyboard alone
    const before = (await book(page)).Tune.length;
    const empty = await page.evaluate(() => { const row = [...document.querySelectorAll('.nt-cell')].find((c) => c.dataset.row === 'A4'); row.scrollIntoView({ block: 'center' }); const r = row.getBoundingClientRect(); return { x: r.left + (r.width / (window.patchdeck.notes.shown * 4)) * 1.1, y: r.top + r.height / 2 }; });
    await page.touchscreen.tap(empty.x, empty.y);
    await sleep(60);
    const added = (await book(page)).Tune;
    check(name, 'a tap on an empty place adds a note there, as long as the last one', added.length === before + 1 && added.some((n) => n.startsWith('1/69/')), JSON.stringify(added));
    await page.evaluate(() => document.querySelector('.nt-page').focus());
    await page.keyboard.press('Delete');
    await page.keyboard.press('n');
    const typed = await said(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('-');
    const typedTo = (await book(page)).Tune;
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Control+z');
    const typedBack = (await book(page)).Tune;
    check(name, 'the keyboard alone does it too: picked, lower, later, shorter, deleted, taken back', /^C4, bar 1/.test(typed) && typedTo[0] === '0.25/59/0.5' && typedBack[0] === '0/60/0.75' && typedBack.length === before, JSON.stringify({ typed, typedTo, typedBack }));

    // bars, of the whole piece
    await page.locator('#sheet-notes [name="part"]').selectOption({ index: 0 });
    while (!(await key(page, 'undo').isDisabled())) await key(page, 'undo').click();
    await turnTo(page, 1);
    const bar = (i) => page.evaluate((k) => { const r = document.querySelector('.nt-page svg').getBoundingClientRect(); return { x: r.left + 84 + ((r.width - 84) / window.patchdeck.notes.shown) * (k + 0.5), y: Math.max(r.top + 60, document.querySelector('.nt-roll').getBoundingClientRect().top + 60) }; }, i);
    const tap = async (i) => { const p = await bar(i); await page.touchscreen.tap(p.x, p.y); await sleep(60); };
    await tap(1);
    const one = await said(page);
    const over = async (a, b) => { const [p, q] = [await bar(a), await bar(b)]; await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(q.x, q.y, { steps: 4 }); await page.mouse.up(); await sleep(60); };
    await over(0, 1);
    const two = await said(page);
    await key(page, 'repeat').click();
    const twice = await book(page);
    const seen = await drawnNotes(page);
    await key(page, 'remove').click();
    const cut = await book(page);
    const seenCut = await drawnNotes(page);
    check(name, 'a tap picks a bar, and sliding along picks all up to there; Repeat plays them twice, all parts together, and Cut takes them out again', /^Bar 2\./.test(one) && two === 'Bars 1 to 2' && twice.Tune.length === 16 && twice.Beat.length === 16 && twice.Tune[8] === '8/60/0.75' && JSON.stringify(cut) === JSON.stringify(first), JSON.stringify({ one, two, n: twice.Tune.length, cut }));
    check(name, 'what was done to the bars is seen on the page at once', seen.notes === Math.min(32, seen.bars * 8) && seenCut.notes === 16 && seen.view === 'simple' && !seen.waits, JSON.stringify({ seen, seenCut }));
    await tap(1);
    await key(page, 'copy').click();
    await tap(0);
    await key(page, 'put').click();
    await key(page, 'up').click();
    const put = await book(page);
    check(name, 'copied bars stand where they are put, and the picked bars go up; drums stay as they are', put.Tune.slice(0, 4).join() === '0/70/0.75,1/68/0.75,2/65/0.75,3/61/0.75' && put.Tune[4] === '4/69/0.75' && put.Beat.join() === first.Beat.join(), JSON.stringify(put));
    await page.evaluate(() => { const { book: b } = window.patchdeck; b.change({ parts: b.piece.parts.map((p) => ({ ...p, notes: p.notes.map((n, i) => ({ ...n, beat: Math.max(0, n.beat + (i % 2 ? 0.07 : -0.06)) })) })) }); });
    await tap(0);
    await key(page, 'more').click();
    await key(page, 'tidy').click();
    const tidy = await book(page);
    check(name, 'On the beat puts loose notes on the beat', tidy.Tune.every((n, i) => n.startsWith(`${i}/`)) && tidy.Beat.every((n, i) => n.startsWith(`${i}/`)), JSON.stringify(tidy));

    // the part: another sound, then away with it, then back
    await turnTo(page, 2);
    await page.locator('#sheet-notes [name="sound"]').selectOption('fluid-flute');
    const flute = await page.evaluate(() => { const [p] = window.patchdeck.book.parts.values(); return { name: p.name, sound: p.sound, program: window.patchdeck.book.programs()[p.name], desk: window.patchdeck.rig.get('instrument')?.controls.sound, chosen: window.patchdeck.notes.ids?.length }; });
    await key(page, 'away').click();
    const left = Object.keys(await book(page));
    await key(page, 'undo').click();
    const again = Object.keys(await book(page));
    check(name, 'another sound plays the part, here, on the desk and in the files; a part goes, and comes back', /flute/i.test(flute.name) && flute.sound === 'fluid-flute' && flute.program === 73 && flute.desk === 'fluid-flute' && flute.chosen === 1 && left.join() === 'Beat' && again.length === 2, JSON.stringify({ flute, left, again }));

    // Done: the panel is as before, the sheet music has the change, and it is kept
    await page.locator('#sheet-notes [data-change="done"]').click();
    const done = await page.evaluate(() => ({ tools: document.querySelector('.nt-tools').checkVisibility(), write: document.querySelector('#sheet-notes [name="write"]').checkVisibility(), role: document.querySelector('.nt-page').getAttribute('role'), first: window.patchdeck.book.first }));
    const last = await book(page);
    await sleep(400);
    await page.reload();
    await ready(page);
    await until(page, () => window.patchdeck.book.count > 0, null, 8000);
    const kept = await book(page);
    check(name, 'Done brings the panel back, and what was changed is there after a reload', !done.tools && done.write && done.role === 'img' && done.first === null && JSON.stringify(kept) === JSON.stringify(last), JSON.stringify({ done, same: JSON.stringify(kept) === JSON.stringify(last) }));
    check(name, 'no script error (change)', !errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}
