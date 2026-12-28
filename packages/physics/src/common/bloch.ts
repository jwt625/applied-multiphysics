// SPDX-License-Identifier: GPL-3.0-or-later
// Bloch / Floquet periodicity for every nodal solver (DevLog-050 s.1.2; vector fields and 3D: lane solid-periodic,
// 2026-12-27). Periodic conditions pair the nodes of opposite cell sides (@amp/mesh); a union-find with translation
// offsets maps every node i to a root node r(i) with x_i = x_r + T_i. A Bloch field u(x + a) = u(x) exp(-j k.a) (time
// convention exp(+j omega t)) then has u_i = p_i u_r, p_i = exp(-j k.T_i). The test functions of the unconjugated weak
// form carry 1 / p_i (so that the co-normal fluxes of the two sides cancel), hence the reduced operator
// R[r(i), r(j)] += q_i A_ij p_j with q_i = 1 / p_i, the reduced load b_r += q_i b_i, and the expansion u_i = p_i u_r.
// For real k, q = conj(p) and a Hermitian A stays Hermitian. Several unknowns per node (node * nComp + component) share
// the factor of their node.

import type { Mesh } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { analyze, type SymbolicAnalysis } from '@amp/core/la/sparse';
import { pairPeriodicNodes, pairPeriodicFaces, pairTurnedFaces, type SideTurn } from '@amp/mesh';
import { shiftInvertEigen, type EigenCheck, type EigenResult } from './eigen.ts';
import { matrixError, rounding } from './rigid.ts';
import type { Csr } from './scalar.ts';

export interface CVec { re: Float64Array; im: Float64Array }

export type V2 = [number, number];

export interface PeriodicCondition { id: string; facets: number[]; /** reduced Bloch component k.a / (2 pi) for eigen studies / sources */ k?: number; /** sector: azimuthal number, sides turned about an axis */ m?: number }

/** Node classes of the periodic conditions and the lattice vectors (one per condition, in listed order). */
export class PeriodicNodes {
  readonly nn: number;
  readonly dim: number;
  readonly root: Int32Array;
  /** translation from the root: x_i = x_root + T_i (dim per node) */
  readonly T: Float64Array;
  readonly lattice: number[][];
  readonly ids: string[];
  readonly kSetting: Array<number | undefined>;
  /** facets of all conditions (listed boundaries) */
  readonly facets: number[];
  /**
   * Cyclic symmetry: the only condition has sides turned about an axis. T and the lattice vector then count sectors
   * along the first component, so that p = exp(-j m 2 pi / sectors) comes from the reduced wavevector m / sectors; the
   * turn of a vector field is the solver's part (elastic/bloch.ts). `axis`: nodes on the axis, on both sides at once.
   */
  readonly turn: (SideTurn & { m: number; axis: number[] }) | null;

  constructor(mesh: Mesh, conds: PeriodicCondition[]) {
    const D = mesh.dim, nn = mesh.nodes.length / D;
    this.nn = nn; this.dim = D;
    const parent = Int32Array.from({ length: nn }, (_, i) => i);
    const off = new Float64Array(D * nn);
    this.lattice = []; this.ids = []; this.kSetting = []; this.facets = [];
    let span = 0, turn: PeriodicNodes['turn'] = null;
    const find = (i: number): number => {
      // path compression with offset accumulation (iterative)
      const path: number[] = [];
      let r = i;
      while (parent[r] !== r) { path.push(r); r = parent[r]!; }
      for (let q = path.length - 1; q >= 0; q--) {
        const n = path[q]!, p = parent[n]!;
        if (p !== r) for (let c = 0; c < D; c++) off[D * n + c]! += off[D * p + c]!;
        parent[n] = r;
      }
      return r;
    };
    const offset = (n: number, r: number): number[] => Array.from({ length: D }, (_, c) => (r === n ? 0 : off[D * n + c]!));
    for (const c of conds) {
      const what = `periodic condition '${c.id}'`;
      if (c.m !== undefined) {
        if (conds.length > 1) throw new Error(`${what}: a sector with an azimuthal number m takes no further periodic condition`);
        const r = D === 3 ? pairTurnedFaces(mesh, c.facets, what) : pairPeriodicNodes(mesh, c.facets, what, undefined, true);
        const t = 'turn' in r ? r.turn : r.sides.turn!, N = t.sectors;
        if (!Number.isInteger(c.m) || 2 * Math.abs(c.m) > N) throw new Error(`${what}: m = ${c.m}: with ${N} sectors the azimuthal number m is a whole number from 0 to ${Math.floor(N / 2)} (negative: the wave runs the other way); a wave with more periods has the same phase from sector to sector as one of these`);
        turn = { ...FRESH, ...t, m: c.m, axis: r.axis ?? [] };
        this.lattice.push(Array.from({ length: D }, (_, i) => (i ? 0 : 1))); this.ids.push(c.id); this.kSetting.push(c.m / N); this.facets.push(...c.facets);
        r.a.forEach((a, q) => { const b = r.b[q]!, lo = Math.min(a, b), hi = Math.max(a, b); parent[hi] = lo; off[D * hi] = hi === b ? 1 : -1; });
        continue;
      }
      const pr = D === 3 ? pairPeriodicFaces(mesh, c.facets, what) : pairPeriodicNodes(mesh, c.facets, what);
      const d: number[] = Array.from(pr.d);
      this.lattice.push(d); this.ids.push(c.id); this.kSetting.push(c.k); this.facets.push(...c.facets);
      span = Math.max(span, Math.hypot(...d));
      const tol = 1e-9 * span;
      for (let q = 0; q < pr.a.length; q++) {
        const a = pr.a[q]!, b = pr.b[q]!;
        const ra = find(a), rb = find(b);
        const Ta = offset(a, ra), Tb = offset(b, rb);
        if (ra === rb) {
          if (Math.hypot(...d.map((v, i) => Tb[i]! - Ta[i]! - v)) > tol) throw new Error(`${what}: the node at (${Array.from({ length: D }, (_, i) => mesh.nodes[D * b + i]).join(', ')}) m is reached by periodic translations that disagree; the periodic conditions do not describe one lattice`);
          continue;
        }
        // x_b = x_a + d: attach the larger root under the smaller one
        if (ra < rb) { parent[rb] = ra; d.forEach((v, i) => { off[D * rb + i] = Ta[i]! + v - Tb[i]!; }); }
        else { parent[ra] = rb; d.forEach((v, i) => { off[D * ra + i] = Tb[i]! - v - Ta[i]!; }); }
      }
    }
    this.turn = turn;
    this.root = new Int32Array(nn);
    this.T = new Float64Array(D * nn);
    for (let i = 0; i < nn; i++) {
      const r = find(i);
      this.root[i] = r;
      if (r !== i) for (let c = 0; c < D; c++) this.T[D * i + c] = off[D * i + c]!;
    }
  }

