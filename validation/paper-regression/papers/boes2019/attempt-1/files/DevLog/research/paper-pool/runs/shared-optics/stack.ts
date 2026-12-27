// SPDX-License-Identifier: GPL-3.0-or-later
// Exact mode index of a flat stack of layers, with loss: fields are carried from the lower half space to the upper one
// and matched there. Known answer for the mode solver; no finite elements.
//   eps: lower half space, layers from below, upper half space; d: layer thicknesses; same length unit as lambda.
type C = [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
/** root with positive real part: decays away from the stack */
const sqrt = (a: C): C => { const r = Math.hypot(...a), x = Math.sqrt((r + a[0]) / 2), y = Math.sqrt(Math.max(0, (r - a[0]) / 2)); return [x, a[1] < 0 ? -y : y]; };
export interface Stack { eps: C[]; d: number[]; lambda: number; pol: 'TE' | 'TM' }

export function residual(s: Stack, neff: C): C {
  const k0 = 2 * Math.PI / s.lambda, n2 = mul(neff, neff);
  const g = s.eps.map((e): C => { const r = sqrt(sub(n2, e)); return [k0 * r[0], k0 * r[1]]; });
  const p = s.eps.map((e, i): C => (s.pol === 'TE' ? g[i]! : div(g[i]!, e)));
  let f: C = [1, 0], q: C = p[0]!;   // field, and its slope (divided by eps for TM)
  s.d.forEach((d, j) => {
    const i = j + 1, a = g[i]![0] * d, b = g[i]![1] * d;
    const ch: C = [Math.cosh(a) * Math.cos(b), Math.sinh(a) * Math.sin(b)], sh: C = [Math.sinh(a) * Math.cos(b), Math.cosh(a) * Math.sin(b)];
    const f2 = add(mul(f, ch), div(mul(q, sh), p[i]!));
    q = add(mul(mul(p[i]!, f), sh), mul(q, ch)); f = f2;
  });
  return add(q, mul(p.at(-1)!, f));
}
/** Mode of largest index between `top` and `bottom`. `ignore`: layers with a complex index are switched on gradually
 * from the index of the layer above them, so the mode is followed from the stack without them. */
export function stackIndex(s: Stack, top: number, bottom: number): C {
  const from = s.eps.map((e): C => [e[0], 0]);
  for (let i = from.length - 2; i > 0; i--) if (s.eps[i]![1] !== 0) from[i] = from[i + 1]!;
  const f = (x: number): number => residual({ ...s, eps: from }, [x, 0])[0];
  const n = 5000;
  let hi = top - 1e-9, lo = hi, found = false;
  for (let i = 1; i < n && !found; i++) { lo = top - (top - bottom) * i / n; if (f(lo) * f(hi) < 0) found = true; else hi = lo; }
  if (!found) throw new Error('stack: no guided mode');
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) * f(hi) < 0) lo = m; else hi = m; }
  let x: C = [(lo + hi) / 2, 0];
  const steps = s.eps.some((e) => e[1] !== 0) ? 400 : 1;
  for (let k = 1; k <= steps; k++) {
    // index, not permittivity, goes linearly: avoids a permittivity of zero on the way
    const eps = s.eps.map((e, i): C => { if (e[1] === 0) return e; const a: C = [Math.sqrt(from[i]![0]), 0], z = sqrt([-e[0], -e[1]]), b: C = [z[1], -z[0]], c: C = b[0] < 0 ? [-b[0], -b[1]] : b, m: C = [a[0] + (c[0] - a[0]) * k / steps, c[1] * k / steps]; return mul(m, m); });
    for (let i = 0; i < 40; i++) {
      const h = 1e-7, r = residual({ ...s, eps }, x), u = residual({ ...s, eps }, [x[0] + h, x[1]]), v = residual({ ...s, eps }, [x[0] - h, x[1]]);
      const dx = div(r, [(u[0] - v[0]) / (2 * h), (u[1] - v[1]) / (2 * h)]);
      x = sub(x, dx);
      if (Math.hypot(...dx) < 1e-14) break;
    }
  }
  return x;
}
/** Permittivity of a material with index n - j kappa. */
export const lossy = (n: number, kappa: number): C => [n * n - kappa * kappa, -2 * n * kappa];
