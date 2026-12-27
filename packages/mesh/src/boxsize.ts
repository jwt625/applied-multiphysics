// SPDX-License-Identifier: GPL-3.0-or-later
// Planes of a graded box grid (DevLog-072). Per axis the target size is h(x) = min(hmax, min_i (h_i + g dist(x, [a_i, b_i])))
// with a source per refined face (a plane) or box (its extent). Between two box planes the grid gets n = ceil(integral
// dx / h) cells placed at equal parts of that integral, which is exact for this piecewise linear h. `halvings` splits
// every interval in two, so levels are nested.

export interface SizeSource { a: number; b: number; h: number }

export interface AxisSizing { hmax: number; hmin?: number; grading: number; sources: SizeSource[]; halvings?: number }

/** Grid coordinates that contain every value of `planes` (ascending), with the index of the plane interval of each cell. */
export function gradedAxis(planes: ArrayLike<number>, s: AxisSizing): { x: number[]; interval: number[] } {
  const src = s.sources.map((q) => ({ ...q, h: Math.max(q.h, s.hmin ?? 0) })), g = s.grading;
  const size = (x: number): number => { let h = s.hmax; for (const q of src) h = Math.min(h, q.h + g * Math.max(q.a - x, x - q.b, 0)); return h; };
  const out = [planes[0]!], interval: number[] = [];
  for (let i = 0; i + 1 < planes.length; i++) {
    const lo = planes[i]!, hi = planes[i + 1]!;
    // kinks of h: ends of the sources, where a source reaches hmax, and where two sources meet
    const k = new Set<number>([lo, hi]), add = (x: number): void => { if (x > lo && x < hi) k.add(x); };
    for (const q of src) {
      add(q.a); add(q.b); add(q.a - (s.hmax - q.h) / g); add(q.b + (s.hmax - q.h) / g);
      for (const p of src) add((p.a + q.b + (p.h - q.h) / g) / 2);
    }
    const xs = [...k].sort((a, b) => a - b), I = [0];
    const part = (u: number, v: number): number => { const a = size(u), b = size(v), r = b / a - 1; return ((v - u) / a) * (Math.abs(r) < 1e-9 ? 1 - r / 2 : Math.log1p(r) / r); };
    for (let j = 1; j < xs.length; j++) I.push(I[j - 1]! + part(xs[j - 1]!, xs[j]!));
    const total = I[I.length - 1]!, n = Math.max(1, Math.ceil(total - 1e-9));
    for (let c = 1, j = 1; c <= n; c++) {
      let x = hi;
      if (c < n) {
        const t = (total * c) / n;
        while (I[j]! < t) j++;
        const u = xs[j - 1]!, v = xs[j]!, a = size(u), b = size(v), m = (b - a) / (v - u), y = t - I[j - 1]!;
        x = Math.min(v, u + (Math.abs(m * y) < 1e-9 ? a * y * (1 + (m * y) / 2) : (a * Math.expm1(m * y)) / m));
      }
      out.push(x); interval.push(i);
    }
  }
  let x = out, iv = interval;
  for (let r = 0; r < (s.halvings ?? 0); r++) { x = x.flatMap((v, i) => (i ? [0.5 * (x[i - 1]! + v), v] : [v])); iv = iv.flatMap((v) => [v, v]); }
  return { x, interval: iv };
}
