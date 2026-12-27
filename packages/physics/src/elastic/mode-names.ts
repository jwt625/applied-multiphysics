// SPDX-License-Identifier: GPL-3.0-or-later
// Plain names of vibration modes (DevLog-072), given only where the shape of the body and its support prove what they mean:
//   - the body is one box, or one round or elliptic bar or disc, of one material: its whole surface lies on that hull
//     (a slit, a hole, a second part or an inner boundary leaves the body without names);
//   - long bodies (bars) are free or held at their two ends only, flat ones (plates) free or held at their edge only.
// Bars: every slice across the long axis moves almost as a rigid slice (at least 90 % of the kinetic energy in one kind).
// Plates: the motion is the same through the thickness. A mode that fits no name gets none (''). No result depends on them.

import type { Mesh } from '@amp/spec/types';
import { NPC, nCells, nNodes } from '../common/mesh.ts';

const SLICES = 24;
/** ratio of the root-mean-square extents above which a body counts as long, or flat */
const SLENDER = 3;
/** share of the kinetic energy that a name needs */
const SHARE = 0.9;

/** Mass share of every node: cell volume (straight cell) in equal parts to its nodes; and centre and second moments of the body. */
function massOf(m: Mesh, mask: ArrayLike<number>): { w: Float64Array; c: number[]; S: number[][] } {
  const w = new Float64Array(nNodes(m)), k = NPC[m.cells.type], C = m.cells.conn, X = m.nodes, D = m.dim, q = D + 1;
  const c = new Array<number>(D).fill(0), S = c.map(() => new Array<number>(D).fill(0));
  let M = 0;
  for (let e = 0; e < nCells(m); e++) {
    if (!mask[e]) continue;
    const at = (a: number, d: number): number => X[D * C[k * e + a]! + d]!, p = (a: number, d: number): number => at(a, d) - at(0, d);
    const v = D === 2 ? Math.abs(p(1, 0) * p(2, 1) - p(1, 1) * p(2, 0)) / 2
      : Math.abs(p(1, 0) * (p(2, 1) * p(3, 2) - p(2, 2) * p(3, 1)) - p(1, 1) * (p(2, 0) * p(3, 2) - p(2, 2) * p(3, 0)) + p(1, 2) * (p(2, 0) * p(3, 1) - p(2, 1) * p(3, 0))) / 6;
    for (let a = 0; a < k; a++) w[C[k * e + a]!]! += v / k;
    M += v;
    // moments of a simplex from its corners: int x x^T = V (sum x_a x_a^T + s s^T) / ((D + 1) (D + 2)), s = sum x_a
    const s = Array.from({ length: D }, (_, d) => { let t = 0; for (let a = 0; a < q; a++) t += at(a, d); return t; });
    for (let i = 0; i < D; i++) { c[i]! += (v * s[i]!) / q; for (let j = 0; j < D; j++) { let t = s[i]! * s[j]!; for (let a = 0; a < q; a++) t += at(a, i) * at(a, j); S[i]![j]! += (v * t) / (q * (q + 1)); } }
  }
  for (let i = 0; i < D; i++) c[i]! /= M;
  return { w, c, S: S.map((r, i) => r.map((x, j) => x / M - c[i]! * c[j]!)) };
}

/** Eigenvectors (rows) of a symmetric 2 x 2 or 3 x 3 matrix, largest eigenvalue first (Jacobi rotations). */
function principal(A: number[][]): { l: number[]; v: number[][] } {
  const n = A.length, a = A.map((r) => r.slice()), V = a.map((_, i) => a.map((__, j) => (i === j ? 1 : 0) as number));
  for (let s = 0; s < 30; s++) for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
    if (a[p]![q] === 0) continue;
    const t = 0.5 * Math.atan2(2 * a[p]![q]!, a[p]![p]! - a[q]![q]!), c = Math.cos(t), d = Math.sin(t);
    for (let k = 0; k < n; k++) { const x = a[k]![p]!, y = a[k]![q]!; a[k]![p] = c * x + d * y; a[k]![q] = c * y - d * x; }
    for (let k = 0; k < n; k++) { const x = a[p]![k]!, y = a[q]![k]!; a[p]![k] = c * x + d * y; a[q]![k] = c * y - d * x; }
    for (let k = 0; k < n; k++) { const x = V[k]![p]!, y = V[k]![q]!; V[k]![p] = c * x + d * y; V[k]![q] = c * y - d * x; }
  }
  const o = a.map((_, i) => i).sort((i, j) => a[j]![j]! - a[i]![i]!);
  return { l: o.map((i) => a[i]![i]!), v: o.map((i) => V.map((r) => r[i]!)) };
}

/** Node coordinates along the axes P (rows), from the centre c. */
const along = (m: Mesh, P: number[][], c: number[]): Float64Array[] => P.map((p) => Float64Array.from({ length: nNodes(m) }, (_, v) => { let s = 0; for (let d = 0; d < m.dim; d++) s += (m.nodes[m.dim * v + d]! - c[d]!) * p[d]!; return s; }));