  /** Reciprocal vectors b_i in the span of the lattice vectors (a_i . b_j = 2 pi delta_ij). */
  reciprocal(): number[][] {
    const a = this.lattice;
    const dot = (u: readonly number[], v: readonly number[]) => { let s = u[0]! * v[0]!; for (let i = 1; i < u.length; i++) s += u[i]! * v[i]!; return s; };
    if (a.length === 1) { const s = (2 * Math.PI) / dot(a[0]!, a[0]!); return [a[0]!.map((v) => s * v)]; }
    if (!a.length || a.length > this.dim) throw new Error(`Bloch wave vector in reduced coordinates needs ${this.dim === 3 ? 'one to three' : 'one or two'} periodic conditions (lattice vectors), got ${a.length}`);
    if (this.dim === 2) {
      const [a1, a2] = a as [V2, V2];
      const det = a1[0] * a2[1] - a1[1] * a2[0];
      if (Math.abs(det) <= 1e-12 * Math.hypot(...a1) * Math.hypot(...a2)) throw new Error('the two periodic conditions have parallel lattice vectors');
      const s = (2 * Math.PI) / det;
      return [[s * a2[1], -s * a2[0]], [-s * a1[1], s * a1[0]]];
    }
    // 3D: two vectors are completed by their normal; b_i = 2 pi (a_j x a_k) / (a_1 . a_2 x a_3)
    const cross = (u: number[], v: number[]) => [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const A = a.length === 3 ? a : [a[0]!, a[1]!, cross(a[0]!, a[1]!)];
    const vol = dot(A[0]!, cross(A[1]!, A[2]!));
    if (Math.abs(vol) <= 1e-12 * Math.hypot(...A[0]!) * Math.hypot(...A[1]!) * Math.hypot(...A[2]!)) throw new Error('the periodic conditions have lattice vectors that are parallel or lie in one plane');
    return a.map((_, i) => cross(A[(i + 1) % 3]!, A[(i + 2) % 3]!).map((v) => (2 * Math.PI * v) / vol));
  }

  /** Wave vector (1/m) from reduced coordinates on the reciprocal vectors. */
  kFromReduced(kr: readonly number[]): number[] {
    const b = this.reciprocal();
    if (kr.length > b.length) throw new Error(tooMany(kr.length, b.length));
    const k = new Array<number>(this.dim).fill(0);
    kr.forEach((v, i) => { for (let c = 0; c < this.dim; c++) k[c]! += v * b[i]![c]!; });
    return k;
  }

  /** p_i = exp(-j k.T_i) for a complex wave vector k = kRe + j kIm (1/m). */
  phases(kRe: readonly number[], kIm?: readonly number[]): CVec {
    const D = this.dim, re = new Float64Array(this.nn), im = new Float64Array(this.nn);
    for (let i = 0; i < this.nn; i++) {
      let on = false, a = 0, b = 0;
      for (let c = 0; c < D; c++) { const t = this.T[D * i + c]!; if (t !== 0) on = true; a += (kIm?.[c] ?? 0) * t; b += kRe[c]! * t; }
      if (!on) { re[i] = 1; continue; }
      // -j (kr + j ki).T = ki.T - j kr.T
      const amp = Math.exp(a), ph = -b;
      re[i] = amp * Math.cos(ph); im[i] = amp * Math.sin(ph);
    }
    return { re, im };
  }
}

/** Reduction of a full nodal system (nComp unknowns per node, node * nComp + component) to the free classes. */
export class BlochReduction {
  readonly n: number;
  readonly nComp: number;
  /** unknown -> reduced unknown (-1: excluded, i.e. held at zero or outside the physics) */
  readonly red: Int32Array;
  readonly pat: Csr;
  /** full CSR entry -> reduced slot (-1 when excluded) */
  readonly slot: Int32Array;
  /** reduced unknown -> its unknown at the root node */
  readonly at: Int32Array;

