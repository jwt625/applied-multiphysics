// SPDX-License-Identifier: GPL-3.0-or-later
// Kernel of the driven 3D wave solver at one frequency, time convention exp(+j omega t):
//   int nu curl E . curl W - k0^2 int eps E . W + sum_sheets gamma int E_t . W_t + sum_ports (modal terms) = sources,
// complex symmetric, edge elements of order 1 or 2. gamma = j omega mu0 / Zs for a sheet or wall of surface impedance Zs.
// The modal terms of the ports are V K V^T with a few columns per port; they stay out of the sparse matrix A0 and enter
// through the small system (I + K V^T A0^-1 V) y = K V^T A0^-1 b, x = A0^-1 b - A0^-1 V y (Woodbury identity). A0 holds an
// absorbing sheet on every port, so it is regular at every real frequency.

import type { Mesh, RunMemory } from '@amp/spec/types';
import { bytes32 } from '@amp/core/la/factor32';
import { use32 } from '@amp/core/la/precision';
import { buildElementPattern, elementSlots, analyze, onSymbolic } from '@amp/core/la/sparse';
import { updateStackSize } from '@amp/core/la/ldlt';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { CMat, cluFactor, cluSolve } from '@amp/core/la/dense';
import { tetMatricesP } from '@amp/core/fem/hcurl';
import { buildSpace } from '@amp/core/fem/space';
import { mayTake } from '../common/memory.ts';
import { restrict, type Csr } from '../common/scalar.ts';
import { FLAT, flatness, tetGrads } from './index.ts';
import { toHcurlMesh, type HcurlMesh } from './base.ts';
import { Iteration, RESTART, WholeFactor } from './iterate.ts';
import { FactorRule } from './reuse.ts';
import { KEPT_FIELDS, KeptFields } from './start.ts';
import { TwoLevel, multiply } from './twolevel.ts';
import { CellEval, Faces, cmul, tensorMatrices, tensorPower, type Cx, type Tensor } from './elements.ts';

/** Above this many unknowns the size of the direct factor is not even computed. */
const DIRECT_MAX_UNKNOWNS = 150000;
/** Largest direct factor taken without being asked for, bytes; above it the iterative solver needs less memory and is no slower (dipole antenna and guide transition, 40 000 to 60 000 unknowns, 2026-12-27). */
const DIRECT_MAX_BYTES = 0.75 * 2 ** 30;
/** Cells with fewer than this many per wavelength go there too, the worst first, up to SLOW_SHARE of all cells: on them the order-1 block has the wrong wavelength and the
 *  iteration stalls. A few silicon cells between many of glass, 360 000 unknowns, 2026-12-28: no convergence in 400 steps without this, 225 steps with it. */
const SLOW = 2.5, SLOW_SHARE = 0.05;
/** Relative residual of the direct path: told above the first, refused above the second. */
export const DIRECT_WARN = 1e-6;
export const DIRECT_REFUSE = 1e-3;
/** Largest factor the solver starts with, bytes (complex entries of 16 bytes); a run above it stops with its size. A script in Node with more memory at hand can raise it. */
export const DRIVEN_LIMITS = { factorBytes: 2 * 2 ** 30 };

/** Frees an array at once, where the engine can (`transfer`); else, as all memory of WebAssembly, it goes with the next garbage collection. */
const giveBack = (a: Float64Array | Int32Array): void => { try { (a.buffer as { transfer?: (n: number) => unknown }).transfer?.(0); } catch { /* memory of WebAssembly */ } };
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

