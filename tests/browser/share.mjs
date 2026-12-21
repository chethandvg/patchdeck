// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Save and share (the part "share" of tests/browser/run.mjs), at level 1, the smallest desk that shows it (level 2 where two
// decks must play). In Chromium, Firefox and WebKit (WebKit has no sound on Windows: what needs sound is left out there):
//   - Save file gives a download whose text is the desk's file exactly (toSaved in Node); a file opened through Open is shown
//     first in a dialog, the desk unchanged until the yes, and saving again after the yes gives the same text byte for byte,
//     its own name included;
//   - Save mine as a file first is offered only where a shared desk takes the place of one's own free desk, and saves that
//     desk (the one in use at Free, else the one kept on the device, exactly) under its own name, whatever Name says;
//   - Copy link: the link Node reads back is the same desk; a page opened with it asks first, its address has lost the part
//     after the # at once, Escape (Keep mine) leaves the desk as it was, and the focus goes back to the key that opened it; a
//     link Node made (its own deflate-raw) opens equal here, and this browser's links open equal in Node, so links made in
//     any of the three browsers open in the others;
//   - the QR code's canvas reads back (jsQR, in Node) as the link in all four built-in body colours; Save picture, then Open
//     with the picture (read by the page's worker), asks about the same desk;
//   - by ability: without CompressionStream a link is packed plain and still opens; without DecompressionStream a packed
//     link is refused in words; without getUserMedia there is no Camera key;
//   - on the small row (a browser that reports 4 GB) a full rig's link says what it leaves out and Load the rest gives
//     exactly what Node gives for that row; a take that is recording holds the load back, with words;
//   - a body colour of one's own opened by link is worn: the page's seeds are the file's, and saved again it is the same file;
//     one whose ink on body has 3 : 1 is refused with the pair and the ratio in words, and so is a light more colourful than
//     the built-in ones', one that pulses in a saturated red, and one stronger than theirs on the blue-yellow ramp, each
//     measured in the page; a built-in colour's file chooses its option; a file nested 20 000 deep is refused in words; at level 7 with two decks playing (WebKit: the desk
//     alone) the check of one's own colour, made in a hidden page of its own, keeps every gap between two frames under 250 ms;
//   - the part after the # never reaches the server (a server of the test's own logs every request); offline (Chromium) a
//     link still opens and a picture of a code is still read;
//   - hands: every control of the panel is reached by Tab; every control of the panel and of both dialogs (one table, which
//     must name each key the panel has) is worked by a key, by a click and (Chromium, a touch screen) by a finger, each
//     checked for what it does; targets of 44 px; at 320, 390 and 1280 px with the panel and with the dialog open nothing
//     scrolls sideways and no text is under 11 px; no script errors;
//   - (Chromium and Firefox) a shared desk loaded while two decks play: no late block, nothing refused;
//   - (Chromium) the camera: a browser of its own whose fake camera shows the code of a link reads it within 3 s, and every
//     track of the camera has ended once it closed.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';
import { serve } from '../../scripts/serve.mjs';
import { TABLE, engineLimits } from '../../src/device.js';
import { freeOf, fromSaved, toSaved } from '../../src/free.js';
import { pixelsOf, qrOf } from '../../src/qr.js';
import { Rig, kindOf } from '../../src/rig.js';
import { setupOf } from '../../src/setups.js';
import { fileNameOf, fromLink, fromText, toLink, toText } from '../../src/share.js';
import { seedsOf, themeFileOf } from '../../src/theme-file.js';
import { builtInSeeds } from '../theme-seeds.mjs';

const FILES = fileURLToPath(new URL('../results/files', import.meta.url));
const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
/** A body colour of one's own: putty's light and character, its body and ink turned to blue. */
const OWN = { '--seed-body': 'oklch(0.875 0.02 200)', '--seed-ink': 'oklch(0.29 0.035 220)', '--seed-light': '1', '--seed-lit': '0.46', '--dj-rest-l': '0.76', '--dj-light-c': '0.13', '--seed-radius': '10px', '--seed-thick': '7px', '--seed-grain': '0.5', '--seed-drop': '0.15', '--seed-slow': '260ms', '--seed-spring': 'cubic-bezier(0.3, 1.5, 0.5, 1)' };
/** One whose ink on its body is about 3 : 1: refused. */
const DIM = { ...OWN, '--seed-body': 'oklch(0.55 0.03 190)', '--seed-ink': 'oklch(0.8 0.03 190)' };

/** The page's camera, a stand-in in every browser: a canvas's own stream, which shows no code (so the camera's view stays open). */
const STAND_IN_CAMERA = () => {
  if (!navigator.mediaDevices) return;
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
    configurable: true,
    value: async () => {
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 48 });
      c.getContext('2d').fillRect(0, 0, 64, 48);
      return c.captureStream(5);
    },
  });
};
/** The desk a page holds, as the file would say it and as it plays: every module's id, power and controls. */
const DESK = () => JSON.stringify([...window.patchdeck.rig.modules.values()].map((m) => [m.id, m.on, { ...m.controls, route: undefined, sink: undefined }]));
const ASKING = () => !!document.querySelector('pd-share dialog[name="ask"]')?.open;
const SAID = () => `${document.querySelector('pd-share [name="msg"]')?.textContent ?? ''} | ${document.getElementById('status')?.textContent ?? ''}`;

