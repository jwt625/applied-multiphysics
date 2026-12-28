// SPDX-License-Identifier: GPL-3.0-or-later
// Rigid motions that the supports of a solid leave free, and what rounding does to the lowest eigenvalues (DevLog-033).
// A mode is one at 0 Hz when it is such a motion, not when its eigenvalue looks small: the first bending frequency of a
// thin beam lies far below the frequency scale of its length and wave speed.

import type { Mesh } from '@amp/spec/types';
import type { Csr } from './scalar.ts';
import { jacobiEigen } from '@amp/core/la/sparse';
import { bodiesOf, motionRow, partsOf, type Frames } from './determined.ts';

/** Share of a row (lengths over the size of the body) that must be new for it to stop a further motion. */
const RANK_TOL = 1e-9;

/** Adds the row to the orthonormal rows of `basis` when it is not a combination of them. */
function extend(basis: Float64Array[], row: Float64Array): boolean {
  const size = Math.hypot(...row);
  for (let pass = 0; pass < 2; pass++) for (const q of basis) { let t = 0; for (let i = 0; i < row.length; i++) t += q[i]! * row[i]!; if (t) for (let i = 0; i < row.length; i++) row[i] = row[i]! - t * q[i]!; }
  const len = Math.hypot(...row);
  if (!(len > RANK_TOL * size)) return false;
  basis.push(row.map((r) => r / len));
  return true;
}

/**
 * Basis of the motions without strain that the given components `fixed[dim * v + d]` leave free, as nodal displacements:
 * rigid motions of each connected body, and turning of parts that touch only at a point or along an edge. In axisymmetry
 * only the shift along the axis. At a node in `frames` the components, given and returned, are those along its frame.
 */
export function freeMotions(m: Mesh, mask: ArrayLike<number>, fixed: ArrayLike<number>, frames?: Frames): Float64Array[] {
  const dim = m.dim, axi = !!m.axisym, nr = axi ? 1 : dim === 3 ? 6 : 3, B = bodiesOf(m, mask), n = B.ofNode.length;
  const { body, first, links } = axi ? { body: Array.from({ length: B.count }, (_, b) => b), first: B.ofNode, links: [] } : partsOf(m, mask, B);
  const lo = new Float64Array(B.count * dim).fill(Infinity), hi = new Float64Array(B.count * dim).fill(-Infinity);
  const nodes: number[][] = Array.from({ length: B.count }, () => []);
  for (let v = 0; v < n; v++) {
    const b = B.ofNode[v]!; if (b < 0) continue;
    nodes[b]!.push(v);
    for (let d = 0; d < dim; d++) { const x = m.nodes[dim * v + d]!, i = dim * b + d; if (x < lo[i]!) lo[i] = x; if (x > hi[i]!) hi[i] = x; }
  }
  const out: Float64Array[] = [];
  for (let b = 0; b < B.count; b++) {
    const mine = body.flatMap((q, p) => (q === b ? [p] : [])), N = nr * mine.length, at = new Map(mine.map((p, i) => [p, nr * i])), basis: Float64Array[] = [];
    let L = 0; for (let d = 0; d < dim; d++) L = Math.max(L, hi[dim * b + d]! - lo[dim * b + d]!);
    const motion = (v: number, d: number): number[] => {
      if (axi) return [frames?.get(v)?.[2 + d] ?? (d === 1 ? 1 : 0)];
      const x = [0, 0, 0]; for (let e = 0; e < dim; e++) x[e] = (m.nodes[dim * v + e]! - (lo[dim * b + e]! + hi[dim * b + e]!) / 2) / (L || 1);
      return motionRow(dim, x, d, frames?.get(v));
    };
    const row = (v: number, d: number, p: number, q: number): Float64Array => { const r = new Float64Array(N); motion(v, d).forEach((t, i) => { r[at.get(p)! + i] = t; if (q >= 0) r[at.get(q)! + i] = -t; }); return r; };
    for (const [v, p, q] of links) if (at.has(p)) for (let d = 0; d < dim; d++) extend(basis, row(v, d, p, q));
    for (const v of nodes[b]!) { if (basis.length === N) break; for (let d = 0; d < dim; d++) if (fixed[dim * v + d]) extend(basis, row(v, d, first[v]!, -1)); }
    // what is left: the unit motions without their share in the rows
    for (let i = 0; i < N && basis.length < N; i++) {
      const e = new Float64Array(N); e[i] = 1;
      if (!extend(basis, e)) continue;
      const c = basis.at(-1)!, u = new Float64Array(n * dim);
      for (const v of nodes[b]!) for (let d = 0; d < dim; d++) if (!fixed[dim * v + d]) motion(v, d).forEach((t, j) => { u[dim * v + d] = u[dim * v + d]! + c[at.get(first[v]!)! + j]! * t; });
      out.push(u);
    }
  }
  return out;
}

