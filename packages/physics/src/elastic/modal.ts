// SPDX-License-Identifier: GPL-3.0-or-later
// Solid modal analysis (C4 type 'elastic', eigen study; lane MT, DevLog-033): K u = omega^2 M u with the consistent
// mass M = int rho u . v dV, plane stress / plane strain (per unit thickness), 3D, and axisymmetric (r, z) meshes
// (azimuthal order 0: torsion-free axisymmetric modes only; weight r, per radian). Lagrange P1 / P2 (tri6 / tet10
// default). Constraints: fixed, roller, displacement (homogeneous in eigen); loads and thermal strain do not enter
// the eigenproblem (no prestress stiffening). Free bodies keep their rigid-body modes, f = 0 for the motions that the
// supports leave free (common/rigid.ts); a positive study `shift` (Hz) selects the modes closest to it instead.
// Shift-invert block Lanczos on common/eigen.ts (Cholesky of K - sigma M below the spectrum, LDL^T for a shift).

import { freeStrainAt, type StressFreeStrain } from './strain.ts';
import type { Mesh, Solution, FieldData } from '@amp/spec/types';
import { NPC, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder, restrict, type Csr } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import { SparseCholesky } from '@amp/core/la/sparse';
import { MODE_TOL } from '@amp/core/la/solver32';
import { csrMatVec, eigenCheckNote, markOpen, rigidModeResiduals, shiftInvertEigen, type EigenResult } from '../common/eigen.ts';
import { LOSSY, freeMotions, hertz, ritz, rounding, searchNote, strainless } from '../common/rigid.ts';
import { StageTimer, makeSolution, attachMesh } from '../common/solution.ts';
import { dofPattern, isoD, scatterPair, solidKernel, solidKernelWork, solidConstraints, strainB, voigtSize, type DofMap, type SolidModel } from '../coupled/assemble.ts';
import { FRESH } from '@amp/spec/fresh';
import { solidMask, withNotes, type ElasticProblem } from './index.ts';
import { modeNames, shapeNote } from './mode-names.ts';
import { lineModeNotes } from './line-supports.ts';
import { lawOf } from './crystal.ts';
import { turnMatrix, turnVector, type NodeFrames } from '../coupled/frames.ts';

/** Eigenvector normalisation of the elastic eigen study (C5 `normalization`; MC merges it into NORMALIZATION). */
export const ELASTIC_MODAL_NORMALIZATION =
  'u per mode is M-orthonormal: int rho u . u dV = 1 (SI numbers, kg m^2; 2D per unit thickness, axisym per radian); arbitrary sign';

export interface SolidAssemblyInput {
  mesh: Mesh; model: SolidModel;
  /** cells taking part */
  mask: Uint8Array;
  /** constitutive matrix of cell e (nv x nv, Voigt order of the model) */
  D: (e: number) => Float64Array;
  /** density per cell (kg/m^3); omit for no mass matrix */
  rho?: Float64Array;
  /** global DOF of (node, component): uDof[node * dim + c], -1 = not a DOF */
  uDof: Int32Array;
  pat: Csr;
  K: Float64Array;
  M?: Float64Array;
  /** load vector over global DOFs (body force, thermal strain) */
  F?: Float64Array;
  body?: Float64Array;
  /** thermal strain: eps_th(e, dT) in Voigt order, nodal T, Tref */
  thermal?: { eps: (e: number, dT: number) => Float64Array; T: Float64Array; Tref: number };
  /** further stress-free strains (strain.ts); 3D and axisymmetric only, where the first three strains are normal */
  strains?: readonly StressFreeStrain[];
}