  constructor(mesh: Mesh, pm: Pick<PeriodicNodes, 'nn' | 'root'>, full: Csr, excluded: Uint8Array, nComp = 1) {
    const N = pm.nn * nComp, rootOf = nComp === 1 ? pm.root : Int32Array.from({ length: N }, (_, i) => { const c = i % nComp; return pm.root[(i - c) / nComp]! * nComp + c; });
    this.nComp = nComp;
    // a class is either wholly excluded or wholly free
    const ex = new Int8Array(N).fill(-1);   // per root: 1 excluded, 0 free
    const witness = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const r = rootOf[i]!, e = excluded[i] ? 1 : 0;
      if (ex[r] === -1) { ex[r] = e; witness[r] = i; continue; }
      if (ex[r] !== e) {
        const w = witness[r]!, d = excluded[i] ? i : w, f = excluded[i] ? w : i, D = mesh.dim;
        const at = (u: number) => { const v = Math.floor(u / nComp); return Array.from({ length: D }, (_, c) => mesh.nodes[D * v + c]).join(', '); };
        throw new Error(`periodic condition: the node at (${at(d)}) m is fixed (a Dirichlet wall or outside the physics) while its periodic partner at (${at(f)}) m is free; give both sides the same wall conditions`);
      }
    }
    const red = new Int32Array(N).fill(-1);
    let n = 0;
    for (let r = 0; r < N; r++) if (rootOf[r] === r && ex[r] === 0) red[r] = n++;
    this.at = new Int32Array(n);
    for (let r = 0; r < N; r++) if (rootOf[r] === r && red[r]! >= 0) this.at[red[r]!] = r;
    for (let i = 0; i < N; i++) red[i] = red[rootOf[i]!]!;
    this.red = red; this.n = n;
    // rows: sorted union of the columns of all members of a class
    const mPtr = new Int32Array(n + 1), len = new Int32Array(n).fill(1);
    for (let i = 0; i < N; i++) { const r = red[i]!; if (r >= 0) { mPtr[r + 1]!++; len[r]! += full.rowptr[i + 1]! - full.rowptr[i]!; } }
    let cap = 0;
    for (let r = 0; r < n; r++) { mPtr[r + 1]! += mPtr[r]!; cap += len[r]!; }
    const members = new Int32Array(mPtr[n]!), at = mPtr.slice(0, n);
    for (let i = 0; i < N; i++) { const r = red[i]!; if (r >= 0) members[at[r]!++] = i; }
    const rowptr = new Int32Array(n + 1), cols = new Int32Array(cap), seen = new Int32Array(n).fill(-1);
    let z = 0;
    for (let r = 0; r < n; r++) {
      const z0 = z;
      seen[r] = r; cols[z++] = r;
      for (let m = mPtr[r]!; m < mPtr[r + 1]!; m++) {
        const i = members[m]!;
        for (let q = full.rowptr[i]!; q < full.rowptr[i + 1]!; q++) { const c = red[full.colidx[q]!]!; if (c >= 0 && seen[c] !== r) { seen[c] = r; cols[z++] = c; } }
      }
      cols.subarray(z0, z).sort();
      rowptr[r + 1] = z;
    }
    const colidx = cols.slice(0, z);
    this.pat = { ...FRESH, n, rowptr, colidx, nnz: colidx.length };
    const slot = new Int32Array(full.nnz).fill(-1);
    for (let i = 0; i < full.n; i++) {
      const ri = red[i]!;
      if (ri < 0) continue;
      for (let q = full.rowptr[i]!; q < full.rowptr[i + 1]!; q++) {
        const rj = red[full.colidx[q]!]!;
        if (rj < 0) continue;
        let lo = rowptr[ri]!, hi = rowptr[ri + 1]! - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (colidx[mid]! < rj) lo = mid + 1; else hi = mid; }
        slot[q] = lo;
      }
    }
    this.slot = slot;
  }

  /** R = Q^T A P with q = 1 / p (Aim may be null for a real A). */
  reduce(full: Csr, Are: Float64Array, Aim: Float64Array | null, p: { re: Float64Array; im: Float64Array }): { re: Float64Array; im: Float64Array } {
    const Rr = new Float64Array(this.pat.nnz), Ri = new Float64Array(this.pat.nnz), nc = this.nComp;
    for (let i = 0; i < full.n; i++) {
      if (this.red[i]! < 0) continue;
      const v = nc === 1 ? i : Math.floor(i / nc), pr = p.re[v]!, pi = p.im[v]!, d = pr * pr + pi * pi, qr = pr / d, qi = -pi / d;
      for (let k = full.rowptr[i]!; k < full.rowptr[i + 1]!; k++) {
        const s = this.slot[k]!;
        if (s < 0) continue;
        const j = full.colidx[k]!, w = nc === 1 ? j : Math.floor(j / nc);
        const ar = Are[k]!, ai = Aim ? Aim[k]! : 0;
        if (ar === 0 && ai === 0) continue;
        const jr = p.re[w]!, ji = p.im[w]!;
        // q_i a p_j
        const tr = ar * jr - ai * ji, ti = ar * ji + ai * jr;
        Rr[s]! += qr * tr - qi * ti; Ri[s]! += qr * ti + qi * tr;
      }
    }
    return { re: Rr, im: Ri };
  }

  reduceVec(br: Float64Array, bi: Float64Array, p: { re: Float64Array; im: Float64Array }): { re: Float64Array; im: Float64Array } {
    const xr = new Float64Array(this.n), xi = new Float64Array(this.n);
    for (let i = 0; i < br.length; i++) {
      const r = this.red[i]!;
      if (r < 0 || (br[i] === 0 && bi[i] === 0)) continue;
      const v = Math.floor(i / this.nComp), pr = p.re[v]!, pi = p.im[v]!, d = pr * pr + pi * pi, qr = pr / d, qi = -pi / d;
      xr[r]! += qr * br[i]! - qi * bi[i]!; xi[r]! += qr * bi[i]! + qi * br[i]!;
    }
    return { re: xr, im: xi };
  }

  /** u_i = p_i u_r for free nodes (excluded nodes left as in `into`). */
  expand(ur: Float64Array, ui: Float64Array, p: { re: Float64Array; im: Float64Array }, intoRe: Float64Array, intoIm: Float64Array): void {
    for (let i = 0; i < intoRe.length; i++) {
      const r = this.red[i]!;
      if (r < 0) continue;
      const v = Math.floor(i / this.nComp), a = ur[r]!, b = ui[r]!, pr = p.re[v]!, pi = p.im[v]!;
      intoRe[i] = pr * a - pi * b; intoIm[i] = pr * b + pi * a;
    }
  }
}