/**
 * Is the body the box, or the elliptic bar or disc along axis `ax`, around the middle of its extents? True when every facet
 * of its surface (and of any inner boundary) lies on one side of that hull. `half`: half extents.
 */
function isHull(m: Mesh, inBody: ArrayLike<number>, pos: Float64Array[], half: number[], ax: number | null): boolean {
  const kf = NPC[m.facets.type], F = m.facets.conn, D = m.dim, tol = 1e-6, o = [0, 1, 2].filter((d) => d !== ax);
  const r = (v: number): number => Math.hypot(pos[o[0]!]![v]! / half[o[0]!]!, pos[o[1]!]![v]! / half[o[1]!]!);
  for (let f = 0; f < F.length / kf; f++) {
    const ns = Array.from({ length: kf }, (_, a) => F[kf * f + a]!);
    if (!ns.every((v) => inBody[v])) continue;
    let ok = false;
    for (let d = 0; d < D && !ok; d++) if (ax === null || d === ax) for (const s of [1, -1]) if (ns.every((v) => Math.abs(s * pos[d]![v]! / half[d]! - 1) < tol)) ok = true;
    if (!ok && ax !== null) {   // curved side: nodes on it, and the facet does not cut through the section
      let a = 0, b = 0;
      for (let k = 0; k < 3; k++) { a += pos[o[0]!]![ns[k]!]! / 3; b += pos[o[1]!]![ns[k]!]! / 3; }
      ok = ns.every((v) => Math.abs(r(v) - 1) < 0.02) && Math.hypot(a / half[o[0]!]!, b / half[o[1]!]!) > 0.8;
    }
    if (!ok) return false;
  }
  return true;
}

/**
 * Name per mode ('' = no simple name), or undefined when nothing can be said. `same(e, g)`: cells of one material;
 * `held` (node * dim + component): displacement components that a support holds; `u[k]`: nodal displacement of mode k.
 */