/** How much an iterative solver keeps to save time: fields solved before, steps of a round of GMRES, and the places of the elements in the matrix. */
export interface Way { fields: number; restart: number; places: boolean }
export const FAST: Way = { fields: 20, restart: RESTART, places: true };
/** The way for a page whose limit the fast one passes: the start from the last fields is nearly as good as from many. */
export const LEAN: Way = { fields: 3, restart: 25, places: false };
/** What is known of the memory of a solver, bytes. `answers`: those of the coarse factor, per step of a round. `work`: written by the factorisation besides the factor; `idle`: what it lends to GMRES in between. */
export interface SolverSize { iterative: boolean; unknowns: number; stored: number; answers: number; work: number; idle: number; matrix: number; slots: number; before: number; /** iterative with factor and basis in 64 bit */ double?: boolean }
const gb = (b: number): string => `${Number((b / 1e9).toFixed(1))} GB`;
const heldBytes = (o: SolverSize): number => o.stored + o.work + o.matrix;
/** Memory of a worker with a sweep of some ten points at its peak, bytes. Counted: the solver, the kept fields with their products, and the
 *  vectors of GMRES that do not fit into the idle work arrays. The last terms are measured in the page: what the program, the mesh, the
 *  results and garbage take, which for the direct factor is more, as its points follow each other faster. See em3d-footprint.test.ts. */
export function runBytes(o: SolverSize, way: Way = FAST): number {
  const each = (o.iterative && !o.double ? 8 : 16) * o.unknowns, lent = o.iterative ? Math.min(way.restart + 1, Math.floor(o.idle / each)) : 0;
  return heldBytes(o) + o.answers * way.restart + (way.places ? o.slots : 0) + Math.min(KEPT_FIELDS.bytes, way.fields * 24 * o.unknowns) + each * (way.restart + 1 - lent) + o.before + (o.iterative ? 2.2e8 + 1100 * o.unknowns : 1e8 + 7500 * o.unknowns);
}

type Space = { nDof: number; ndt: number; tetDofs: Int32Array; faceDofs: (v: ArrayLike<number>) => Int32Array };

export class DrivenSolver {
  readonly mesh: Mesh; readonly order: 1 | 2; readonly mask: Uint8Array; readonly hm: HcurlMesh; readonly space: Space;
  readonly faces: Faces; readonly useCurved: boolean;
  /** 1 = tangential field held at zero (conducting surfaces) */
  readonly fixed: Uint8Array; readonly fixedNode: Uint8Array; readonly fixedEdge: Uint8Array;
  readonly pat: Csr; readonly inv: Int32Array; readonly map: Int32Array;
  readonly sym!: ReturnType<typeof analyze>;
  re: Float64Array; im: Float64Array;
  /** entry of the free pattern per element and pair of its functions, -1: held at zero */
  private slots: Int32Array; private slotBytes = 0;
  private fac!: ReturnType<typeof makeFactor>;
  private cells = new Map<number, CellEval>();
  nPerturbed = 0; residual = 0;

