// SPDX-License-Identifier: GPL-3.0-or-later
// Linear elasticity (C4 type 'elastic'), small strain, isotropic or with a stiffness tensor per material (crystal.ts,
// DevLog-072): 2D plane stress / plane strain on tri3/tri6 and 3D on
// tet4/tet10 (isoparametric; P2 is the default element). Loads: boundary traction (constant vector, or a function of
// the point and outward normal), normal pressure, body force; thermal strain alpha (T - T_ref) per node (coupling
// input). Constraints: fixed, roller (zero displacement along the normal of a flat boundary or a given direction),
// prescribed component. Optional: force of every support (`reactions`). Derived: stresses (nodal averages of element values at the nodes), von Mises, principal
// stresses, K_t = max over a selection of sigma_1 / sigma_ref.

import { share } from '../common/parts.ts';
import { requireSupports } from '../common/determined.ts';
import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { NPC, facetNodes, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { cellPattern, cellBlockSlots, restrict, SpdSolver, facetTable, cellOrder, type Csr } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable, facetJac, shape, REF_DIM, isAffineTet10, tetQuadrature } from '../common/lagrange.ts';
import { makeSolution, StageTimer, scalar } from '../common/solution.ts';
import { attachMesh } from '../common/solution.ts';
import { bcsOf, cellProps, physicsNode, qVec } from '../common/ctx.ts';
import { selectEntities } from '../common/mesh.ts';
import { compileField, spaceOf, evalField } from '../common/field.ts';
import { eigenStudy, q } from '../common/ctx.ts';
import { solveElasticModes } from './modal.ts';
import { solvedStudy } from '../studies.ts';
import { shapeReasons } from '../coupled/cell-check.ts';
import { drivenReasons, solveElasticAbsorbed, solveElasticDriven } from './driven.ts';
import { portReason } from '../coupled/section-modes.ts';
import { periodicReasons, sectorReasons, solidPath, solveElasticBloch, type SolidPeriodic } from './bloch.ts';
import { solveElasticAxisym } from './axisym.ts';
import { constitutiveGroups } from './groups.ts';
import { freeStrainAt, strainInputs, type StressFreeStrain } from './strain.ts';
export { constitutiveGroups } from './groups.ts';
import { bcNodes, solidConstraints, solidKernel, solidKernelWork, type SolidModel } from '../coupled/assemble.ts';
import { rollerDirection, supportForces, turnMatrix, turnVector, type NodeFrames, type Support } from '../coupled/frames.ts';
import { crystalMaterials, crystalsOfPhysics, lawOf, ownTensor, type CrystalCells } from './crystal.ts';
import { displacementComponents, tractionComponents } from './components.ts';
import { lineSupports, loadedLineNotes } from './line-supports.ts';
import { buildAMGSA, buildTwoLevel, rigidBodyModes } from '@amp/core/la/amg-sa';
import { solveOnGpu, type OnGpu } from './on-gpu.ts';
import { invariants3, nodalStress3 } from './nodal-stress.ts';
import type { SurfaceTension } from '../coupled/tension.ts';

export type Model = 'plane-stress' | 'plane-strain' | '3d' | 'axisym';   // axisym: elastic/axisym.ts (lane MT)
export type VecFn = (x: Float64Array, n: Float64Array) => number[];
export type ElasticBc =
  | { type: 'fixed'; select: string[]; id?: string }
  | { type: 'roller'; select: string[]; /** direction to hold; absent = normal of the flat boundary */ normal?: number[]; id?: string }
  | { type: 'displacement'; select: string[]; component: number; value: number | ((x: Float64Array) => number); id?: string }
  | { type: 'traction'; select: string[]; t: number[] | VecFn; id?: string }
  | { type: 'pressure'; select: string[]; p: number | ((x: Float64Array) => number); id?: string };   // traction = -p n (p > 0 pushes inward)

export interface ElasticProblem {
  /** stretched surfaces (coupled/tension.ts): frequency studies only */
  tension?: SurfaceTension[];
  mesh: Mesh; model: Model;
  E: Float64Array; nu: Float64Array;
  /** cells with a stiffness tensor (their E and nu are not read) */
  crystal?: CrystalCells;
  mask?: Uint8Array;
  /** body force per cell (dim components), N/m^3 */
  body?: Float64Array;
  /** thermal strain input: alpha per cell, nodal temperature, reference temperature */
  thermal?: { alpha: Float64Array; T: Float64Array; Tref: number };
  /** further stress-free strains (strain.ts), added to the thermal one */
  strains?: readonly StressFreeStrain[];
  /** out-of-plane thickness for 2D reaction forces (m); stiffness is per unit thickness either way */
  thickness?: number;
  bcs: ElasticBc[];
  /** also return the force of each support on the body (scalars R<x|y|z>_<condition>, R._total, load_.) */
  reactions?: boolean;
  notes?: string[];
  solver?: 'cholesky' | 'amg-pcg';
  spec?: unknown;
  signal?: AbortSignal | undefined;
}

/** Elasticity matrix (Voigt: 2D [xx, yy, xy], 3D [xx, yy, zz, yz, xz, xy]) for E, nu. */
export function dMatrix(model: Model, E: number, nu: number): Float64Array {
  if (model === 'plane-stress') { const c = E / (1 - nu * nu); return Float64Array.from([c, c * nu, 0, c * nu, c, 0, 0, 0, (c * (1 - nu)) / 2]); }
  const lam = (E * nu) / ((1 + nu) * (1 - 2 * nu)), mu = E / (2 * (1 + nu));
  if (model === 'plane-strain') return Float64Array.from([lam + 2 * mu, lam, 0, lam, lam + 2 * mu, 0, 0, 0, mu]);
  const D = new Float64Array(36);
  for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) D[6 * i + j] = lam; D[6 * i + i] = lam + 2 * mu; D[6 * (i + 3) + i + 3] = mu; }
  return D;
}

/** Block pattern: node pattern expanded to bs x bs blocks (DOF = node * bs + component). */
export function blockPattern(p: Csr, bs: number): Csr {
  const n = p.n * bs, rowptr = new Int32Array(n + 1);
  for (let i = 0; i < p.n; i++) { const len = (p.rowptr[i + 1]! - p.rowptr[i]!) * bs; for (let c = 0; c < bs; c++) rowptr[i * bs + c + 1] = len; }
  for (let i = 0; i < n; i++) rowptr[i + 1]! += rowptr[i]!;
  const colidx = new Int32Array(rowptr[n]!);
  for (let i = 0; i < p.n; i++) for (let c = 0; c < bs; c++) {
    let z = rowptr[i * bs + c]!;
    for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) for (let d = 0; d < bs; d++) colidx[z++] = p.colidx[q]! * bs + d;
  }
  return { n, rowptr, colidx, nnz: rowptr[n]! };
}