const tooMany = (k: number, n: number): string => `k has ${k} components but the cell has ${n} periodic direction${n === 1 ? '' : 's'}`;
/** Points of a path (`kPath` of a bands study) with more components than the cell has periodic directions. */
export function pathReasons(kPath: unknown, directions: number): string[] {
  const bad = (Array.isArray(kPath) ? kPath as Array<{ label?: string; k?: unknown[] }> : []).filter((p) => Array.isArray(p?.k) && p.k.length > directions);
  return bad.length ? [`path point ${bad.map((p) => `'${p.label ?? ''}'`).join(', ')}: ${tooMany(Math.max(...bad.map((p) => p.k!.length)), directions)}`] : [];
}

/** k points of a band path: corners plus `interp` points between consecutive corners (MPB `interpolate`). */
export function bandPath(corners: Array<{ label: string; k: number[] }>, interp: number): { k: number[][]; label: Array<string | null> } {
  if (!corners.length) throw new Error('bands study: kPath is empty');
  const dim = Math.max(...corners.map((c) => c.k.length));
  const pad = (v: number[]) => Array.from({ length: dim }, (_, i) => v[i] ?? 0);
  const k: number[][] = [], label: Array<string | null> = [];
  for (let s = 0; s + 1 < corners.length; s++) {
    const p = pad(corners[s]!.k), q = pad(corners[s + 1]!.k);
    for (let i = 0; i <= interp; i++) {
      const t = i / (interp + 1);
      k.push(p.map((v, d) => v + t * (q[d]! - v)));
      label.push(i === 0 ? corners[s]!.label : null);
    }
  }
  k.push(pad(corners[corners.length - 1]!.k)); label.push(corners[corners.length - 1]!.label);
  return { k, label };
}
export interface Embedding { pat: Csr; topL: Int32Array; topR: Int32Array; botL: Int32Array; botR: Int32Array }

/** Pattern of the real embedding [[Hr, -Hi], [Hi, Hr]] of a Hermitian matrix on pattern p. */
export function embedding(p: Csr): Embedding {
  const n = p.n, nnz = p.nnz;
  const rowptr = new Int32Array(2 * n + 1), colidx = new Int32Array(4 * nnz);
  const topL = new Int32Array(nnz), topR = new Int32Array(nnz), botL = new Int32Array(nnz), botR = new Int32Array(nnz);
  let w = 0;
  for (let half = 0; half < 2; half++) for (let i = 0; i < n; i++) {
    const r = half * n + i;
    rowptr[r] = w;
    for (let blk = 0; blk < 2; blk++) for (let k = p.rowptr[i]!; k < p.rowptr[i + 1]!; k++) {
      colidx[w] = blk * n + p.colidx[k]!;
      (half === 0 ? (blk === 0 ? topL : topR) : (blk === 0 ? botL : botR))[k] = w;
      w++;
    }
  }
  rowptr[2 * n] = w;
  return { pat: { ...FRESH, n: 2 * n, rowptr, colidx, nnz: w }, topL, topR, botL, botR };
}

/** Values of the real embedding of a Hermitian matrix. */
export function embedValues(e: Embedding, H: CVec): Float64Array {
  const out = new Float64Array(e.pat.nnz);
  for (let t = 0; t < H.re.length; t++) {
    out[e.topL[t]!] = H.re[t]!; out[e.botR[t]!] = H.re[t]!; out[e.topR[t]!] = -H.im[t]!; out[e.botL[t]!] = H.im[t]!;
  }
  return out;
}

/**
 * Complex eigenvectors of one eigenvalue cluster of the real embedding (DevLog-050 s.9): the cluster's real vectors
 * w = (x, y) stand for complex v = x + j y, and w and its partner (-y, x) are the same complex mode (j v). The first
 * vector is kept as is; each further one is the remaining vector with the largest part M-orthogonal (complex sense,
 * <u, M v> = u^H M v) to those already taken, Gram-Schmidt in M. At most `want` vectors; fewer when the cluster spans
 * fewer independent complex modes (odd multiplicity).
 */