const mul = (p: Csr, v: Float64Array, x: Float64Array): Float64Array => { const y = new Float64Array(p.n); for (let i = 0; i < p.n; i++) { let s = 0; for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) s += v[q]! * x[p.colidx[q]!]!; y[i] = s; } return y; };
const dot = (a: Float64Array, b: Float64Array): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };

/**
 * Which modes are motions without strain: at least half of the kinetic energy lies in the span of `motions` (vectors of
 * the unknowns of M). An exact mode lies in it wholly or, being M-orthogonal to it, not at all.
 */
export function strainless(pat: Csr, M: Float64Array, motions: readonly Float64Array[], modes: readonly Float64Array[]): boolean[] {
  const q: Float64Array[] = [], Mq: Float64Array[] = [];
  for (const r of motions) {
    const x = Float64Array.from(r);
    for (let pass = 0; pass < 2; pass++) q.forEach((y, i) => { const t = dot(x, Mq[i]!); for (let j = 0; j < x.length; j++) x[j] = x[j]! - t * y[j]!; });
    const Mx = mul(pat, M, x), s = Math.sqrt(dot(x, Mx));
    if (s > 0) { q.push(x.map((t) => t / s)); Mq.push(Mx.map((t) => t / s)); }
  }
  return modes.map((x) => { if (!q.length) return false; let s = 0; for (const y of Mq) s += dot(x, y) ** 2; return s > 0.5 * dot(x, mul(pat, M, x)); });
}

/** Rounding of x^T K x / x^T M x: 2.2e-16 of the sum of the sizes of its terms. */
export function rounding(pat: Csr, K: Float64Array, M: Float64Array, x: Float64Array): number {
  let s = 0;
  for (let i = 0; i < pat.n; i++) for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) s += Math.abs(x[i]! * K[q]! * x[pat.colidx[q]!]!);
  return (Number.EPSILON * s) / dot(x, mul(pat, M, x));
}

/** Share of the rounding in an eigenvalue above which the modes are taken from the strain energy instead of the matrix. */
export const LOSSY = 1e-2;
/** Largest error of an eigenvalue taken from the matrix: up to 0.04 of the rounding measured. */
export const matrixError = (rounded: number): number => 0.1 * rounded;
/** Largest error of an eigenvalue taken from the search, shift + 1 / mu: up to 0.21 of the rounding measured. */
export const shiftedError = (rounded: number): number => 0.3 * rounded;

/** Frequency (Hz) of an eigenvalue omega^2. */
export const hertz = (l: number): number => (Math.sign(l) * Math.sqrt(Math.abs(l))) / (2 * Math.PI);

/** One digit, rounded up. */
export const roundUp = (x: number): number => { const d = 10 ** Math.floor(Math.log10(x)); return Number((Math.ceil(x / d) * d).toPrecision(1)); };

/** Rounding of the stiffness has swallowed what resists a mode. */
export const tooSlender = (who: string, mode: number, l: number): Error => new Error(`${who}: the solid is too slender for its lowest frequencies: rounding of the stiffness is as large as what resists mode ${mode}, so its frequency is not certain (${Math.abs(hertz(l)).toPrecision(2)} Hz computed). A finer mesh does not help. Use a thicker or shorter body: a bending frequency goes with thickness / length^2`);

