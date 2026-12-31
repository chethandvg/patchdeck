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

/** The close-up waveform is read in stripes this many px across, each one light longer than WIDE. */
export const STRIPE = 96;

/**
 * Every light of the desk, frame by frame for `seconds`: each lamp, slot, halo and cable strand (the
 * relative luminance of its colour laid over the unlit lamp, from its --lv), each pixel of every
 * meter (the channels' and the master's, on a 3 px grid), each close-up waveform as stripes STRIPE px
 * across (each stripe's mean luminance over the well behind it: a display that scrolls by is wider than
 * 80 px, so its brightness must move by less than a tenth; its slots are small marks and may follow the
 * music), and each pass strip of an EQ or a filter as its three band groups, each one light of its width.
 * For each: how far its luminance moved, and the most flashes in any one second.
 * @param {import('playwright').Page} page
 * @param {number} seconds
 */
export const lightsOver = (page, seconds) => page.evaluate(async ([secs, STRIPE]) => {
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
  const stage = [...document.querySelectorAll('dj-stage')].find((el) => el.checkVisibility()) ?? document.body; // the second screen has no stage, and the guest's page hides the desk's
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
  // every meter's pixels (the channels' and the master's), on a 3 px grid of each
  const meters = [...stage.querySelectorAll('dj-meter canvas')].filter((c) => c.getClientRects().length && c.width).map((canvas) => {
    const grid = [];
    for (let y = 1; y < canvas.height; y += 3) for (let x = 1; x < canvas.width; x += 3) grid.push(y * canvas.width + x);
    const scale = canvas.width / canvas.getBoundingClientRect().width;
    return { canvas, ctx: canvas.getContext('2d'), grid, pixels: grid.map(() => []), cell: (3 / scale) ** 2, back: colourLum(getComputedStyle(canvas.parentElement).backgroundColor) }; // back: what shows through the gaps
  });
  // what each level of red, green and blue adds to the luminance
  const [RED, GREEN, BLUE] = [0.2126, 0.7152, 0.0722].map((k) => Float64Array.from({ length: 256 }, (_, c) => k * lin(c)));
  const axis = (hz) => Math.log(hz / 20) / Math.log(1000);
  /**
   * A canvas read in stripes (their edges as shares of its width; with `rows`, also of its height: cells), each
   * stripe or cell one light: its mean luminance over what lies behind.
   */
  const striped = (canvas, edges, name, rows = [0, 1]) => {
    let el = canvas.parentElement;
    let bg = 'rgba(0, 0, 0, 0)';
    while (el && /^(rgba\(0, 0, 0, 0\)|transparent)$/.test((bg = getComputedStyle(el).backgroundColor))) el = el.parentElement;
    const box = canvas.getBoundingClientRect();
    const [n, m] = [edges.length - 1, rows.length - 1];
    const stripes = [];
    for (let r = 0; r < m; r += 1) {
      for (let i = 0; i < n; i += 1) {
        const [w, h] = [box.width * (edges[i + 1] - edges[i]), box.height * (rows[r + 1] - rows[r])];
        stripes.push({ name: m > 1 ? `${name}, cell ${i + 1} of ${n} across, ${r + 1} of ${m} down` : `${name}, stripe ${i + 1} of ${n}`, long: m > 1 ? Math.min(w, h) : w, area: w * h, ys: [] });
      }
    }
    return { canvas, ctx: canvas.getContext('2d'), behind: colourLum(bg), edges, rows, stripes };
  };
  /** Shares of a length cut into parts of at least `size` px. */
  const cuts = (length, size) => {
    const n = Math.max(1, Math.floor(length / size));
    return Array.from({ length: n + 1 }, (_, i) => i / n);
  };
  /** The first pixel of each part of `size` pixels cut at `shares`, and `size` itself. */
  const starts = (shares, size) => shares.map((s, i) => (i === 0 ? 0 : i === shares.length - 1 ? size : Math.ceil(s * size)));
  const shown = (sel) => [...stage.querySelectorAll(sel)].filter((c) => c.getClientRects().length && c.width);
  // a close-up waveform in stripes STRIPE px across; a pass strip of the EQ or the filter in its three band groups
  const waves = shown('dj-wave[mode="close"] canvas').map((canvas) => {
    const n = Math.max(1, Math.floor(canvas.getBoundingClientRect().width / STRIPE));
    return striped(canvas, Array.from({ length: n + 1 }, (_, i) => i / n), `${canvas.closest('[module]')?.getAttribute('module')} waveform`);
  });
  const passes = shown('pd-pass canvas').map((canvas) => striped(canvas, [0, axis(250), axis(2500), 1], `${canvas.closest('[module]')?.getAttribute('module')} pass strip (low, mid, high)`));
  // the effects unit's view (its repeats, tail or comb) in eight stripes, each about a repeat of an echo
  const views = shown('pd-fxview canvas').map((canvas) => striped(canvas, Array.from({ length: 9 }, (_, i) => i / 8), `${canvas.closest('[module]')?.getAttribute('module')} view`));
  // the visuals' picture (on the desk, full screen or in the second screen's window) in cells of at least STRIPE px each
  // way, each one light wider than 80 px; the recorder's strip in stripes STRIPE px across
  views.push(...shown('pd-picture canvas').map((canvas) => { const b = canvas.getBoundingClientRect(); return striped(canvas, cuts(b.width, STRIPE), `${canvas.closest('[module]')?.getAttribute('module') ?? 'screen'} picture`, cuts(b.height, STRIPE)); }));
  views.push(...shown('pd-strip canvas').map((canvas) => striped(canvas, cuts(canvas.getBoundingClientRect().width, STRIPE), `${canvas.closest('[module]')?.getAttribute('module')} strip`)));
  const times = [];
  const t0 = performance.now();
  await new Promise((done) => {
    const frame = (now) => {
      times.push(now - t0);
      for (const l of lights) l.ys.push(shade(l.f, parseFloat(getComputedStyle(l.node).getPropertyValue('--lv')) || 0));
      for (const w of [...waves, ...passes, ...views]) {
        const { width, height } = w.canvas;
        const d = w.ctx.getImageData(0, 0, width, height).data;
        const n = w.stripes.length;
        const across = w.edges.length - 1;
        const [left, top] = [starts(w.edges, width), starts(w.rows, height)];
        const [sums, counts] = [new Float64Array(n), new Float64Array(n)];
        // every other pixel, the odd ones on every other pair of rows: a pattern whose period is even (columns 10 px
        // apart) is read at all its phases, not only at its even pixels. (A full screen has half a million of them to
        // read in every frame, so the inner loop does nothing but add.)
        const { behind } = w;
        for (let y = 0, r = 0; y < height; y += 2) {
          while (y >= top[r + 1]) r += 1;
          for (let x = (y >> 1) & 1, c = 0; c < across; c += 1) {
            const s = r * across + c;
            const [from, end] = [x, left[c + 1]];
            let sum = sums[s];
            for (let i = (y * width + x) * 4; x < end; x += 2, i += 8) {
              const a = d[i + 3] / 255;
              sum += a * (RED[d[i]] + GREEN[d[i + 1]] + BLUE[d[i + 2]]) + (1 - a) * behind;
            }
            sums[s] = sum;
            counts[s] += (x - from) / 2;
          }
        }
        w.stripes.forEach((stripe, s) => stripe.ys.push(sums[s] / counts[s]));
      }
      for (const m of meters) {
        const d = m.ctx.getImageData(0, 0, m.canvas.width, m.canvas.height).data;
        m.grid.forEach((i, j) => {
          const a = d[i * 4 + 3] / 255;
          m.pixels[j].push(a * lumOf([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) + (1 - a) * m.back);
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
    lights: [...lights, ...[...waves, ...passes, ...views].flatMap((w) => w.stripes)].map((l) => ({ name: l.name, long: Math.round(l.long), area: Math.round(l.area), swing: +swing(l.ys).toFixed(3), flashes: flashes(l.ys) })),
    // every meter's pixels: how many, how many flash more than three times a second, and the area they cover
    meter: meters.reduce(
      (all, m) => {
        const counts = m.pixels.map(flashes);
        const fast = counts.filter((c) => c > 3).length;
        return { meters: all.meters + 1, pixels: all.pixels + m.grid.length, fast: all.fast + fast, area: all.area + fast * m.cell, most: Math.max(all.most, ...counts) };
      },
      { meters: 0, pixels: 0, fast: 0, area: 0, most: 0 },
    ),
    waves: waves.map((w) => w.stripes.length),
    passes: passes.length,
    views: views.length,
  };
}, [seconds, STRIPE]);

/**
 * Whether a measurement keeps the limits: no light longer than WIDE px moves its luminance by 0.1 or
 * more, and what flashes more than three times a second covers less than FLASH_AREA; with the figures.
 * @param {Awaited<ReturnType<typeof lightsOver>>} m
 */
export function judge(m) {
  const wide = m.lights.filter((l) => l.long > WIDE);
  const loud = wide.filter((l) => l.swing >= 0.1);
  const fast = m.lights.filter((l) => l.flashes > 3);
  const area = fast.reduce((a, l) => a + l.area, 0) + m.meter.area;
  const top = (list) => list.reduce((a, l) => (l.swing > a.swing ? l : a), { name: 'none', swing: 0 });
  const [widest, any] = [top(wide), top(m.lights)];
  return {
    ok: loud.length === 0 && area < FLASH_AREA && m.frames >= MIN_FRAMES,
    detail: `${m.frames} frames (${Math.round(m.frames / m.seconds)} a second), ${m.lights.length} lights; ${wide.length} longer than ${WIDE} px, the most any moved: ${widest.swing.toFixed(3)} (${widest.name})${loud.length ? `; too much: ${loud.map((l) => `${l.name} ${l.swing}`).join(', ')}` : ''}; the most a small light moved: ${any.swing.toFixed(3)} (${any.name}); flashing more than 3 times a second: ${fast.length} lights and ${m.meter.fast} pixels of ${m.meter.meters} meters, ${Math.round(area)} px² in all; the most flashes in one second: ${Math.max(m.meter.most, ...m.lights.map((l) => l.flashes))}`,
  };
}