export function clusterVectors(cl: Float64Array[], n: number, pat: Csr, M: { re: Float64Array; im: Float64Array }, want: number): Array<{ re: Float64Array; im: Float64Array }> {
  const mul = (vr: Float64Array, vi: Float64Array): [Float64Array, Float64Array] => {
    const yr = new Float64Array(n), yi = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sr = 0, si = 0;
      for (let t = pat.rowptr[i]!; t < pat.rowptr[i + 1]!; t++) { const j = pat.colidx[t]!, mr = M.re[t]!, mi = M.im[t]!; sr += mr * vr[j]! - mi * vi[j]!; si += mr * vi[j]! + mi * vr[j]!; }
      yr[i] = sr; yi[i] = si;
    }
    return [yr, yi];
  };
  // u^H y
  const dot = (ur: Float64Array, ui: Float64Array, yr: Float64Array, yi: Float64Array): [number, number] => {
    let r = 0, i = 0;
    for (let k = 0; k < n; k++) { r += ur[k]! * yr[k]! + ui[k]! * yi[k]!; i += ur[k]! * yi[k]! - ui[k]! * yr[k]!; }
    return [r, i];
  };
  const out: Array<{ re: Float64Array; im: Float64Array }> = [];
  if (!cl.length || want < 1) return out;
  const cand = cl.map((w) => ({ re: w.slice(0, n), im: w.slice(n, 2 * n) }));
  out.push(cand[0]!);
  const taken: Array<{ re: Float64Array; im: Float64Array; Mr: Float64Array; Mi: Float64Array; nn: number }> = [];
  const take = (v: { re: Float64Array; im: Float64Array }) => { const [Mr, Mi] = mul(v.re, v.im); taken.push({ ...v, Mr, Mi, nn: dot(v.re, v.im, Mr, Mi)[0] }); };
  take(cand[0]!);
  const used = new Set<number>([0]);
  while (out.length < want) {
    let best = -1, bestFrac = 0, bestV: { re: Float64Array; im: Float64Array } | null = null;
    for (let c = 1; c < cand.length; c++) {
      if (used.has(c)) continue;
      const r = { re: Float64Array.from(cand[c]!.re), im: Float64Array.from(cand[c]!.im) };
      const [Mr0, Mi0] = mul(r.re, r.im);
      const n0 = dot(r.re, r.im, Mr0, Mi0)[0];
      // two Gram-Schmidt passes against the taken vectors: r -= u (u^H M r) / (u^H M u)
      for (let pass = 0; pass < 2; pass++) for (const u of taken) {
        const [pr, pi] = dot(u.Mr, u.Mi, r.re, r.im);   // (M u)^H r = u^H M r (M Hermitian)
        const cr = pr / u.nn, ci = pi / u.nn;
        for (let k = 0; k < n; k++) { const a = u.re[k]!, b = u.im[k]!; r.re[k]! -= cr * a - ci * b; r.im[k]! -= cr * b + ci * a; }
      }
      const [Mr, Mi] = mul(r.re, r.im);
      const frac = n0 > 0 ? Math.sqrt(Math.max(0, dot(r.re, r.im, Mr, Mi)[0]) / n0) : 0;
      if (frac > bestFrac) { best = c; bestFrac = frac; bestV = r; }
    }
    if (best < 0 || bestFrac < 1e-6 || !bestV) break;   // the cluster holds no further independent complex mode
    used.add(best); out.push(bestV); take(bestV);
  }
  return out;
}


// ------------------------------------------------------------------------------------------- Hermitian eigenproblem

/** y = A x for a Hermitian matrix stored in full. */
export function hermitianMul(p: Csr, A: CVec, x: CVec, out: CVec = { re: new Float64Array(p.n), im: new Float64Array(p.n) }): CVec {
  const { re, im } = out;
  for (let i = 0; i < p.n; i++) {
    let r = 0, s = 0;
    for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) { const j = p.colidx[q]!, a = A.re[q]!, b = A.im[q]!, u = x.re[j]!, v = x.im[j]!; r += a * u - b * v; s += a * v + b * u; }
    re[i] = r; im[i] = s;
  }
  return { re, im };
}
/** The same as real vectors (x, y) for x + j y, and the size of the rounding in the eigenvalue of `v` (rigid.ts rounding of the real form of twice the size). */
const realMul = (p: Csr, A: CVec) => (x: Float64Array, out: Float64Array): void => { const n = p.n; hermitianMul(p, A, { re: x.subarray(0, n), im: x.subarray(n) }, { re: out.subarray(0, n), im: out.subarray(n) }); };
function realRounding(p: Csr, K: CVec, M: CVec, v: Float64Array): number {
  const n = p.n, x = { re: v.subarray(0, n), im: v.subarray(n) };
  let s = 0;
  for (let i = 0; i < n; i++) for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) { const j = p.colidx[q]!; s += Math.abs(x.re[i]!) * (Math.abs(K.re[q]! * x.re[j]!) + Math.abs(K.im[q]! * x.im[j]!)) + Math.abs(x.im[i]!) * (Math.abs(K.im[q]! * x.re[j]!) + Math.abs(K.re[q]! * x.im[j]!)); }
  return (Number.EPSILON * s) / cdotc(x, hermitianMul(p, M, x))[0];
}
/** x^H y */
export function cdotc(x: CVec, y: CVec): [number, number] {
  let r = 0, i = 0;
  for (let k = 0; k < x.re.length; k++) { r += x.re[k]! * y.re[k]! + x.im[k]! * y.im[k]!; i += x.re[k]! * y.im[k]! - x.im[k]! * y.re[k]!; }
  return [r, i];
}

