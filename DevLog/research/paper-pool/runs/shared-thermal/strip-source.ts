// SPDX-License-Identifier: GPL-3.0-or-later
// Exact temperature rise in a uniform rectangle, 0 K at the bottom, heated by a horizontal strip. Gives the known answers of
// lin2022, densmore2009, seo2025 and zhu2019: their real geometry and mesh, with one conductivity for all materials.
// Fourier series in x (cosines, even about the strip centre), closed form in y for every term.
//   node DevLog/research/paper-pool/runs/shared-thermal/strip-source.ts

interface Case { name: string; W: number; H: number; y0: [number, number]; w: number; x: number; y: number; k: number; q: number; h?: number; sides: 'insulated' | 'fixed' }
/** Lengths in um from the bottom, q in W/m, k in W/(m K), h in W/(m2 K). Strip between y0[0] and y0[1], centred at x = 0. */
export function rise(c: Case, terms = 40000, layers = 200): number {
  const h = ((c.h ?? 0) * 1e-6) / c.k;   // 1/um
  let sum = 0;
  const n0 = c.y0[0] === c.y0[1] ? 1 : layers;
  for (let j = 0; j < n0; j++) {
    const ys = c.y0[0] + ((c.y0[1] - c.y0[0]) * (j + 0.5)) / n0, a = Math.min(c.y, ys), b = Math.max(c.y, ys), top = c.H - b;
    let s = 0;
    for (let n = 0; n < terms; n++) {
      const K = c.sides === 'fixed' ? ((2 * n + 1) * Math.PI) / c.W : (2 * n * Math.PI) / c.W;
      if (K === 0) { s += (a * (1 + h * top)) / (1 + h * c.H) / c.W; continue; }
      if (K * (b - a) > 40) break;
      const u = (K * c.w) / 2, g = h / K;
      // sinh(K a) [cosh(K top) + g sinh(K top)] / (K [cosh(K H) + g sinh(K H)]), written with decaying exponentials
      const e = (v: number): number => Math.exp(-2 * K * v);
      const f = (Math.exp(-K * (b - a)) * (1 - e(a)) * (1 + e(top) + g * (1 - e(top)))) / (2 * K * (1 + e(c.H) + g * (1 - e(c.H))));
      s += (2 / c.W) * (Math.sin(u) / u) * Math.cos(K * c.x) * f;
    }
    sum += s / n0;
  }
  return (c.q / c.k) * sum;
}
/** Slab of height h, 0 K below, constant heat flux above from time 0: 10 to 90 percent rise time in us of sin^2(pi/2 * r), r = rise at height y over its final value. */
export function slabRise(h: number, y: number, alpha: number): number {
  const r = (t: number): number => { let s = 0; for (let n = 0; n < 200; n++) { const l = ((n + 0.5) * Math.PI) / h; s += ((2 / h) * (n % 2 ? -1 : 1) * Math.sin(l * y) * Math.exp(-alpha * l * l * t)) / (l * l); } return 1 - s / y; };
  const at = (s: number): number => { const v = (2 / Math.PI) * Math.asin(Math.sqrt(s)); let a = 0, b = 1000; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (r(m) < v) a = m; else b = m; } return (a + b) / 2; };
  return at(0.9) - at(0.1);
}
const cases: Case[] = [
  { name: 'lin2022: 2 um strip, centre of the guide', W: 1000, H: 304.22, y0: [303.22, 303.22], w: 2, x: 0, y: 302.11, k: 1.38, q: 1, sides: 'insulated' },
  { name: 'densmore2009: 10 um strip on the surface, wire axis', W: 1000, H: 303.5, y0: [303.5, 303.5], w: 10, x: 0, y: 302, k: 1.38, q: 1, sides: 'insulated' },
  { name: 'seo2025: 7 um x 200 nm source, centre of the rib', W: 700, H: 350, y0: [349.5, 349.7], w: 7, x: 0, y: 348.25, k: 1.38, q: 1, h: 10, sides: 'fixed' },
  { name: 'zhu2019: 1 um x 120 nm source, centre of the core', W: 100, H: 24.34, y0: [3.22, 3.34], w: 1, x: 0, y: 2.11, k: 1.38, q: 1, sides: 'insulated' },
];
if (process.argv[1]?.endsWith('strip-source.ts')) {
  for (const c of cases) console.log(c.name, rise(c), rise(c, 80000, 400), 'K for 1 W/m');
  console.log('densmore2009: rise time of a 3.5 um oxide slab at 2 um', slabRise(3.5, 2, 1.38 / (2200 * 770) * 1e6), 'us');
}