/** Volume assembly of the solid stiffness (and mass, body force, thermal load) into the given pattern. */
export function assembleSolid(o: SolidAssemblyInput): void {
  const m = o.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nd = k * dim, nv = voigtSize(o.model);
  const axi = o.model === 'axisym';
  const r = defaultRule(m.cells.type, 2 * cellOrder(m) + (axi ? 1 : 0));
  const t = shapeTable(m.cells.type, r);
  const X = new Float64Array(nd), G = new Float64Array(nd), B = new Float64Array(nv * nd);
  const kw = solidKernelWork(nv, nd), DB = kw.DB;
  const Ke = new Float64Array(nd * nd), Me = new Float64Array(nd * nd), Fe = new Float64Array(nd);
  const dofs = new Int32Array(nd);
  for (let e = 0; e < nc; e++) {
    if (!o.mask[e]) continue;
    const D = o.D(e);
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    Ke.fill(0); Me.fill(0); Fe.fill(0);
    const rho = o.rho ? o.rho[e]! : 0;
    for (let q = 0; q < r.n; q++) {
      let w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      const N = t.N.subarray(q * k, q * k + k);
      let rr = 0;
      if (axi) { for (let a = 0; a < k; a++) rr += N[a]! * X[2 * a]!; w *= rr; }
      strainB(o.model, G, N, rr, k, B);
      solidKernel(D, B, nv, nd, w, Ke, kw);   // DB = D B, Ke += w B^T DB (zero entries of B skipped; bitwise as the dense sums)
      if (o.M && rho) for (let a = 0; a < k; a++) for (let b = a; b < k; b++) { const v = rho * N[a]! * N[b]! * w; for (let d = 0; d < dim; d++) Me[(dim * a + d) * nd + dim * b + d]! += v; }
      if (o.F && o.body) for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) Fe[dim * a + d]! += o.body[dim * e + d]! * N[a]! * w;
      if (o.F && o.thermal) {
        let T = 0; for (let a = 0; a < k; a++) T += N[a]! * o.thermal.T[m.cells.conn[k * e + a]!]!;
        const ev = o.thermal.eps(e, T - o.thermal.Tref);
        for (let a = 0; a < nd; a++) { let s = 0; for (let l = 0; l < nv; l++) s += DB[l * nd + a]! * ev[l]!; Fe[a]! += s * w; }
      }
      if (o.F && o.strains) {
        const e0 = freeStrainAt(o.strains, m.cells.conn, k, e, N);
        for (let a = 0; a < nd; a++) { let s = 0; for (let l = 0; l < 3; l++) s += DB[l * nd + a]! * e0; Fe[a]! += s * w; }
      }
    }
    for (let a = 0; a < nd; a++) for (let b = 0; b < a; b++) { Ke[a * nd + b] = Ke[b * nd + a]!; Me[a * nd + b] = Me[b * nd + a]!; }
    for (let a = 0; a < k; a++) { const v = m.cells.conn[k * e + a]!; for (let d = 0; d < dim; d++) dofs[dim * a + d] = o.uDof[dim * v + d]!; }
    scatterPair(o.pat, o.K, o.M ?? null, dofs, Ke, o.M ? Me : null, nd);
    if (o.F) for (let a = 0; a < nd; a++) if (dofs[a]! >= 0) o.F[dofs[a]!]! += Fe[a]!;
  }
}

/** int eps_i . D eps_j dV of nodal displacements, from their differences within each cell: rounding of a large common shift drops out. */
export function strainEnergies(o: Pick<SolidAssemblyInput, 'mesh' | 'model' | 'mask' | 'D'>, us: readonly Float64Array[]): Float64Array {
  const m = o.mesh, dim = m.dim, k = NPC[m.cells.type], nd = k * dim, nv = voigtSize(o.model), axi = o.model === 'axisym', nc = nCells(m), p = us.length;
  const r = defaultRule(m.cells.type, 2 * cellOrder(m) + (axi ? 1 : 0)), t = shapeTable(m.cells.type, r);
  const X = new Float64Array(nd), G = new Float64Array(nd), B = new Float64Array(nv * nd), eps = new Float64Array(p * nv), sig = new Float64Array(nv), du = new Float64Array(p * nd);
  const E = new Float64Array(p * p);
  for (let e = 0; e < nc; e++) {
    if (!o.mask[e]) continue;
    const D = o.D(e), v0 = m.cells.conn[k * e]!;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    // a radial shift strains the hoops: it stays
    for (let i = 0; i < p; i++) { const u = us[i]!; for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) du[i * nd + dim * a + d] = u[dim * m.cells.conn[k * e + a]! + d]! - (axi && d === 0 ? 0 : u[dim * v0 + d]!); }
    for (let q = 0; q < r.n; q++) {
      let w = physGrad(t, q, X, dim, G) * r.wts[q]!, rr = 0;
      const N = t.N.subarray(q * k, q * k + k);
      if (axi) { for (let a = 0; a < k; a++) rr += N[a]! * X[2 * a]!; w *= rr; }
      strainB(o.model, G, N, rr, k, B);
      for (let i = 0; i < p; i++) for (let l = 0; l < nv; l++) { let s = 0; for (let a = 0; a < nd; a++) s += B[l * nd + a]! * du[i * nd + a]!; eps[i * nv + l] = s; }
      for (let i = 0; i < p; i++) {
        for (let l = 0; l < nv; l++) { let s = 0; for (let j = 0; j < nv; j++) s += D[l * nv + j]! * eps[i * nv + j]!; sig[l] = w * s; }
        for (let j = 0; j <= i; j++) { let s = 0; for (let l = 0; l < nv; l++) s += sig[l]! * eps[j * nv + l]!; E[i * p + j]! += s; }
      }
    }
  }
  for (let i = 0; i < p; i++) for (let j = 0; j < i; j++) E[j * p + i] = E[i * p + j]!;
  return E;
}

