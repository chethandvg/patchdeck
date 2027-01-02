// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A page of a real Safari (or any browser with a WebDriver, https://www.w3.org/TR/webdriver2/) with the few calls our checks use of
// a Playwright page, so that the same checks run in both: goto, reload, evaluate, waitForFunction, waitForSelector, locator(...),
// tap, drag, type, screenshot. No package is needed: the protocol is JSON over HTTP.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { request } from 'node:http';

const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @param {{ program: string, args?: string[], port: number, capabilities: any }} o */
export async function openBrowser({ program, args = [], port, capabilities }) {
  const driver = spawn(program, [...args, ...(program.includes('safaridriver') ? ['-p', String(port)] : [`--port=${port}`])], { stdio: ['ignore', 'inherit', 'inherit'] });
  // a connection of its own for each call: the driver drops one that was quiet for a while
  const call = async (method, path, body, ms = 120_000) => {
    const text = method === 'POST' ? JSON.stringify(body ?? {}) : '';
    const { value } = await new Promise((done, no) => {
      const r = request({ host: '127.0.0.1', port, path, method, agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) }, signal: AbortSignal.timeout(ms) }, (answer) => {
        const parts = [];
        answer.on('data', (x) => parts.push(x)).on('error', no).on('end', () => { try { done(JSON.parse(Buffer.concat(parts).toString())); } catch (err) { no(err); } });
      });
      r.on('error', no).end(text);
    });
    if (value?.error) throw new Error(`${value.error}: ${String(value.message).split('\n')[0]}`);
    return value;
  };
  for (let i = 0; ; i += 1) {
    try {
      await call('GET', '/status');
      break;
    } catch (err) {
      if (i > 60) throw err;
      await sleep(500);
    }
  }
  // a simulated phone is switched on with the first session: that may take minutes
  let begun;
  for (let i = 1; !begun; i += 1) {
    begun = await call('POST', '/session', { capabilities: { alwaysMatch: capabilities } }, 600_000).catch((err) => { if (i === 4) throw err; console.log(`session ${i}: ${err.message}`); return sleep(20_000); });
  }
  const { sessionId, capabilities: got } = begun;
  const s = (method, path, body) => call(method, `/session/${sessionId}${path}`, body);
  await s('POST', '/timeouts', { script: 90_000, pageLoad: 60_000, implicit: 0 });
  const find = async (css) => (await s('POST', '/element', { using: 'css selector', value: css }))[ELEMENT];

  const page = {
    got,
    goto: (url) => s('POST', '/url', { url }),
    reload: () => s('POST', '/refresh'),
    /** Runs a function in the page, as Playwright does. @param {Function | string} fn @param {any} [arg] */
    async evaluate(fn, arg) {
      const source = typeof fn === 'function' ? `(${fn})(arg)` : fn;
      const script = `const arg = arguments[0], done = arguments[arguments.length - 1]; (async () => ${source})().then((v) => done({ v: v === undefined ? null : v }), (e) => done({ e: String((e && e.stack) || e) }));`;
      const { v, e } = await s('POST', '/execute/async', { script, args: [arg ?? null] });
      if (e) throw new Error(e);
      return v;
    },
    async waitForFunction(fn, arg, { timeout = 20_000 } = {}) {
      for (const end = Date.now() + timeout; ;) {
        const v = await page.evaluate(`!!(await (${fn})(arg))`, arg).catch((err) => { if (Date.now() > end) throw err; return false; });
        if (v) return v;
        if (Date.now() > end) throw new Error(`nothing after ${timeout} ms: ${String(fn).slice(0, 140)}`);
        await sleep(100);
      }
    },
    waitForSelector: (css, o = {}) => page.waitForFunction((c) => !!document.querySelector(c), css, o),
    waitForTimeout: sleep,
    /** What the page was given since the last time it was asked: every press, with its time in ms. */
    presses: () => page.evaluate(() => {
      if (!window.pdPresses) {
        window.pdPresses = [];
        for (const type of ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'click', 'contextmenu', 'selectstart']) addEventListener(type, (e) => window.pdPresses.push(`${type} ${Math.round(e.timeStamp)}`), { capture: true, passive: true });
      }
      return window.pdPresses.splice(0);
    }),
    locator: (css) => ({
      /** A press by the browser itself: it counts as the person's. */
      click: async () => s('POST', `/element/${await find(css)}/click`),
      /** A file of the test's own, put into a file field. @param {{ name: string, mimeType: string, buffer: Buffer }} file */
      setInputFiles: ({ name, mimeType, buffer }) => page.evaluate(([c, n, type, data]) => {
        const bytes = Uint8Array.from(atob(data), (x) => x.charCodeAt(0));
        const to = new DataTransfer();
        to.items.add(new File([bytes], n, { type }));
        const el = document.querySelector(c);
        el.files = to.files;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, [css, name, mimeType, buffer.toString('base64')]),
    }),
    /** A finger or a mouse that goes down at one place and up at another. @param {[number, number][]} way @param {'touch' | 'mouse'} kind */
    async drag(way, kind) {
      const [[x, y], ...rest] = way.map((p) => p.map(Math.round));
      const moves = rest.map(([a, b]) => ({ type: 'pointerMove', duration: 60, origin: 'viewport', x: a, y: b }));
      await s('POST', '/actions', { actions: [{ type: 'pointer', id: kind, parameters: { pointerType: kind }, actions: [{ type: 'pointerMove', duration: 0, origin: 'viewport', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 40 }, ...moves, { type: 'pause', duration: 40 }, { type: 'pointerUp', button: 0 }] }] });
      await s('DELETE', '/actions').catch(() => {});
    },
    press: async (key) => s('POST', '/actions', { actions: [{ type: 'key', id: 'keys', actions: [{ type: 'keyDown', value: key }, { type: 'keyUp', value: key }] }] }),
    size: (width, height) => s('POST', '/window/rect', { width, height }),
    async screenshot(path) {
      await writeFile(path, Buffer.from(await s('GET', '/screenshot'), 'base64'));
    },
    async close() {
      await call('DELETE', `/session/${sessionId}`).catch(() => {});
      driver.kill();
    },
  };
  return page;
}
