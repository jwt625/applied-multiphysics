// SPDX-License-Identifier: GPL-3.0-or-later
// Refractive index of a symmetric cell from S11 and S21 (time factor exp(+j omega t)), and the frequency where its real
// part is zero. Names: n_<Hz> real part, k_<Hz> imaginary part, zero crossing, power = largest | |S11|^2 + |S21|^2 - 1 |.

type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const add = (a: C, b: C, s = 1): C => [a[0] + s * b[0], a[1] + s * b[1]];
const sqrt = (a: C): C => { const r = Math.hypot(...a), x = Math.sqrt(Math.max(0, (r + a[0]) / 2)); return [x, (a[1] < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (r - a[0]) / 2))]; };
const one: C = [1, 0];

/** z^2 = ((1 + S11)^2 - S21^2)/((1 - S11)^2 - S21^2), Re z >= 0; exp(-j n k d) = S21/(1 - S11 (z - 1)/(z + 1)).
 *  Where z is imaginary within 1e-3 (no propagation) its sign is undefined and the decaying wave is taken. */
export function index(s11: C, s21: C, kd: number): C {
  const p = add(one, s11), m = add(one, s11, -1), t2 = mul(s21, s21);
  let z = sqrt(div(add(mul(p, p), t2, -1), add(mul(m, m), t2, -1)));
  const wave = (q: C): C => div(s21, add(one, mul(s11, div(add(q, one, -1), add(q, one))), -1));
  let x = wave(z);
  if (z[0] < 1e-3 * Math.hypot(...z) && Math.hypot(...x) > 1) { z = [-z[0], -z[1]]; x = wave(z); }
  return [-Math.atan2(x[1], x[0]) / kd, Math.log(Math.hypot(...x)) / kd];   // branch closest to zero
}

/** First zero of y(f): at the first sign change without a jump (step below a quarter of the branch spacing), or the first
 *  |y| < 1e-3. Least-squares parabola through three points on each side; straight line when it has no root there. 0 = none. */
export function firstZero(f: number[], y: number[], spacing: number[]): number {
  for (let i = 0; i < f.length; i++) {
    if (Math.abs(y[i]!) < 1e-3) return f[i]!;
    if (i + 1 >= f.length || y[i]! * y[i + 1]! > 0 || Math.abs(y[i + 1]! - y[i]!) > spacing[i]! / 4) continue;
    const mid = (f[i]! + f[i + 1]!) / 2, u: number[] = [], v: number[] = [];
    for (let k = Math.max(0, i - 2); k <= Math.min(f.length - 1, i + 3); k++) { u.push((f[k]! - mid) / 25); v.push(y[k]!); }
    const S = [0, 1, 2, 3, 4].map((p) => u.reduce((a, x) => a + x ** p, 0)), T = [0, 1, 2].map((p) => u.reduce((a, x, k) => a + x ** p * v[k]!, 0));
    const det = (a: number[]) => a[0]! * (a[4]! * a[8]! - a[5]! * a[7]!) - a[1]! * (a[3]! * a[8]! - a[5]! * a[6]!) + a[2]! * (a[3]! * a[7]! - a[4]! * a[6]!);
    const M = [S[0]!, S[1]!, S[2]!, S[1]!, S[2]!, S[3]!, S[2]!, S[3]!, S[4]!], D = det(M);
    const c = [0, 1, 2].map((j) => det(M.map((q, k) => (k % 3 === j ? T[(k - j) / 3]! : q))) / D), disc = c[1]! ** 2 - 4 * c[2]! * c[0]!;
    const roots = (Math.abs(c[2]!) < 1e-12 ? [-c[0]! / c[1]!] : disc < 0 ? [] : [1, -1].map((s) => (-c[1]! + s * Math.sqrt(disc)) / (2 * c[2]!))).filter((r) => Math.abs(r) <= 1.5);
    if (roots.length) return mid + 25 * roots.sort((a, b) => Math.abs(a) - Math.abs(b))[0]!;
    return f[i]! + (f[i + 1]! - f[i]!) * y[i]! / (y[i]! - y[i + 1]!);
  }
  return 0;
}

export function extract(sol: { scalars: Record<string, { value: number }>; steps?: { values: ArrayLike<number> } }, c: { id: string; params: Record<string, number | string> }): number {
  const num = (k: string): number => { const v = c.params[k]; if (typeof v !== 'number') throw new Error(`${k}: state it as a number in the setup`); return v; };
  const c0 = num('c0'), a = num('a') / 1000, La = num('La') / 1000, f = Array.from(sol.steps!.values), s = (n: string, i: number): C => [sol.scalars[`${n}_re_${i}`]!.value, sol.scalars[`${n}_im_${i}`]!.value];
  const power = f.map((_, i) => Math.abs(Math.hypot(...s('S11', i)) ** 2 + Math.hypot(...s('S21', i)) ** 2 - 1));
  if (c.id === 'power') return Math.max(...power);
  const n = f.map((x, i) => { const k = (2 * Math.PI * x) / c0, r: C = [Math.cos(2 * k * La), Math.sin(2 * k * La)]; return index(mul(s('S11', i), r), mul(s('S21', i), r), k * a); });
  if (c.id === 'f_zero') return firstZero(f, n.map((x) => x[0]), f.map((x) => c0 / x / a));
  const m = /^([nk])_(\d+)/.exec(c.id), i = f.findIndex((x) => Math.abs(x - Number(m?.[2])) < 1e-6);
  if (!m || i < 0) throw new Error(`no rule for '${c.id}'`);
  return n[i]![m[1] === 'n' ? 0 : 1];
}