const blockCache = new WeakMap<Csr, Map<number, Csr>>();
function blockPatternCached(p: Csr, bs: number): Csr {
  let m = blockCache.get(p);
  if (!m) { m = new Map(); blockCache.set(p, m); }
  let b = m.get(bs);
  if (!b) { b = blockPattern(p, bs); m.set(bs, b); }
  return b;
}

/** Strain-displacement rows: B (nv x k*dim, row-major) from physical gradients G (k x dim). */
function bMatrix(G: Float64Array, k: number, dim: number, B: Float64Array): void {
  B.fill(0);
  const nd = k * dim;
  if (dim === 2) {
    for (let a = 0; a < k; a++) {
      const gx = G[2 * a]!, gy = G[2 * a + 1]!;
      B[0 * nd + 2 * a] = gx; B[1 * nd + 2 * a + 1] = gy; B[2 * nd + 2 * a] = gy; B[2 * nd + 2 * a + 1] = gx;
    }
    return;
  }
  for (let a = 0; a < k; a++) {
    const gx = G[3 * a]!, gy = G[3 * a + 1]!, gz = G[3 * a + 2]!, c = 3 * a;
    B[0 * nd + c] = gx; B[1 * nd + c + 1] = gy; B[2 * nd + c + 2] = gz;
    B[3 * nd + c + 1] = gz; B[3 * nd + c + 2] = gy;
    B[4 * nd + c] = gz; B[4 * nd + c + 2] = gx;
    B[5 * nd + c] = gy; B[5 * nd + c + 1] = gx;
  }
}

/** Facet -> adjacent cell (first cell containing all facet corner nodes) and the outward unit normal helper. */
function facetCellMap(m: Mesh): Int32Array {
  const k = NPC[m.cells.type], kf = NPC[m.facets.type], nc = nCells(m), nf = m.facets.conn.length / kf;
  const corners = m.dim === 2 ? 2 : 3;
  const nodeCells = new Map<number, number[]>();
  for (let c = 0; c < nc; c++) for (let a = 0; a < (m.dim === 2 ? 3 : 4); a++) {
    const v = m.cells.conn[k * c + a]!;
    let l = nodeCells.get(v); if (!l) { l = []; nodeCells.set(v, l); } l.push(c);
  }
  const out = new Int32Array(nf).fill(-1);
  for (let f = 0; f < nf; f++) {
    const vs = Array.from({ length: corners }, (_, a) => m.facets.conn[kf * f + a]!);
    const cand = nodeCells.get(vs[0]!) ?? [];
    for (const c of cand) {
      const cn = new Set(Array.from({ length: k }, (_, a) => m.cells.conn[k * c + a]!));
      if (vs.every((v) => cn.has(v))) { out[f] = c; break; }
    }
  }
  return out;
}

export interface ElasticDetail { dof: number }

/** Cells that take part: the mask of the problem, else every cell with E or a stiffness tensor. */
export const solidMask = (p: ElasticProblem): Uint8Array => p.mask ?? Uint8Array.from(p.E, (v, e) => (Number.isFinite(v) || (p.crystal && p.crystal.of[e]! >= 0) ? 1 : 0));

/** Append notes to a solution. */
export function withNotes<T extends Solution>(sol: T, notes: readonly string[] | undefined): T {
  if (notes?.length) (sol as T & { notes?: string[] }).notes = [...((sol as T & { notes?: string[] }).notes ?? []), ...notes];
  return sol;
}

/**
 * Force of each support on the body, and the sum of the applied loads, as scalars. r = K u - F per node in coordinate
 * components. 2D: per metre of thickness, or in N with `thickness`. Axisymmetric: only the axial force, full circle.
 */
export function reactionScalars(p: ElasticProblem, r: Float64Array, F: Float64Array): Solution['scalars'] {
  const m = p.mesh, dim = m.dim, axi = p.model === 'axisym', unitV = (d: number) => Array.from({ length: dim }, (_, i) => (i === d ? 1 : 0));
  const by = new Map<string, Support[]>(), all: Support[] = [];
  p.bcs.forEach((b, i) => {
    if (b.type !== 'fixed' && b.type !== 'roller' && b.type !== 'displacement') return;
    const id = b.id ?? `${b.type}${i}`;
    let dirs: number[][];
    if (b.type === 'fixed') dirs = Array.from({ length: dim }, (_, d) => unitV(d));
    else if (b.type === 'displacement') dirs = [unitV(b.component)];
    else { const d = rollerDirection(m, b.select, b.normal); dirs = ['axis' in d ? unitV(d.axis) : d.n]; }
    const s: Support = { id, nodes: bcNodes(m, b.select), dirs };
    all.push(s); const l = by.get(id); if (l) l.push(s); else by.set(id, [s]);
  });
  const f = supportForces(dim, r, all), k = axi ? 2 * Math.PI : dim === 2 ? p.thickness ?? 1 : 1;
  const u = dim === 2 && !axi && p.thickness === undefined ? 'N/m' : 'N', out: Solution['scalars'] = {};
  const comps = axi ? [[1, 'z']] as const : (['x', 'y', 'z'] as const).slice(0, dim).map((c, d) => [d, c] as const);
  for (const [d, c] of comps) {
    let tot = 0, load = 0;
    for (const [id, l] of by) { let s = 0; for (const x of l) s += f[all.indexOf(x)]![d]!; out[`R${c}_${id}`] = scalar(s * k, u); tot += s; }
    for (let i = d; i < F.length; i += dim) load += F[i]!;
    out[`R${c}_total`] = scalar(tot * k, u); out[`load_${c}`] = scalar(load * k, u);
  }
  return out;
}

/** Nodal forces of the tractions and pressures on the boundary, added to F. */
function boundaryLoads(p: ElasticProblem, F: Float64Array): void {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type];
  if (!p.bcs.some((b) => b.type === 'traction' || b.type === 'pressure')) return;
  const fc = facetCellMap(m);
  const tf = facetTable(m, 2 * cellOrder(m) + 2);
  const kf = tf.nn;
  const Xf = new Float64Array(kf * dim), nrm = new Float64Array(dim), P = new Float64Array(dim), cen = new Float64Array(dim);
  for (const b of p.bcs) {
    if (b.type !== 'traction' && b.type !== 'pressure') continue;
    for (const f of facetsOn(m, b.select)) {
      gatherX(m.nodes, dim, m.facets.conn, f, kf, Xf);
      const c = fc[f]!;
      cen.fill(0);
      for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) cen[d]! += m.nodes[dim * m.cells.conn[k * c + a]! + d]! / k;
      for (let q = 0; q < tf.rule.n; q++) {
        const w = facetJac(tf, q, Xf, dim, nrm) * tf.rule.wts[q]!;
        P.fill(0);
        for (let a = 0; a < kf; a++) for (let d = 0; d < dim; d++) P[d]! += tf.N[q * kf + a]! * Xf[dim * a + d]!;
        let dot = 0; for (let d = 0; d < dim; d++) dot += nrm[d]! * (P[d]! - cen[d]!);
        if (dot < 0) for (let d = 0; d < dim; d++) nrm[d] = -nrm[d]!;
        const pv = b.type === 'pressure' ? (typeof b.p === 'number' ? b.p : b.p(P)) : 0;
        const tv = b.type === 'pressure' ? Array.from(nrm, (v) => -pv * v) : typeof b.t === 'function' ? b.t(P, nrm) : b.t;
        for (let a = 0; a < kf; a++) { const v = m.facets.conn[kf * f + a]!, Na = tf.N[q * kf + a]!; for (let d = 0; d < dim; d++) F[dim * v + d]! += tv[d]! * Na * w; }
      }
    }
  }
}

