// SPDX-License-Identifier: GPL-3.0-or-later
// Transmission of a long waveguide grating by a transfer matrix, its stop band, and coupled-mode theory for comparison.
// Lengths in um. No finite elements in this file.

/** Index at a place given as phase of the period (0 to 1) and a wavelength. */
export type Index = (phase: number, lam: number) => number;
export interface Grating { period: number; periods: number; slices: number; n: Index; nEnd: (lam: number) => number }

/** Power transmission. Each slice is a uniform layer; steps between slices by continuity of field and slope (Fresnel).
 *  Matrix [[a, i b], [i c, d]] with a, b, c, d real because nothing absorbs. */
export function transmission(g: Grating, lam: number): number {
  type R = [number, number, number, number];
  const mul = (p: R, q: R): R => [p[0] * q[0] - p[1] * q[2], p[0] * q[1] + p[1] * q[3], p[2] * q[0] + p[3] * q[2], p[3] * q[3] - p[2] * q[1]];
  const dz = g.period / g.slices, k0 = 2 * Math.PI / lam;
  let cell: R = [1, 0, 0, 1];
  for (let s = 0; s < g.slices; s++) { const n = g.n((s + 0.5) / g.slices, lam), f = k0 * n * dz, c = Math.cos(f), d = Math.sin(f); cell = mul(cell, [c, d / n, n * d, c]); }
  let all: R = [1, 0, 0, 1], b = cell;
  for (let k = g.periods; k > 0; k >>= 1) { if (k & 1) all = mul(all, b); b = mul(b, b); }
  const n = g.nEnd(lam);
  // t = 2 / (a + d + i (b n + c / n)), the same medium on both sides
  return 4 / ((all[0] + all[3]) ** 2 + (all[1] * n + all[2] / n) ** 2);
}
export interface Band { lo: number; hi: number; width: number; centre: number; depth: number }
const FINE = 5e-7;   // 0.5 pm
/** Widest region around a dip where the transmission stays more than 3 dB below the level outside (1, no loss). */
export function stopBand(T: (lam: number) => number, from: number, to: number, step = 5e-5): Band {
  const N = Math.round((to - from) / step), at = (i: number): number => from + i * step, half = 10 ** -0.3;
  let best: [number, number] | null = null, start = -1;
  for (let i = 0; i <= N; i++) {
    const low = T(at(i)) < half;
    if (low && start < 0) start = i;
    if ((!low || i === N) && start >= 0) { if (!best || i - start > best[1] - best[0]) best = [start, i]; start = -1; }
  }
  if (!best || best[0] === 0 || best[1] === N) throw new Error('no complete stop band in the scan');
  // The first transmission peak beside a strong band is far narrower than `step`: go outward from the lowest point, in fine steps
  // once the transmission is above 0.001 (inside the band it only rises toward the edge).
  let low = at(best[0]);
  for (let i = best[0]; i <= best[1]; i++) if (T(at(i)) < T(low)) low = at(i);
  const edge = (dir: 1 | -1): number => {
    let x = low;
    for (;;) {
      const h = dir * (T(x + dir * step) < 1e-3 ? step : FINE);
      if (T(x + h) >= half) { let p = x, q = x + h; for (let i = 0; i < 50; i++) { const m = (p + q) / 2; if (T(m) < half) p = m; else q = m; } return (p + q) / 2; }
      x += h;
    }
  };
  const lo = edge(-1), hi = edge(1);
  let min = 1;
  for (let i = 0; i <= 2000; i++) min = Math.min(min, T(lo + (hi - lo) * i / 2000));
  return { lo, hi, width: hi - lo, centre: (lo + hi) / 2, depth: -10 * Math.log10(min) };
}
/** Coupled-mode theory: uniform grating, coupling kappa, detuning delta = 2 pi n/lambda - pi/period. */
export function coupledMode(kappa: number, L: number, delta: number): number {
  const s2 = kappa * kappa - delta * delta;
  if (Math.abs(s2) < 1e-14 * kappa * kappa) return 1 / (1 + (kappa * L) ** 2);
  const x = Math.sqrt(Math.abs(s2)) * L, sh = s2 > 0 ? Math.sinh(x) : Math.sin(x);
  return 1 / (1 + kappa * kappa * sh * sh / Math.abs(s2));
}
/** Detuning at which the transmission of coupled-mode theory is 3 dB down, nearest to the centre. */
export function halfDetuning(kappa: number, L: number): number {
  const half = 10 ** -0.3;
  let a = 0, b = kappa;
  if (coupledMode(kappa, L, 0) > half) throw new Error('grating too weak for a 3 dB band');
  while (coupledMode(kappa, L, b) < half) { a = b; b += 1e-5 * kappa; }
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (coupledMode(kappa, L, m) < half) a = m; else b = m; }
  return (a + b) / 2;
}
/** Lagrange polynomial through the points (x, y). */
export const lagrange = (x: number[], y: number[], u: number): number => x.reduce((s, xi, i) => s + y[i]! * x.reduce((p, xj, j) => (j === i ? p : p * (u - xj) / (xi - xj)), 1), 0);
/** TE index (field along the layers) of one film between two half-spaces, or null when no mode is guided. */
export function film(n: number, below: number, above: number, t: number, lam: number): number | null {
  const k0 = 2 * Math.PI / lam, f = (m: number): number => { const k = Math.sqrt(n * n - m * m), g = (q: number): number => Math.atan(Math.sqrt(Math.max(0, m * m - q * q)) / k); return k0 * t * k - g(below) - g(above); };
  let a = Math.max(below, above), b = n - 1e-12;
  if (f(a) < 0) return null;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; }
  return (a + b) / 2;
}