/**
 * Modes of a solid in rising order (unknowns of `pat`, M-normalised), 0 Hz for the motions that the supports leave free.
 * Where rounding of the matrix reaches an eigenvalue (slender bodies), the search returns mixtures of the lowest modes or
 * leaves one out; it can also leave out one of several modes at 0 Hz. Then the modes are those of least strain energy
 * among the modes of a wider search from below and the rigid motions of the bodies brought down to low modes, with the
 * energy from strainEnergies. Done twice from different starts: the difference is said, the run stops when it is large.
 * `local`: nodal displacement (components along `frames`) -> unknowns, `nodal`: unknowns -> displacement along the axes, `below`: a shift under the spectrum.
 */
export function solidFrequencies(o: Pick<SolidAssemblyInput, 'mesh' | 'model' | 'mask' | 'D'> & {
  who: string; pat: Csr; K: Float64Array; M: Float64Array; sigma: number; below: number; eig: EigenResult; nModes: number; fixed: ArrayLike<number>; frames?: NodeFrames;
  local: (u: Float64Array) => Float64Array; nodal: (x: Float64Array) => Float64Array; signal?: AbortSignal;
}): { freqs: Float64Array; vecs: Float64Array[]; residual: Float64Array; note: string | null; refined: boolean } {
  const { pat, K, M, sigma, eig } = o, free = freeMotions(o.mesh, o.mask, o.fixed, o.frames).map(o.local), zero = strainless(pat, M, free, eig.vecs);
  // a motion without strain in a search near a frequency can be a mixture as well: rounding against the shift there
  const missing = sigma < 0 && zero.filter((z) => z).length < Math.min(free.length, o.nModes);
  if (!missing && !eig.vecs.some((x, i) => (!zero[i] || sigma > 0) && rounding(pat, K, M, x) > LOSSY * (zero[i] ? sigma : Math.abs(eig.lambda[i]!)))) {
    const l = Float64Array.from(eig.lambda, (v, i) => (zero[i] ? 0 : v)), order = Array.from(l, (_, i) => i).sort((a, b) => l[a]! - l[b]!);
    return { freqs: Float64Array.from(order, (i) => hertz(l[i]!)), vecs: order.map((i) => eig.vecs[i]!), residual: Float64Array.from(order, (i) => eig.residual[i]!), note: null, refined: false };
  }
  const ch = new SparseCholesky(pat), n = pat.n;
  if (!ch.factor(K.map((v, q) => v - o.below * M[q]!))) throw new Error(`${o.who}: the stiffness of this slender solid is lost in rounding`);
  if (ch.single) ch.single.tol = MODE_TOL;
  const rigid = freeMotions(o.mesh, o.mask, new Uint8Array(o.fixed.length), o.frames).map((u) => ch.solve(csrMatVec(pat, M, o.local(u), new Float64Array(n)), new Float64Array(n)));
  let above = false;
  const run = (extra: number, seed: number): { lambda: number[]; vecs: Float64Array[] } => {
    for (let want = Math.max(0, eig.stats.nNegative ?? 0) + o.nModes + extra; ; want *= 2) {
      const s = shiftInvertEigen({ pat, K, M, sigma: o.below, nWant: Math.min(want, n), kPsd: true, tol: 1e-10, check: 'off', show: { modes: o.nModes }, seed, sym: ch.sym, ...(o.signal ? { signal: o.signal } : {}) });
      if (!s.stats.converged) above = true;
      const all = ritz(pat, M, free, [...rigid, ...s.vecs], (xs) => strainEnergies(o, xs.map(o.nodal)));
      const near = all.lambda.map((_, i) => i).sort((a, b) => Math.abs(all.lambda[a]! - sigma) - Math.abs(all.lambda[b]! - sigma)).slice(0, o.nModes).sort((a, b) => a - b);
      // modes above the shift: nothing nearer may lie beyond the search
      if (want < n && Math.max(...all.lambda) - sigma < Math.max(...near.map((i) => Math.abs(all.lambda[i]! - sigma)))) continue;
      return { lambda: near.map((i) => all.lambda[i]!), vecs: near.map((i) => all.vecs[i]!) };
    }
  };
  const a = run(8, 7), b = run(12, 20261227), Kx = new Float64Array(n), Mx = new Float64Array(n);
  const open = above ? `${o.who}: a search for modes ended above its tolerance; the highest frequencies may be inexact. Ask for fewer modes or use a finer mesh` : null;
  const residual = Float64Array.from(b.vecs, (x, i) => {
    csrMatVec(pat, K, x, Kx); csrMatVec(pat, M, x, Mx);
    let r = 0, s = 0, t = 0; const l = b.lambda[i]!;
    for (let j = 0; j < n; j++) { r += (Kx[j]! - l * Mx[j]!) ** 2; s += Kx[j]! ** 2; t += Mx[j]! ** 2; }
    return Math.sqrt(r) / (Math.sqrt(s) + Math.abs(l) * Math.sqrt(t) || 1);
  });
  return { freqs: Float64Array.from(b.lambda, hertz), vecs: b.vecs, residual, note: [searchNote(o.who, a.lambda, b.lambda, b.vecs.map((x, i) => (b.lambda[i] === 0 ? 0 : rounding(pat, K, M, x)))), open].filter((x) => x !== null).join('. ') || null, refined: true };
}