export async function solveElastic(p: ElasticProblem): Promise<Solution & { detail: ElasticDetail; u: Float64Array }> {
  const timer = new StageTimer();
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m);
  if ((dim === 3) !== (p.model === '3d')) throw new Error(`elastic: model ${p.model} on a ${dim}D mesh`);
  if (p.model === 'axisym' || m.axisym) throw new Error('elastic: this solver does not take axisymmetric models; they have one of their own');
  if (m.cells.type === 'hex8') throw new Error('elastic: a mesh of plain blocks is not solved, because they are too stiff in bending; cut the blocks into tetrahedra');
  const mask = solidMask(p);
  // constraints
  const active = new Uint8Array(nn);
  for (let e = 0; e < nc; e++) if (mask[e]) for (let a = 0; a < k; a++) active[m.cells.conn[k * e + a]!] = 1;
  const frames: NodeFrames = new Map(), { fixed, value: uc } = solidConstraints(m, p.model as SolidModel, p.bcs, frames);
  for (let v = 0; v < nn; v++) if (!active[v]) for (let d = 0; d < dim; d++) fixed[dim * v + d] = 1;
  requireSupports(m, mask, fixed, 'elastic', frames);
  const lines = lineSupports(m, p.bcs);
  // the graphics processor solves large 3D solids from their cells; what follows is the reference and the way without it
  timer.start('solve');
  const fast = await solveOnGpu(p, mask, fixed, uc, frames.size, (F) => boundaryLoads(p, F));
  timer.stop('solve');
  const { u, stats, reaction, lineNotes } = fast.u ? fromGpu(p, fast, fixed, lines, timer) : onProcessor(p, mask, active, { frames, fixed, uc, lines }, timer);
  const gpuNotes = fast.note ? [fast.note] : [];
  // stresses: nodal averages of element stresses evaluated at the element nodes
  const t0 = performance.now();
  const { nodal: sig, element: sigE } = dim === 3 ? nodalStress3(p, u, mask) : nodalStress(p, u, mask);
  const nsc = dim === 2 ? 4 : 6;  // 2D: sxx syy sxy szz
  const mises = new Float64Array(nn), s1 = new Float64Array(nn), s2 = new Float64Array(nn), s3 = dim === 3 ? new Float64Array(nn) : null;
  if (s3) invariants3(sig, nn, mises, s1, s2, s3); else for (let v = 0; v < nn; v++) stressInvariants(sig, nsc, dim, v, mises, s1, s2, s3);
  // element values at the cell nodes before averaging (FieldData.elementNodal: per-domain recovery and element-value
  // integrals in @amp/post, DevLog-059); NaN for cells outside the physics
  const nE = sigE.length / nsc;
  const eMises = new Float64Array(nE), eS1 = new Float64Array(nE), eS2 = new Float64Array(nE), eS3 = dim === 3 ? new Float64Array(nE) : null;
  if (eS3) invariants3(sigE, nE, eMises, eS1, eS2, eS3); else for (let i = 0; i < nE; i++) stressInvariants(sigE, nsc, dim, i, eMises, eS1, eS2, eS3);
  const column = (a: Float64Array, n: number, j: number) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = a[nsc * i + j]!; return o; };
  const eComp = (j: number) => column(sigE, nE, j);
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  const comp = (j: number) => column(sig, nn, j);
  const names = dim === 2 ? ['sxx', 'syy', 'sxy', 'szz'] : ['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'];
  const cellGroup = constitutiveGroups(mask, p.E, p.nu, p.thermal?.alpha, p.strains, p.crystal?.of);
  const fields: Solution['fields'] = [
    { name: 'u', unit: 'm', space, components: dim as 2 | 3, data: u },
    ...names.map((nm, j) => ({ name: nm, unit: 'Pa', space, components: 1 as const, data: comp(j), elementNodal: eComp(j), cellGroup })),
    { name: 'mises', unit: 'Pa', space, components: 1, data: mises, elementNodal: eMises, cellGroup },
    { name: 's1', unit: 'Pa', space, components: 1, data: s1, elementNodal: eS1, cellGroup },
    { name: 's2', unit: 'Pa', space, components: 1, data: s2, elementNodal: eS2, cellGroup },
    ...(s3 ? [{ name: 's3', unit: 'Pa', space, components: 1 as const, data: s3, elementNodal: eS3!, cellGroup }] : []),
  ];
  let mmax = 0, umax = 0;
  for (let v = 0; v < nn; v++) if (active[v]) { mmax = Math.max(mmax, mises[v]!); let s = 0; for (let d = 0; d < dim; d++) s += u[dim * v + d]! ** 2; umax = Math.max(umax, Math.sqrt(s)); }
  timer.add('post', performance.now() - t0);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { physics: 'elastic', model: p.model, bcs: p.bcs.map((x) => x.type), nn } }),
    fields, scalars: { mises_max: scalar(mmax, 'Pa'), u_max: scalar(umax, 'm'), ...reaction },
    stats,
    timer,
  });
  attachMesh(sol, m);
  withNotes(sol, [...(p.notes ?? []), ...gpuNotes, ...lineNotes]);
  return Object.assign(sol, { detail: { dof: stats.dof }, u });
}

interface Solved { u: Float64Array; stats: Solution['stats']; reaction: Solution['scalars']; lineNotes: string[] }

