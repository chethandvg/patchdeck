// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Help and the guide (the part "help"; all three browsers): Help is a plain link, and a press of it shows the guide over the
// desk while the made-up music plays on (?demo); nothing of the guide was fetched before; Escape, pressed inside the guide,
// closes it, the focus is on Help again, and the next time it opens where it was read; it wears a colour of the person's own too; Ctrl with a press opens the page of
// its own. The page alone: every word is there with no script; at seven sizes nothing scrolls sideways and no table or picture
// is cut; every picture is drawn, stands still, takes no focus and is told by its name; it wears the body colour chosen at the
// desk; what it says of this browser is what the app finds; no word that is not a table's; and (Chromium) it opens with no
// network after a first visit to the desk.
import { bareWords, openNames } from '../text-check.mjs';
import { builtInSeeds } from '../theme-seeds.mjs';

const SIZES = [[320, 700], [390, 844], [768, 1024], [1280, 800], [1920, 1080], [3440, 1080], [1080, 1920]];
const DRAWN = () => 'drawn' in (document.documentElement?.dataset ?? {}); // (a page that only begins has no element yet)
/** Every picture: its name, whether each canvas in it has something on it, and whether a hand or the focus could reach in. */
const PICTURES = () => [...document.querySelectorAll('[data-picture]')].map((place) => ({
  name: place.dataset.picture,
  told: place.getAttribute('role') === 'img' && !!place.getAttribute('aria-label'),
  shut: !!place.querySelector('dj-stage')?.inert,
  tall: Math.round(place.getBoundingClientRect().height),
  // (the Space's canvas holds only the lines behind sounds that move)
  bare: place.dataset.picture === 'space' ? 0 : [...place.querySelectorAll('canvas')].filter((c) => c.offsetWidth && !c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v)).length,
  broken: place.querySelectorAll('[data-dj-broken]').length,
}));

/**
 * @param {string} name The browser.
 * @param {import('playwright').BrowserType} type
 * @param {object} launch
 * @param {Record<string, any>} h The runner's helpers (run.mjs).
 */
