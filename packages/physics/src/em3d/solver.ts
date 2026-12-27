// SPDX-License-Identifier: GPL-3.0-or-later
// Kernel of the driven 3D wave solver at one frequency, time convention exp(+j omega t):
//   int nu curl E . curl W - k0^2 int eps E . W + sum_sheets gamma int E_t . W_t + sum_ports (modal terms) = sources,
// complex symmetric, edge elements of order 1 or 2. gamma = j omega mu0 / Zs for a sheet or wall of surface impedance Zs.
// The modal terms of the ports are V K V^T with a few columns per port; they stay out of the sparse matrix A0 and enter
// through the small system (I + K V^T A0^-1 V) y = K V^T A0^-1 b, x = A0^-1 b - A0^-1 V y (Woodbury identity). A0 holds an
// absorbing sheet on every port, so it is regular at every real frequency.

import type { Mesh } from '@amp/spec/types';
import { buildElementPattern, elementSlots, analyze } from '@amp/core/la/sparse';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { CMat, cluFactor, cluSolve } from '@amp/core/la/dense';
import { tetMatricesP } from '@amp/core/fem/hcurl';
import { buildSpace } from '@amp/core/fem/space';
import { restrict, type Csr } from '../common/scalar.ts';
import { tetGrads } from './index.ts';
import { toHcurlMesh, type HcurlMesh } from './base.ts';
import { cellDissection } from './order.ts';
import { CellEval, Faces, cmul, tensorMatrices, type Cx, type Tensor } from './elements.ts';

/** Largest factor the solver starts with, bytes (complex entries of 16 bytes); a run above it stops with its size. */
export const DRIVEN_MAX_FACTOR_BYTES = 2 * 2 ** 30;

export interface CVec { re: Float64Array; im: Float64Array }
export const cvec = (n: number): CVec => ({ re: new Float64Array(n), im: new Float64Array(n) });
export const dotT = (a: CVec, b: CVec): Cx => {
  let r = 0, i = 0;
  for (let k = 0; k < a.re.length; k++) { const p = a.re[k]!, q = a.im[k]!, s = b.re[k]!, t = b.im[k]!; r += p * s - q * t; i += p * t + q * s; }
  return [r, i];
};
export const axpy = (y: CVec, c: Cx, x: CVec): void => {
  for (let k = 0; k < y.re.length; k++) { const a = x.re[k]!, b = x.im[k]!; y.re[k]! += c[0] * a - c[1] * b; y.im[k]! += c[0] * b + c[1] * a; }
};

export interface CellMedia { epsRe: Float64Array; epsIm: Float64Array; mu: Float64Array }
/** Impedance sheet: facets and gamma (1/m) per facet. */
export interface Sheet { facets: readonly number[]; gamma: (facet: number) => Cx }
/** Per matched-layer cell: tensors Lambda of the medium factor eps -> eps Lambda, nu -> nu Lambda^-1. */
export interface Layer { cell: Uint8Array; mass: (t: number) => Tensor; curl: (t: number) => Tensor }

type Space = { nDof: number; ndt: number; tetDofs: Int32Array; faceDofs: (v: ArrayLike<number>) => Int32Array };

export class DrivenSolver {
  readonly mesh: Mesh; readonly order: 1 | 2; readonly mask: Uint8Array; readonly hm: HcurlMesh; readonly space: Space;
  readonly faces: Faces; readonly useCurved: boolean;
  /** 1 = tangential field held at zero (conducting surfaces) */
  readonly fixed: Uint8Array; readonly fixedNode: Uint8Array; readonly fixedEdge: Uint8Array;
  readonly pat: Csr; readonly inv: Int32Array; readonly map: Int32Array;
  readonly sym: ReturnType<typeof analyze>;
  readonly re: Float64Array; readonly im: Float64Array;
  private slots: Int32Array; private to: Int32Array; private full: Csr;
  private fac: ReturnType<typeof makeFactor>;
  private cells = new Map<number, CellEval>();
  nPerturbed = 0; residual = 0;