/** Result of the graphics processor in the form of the other way. Its stages take the place of `solve`. */
function fromGpu(p: ElasticProblem, g: OnGpu, fixed: Uint8Array, lines: ReturnType<typeof lineSupports>, timer: StageTimer): Solved {
  const ms = g.answer.ms, all = timer.timing.solve ?? 0, { levels, setup, gpu, residual } = ms;
  timer.timing.solve = gpu + residual; timer.add('factor', levels + setup); timer.add('assemble', Math.max(0, all - gpu - residual - levels - setup));
  // left: the 64 bit forces that the answer leaves over at the free nodes, round-off included. Where supports carry nothing,
  // their forces came out at most 1/700 of this sum (measured 2027-01-01, 7 plates 0.2 to 4 m thick)
  let sum = 0, size = 0, left = 0; for (const v of g.F) sum += Math.abs(v); for (let i = 0; i < g.r.length; i++) if (fixed[i]) size = Math.max(size, Math.abs(g.r[i]!)); else { left += Math.abs(g.r[i]!); g.r[i] = 0; }
  return { u: g.u, reaction: p.reactions ? reactionScalars(p, g.r, g.F) : {}, lineNotes: loadedLineNotes(lines, g.r, 1e-6 * sum + 1e-9 * size + left),
    stats: { dof: g.dof, solver: 'amg-pcg on the graphics processor', iterations: g.answer.iterations.reduce((a, b) => a + b, 0), residual: g.answer.residual } };
}

/** Assembly, factor or multigrid, and solve on the processor. */
function onProcessor(p: ElasticProblem, mask: Uint8Array, active: Uint8Array, held: { frames: NodeFrames; fixed: Uint8Array; uc: Float64Array; lines: ReturnType<typeof lineSupports> }, timer: StageTimer): Solved {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m), nv = dim === 2 ? 3 : 6, nd = k * dim, { frames, fixed, uc, lines } = held;
  const node = cellPattern(m);
  const pat = blockPatternCached(node, dim);
  const K = new Float64Array(pat.nnz), F = new Float64Array(nn * dim);
  timer.time('assemble', () => {
    const r = defaultRule(m.cells.type, 2 * cellOrder(m));
    const t = shapeTable(m.cells.type, r);
    // degree-matched tet quadrature option (lagrange.ts setTetQuadrature, DevLog-060): per-term rules on affine cells
    const ordE = cellOrder(m);
    const matched = dim === 3 && tetQuadrature() === 'matched' && (m.cells.type === 'tet4' || m.cells.type === 'tet10');
    const tK = matched ? shapeTable(m.cells.type, defaultRule(m.cells.type, 2 * (ordE - 1))) : null;
    const tF = matched ? shapeTable(m.cells.type, defaultRule(m.cells.type, 2 * ordE - 1)) : null;
    const X = new Float64Array(nd), G = new Float64Array(nd), B = new Float64Array(nv * nd);
    const kw = solidKernelWork(nv, nd), DB = kw.DB;
    const Ke = new Float64Array(nd * nd), Fe = new Float64Array(nd);
    const dofs = new Int32Array(nd);
    const slots = cellBlockSlots(m, pat, dim);   // pat has the core blockPattern layout (checked by blockElementSlots)
    for (let e = 0; e < nc; e++) {
      if (!mask[e]) continue;
      const law = lawOf(p.crystal, p.model as SolidModel, e);
      const D = law ? law.D : dMatrix(p.model, p.E[e]!, p.nu[e]!);
      gatherX(m.nodes, dim, m.cells.conn, e, k, X);
      Ke.fill(0); Fe.fill(0);
      // body force and thermal load at point q of table tt (DB = D B at that point)
      const loads = (tt: typeof t, q: number, w: number) => {
        if (p.body) for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) Fe[dim * a + d]! += p.body[dim * e + d]! * tt.N[q * k + a]! * w;
        if (law) {   // F += B^T beta e0 with the sum e0 of all stress-free strains
          let e0 = p.strains ? freeStrainAt(p.strains, m.cells.conn, k, e, tt.N, q * k) : 0;
          if (p.thermal) { let T = 0; for (let a = 0; a < k; a++) T += tt.N[q * k + a]! * p.thermal.T[m.cells.conn[k * e + a]!]!; e0 += p.thermal.alpha[e]! * (T - p.thermal.Tref); }
          if (e0) for (let a = 0; a < nd; a++) { let s = 0; for (let l = 0; l < nv; l++) s += B[l * nd + a]! * law.beta[l]!; Fe[a]! += s * e0 * w; }
          return;
        }
        if (p.thermal) {
          let T = 0; for (let a = 0; a < k; a++) T += tt.N[q * k + a]! * p.thermal.T[m.cells.conn[k * e + a]!]!;
          const al = p.thermal.alpha[e]!, nu = p.nu[e]!;
          const eth = al * (T - p.thermal.Tref) * (p.model === 'plane-strain' ? 1 + nu : 1);
          const ev = dim === 2 ? [eth, eth, 0] : [eth, eth, eth, 0, 0, 0];
          // F += B^T D eps_th
          for (let a = 0; a < nd; a++) { let s = 0; for (let l = 0; l < nv; l++) s += DB[l * nd + a]! * ev[l]!; Fe[a]! += s * w; }
        }
        if (p.strains) {
          const e0 = freeStrainAt(p.strains, m.cells.conn, k, e, tt.N, q * k) * (p.model === 'plane-strain' ? 1 + p.nu[e]! : 1);
          for (let a = 0; a < nd; a++) { let s = 0; for (let l = 0; l < dim; l++) s += DB[l * nd + a]! * e0; Fe[a]! += s * w; }
        }
      };
      if (tK && tF && (k === 4 || isAffineTet10(X))) {
        // degree-matched option on an affine tet: stiffness with degree 2 (p - 1), loads with degree (p - 1) + p
        for (let q = 0; q < tK.rule.n; q++) {
          const w = physGrad(tK, q, X, dim, G) * tK.rule.wts[q]!;
          bMatrix(G, k, dim, B);
          solidKernel(D, B, nv, nd, w, Ke, kw);
        }
        if (p.body || p.thermal || p.strains) for (let q = 0; q < tF.rule.n; q++) {
          const w = physGrad(tF, q, X, dim, G) * tF.rule.wts[q]!;
          bMatrix(G, k, dim, B);
          for (let l = 0; l < nv; l++) for (let a = 0; a < nd; a++) { let s2 = 0; for (let j = 0; j < nv; j++) s2 += D[l * nv + j]! * B[j * nd + a]!; DB[l * nd + a] = s2; }
          loads(tF, q, w);
        }
      } else for (let q = 0; q < r.n; q++) {
        const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
        bMatrix(G, k, dim, B);
        solidKernel(D, B, nv, nd, w, Ke, kw);   // DB = D B, Ke += w B^T DB (zero entries of B skipped; bitwise as the dense sums)
        loads(t, q, w);
      }
      for (let a = 0; a < k; a++) { const v = m.cells.conn[k * e + a]!; for (let d = 0; d < dim; d++) dofs[dim * a + d] = dim * v + d; }
      // scatter through the precomputed element slots (DevLog-045 R1, DevLog-054): same entries in the same order as the
      // former binary search per entry, so K is bitwise unchanged
      const base = nd * nd * e;
      for (let a = 0; a < nd; a++) {
        F[dofs[a]!]! += Fe[a]!;
        for (let b = 0; b < nd; b++) K[slots[base + a * nd + b]!]! += a <= b ? Ke[a * nd + b]! : Ke[b * nd + a]!;
      }
    }
    boundaryLoads(p, F);
  });
  const F0 = p.reactions ? F.slice() : null;
  if (frames.size) { turnMatrix(frames, pat, K, dim); turnVector(frames, dim, F, true); }
  const N = nn * dim, free = Uint8Array.from(fixed, (f) => (f ? 0 : 1));
  const R = timer.time('assemble', () => restrict(pat, K, free));
  const b = new Float64Array(R.pat.n);
  for (let i = 0; i < N; i++) {
    if (!free[i]) continue;
    let s = F[i]!;
    for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const c = pat.colidx[z]!; if (fixed[c]) s -= K[z]! * uc[c]!; }
    b[R.map[i]!] = s;
  }
  // AMG-PCG (explicit, or by the study solver setting; DevLog-060): elasticPreconditioner; unused by the direct path
  const S = new SpdSolver(R.pat, p.solver ?? 'cholesky', undefined, { amg: (A) => elasticPreconditioner(m, R.inv, R.map, mask, A) });
  timer.time('factor', () => S.factor(R.val));
  const uf = timer.time('solve', () => S.solve(b));
  const u = new Float64Array(N);
  for (let i = 0; i < N; i++) u[i] = free[i] ? uf[R.map[i]!]! : uc[i]!;
  let reaction: Solution['scalars'] = {}, lineNotes: string[] = [];
  if (F0 || lines.size) {
    const r = new Float64Array(N);
    let sum = 0, size = 0;   // sum of the loads, and size of the terms of r (round-off)
    for (let i = 0; i < N; i++) { sum += Math.abs(F[i]!); if (free[i] || !active[Math.floor(i / dim)]) continue; let s = -F[i]!, c = 0; for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const w = K[z]! * u[pat.colidx[z]!]!; s += w; c += Math.abs(w); } r[i] = s; size = Math.max(size, c); }
    lineNotes = loadedLineNotes(lines, r, 1e-6 * sum + 1e-9 * size);
    turnVector(frames, dim, r);
    if (F0) reaction = reactionScalars(p, r, F0);
  }
  turnVector(frames, dim, u);
  return { u, reaction, lineNotes, stats: { dof: R.pat.n, nnz: R.pat.nnz, solver: S.kind, ...(S.kind === 'amg-pcg' ? { iterations: S.lastIterations, residual: S.lastResidual } : {}) } };
}

