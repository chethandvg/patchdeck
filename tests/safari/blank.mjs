// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// Why is a page empty on the screen of a Mac although everything in it works? Simple pages first, then Patchdeck with one way of
// drawing after another taken away. Each is a picture, and the count of its colours (a page with words and keys has many, an empty one few).
//   node tests/safari/blank.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { openBrowser } from './driver.mjs';

const URL_ = process.env.PATCHDECK_URL ?? 'https://chethandvg.github.io/patchdeck/';
const OUT = process.env.OUT ?? '_shots/blank';
mkdirSync(OUT, { recursive: true });
const { WEBDRIVER, CHROME } = process.env;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** How many colours a PNG has, rough ones (five bits each), and the share of the commonest. */
function colours(file) {
  const b = readFileSync(file);
  let at = 8, w = 0, h = 0, depth = 8, type = 6;
  const data = [];
  while (at < b.length) {
    const size = b.readUInt32BE(at), name = b.toString('latin1', at + 4, at + 8), body = b.subarray(at + 8, at + 8 + size);
    if (name === 'IHDR') [w, h, depth, type] = [body.readUInt32BE(0), body.readUInt32BE(4), body[8], body[9]];
    if (name === 'IDAT') data.push(body);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(data)), step = ((type === 6 ? 4 : 3) * depth) / 8, line = w * step;
  let before = new Uint8Array(line);
  const seen = new Map();
  for (let y = 0; y < h; y += 1) {
    const kind = raw[y * (line + 1)], now = new Uint8Array(raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1)));
    for (let x = 0; x < line; x += 1) {
      const a = x >= step ? now[x - step] : 0, up = before[x], c = x >= step ? before[x - step] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      now[x] += [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][kind];
    }
    if (y > h * 0.06 && y < h * 0.94) for (let x = 0; x < w; x += 2) { const i = x * step, k = ((now[i] >> 3) << 10) | ((now[i + depth / 8] >> 3) << 5) | (now[i + depth / 4] >> 3); seen.set(k, (seen.get(k) ?? 0) + 1); }
    before = now;
  }
  const total = [...seen.values()].reduce((x, y) => x + y, 0);
  return { colours: seen.size, most: Math.round((Math.max(...seen.values()) / total) * 1000) / 10 };
}

const page = await openBrowser(WEBDRIVER
  ? { program: WEBDRIVER, port: 4466, capabilities: { browserName: 'chrome', 'goog:chromeOptions': { binary: CHROME, args: ['--headless=new', '--mute-audio', '--window-size=1280,860'] } } }
  : { program: 'safaridriver', port: 4466, capabilities: { browserName: 'safari' } });
try {
  console.log(JSON.stringify({ name: page.got.browserName, version: page.got.browserVersion }));
  await page.size(1280, 860);
  const simple = (css, inner = '<h1>Words on a page</h1><p style="background:#264">a box</p><button>a key</button>') => `data:text/html,${encodeURIComponent(`<!doctype html><style>html{background:#c5bdae}${css}</style><body>${inner}`)}`;
  const LAYER = 'position:absolute;inset:0';
  const pages = [
    ['plain', simple('')],
    ['page that does not scroll', simple('html,body{height:100%;overflow:hidden}')],
    ['body asks its width', simple('body{container-type:inline-size}')],
    ['both', simple('html,body{height:100%;overflow:hidden}body{container:pd-page / inline-size}')],
    ['both, with a layer', simple('html,body{height:100%;overflow:hidden}body{container:pd-page / inline-size}', `<div style="${LAYER};overflow:hidden auto;background:#dcd5c7"><h1>Words on a page</h1><button>a key</button></div>`)],
    ['the guide', `${URL_}guide.html`],
  ];
  for (const [name, css] of Object.entries({
    'as it is': '',
    'no container on the body': 'body{container-type:normal!important}',
    'html and body may scroll': 'html,body{overflow:visible!important}',
    'body may scroll': 'body{overflow:visible!important}',
    'neither': 'body{container-type:normal!important}html,body{overflow:visible!important}',
    'no movement': '*,*::before,*::after{animation:none!important;transition:none!important}',
    'no filters, masks, groups': '*,*::before,*::after{isolation:auto!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;mask:none!important;filter:none!important;will-change:auto!important}',
    'no containers at all': '*{container-type:normal!important}',
    'no content-visibility': '*{content-visibility:visible!important}',
    'first screen in the flow': '.pd-first{position:static!important;overflow:visible!important}',
    'no first screen': '.pd-first{display:none!important}',
  })) pages.push([`Patchdeck, ${name}`, URL_, css]);
  for (const [i, [name, url, css]] of pages.entries()) {
    await page.goto(url);
    await sleep(900);
    if (css) await page.evaluate((text) => { const s = document.createElement('style'); s.textContent = text; document.head.append(s); }, css);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1)))));
    await sleep(900);
    const file = `${OUT}/${String(i).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.png`;
    await page.screenshot(file);
    const { colours: n, most } = colours(file);
    console.log(`${n > 60 ? 'drawn' : n > 6 ? 'some ' : 'EMPTY'} ${name}: ${n} colours, the commonest ${most} %`);
  }
} finally {
  await page.close();
}