  /** iterative path: preconditioner, iterations of the last solve */
  private two: TwoLevel | null = null; private slow: Set<number> | null = null;
  iterations = 0;
  /** the iterative solves; on the direct path only in a sweep (`sweep`) */
  solves: Iteration | null = null;
  /** direct path: the factor is that of the matrix */
  exact = true;
  readonly iterative: boolean;
  constructor(mesh: Mesh, order: 1 | 2, mask: Uint8Array, pecFacets: readonly number[], solver: 'auto' | 'direct' | 'iterative' = 'auto', layer: Uint8Array | null = null, /** wavenumber in each cell, 1/m */ wave: Float64Array | null = null, memory?: RunMemory) {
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
    const full = buildElementPattern(nDof, tetDofs, ndt) as Csr;
    this.slots = elementSlots(full, tetDofs, ndt) as Int32Array;
    const R = restrict(full, null, free);
    this.pat = R.pat; this.inv = R.inv; this.map = R.map;
    // slot of the full pattern -> slot of the free one
    const to = new Int32Array(full.nnz).fill(-1), slots = this.slots;
    for (let q = 0; q < R.src.length; q++) to[R.src[q]!] = q;
    for (let i = 0; i < slots.length; i++) slots[i] = to[slots[i]!]!;
    this.slotBytes = slots.byteLength;
    // as large as the matrix each, and not needed again: the factor comes next
    for (const a of [to, R.src, full.colidx as Int32Array]) giveBack(a);
    const n = R.pat.n, dofs = new Int32Array(ndt * hm.nTets), cells: number[] = [];
    for (let t = 0; t < hm.nTets; t++) {
      if (!mask[t]) continue;
      cells.push(t);
      for (let i = 0; i < ndt; i++) dofs[ndt * t + i] = R.map[tetDofs[ndt * t + i]!]!;
    }
    let iterative = solver === 'iterative' || (solver === 'auto' && order === 2 && n > DIRECT_MAX_UNKNOWNS), bytes = 0;
    // the memory of the solver that is used is told, not that of the one tried first
    const tell = onSymbolic(null);
    try {
    if (!iterative) {
      this.sym = analyze(R.pat, { ordering: 'graph' });
      bytes = 16 * (this.sym.nnzLStored + this.sym.maxFront ** 2);
      if (solver === 'auto' && order === 2 && bytes > DIRECT_MAX_BYTES) iterative = true;
      else if (solver === 'auto' && order === 2 && memory) { const b = runBytes(this.sizeOf(false)); if (b + memory.used > memory.limit) { iterative = true; this.passed = b; } }
    }
    if (iterative) {
      if (order !== 2) throw new Error('emw: the iterative solver needs elements of order 2');
      const nE = hm.nEdges, nV = hm.nNodes, direct = new Uint8Array(n);
      for (let e = 0; e < nE; e++) if (R.map[e]! >= 0) direct[R.map[e]!] = 1;
      const slow = this.slow = wave ? this.underResolved(cells, wave) : null;
      for (const t of cells) if (layer?.[t] || slow?.has(t) || flatness(mesh.nodes, hm.tets, t) < FLAT) for (let i = 0; i < ndt; i++) if (dofs[ndt * t + i]! >= 0) direct[dofs[ndt * t + i]!] = 1;
      const coarse: number[] = []; direct.forEach((v, i) => { if (v) coarse.push(i); });
      // scalar functions: vertices off the conductors, one bubble per free edge; edge function a-b = grad with -1 at a, +1 at b
      const fn = new Int32Array(nV + nE).fill(-1), live = new Uint8Array(nV); let na = 0;
      for (let e = 0; e < nE; e++) if (R.map[e]! >= 0) { live[hm.edges[2 * e]!] = 1; live[hm.edges[2 * e + 1]!] = 1; }
      for (let v = 0; v < nV; v++) if (live[v] && !this.fixedNode[v]) fn[v] = na++;
      for (let e = 0; e < nE; e++) if (R.map[nE + e]! >= 0) fn[nV + e] = na++;
      const ptr = new Int32Array(n + 1), col: number[] = [], val: number[] = [];
      for (let i = 0; i < n; i++) { const d = R.inv[i]!; const put = (f: number, v: number): void => { if (f >= 0) { col.push(f); val.push(v); } }; if (d < nE) { put(fn[hm.edges[2 * d]!]!, -1); put(fn[hm.edges[2 * d + 1]!]!, 1); } else if (d < 2 * nE) put(fn[nV + d - nE]!, 1); ptr[i + 1] = col.length; }
      giveBack(R.val);
      this.two = new TwoLevel({ pat: R.pat, coarse: Int32Array.from(coarse), grad: { ptr, col: Int32Array.from(col), val: Float64Array.from(val) }, nGrad: na });
      this.sym = this.two.sym; bytes = 16 * (this.sym.nnzLStored + this.sym.maxFront ** 2);
    }
    } finally { onSymbolic(tell); }
    tell?.(iterative ? Object.assign(Object.create(this.sym) as typeof this.sym, { solver: `the iterative solver with ${n} unknowns (direct factor of its coarse part with ${this.sym.n})` }) : Object.assign(Object.create(this.sym) as typeof this.sym, { bits: 64 }));
    this.iterative = iterative;
    if (bytes > DRIVEN_LIMITS.factorBytes) throw new Error(`emw: this mesh has ${n} unknowns and its direct factor needs ${(bytes / 1e9).toFixed(1)} GB, above the limit of ${(DRIVEN_LIMITS.factorBytes / 1e9).toFixed(1)} GB. Use larger cells (order 2 needs about 3 to 4 per wavelength), a smaller domain or symmetry planes`);
    this.re = this.two?.re ?? R.val; this.im = this.two?.im ?? new Float64Array(R.pat.nnz);
    // in 64 bit: where cells are small against the wavelength, corrections with a 32 bit factor of all unknowns do not get to the solution (three of eight
    // library models then need a second factor and 1.6 to 1.9 times as long in all; the others gain 5 to 18 %), and in a sweep one factor serves more solves than it is worth
    if (!iterative) this.fac = makeFactor('wasm', this.sym, { precision: 'double' }); else this.solves = new Iteration(this.two!, 1e-6);
  }