/** Local edges (vertex pairs) of the midside nodes of tri6 (nodes 3-5) and tet10 (nodes 4-9), in node order. */
const MIDSIDE_EDGES: Record<string, ReadonlyArray<readonly [number, number]>> = {
  tri6: [[0, 1], [1, 2], [0, 2]],
  tet10: [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]],
};

/**
 * AMG preconditioner of the restricted elasticity matrix A (free unknowns; inv: free -> node * dim + component, map:
 * the inverse; DevLog-060). P1 cells: smoothed aggregation (la/amg-sa.mjs) with the rigid-body modes of the free
 * unknowns as the near-nullspace (Vanek, Mandel, Brezina 1996). P2 cells (tri6 / tet10): two-level p-multigrid, the P1
 * Lagrange interpolation onto the vertex unknowns (vertex: 1; midside node: 1/2 from each edge end; Dirichlet-fixed
 * vertex components drop out) with Gauss-Seidel smoothing on the P2 system, and the smoothed aggregation above on the
 * Galerkin P1 operator. The P1 level keeps the aggregation stencils small (a tet10 node couples to about 30-60 nodes, a
 * vertex of the P1 operator to about 15), which bounds the memory of the smoothed prolongator.
 */
export function elasticPreconditioner(m: Mesh, inv: Int32Array, map: Int32Array, mask: Uint8Array, A: Csr & { val: Float64Array }) {
  const dim = m.dim, type = m.cells.type, edges = MIDSIDE_EDGES[type];
  if (!edges) return buildAMGSA(A, rigidBodyModes(inv, m.nodes, dim));
  const k = NPC[type], nv = dim + 1, nn = nNodes(m), nc = nCells(m), conn = m.cells.conn;
  const isVertex = new Uint8Array(nn);
  const parA = new Int32Array(nn).fill(-1), parB = new Int32Array(nn).fill(-1);
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    for (let a = 0; a < nv; a++) isVertex[conn[k * e + a]!] = 1;
    for (let j = 0; j < edges.length; j++) {
      const v = conn[k * e + nv + j]!;
      if (parA[v]! < 0) { parA[v] = conn[k * e + edges[j]![0]]!; parB[v] = conn[k * e + edges[j]![1]]!; }
    }
  }
  // coarse unknowns: free vertex components
  const cidx = new Int32Array(nn * dim).fill(-1);
  const cinv: number[] = [];
  for (let v = 0; v < nn; v++) if (isVertex[v]) for (let c = 0; c < dim; c++) if (map[dim * v + c]! >= 0) { cidx[dim * v + c] = cinv.length; cinv.push(dim * v + c); }
  const n = inv.length;
  const rowptr = new Int32Array(n + 1), cols = new Int32Array(2 * n), vals = new Float64Array(2 * n);
  let z = 0;
  for (let i = 0; i < n; i++) {
    const g = inv[i]!, v = Math.floor(g / dim), c = g - dim * v;
    if (isVertex[v]) { const j = cidx[g]!; if (j >= 0) { cols[z] = j; vals[z++] = 1; } }
    else if (parA[v]! >= 0) {
      const ja = cidx[dim * parA[v]! + c]!, jb = cidx[dim * parB[v]! + c]!;
      const lo = Math.min(ja, jb), hi = Math.max(ja, jb);
      if (lo >= 0) { cols[z] = lo; vals[z++] = 0.5; }
      if (hi >= 0 && hi !== lo) { cols[z] = hi; vals[z++] = 0.5; }
    }
    rowptr[i + 1] = z;
  }
  const P = { n, m: cinv.length, rowptr, colidx: cols.slice(0, z), val: vals.slice(0, z) };
  const ns = rigidBodyModes(Int32Array.from(cinv), m.nodes, dim);
  return buildTwoLevel(A, P, (Ac) => buildAMGSA(Ac, ns));
}