/**
 * Note on frequencies of the matrix that rounding makes uncertain by more than 0.1 %. An error when the rounding is as
 * large as an eigenvalue: from there the search mixes the lowest modes or leaves one out, which the value does not show.
 * `rounded[i]`: rounding of lambda[i], 0 for modes without strain; `error`: largest error for a rounding.
 */
export function lossNote(who: string, lambda: ArrayLike<number>, rounded: ArrayLike<number>, error: (r: number) => number): string | null {
  const at: number[] = []; let worst = 0;
  for (let i = 0; i < lambda.length; i++) {
    const l = Math.abs(lambda[i]!), r = error(rounded[i]!) / l;
    if (!(r > 2e-3)) continue;
    if (rounded[i]! >= l) throw tooSlender(who, i + 1, lambda[i]!);
    at.push(i + 1); worst = Math.max(worst, 1 - Math.sqrt(1 - r));
  }
  return at.length ? `${who}: the solid is so slender that rounding limits its lowest frequencies: mode${at.length > 1 ? 's' : ''} ${at.join(', ')} may be off by about ${roundUp(100 * worst)} %, an estimate; the true error can be larger. A finer mesh does not help` : null;
}

/** Rounding of the matrix over an eigenvalue from which even the two searches below can agree on a wrong mode. */
export const LOST = 1e3;
/**
 * The same for two independent searches of a slender solid: their difference when above 0.1 %. An error when it is above
 * 1 % or the rounding of the matrix (`rounded`, about the same for all smooth modes) is beyond LOST.
 */
export function searchNote(who: string, a: ArrayLike<number>, b: ArrayLike<number>, rounded: ArrayLike<number>): string | null {
  const at: number[] = []; let worst = 0;
  for (let i = 0; i < b.length; i++) {
    const d = Math.abs(hertz(a[i]!) - hertz(b[i]!)), f = Math.abs(hertz(b[i]!));
    if (d > 0.01 * f || rounded[i]! > LOST * Math.abs(b[i]!)) throw tooSlender(who, i + 1, b[i]!);
    if (d > 1e-3 * f) { at.push(i + 1); worst = Math.max(worst, d / f); }
  }
  return at.length ? `${who}: the solid is so slender that rounding limits its lowest frequencies: two independent searches differ by ${roundUp(100 * worst)} % in mode${at.length > 1 ? 's' : ''} ${at.join(', ')}; the true error can be larger. A finer mesh does not help` : null;
}

/**
 * Best modes within the span of `motions` (without strain, 0) and `xs`: M-orthonormal, energies from `energy` (matrix of
 * the strain energies of its arguments). In rising order.
 */
export function ritz(pat: Csr, M: Float64Array, motions: readonly Float64Array[], xs: readonly Float64Array[], energy: (xs: Float64Array[]) => Float64Array): { lambda: number[]; vecs: Float64Array[] } {
  const q: Float64Array[] = [], Mq: Float64Array[] = [], n = pat.n;
  const add = (v: Float64Array): void => {
    const x = Float64Array.from(v), s0 = Math.sqrt(dot(x, mul(pat, M, x)));
    for (let pass = 0; pass < 3; pass++) q.forEach((y, i) => { const t = dot(x, Mq[i]!); for (let j = 0; j < n; j++) x[j] = x[j]! - t * y[j]!; });
    const Mx = mul(pat, M, x), s = Math.sqrt(dot(x, Mx));
    if (s > 1e-6 * s0) { q.push(x.map((t) => t / s)); Mq.push(Mx.map((t) => t / s)); }
  };
  motions.forEach(add); const k = q.length; xs.forEach(add);
  const r = q.slice(k), p = r.length, e = p ? jacobiEigen(energy(r), p) : { values: [], vectors: new Float64Array(0) };
  const order = e.values.map((_, i) => i).sort((a, b) => e.values[a]! - e.values[b]!);
  const turned = order.map((c) => { const x = new Float64Array(n); r.forEach((y, i) => { const t = e.vectors[i * p + c]!; for (let j = 0; j < n; j++) x[j] = x[j]! + t * y[j]!; }); return x; });
  return { lambda: [...new Array<number>(k).fill(0), ...order.map((i) => e.values[i]!)], vecs: [...q.slice(0, k), ...turned] };
}