  cell(nGauss: number): CellEval {
    let c = this.cells.get(nGauss);
    if (!c) { c = new CellEval(this.hm, this.order, this.useCurved, nGauss); this.cells.set(nGauss, c); }
    return c;
  }

  /** Tensors nu and eps of a cell that needs quadrature: in the matched layer, or curved. */
  private tensors(t: number, md: CellMedia, layer: Layer | null): [Tensor, Tensor] | null {
    const nu = 1 / md.mu[t]!, er = md.epsRe[t]!, ei = md.epsIm[t]!;
    if (layer?.cell[t]) {
      const a = layer.curl(t), b = layer.mass(t);
      return [(x, y, z, re, im) => { a(x, y, z, re, im); for (let i = 0; i < 9; i++) { re[i]! *= nu; im[i]! *= nu; } },
        (x, y, z, re, im) => { b(x, y, z, re, im); for (let i = 0; i < 9; i++) { const p = re[i]!, q = im[i]!; re[i] = p * er - q * ei; im[i] = p * ei + q * er; } }];
    }
    if (!this.useCurved || !this.hm.curved[t]) return null;
    const iso = (a: number, b: number): Tensor => (_x, _y, _z, re, im) => { re.fill(0); im.fill(0); for (const i of [0, 4, 8]) { re[i] = a; im[i] = b; } };
    return [iso(nu, 0), iso(er, ei)];
  }

  /** Element matrices nu-curl and eps-mass of cell t (complex), into the four arrays. */
  element(t: number, md: CellMedia, layer: Layer | null, B: Float64Array[], work: Record<string, Float64Array>): void {
    const { hm, mesh } = this, [Sr, Si, Mr, Mi] = B as [Float64Array, Float64Array, Float64Array, Float64Array];
    const nu = 1 / md.mu[t]!, er = md.epsRe[t]!, ei = md.epsIm[t]!;
    const T = this.tensors(t, md, layer);
    if (T) { tensorMatrices(this.cell(4).at(t), T[0], T[1], Sr, Si, Mr, Mi); return; }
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

  assemble(k0: number, md: CellMedia, sheets: readonly Sheet[], layer: Layer | null, /** no other matrix follows: the places of the elements are given back */ last = false): void {
    const { ndt, tetDofs } = this.space, n2 = ndt * ndt, B = [0, 1, 2, 3].map(() => new Float64Array(n2)), work = {};
    const { re, im, slots, hm, mask, map } = this, k2 = k0 * k0;
    re.fill(0); im.fill(0);
    for (let t = 0; t < hm.nTets; t++) {
      if (!mask[t]) continue;
      this.element(t, md, layer, B, work);
      const [Sr, Si, Mr, Mi] = B as [Float64Array, Float64Array, Float64Array, Float64Array], base = n2 * t;
      if (slots.length) for (let i = 0; i < n2; i++) { const s = slots[base + i]!; if (s >= 0) { re[s]! += Sr[i]! - k2 * Mr[i]!; im[s]! += Si[i]! - k2 * Mi[i]!; } }
      else for (let a = 0, i = 0; a < ndt; a++) { const row = map[tetDofs[ndt * t + a]!]!; for (let b = 0; b < ndt; b++, i++) { const col = map[tetDofs[ndt * t + b]!]!; if (row < 0 || col < 0) continue; const s = this.find(row, col); re[s]! += Sr[i]! - k2 * Mr[i]!; im[s]! += Si[i]! - k2 * Mi[i]!; } }
    }
    for (const sh of sheets) for (const f of sh.facets) {
      const [gr, gi] = sh.gamma(f), { T, dofs } = this.faceMass(f), nb = dofs.length;
      for (let i = 0; i < nb; i++) {
        const a = this.map[dofs[i]!]!;
        if (a < 0) continue;
        for (let j = 0; j < nb; j++) { const b = this.map[dofs[j]!]!; if (b < 0) continue; const s = this.find(a, b); re[s]! += gr * T[nb * i + j]!; im[s]! += gi * T[nb * i + j]!; }
      }
    }
    if (last) this.dropPlaces();
  }
  /** From now on the places are searched: about a second per matrix of a large model. */
  private dropPlaces(): void { giveBack(this.slots); this.slots = new Int32Array(0); }
  private find(i: number, j: number): number {
    const { rowptr, colidx } = this.pat;
    let lo = rowptr[i]!, hi = rowptr[i + 1]! - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1, c = colidx[m]!; if (c === j) return m; if (c < j) lo = m + 1; else hi = m - 1; }
    throw new Error('emw: entry outside the sparsity pattern');
  }