export function modeNames(m: Mesh, mask: ArrayLike<number>, same: (e: number, g: number) => boolean, held: ArrayLike<number>, freqs: ArrayLike<number>, u: readonly Float64Array[]): string[] | undefined {
  if (m.axisym || !['tri3', 'tri6', 'tet4', 'tet10'].includes(m.cells.type)) return undefined;
  const D = m.dim, k = NPC[m.cells.type], N = nNodes(m), inBody = new Uint8Array(N);
  let e0 = -1;
  for (let e = 0; e < nCells(m); e++) if (mask[e]) { if (e0 < 0) e0 = e; else if (!same(e0, e)) return undefined; for (let a = 0; a < k; a++) inBody[m.cells.conn[k * e + a]!] = 1; }
  if (e0 < 0) return undefined;
  const { w, c, S } = massOf(m, mask), P = principal(S), r = P.l.map((x) => Math.sqrt(Math.max(x, 0)));
  const long = r[0]! > SLENDER * r[1]!, flat = !long && D === 3 && r[1]! > SLENDER * r[2]!;
  if (!long && !flat) return undefined;
  let pos = along(m, P.v, c);
  // equal extents leave the two directions open: take those of a square, whose corners are the farthest nodes
  const [i, j] = long ? [1, 2] : [0, 1];
  if (D === 3 && Math.abs(P.l[i]! / P.l[j]! - 1) < 1e-6) {
    let far = -1, at = 0;
    for (let v = 0; v < N; v++) if (inBody[v]) { const h = Math.hypot(pos[i]![v]!, pos[j]![v]!); if (h > far * (1 + 1e-9)) { far = h; at = Math.atan2(pos[j]![v]!, pos[i]![v]!) - Math.PI / 4; } }
    const [x, y] = [P.v[i]!, P.v[j]!], C = Math.cos(at), Q = Math.sin(at);
    P.v[i] = x.map((t, d) => C * t + Q * y[d]!); P.v[j] = x.map((t, d) => C * y[d]! - Q * t);
    pos = along(m, P.v, c);
  }
  const half = pos.map((x) => { let lo = Infinity, hi = -Infinity; for (let v = 0; v < N; v++) if (inBody[v]) { lo = Math.min(lo, x[v]!); hi = Math.max(hi, x[v]!); } for (let v = 0; v < N; v++) x[v]! -= (lo + hi) / 2; return (hi - lo) / 2; });
  const box = isHull(m, inBody, pos, half, null);
  if (!box && !(D === 3 && isHull(m, inBody, pos, half, long ? 0 : 2))) return undefined;
  const on = (d: number, v: number): boolean => Math.abs(Math.abs(pos[d]![v]! / half[d]!) - 1) < 1e-6;
  for (let v = 0; v < N; v++) {
    let h = false; for (let d = 0; d < D; d++) h ||= !!held[D * v + d];
    if (h && inBody[v] && !(long ? on(0, v) : box ? on(0, v) || on(1, v) : Math.abs(Math.hypot(pos[0]![v]! / half[0]!, pos[1]![v]! / half[1]!) - 1) < 0.02)) return undefined;
  }
  const slot = (d: number, v: number): number => Math.max(0, Math.min(SLICES - 1, Math.floor((SLICES * (pos[d]![v]! / half[d]! + 1)) / 2)));
  const out = u.map((f, q) => {
    if (freqs[q] === 0) return 'rigid motion';
    const U = P.v.map((p) => Float64Array.from({ length: N }, (_, v) => { let s = 0; for (let d = 0; d < D; d++) s += f[D * v + d]! * p[d]!; return s; }));
    let total = 0;
    for (let v = 0; v < N; v++) for (let a = 0; a < D; a++) total += w[v]! * U[a]![v]! ** 2;
    if (flat) {
      // means over columns through the thickness: energy of the motion that the whole thickness shares
      const W = new Float64Array(SLICES ** 2), mean = [0, 1, 2].map(() => new Float64Array(SLICES ** 2)), E = [0, 0, 0];
      for (let v = 0; v < N; v++) { const b = SLICES * slot(0, v) + slot(1, v); W[b]! += w[v]!; for (let a = 0; a < 3; a++) mean[a]![b]! += w[v]! * U[a]![v]!; }
      for (let b = 0; b < W.length; b++) if (W[b]! > 0) for (let a = 0; a < 3; a++) E[a]! += mean[a]![b]! ** 2 / W[b]!;
      return E[2]! > 0.8 * total ? 'bending of the plate' : E[0]! + E[1]! > 0.8 * total ? 'motion in the plane of the plate' : '';
    }
    // per slice: mean motion, turn about the axis, and tilts, each with the kinetic energy it carries
    let stretch = 0, twist = 0;
    const shift = new Array<number>(D).fill(0), tilt = new Array<number>(D).fill(0);
    for (let s = 0; s < SLICES; s++) {
      let W = 0;
      const mean = new Array<number>(D).fill(0), y0 = new Array<number>(D).fill(0);
      for (let v = 0; v < N; v++) if (w[v]! > 0 && slot(0, v) === s) { W += w[v]!; for (let a = 0; a < D; a++) { mean[a]! += w[v]! * U[a]![v]!; y0[a]! += w[v]! * pos[a]![v]!; } }
      if (!(W > 0)) continue;
      for (let a = 0; a < D; a++) { mean[a]! /= W; y0[a]! /= W; }
      stretch += W * mean[0]! ** 2;
      let tw = 0, ip = 0;
      const ti = new Array<number>(D).fill(0), it = new Array<number>(D).fill(0);
      for (let v = 0; v < N; v++) if (w[v]! > 0 && slot(0, v) === s) {
        for (let a = 1; a < D; a++) { const y = pos[a]![v]! - y0[a]!; ti[a]! += w[v]! * y * (U[0]![v]! - mean[0]!); it[a]! += w[v]! * y * y; }
        if (D === 3) { const y = pos[1]![v]! - y0[1]!, z = pos[2]![v]! - y0[2]!; tw += w[v]! * (y * U[2]![v]! - z * U[1]![v]!); ip += w[v]! * (y * y + z * z); }
      }
      for (let a = 1; a < D; a++) { shift[a]! += W * mean[a]! ** 2; if (it[a]! > 0) tilt[a]! += ti[a]! ** 2 / it[a]!; }
      if (ip > 0) twist += tw ** 2 / ip;
    }
    const bend = shift.map((x, a) => x + tilt[a]!), b = bend.reduce((x, y) => x + y, 0);
    if (stretch > SHARE * total) return 'lengthwise';
    if (twist > SHARE * total) return 'twisting';
    // the slices tilt because the bar bends: the sideways motion carries more than the tilt
    if (b > SHARE * total && shift.reduce((x, y) => x + y, 0) > 0.5 * b) {
      const dir = D === 3 && r[1]! > 1.2 * r[2]!;
      return !dir ? 'bending' : bend[2]! > SHARE * b ? 'bending through the thickness' : bend[1]! > SHARE * b ? 'bending across the width' : 'bending';
    }
    return '';
  });
  return out.some((x) => x) ? out : undefined;
}

/** One line for the messages: named modes counted from 1, equal neighbours joined. */
export function shapeNote(names: readonly string[]): string {
  const out: string[] = [];
  for (let i = 0; i < names.length;) { let j = i; while (j + 1 < names.length && names[j + 1] === names[i]) j++; if (names[i]) out.push(`${i === j ? i + 1 : `${i + 1} to ${j + 1}`} ${names[i]}`); i = j + 1; }
  return `elastic: shape of the modes, counted from the first: ${out.join(', ')}${names.includes('') ? '. The others have no simple name' : ''}`;
}