/** Reference coordinates of the nodes of a cell type (node order of common/mesh.ts). */
export function refNodes(type: string): number[][] {
  switch (type) {
    case 'tri3': return [[0, 0], [1, 0], [0, 1]];
    case 'tri6': return [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]];
    case 'tet4': return [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
    case 'tet10': return [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0, 0], [0.5, 0.5, 0], [0, 0.5, 0], [0, 0, 0.5], [0.5, 0, 0.5], [0, 0.5, 0.5]];
    default: throw new Error(`the nodes of elements of type ${type} are not known`);
  }
}

/** Stress (Voigt; 2D plus szz) at reference point `ref` of cell e. */
export function cellStress(p: ElasticProblem, u: Float64Array, e: number, ref: ArrayLike<number>, out: Float64Array): void {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], rd = REF_DIM[m.cells.type]!, nd = k * dim, nv = dim === 2 ? 3 : 6;
  const N = new Float64Array(k), dN = new Float64Array(k * rd);
  shape(m.cells.type, ref, N, dN);
  const X = new Float64Array(nd); gatherX(m.nodes, dim, m.cells.conn, e, k, X);
  // single-point table
  const t = { type: m.cells.type, nn: k, rd, rule: { dim: rd, n: 1, pts: Float64Array.from(ref), wts: Float64Array.of(1) }, N, dN };
  const G = new Float64Array(nd), B = new Float64Array(nv * nd);
  physGrad(t, 0, X, dim, G);
  bMatrix(G, k, dim, B);
  const eps = new Float64Array(nv);
  for (let i = 0; i < nv; i++) { let s = 0; for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) s += B[i * nd + dim * a + d]! * u[dim * m.cells.conn[k * e + a]! + d]!; eps[i] = s; }
  let dT = 0;
  if (p.thermal) { for (let a = 0; a < k; a++) dT += N[a]! * p.thermal.T[m.cells.conn[k * e + a]!]!; dT -= p.thermal.Tref; }
  const law = lawOf(p.crystal, p.model as SolidModel, e);
  if (law) {
    const e0 = (p.thermal ? p.thermal.alpha[e]! * dT : 0) + (p.strains ? freeStrainAt(p.strains, m.cells.conn, k, e, N) : 0);
    for (let i = 0; i < nv; i++) { let s = -law.beta[i]! * e0; for (let j = 0; j < nv; j++) s += law.D[nv * i + j]! * eps[j]!; out[i] = s; }
    if (dim === 2) out[3] = law.zz ? law.zz[0]! * eps[0]! + law.zz[1]! * eps[1]! + law.zz[2]! * eps[2]! - law.zzBeta! * e0 : 0;
    return;
  }
  const E = p.E[e]!, nu = p.nu[e]!, al = p.thermal ? p.thermal.alpha[e]! : 0;
  const eth = al * dT * (p.model === 'plane-strain' ? 1 + nu : 1);
  for (let i = 0; i < (dim === 2 ? 2 : 3); i++) eps[i]! -= eth;
  const e0 = p.strains ? freeStrainAt(p.strains, m.cells.conn, k, e, N) : 0;
  if (e0) for (let i = 0; i < (dim === 2 ? 2 : 3); i++) eps[i]! -= e0 * (p.model === 'plane-strain' ? 1 + nu : 1);
  const D = dMatrix(p.model, E, nu);
  for (let i = 0; i < nv; i++) { let s = 0; for (let j = 0; j < nv; j++) s += D[nv * i + j]! * eps[j]!; out[i] = s; }
  if (dim === 2) out[3] = p.model === 'plane-strain' ? nu * (out[0]! + out[1]!) - E * al * dT : 0;
  if (e0 && p.model === 'plane-strain') out[3]! -= E * e0;
}

/** Nodal averages of the element stresses at the element nodes, and the element values themselves
 *  ((cell * k + a) * nsc + j; NaN for masked cells). */
export function nodalStress(p: ElasticProblem, u: Float64Array, mask: Uint8Array): { nodal: Float64Array; element: Float64Array } {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m);
  const nsc = dim === 2 ? 4 : 6;
  const acc = new Float64Array(nn * nsc), cnt = new Float64Array(nn), el = new Float64Array(nc * k * nsc).fill(NaN);
  const rn = refNodes(m.cells.type), s = new Float64Array(nsc);
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    for (let a = 0; a < k; a++) {
      cellStress(p, u, e, rn[a]!, s);
      const v = m.cells.conn[k * e + a]!;
      for (let j = 0; j < nsc; j++) { acc[nsc * v + j]! += s[j]!; el[(k * e + a) * nsc + j] = s[j]!; }
      cnt[v]!++;
    }
  }
  for (let v = 0; v < nn; v++) if (cnt[v]) for (let j = 0; j < nsc; j++) acc[nsc * v + j]! /= cnt[v]!;
  return { nodal: acc, element: el };
}

/** von Mises and principal stresses of entry i of a Voigt stress array (2D: xx yy xy zz; 3D: xx yy zz yz xz xy). */
export function stressInvariants(sig: Float64Array, nsc: number, dim: number, i: number, mises: Float64Array, s1: Float64Array, s2: Float64Array, s3: Float64Array | null): void {
  const s = sig.subarray(nsc * i, nsc * i + nsc);
  if (dim === 2) {
    const [xx, yy, xy, zz] = s as unknown as [number, number, number, number];
    mises[i] = Math.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) + 3 * xy * xy);
    const c = 0.5 * (xx + yy), r = Math.hypot(0.5 * (xx - yy), xy);
    s1[i] = c + r; s2[i] = c - r;
  } else {
    const [xx, yy, zz, yz, xz, xy] = s as unknown as number[];
    mises[i] = Math.sqrt(0.5 * ((xx! - yy!) ** 2 + (yy! - zz!) ** 2 + (zz! - xx!) ** 2) + 3 * (yz! ** 2 + xz! ** 2 + xy! ** 2));
    const ev = symEig3(xx!, yy!, zz!, yz!, xz!, xy!);
    s1[i] = ev[0]!; s2[i] = ev[1]!; s3![i] = ev[2]!;
  }
}

/** Eigenvalues (descending) of a symmetric 3x3 tensor (closed form, trigonometric). */
export function symEig3(xx: number, yy: number, zz: number, yz: number, xz: number, xy: number): number[] {
  const p1 = xy * xy + xz * xz + yz * yz;
  const qm = (xx + yy + zz) / 3;
  if (p1 <= 1e-30 * (qm * qm + 1e-300)) return [xx, yy, zz].sort((a, b) => b - a);
  const p2 = (xx - qm) ** 2 + (yy - qm) ** 2 + (zz - qm) ** 2 + 2 * p1;
  const pp = Math.sqrt(p2 / 6);
  const b = [(xx - qm) / pp, xy / pp, xz / pp, xy / pp, (yy - qm) / pp, yz / pp, xz / pp, yz / pp, (zz - qm) / pp];
  const det = b[0]! * (b[4]! * b[8]! - b[5]! * b[7]!) - b[1]! * (b[3]! * b[8]! - b[5]! * b[6]!) + b[2]! * (b[3]! * b[7]! - b[4]! * b[6]!);
  const r = Math.max(-1, Math.min(1, det / 2));
  const phi = Math.acos(r) / 3;
  const e1 = qm + 2 * pp * Math.cos(phi), e3 = qm + 2 * pp * Math.cos(phi + (2 * Math.PI) / 3);
  return [e1, 3 * qm - e1 - e3, e3];
}