  constructor(mesh: Mesh, order: 1 | 2, mask: Uint8Array, pecFacets: readonly number[]) {
    this.mesh = mesh; this.order = order; this.mask = mask;
    const hm = this.hm = toHcurlMesh(mesh);
    this.useCurved = !!hm.geo10;
    const space = this.space = buildSpace(hm, order) as unknown as Space;
    this.faces = new Faces(mesh, order);
    const { nDof, ndt, tetDofs } = space;
    const free = new Uint8Array(nDof);
    for (let t = 0; t < hm.nTets; t++) if (mask[t]) for (let i = 0; i < ndt; i++) free[tetDofs[ndt * t + i]!] = 1;
    this.fixed = new Uint8Array(nDof); this.fixedNode = new Uint8Array(hm.nNodes); this.fixedEdge = new Uint8Array(hm.nEdges);
    for (const f of pecFacets) {
      const v = this.faces.vertices(f);
      for (const d of space.faceDofs(v)) { free[d] = 0; this.fixed[d] = 1; }
      for (const a of v) this.fixedNode[a] = 1;
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) this.fixedEdge[hm.edgeIndex(v[i], v[j])!] = 1;
    }
    this.full = buildElementPattern(nDof, tetDofs, ndt) as Csr;
    this.slots = elementSlots(this.full, tetDofs, ndt) as Int32Array;
    const R = restrict(this.full, new Float64Array(this.full.nnz), free);
    this.pat = R.pat; this.inv = R.inv; this.map = R.map;
    // slot of the full pattern -> slot of the free one
    this.to = new Int32Array(this.full.nnz).fill(-1);
    for (let q = 0; q < R.src.length; q++) this.to[R.src[q]!] = q;
    const n = R.pat.n, centre = new Float64Array(3 * hm.nTets), dofs = new Int32Array(ndt * hm.nTets), cells: number[] = [];
    for (let t = 0; t < hm.nTets; t++) {
      if (!mask[t]) continue;
      cells.push(t);
      for (let i = 0; i < ndt; i++) dofs[ndt * t + i] = R.map[tetDofs[ndt * t + i]!]!;
      for (let i = 0; i < 4; i++) for (let d = 0; d < 3; d++) centre[3 * t + d]! += mesh.nodes[3 * hm.tets[4 * t + i]! + d]! / 4;
    }
    this.sym = analyze(R.pat, { perm: cellDissection(R.pat, cells, dofs, ndt, centre) });
    const bytes = 16 * (this.sym.nnzLStored + this.sym.maxFront ** 2);
    if (bytes > DRIVEN_MAX_FACTOR_BYTES) throw new Error(`emw: this mesh has ${n} unknowns and its direct factor needs ${(bytes / 1e9).toFixed(1)} GB, above the limit of ${(DRIVEN_MAX_FACTOR_BYTES / 1e9).toFixed(1)} GB. Use larger cells (order 2 needs about 3 to 4 per wavelength), a smaller domain or symmetry planes`);
    this.re = new Float64Array(R.pat.nnz); this.im = new Float64Array(R.pat.nnz);
    this.fac = makeFactor('wasm', this.sym);
  }

  cell(nGauss: number): CellEval {
    let c = this.cells.get(nGauss);
    if (!c) { c = new CellEval(this.hm, this.order, this.useCurved, nGauss); this.cells.set(nGauss, c); }
    return c;
  }

  /** Element matrices nu-curl and eps-mass of cell t (complex), into the four arrays. */
  private element(t: number, md: CellMedia, layer: Layer | null, B: Float64Array[], work: Record<string, Float64Array>): void {
    const { hm, mesh } = this, [Sr, Si, Mr, Mi] = B as [Float64Array, Float64Array, Float64Array, Float64Array];
    const nu = 1 / md.mu[t]!, er = md.epsRe[t]!, ei = md.epsIm[t]!;
    if (layer?.cell[t]) {
      const a = layer.curl(t), b = layer.mass(t);
      tensorMatrices(this.cell(4).at(t), (x, y, z, re, im) => { a(x, y, z, re, im); for (let i = 0; i < 9; i++) { re[i]! *= nu; im[i]! *= nu; } },
        (x, y, z, re, im) => { b(x, y, z, re, im); for (let i = 0; i < 9; i++) { const p = re[i]!, q = im[i]!; re[i] = p * er - q * ei; im[i] = p * ei + q * er; } }, Sr, Si, Mr, Mi);
      return;
    }
    if (this.useCurved && hm.curved[t]) {
      const iso = (a: number, b: number): Tensor => (_x, _y, _z, re, im) => { re.fill(0); im.fill(0); for (const i of [0, 4, 8]) { re[i] = a; im[i] = b; } };
      tensorMatrices(this.cell(4).at(t), iso(nu, 0), iso(er, ei), Sr, Si, Mr, Mi);
      return;
    }
    const P = work.P ??= new Float64Array(12), g = work.g ??= new Float64Array(12);
    for (let a = 0; a < 4; a++) for (let d = 0; d < 3; d++) P[3 * a + d] = mesh.nodes[3 * hm.tets[4 * t + a]! + d]!;
    const V = tetGrads(P, g);
    tetMatricesP(this.order, g, V, { re: [nu, nu, nu], im: [0, 0, 0] }, { re: [er, er, er], im: [ei, ei, ei] }, Sr, Si, Mr, Mi, work);
  }

  /** Tangential mass of a facet, nb x nb. */
  faceMass(f: number): { T: Float64Array; dofs: Int32Array } {
    const E = this.faces.at(f), nb = E.nb, T = new Float64Array(nb * nb);
    for (let q = 0; q < E.nq; q++) for (let i = 0; i < nb; i++) {
      const o = 3 * (q * nb + i), a = E.w[q]! * E.N[o]!, b = E.w[q]! * E.N[o + 1]!, c = E.w[q]! * E.N[o + 2]!;
      for (let j = 0; j < nb; j++) { const p = 3 * (q * nb + j); T[nb * i + j]! += a * E.N[p]! + b * E.N[p + 1]! + c * E.N[p + 2]!; }
    }
    return { T, dofs: this.space.faceDofs(this.faces.vertices(f)) };
  }

  assemble(k0: number, md: CellMedia, sheets: readonly Sheet[], layer: Layer | null): void {
    const { ndt, tetDofs } = this.space, n2 = ndt * ndt, B = [0, 1, 2, 3].map(() => new Float64Array(n2)), work = {};
    const { re, im, slots, to, hm, mask } = this, k2 = k0 * k0;
    re.fill(0); im.fill(0);
    for (let t = 0; t < hm.nTets; t++) {
      if (!mask[t]) continue;
      this.element(t, md, layer, B, work);
      const [Sr, Si, Mr, Mi] = B as [Float64Array, Float64Array, Float64Array, Float64Array], base = n2 * t;
      for (let i = 0; i < n2; i++) { const s = to[slots[base + i]!]!; if (s >= 0) { re[s]! += Sr[i]! - k2 * Mr[i]!; im[s]! += Si[i]! - k2 * Mi[i]!; } }
    }
    for (const sh of sheets) for (const f of sh.facets) {
      const [gr, gi] = sh.gamma(f), { T, dofs } = this.faceMass(f), nb = dofs.length;
      for (let i = 0; i < nb; i++) {
        const a = this.map[dofs[i]!]!;
        if (a < 0) continue;
        for (let j = 0; j < nb; j++) { const b = this.map[dofs[j]!]!; if (b < 0) continue; const s = this.find(a, b); re[s]! += gr * T[nb * i + j]!; im[s]! += gi * T[nb * i + j]!; }
      }
    }
    void tetDofs;
  }
  private find(i: number, j: number): number {
    const { rowptr, colidx } = this.pat;
    let lo = rowptr[i]!, hi = rowptr[i + 1]! - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1, c = colidx[m]!; if (c === j) return m; if (c < j) lo = m + 1; else hi = m - 1; }
    throw new Error('emw: entry outside the sparsity pattern');
  }

  factor(): void {
    const r = this.fac.factor(this.re, this.im);
    if (!r.ok) throw new Error('emw: the factorisation failed (a resonance at exactly this frequency, or cells of zero volume); change the frequency slightly');
    this.nPerturbed = r.nPerturbed; this.residual = 0;
  }
  solve(b: CVec): CVec {
    if (b.re.every((v) => v === 0) && b.im.every((v) => v === 0)) return cvec(b.re.length);
    const r = this.fac.solveRefined(this.pat, this.re, this.im, b.re, b.im, { maxSteps: 3, tol: 1e-12 });
    this.residual = Math.max(this.residual, r.relResidual);
    return { re: r.re, im: r.im };
  }

  /**
   * Time-averaged power (W) taken up by the cells with sel[t] = 1, from the imaginary part of the element forms:
   * Im(E^H (S - k0^2 M) E) / (2 omega mu0). x: coefficients of all edges (full numbering).
   */
  cellPower(x: CVec, k0: number, omegaMu0: number, md: CellMedia, layer: Layer | null, sel: (t: number) => boolean): number {
    const { ndt, tetDofs } = this.space, n2 = ndt * ndt, B = [0, 1, 2, 3].map(() => new Float64Array(n2)), work = {};
    let P = 0;
    for (let t = 0; t < this.hm.nTets; t++) {
      if (!this.mask[t] || !sel(t) || (!layer?.cell[t] && md.epsIm[t] === 0)) continue;
      this.element(t, md, layer, B, work);
      // x^H A x of a complex symmetric A = Ar + j Ai: the imaginary part is xr^T Ai xr + xi^T Ai xi
      for (let i = 0; i < ndt; i++) for (let j = 0; j < ndt; j++) {
        const a = B[1]![ndt * i + j]! - k0 * k0 * B[3]![ndt * i + j]!; if (a === 0) continue;
        const p = tetDofs[ndt * t + i]!, q = tetDofs[ndt * t + j]!;
        P += a * (x.re[p]! * x.re[q]! + x.im[p]! * x.im[q]!);
      }
    }
    return P / (2 * omegaMu0);
  }
  /** Time-averaged power (W) taken up by a sheet. */
  sheetPower(x: CVec, omegaMu0: number, sh: Sheet): number {
    let P = 0;
    for (const f of sh.facets) {
      const gi = sh.gamma(f)[1], { T, dofs } = this.faceMass(f), nb = dofs.length;
      for (let i = 0; i < nb; i++) for (let j = 0; j < nb; j++) { const p = dofs[i]!, q = dofs[j]!; P += gi * T[nb * i + j]! * (x.re[p]! * x.re[q]! + x.im[p]! * x.im[q]!); }
    }
    return P / (2 * omegaMu0);
  }
  /** Free coefficients -> all edges (zero on conductors). */
  expand(x: CVec): CVec {
    const out = cvec(this.space.nDof);
    for (let i = 0; i < this.inv.length; i++) { out.re[this.inv[i]!] = x.re[i]!; out.im[this.inv[i]!] = x.im[i]!; }
    return out;
  }
}