  /** Several matrices on this mesh follow each other: their solves start from the fields before, and a factor may serve several. */
  sweep(): void {
    const passes = this.two ? 3.7 : 1;
    this.solves ??= new Iteration(new WholeFactor(this.pat, this.re, this.im, this.fac, () => this.factorWhole()), 1e-12, true);
    this.solves.kept ??= new KeptFields(); this.solves.restart = this.way.restart; if (this.way !== FAST) this.solves.kept.most = this.way.fields; this.solves.rule ??= new FactorRule(this.sym.flops, this.sym.nnzLStored, this.pat.nnz, passes);
  }
  /** The matrix is assembled, for wavenumber k and so many sources: factor it, or in a sweep perhaps later or not at all. */
  factor(k = 0, sources = 1): void {
    this.residual = 0; this.iterations = 0;
    if (!this.solves) { this.factorWhole(); return; }
    if (!this.two) this.exact = false;
    this.solves.matrix(k, sources);
  }
  private factorWhole(): void {
    const r = this.fac.factor(this.re, this.im);
    if (!r.ok) throw new Error('emw: the factorisation failed (a resonance at exactly this frequency, or cells of zero volume); change the frequency slightly');
    this.nPerturbed = r.nPerturbed; this.exact = true;
  }
  /** After the last solve: matrix and factor make room for the fields. */
  release(): void { this.dropPlaces(); giveBack(this.re); giveBack(this.im); this.fac = null!; this.two = null; this.solves = null; this.re = this.im = new Float64Array(0); }
  solve(b: CVec): CVec {
    if (b.re.every((v) => v === 0) && b.im.every((v) => v === 0)) return cvec(b.re.length);
    if (!this.direct) { const x = this.iterate(b, [], []); if (x) return x; }
    const r = this.fac.solveRefined(this.pat, this.re, this.im, b.re, b.im, { maxSteps: 3, tol: 1e-12 });
    this.residual = Math.max(this.residual, r.relResidual);
    return { re: r.re, im: r.im };
  }

  /** Relative residual of (A0 + V K V^T) x = b, kept in `residual`: the direct path checks its answer with the matrix it did not change. */
  check(x: CVec, b: CVec, V: readonly CVec[], K: readonly Cx[][]): void {
    const rel = this.residualOf(x, b, V, K); this.residual = Math.max(this.residual, rel);
    if (!(rel < DIRECT_REFUSE)) throw new Error(`emw: the direct solver left a relative residual of ${rel.toExponential(1)}: the equations are nearly singular (a resonance without loss at this frequency, or cells far smaller than the wavelength). Change the frequency slightly, or add the loss of the walls`);
  }
  /** Relative residual of (A0 + V K V^T) x = b in the matrix assembled last; needs no factor. */
  residualOf(x: CVec, b: CVec, V: readonly CVec[], K: readonly Cx[][]): number {
    const y = cvec(x.re.length); multiply(this.pat, this.re, this.im, x.re, x.im, y.re, y.im);
    const p = V.map((v) => dotT(v, x));
    V.forEach((v, m) => { const c: Cx = [0, 0]; p.forEach((z, l) => { const t = cmul(K[m]![l]!, z); c[0] += t[0]; c[1] += t[1]; }); axpy(y, c, v); });
    let r = 0, s = 0; for (let i = 0; i < y.re.length; i++) { r += (y.re[i]! - b.re[i]!) ** 2 + (y.im[i]! - b.im[i]!) ** 2; s += b.re[i]! ** 2 + b.im[i]! ** 2; }
    return Math.sqrt(r / s);
  }