export interface HermitianInput {
  pat: Csr;
  /** Hermitian matrices on `pat` (full storage) */
  K: CVec; M: CVec;
  /** the `want` eigenvalues nearest to sigma */
  sigma: number; want: number;
  /** K has no negative eigenvalue: a shift below 0 is then factored by Cholesky */
  kPsd?: boolean;
  tol?: number;
  /** start of the search */
  seed?: number;
  /** real embedding of `pat`, kept by the caller over many wavevectors */
  emb?: { current: Embedding | null };
  /** solve with K - sigma M (bloch-split.ts) at a shift, in place of a factor of the whole pencil */
  solver?: (sigma: number) => (b: Float64Array, m: number) => Float64Array;
  /** an elimination order of the unknowns (new -> old) in place of minimum degree; the analyses are kept here over many wavevectors */
  order?: { perm: Int32Array; real?: SymbolicAnalysis; twice?: SymbolicAnalysis };
  /** a null space of K taken out of every search vector (static fields of edge elements), and its dimension */
  without?: { dim: number; remove: (x: CVec) => void };
  /** with `solver`: number of eigenvalues below a value, null when not certain; sigma lies below all of them */
  below?: (theta: number) => number | null;
  signal?: AbortSignal;
}
export interface HermitianResult {
  lambda: number[];
  /** x^H M x = 1; orthogonal in M, also within a degenerate set */
  vecs: CVec[];
  /** ||K x - lambda M x|| / (||K x|| + |lambda| ||M x||) */
  residual: number[];
  /** size of the rounding in each eigenvalue (rigid.ts rounding) */
  rounded: number[];
  check: EigenCheck | undefined;
  /** clusters of the embedding whose partner was not found (0 in a sound solve) */
  unpaired: number;
  factor: string; applications: number;
}

const SPLIT = 'Cholesky of the inside of the cell, dense on its periodic sides';
/** Imaginary part zero to rounding: the pencil is solved as a real one. */
export const isRealMatrix = (A: CVec): boolean => { for (let t = 0; t < A.im.length; t++) if (Math.abs(A.im[t]!) > 1e-13 * Math.abs(A.re[t]!) + 1e-300) return false; return true; };

/**
 * Eigenpairs of a Hermitian pencil K x = lambda M x nearest to a shift, in rising order. A complex pencil is solved as
 * the real symmetric one of twice the size, in which every eigenvalue comes twice; the completeness check of
 * shiftInvertEigen (inertia) covers both forms. M may be singular as long as every wanted x has x^H M x > 0.
 */