/** Modal terms of all ports: columns V (free numbering) and the dense symmetric K. */
export class LowRank {
  readonly V: CVec[]; readonly X: CVec[]; readonly m: number;
  private G: CMat; private lu: ReturnType<typeof cluFactor> | null; private K: Cx[][];
  constructor(s: DrivenSolver, V: CVec[], K: Cx[][]) {
    this.V = V; this.K = K; const m = this.m = V.length;
    this.X = V.map((v) => s.solve(v));
    this.G = new CMat(m, m, new Float64Array(m * m), new Float64Array(m * m));
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const g = dotT(V[i]!, this.X[j]!); this.G.re[m * i + j] = g[0]; this.G.im[m * i + j] = g[1]; }
    const A = CMat.eye(m);
    for (let i = 0; i < m; i++) for (let l = 0; l < m; l++) { const k = K[i]![l]!; if (k[0] === 0 && k[1] === 0) continue; for (let j = 0; j < m; j++) { const z = cmul(k, [this.G.re[m * l + j], this.G.im[m * l + j]]); A.re[m * i + j] += z[0]; A.im[m * i + j] += z[1]; } }
    this.lu = m ? cluFactor(A) : null;
  }
  /** Correct A0^-1 b (`x`, changed in place) for the modal terms; returns V^T x of the corrected field. */
  apply(x: CVec): Cx[] {
    const m = this.m;
    if (!m) return [];
    const p = this.V.map((v) => dotT(v, x)), y = this.small(p);
    for (let j = 0; j < m; j++) axpy(x, [-y[j]![0], -y[j]![1]], this.X[j]!);
    return p.map((z, i) => { const o: Cx = [...z]; for (let j = 0; j < m; j++) { const t = cmul([this.G.re[m * i + j], this.G.im[m * i + j]], y[j]!); o[0] -= t[0]; o[1] -= t[1]; } return o; });
  }
  /** Field of the source V_j. */
  column(j: number): { x: CVec; p: Cx[] } {
    const x: CVec = { re: Float64Array.from(this.X[j]!.re), im: Float64Array.from(this.X[j]!.im) };
    return { x, p: this.apply(x) };
  }
  private small(p: Cx[]): Cx[] {
    const m = this.m, B = new CMat(m, 1, new Float64Array(m), new Float64Array(m));
    for (let i = 0; i < m; i++) for (let l = 0; l < m; l++) { const z = cmul(this.K[i]![l]!, p[l]!); B.re[i] += z[0]; B.im[i] += z[1]; }
    const Y = cluSolve(this.lu, B) as CMat;
    return Array.from({ length: m }, (_, i) => [Y.re[i], Y.im[i]] as Cx);
  }
}