/** Identity DOF map over the nodes of the masked cells (node * dim + c), and the active-node flags. */
export function solidDofMap(m: Mesh, mask: Uint8Array): { dm: DofMap; active: Uint8Array } {
  const dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m);
  const active = new Uint8Array(nn);
  for (let e = 0; e < nc; e++) if (mask[e]) for (let a = 0; a < k; a++) active[m.cells.conn[k * e + a]!] = 1;
  const map = new Int32Array(nn * dim).fill(-1);
  for (let v = 0; v < nn; v++) if (active[v]) for (let d = 0; d < dim; d++) map[dim * v + d] = dim * v + d;
  return { dm: { nComp: dim, map, n: nn * dim }, active };
}

/** Spectral scale (omega^2, rad^2/s^2) from the bounding box and the fastest wave speed sqrt(max D_ii / rho). */
export function solidLambdaScale(m: Mesh, mask: Uint8Array, D: (e: number) => Float64Array, rho: Float64Array, nv: number): number {
  const dim = m.dim, nn = nNodes(m), nc = nCells(m);
  let diag2 = 0, c2 = 0;
  for (let d = 0; d < dim; d++) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < nn; i++) { const x = m.nodes[dim * i + d]!; lo = Math.min(lo, x); hi = Math.max(hi, x); } diag2 += (hi - lo) ** 2; }
  for (let e = 0; e < nc; e++) if (mask[e]) { const De = D(e); for (let i = 0; i < nv; i++) c2 = Math.max(c2, De[nv * i + i]! / rho[e]!); }
  return (Math.PI ** 2 * c2) / diag2;
}

export interface ModalProblem extends ElasticProblem {
  rho: Float64Array;
  nModes: number;
  shiftHz?: number | null;
  signal?: AbortSignal;
}