export function hermitianEigen(o: HermitianInput): HermitianResult {
  const { pat, K, M, sigma } = o, n = pat.n, want = Math.min(o.want, n);
  const opt = { sigma, kPsd: !!o.kPsd, tol: o.tol ?? 1e-11, ...(o.seed !== undefined ? { seed: o.seed } : {}), ...(o.signal ? { signal: o.signal } : {}) };
  const none = new Float64Array(o.without ? n : 0), { without, order } = o;
  let found: Array<{ lambda: number; x: CVec; rounded: number }> = [], unpaired = 0, e: EigenResult;
  if (isRealMatrix(K) && isRealMatrix(M)) {
    const nWant = Math.min(want + 2, n);
    const real = o.solver && ((s: number) => { const solve = o.solver!(s); return (b: Float64Array, m: number): Float64Array => {   // imaginary parts are zero
      const B = new Float64Array(2 * n * m), out = new Float64Array(n * m);
      for (let c = 0; c < m; c++) B.set(b.subarray(c * n, (c + 1) * n), 2 * c * n);
      const x = solve(B, m);
      for (let c = 0; c < m; c++) out.set(x.subarray(2 * c * n, (2 * c + 1) * n), c * n);
      return out;
    }; });
    e = shiftInvertEigen({ ...opt, ...(real ? { linearSolver: (_: unknown, s: number) => ({ solveMany: real(s), label: SPLIT }), ...(o.below ? { below: o.below } : {}) } : {}), ...(without ? { project: (x: Float64Array) => { none.fill(0); without.remove({ re: x, im: none }); }, nullDim: without.dim } : {}), ...(order ? { sym: (order.real ??= analyze(pat, { perm: order.perm })) } : {}), pat, K: K.re, M: M.re, nWant, keep: want, blockSize: Math.min(4, n), maxBasis: Math.max(40, 3 * nWant + 8) });
    found = e.vecs.map((v, i) => ({ ...FRESH, lambda: e.lambda[i]!, x: { re: v, im: new Float64Array(n) }, rounded: rounding(pat, K.re, M.re, v) }));
  } else {
    // with a solver and a count of its own the search only multiplies: no matrices of twice the size
    const free = !!o.solver && !!o.below, emb = free ? null : o.emb?.current ?? embedding(pat);
    if (o.emb && emb) o.emb.current = emb;
    const twice = (t: number): number | null => { const c = o.below!(t); return c === null ? null : 2 * c; };
    const Ke = emb ? embedValues(emb, K) : new Float64Array(0), Me = emb ? embedValues(emb, M) : Ke;
    const form = emb ? { pat: emb.pat } : { pat: { ...FRESH, n: 2 * n, nnz: 4 * pat.nnz, rowptr: new Int32Array(0), colidx: new Int32Array(0) }, times: { K: realMul(pat, K), M: realMul(pat, M) } };
    for (let extra = 2; ; extra += 6) {
      const nWant = Math.min(2 * want + extra, 2 * n);
      e = shiftInvertEigen({ ...opt, ...(o.solver ? { linearSolver: (_: unknown, s: number) => ({ solveMany: o.solver!(s), label: SPLIT }), ...(o.below ? { below: twice } : {}) } : {}), ...(without ? { project: (x: Float64Array) => without.remove({ re: x.subarray(0, n), im: x.subarray(n) }), nullDim: 2 * without.dim } : {}), ...(order && emb ? { sym: (order.twice ??= analyze(emb.pat, { perm: Int32Array.from({ ...FRESH, length: 2 * n }, (_, i) => order.perm[i >> 1]! + (i & 1) * n) })) } : {}), ...form, K: Ke, M: Me, nWant, keep: Math.min(2 * want, nWant), show: { modes: want, per: 2 }, blockSize: Math.min(4, 2 * n), maxBasis: Math.max(40, 3 * nWant + 8) });
      const L = e.lambda, r = e.vecs.map((v) => (emb ? rounding(emb.pat, Ke, Me, v) : realRounding(pat, K, M, v)));
      found = []; unpaired = 0;
      // the search ends at the value farthest from sigma: only a set there, on either side, can have a partner beyond it
      const far = (1 - 1e-6) * Math.max(...L.map((l) => Math.abs(l - sigma))), cutLow = L[0]! < sigma && sigma - L[0]! >= far, cutHigh = L.at(-1)! - sigma >= far;
      for (let i = 0; i < L.length;) {
        let j = i + 1;
        while (j < L.length && L[j]! - L[j - 1]! <= Math.max(1e-7 * Math.abs(L[i]!), 2 * matrixError(r[i]!))) j++;
        // every value comes twice, so an odd set continues with the next value when rounding explains the step between them
        while ((j - i) % 2 && j < L.length && !(i === 0 && cutLow) && L[j]! - L[j - 1]! <= Math.max(1e-3 * Math.abs(L[j]!), 20 * r[j]!)) { j++; while (j < L.length && L[j]! - L[j - 1]! <= Math.max(1e-7 * Math.abs(L[i]!), 2 * matrixError(r[i]!))) j++; }
        const m = j - i, edge = (i === 0 && cutLow) || (j === L.length && cutHigh);
        // an odd set: a partner lies beyond the search, or was missed
        if (m % 2 && !edge) unpaired++;
        for (const x of clusterVectors(Array.from(e.vecs.slice(i, j)), n, pat, M, Math.floor(m / 2))) found.push({ ...FRESH, lambda: L[i]!, x, rounded: r[i]! });
        i = j;
      }
      if ((found.length >= want && (!unpaired || extra > 8)) || nWant >= 2 * n) break;
    }
  }
  found = found.map((f) => {
    const Mx = hermitianMul(pat, M, f.x), nm = 1 / Math.sqrt(cdotc(f.x, Mx)[0]), x = { re: f.x.re.map((v) => v * nm), im: f.x.im.map((v) => v * nm) };
    return { ...FRESH, x, lambda: cdotc(x, hermitianMul(pat, K, x))[0], rounded: f.rounded };
  });
  found = found.sort((a, b) => Math.abs(a.lambda - sigma) - Math.abs(b.lambda - sigma)).slice(0, want).sort((a, b) => a.lambda - b.lambda);
  const norm = (v: CVec) => Math.sqrt(cdotc(v, v)[0]);
  const residual = found.map(({ x, lambda }) => {
    const Kx = hermitianMul(pat, K, x), Mx = hermitianMul(pat, M, x), size = norm(Kx) + Math.abs(lambda) * norm(Mx);
    for (let k = 0; k < n; k++) { Kx.re[k]! -= lambda * Mx.re[k]!; Kx.im[k]! -= lambda * Mx.im[k]!; }
    return norm(Kx) / (size || 1);
  });
  return { ...FRESH, lambda: found.map((f) => f.lambda), vecs: found.map((f) => f.x), residual, rounded: found.map((f) => f.rounded), check: e.stats.check, unpaired, factor: o.solver ? SPLIT : e.stats.factor, applications: e.stats.opApplications };
}

// --------------------------------------------------------------------------------------------------- mode following

/** eigenvalues (frequency squared) closer than this count as one set */
const SAME = 2e-3;
/**
 * Follows modes from one wavevector to the next by their shape. A mode u = w(x) exp(-j k.x) changes its periodic part w
 * slowly with k, also where two frequencies cross; the share of the energy that w of one point has in the modes of the
 * next tells which one goes on. In a set of equal frequency (within 0.1 %, which the mesh can split) the followed shape
 * is the part of the old shape in the set.
 */
export class ModeFollower {
  /** per wavevector: position of every followed mode in the list of that wavevector, -1 once it has left the list */
  readonly at: number[][] = [];
  /** smallest share with which a mode was carried on */
  weakest = 1;
  private refs: Array<CVec | null> = [];
  /** followed modes of equal frequency at the last wavevector: any mixture of them is as good */
  private equal: number[][] = [];
  private readonly pat: Csr;
  /** mass matrix at k = 0; null: there is one wavevector only and nothing to follow */
  private readonly M: CVec | null;
  /** positions of the reduced unknowns (dim per unknown) */
  private readonly x: Float64Array;
  private readonly dim: number;
  constructor(pat: Csr, M: CVec | null, x: Float64Array, dim: number) { this.pat = pat; this.M = M; this.x = x; this.dim = dim; }