/** Relative L2 error of the element stresses (in-plane Voigt components) against an exact field, by quadrature. */
export function stressErrorL2(p: ElasticProblem, u: Float64Array, exact: (x: Float64Array) => number[]): number {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nv = dim === 2 ? 3 : 6;
  const r = defaultRule(m.cells.type, 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), s = new Float64Array(nv + 1);
  const mask = solidMask(p);
  let num = 0, den = 0;
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      P.fill(0); for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) P[d]! += t.N[q * k + a]! * X[dim * a + d]!;
      cellStress(p, u, e, r.pts.subarray(dim * q, dim * q + dim), s);
      const ex = exact(P);
      for (let i = 0; i < nv; i++) { const wgt = i >= dim ? 2 : 1; num += wgt * (s[i]! - ex[i]!) ** 2 * w; den += wgt * ex[i]! ** 2 * w; }
    }
  }
  return Math.sqrt(num / den);
}

// ------------------------------------------------------------------------------------------------- spec binding

export function elasticProblemFromContext(ctx: RunContext): ElasticProblem {
  const spec = ctx.spec as Spec, m = ctx.mesh;
  const ph = physicsNode(spec, ctx.physicsId) as { settings?: { model?: Model; thickness?: unknown; reactions?: boolean } };
  const model = ph.settings?.model ?? (m.dim === 3 ? '3d' : m.axisym ? 'axisym' : undefined);
  if (model && (model === 'axisym') !== !!m.axisym) throw new Error(`elastic: settings.model ${model} on a ${m.axisym ? 'axisymmetric' : 'planar'} mesh`);
  if (!model) throw new Error('elastic: settings.model (plane-stress | plane-strain) required in 2D');
  // materials with a stiffness tensor need no E and nu: NaN on their cells, so that nothing can read them by mistake
  const cr = crystalsOfPhysics(ctx), ids = cr ? crystalMaterials(spec, ctx.physicsId) : null;
  const { mask, values } = cellProps(ids ? { ...ctx, materials: Object.fromEntries(Object.entries(ctx.materials).map(([id, r]) => [id, ids.has(id) ? { ...r, E: 1, nu: 0 } : r])) } : ctx, ['E', 'nu']);
  if (cr) for (let e = 0; e < mask.length; e++) if (cr.cells.of[e]! >= 0) { values.E![e] = NaN; values.nu![e] = NaN; }
  const sp = spaceOf(m);
  const bcs: ElasticBc[] = [], tension: SurfaceTension[] = [];
  for (const b of bcsOf(spec, ctx.physicsId)) {
    const s = b.settings ?? {};
    switch (b.type) {
      case 'fixed': bcs.push({ type: 'fixed', select: b.select, id: b.id }); break;
      case 'roller': bcs.push({ type: 'roller', select: b.select, id: b.id, ...(s.normal !== undefined ? { normal: qVec(spec, s.normal, `${b.id}.normal`) } : {}) }); break;
      case 'displacement': {   // prescribed components (lane MT): ux / uy / uz, any subset; bnd: or pnt: selections
        for (const { name: k, component: c } of displacementComponents(s, b.id, m.dim, !!m.axisym)) { const f = compileField(spec, s[k], sp, `${b.id}.${k}`, 'space'); bcs.push({ type: 'displacement', select: b.select, component: c, value: typeof f === 'number' ? f : (x) => f(x, 0), id: b.id }); }
        break;
      }
      case 'tension': tension.push({ id: b.id, select: b.select, T: q(spec, s.T, `${b.id}.T`) }); break;
      case 'free': case 'periodic': case 'pml': case 'damped-density': case 'port': break;   // periodic: elastic/bloch.ts, pml: coupled/layer.ts, damped-density: coupled/damped.ts (refused in other studies by the module)
      case 'boundary-load': {
        // vector of field components ({value: [..], unit} or a list of field settings), static: t = 0
        const comps = tractionComponents(s.traction, b.id, m.dim, !!m.axisym);
        const fs = comps.map((c, i) => compileField(spec, c as never, sp, `${b.id}.traction[${i}]`, 'space'));
        bcs.push({ type: 'traction', select: b.select, id: b.id, t: fs.every((v) => typeof v === 'number') ? (fs as number[]) : (x) => fs.map((f) => evalField(f, x)) });
        break;
      }
      case 'pressure': { const pf = compileField(spec, s.p, sp, `${b.id}.p`, 'space'); bcs.push({ type: 'pressure', select: b.select, id: b.id, p: typeof pf === 'number' ? pf : (x) => pf(x, 0) }); break; }
      default: throw new Error(`elastic: unsupported condition '${b.type}'`);
    }
  }
  const out: ElasticProblem = { mesh: m, model, E: values.E!, nu: values.nu!, mask, bcs, spec };
  if (tension.length) out.tension = tension;
  if (cr) { out.crystal = cr.cells; if (cr.notes.length) out.notes = cr.notes; }
  if (ph.settings?.reactions) out.reactions = true;
  if (ph.settings?.thickness !== undefined) out.thickness = q(spec, ph.settings.thickness, `${ctx.physicsId}.thickness`);
  // coupled inputs (C11): thermal strain (alpha per cell, nodal T, Tref) and further stress-free strains (strain.ts)
  const st = strainInputs(ctx, values.E!.length, m.nodes.length / m.dim);
  if (st.thermal) out.thermal = st.thermal;
  if (st.strains.length) out.strains = st.strains;
  return out;
}

/** Error when a spec override gives a stiffness tensor (C or compliance) that the isotropic solve (E, nu) would ignore. */
export function refuseUnusedStiffness(ctx: RunContext): void {
  const m = ctx.mesh, doms = new Set(selectEntities(m.entities, 'domains', physicsNode(ctx.spec, ctx.physicsId).select));
  for (const mat of ctx.spec.materials ?? []) {
    const own = ownTensor(mat);
    if (!own) continue;
    if (selectEntities(m.entities, 'domains', mat.select).some((d) => doms.has(d)))
      throw new Error(`elastic: material '${mat.id}' overrides the ${own === 'C' ? 'stiffness tensor C' : 'compliance tensor'}, but this coupled study solves isotropic elasticity from E and nu and would ignore it. ${own === 'C' ? 'C is used by an elastic study of its own and with a piezoelectric or optomechanical coupling' : 'It is used by an elastic study of its own and with a piezoelectric coupling'}; remove ${own} or the coupling`);
  }
}

