// SPDX-License-Identifier: GPL-3.0-or-later
// Lumped capacitors, inductors and resistors on the terminals of a piezoelectric body. One terminal carries at most a
// series branch (R, L and C in a row between its voltage source and the electrode) and one element of each kind in
// parallel (electrode to ground). That is all: no nodes, no elements between two terminals, no mutual inductance.
// Time factor exp(+i omega t). Series impedance Zs = R + i w L + 1 / (i w C); parallel admittance Yp = 1/R + 1/(i w L) + i w C.

import type { Csr } from '../common/scalar.ts';

/** Values in farad, henry, ohm (for a 2D body without a length: per metre of it, i.e. F/m, H m, ohm m). */
export interface Rlc { R?: number; L?: number; C?: number }
export type Cx = readonly [number, number];
/** A path from the electrode to ground in an eigen study: a capacitor, an inductor, or both in a row. */
export interface Branch { C?: number; L?: number }

export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
export const seriesZ = (e: Rlc, w: number): Cx => [e.R ?? 0, (e.L !== undefined ? w * e.L : 0) - (e.C !== undefined ? 1 / (w * e.C) : 0)];
export const parallelY = (e: Rlc, w: number): Cx => [e.R !== undefined ? 1 / e.R : 0, (e.C !== undefined ? w * e.C : 0) - (e.L !== undefined ? 1 / (w * e.L) : 0)];

/** Eigen study: paths from the electrode to ground; a voltage source is a short, a charge or current source is open. */
export function branchesOf(id: string, series: Rlc | undefined, parallel: Rlc | undefined): Branch[] {
  if (series?.R !== undefined || parallel?.R !== undefined) throw new Error(`terminal '${id}': a resistor makes the eigenvalue problem quadratic in the frequency, which is not solved; remove it, or use a frequency study`);
  const out: Branch[] = [];
  if (series) out.push({ ...(series.C !== undefined ? { C: series.C } : {}), ...(series.L !== undefined ? { L: series.L } : {}) });
  if (parallel?.C !== undefined) out.push({ C: parallel.C });
  if (parallel?.L !== undefined) out.push({ L: parallel.L });
  return out;
}

export interface ScaledPencil { pat: Csr; K: Float64Array; M: Float64Array; /** x = scale x' */ scale: Float64Array }

/**
 * Add the branches of the electrodes (`at`: unknown of the electrode voltage V) to a scaled symmetric pencil. Row of V:
 * -(charge on the electrode) + sum of branch charges = 0. Capacitor alone: charge -C V, on the diagonal. With an
 * inductor: one more unknown q, the charge through the branch, with the row V + q / C = omega^2 L q.
 */
export function addBranches(s: ScaledPencil, on: ReadonlyArray<{ at: number; branches: readonly Branch[] }>): ScaledPencil & { inductors: Array<{ electrode: number; at: number; L: number }> } {
  const inductors: Array<{ electrode: number; at: number; L: number; C?: number }> = [], n0 = s.pat.n;
  const caps: Array<{ at: number; C: number }> = [];
  on.forEach((o, electrode) => { for (const b of o.branches) {
    if (b.L !== undefined) inductors.push({ electrode, at: n0 + inductors.length, L: b.L, ...(b.C !== undefined ? { C: b.C } : {}) });
    else if (b.C !== undefined) caps.push({ at: o.at, C: b.C });
  } });
  if (!inductors.length && !caps.length) return { ...s, inductors };
  const add = inductors.length, n = n0 + add, per = new Int32Array(n0);
  for (const l of inductors) per[on[l.electrode]!.at]!++;
  const nnz = s.pat.nnz + 3 * add, rowptr = new Int32Array(n + 1), colidx = new Int32Array(nnz), K = new Float64Array(nnz), M = new Float64Array(nnz);
  const scale = new Float64Array(n); scale.set(s.scale);
  // V and q are scaled so that their coupling is 1
  for (const l of inductors) scale[l.at] = 1 / s.scale[on[l.electrode]!.at]!;
  let z = 0;
  for (let i = 0; i < n0; i++) {
    for (let q = s.pat.rowptr[i]!; q < s.pat.rowptr[i + 1]!; q++) {
      colidx[z] = s.pat.colidx[q]!; K[z] = s.K[q]!; M[z] = s.M[q]!;
      if (colidx[z] === i) for (const c of caps) if (c.at === i) K[z]! -= c.C * scale[i]! ** 2;
      z++;
    }
    if (per[i]) for (const l of inductors) if (on[l.electrode]!.at === i) { colidx[z] = l.at; K[z] = 1; z++; }
    rowptr[i + 1] = z;
  }
  for (const l of inductors) {
    colidx[z] = on[l.electrode]!.at; K[z] = 1; z++;
    colidx[z] = l.at; K[z] = l.C !== undefined ? scale[l.at]! ** 2 / l.C : 0; M[z] = l.L * scale[l.at]! ** 2; z++;
    rowptr[l.at + 1] = z;
  }
  return { pat: { n, rowptr, colidx, nnz }, K, M, scale, inductors };
}

/** Solve the dense complex system A x = b (row major, Gauss with row pivoting; rows scaled to their largest entry). */
export function solveDense(A: Cx[][], b: Cx[]): Cx[] {
  const n = b.length, a = A.map((r, i) => { const big = Math.max(...r.map((x) => Math.hypot(x[0], x[1]))) || 1; return [...r, b[i]!].map((x): Cx => [x[0] / big, x[1] / big]); });
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.hypot(...a[i]![c]!) > Math.hypot(...a[p]![c]!)) p = i;
    [a[c], a[p]] = [a[p]!, a[c]!];
    const d = a[c]![c]!, m = d[0] ** 2 + d[1] ** 2;
    if (!(m > 1e-28)) throw new Error('piezo: the voltages of the terminals are not determined at this frequency');
    const inv: Cx = [d[0] / m, -d[1] / m];
    for (let j = c; j <= n; j++) a[c]![j] = cmul(a[c]![j]!, inv);
    for (let i = 0; i < n; i++) if (i !== c) { const f = a[i]![c]!; if (f[0] || f[1]) for (let j = c; j <= n; j++) { const t = cmul(f, a[c]![j]!); a[i]![j] = [a[i]![j]![0] - t[0], a[i]![j]![1] - t[1]]; } }
  }
  return a.map((r) => r[n]!);
}