  /** Memory of the solver before this one in the same sweep, bytes (keep.ts): it stays until garbage is collected. */
  before = 0;
  /** Memory of the solvers of other physics that the same sweep keeps, bytes (keep.ts). */
  beside = 0;
  get size(): SolverSize { return this.sizeOf(this.iterative); }
  private sizeOf(iterative: boolean): SolverSize {
    const { sym, two, pat } = this;
    // in 64 bit only the lower triangles of the fronts and updates are ever written, half of re and im; 32 bit packs the updates, and keeps its answers in a round of GMRES
    const double = !!two?.double, c = two && !double && use32(sym, true) ? bytes32(sym, true) : null, full = 16 * (sym.maxFront ** 2 + updateStackSize(sym));
    return { iterative, unknowns: pat.n, stored: c ? c.factor : (two && !double ? 8 : 16) * sym.nnzLStored, answers: c ? 8 * sym.n : 0, work: c ? c.work : full / 2, idle: !two ? 0 : c ? c.work : full, matrix: two ? two.bytes : 28 * pat.nnz, slots: this.slotBytes, before: this.before, ...(double ? { double } : {}) };
  }
  /** Bytes of the factor and the matrix: what stays of this solver when another takes its place. */
  get held(): number { return heldBytes(this.size); }
  /** What stays of this solver while another one of the same sweep solves, bytes. */
  get standing(): number { const o = this.size; return heldBytes(o) + (this.slots.length ? o.slots : 0) + o.answers * (this.solves?.restart ?? 0) + (this.solves?.kept?.bytes ?? 0); }
  /** Memory of a run with this solver at its peak, bytes, with the fields kept for a sweep of some ten points: an estimate for how many runs fit at once. */
  footprint(way = this.way): number { return runBytes(this.size, way) + this.beside; }
  way: Way = FAST;
  /** Takes the leaner way where the fast one passes the limit, and says what the fast one needs; stops where that is not enough either. */
  fit(m: RunMemory | undefined, sweep: boolean): string {
    if (!m) return '';
    const of = (w: Way): number => this.footprint(sweep ? w : { ...w, fields: 0 }), fast = Math.max(of(FAST), this.passed);
    if (fast + m.used <= m.limit) return '';
    if (this.iterative && of(FAST) + m.used > m.limit) { this.way = LEAN; this.dropPlaces(); if (this.solves) this.solves.restart = LEAN.restart; }
    const now = of(this.way);
    mayTake(now, m);
    return now < fast ? `memory: the fastest way needs about ${gb(fast + m.used)}, more than the limit of ${gb(m.limit)} in Settings; solved in a way that needs about ${gb(now + m.used)} and takes longer` : '';
  }
  /** what the direct factor would have taken that was left for the iterative solver because of the limit, bytes */
  private passed = 0;
  /** Cells of `wave` that the direct block should hold are in it. */
  covers(wave: Float64Array): boolean {
    if (!this.two) return true;
    const cells: number[] = []; for (let t = 0; t < this.hm.nTets; t++) if (this.mask[t]) cells.push(t);
    for (const t of this.underResolved(cells, wave)) if (!this.slow?.has(t)) return false;
    return true;
  }
  /** The cells with the fewest per wavelength, see SLOW. */
  private underResolved(cells: readonly number[], wave: Float64Array): Set<number> {
    const per = new Map<number, number>();
    for (const t of cells) { const p = (2 * Math.PI) / (wave[t]! * this.longest(t)); if (p < SLOW) per.set(t, p); }
    return new Set([...per].sort((a, b) => a[1] - b[1] || a[0] - b[0]).slice(0, Math.floor(SLOW_SHARE * cells.length)).map(([t]) => t));
  }
  /** Longest edge of a cell, m. */
  longest(t: number): number {
    const nd = this.mesh.nodes, v = this.hm.tets; let h = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const a = 3 * v[4 * t + i]!, b = 3 * v[4 * t + j]!; h = Math.max(h, Math.hypot(nd[a]! - nd[b]!, nd[a + 1]! - nd[b + 1]!, nd[a + 2]! - nd[b + 2]!)); }
    return h;
  }

  /** Where the cells are too large for the wave (set by the driven solve), for the message of a failed iteration. */
  coarse = '';
  private flattest(): number { let m = 1; for (let t = 0; t < this.hm.nTets; t++) if (this.mask[t]) m = Math.min(m, flatness(this.mesh.nodes, this.hm.tets, t)); return m; }
  /** The next solve uses the factor itself. */
  get direct(): boolean { return !this.two && this.exact; }
  /** Iterative solution of (A0 + V K V^T) x = b; null: the matrix has a factor of its own now (direct path of a sweep). */
  iterate(b: CVec, V: readonly CVec[], K: readonly Cx[][]): CVec | null {
    const r = this.solves!.solve(b, V, K);
    if (!r) return null;
    this.iterations = Math.max(this.iterations, r.steps); this.residual = Math.max(this.residual, r.residual);
    if (!r.converged) throw new Error(`emw: the iterative solver stopped at a relative residual of ${r.residual.toExponential(1)} after ${r.steps} steps. ${this.coarse ? `The cells are too large for the wave: ${this.coarse}. Use smaller ones there` : `Very flat or thin cells are the usual reason (the flattest is ${this.flattest().toPrecision(1)} times as high as wide)`}, or set solver: direct if the memory allows`);
    return r.x;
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
      const T = this.tensors(t, md, layer);
      if (T) { const [a, b] = tensorPower(this.cell(4).at(t), T[0], T[1], Float64Array.from({ length: ndt }, (_, i) => x.re[tetDofs[ndt * t + i]!]!), Float64Array.from({ length: ndt }, (_, i) => x.im[tetDofs[ndt * t + i]!]!)); P += a - k0 * k0 * b; continue; }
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
  readonly V: CVec[]; X: CVec[] = []; readonly m: number;
  private G!: CMat; private lu!: ReturnType<typeof cluFactor> | null; private K: Cx[][]; private s: DrivenSolver;
  constructor(s: DrivenSolver, V: CVec[], K: Cx[][]) { this.V = V; this.K = K; this.s = s; this.m = V.length; if (s.direct) this.prepare(); }
  /** Direct path: A0^-1 V and the small system. */
  private prepare(): void {
    const { s, V, K, m } = this;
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
    if (!this.s.direct) { const x = this.s.iterate(this.V[j]!, this.V, this.K); if (x) return { x, p: this.V.map((v) => dotT(v, x)) }; }
    if (!this.X.length) this.prepare();
    const x: CVec = { re: Float64Array.from(this.X[j]!.re), im: Float64Array.from(this.X[j]!.im) };
    const p = this.apply(x); this.s.check(x, this.V[j]!, this.V, this.K); this.s.solves?.kept?.add(x);
    return { x, p };
  }
  private small(p: Cx[]): Cx[] {
    const m = this.m, B = new CMat(m, 1, new Float64Array(m), new Float64Array(m));
    for (let i = 0; i < m; i++) for (let l = 0; l < m; l++) { const z = cmul(this.K[i]![l]!, p[l]!); B.re[i] += z[0]; B.im[i] += z[1]; }
    const Y = cluSolve(this.lu, B) as CMat;
    return Array.from({ length: m }, (_, i) => [Y.re[i], Y.im[i]] as Cx);
  }
}