export async function helpRun(name, type, launch, h) {
  const { check, until, drawn, shot, URL_ } = h;
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  /** @type {string[]} */
  const asked = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname.split('/').at(-1) ?? ''));
  const ofGuide = () => asked.filter((f) => /^(guide|pictures)[.-]/.test(f));
  try {
    // --- Help over the desk ---
    await page.goto(`${URL_}?demo`);
    await until(page, () => window.patchdeck?.ready);
    const menu = () => page.evaluate(() => { const d = document.getElementById('sheet-menu'); if (!d.open) (d.dispatchEvent(new CustomEvent('pd-opens')), d.showModal()); });
    await menu();
    await page.evaluate(() => { const t = document.getElementById('theme'); t.value = 'clay'; t.dispatchEvent(new Event('input')); });
    const before = ofGuide();
    const help = page.locator('pd-help > a');
    await help.focus();
    await page.keyboard.press('Enter');
    const frame = await (await page.waitForSelector('pd-help dialog[open] iframe')).contentFrame();
    await until(frame, DRAWN);
    const beat = () => page.evaluate(() => window.patchdeck.rig.get('deck:A').deck.beat);
    const [a] = [await beat(), await drawn(page)];
    const b = await beat();
    const over = await frame.evaluate(() => ({ app: document.documentElement.hasAttribute('data-in-app'), way: document.querySelector('.gd-alone').checkVisibility(), theme: document.documentElement.dataset.djTheme }));
    check(name, 'Help shows the guide over the desk, which plays on; nothing of it was fetched before; it wears the desk\'s body colour', before.length === 0 && ofGuide().length > 0 && b > a && over.app && !over.way && over.theme === 'clay', JSON.stringify({ before, a, b, over }));
    await frame.evaluate(() => document.getElementById('looper').scrollIntoView());
    const read = await frame.evaluate(() => scrollY);
    await frame.focus('nav a');
    await frame.evaluate(() => document.getElementById('looper').scrollIntoView());
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('pd-help :is(dialog[open], iframe)')); // the page in it goes a moment after the dialog
    const back = await page.evaluate(() => ({ focus: document.activeElement?.closest('pd-help') !== null, frames: document.querySelectorAll('pd-help iframe').length }));
    await page.keyboard.press('Enter');
    const again = await (await page.waitForSelector('pd-help dialog[open] iframe')).contentFrame();
    await until(again, DRAWN);
    const there = await until(again, (y) => scrollY > 0 && Math.abs(scrollY - y) < 100, read).then(() => true, () => false);
    await page.click('pd-help dialog [name="close"]');
    // a body colour of the person's own (themes.js): the guide wears it as the desk does
    const mine = () => ({ name: document.documentElement.dataset.djTheme ?? '', body: getComputedStyle(document.documentElement).getPropertyValue('--seed-body'), radius: getComputedStyle(document.documentElement).getPropertyValue('--seed-radius') });
    await page.evaluate((seeds) => { const own = window.patchdeck.themes.add('Mine', seeds); const t = document.getElementById('theme'); t.value = own.id; t.dispatchEvent(new Event('input')); }, { ...builtInSeeds().putty, '--seed-radius': '3px' });
    await page.waitForTimeout(400); // the choice is kept a moment after it is made, and the guide wears what is kept
    await page.keyboard.press('Enter'); // Help has the focus again
    const dressed = await (await page.waitForSelector('pd-help dialog[open] iframe')).contentFrame();
    await until(dressed, DRAWN);
    const wears = [await page.evaluate(mine), await dressed.evaluate(mine)];
    await page.evaluate(() => { const t = document.getElementById('theme'); t.value = 'clay'; t.dispatchEvent(new Event('input')); });
    await page.click('pd-help dialog [name="close"]');
    check(name, 'the guide wears a body colour of the person\'s own', wears[1].radius === '3px' && JSON.stringify(wears[0]) === JSON.stringify(wears[1]), JSON.stringify(wears));
    check(name, 'Escape inside the guide closes it, the focus is on Help again, and it opens the next time where it was read', back.focus && back.frames === 0 && read > 0 && there, JSON.stringify({ back, read, there }));
    if (name !== 'webkit') {
      const [own] = await Promise.all([context.waitForEvent('page'), help.click({ modifiers: ['ControlOrMeta'] })]);
      await own.waitForLoadState();
      check(name, 'Ctrl with a press opens the guide on a page of its own', new URL(own.url()).pathname.endsWith('/guide.html') && !(await page.evaluate(() => document.querySelector('pd-help dialog')?.open)), own.url());
      await own.close();
    }

    // --- the page alone ---
    await page.goto(`${URL_}guide.html`);
    await until(page, DRAWN);
    const cut = [];
    for (const [w, tall] of SIZES) {
      await page.setViewportSize({ width: w, height: tall });
      await drawn(page);
      await drawn(page);
      const at = await page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        const out = [...document.querySelectorAll('.gd *')].filter((el) => !el.closest('dj-stage') && el.getClientRects().length && el.getBoundingClientRect().right > clientWidth + 1).map((el) => el.localName);
        const small = [...document.querySelectorAll('.gd a')].filter((el) => el.closest('nav, .gd-alone') && el.getBoundingClientRect().height < 43.5).map((el) => el.textContent);
        return { past: scrollWidth - clientWidth, out: out.slice(0, 3), small };
      });
      if (at.past > 0 || at.out.length || at.small.length) cut.push(`${w}: ${JSON.stringify(at)}`);
      await shot(page, `guide-${name}-${w}x${tall}`, { fullPage: true });
    }
    check(name, `the guide at ${SIZES.length} sizes: nothing scrolls sideways, nothing ends past the page, every way in it is a target of 44 px`, cut.length === 0, cut.join('; '));
    await page.setViewportSize({ width: 1280, height: 800 });
    await drawn(page);
    const pictures = await page.evaluate(PICTURES);
    const wrong = pictures.filter((p) => !p.told || !p.shut || p.bare || p.broken || p.tall < 80);
    check(name, 'every picture is drawn by the app\'s modules, told by its name, and out of reach of the hand and the focus', pictures.length >= 5 && wrong.length === 0, JSON.stringify(wrong.length ? wrong : pictures.map((p) => p.name)));
    const light = () => page.evaluate(() => [...document.querySelectorAll('[data-picture] canvas')].filter((c) => c.width).map((c) => c.toDataURL().length + c.toDataURL().slice(-80)).join());
    await page.evaluate(() => document.querySelector('[data-picture="drums"]').scrollIntoView());
    const still = [await light()];
    await page.waitForTimeout(300); // a window in which a live picture would have moved
    still.push(await light());
    check(name, 'the pictures stand still beside the text', still[0] === still[1]);
    const says = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-can]')].map((c) => [c.dataset.can, c.hasAttribute('data-yes')])));
    await page.goto(`${URL_}?demo`);
    await until(page, () => window.patchdeck?.ready);
    const finds = await page.evaluate((names) => Object.fromEntries(names.map((n) => [n, !!window.patchdeck.caps?.[n]])), Object.keys(says));
    check(name, 'what the guide says of this browser is what the app finds', JSON.stringify(says) === JSON.stringify(finds), JSON.stringify({ says, finds }));

    // --- its words ---
    await page.goto(`${URL_}guide.html?text=marked`);
    await until(page, DRAWN);
    const texts = await page.evaluate(() => {
      const out = [];
      const walk = document.createTreeWalker(document.getElementById('guide'), NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest('[data-picture], svg')) out.push({ text: walk.currentNode.data, where: walk.currentNode.parentElement.localName });
      return out;
    });
    // a name inside a text is a table's too: the text around it is read as one with it
    const paragraphs = await page.evaluate(() => [...document.querySelectorAll('.gd :is(h1, h2, h3, p, li, th, td, dt, dd, figcaption)')].filter((el) => !el.closest('[data-picture]') && !el.querySelector('p, li')).map((el) => ({ text: el.textContent, where: el.localName })));
    const bare = bareWords(paragraphs.filter((p) => p.text.trim() !== '–'));
    check(name, 'no word of the guide is not a table\'s, and none shows a name left open', texts.length > 200 && bare.length === 0 && openNames(texts).length === 0, bare.slice(0, 6).map((b) => `${b.where}: ${b.word}`).join('; ') || `${texts.length} texts`);

    // --- with no script, and with no network ---
    const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })).newPage();
    await plain.goto(`${URL_}guide.html`);
    const words = (await plain.locator('main').innerText()).length;
    const heads = await plain.locator('main h2').count();
    const empty = await plain.locator('.gd-desk:visible').count();
    check(name, 'with no script the guide has every word and every chapter, and no empty picture', words > 9000 && heads >= 12 && empty === 0, JSON.stringify({ words, heads, empty }));
    await plain.context().close();
    if (name === 'chromium') {
      await page.goto(URL_);
      await page.evaluate(() => navigator.serviceWorker.ready);
      await context.setOffline(true);
      const off = await context.newPage();
      await off.goto(`${URL_}guide.html`);
      const ok = await until(off, DRAWN).then(() => true, () => false);
      check(name, 'the guide opens with no network after one visit to the desk, its pictures too', ok && (await off.evaluate(PICTURES)).every((p) => !p.bare));
      await context.setOffline(false);
    }
  } catch (err) {
    check(name, 'help: the run finished', false, /** @type {any} */ (err).stack?.split('\n').slice(0, 4).join(' | '));
  }
  check(name, 'help: no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
