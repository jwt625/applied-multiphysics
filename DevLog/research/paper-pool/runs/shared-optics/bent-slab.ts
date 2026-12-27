// SPDX-License-Identifier: GPL-3.0-or-later
// Index and radiation loss of a bent slab (core between two equal claddings, field along the bend axis), from the exact
// equation (r E')'/r + (k^2 n^2 - (N k R/r)^2) E = 0, integrated by Runge-Kutta; the outer path turns into the complex
// plane, where the outgoing wave decays. Known answer for bent guides; no finite elements. Lengths in um.
//   node DevLog/research/paper-pool/runs/shared-optics/bent-slab.ts
type C = [number, number];
const add = (a: C, b: C, s = 1): C => [a[0] + s * b[0], a[1] + s * b[1]], mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const sqrt = (a: C): C => { const r = Math.hypot(...a), x = Math.sqrt((r + a[0]) / 2), y = Math.sqrt(Math.max(0, (r - a[0]) / 2)); return [x, a[1] < 0 ? -y : y]; };
export interface Bent { nCore: number; nClad: number; width: number; R: number; lambda: number }
export function bentSlab(b: Bent, guess: number): C {
  const k = 2 * Math.PI / b.lambda, h = b.width / 2;
  const q = (x: C, n: number, N: C): C => { const s = mul(N, div([k * b.R, 0], add([b.R, 0], x))); return add([k * k * n * n, 0], mul(s, s), -1); };   // E'' = -E'/r - q E
  const path = (from: C, to: C, n: number, N: C, y: [C, C], steps: number): [C, C] => {
    const d: C = [(to[0] - from[0]) / steps, (to[1] - from[1]) / steps];
    const f = (x: C, [e, g]: [C, C]): [C, C] => [g, add(mul([-1, 0], div(g, add([b.R, 0], x))), mul(q(x, n, N), e), -1)];
    const go = (y0: [C, C], s: [C, C], w: number): [C, C] => [add(y0[0], mul(d, s[0]), w), add(y0[1], mul(d, s[1]), w)];
    for (let i = 0; i < steps; i++) {
      const x: C = [from[0] + i * d[0], from[1] + i * d[1]], m = add(x, d, 0.5), a = f(x, y), p = f(m, go(y, a, 0.5)), r = f(m, go(y, p, 0.5)), t = f(add(x, d), go(y, r, 1));
      y = go(go(go(go(y, a, 1 / 6), p, 1 / 3), r, 1 / 3), t, 1 / 6);
      const z = Math.hypot(...y[0]) + Math.hypot(...y[1]); y = [[y[0][0] / z, y[0][1] / z], [y[1][0] / z, y[1][1] / z]];
    }
    return y;
  };
  const F = (N: C): C => {
    const end: C = [70 + 120 * Math.cos(0.5), -120 * Math.sin(0.5)], kr = sqrt(q(end, b.nClad, N));
    let o: [C, C] = [[1, 0], mul([0, -1], kr)];
    o = path(end, [70, 0], b.nClad, N, o, 6000); o = path([70, 0], [h, 0], b.nClad, N, o, 6000);
    const g = sqrt(mul([-1, 0], q([-40, 0], b.nClad, N)));
    let i: [C, C] = [[1, 0], g];
    i = path([-40, 0], [-h, 0], b.nClad, N, i, 4000); i = path([-h, 0], [h, 0], b.nCore, N, i, 2000);
    return add(mul(o[0], i[1]), mul(o[1], i[0]), -1);
  };
  let a: C = [guess, 0], c: C = [guess + 1e-6, -1e-9], fa = F(a), fc = F(c);
  for (let i = 0; i < 40; i++) { const s = mul(fc, div(add(c, a, -1), add(fc, fa, -1))); a = c; fa = fc; c = add(c, s, -1); fc = F(c); if (Math.hypot(...s) < 1e-15) break; }
  return c;
}
if (process.argv[1]?.endsWith('bent-slab.ts')) for (const R of [1e4, 1.5e4, 2e4]) {
  const N = bentSlab({ nCore: 1.4444182 * 1.003, nClad: 1.4444182, width: 8, R, lambda: 1.55 }, 1.44746);
  console.log(`radius ${R} um: index ${N[0]}, loss ${(-N[1] * 2 * Math.PI / 1.55 * 1e6 * 20 / Math.LN10).toPrecision(8)} dB/m`);
}
