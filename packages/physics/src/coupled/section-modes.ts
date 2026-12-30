// SPDX-License-Identifier: GPL-3.0-or-later
// Waves of a guide on its flat end face, for ports of solids, also piezoelectric (lane wave8-d, 2026-12-28).
// n = normal of the face out of the body, s = distance along it, q = (displacement, potential) on the face, field
// q exp(lambda s), lambda = -i beta, time factor exp(+i omega t). With the flux D [strain; grad V], D = [[C, e^T], [e, -eps]]
// (symmetric), and the gradient split into its part in the face (Bt) and along n (Bn):
//   [K0 - omega^2 M + lambda (C - C^T) - lambda^2 K2] q = 0,  K0 = Bt^T D Bt, C = Bt^T D Bn, K2 = Bn^T D Bn,
// and the load of a wave on the face is f = (C^T + lambda K2) q: traction and normal displacement field in one vector. The face keeps
// the triangles and shape functions of the body. Time-averaged power along n: P = -omega/2 Im(q^H f), both parts together.
// Two solutions at one frequency obey q_m^T f_n = f_m^T q_n unless lambda_m + lambda_n = 0 (reciprocity, exact for these
// matrices): modes are orthogonal in this pair, not in the displacement alone. The matrices are real, so the mode of
// -beta is the conjugate of that of beta*, and for real beta H(beta) is Hermitian: the number of its negative values
// between two travelling modes gives the count that proves their list complete.

import { analyze } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { FRESH } from '@amp/spec/fresh';
import type { Mesh, Spec } from '@amp/spec/types';
import { bcsOf, q } from '../common/ctx.ts';
import { embedding, type CVec } from '../common/bloch.ts';
import { INERTIA_PIVOT, steady } from '../common/eigen.ts';
import { defaultRule, facetJac, shapeTable } from '../common/lagrange.ts';
import { NPC, facetNodes, facetsOn } from '../common/mesh.ts';
import { cellOrder, type Csr } from '../common/scalar.ts';
import { hdot } from '../wave2d/arnoldi-complex.ts';
import { facetCells } from './assemble.ts';
import { quadraticModes } from './general-modes.ts';
import type { PiezoProblem, PiezoSystem } from './piezo.ts';

type Cx = [number, number];

/** Flat end face behind which the guide goes on: its modes leave without reflection, one of them can come in. */
export interface SolidPort { id: string; select: string[]; /** decaying modes that take part beside all travelling ones */ decaying?: number; /** wave that comes in: number of the mode (1 = smallest beta), power (W; 2D: W/m), phase (rad) */ incident?: { mode: number; P: number; phase?: number } }
export const DECAYING_MODES = 12;

/** Conditions of type port of a solid. */
export function solidPortsOf(spec: Spec, physicsId: string): SolidPort[] {
  return bcsOf(spec, physicsId).filter((b) => b.type === 'port').map((b) => {
    const s = (b.settings ?? {}) as { mode?: number; P?: unknown; phase?: unknown; decaying?: number };
    return { id: b.id, select: b.select, ...(s.decaying !== undefined ? { decaying: s.decaying } : {}), ...(s.mode !== undefined ? { incident: { mode: s.mode, P: s.P === undefined ? 1 : q(spec, s.P, `${b.id}.P`), ...(s.phase !== undefined ? { phase: q(spec, s.phase, `${b.id}.phase`) } : {}) } } : {}) };
  });
}
/** Why ports of a solid cannot take part in a study, or null. */
export function portReason(spec: Spec, physicsId: string, study: string): string | null {
  const own = bcsOf(spec, physicsId), port = own.find((b) => b.type === 'port'), other = own.find((b) => b.type === 'periodic' || b.type === 'damped-density');
  if (!port) return null;
  if (study !== 'frequency') return `the port '${port.id}' of a solid belongs to frequency studies, not to ${/^[aeiou]/.test(study) ? 'an' : 'a'} ${study} study`;
  if (!other) return null;
  return other.type === 'periodic'
    ? `the port '${port.id}' and the periodic condition '${other.id}' cannot be used together: the waves of a port are those of a guide with free or held sides, not of one that repeats sideways. Remove one of them`
    : `the port '${port.id}' and the damped density '${other.id}' cannot be used together: ports need a body without loss. End the guide with one of them`;
}

