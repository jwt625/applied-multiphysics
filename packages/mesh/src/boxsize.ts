// SPDX-License-Identifier: GPL-3.0-or-later
// Planes of a refined box grid (DevLog-072), one axis at a time. The plain grid is the starting point: its cell sizes are
// upper limits, so a refinement never makes a cell larger anywhere. Size field: the smallest of
//   - the size p of a plain cell, inside that cell and within a distance p of it,
//   - the size h of a source, inside its box, or within a distance h of its face,
// each growing away from there by `grading` per length, at most ln(ratio). Between two box planes the grid gets
// n = ceil(integral dx / size) cells at equal parts of that integral. Then a new cell that overlaps a plain cell is not
// larger than it, a cell at a refined face is not larger than h, and neighbours between two box planes differ by at most
// the ratio. Across a box plane the ratio is reached by lowering the size at the plane.

import { FRESH } from '@amp/spec/fresh';

export interface SizeSource { a: number; b: number; h: number }

export interface AxisSizing {
  /** size growth per length away from the sources */
  grading: number;
  /** largest size ratio of neighbouring cells */
  ratio: number;
  hmin?: number;
  sources: SizeSource[];
}

interface Limit { a: number; b: number; h: number }

/** Piecewise linear size field on [lo, hi] from limits on intervals and a largest slope s: knots x with sizes h. */
function sizeField(lo: number, hi: number, limits: Limit[], s: number): { x: number[]; h: number[] } {
  const pts = [...new Set([lo, hi, ...limits.flatMap((l) => [l.a, l.b]).filter((v) => v > lo && v < hi)])].sort((p, q) => p - q);
  const m = pts.length - 1, H = new Float64Array(m).fill(Infinity), cap = new Float64Array(m + 1).fill(Infinity);
  const at = (v: number): number => { let p = 0, q = m; while (p < q) { const k = (p + q) >> 1; if (pts[k]! < v) p = k + 1; else q = k; } return p; };
  for (const l of limits) {
    if (l.b < lo || l.a > hi) continue;
    const i = at(Math.max(l.a, lo)), j = at(Math.min(l.b, hi));
    for (let k = i; k < j; k++) H[k] = Math.min(H[k]!, l.h);
    for (let k = i; k <= j; k++) cap[k] = Math.min(cap[k]!, l.h);
  }
  for (let k = 1; k <= m; k++) cap[k] = Math.min(cap[k]!, cap[k - 1]! + s * (pts[k]! - pts[k - 1]!));
  for (let k = m - 1; k >= 0; k--) cap[k] = Math.min(cap[k]!, cap[k + 1]! + s * (pts[k + 1]! - pts[k]!));
  const x = [lo], h = [cap[0]!];
  for (let k = 0; k < m; k++) {
    // rising from the left knot, constant at H, falling to the right knot
    const u = pts[k]!, v = pts[k + 1]!, a = cap[k]!, b = cap[k + 1]!, top = Math.min(H[k]!, (a + b + s * (v - u)) / 2);
    for (const [t, y] of [[u + (top - a) / s, top], [v - (top - b) / s, top]] as const) if (t > x[x.length - 1]! && t < v) { x.push(t); h.push(y); }
    x.push(v); h.push(b);
  }
  return { x, h };
}

/** integral dx / h up to each knot */
function integral(f: { x: number[]; h: number[] }): number[] {
  const I = [0];
  for (let j = 1; j < f.x.length; j++) { const a = f.h[j - 1]!, r = f.h[j]! / a - 1; I.push(I[j - 1]! + ((f.x[j]! - f.x[j - 1]!) / a) * (Math.abs(r) < 1e-9 ? 1 - r / 2 : Math.log1p(r) / r)); }
  return I;
}

/** About how many cells an axis gets between lo and hi, from its size field with cells of at most h: nothing is listed. */
export function cellsAlong(lo: number, hi: number, h: number, o: AxisSizing): number {
  const s = Math.min(o.grading, Math.log(o.ratio)), of = new Map(o.sources.map((q) => [`${q.a} ${q.b} ${q.h}`, q]));
  const limits = [...of.values()].map((q) => ({ ...FRESH, ...q, h: Math.max(q.h, o.hmin ?? 0) })).filter((q) => q.h < h).map((q) => (q.a === q.b ? { ...FRESH, a: q.a - q.h, b: q.b + q.h, h: q.h } : q));
  return Math.max(1, Math.ceil(integral(sizeField(lo, hi, [{ ...FRESH, a: lo, b: hi, h }, ...limits], s)).at(-1)! - 1e-9));
}

/** Planes between lo and hi (both left out) at equal parts of integral dx / h. */
function equalParts(f: { x: number[]; h: number[] }): number[] {
  const I = integral(f);
  const total = I[I.length - 1]!, n = Math.max(1, Math.ceil(total - 1e-9)), out: number[] = [];
  for (let c = 1, j = 1; c < n; c++) {
    const t = (total * c) / n;
    while (I[j]! < t) j++;
    const u = f.x[j - 1]!, v = f.x[j]!, a = f.h[j - 1]!, k = (f.h[j]! - a) / (v - u), y = t - I[j - 1]!;
    out.push(Math.min(v, u + (Math.abs(k * y) < 1e-9 ? a * y * (1 + (k * y) / 2) : (a * Math.expm1(k * y)) / k)));
  }
  return out;
}

/**
 * Refined planes of an axis. `plain`: planes of the grid without refinement (ascending); `keep`: indices into `plain` of
 * the box planes, first and last included. Without a source that asks for smaller cells the plain planes come back as they are.
 */
export function refinedAxis(plain: ArrayLike<number>, keep: readonly number[], o: AxisSizing): number[] {
  const s = Math.min(o.grading, Math.log(o.ratio)), P = Array.from(plain), n = P.length - 1;
  const src = o.sources.map((q) => ({ ...q, h: Math.max(q.h, o.hmin ?? 0) }))
    .filter((q) => { for (let i = 0; i < n; i++) if (q.h + s * Math.max(q.a - P[i + 1]!, P[i]! - q.b, 0) < (P[i + 1]! - P[i]!) * (1 - 1e-9)) return true; return false; });
  if (!src.length) return P;
  const limits: Limit[] = src.map((q) => (q.a === q.b ? { a: q.a - q.h, b: q.b + q.h, h: q.h } : { ...q }));
  for (let i = 0; i < n; i++) { const p = P[i + 1]! - P[i]!; limits.push({ a: P[i]! - p, b: P[i + 1]! + p, h: p }); }
  let out: number[] = [];
  for (let pass = 0; pass < 100; pass++) {
    out = [P[keep[0]!]!];
    const at: number[] = [];
    for (let j = 1; j < keep.length; j++) {
      const lo = P[keep[j - 1]!]!, hi = P[keep[j]!]!;
      out.push(...equalParts(sizeField(lo, hi, limits, s)), hi);
      at.push(out.length - 1);
    }
    let bad = 0;
    for (const q of at.slice(0, -1)) {
      const a = out[q]! - out[q - 1]!, b = out[q + 1]! - out[q]!;
      if (Math.max(a, b) > o.ratio * Math.min(a, b) * (1 + 1e-9)) { bad++; limits.push({ a: out[q]!, b: out[q]!, h: 0.999 * Math.min(a, b) }); }
    }
    if (!bad) break;
  }
  return out;
}

/** Every interval split in two, `times` times. */
export function halved(x: number[], times: number): number[] {
  for (let r = 0; r < times; r++) x = x.flatMap((v, i) => (i ? [0.5 * (x[i - 1]! + v), v] : [v]));
  return x;
}