/** A y4m video of a QR code (the fake camera's file): 640 by 480, its code in the middle, black on white. @param {string} link */
function videoOf(link) {
  const code = /** @type {any} */ (qrOf(link));
  const [w, h] = [640, 480];
  const k = Math.floor(440 / (code.size + 8));
  const { pixels, side } = pixelsOf(code, k, [0, 0, 0], [255, 255, 255]);
  const y = Buffer.alloc(w * h, 255);
  for (let r = 0; r < side; r += 1) for (let c = 0; c < side; c += 1) y[(r + (h - side) / 2) * w + c + (w - side) / 2] = pixels[(r * side + c) * 4];
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, Buffer.alloc(w * h / 2, 128)]);
  const file = `${FILES}/share-code.y4m`;
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F10:1 Ip A1:1 C420jpeg\n`), frame, frame, frame]));
  return file;
}

/** What a canvas of the page shows, read as the page's worker reads a picture (jsQR), in Node. */
async function canvasText(page) {
  const { data, w, h } = await page.evaluate(() => {
    const c = /** @type {HTMLCanvasElement} */ (document.querySelector('pd-share canvas[name="code"]'));
    return { data: [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data], w: c.width, h: c.height };
  });
  const found = jsQR(Uint8ClampedArray.from(data), w, h);
  return found ? new TextDecoder().decode(Uint8Array.from(found.binaryData)) : null;
}

/**
 * @param {string} name The browser's name.
 * @param {any} type Playwright's browser type.
 * @param {object} launch Its launch options.
 * @param {any} h The runner's helpers.
 */
export async function shareRun(name, type, launch, h) {
  const { check, ready, until, sleep, smallTargets, keyboardWalk, sizeTo, URL_ } = h;
  const say = (what, ok, detail = '') => check(name, `share: ${what}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
  const sound = name !== 'webkit';
  const browser = await type.launch(launch);
  const errors = [];
  /** A page of its own on a browser that kept nothing; `init`: what it finds there first. */
  const fresh = async (options = {}, ...init) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, ...options });
    for (const script of init) await context.addInitScript(script);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page };
  };
  const open = async (page, address = `${URL_}?level=1`) => {
    await page.goto(address);
    await ready(page);
  };
  const panel = async (page) => {
    if (!(await page.evaluate(() => document.querySelector('pd-share details').open))) await page.click('pd-share summary');
  };
  const key = (page, k) => page.locator(`pd-share button[name="${k}"]`);
  /** The download a press of `k` gives, as text (or its bytes). */
  const saved = async (page, k, bytes = false) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), key(page, k).click()]);
    const file = readFileSync(/** @type {string} */ (await dl.path()));
    return { name: dl.suggestedFilename(), text: bytes ? '' : file.toString('utf8'), bytes: file };
  };
  /** Waits until the dialog asks; one that does not says what the page said instead. */
  const asked = (page) => until(page, ASKING, null, 10000).catch(async (err) => {
    throw new Error(`no question came: ${await page.evaluate(SAID).catch(() => '')} (${err.message.split('\n')[0]})`);
  });
  const pick = (page, file, mime, buffer) => page.setInputFiles('pd-share input[name="file"]', { name: file, mimeType: mime, buffer });
  /** Waits for `fn` in the page: true once it holds, false after 5 s. */
  const holds = (page, fn, arg = null) => until(page, fn, arg, 5000).then(() => true, () => false);
  /** Waits for an event of the page (a download, a file chooser): it, or null after 5 s. */
  const event = (page, what) => page.waitForEvent(what, { timeout: 5000 }).catch(() => null);
  const inPage = (page, fn, arg) => page.evaluate(fn, arg);
  /** A desk of someone else's that opens at Free, its master at `level`, as a link. */
  const theirs = async (level) => {
    const v = toSaved(new Rig(freeOf(setupOf(1))), { name: 'Their desk' });
    return /** @type {string} */ (await toLink('setup', { ...v, modules: v.modules.map((m) => (m.id === 'master' ? { ...m, controls: { ...m.controls, level } } : m)) }, URL_));
  };
  const ask = async (page, level) => {
    await page.evaluate((l) => window.patchdeck.share.open(l), await theirs(level));
    await asked(page);
  };
  const closeAsk = (page) => page.evaluate(() => document.querySelector('pd-share dialog[name="ask"]').open && document.querySelector('pd-share button[name="no"]').click());
  const cameraOn = () => document.querySelector('pd-share dialog[name="cam"]').open && window.patchdeck.share.tracks.length > 0 && window.patchdeck.share.tracks.every((t) => t.readyState === 'live');
  const cameraOff = () => !document.querySelector('pd-share dialog[name="cam"]').open && window.patchdeck.share.tracks.every((t) => t.readyState === 'ended');
  const offeredCamera = (page) => page.evaluate(() => !document.querySelector('pd-share button[name="camera"]').hidden);
  /**
   * Every control of the panel and of its two dialogs, in one table: what it needs first (`ready`, which gives what `did` is
   * told), what to wait for while it is pressed (`wait`), what it does (`did`, true once done), how a key works it (`key`:
   * Enter, or an arrow on a choice) and where it is (`at`, by the hand; else the key of its name), what is put back after
   * (`after`), and whether this browser offers it (`offered`).
   * @type {Record<string, { at?: (hand: string) => string, key?: string, offered?: (page: any) => Promise<boolean>, ready?: (page: any, hand: string) => Promise<any>, wait?: (page: any) => Promise<any>, did: (page: any, before: any, got: any) => Promise<boolean>, after?: (page: any) => Promise<any> }>}
   */
  const CONTROLS = {
    summary: { at: () => 'pd-share summary', did: (page) => holds(page, () => !document.querySelector('pd-share details').open), after: (page) => panel(page) },
    what: {
      at: (hand) => (hand === 'key' ? 'pd-share dj-choice[name="what"] [role="radio"][aria-checked="true"]' : 'pd-share dj-choice[name="what"] [role="radio"] >> nth=1'),
      key: 'ArrowRight',
      ready: (page) => inPage(page, () => document.querySelector('pd-share dj-choice[name="what"] [role="radio"]').click()),
      did: (page) => holds(page, () => document.querySelector('pd-share dj-choice[name="what"]').value === 'theme' && document.querySelector('pd-share input[name="name"]').value !== window.patchdeck.rig.name),
      after: (page) => inPage(page, () => document.querySelector('pd-share dj-choice[name="what"] [role="radio"]').click()),
    },
    save: { wait: (page) => event(page, 'download'), did: async (page, _, dl) => !!dl && /^patchdeck-setup-.+\.json$/.test(dl.suggestedFilename()) },
    link: { ready: (page) => inPage(page, () => (document.querySelector('pd-share input[name="href"]').value = '')), did: (page) => holds(page, () => /#setup\.[zb]\./.test(document.querySelector('pd-share input[name="href"]').value)) },
    qr: { ready: (page) => inPage(page, () => (document.querySelector('pd-share [name="coded"]').hidden = true)), did: (page) => holds(page, () => !document.querySelector('pd-share [name="coded"]').hidden) },
    picture: {
      ready: async (page) => {
        await inPage(page, () => document.querySelector('pd-share button[name="qr"]').click());
        await holds(page, () => !document.querySelector('pd-share [name="coded"]').hidden);
      },
      wait: (page) => event(page, 'download'),
      did: async (page, _, dl) => !!dl && /\.png$/.test(dl.suggestedFilename()),
    },
    open: { wait: (page) => event(page, 'filechooser'), did: async (page, _, chooser) => !!chooser },
    camera: { offered: offeredCamera, did: (page) => holds(page, cameraOn), after: async (page) => (await inPage(page, () => document.querySelector('pd-share button[name="stop"]').click()), holds(page, cameraOff)) },
    stop: {
      offered: offeredCamera,
      ready: async (page) => (await inPage(page, () => document.querySelector('pd-share button[name="camera"]').click()), holds(page, cameraOn)),
      did: (page) => holds(page, cameraOff),
    },
    yes: {
      ready: async (page, hand) => {
        const level = { key: 0.21, click: 0.31, tap: 0.41 }[hand];
        await ask(page, level);
        return level;
      },
      did: (page, level) => holds(page, (l) => !document.querySelector('pd-share dialog[name="ask"]').open && window.patchdeck.rig.get('master').controls.level === l && window.patchdeck.rig.name === 'Their desk', level),
    },
    first: {
      ready: async (page) => (await ask(page, 0.22), page.evaluate(() => ({ name: window.patchdeck.rig.name, level: window.patchdeck.rig.get('master').controls.level }))),
      wait: (page) => event(page, 'download'),
      did: async (page, mine, dl) => {
        const value = dl && fromText(readFileSync(/** @type {string} */ (await dl.path()), 'utf8')).value;
        return !!value && dl.suggestedFilename() === fileNameOf('setup', mine.name) && value.name === mine.name && (value.modules.find((m) => m.id === 'master').controls?.level ?? kindOf('master').controls.level) === mine.level;
      },
      after: closeAsk,
    },
    no: { ready: async (page) => (await ask(page, 0.23), page.evaluate(() => window.patchdeck.rig.get('master').controls.level)), did: (page, was) => holds(page, (w) => !document.querySelector('pd-share dialog[name="ask"]').open && /Kept your own/.test(document.querySelector('pd-share [name="msg"]').textContent) && window.patchdeck.rig.get('master').controls.level === w, was) },
  };
  /** Each control of CONTROLS pressed by one hand (`key`, `click` or `tap`): [hand, control, true | false | 'not offered']. */
  const everyControl = async (page, hand) => {
    const out = [];
    for (const [control, c] of Object.entries(CONTROLS)) {
      await panel(page);
      if (c.offered && !(await c.offered(page))) {
        out.push([hand, control, 'not offered']);
        continue;
      }
      const before = await c.ready?.(page, hand);
      const waiting = c.wait?.(page);
      const target = page.locator(c.at?.(hand) ?? `pd-share button[name="${control}"]`);
      if (hand === 'key') {
        await target.focus();
        await page.keyboard.press(c.key ?? 'Enter');
      } else if (hand === 'click') await target.click();
      else await target.tap();
      out.push([hand, control, await c.did(page, before, await waiting).catch(() => false)]);
      await c.after?.(page);
    }
    return out;
  };
  const SMALL = engineLimits(TABLE.small, 48000);
  try {
    // --- a file: saved, opened, saved again ----------------------------------------------------------------------------
    const { context, page } = await fresh();
    await open(page);
    await panel(page);
    const first = await saved(page, 'save');
    const file = fromText(first.text);
    const want = toSaved(new Rig(setupOf(1)), { name: setupOf(1).name, level: 1 });
    say('Save file gives the desk\'s file exactly (as Node writes the level 1 desk)', 'value' in file && first.text === toText(want) && /^patchdeck-setup-.+\.json$/.test(first.name), { name: first.name, text: first.text.slice(0, 200) });
    await page.evaluate(() => window.patchdeck.rig.set('master', 'level', 0.3));
    const second = await saved(page, 'save');
    await page.evaluate(() => window.patchdeck.rig.set('master', 'level', 0.7));
    const before = await page.evaluate(DESK);
    // a level's desk under a name of its own keeps it: opened, then saved again, it is the same file
    const renamed = second.text.replace(`"name": "${setupOf(1).name}"`, '"name": "A shared desk"');
    await pick(page, second.name, 'application/json', Buffer.from(renamed));
    await asked(page);
    const during = await page.evaluate(DESK);
    await key(page, 'yes').click();
    await until(page, () => window.patchdeck.rig.get('master').controls.level === 0.3, null, 5000);
    const third = await saved(page, 'save');
    say('a file opened is shown first (the desk unchanged until the yes), and saved again after the yes it is the same text byte for byte, its own name included', renamed !== second.text && during === before && third.text === renamed, { same: third.text === renamed, name: fromText(third.text).value?.name });

    // --- a link: copied, read back, opened by a page; Escape keeps the desk; links between Node and this browser ---------
    await key(page, 'link').click();
    await until(page, () => /#setup\.[zb]\./.test(document.querySelector('pd-share input[name="href"]').value), null, 5000);
    const href = await page.inputValue('pd-share input[name="href"]');
    const back = await fromLink(href);
    say('Copy link: the link (from the page\'s own address, packed where the browser can) reads back in Node as the same desk', href.startsWith(URL_) && 'value' in back && toText(back.value) === renamed, href.slice(0, 80));
    const other = await context.newPage();
    other.on('pageerror', (e) => errors.push(e.message));
    await open(other, `${URL_}?level=1`);
    await other.goto(href);
    await ready(other);
    await asked(other);
    const opened = await other.evaluate(() => ({ hash: location.hash, href: location.href }));
    const untouched = await other.evaluate(DESK);
    await other.keyboard.press('Escape');
    await until(other, () => !document.querySelector('pd-share dialog[name="ask"]').open && /Kept your own/.test(document.querySelector('pd-share [name="msg"]').textContent), null, 5000);
    say('a page opened with a link asks first, its desk unchanged until a yes; the part after the # is gone from its address at once; Escape keeps the desk', opened.hash === '' && !opened.href.includes('#') && (await other.evaluate(DESK)) === untouched && !untouched.includes('"level":0.3'), opened);
    await other.close();
    const nodeLink = await toLink('setup', { ...want, modules: want.modules.map((m) => (m.id === 'master' ? { ...m, controls: { level: 0.25, limit: false } } : m)) }, URL_);
    await page.evaluate((l) => window.patchdeck.share.open(l), nodeLink);
    await asked(page);
    await key(page, 'yes').click();
    await until(page, () => window.patchdeck.rig.get('master').controls.level === 0.25, null, 5000);
    say('a link Node made (its own deflate-raw) opens here to the same desk', (await page.evaluate(() => [window.patchdeck.rig.get('master').controls.limit, location.hash])).join() === 'false,');

    // --- the QR code in the four body colours; its picture saved and opened ---------------------------------------------
    await panel(page);
    const read = [];
    for (const i of [1, 2, 3, 4]) {
      await page.click('#settings summary');
      await page.locator('#theme [role="radio"]').nth(i).click();
      await page.click('pd-share summary');
      await key(page, 'qr').click();
      await until(page, () => !document.querySelector('pd-share [name="coded"]').hidden, null, 5000);
      const text = await canvasText(page);
      const got = text === null ? null : await fromLink(text);
      read.push([i, got?.value?.modules?.find((m) => m.id === 'master')?.controls?.level === 0.25 ? 'read' : String(text).slice(0, 60)]);
    }
    say('the QR code reads back as the link in all four built-in body colours', read.every(([, ok]) => ok === 'read'), read);
    // the body colour as a file, in each of the four: it names its theme, and its seeds are the theme's (the colours in oklch,
    // from whatever form the packed style sheet wrote them in)
    const seeds = builtInSeeds();
    const colours = [];
    await key(page, 'link').click();
    await until(page, () => !document.querySelector('pd-share [name="linked"]').hidden, null, 5000);
    await page.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(1).click();
    const gone = await page.evaluate(() => [document.querySelector('pd-share [name="coded"]').hidden, document.querySelector('pd-share [name="linked"]').hidden]);
    say('when What changes, the code and the link of what was chosen before go', gone.every(Boolean), gone);
    for (const [i, theme] of [[1, 'olive'], [2, 'putty'], [3, 'graphite'], [4, 'clay']]) {
      await page.click('#settings summary');
      await page.locator('#theme [role="radio"]').nth(i).click();
      await page.click('pd-share summary');
      const got = fromText((await saved(page, 'save')).text);
      const read = 'value' in got ? seedsOf(got.value) : got;
      const lch = (css) => css.match(/[\d.]+/g).map(Number);
      const near = 'seeds' in read && ['--seed-body', '--seed-ink'].every((n) => lch(read.seeds[n]).every((v, k) => Math.abs(v - lch(seeds[theme][n])[k]) <= (k === 2 ? 0.5 : 0.002))) && ['--seed-lit', '--dj-rest-l', '--seed-light'].every((n) => Number(read.seeds[n]) === Number(seeds[theme][n]));
      colours.push([theme, read.named === theme && near ? 'same' : JSON.stringify(read).slice(0, 300)]);
    }
    // a code made of the body colour, then What back to the desk and a code of it: its picture is named as the desk's
    await key(page, 'qr').click();
    await until(page, () => !document.querySelector('pd-share [name="coded"]').hidden, null, 5000);
    await page.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(0).click();
    say('Body colour as a file, in each of the four: it names its theme, and its colours and light are the theme\'s', colours.every(([, ok]) => ok === 'same'), colours);
    await key(page, 'qr').click();
    await until(page, () => !document.querySelector('pd-share [name="coded"]').hidden, null, 5000);
    const picture = await saved(page, 'picture', true);
    await page.evaluate(() => window.patchdeck.rig.set('master', 'level', 0.9));
    await pick(page, picture.name, 'image/png', picture.bytes);
    await asked(page);
    const fromPicture = await page.evaluate(() => window.patchdeck.share.last?.value?.modules?.find((m) => m.id === 'master')?.controls?.level);
    await key(page, 'no').click();
    say('Save picture, then Open with the picture: the page\'s worker reads the code, and the dialog asks about the same desk; the picture is named after the desk its code holds', /^patchdeck-setup-.+\.png$/.test(picture.name) && picture.bytes.subarray(1, 4).toString() === 'PNG' && fromPicture === 0.25, { file: picture.name, level: fromPicture });

    // --- hands: Tab, keys, the dialog's focus, targets, sizes -----------------------------------------------------------
    await page.evaluate(() => document.querySelector('#settings').open = false);
    await panel(page);
    const stops = await keyboardWalk(page, 60);
    const ids = stops.map((s) => s.id);
    const labels = { summary: 'save and share', radio: 'dj-choice|what', name: 'name', save: 'save file', link: 'copy link', qr: 'qr code', picture: 'save picture', open: 'open a file', ...((await key(page, 'camera').isVisible()) && { camera: 'camera' }) };
    const reached = Object.keys(labels).filter((part) => !ids.some((id) => id.startsWith('header|') && id.toLowerCase().includes(labels[part])));
    say('every control of the panel is reached by Tab, each with its focus ring', reached.length === 0 && stops.filter((s) => s.id.startsWith('header|')).every((s) => s.ring), { missing: reached, stops: ids });
    await key(page, 'qr').focus();
    await page.keyboard.press('Enter');
    await key(page, 'open').focus();
    await page.evaluate((t) => window.patchdeck.share.open(t), second.text);
    await asked(page);
    const focusIn = await page.evaluate(() => document.activeElement?.getAttribute('name'));
    await page.keyboard.press('Shift+Tab');
    const next = await page.evaluate(() => document.activeElement?.getAttribute('name'));
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('pd-share dialog[name="ask"]').open, null, 5000);
    const back2 = await page.evaluate(() => document.activeElement?.getAttribute('name'));
    say('the dialog takes the focus on Keep mine, Shift+Tab stays in it, Escape closes it and the focus goes back to the key that opened it', focusIn === 'no' && ['yes', 'first', 'no'].includes(next) && back2 === 'open', { focusIn, next, back: back2 });
    await page.evaluate((t) => window.patchdeck.share.open(t), second.text);
    await asked(page);
    await key(page, 'yes').focus();
    await page.keyboard.press('Space');
    const spaced = await until(page, () => !document.querySelector('pd-share dialog[name="ask"]').open && window.patchdeck.rig.get('master').controls.level === 0.3, null, 5000).then(() => true, () => false);
    say('Space on the dialog\'s yes loads the desk', spaced, await page.evaluate(() => ({ open: document.querySelector('pd-share dialog[name="ask"]').open, level: window.patchdeck.rig.get('master').controls.level, focus: document.activeElement?.getAttribute('name'), said: document.querySelector('pd-share [name="msg"]').textContent })));
    if (!spaced) await key(page, 'no').click().catch(() => {});
    const sizes = [];
    for (const [w, hh] of [[320, 700], [390, 844], [1280, 800]]) {
      await sizeTo(page, w, hh);
      await panel(page);
      await key(page, 'qr').click();
      const withPanel = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      const t1 = await smallTargets(page, 'pd-share');
      await page.evaluate((t) => window.patchdeck.share.open(t), second.text);
      await asked(page);
      const withDialog = await page.evaluate(() => {
        const small = [];
        for (const el of document.querySelectorAll('pd-share *')) {
          if (!el.getClientRects().length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
          if (parseFloat(getComputedStyle(el).fontSize) < 10.95) small.push(el.localName);
        }
        const d = document.querySelector('pd-share dialog[name="ask"]').getBoundingClientRect();
        return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, small, inside: d.left >= 0 && d.right <= innerWidth };
      });
      const t2 = await smallTargets(page, 'pd-share dialog');
      await key(page, 'no').click();
      sizes.push({ w, panel: withPanel, dialog: withDialog, small: [...t1.small, ...t2.small] });
    }
    say('at 320, 390 and 1280 px, with the panel and with the dialog open: no sideways scroll, no text under 11 px, no target under 44 px', sizes.every((s) => s.panel.sw === s.panel.cw && s.dialog.sw === s.dialog.cw && !s.dialog.small.length && s.dialog.inside && !s.small.length), sizes);
    await sizeTo(page, 1280, 800);
    await context.close();

    // every control of the panel and of both dialogs, by a key, a click and (Chromium, a touch screen) a finger: at Free, so a
    // desk that opens there offers Save mine as a file first; the camera is a stand-in that shows no code, so its view stays
    // open until Close
    {
      const handsAt = await fresh({ hasTouch: name === 'chromium' }, STAND_IN_CAMERA);
      const p = handsAt.page;
      await open(p, `${URL_}?level=0`);
      const keys = await p.evaluate(() => [...document.querySelectorAll('pd-share button[name]')].map((b) => b.getAttribute('name')));
      const unlisted = keys.filter((k) => !Object.hasOwn(CONTROLS, k));
      const worked = [];
      for (const hand of name === 'chromium' ? ['key', 'click', 'tap'] : ['key', 'click']) worked.push(...(await everyControl(p, hand)));
      const failed = worked.filter(([, , ok]) => ok === false);
      say(`every control of the panel and of both dialogs (${Object.keys(CONTROLS).join(', ')}) works by ${name === 'chromium' ? 'a key, a click and a finger' : 'a key and a click'}, each doing what it says`, !unlisted.length && !failed.length && worked.length > 0, { unlisted, failed, notOffered: worked.filter(([, , ok]) => ok === 'not offered').map(([h, c]) => `${h} ${c}`) });
      await handsAt.context.close();
    }

    // --- Save mine as a file first: offered only where a shared desk takes the place of one's own free desk; it saves that desk
    {
      const mineAt = await fresh();
      const p = mineAt.page;
      const kept = () => p.evaluate(() => new Promise((done) => {
        const r = indexedDB.open('patchdeck');
        r.onerror = () => done(null);
        r.onsuccess = () => {
          const q = r.result.transaction('settings').objectStore('settings').get('desk:free');
          q.onsuccess = () => (r.result.close(), done(q.result ?? null));
          q.onerror = () => done(null);
        };
      }));
      const offered = async (link) => {
        await p.evaluate((l) => window.patchdeck.share.open(l), link);
        await asked(p);
        return p.evaluate(() => !document.querySelector('pd-share button[name="first"]').hidden);
      };
      const theirLink = await theirs(0.5);
      await open(p);
      await panel(p);
      const firstVisit = await offered(theirLink); // at level 1, nothing of one's own at Free yet
      await key(p, 'no').click();
      // one's own free desk, changed and kept
      await open(p, `${URL_}?level=0`);
      await p.evaluate(() => window.patchdeck.rig.set('master', 'level', 0.33));
      let mine = null;
      for (const end = Date.now() + 10000; Date.now() < end && mine?.modules?.find((m) => m.id === 'master')?.controls?.level !== 0.33; await sleep(100)) mine = await kept();
      await panel(p);
      const atFree = await offered(theirLink);
      const inUse = await saved(p, 'first');
      await key(p, 'no').click();
      // at a level, with What on Body colour (Name says the colour's name): the kept desk, exactly, under its own name
      await open(p);
      await panel(p);
      await p.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(1).click();
      const levelsOwn = await offered(/** @type {string} */ (await toLink('setup', want, URL_))); // a level's desk takes the place of none
      await key(p, 'no').click();
      const atLevel = await offered(theirLink);
      const keptNow = await kept();
      const keptFile = await saved(p, 'first');
      await key(p, 'yes').click();
      const loaded = await until(p, () => window.patchdeck.rig.name === 'Their desk' && window.patchdeck.rig.setup?.level === 0, null, 10000).then(() => true, async () => JSON.stringify(await p.evaluate(() => [window.patchdeck.rig.name, window.patchdeck.rig.setup?.level, document.querySelector('pd-share [name="msg"]').textContent])));
      const said = { firstVisit, atFree, levelsOwn, atLevel, loaded, inUse: inUse.name, kept: keptFile.name, keptName: keptNow?.name, keptLevel: keptNow?.modules?.find((m) => m.id === 'master')?.controls?.level };
      say('Save mine as a file first: offered only where a shared desk takes the place of one\'s own free desk (not on a first visit, not for a level\'s desk); it saves that desk (the one in use at Free, else the kept one, exactly) under its own name, whatever Name says; Load this desk then puts theirs at Free', !firstVisit && atFree && !levelsOwn && atLevel && loaded === true && fromText(inUse.text).value?.modules?.find((m) => m.id === 'master')?.controls?.level === 0.33 && said.keptLevel === 0.33 && keptFile.text === toText(keptNow) && keptFile.name === fileNameOf('setup', keptNow.name), said);
      await mineAt.context.close();
    }

    // --- by ability ----------------------------------------------------------------------------------------------------
    {
      const plain = await fresh({}, () => {
        delete window.CompressionStream;
      });
      await open(plain.page);
      await panel(plain.page);
      await key(plain.page, 'link').click();
      await until(plain.page, () => /#setup\.b\./.test(document.querySelector('pd-share input[name="href"]').value), null, 5000);
      const link = await plain.page.inputValue('pd-share input[name="href"]');
      await plain.page.evaluate((l) => window.patchdeck.share.open(l), link);
      await asked(plain.page);
      say('without CompressionStream the link is packed plain (b) and still opens', link.includes('#setup.b.'));
      await plain.context.close();
      const noInflate = await fresh({}, () => {
        delete window.DecompressionStream;
      });
      await open(noInflate.page);
      await noInflate.page.evaluate((l) => window.patchdeck.share.open(l), nodeLink);
      await until(noInflate.page, () => /cannot unpack it/.test(document.querySelector('pd-share [name="msg"]').textContent), null, 5000);
      say('without DecompressionStream a packed link is refused in words, and nothing is asked', !(await noInflate.page.evaluate(ASKING)));
      await noInflate.context.close();
      const noCamera = await fresh({}, () => {
        if (navigator.mediaDevices) Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: undefined });
      });
      await open(noCamera.page);
      const camera = await noCamera.page.evaluate(() => [document.querySelector('pd-share button[name="camera"]').hidden, window.patchdeck.caps.camera]);
      say('without getUserMedia there is no Camera key', camera[0] === true && camera[1] === false, camera);
      await noCamera.context.close();
    }

    // --- the small row: the rest; a recording take holds the load back -----------------------------------------------
    {
      const full = toSaved(new Rig(setupOf(7)), { level: 7 });
      const fullLink = /** @type {string} */ (await toLink('setup', full, URL_));
      const rest = /** @type {any} */ (fromSaved(full, SMALL));
      const small = await fresh({}, () => Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 4, configurable: true }));
      await open(small.page);
      await small.page.evaluate((l) => window.patchdeck.share.open(l), fullLink);
      await asked(small.page);
      const left = await small.page.evaluate(() => [document.querySelector('pd-share [name="left"]').textContent, document.querySelector('pd-share button[name="yes"]').textContent]);
      await small.page.evaluate(() => (window.patchdeck.recorder.state.recording = true));
      await key(small.page, 'yes').click();
      await sleep(300); // a press that does nothing: what the desk holds a moment later
      const held = [await small.page.evaluate(() => document.querySelector('pd-share [name="note"]').textContent), await small.page.evaluate(() => [...window.patchdeck.rig.modules.keys()].length), await small.page.evaluate(ASKING)];
      await small.page.evaluate(() => (window.patchdeck.recorder.state.recording = false));
      await key(small.page, 'yes').click();
      await until(small.page, (n) => window.patchdeck.rig.modules.size === n, rest.setup.modules.length, 10000);
      const got = await small.page.evaluate(() => [...window.patchdeck.rig.modules.values()].map((m) => m.id).sort());
      say('on the small row a full rig\'s link says what it leaves out, and Load the rest gives exactly what Node gives for that row', /Deck D/.test(left[0]) && /This device holds 2 decks at most/.test(left[0]) && left[1] === 'Load the rest' && JSON.stringify(got) === JSON.stringify(rest.setup.modules.map((m) => m.id).sort()), { left, got: got.length, want: rest.setup.modules.length });
      say('a take that is recording holds a desk back, with words, and the dialog stays', /A take is being recorded/.test(held[0]) && held[1] === 2 && held[2] === true, held);
      await small.context.close();
    }

    // --- body colours ----------------------------------------------------------------------------------------------------
    {
      const colours = await fresh();
      const { page: p } = colours;
      await open(p);
      const ownLink = await toLink('theme', themeFileOf(OWN, 'Lagoon'), URL_);
      await p.goto(/** @type {string} */ (ownLink));
      await ready(p);
      await asked(p);
      await key(p, 'yes').click();
      const worn = await p.evaluate((names) => {
        const style = getComputedStyle(document.documentElement);
        return { seeds: Object.fromEntries(names.map((n) => [n, style.getPropertyValue(n).trim()])), choice: document.querySelector('#theme [aria-checked="true"]')?.textContent.trim() };
      }, Object.keys(OWN));
      const same = Object.entries(OWN).every(([k, v]) => worn.seeds[k] === v || Math.abs(Number(worn.seeds[k]) - Number(v)) < 1e-6);
      say('a body colour of one\'s own opened by link is worn: the page\'s seeds are the file\'s, and Body colour shows Your own', same && /Your own/.test(worn.choice ?? ''), worn);
      await panel(p);
      await p.locator('pd-share dj-choice[name="what"] [role="radio"]').nth(1).click();
      const again = await saved(p, 'save');
      say('a body colour of one\'s own, worn and saved again, is the same file byte for byte', again.text === toText(themeFileOf(OWN, 'Lagoon')), again.text === toText(themeFileOf(OWN, 'Lagoon')) ? '' : again.text);
      const built = builtInSeeds();
      const lights = [];
      for (const [what, seeds, words] of [
        ['a light more colourful than the built-in ones\' (putty\'s seeds with lit 0.19 and chroma 0.4)', { ...built.putty, '--seed-lit': '0.19', '--dj-light-c': '0.4' }, /light-c\.\$value is 0\.4: the most is 0\.15/],
        ['a light that pulses in a saturated red (lit 0.35, chroma 0.15, on a light body)', { ...built.putty, '--seed-lit': '0.35', '--dj-light-c': '0.15' }, /pulse in a saturated red \(a red share of (0\.[89]\d|1\.00), where one of 0\.80 or more is saturated\)/],
        ['a light stronger than the built-in ones\' on the blue-yellow ramp only (lit 0.85 on a dark body)', { ...built.olive, '--seed-lit': '0.85' }, /a span of 0\.68\d*, where the most is 0\.66/],
      ]) {
        await p.evaluate(() => (document.querySelector('pd-share [name="msg"]').textContent = ''));
        await p.evaluate(async (l) => window.patchdeck.share.open(l), await toLink('theme', themeFileOf(seeds, 'Strong'), URL_));
        await until(p, () => /cannot be used/.test(document.querySelector('pd-share [name="msg"]').textContent), null, 5000).catch(() => {});
        const text = await p.evaluate(SAID);
        lights.push([what, words.test(text) && !(await p.evaluate(ASKING)) ? 'refused' : text]);
      }
      say('a body colour whose light is more colourful than the built-in ones\', pulses in a saturated red, or is stronger than theirs on one ramp is refused in words, measured in the page', lights.every(([, r]) => r === 'refused'), lights);
      await p.evaluate(async (l) => window.patchdeck.share.open(l), await toLink('theme', themeFileOf(DIM, 'Dim'), URL_));
      await until(p, () => /cannot be used/.test(document.querySelector('pd-share [name="msg"]').textContent), null, 5000);
      const dim = await p.evaluate(SAID);
      say('a body colour whose ink on body has about 3 : 1 is refused, its words naming the pair and the ratio', /the text on the body has a contrast of \d\.\d\d : 1, under the 4\.5 : 1/.test(dim) && !(await p.evaluate(ASKING)), dim);
      // a file nested 20 000 deep (its version): refused in words, and open() never throws (Firefox once showed nothing)
      const deep = toText(toSaved(new Rig(setupOf(1)), { level: 1 })).replace('"version": 1', `"version": ${'['.repeat(20000)}1${']'.repeat(20000)}`);
      const deepSaid = await p.evaluate(async (text) => {
        try {
          const got = await window.patchdeck.share.open(text);
          return `${got.error ?? 'opened'} | ${document.querySelector('pd-share [name="msg"]').textContent}`;
        } catch (err) {
          return `threw ${err}`;
        }
      }, deep);
      say('a file nested 20 000 deep is refused in words on the panel, and opening it throws nothing', /^This (file|desk) cannot be (opened|loaded): .+ \| This (file|desk) cannot be (opened|loaded)/.test(deepSaid), deepSaid);
      await p.evaluate(async (l) => window.patchdeck.share.open(l), await toLink('theme', themeFileOf(OWN, 'Putty', 'putty'), URL_));
      await asked(p);
      await key(p, 'yes').click();
      const putty = await p.evaluate(() => [document.documentElement.dataset.djTheme, document.documentElement.style.getPropertyValue('--seed-body'), document.querySelector('#theme [aria-checked="true"]')?.textContent.trim()]);
      say('a built-in body colour\'s file chooses its option', putty[0] === 'putty' && putty[1] === '' && /Putty/.test(putty[2] ?? ''), putty);
      await colours.context.close();
    }

    // --- the part after the # never reaches a server; offline ----------------------------------------------------------
    {
      const log = [];
      const server = await serve(0, DIST, 'max-age=600');
      server.on('request', (req) => log.push(req.url));
      const port = server.address().port;
      const own = await fresh();
      const local = `http://127.0.0.1:${port}/`;
      const link = /** @type {string} */ (await toLink('setup', want, local));
      const payload = link.split('#')[1];
      await open(own.page, link);
      await asked(own.page);
      const hits = log.filter((u) => u.includes(payload.slice(-24)) || u.includes('#') || u.includes('setup.'));
      say('the part after the # never reaches the server: no request holds it', log.length > 3 && hits.length === 0, { requests: log.length, hits });
      if (name === 'chromium') {
        await until(own.page, () => !!navigator.serviceWorker.controller, null, 15000).catch(async () => {
          await own.page.reload();
          await ready(own.page);
        });
        await until(own.page, () => !!navigator.serviceWorker.controller, null, 15000);
        await own.context.setOffline(true);
        await own.page.goto(link);
        await ready(own.page);
        await asked(own.page);
        await key(own.page, 'no').click();
        const code = /** @type {any} */ (qrOf(link));
        const { pixels, side } = pixelsOf(code, 6, [20, 20, 20], [240, 240, 230]);
        await own.page.evaluate(([data, s]) => {
          const c = Object.assign(document.createElement('canvas'), { width: s, height: s });
          c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(data), s, s), 0, 0);
          return new Promise((done) => c.toBlob((b) => (window.testPicture = b, done(null)), 'image/png'));
        }, [[...pixels], side]);
        await own.page.evaluate(() => window.patchdeck.share.openFile(new File([window.testPicture], 'code.png', { type: 'image/png' })));
        await asked(own.page);
        say('offline (after a first visit): a link opens and a picture of a code is read', true);
        await own.context.setOffline(false);
      }
      await own.context.close();
      server.close();
    }

    // --- a shared desk loaded while two decks play: no late block -------------------------------------------------------
    if (sound) {
      const play = await fresh();
      const p = play.page;
      await open(p, `${URL_}?level=2`);
      await p.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`, `${FILES}/kept-one.wav`]);
      await p.click('#start button');
      await until(p, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
      for (const [file, deck] of [['test-track.wav', 'deck:A'], ['kept-one.wav', 'deck:B']]) {
        await h.rowOf(p, file).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
        await until(p, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck.track; return k.loaded && k.title === t; }, [deck, file.replace('.wav', '')], 30000);
        if (!(await p.evaluate((d) => window.patchdeck.rig.get(d).deck.playing, deck))) await p.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
      }
      await until(p, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.playing));
      await sleep(1000); // real time: both decks play before the late blocks are counted
      await p.evaluate(() => window.patchdeck.sound.engine.stats()); // reading the stats starts them again
      const two = toSaved(new Rig(setupOf(2)), { level: 2 });
      const changed = { ...two, modules: two.modules.map((m) => (m.id === 'cross' ? { ...m, controls: { value: 0.3 } } : m.id === 'master' ? { ...m, controls: { level: 0.4 } } : m)) };
      await p.evaluate(async (l) => window.patchdeck.share.open(l), await toLink('setup', changed, URL_));
      await asked(p);
      await key(p, 'yes').click();
      await until(p, () => window.patchdeck.rig.get('cross').controls.value === 0.3 && !window.patchdeck.sound.pending, null, 10000);
      await sleep(1000); // real time: the desk plays on after the load, and its late blocks count
      const st = await p.evaluate(async () => ({ stats: await window.patchdeck.sound.engine.stats(), refused: window.patchdeck.sound.engine.refused, playing: ['deck:A', 'deck:B'].map((d) => window.patchdeck.rig.get(d).deck.playing) }));
      say('a shared desk loaded while two decks play: no late block, nothing refused, both play on', st.stats.late === 0 && st.refused === 0 && st.playing.every(Boolean), { late: st.stats.late, maxLateMs: st.stats.maxLateMs, workMs: st.stats.maxLateWorkMs, refused: st.refused, playing: st.playing });
      await play.context.close();
    }

    // --- a body colour of one's own checked on the full rig (level 7) while two decks play: the page does not stop -------
    {
      const full = await fresh();
      const p = full.page;
      await open(p, `${URL_}?level=7`);
      if (sound) {
        await p.setInputFiles('pd-tracks input[name="pick"]', [`${FILES}/test-track.wav`, `${FILES}/kept-one.wav`]);
        await p.click('#start button');
        await until(p, () => !!window.patchdeck.sound && !window.patchdeck.sound.pending);
        for (const [file, deck] of [['test-track.wav', 'deck:A'], ['kept-one.wav', 'deck:B']]) {
          await h.rowOf(p, file).locator(`button[data-act="load"][data-deck="${deck}"]`).click();
          await until(p, ([d, t]) => { const k = window.patchdeck.rig.get(d).deck.track; return k.loaded && k.title === t; }, [deck, file.replace('.wav', '')], 30000);
          if (!(await p.evaluate((d) => window.patchdeck.rig.get(d).deck.playing, deck))) await p.click(`dj-deck[module="${deck}"] dj-button[name="play"] button`);
        }
        await until(p, () => ['deck:A', 'deck:B'].every((d) => window.patchdeck.rig.get(d).deck.playing));
      }
      // the longest gap between two frames from a frame before the open to the second frame after it (the dialog that asks)
      const timed = await p.evaluate(async (link) => {
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        await frame();
        let [last, most, on] = [performance.now(), 0, true];
        const tick = (/** @type {number} */ t) => {
          most = Math.max(most, t - last);
          last = t;
          if (on) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        await frame();
        const t0 = performance.now();
        const got = await window.patchdeck.share.open(link);
        const ms = performance.now() - t0;
        await frame();
        await frame();
        on = false;
        return { ms: Math.round(ms), most: Math.round(most), asked: document.querySelector('pd-share dialog[name="ask"]').open, kind: got.kind ?? got.error, frames: document.querySelectorAll('iframe').length, playing: ['deck:A', 'deck:B'].map((d) => window.patchdeck.rig.get(d).deck.playing) };
      }, await toLink('theme', themeFileOf(OWN, 'Lagoon'), URL_));
      // WebKit's frames are not judged, as no part judges time there (it runs side by side): on Windows it took 207 to 322 ms
      // to draw the asking dialog itself at level 7, shown and closed with no open and nothing measured (21 Dec 2026)
      say(`a body colour of one's own checked at level 7${sound ? ' while two decks play: the open takes' : ': the open takes'} under ${h.MOST_PAUSE_MS} ms${sound ? ' and no gap between two frames reaches it' : ' (its frames are not judged in WebKit)'}; the page it is measured in is gone after`, timed.asked && timed.kind === 'theme' && timed.ms < h.MOST_PAUSE_MS && (!sound || timed.most < h.MOST_PAUSE_MS) && timed.frames === 0 && (!sound || timed.playing.every(Boolean)), timed);
      await full.context.close();
    }

    // --- the camera (Chromium): a fake camera that shows the code of a link ---------------------------------------------
    if (name === 'chromium') {
      const link = /** @type {string} */ (await toLink('setup', want, URL_));
      const cam = await type.launch({ ...launch, args: [...(launch.args ?? []), '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${videoOf(link)}`] });
      try {
        const context = await cam.newContext({ viewport: { width: 1280, height: 800 } });
        await context.grantPermissions(['camera'], { origin: URL_.replace(/\/$/, '') });
        const p = await context.newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        await open(p);
        await panel(p);
        const shown = await key(p, 'camera').isVisible();
        const t0 = Date.now();
        await key(p, 'camera').click();
        await asked(p);
        const ms = Date.now() - t0;
        const tracks = await p.evaluate(() => window.patchdeck.share.tracks.map((t) => t.readyState));
        const same = await p.evaluate(() => window.patchdeck.share.last?.value?.name);
        await key(p, 'no').click();
        say('the camera reads the code of a link within 3 s, and every track of the camera has ended once it closed', shown && ms < 3000 && tracks.length > 0 && tracks.every((s) => s === 'ended') && same === want.name, { ms, tracks, name: same });
      } finally {
        await cam.close();
      }
    }
  } catch (err) {
    say('the run finished', false, err.stack?.split('\n').slice(0, 4).join(' | '));
  }
  say('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