export interface SectionMode {
  /** field exp(-i beta s) along the outward normal; Im beta < 0: it decays outwards */
  beta: Cx;
  travelling: boolean;
  /** outgoing wave on the unknowns of the face: values and load. Travelling: 1 W */
  q: CVec; f: CVec;
  /** the wave of -beta, that comes in */
  q0: CVec; f0: CVec;
}
export interface Section {
  id: string; normal: number[]; facets: number[]; /** cells of the body behind the face */ cells: number[];
  /** unknown of the body for each unknown of the face */
  dofs: Int32Array;
  pat: Csr; K0: Float64Array; M: Float64Array; C: Float64Array; Ct: Float64Array; K2: Float64Array;
  /** largest wavenumber over frequency: that of the slowest bulk wave */
  slow: number;
  /** in the plane of the port a space that carries only the potential ends beside it, and the port leaves it out */
  fieldBeside: boolean;
}

/** Matrices of the end face `select`. */
export function sectionOf(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, s: Pick<PiezoSystem, 'map' | 'fixed' | 'val'>, id: string, select: string[], who = 'piezo'): Section {
  const m: Mesh = p.mesh, dim = m.dim, nComp = dim + 1, facets = facetsOn(m, select), kf = NPC[m.facets.type], kc = NPC[m.cells.type];
  if (!facets.length) throw new Error(`${who}: port '${id}' has no faces`);
  const active = Uint8Array.from(p.solid, (v, e) => (v || p.dielectric[e] ? 1 : 0)), owner = facetCells(m, active);
  // the cells behind the port taken away, a face with another one behind it lies inside
  const rest = active.slice(); for (const e of facets) if (owner[e]! >= 0) rest[owner[e]!] = 0;
  const other = facetCells(m, rest);
  if (facets.some((e) => other[e]! >= 0)) throw new Error(`${who}: port '${id}' lies between two bodies; a port ends the model, so nothing can follow behind it. Take the body behind the face out, or choose an outer end face`);
  if (facets.every((e) => owner[e]! >= 0 && !p.solid[owner[e]!])) throw new Error(`${who}: port '${id}' covers no solid; choose the end face of the guide, and the end faces of the space around it beside that one`);
  const t = shapeTable(m.facets.type, defaultRule(m.facets.type, 2 * cellOrder(m))), rd = dim - 1, X = new Float64Array(kf * dim), nq = new Float64Array(dim);
  const read = (e: number): void => { for (let a = 0; a < kf; a++) for (let d = 0; d < dim; d++) X[dim * a + d] = m.nodes[dim * m.facets.conn[kf * e + a]! + d]!; };
  // one plane, one normal, all of it out of the body
  let normal: number[] | null = null, at = 0, size = 0;
  for (const e of facets) {
    const c = owner[e]!;
    if (c < 0) throw new Error(`${who}: port '${id}' has a face that belongs to no solid of this physics`);
    read(e); facetJac(t, 0, X, dim, nq);
    let side = 0;
    for (let d = 0; d < dim; d++) { let mid = 0; for (let a = 0; a <= dim; a++) mid += m.nodes[dim * m.cells.conn[kc * c + a]! + d]! / (dim + 1); side += (X[d]! - mid) * nq[d]!; }
    const n = Array.from(nq, (v) => (side < 0 ? -v : v));
    if (!normal) { normal = n; at = n.reduce((a, v, d) => a + v * X[d]!, 0); for (let d = 0; d < dim; d++) for (let v = d; v < m.nodes.length; v += dim) size = Math.max(size, Math.abs(m.nodes[v]!)); }
    for (let a = 0; a < kf; a++) if (n.reduce((r, v, d) => r + v * normal![d]!, 0) < 1 - 1e-9 || Math.abs(normal.reduce((r, v, d) => r + v * X[dim * a + d]!, 0) - at) > 1e-9 * size) throw new Error(`${who}: port '${id}' must be one flat end face of the body`);
  }
  const N = normal!, on = new Set(facetNodes(m, facets)), mine = new Set(facets), nf = m.facets.boundary.length;
  const near: number[] = [];
  for (let e = 0; e < nf; e++) {
    if (mine.has(e) || owner[e]! < 0 || p.solid[owner[e]!]) continue;
    let touch = 0, flat = true;
    for (let a = 0; a < kf; a++) { const v = m.facets.conn[kf * e + a]!; if (on.has(v)) touch++; if (Math.abs(N.reduce((r, x, d) => r + x * m.nodes[dim * v + d]!, 0) - at) > 1e-9 * size) flat = false; }
    if (flat && touch >= dim - 1) near.push(e);   // a common edge in 3D, a common point in 2D
  }
  // an inner face in this plane has a cell on its other side too
  let fieldBeside = false;
  if (near.length) { const less = active.slice(); for (const e of near) less[owner[e]!] = 0; const back = facetCells(m, less); fieldBeside = near.some((e) => back[e]! < 0); }
  // unknowns of the face; held ones (V = 0, u = 0) stay held along the whole guide
  const index = new Map<number, number>(), dofs: number[] = [];
  for (const v of facetNodes(m, facets)) for (let c = 0; c < nComp; c++) {
    const g = s.map[nComp * v + c]!;
    if (g < 0) continue;
    if (s.fixed[g]) { if (s.val[g] !== 0) throw new Error(`${who}: port '${id}' touches a face with a given displacement or potential other than 0`); continue; }
    if (!index.has(g)) { index.set(g, dofs.length); dofs.push(g); }
  }
  const n = dofs.length, rows = Array.from({ length: n }, () => new Map<number, number>()), nd = kf * nComp, of = new Int32Array(nd);
  const unknowns = (e: number): void => { const c = owner[e]!; for (let a = 0; a < kf; a++) for (let d = 0; d < nComp; d++) { const g = s.map[nComp * m.facets.conn[kf * e + a]! + d]!; of[nComp * a + d] = g < 0 || s.fixed[g] || !(d < dim ? p.solid[c] : p.dielectric[c]) ? -1 : index.get(g)!; } };
  for (const e of facets) { unknowns(e); for (const i of of) if (i >= 0) for (const j of of) if (j >= 0) rows[i]!.set(j, 0); }
  const rowptr = new Int32Array(n + 1), cols: number[] = [];
  rows.forEach((r, i) => { for (const j of [...r.keys()].sort((a, b) => a - b)) { r.set(j, cols.length); cols.push(j); } rowptr[i + 1] = cols.length; });
  const nnz = cols.length, pat: Csr = { ...FRESH, n, nnz, rowptr, colidx: Int32Array.from(cols) };
  const K0 = new Float64Array(nnz), M = new Float64Array(nnz), C = new Float64Array(nnz), Ct = new Float64Array(nnz), K2 = new Float64Array(nnz);
  const vi = dim === 3 ? [0, 1, 2, 3, 4, 5] : [0, 1, 5], nv = vi.length, ng = nv + dim, flux = new Map<number, Float64Array>();
  let slow = 0;
  const fluxOf = (c: number): Float64Array => {
    const S = !!p.solid[c], E = !!p.dielectric[c], key = 4 * p.matOf[c]! + (S ? 2 : 0) + (E ? 1 : 0), had = flux.get(key);
    if (had) return had;
    const mt = p.mats[p.matOf[c]!]!, D = new Float64Array(ng * ng);
    if (S) for (let i = 0; i < nv; i++) for (let j = 0; j < nv; j++) D[ng * i + j] = mt.C![vi[i]!]![vi[j]!]!;
    if (E) for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) D[ng * (nv + i) + nv + j] = -mt.eps![i]![j]!;
    if (S && E && mt.e) for (let i = 0; i < dim; i++) for (let j = 0; j < nv; j++) { D[ng * (nv + i) + j] = mt.e[i]![vi[j]!]!; D[ng * j + nv + i] = mt.e[i]![vi[j]!]!; }
    if (S) for (const i of vi) slow = Math.max(slow, Math.sqrt(mt.rho / mt.C![i]![i]!));
    flux.set(key, D);
    return D;
  };
  /** strain and grad V of component d with the gradient g */
  const column = (d: number, g: ArrayLike<number>, B: Float64Array, c: number): void => {
    const put = (i: number, v: number): void => { B[nd * i + c] = v; };
    if (d === dim) { for (let i = 0; i < dim; i++) put(nv + i, g[i]!); return; }
    if (dim === 2) { put(d, g[d]!); put(2, g[1 - d]!); return; }
    put(d, g[d]!);
    for (const [row, a, b] of [[3, 1, 2], [4, 0, 2], [5, 0, 1]] as const) { if (d === a) put(row, g[b]!); if (d === b) put(row, g[a]!); }
  };
  const Bt = new Float64Array(ng * nd), Bn = new Float64Array(ng * nd), g = new Float64Array(dim);
  for (const e of facets) {
    const D = fluxOf(owner[e]!), rho = p.solid[owner[e]!] ? p.mats[p.matOf[owner[e]!]!]!.rho : 0;
    unknowns(e); read(e);
    for (let q = 0; q < t.rule.n; q++) {
      const w = facetJac(t, q, X, dim) * t.rule.wts[q]!, off = q * kf * rd;
      const J = Array.from({ length: rd }, (_, r) => Array.from({ length: dim }, (_, d) => { let v = 0; for (let a = 0; a < kf; a++) v += X[dim * a + d]! * t.dN[off + rd * a + r]!; return v; }));
      const G = J.map((a) => J.map((b) => a.reduce((v, x, d) => v + x * b[d]!, 0))), det = rd === 1 ? G[0]![0]! : G[0]![0]! * G[1]![1]! - G[0]![1]! * G[1]![0]!, inv = rd === 1 ? [[1 / det]] : [[G[1]![1]! / det, -G[0]![1]! / det], [-G[1]![0]! / det, G[0]![0]! / det]];
      Bt.fill(0); Bn.fill(0);
      for (let a = 0; a < kf; a++) {
        for (let d = 0; d < dim; d++) { g[d] = 0; for (let r = 0; r < rd; r++) for (let u = 0; u < rd; u++) g[d]! += J[r]![d]! * inv[r]![u]! * t.dN[off + rd * a + u]!; }
        const Na = t.N[q * kf + a]!;
        for (let d = 0; d < nComp; d++) { column(d, g, Bt, nComp * a + d); column(d, N.map((v) => v * Na), Bn, nComp * a + d); }
      }
      const times = (B: Float64Array): Float64Array => { const R = new Float64Array(ng * nd); for (let i = 0; i < ng; i++) for (let l = 0; l < ng; l++) { const v = D[ng * i + l]!; if (v !== 0) for (let b = 0; b < nd; b++) R[nd * i + b]! += v * B[nd * l + b]!; } return R; };
      const Dt = times(Bt), Dn = times(Bn);
      for (let a = 0; a < nd; a++) for (let b = 0; b < nd; b++) {
        const i = of[a]!, j = of[b]!;
        if (i < 0 || j < 0) continue;
        const z = rows[i]!.get(j)!;
        let tt = 0, tn = 0, nt = 0, nn = 0;
        for (let l = 0; l < ng; l++) { const x = Bt[nd * l + a]!, y = Bn[nd * l + a]!; tt += x * Dt[nd * l + b]!; tn += x * Dn[nd * l + b]!; nt += y * Dt[nd * l + b]!; nn += y * Dn[nd * l + b]!; }
        K0[z]! += w * tt; C[z]! += w * tn; Ct[z]! += w * nt; K2[z]! += w * nn;
        if (a % nComp === b % nComp && a % nComp < dim) M[z]! += w * rho * t.N[q * kf + Math.floor(a / nComp)]! * t.N[q * kf + Math.floor(b / nComp)]!;
      }
    }
  }
  return { ...FRESH, id, normal: N, facets, cells: facets.map((e) => owner[e]!), dofs: Int32Array.from(dofs), pat, K0, M, C, Ct, K2, slow, fieldBeside };
}