export async function solveElasticModes(p: ModalProblem): Promise<Solution & { detail: { eigResidual: Float64Array; stats: Record<string, unknown> } }> {
  const timer = new StageTimer();
  const m = p.mesh, dim = m.dim, nn = nNodes(m), model = p.model as SolidModel;
  if ((dim === 3) !== (model === '3d')) throw new Error(`elastic: model ${model} on a ${dim}D mesh`);
  if ((model === 'axisym') !== !!m.axisym) throw new Error(`elastic: model ${model} on a ${m.axisym ? 'axisymmetric' : 'planar'} mesh`);
  const mask = solidMask(p);
  const nc = nCells(m);
  for (let e = 0; e < nc; e++) if (mask[e] && !(p.rho[e]! > 0)) throw new Error(`elastic eigen: density missing or not positive on cell ${e}`);
  const nv = voigtSize(model);
  const Dcache = new Map<string, Float64Array>();
  const D = (e: number) => { const law = lawOf(p.crystal, model, e); if (law) return law.D; const key = `${p.E[e]},${p.nu[e]}`; let v = Dcache.get(key); if (!v) { v = isoD(model, p.E[e]!, p.nu[e]!); Dcache.set(key, v); } return v; };
  timer.start('assemble');
  const { dm, active } = solidDofMap(m, mask);
  const pat = dofPattern(m, dm);
  const K = new Float64Array(pat.nnz), M = new Float64Array(pat.nnz);
  assembleSolid({ mesh: m, model, mask, D, rho: p.rho, uDof: dm.map, pat, K, M });
  const frames: NodeFrames = new Map(), { fixed } = solidConstraints(m, model, p.bcs, frames);
  if (frames.size) { turnMatrix(frames, pat, K, dim); turnMatrix(frames, pat, M, dim); }
  const free = new Uint8Array(nn * dim), held = fixed;
  for (let v = 0; v < nn; v++) if (active[v]) for (let d = 0; d < dim; d++) free[dim * v + d] = fixed[dim * v + d] ? 0 : 1;
  const R = restrict(pat, K, free);
  const Mr = restrict(pat, M, free).val;
  timer.stop('assemble');
  const lamScale = solidLambdaScale(m, mask, D, p.rho, nv);
  const positive = !!p.shiftHz && p.shiftHz > 0;
  const sigma = positive ? (2 * Math.PI * p.shiftHz!) ** 2 : -0.01 * lamScale;
  timer.start('solve');
  const eig = shiftInvertEigen({ pat: R.pat, K: R.val, M: Mr, sigma, nWant: p.nModes, kPsd: true, tol: 1e-10, ...(p.signal ? { signal: p.signal } : {}) });
  timer.stop('solve');
  timer.add('factor', eig.stats.factorMs);
  timer.timing.solve = (timer.timing.solve ?? 0) - eig.stats.factorMs;
  timer.start('post');
  const nodal = (x: Float64Array): Float64Array => { const u = new Float64Array(nn * dim); for (let r = 0; r < R.pat.n; r++) u[R.inv[r]!] = x[r]!; turnVector(frames, dim, u); return u; };
  const { freqs, vecs, residual, note: lost, refined } = solidFrequencies({ who: 'elastic', mesh: m, model, mask, D, pat: R.pat, K: R.val, M: Mr, sigma, below: -0.01 * lamScale, eig, nModes: p.nModes, fixed, frames, nodal, local: (u) => Float64Array.from({ length: R.pat.n }, (_, r) => u[R.inv[r]!]!), ...(p.signal ? { signal: p.signal } : {}) });
  const space = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  const fields: FieldData[] = [];
  const scalars: Solution['scalars'] = {};
  vecs.forEach((x, i) => {
    const u = nodal(x);
    fields.push({ name: 'u', unit: 'm', space, components: dim as 2 | 3, data: u, step: i });
    scalars[`f_${i}`] = { ...FRESH, value: freqs[i]!, unit: 'Hz' };
  });
  timer.stop('post');
  const rr = rigidModeResiduals(freqs, residual);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { module: 'elastic-modal', model, nModes: p.nModes, shiftHz: p.shiftHz ?? null, bcs: p.bcs.map((b) => b.type), mesh: m.hash } }),
    fields, steps: { kind: 'eigen', values: freqs, unit: 'Hz' }, scalars,
    stats: { dof: R.pat.n, nnz: R.pat.nnz, iterations: eig.stats.opApplications, ...(rr.elastic !== null ? { residual: rr.elastic } : {}), solver: `shift-invert block Lanczos, ${eig.stats.factor} (supernodal)` },
    timer,
  });
  attachMesh(sol, m);
  if (model === 'axisym') (sol as Solution).angularOrders = [0];
  (sol as Solution & { normalization?: string }).normalization = ELASTIC_MODAL_NORMALIZATION;
  const loads = p.bcs.filter((b) => b.type === 'traction' || b.type === 'pressure').length;
  const add = [
    model === 'axisym' ? 'elastic: only modes without variation around the axis (order 0) and without twisting are computed. Bending and other modes that vary around the axis are not in the list; they need a 3D model' : null,
    refined ? null : eigenCheckNote(eig.stats.check), rr.note, lost,
    loads ? `elastic: ${loads} load condition(s) have no effect on the eigenfrequencies (loads do not prestress the body in this study)` : null,
  ].filter((x): x is string => !!x);
  if (add.length) (sol as Solution & { notes?: string[] }).notes = [...((sol as Solution & { notes?: string[] }).notes ?? []), ...add];
  if (!refined) markOpen(sol, [eigenCheckNote(eig.stats.check)]);
  const names = modeNames(m, mask, (e, g) => p.rho[e] === p.rho[g] && (p.crystal?.of[e] ?? -1) === (p.crystal?.of[g] ?? -1) && Object.is(p.E[e], p.E[g]) && Object.is(p.nu[e], p.nu[g]), held, freqs, fields.map((f) => f.data as Float64Array));
  if (names) sol.modeNames = names;
  withNotes(sol, [...(p.notes ?? []), ...lineModeNotes(m, p.bcs), ...(names ? [shapeNote(names)] : [])]);
  return Object.assign(sol, { detail: { ...FRESH, eigResidual: residual, residualElastic: rr.elastic, rigidModes: rr.rigid, stats: { ...eig.stats, sigma, lamScale } } });
}