  /** Modes of the next wavevector: reduced eigenvectors and eigenvalues in rising order. */
  add(k: readonly number[], vecs: readonly CVec[], lambda: readonly number[]): void {
    if (!this.M) { this.at.push(vecs.map((_, i) => i)); return; }
    const M = this.M, n = this.pat.n, D = this.dim, c = new Float64Array(n), s = new Float64Array(n);
    for (let i = 0; i < n; i++) { let t = 0; for (let d = 0; d < D; d++) t += k[d]! * this.x[D * i + d]!; c[i] = Math.cos(t); s[i] = Math.sin(t); }
    const unit = (v: CVec): CVec => { const f = 1 / Math.sqrt(cdotc(v, hermitianMul(this.pat, M, v))[0]); return { re: v.re.map((t) => t * f), im: v.im.map((t) => t * f) }; };
    const w = vecs.map((v) => unit({ re: v.re.map((a, i) => a * c[i]! - v.im[i]! * s[i]!), im: v.im.map((b, i) => b * c[i]! + v.re[i]! * s[i]!) }));
    const sets: number[][] = [];
    for (let j = 0; j < w.length; j++) { const l = sets.at(-1); if (l && lambda[j]! - lambda[l[0]!]! <= SAME * Math.abs(lambda[j]!)) l.push(j); else sets.push([j]); }
    if (!this.at.length) { this.refs = w; this.at.push(w.map((_, i) => i)); this.equal = sets.filter((q) => q.length > 1); return; }
    const Mw = w.map((v) => hermitianMul(this.pat, M, v));
    for (const g of this.equal) this.unmix(g, w, Mw);
    const O = this.refs.map((r) => (r ? Mw.map((m) => cdotc(m, r)) : []));   // w_j^H M r_b
    const cand = this.refs.flatMap((r, b) => (r ? sets.map((q, i) => ({ ...FRESH, b, i, share: q.reduce((t, j) => t + O[b]![j]![0] ** 2 + O[b]![j]![1] ** 2, 0) })) : [])).sort((p, q) => q.share - p.share || p.b - q.b);
    const at = this.refs.map(() => -1), used = sets.map(() => 0), next: Array<CVec | null> = this.refs.map(() => null), inSet: CVec[][] = sets.map(() => []);
    for (const { b, i, share } of cand) {
      if (share < 0.5) break;
      const q = sets[i]!;
      if (at[b] !== -1 || used[i]! >= q.length) continue;
      at[b] = q[used[i]!++]!;
      this.weakest = Math.min(this.weakest, share);
      let v = w[q[0]!]!;
      if (q.length > 1) {
        v = { re: new Float64Array(n), im: new Float64Array(n) };
        for (const j of q) { const [a, g] = O[b]![j]!; for (let t = 0; t < n; t++) { v.re[t]! += a * w[j]!.re[t]! - g * w[j]!.im[t]!; v.im[t]! += a * w[j]!.im[t]! + g * w[j]!.re[t]!; } }
        for (const u of inSet[i]!) { const [a, g] = cdotc(hermitianMul(this.pat, M, u), v); for (let t = 0; t < n; t++) { v.re[t]! -= a * u.re[t]! - g * u.im[t]!; v.im[t]! -= a * u.im[t]! + g * u.re[t]!; } }
        v = unit(v);
        inSet[i]!.push(v);
      }
      next[b] = v;
    }
    this.refs = next; this.at.push(at);
    this.equal = sets.map((q) => at.flatMap((j, b) => (q.includes(j) ? [b] : []))).filter((g) => g.length > 1);
  }

  /** Modes of equal frequency that part at the next wavevector: replaces them by the mixtures nearest to the new modes. */
  private unmix(g: readonly number[], w: readonly CVec[], Mw: readonly CVec[]): void {
    const refs = g.map((b) => this.refs[b]!), n = this.pat.n;
    const near = w.map((_, j) => { const o = refs.map((r) => cdotc(r, Mw[j]!)); return { ...FRESH, j, o, share: o.reduce((t, [a, b]) => t + a * a + b * b, 0) }; }).filter((e) => e.share > 0.5).sort((p, q) => q.share - p.share || p.j - q.j).slice(0, g.length).sort((p, q) => p.j - q.j);
    if (near.length < g.length) return;
    const got: CVec[] = [];
    for (const { o } of near) {
      const v: CVec = { re: new Float64Array(n), im: new Float64Array(n) };
      refs.forEach((r, i) => { const [a, b] = o[i]!; for (let t = 0; t < n; t++) { v.re[t]! += a * r.re[t]! - b * r.im[t]!; v.im[t]! += a * r.im[t]! + b * r.re[t]!; } });
      for (const u of got) { const [a, b] = cdotc(hermitianMul(this.pat, this.M!, u), v); for (let t = 0; t < n; t++) { v.re[t]! -= a * u.re[t]! - b * u.im[t]!; v.im[t]! -= a * u.im[t]! + b * u.re[t]!; } }
      const len = Math.sqrt(cdotc(v, hermitianMul(this.pat, this.M!, v))[0]);
      if (!(len > 0.3)) return;
      got.push({ re: v.re.map((t) => t / len), im: v.im.map((t) => t / len) });
    }
    g.forEach((b, i) => { this.refs[b] = got[i]!; });
  }
}