const conj = (x: CVec): CVec => ({ re: x.re.slice(), im: x.im.map((v) => -v) });
const axpy = (y: CVec, a: Cx, x: CVec): void => { for (let i = 0; i < y.re.length; i++) { y.re[i]! += a[0] * x.re[i]! - a[1] * x.im[i]!; y.im[i]! += a[0] * x.im[i]! + a[1] * x.re[i]!; } };
const scaled = (x: CVec, a: Cx): CVec => { const y = { re: new Float64Array(x.re.length), im: new Float64Array(x.re.length) }; axpy(y, a, x); return y; };

/** Load f = (C^T - i beta K2) q of a wave exp(-i beta s) on the face. */
export function sectionLoad(S: Section, beta: Cx, q: CVec): CVec {
  const { pat, Ct, K2 } = S, re = new Float64Array(pat.n), im = new Float64Array(pat.n), a = beta[1], b = -beta[0];   // lambda = a + i b
  for (let i = 0; i < pat.n; i++) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const j = pat.colidx[z]!, u = Ct[z]! + a * K2[z]!, v = b * K2[z]!; re[i]! += u * q.re[j]! - v * q.im[j]!; im[i]! += u * q.im[j]! + v * q.re[j]!; }
  return { re, im };
}

/** Travelling modes (all of them, in rising order of beta) and the `decaying` slowest decaying ones at the angular frequency w. */
export function sectionModes(S: Section, w: number, decaying: number, signal?: AbortSignal): { modes: SectionMode[]; travelling: number; /** the count agrees with the list */ proved: boolean } {
  const { pat, K0, M, C, Ct, K2 } = S, n = pat.n, ref = w * S.slow;
  // unknowns scaled to a unit diagonal at the wavenumber of the slowest wave
  const d = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) if (pat.colidx[z] === i) d[i] = 1 / Math.sqrt(Math.abs(K0[z]! + ref * ref * K2[z]!));
  const cut = (f: (z: number) => number): Float64Array => { const A = new Float64Array(pat.nnz); for (let i = 0; i < n; i++) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) A[z] = d[i]! * d[pat.colidx[z]!]! * f(z); return A; };
  // in units of ref: x = beta / ref; A + x (-i G) + x^2 B
  const A = cut((z) => K0[z]! - w * w * M[z]!), G = cut((z) => ref * (C[z]! - Ct[z]!)), B = cut((z) => ref * ref * K2[z]!), zero = new Float64Array(pat.nnz);
  const E = embedding(pat), sym = analyze(E.pat);
  /** negative values of the Hermitian matrix at the real wavenumber x; null: not certain */
  const below = (x: number): number | null => {
    const H = new Float64Array(E.pat.nnz);
    for (let z = 0; z < pat.nnz; z++) { const r = A[z]! + x * x * B[z]!, i = -x * G[z]!; H[E.topL[z]!] = r; H[E.botR[z]!] = r; H[E.topR[z]!] = -i; H[E.botL[z]!] = i; }
    const F = new SupernodalLDLT(sym), r = F.factor(H, { ...FRESH, pivotTol: INERTIA_PIVOT });
    return r.ok && !r.nPerturbed && steady(E.pat, H, F.D, sym.pinv) && r.nNeg != null ? Number(r.nNeg) / 2 : null;
  };
  // beyond `far` no wave is so slow: only the potential has negative values there
  let far = 2, rest = below(far);
  for (let k = 0; k < 12; k++) { const next = below(2 * far); if (rest !== null && next === rest && k > 0) break; rest = next; far *= 2; }
  if (rest === null) throw new Error(`port '${S.id}': the count of the waves of the section failed`);
  interface Found { x: Cx; q: CVec }
  const waves: Found[] = [], fading: Found[] = [];
  const near = (a: Cx, b: Cx, tol = 1e-6): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol * Math.max(1, Math.hypot(...a));
  /** part of q outside the found waves of the same wavenumber, in the plain product; null: nothing new */
  const fresh = (list: Found[], y: Found): Found | null => {
    const q = scaled(y.q, [1 / Math.sqrt(hdot(y.q, y.q)[0]), 0]), same = list.filter((o) => near(o.x, y.x));
    for (let pass = 0; pass < 2; pass++) for (const o of same) { const c = hdot(o.q, q); axpy(q, [-c[0], -c[1]], o.q); }
    const left = Math.sqrt(hdot(q, q)[0]);
    return left < 1e-3 ? null : { ...FRESH, x: y.x, q: scaled(q, [1 / left, 0]) };
  };
  const search = (at: number, want: number): void => {
    const r = quadraticModes({ pat, K: { re: A, im: zero }, D: { re: G.map((v) => -v), im: zero }, M: { re: B.map((v) => -v), im: zero } }, { ...FRESH, w: at, nWant: Math.min(want, 2 * n - 4), tol: 1e-10, ...(signal ? { signal } : {}) });
    for (const o of r.pairs) {
      if (o.residual > 1e-7) continue;
      const x = o.root!;
      if (Math.hypot(...x) < 1e-4) continue;   // a constant potential, not a wave
      if (Math.abs(x[1]) < 1e-6) { if (x[0] > 0) { const y = fresh(waves, { ...FRESH, x: [x[0], 0], q: o.x }); if (y) waves.push(y); } }
      else { const y = fresh(fading, { ...FRESH, x, q: o.x }); if (y) fading.push(y); }
    }
  };
  /** power along n of the wave, on the scaled unknowns */
  const cross = (a: Found, b: Found): Cx => {   // -(i / 4) (qa^H fb - fa^H qb) with the load f, up to units
    const f = (o: Found): CVec => { const q = { re: o.q.re.map((v, i) => v * d[i]!), im: o.q.im.map((v, i) => v * d[i]!) }; return sectionLoad(S, [o.x[0] * ref, o.x[1] * ref], q); };
    const qa = { re: a.q.re.map((v, i) => v * d[i]!), im: a.q.im.map((v, i) => v * d[i]!) }, qb = { re: b.q.re.map((v, i) => v * d[i]!), im: b.q.im.map((v, i) => v * d[i]!) }, u = hdot(qa, f(b)) as Cx, v = hdot(f(a), qb) as Cx;
    // i w / 4 (u - v)
    return [(-w / 4) * (u[1] - v[1]), (w / 4) * (u[0] - v[0])];
  };
  // small sections have few unknowns: the search takes the travelling waves and the slowest decaying ones at once
  search(0.5137, 24 + 2 * decaying);
  /** the waves in groups of equal wavenumber */
  const grouped = (): Found[][] => { const g: Found[][] = []; for (const o of waves.sort((a, b) => a.x[0] - b.x[0])) { const last = g.at(-1); if (last && near(last[0]!.x, o.x)) last.push(o); else g.push([o]); } return g; };
  let proved = false;
  for (let turn = 0; turn < 8; turn++) {
    const groups = grouped(), at = groups.map((g) => g[0]!.x[0]);
    // a wave whose frequency rises with beta lies below w to the left of its crossing: the count falls by 1 there
    const step = groups.map((g) => g.reduce((t, o) => t + (cross(o, o)[0] > 0 ? 1 : -1), 0));
    const points = at.length ? [far, (at.at(-1)! * 2 + far) / 3, at.at(-1)! * 1.001, ...at.map((x, i) => (x + (at[i - 1] ?? 0)) / 2).reverse()] : [far, far / 2, far / 8, far / 64];
    let gap: [number, number] | null = null, right = far;
    proved = true;
    for (const x of points) {
      const c = below(x), want = rest + at.reduce((t, v, i) => t + (v > x ? step[i]! : 0), 0);
      if (c === null) proved = false;
      else if (c !== want) { gap = [x, right]; break; }
      right = x;
    }
    if (!gap) break;
    proved = false;
    // the count is right at the upper end of the gap and wrong at the lower one: halve it, then search there
    let [lo, hi] = gap;
    const inner = at.filter((v) => v > lo && v < hi);
    for (let k = 0; k < 12 && hi - lo > 1e-3; k++) { const x = (lo + hi) / 2, c = below(x), want = rest + at.reduce((t, v, i) => t + (v > x ? step[i]! : 0), 0); if (c === null || c === want) hi = x; else lo = x; }
    search((lo + hi) / 2 + 1e-5 * (inner.length + 1), 12 + 4 * turn);
  }
  const travelling: SectionMode[] = [], out = (x: Cx, q: CVec): CVec => ({ re: q.re.map((v, i) => v * d[i]!), im: q.im.map((v, i) => v * d[i]!) });
  for (const g of grouped()) {
    const done: Found[] = [];
    for (const o of g) {
      let q = o.q;
      for (let pass = 0; pass < 2; pass++) for (const b of done) { const c = cross(b, { ...o, q }), p = cross(b, b)[0], y = { re: q.re.slice(), im: q.im.slice() }; axpy(y, [-c[0] / p, -c[1] / p], b.q); q = y; }
      const P = cross({ ...o, q }, { ...o, q })[0];
      q = scaled(q, [1 / Math.sqrt(Math.abs(P)), 0]);
      // the largest component of the displacement is real and positive
      let k = 0; for (let i = 0; i < n; i++) if (Math.hypot(q.re[i]!, q.im[i]!) * d[i]! > Math.hypot(q.re[k]!, q.im[k]!) * d[k]! * (1 + 1e-6) && M[diag(pat, i)]! > 0) k = i;
      const h = Math.hypot(q.re[k]!, q.im[k]!); q = scaled(q, [q.re[k]! / h, -q.im[k]! / h]);
      done.push({ ...FRESH, x: o.x, q });
      // energy against the phase: the outgoing wave is the one of -beta
      const forward = P > 0, x: Cx = [forward ? o.x[0] * ref : -o.x[0] * ref, 0], y = out(o.x, forward ? q : conj(q)), z = conj(y);
      travelling.push({ ...FRESH, beta: x, travelling: true, q: y, f: sectionLoad(S, x, y), q0: z, f0: sectionLoad(S, [-x[0], 0], z) });
    }
  }
  travelling.sort((a, b) => a.beta[0] - b.beta[0]);
  // decaying modes with their partners beta*, whose conjugate is the wave of -beta; a pair beta, -beta* goes in together
  const fade: SectionMode[] = [], free = fading.filter((o) => o.x[1] > 0), used = new Set<Found>();
  for (const o of fading.filter((v) => v.x[1] < 0 && v.x[0] > -1e-6).sort((a, b) => b.x[1] - a.x[1])) {
    if (fade.length >= decaying) break;
    const b = free.filter((v) => !used.has(v) && near(v.x, [o.x[0], -o.x[1]], 1e-5)).sort((u, v) => Math.hypot(...hdot(conj(v.q), o.q)) - Math.hypot(...hdot(conj(u.q), o.q)))[0];
    if (!b) continue;
    used.add(b);
    const x: Cx = [o.x[0] * ref, o.x[1] * ref], q = out(o.x, o.q), z = out(b.x, conj(b.q)), put = (x: Cx, q: CVec, z: CVec): void => {
      const f = sectionLoad(S, x, q), f0 = sectionLoad(S, [-x[0], -x[1]], z), a = 1 / Math.sqrt(0.5 * w * Math.hypot(...hdot(q, f)) || 1), c = 1 / Math.sqrt(0.5 * w * Math.hypot(...hdot(z, f0)) || 1);
      fade.push({ ...FRESH, beta: x, travelling: false, q: scaled(q, [a, 0]), f: scaled(f, [a, 0]), q0: scaled(z, [c, 0]), f0: scaled(f0, [c, 0]) });
    };
    put(x, q, z);
    if (Math.abs(o.x[0]) > 1e-6) put([-x[0], x[1]], conj(q), conj(z));
  }
  return { modes: [...travelling, ...fade], travelling: travelling.length, proved };
}

function diag(p: Csr, i: number): number { for (let z = p.rowptr[i]!; z < p.rowptr[i + 1]!; z++) if (p.colidx[z] === i) return z; return -1; }
