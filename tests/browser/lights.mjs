// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The flashing limits, measured on screen (WCAG 2.3.1; DESIGN.md section 2, Flashing). A flash is a
// pair of opposing changes in relative luminance of 0.1 or more, the darker side under 0.8; WCAG
// allows three in any one second, or more where the area that flashes is under a quarter of a
// 10 degree field (341 by 256 px at the usual viewing distance: 21,824 square px).

/** A quarter of 341 by 256 px. */
export const FLASH_AREA = 21824;
/** DESIGN.md: anything longer than this many px changes its brightness by less than a tenth. */
export const WIDE = 80;
/** Frames the browser must show while it is measured. Every frame shown is read, so a slow browser is measured as it looks. */
export const MIN_FRAMES = 20;

/**
 * Every light of the desk, frame by frame for `seconds`: each lamp, slot, halo and cable strand (the
 * relative luminance of its colour laid over the unlit lamp, from its --lv), and each pixel of the
 * master's meter (on a 3 px grid). For each: how far its luminance moved, and the most flashes in
 * any one second.
 * @param {import('playwright').Page} page
 * @param {number} seconds
 */
export const lightsOver = (page, seconds) => page.evaluate(async (secs) => {
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const lin = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const lumOf = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  /** The relative luminance of a CSS colour as the screen shows it. */
  const colourLum = (css) => {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = '#000';
    paint.fillStyle = css;
    paint.fillRect(0, 0, 1, 1);
    return lumOf(paint.getImageData(0, 0, 1, 1).data);
  };
  const stage = document.querySelector('dj-stage');
  const probe = Object.assign(document.createElement('i'), { className: 'dj-lit' });
  probe.style.cssText = 'position:absolute;inline-size:1px;block-size:1px;background:var(--dj-unlit)';
  stage.append(probe);
  const unlit = getComputedStyle(probe).backgroundColor;
  probe.style.background = 'var(--light)';
  const shades = new Map();
  /** A light at frequency f and level lv, laid over the unlit lamp as the page paints it. */
  const shade = (f, lv) => {
    const key = `${f}|${lv}`;
    if (!shades.has(key)) {
      probe.style.setProperty('--f', f);
      probe.style.setProperty('--lv', lv);
      paint.fillStyle = unlit;
      paint.fillRect(0, 0, 1, 1);
      paint.fillStyle = getComputedStyle(probe).backgroundColor;
      paint.fillRect(0, 0, 1, 1);
      shades.set(key, lumOf(paint.getImageData(0, 0, 1, 1).data));
    }
    return shades.get(key);
  };
  const lights = [...stage.querySelectorAll('.dj-lit')].filter((n) => n !== probe && n.getClientRects().length).map((node) => {
    const r = node.getBoundingClientRect();
    const stroke = node.getTotalLength ? node.getTotalLength() * parseFloat(getComputedStyle(node).strokeWidth) : 0;
    const cable = node.closest('dj-cable');
    const name = cable ? `cable ${cable.getAttribute('from')} to ${cable.getAttribute('to')}` : `${node.closest('[module]')?.getAttribute('module')} ${node.closest('[name]')?.getAttribute('name') ?? ''}`;
    return { node, name, f: getComputedStyle(node).getPropertyValue('--f').trim() || '0', long: Math.max(r.width, r.height), area: stroke || r.width * r.height, ys: [] };
  });
  const meter = stage.querySelector('dj-meter canvas');
  const mctx = meter?.getContext('2d');
  const scale = meter ? meter.width / meter.getBoundingClientRect().width : 1;
  const grid = [];
  if (meter) for (let y = 1; y < meter.height; y += 3) for (let x = 1; x < meter.width; x += 3) grid.push(y * meter.width + x);
  const pixels = grid.map(() => []);
  const back = meter ? colourLum(getComputedStyle(meter.parentElement).backgroundColor) : 0; // what shows through the meter's gaps
  const times = [];
  const t0 = performance.now();
  await new Promise((done) => {
    const frame = (now) => {
      times.push(now - t0);
      for (const l of lights) l.ys.push(shade(l.f, parseFloat(getComputedStyle(l.node).getPropertyValue('--lv')) || 0));
      if (mctx) {
        const d = mctx.getImageData(0, 0, meter.width, meter.height).data;
        grid.forEach((i, j) => {
          const a = d[i * 4 + 3] / 255;
          pixels[j].push(a * lumOf([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) + (1 - a) * back);
        });
      }
      if (now - t0 < secs * 1000) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
  probe.remove();
  /** The most flashes in any one second. */
  const flashes = (ys) => {
    const at = []; // the times of the changes
    let [lo, hi, last] = [ys[0], ys[0], 0];
    ys.forEach((y, i) => {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      const up = last !== 1 && y - lo >= 0.1 && lo < 0.8;
      const down = !up && last !== -1 && hi - y >= 0.1 && y < 0.8;
      if (!up && !down) return;
      at.push(times[i]);
      last = up ? 1 : -1;
      lo = hi = y; // the next change is counted from here
    });
    return Math.floor(Math.max(0, ...at.map((t) => at.filter((u) => u >= t && u < t + 1000).length)) / 2);
  };
  const swing = (ys) => Math.max(...ys) - Math.min(...ys);
  return {
    seconds: secs,
    frames: times.length,
    lights: lights.map((l) => ({ name: l.name, long: Math.round(l.long), area: Math.round(l.area), swing: +swing(l.ys).toFixed(3), flashes: flashes(l.ys) })),
    meter: { pixels: grid.length, cell: (3 / scale) ** 2, fast: pixels.filter((ys) => flashes(ys) > 3).length, most: Math.max(0, ...pixels.map(flashes)) },
  };
}, seconds);

/**
 * Whether a measurement keeps the limits: no light longer than WIDE px moves its luminance by 0.1 or
 * more, and what flashes more than three times a second covers less than FLASH_AREA; with the figures.
 * @param {Awaited<ReturnType<typeof lightsOver>>} m
 */
export function judge(m) {
  const wide = m.lights.filter((l) => l.long > WIDE);
  const loud = wide.filter((l) => l.swing >= 0.1);
  const fast = m.lights.filter((l) => l.flashes > 3);
  const area = fast.reduce((a, l) => a + l.area, 0) + m.meter.fast * m.meter.cell;
  const top = (list) => list.reduce((a, l) => (l.swing > a.swing ? l : a), { name: 'none', swing: 0 });
  const [widest, any] = [top(wide), top(m.lights)];
  return {
    ok: loud.length === 0 && area < FLASH_AREA && m.frames >= MIN_FRAMES,
    detail: `${m.frames} frames (${Math.round(m.frames / m.seconds)} a second), ${m.lights.length} lights; ${wide.length} longer than ${WIDE} px, the most any moved: ${widest.swing.toFixed(3)} (${widest.name})${loud.length ? `; too much: ${loud.map((l) => `${l.name} ${l.swing}`).join(', ')}` : ''}; the most a small light moved: ${any.swing.toFixed(3)} (${any.name}); flashing more than 3 times a second: ${fast.length} lights and ${m.meter.fast} meter pixels, ${Math.round(area)} px² in all; the most flashes in one second: ${Math.max(m.meter.most, ...m.lights.map((l) => l.flashes))}`,
  };
}