/** Periodic conditions of the solid, with the wavevector component of each. */
export const periodicOf = (ctx: Pick<RunContext, 'spec' | 'physicsId'>): SolidPeriodic[] => bcsOf(ctx.spec, ctx.physicsId).filter((b) => b.type === 'periodic').map((b) => {
  const { k, m, uniform, potential } = (b.settings ?? {}) as { k?: unknown; m?: unknown; uniform?: boolean; potential?: string };
  return { id: b.id, select: b.select, ...(k !== undefined ? { k: q(ctx.spec, k, `${b.id}.k`) } : {}), ...(m !== undefined ? { m: q(ctx.spec, m, `${b.id}.m`) } : {}), ...(uniform ? { uniform } : {}), ...(potential === 'open' ? { openPotential: true } : {}) };
});

/** Conditions that take energy out of the solid. */
const ABSORBERS = ['pml', 'damped-density'], absorbs = (spec: Spec, id: string): string | undefined => bcsOf(spec, id).find((b) => ABSORBERS.includes(b.type))?.type;
const layerStudy = (type: string, what: string): string => `${what === 'pml' ? 'an absorbing layer (pml)' : 'a damped density'} of a solid belongs to eigen and frequency studies; ${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type} study would ignore it`;

const NEEDS_SHIFT = 'an eigen study with an absorbing layer (pml) needs the frequency to search near (settings.shift): the strength of the layer belongs to it';

const tensionStudy = (type: string): string => `a surface under tension belongs to frequency studies of a solid, alone or with a fluid; ${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type} study would ignore it`;

export const elasticModule: PhysicsModule = {
  type: 'elastic',
  dims: ['2d', '2d-axisym', '3d'],
  readiness(spec, physicsId, study) {
    const reasons: string[] = [];
    try {
      const ph = physicsNode(spec as Spec, physicsId);
      const ok = new Set(['fixed', 'roller', 'free', 'boundary-load', 'pressure', 'displacement', 'periodic', 'pml', 'damped-density', 'port', 'tension']), takes = absorbs(spec as Spec, physicsId), stretched = (ph.bcs ?? []).some((b) => b.type === 'tension');
      for (const b of ph.bcs ?? []) if (!ok.has(b.type)) reasons.push(`unsupported condition '${b.type}'`);
      // the study about to be solved; without one: a reason that holds for every study of the model
      const all = study ? [study] : ((spec as Spec).studies ?? []).filter((s) => !s.physics || s.physics.includes(physicsId)), sides = (ph.bcs ?? []).filter((b) => b.type === 'periodic'), periodic = sides.length, sector = sides.some((b) => (b.settings as { m?: unknown } | undefined)?.m !== undefined);
      // without a mesh only names tell which material the solid has; the run judges by the cells
      const tensor = crystalMaterials(spec as Spec, physicsId), crystal = ((spec as Spec).materials ?? []).some((x) => tensor.has(x.id) && share(spec as Spec, x.select, ph.select ?? []));
      const no = all.map((s) => { const t = solvedStudy(spec as Spec, s), end = portReason(spec as Spec, physicsId, t.type); return [...(end ? [end] : []), ...(stretched && t.type !== 'frequency' ? [tensionStudy(t.type)] : []), ...(t.type === 'frequency' ? drivenReasons(spec as Spec, physicsId, t) : takes && t.type !== 'eigen' ? [layerStudy(t.type, takes)] : takes === 'pml' && (t.settings as { shift?: unknown } | undefined)?.shift === undefined ? [NEEDS_SHIFT] : []), ...periodicReasons({ study: t.type, axisym: (ph.settings as { model?: string } | undefined)?.model === 'axisym' || (spec as Spec).geometry?.axisym === true, periodic, sector, crystal, uniform: !(takes && t.type === 'eigen') && (ph.bcs ?? []).some((b) => b.type === 'periodic' && (b.settings as { uniform?: boolean } | undefined)?.uniform), path: (t.settings as { kPath?: unknown } | undefined)?.kPath }), ...(t.type === 'frequency' ? shapeReasons(spec as Spec, physicsId, null, t, periodicOf({ spec: spec as Spec, physicsId })) : [])]; });
      if (no.every((r) => r.length)) reasons.push(...new Set(no.flat()));
      reasons.push(...sectorReasons(spec as Spec, sides));
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) {
    const cells = periodicOf(ctx), reasons = periodicReasons({ study: ctx.study.type, axisym: !!ctx.mesh.axisym, periodic: cells.length, sector: cells.some((c) => c.m !== undefined), uniform: cells.some((c) => c.uniform) && !(ctx.study.type === 'eigen' && absorbs(ctx.spec, ctx.physicsId)), path: (ctx.study.settings as { kPath?: unknown } | undefined)?.kPath });
    if (reasons.length) throw new Error(`elastic: ${reasons.join('; ')}`);
    // eigen study -> solid modal analysis; axisymmetric mesh -> axisym solve (lane MT, DevLog-033); else unchanged
    const takes = absorbs(ctx.spec, ctx.physicsId);
    if (takes && ctx.study.type !== 'frequency' && ctx.study.type !== 'eigen') throw new Error(`elastic: ${layerStudy(ctx.study.type, takes)}`);
    const end = portReason(ctx.spec, ctx.physicsId, ctx.study.type);
    if (end) throw new Error(`elastic: ${end}`);
    const p = elasticProblemFromContext(ctx);
    if (ctx.study.type !== 'frequency' && p.tension) throw new Error(`elastic: ${tensionStudy(ctx.study.type)}`);
    if (ctx.study.type === 'frequency') return solveElasticDriven(ctx, p, cells);
    if (takes) return solveElasticAbsorbed(ctx, p, cells);
    if (cells.length) {
      const rho = cellProps(ctx, ['rho']).values.rho!, bands = ctx.study.type === 'bands';
      return solveElasticBloch({ ...p, rho, periodic: cells, ...(bands ? solidPath(ctx.study) : eigenStudy(ctx)), signal: ctx.signal, progress: ctx.progress });
    }
    if (ctx.study.type === 'eigen') {
      const { nModes, shiftHz } = eigenStudy(ctx);
      const rho = cellProps(ctx, ['rho']).values.rho!;
      return solveElasticModes({ ...p, rho, nModes, shiftHz, signal: ctx.signal });
    }
    if (p.model === 'axisym') return solveElasticAxisym(p);
    return solveElastic({ ...p, signal: ctx.signal });
  },
};
