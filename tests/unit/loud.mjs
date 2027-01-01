// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// How loud a short sound is, as the broadcast standard weighs it (ITU-R BS.1770, its filter's numbers for 48 kHz).
/** The filter: a high shelf, then a high-pass, each [b0, b1, b2, a1, a2]. */
const FILTER = [
  [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
  [1, -2, 1, -1.99004745483398, 0.99007225036621],
];
const weigh = (x) =>
  FILTER.reduce((v, [b0, b1, b2, a1, a2]) => {
    const y = new Float64Array(v.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < v.length; i += 1) {
      y[i] = b0 * v[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, v[i], y1, y[i]];
    }
    return y;
  }, x);

/** LUFS of the loudest `seconds` of `channels` (48 kHz). */
export function loudest(channels, seconds) {
  const frames = Math.round(seconds * 48000);
  const all = channels.map(weigh);
  let sum = 0;
  let most = 0;
  for (let i = 0; i < all[0].length; i += 1) {
    for (const c of all) sum += c[i] ** 2 - (i >= frames ? c[i - frames] ** 2 : 0);
    most = Math.max(most, sum);
  }
  return -0.691 + 10 * Math.log10(most / frames + 1e-12);
}
