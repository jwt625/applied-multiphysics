// SPDX-License-Identifier: GPL-3.0-or-later
// Textbook index of a symmetric layered slab (half core a, optional gap t, cladding), even mode, by the exact
// dispersion equation. Used as a known answer and as the simple estimate; no finite elements.

type C = [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const sqrt = (a: C): C => { const r = Math.hypot(...a), x = Math.sqrt((r + a[0]) / 2), y = Math.sqrt(Math.max(0, (r - a[0]) / 2)); return [x, a[1] < 0 ? -y : y]; };
const cosh = (a: C): C => [Math.cosh(a[0]) * Math.cos(a[1]), Math.sinh(a[0]) * Math.sin(a[1])];
const sinh = (a: C): C => [Math.sinh(a[0]) * Math.cos(a[1]), Math.cosh(a[0]) * Math.sin(a[1])];

export interface Slab { eps: [C, C, C]; halfCore: number; gap: number; lambda: number; pol: 'TE' | 'TM' }
/** TE: field along the layers. TM: field across the layers. Zero when neff is a mode. Growth factor taken out. */
export function residual(s: Slab, neff: C): C {
  const k0 = 2 * Math.PI / s.lambda, n2 = mul(neff, neff);
  const g = s.eps.map((e) => { const r = sqrt(sub(n2, e)); return [k0 * r[0], k0 * r[1]] as C; });
  const p = s.eps.map((e, i) => (s.pol === 'TE' ? g[i]! : div(g[i]!, e)));
  const at = (c: C, x: number): C => [c[0] * x, c[1] * x];
  const f = cosh(at(g[0]!, s.halfCore)), d = mul(p[0]!, sinh(at(g[0]!, s.halfCore)));
  const ch = cosh(at(g[1]!, s.gap)), sh = sinh(at(g[1]!, s.gap));
  const f2 = s.gap ? add(mul(f, ch), div(mul(d, sh), p[1]!)) : f, d2 = s.gap ? add(mul(mul(p[1]!, f), sh), mul(d, ch)) : d;
  return add(d2, mul(p[2]!, f2));
}
/** Even mode of largest index: found without loss by a scan from `top` down to `bottom`, then followed as the loss is switched on. */
export function slabIndex(s: Slab, top: number, bottom: number): C {
  const real: Slab = { ...s, eps: s.eps.map((e) => [e[0], 0]) as [C, C, C] };
  const f = (x: number): number => residual(real, [x, 0])[0];
  const n = 4000;
  let hi = top - 1e-9 * top, lo = hi, found = false;
  for (let i = 1; i < n && !found; i++) { lo = top - (top - bottom) * i / n; if (f(lo) * f(hi) < 0) found = true; else hi = lo; }
  if (!found) throw new Error('slab: no guided mode');
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) * f(hi) < 0) lo = m; else hi = m; }
  let x: C = [(lo + hi) / 2, 0];
  const steps = s.eps.some((e) => e[1] !== 0) ? 20 : 0;
  for (let k = 1; k <= steps; k++) {
    const q: Slab = { ...s, eps: s.eps.map((e) => [e[0], e[1] * k / steps]) as [C, C, C] };
    for (let i = 0; i < 30; i++) {
      const h = 1e-6, r = residual(q, x), dr = sub(residual(q, [x[0] + h, x[1]]), residual(q, [x[0] - h, x[1]]));
      const dx = div(r, [dr[0] / (2 * h), dr[1] / (2 * h)]);
      x = sub(x, dx);
      if (Math.hypot(...dx) < 1e-13) break;
    }
  }
  return x;
}
/** Effective-index estimate of a buried rectangle, field along the width: slab of the height, then slab of the width. */
export function rectIndex(nCore: number, nClad: number, width: number, height: number, lambda: number): number {
  const c: C = [nClad ** 2, 0];
  const nv = slabIndex({ eps: [[nCore ** 2, 0], c, c], halfCore: height / 2, gap: 0, lambda, pol: 'TE' }, nCore, nClad)[0];
  return slabIndex({ eps: [[nv ** 2, 0], c, c], halfCore: width / 2, gap: 0, lambda, pol: 'TM' }, nv, nClad)[0];
}
const sell = (l: number, b: number[], c: number[]): number => b.reduce((s, x, i) => s + x * l * l / (l * l - c[i]!), 0);
/** Library fits, lambda in m: congruent LiNbO3 extraordinary (Zelmon 1997) and SiO2 (Malitson 1965). */
export const nLNe = (l: number): number => Math.sqrt(1 + sell(l * 1e6, [2.9804, 0.5981, 8.9543], [0.02047, 0.0666, 416.08]));
export const nSiO2 = (l: number): number => Math.sqrt(1 + sell(l * 1e6, [0.6961663, 0.4079426, 0.8974794], [0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2]));
