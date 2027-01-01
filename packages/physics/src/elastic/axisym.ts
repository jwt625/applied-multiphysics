// SPDX-License-Identifier: GPL-3.0-or-later
// Axisymmetric linear elasticity (C4 type 'elastic', model 'axisym'; lane MT, DevLog-033): small strain, isotropic,
// meridional (r, z) mesh with x = r, y = z, torsion-free (u = (u_r, u_z), azimuthal order 0). Strains
// [e_rr, e_zz, e_phiphi = u_r / r, g_rz]; integrals carry the weight r (per radian; the factor 2 pi cancels).
// Loads: traction / pressure on meridional boundaries (per radian), body force; thermal strain alpha (T - Tref) in
// rr, zz and phiphi (coupling input `thermal`, as for the planar models). Constraints: fixed, roller, displacement;
// nodes on the axis r = 0 get u_r = 0. Derived: srr, szz, srz, sphi (nodal averages of element values at the
// element nodes), von Mises, principal stresses s1 >= s2 >= s3.

import { requireSupports } from '../common/determined.ts';
import type { Solution } from '@amp/spec/types';
import { NPC, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder, restrict, SpdSolver } from '../common/scalar.ts';
import { gatherX, physGrad, shape } from '../common/lagrange.ts';
import { makeSolution, StageTimer, scalar, attachMesh } from '../common/solution.ts';
import { dofPattern, isoD, solidConstraints, solidLoads, strainB, type SolidBc } from '../coupled/assemble.ts';
import { turnMatrix, turnVector, type NodeFrames } from '../coupled/frames.ts';
import { lawOf } from './crystal.ts';
import { assembleSolid, solidDofMap } from './modal.ts';
import { elasticPreconditioner, reactionScalars, solidMask, withNotes, type ElasticProblem } from './index.ts';
import { constitutiveGroups } from './groups.ts';
import { freeStrainAt } from './strain.ts';

const REF: Record<string, number[][]> = {
  tri3: [[0, 0], [1, 0], [0, 1]],
  tri6: [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]],
};

/** Stress [srr, szz, sphi, srz] at reference point `ref` of cell e (thermal strain subtracted). */
export function axisymCellStress(p: ElasticProblem, u: Float64Array, e: number, ref: ArrayLike<number>, out: Float64Array): void {
  const m = p.mesh, k = NPC[m.cells.type], nd = 2 * k;
  const N = new Float64Array(k), dN = new Float64Array(2 * k);
  shape(m.cells.type, ref, N, dN);
  const X = new Float64Array(nd); gatherX(m.nodes, 2, m.cells.conn, e, k, X);
  const t = { type: m.cells.type, nn: k, rd: 2, rule: { dim: 2, n: 1, pts: Float64Array.from(ref), wts: Float64Array.of(1) }, N, dN };
  const G = new Float64Array(nd), B = new Float64Array(4 * nd);
  physGrad(t, 0, X, 2, G);
  let r = 0; for (let a = 0; a < k; a++) r += N[a]! * X[2 * a]!;
  strainB('axisym', G, N, r, k, B);
  const eps = new Float64Array(4);
  for (let i = 0; i < 4; i++) { let s = 0; for (let a = 0; a < k; a++) for (let d = 0; d < 2; d++) s += B[i * nd + 2 * a + d]! * u[2 * m.cells.conn[k * e + a]! + d]!; eps[i] = s; }
  if (p.thermal) {
    let T = 0; for (let a = 0; a < k; a++) T += N[a]! * p.thermal.T[m.cells.conn[k * e + a]!]!;
    const eth = p.thermal.alpha[e]! * (T - p.thermal.Tref);
    for (let i = 0; i < 3; i++) eps[i]! -= eth;
  }
  if (p.strains) { const e0 = freeStrainAt(p.strains, m.cells.conn, k, e, N); for (let i = 0; i < 3; i++) eps[i]! -= e0; }
  const D = lawOf(p.crystal, 'axisym', e)?.D ?? isoD('axisym', p.E[e]!, p.nu[e]!);
  for (let i = 0; i < 4; i++) { let s = 0; for (let j = 0; j < 4; j++) s += D[4 * i + j]! * eps[j]!; out[i] = s; }
}

export async function solveElasticAxisym(p: ElasticProblem): Promise<Solution & { detail: { dof: number }; u: Float64Array }> {
  const timer = new StageTimer();
  const m = p.mesh, nn = nNodes(m), nc = nCells(m), k = NPC[m.cells.type];
  if (m.dim !== 2 || !m.axisym) throw new Error('elastic axisym: needs a 2D axisymmetric (r, z) mesh');
  if (m.cells.type !== 'tri3' && m.cells.type !== 'tri6') throw new Error(`elastic: an axisymmetric model needs a mesh of triangles (got ${m.cells.type})`);
  const mask = solidMask(p);
  const { dm, active } = timer.time('assemble', () => solidDofMap(m, mask));
  const pat = timer.time('assemble', () => dofPattern(m, dm));
  const K = new Float64Array(pat.nnz), F = new Float64Array(nn * 2);
  timer.time('assemble', () => {
    assembleSolid({
      mesh: m, model: 'axisym', mask, D: (e) => lawOf(p.crystal, 'axisym', e)?.D ?? isoD('axisym', p.E[e]!, p.nu[e]!), uDof: dm.map, pat, K, F,
      ...(p.body ? { body: p.body } : {}),
      ...(p.thermal ? { thermal: { eps: (e: number, dT: number) => { const v = p.thermal!.alpha[e]! * dT; return Float64Array.of(v, v, v, 0); }, T: p.thermal.T, Tref: p.thermal.Tref } } : {}),
      ...(p.strains ? { strains: p.strains } : {}),
    });
    solidLoads(m, 'axisym', p.bcs as SolidBc[], F, mask);
  });
  const frames: NodeFrames = new Map(), { fixed, value } = solidConstraints(m, 'axisym', p.bcs, frames), F0 = p.reactions ? F.slice() : null;
  if (frames.size) { turnMatrix(frames, pat, K, 2); turnVector(frames, 2, F, true); }
  requireSupports(m, mask, fixed, 'elastic', frames);
  const N = nn * 2, free = new Uint8Array(N);
  for (let v = 0; v < nn; v++) if (active[v]) for (let d = 0; d < 2; d++) free[2 * v + d] = fixed[2 * v + d] ? 0 : 1;
  const R = timer.time('assemble', () => restrict(pat, K, free));
  const b = new Float64Array(R.pat.n);
  for (let i = 0; i < N; i++) {
    if (!free[i]) continue;
    let s = F[i]!;
    for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const c = pat.colidx[z]!; if (!free[c]) s -= K[z]! * value[c]!; }
    b[R.map[i]!] = s;
  }
  // AMG-PCG (explicit or by the study setting): the planar elasticity preconditioner (smoothed aggregation; P2 cells
  // through the two-level P1 path) with the rigid-body modes in (r, z) as the near-nullspace (DevLog-066). Only the
  // z-translation is an exact zero-energy mode of the torsion-free axisymmetric operator; the r-translation and the
  // in-plane rotation carry hoop strain e_phiphi = u_r / r and are low-energy modes away from the axis, which is what
  // the coarse levels need to represent. Measured on tsv-stress-axisym (DevLog-066 s.4): fewer iterations than the
  // scalar AMG (constant vector only) at every level.
  const S = new SpdSolver(R.pat, p.solver ?? 'cholesky', undefined, { amg: (A) => elasticPreconditioner(m, R.inv, R.map, mask, A) });
  timer.time('factor', () => S.factor(R.val));
  const uf = timer.time('solve', () => S.solve(b));
  const u = new Float64Array(N);
  for (let i = 0; i < N; i++) u[i] = free[i] ? uf[R.map[i]!]! : active[i >> 1] ? value[i]! : 0;
  let reaction: Solution['scalars'] = {};
  if (F0) {
    const r = new Float64Array(N);
    for (let i = 0; i < N; i++) { if (free[i] || !active[i >> 1]) continue; let s = -F[i]!; for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) s += K[z]! * u[pat.colidx[z]!]!; r[i] = s; }
    turnVector(frames, 2, r);
    reaction = reactionScalars(p, r, F0);
  }
  turnVector(frames, 2, u);
  const t0 = performance.now();
  // nodal stresses: average of the element values at the element nodes
  // element values at the cell nodes are kept (FieldData.elementNodal: per-domain recovery and element-value integrals
  // in @amp/post, DevLog-059); NaN for masked cells
  const acc = new Float64Array(nn * 4), cnt = new Float64Array(nn), s = new Float64Array(4), ref = REF[m.cells.type]!;
  const el = new Float64Array(nc * k * 4).fill(NaN);
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    for (let a = 0; a < k; a++) {
      axisymCellStress(p, u, e, ref[a]!, s);
      const v = m.cells.conn[k * e + a]!;
      for (let j = 0; j < 4; j++) { acc[4 * v + j]! += s[j]!; el[4 * (k * e + a) + j] = s[j]!; }
      cnt[v]!++;
    }
  }
  for (let v = 0; v < nn; v++) if (cnt[v]) for (let j = 0; j < 4; j++) acc[4 * v + j]! /= cnt[v]!;
  const comp = (j: number) => Float64Array.from({ length: nn }, (_, v) => acc[4 * v + j]!);
  const mises = new Float64Array(nn), s1 = new Float64Array(nn), s2 = new Float64Array(nn), s3 = new Float64Array(nn);
  let mmax = 0, umax = 0;
  for (let v = 0; v < nn; v++) {
    axisymInvariants(acc, v, mises, s1, s2, s3);
    if (active[v]) { mmax = Math.max(mmax, mises[v]!); umax = Math.max(umax, Math.hypot(u[2 * v]!, u[2 * v + 1]!)); }
  }
  const nE = nc * k;
  const eComp = (j: number) => Float64Array.from({ length: nE }, (_, i) => el[4 * i + j]!);
  const eMises = new Float64Array(nE), eS1 = new Float64Array(nE), eS2 = new Float64Array(nE), eS3 = new Float64Array(nE);
  for (let i = 0; i < nE; i++) axisymInvariants(el, i, eMises, eS1, eS2, eS3);
  timer.add('post', performance.now() - t0);
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  // constitutive group per cell (FieldData.cellGroup: per-material recovery in @amp/post, DevLog-066)
  const cellGroup = constitutiveGroups(mask, p.E, p.nu, p.thermal?.alpha, p.strains, p.crystal?.of);
  const fields: Solution['fields'] = [
    { name: 'u', unit: 'm', space, components: 2, data: u },
    ...(['srr', 'szz', 'sphi', 'srz'] as const).map((nm, j) => ({ name: nm, unit: 'Pa', space, components: 1 as const, data: comp(j), elementNodal: eComp(j), cellGroup })),
    { name: 'mises', unit: 'Pa', space, components: 1, data: mises, elementNodal: eMises, cellGroup },
    { name: 's1', unit: 'Pa', space, components: 1, data: s1, elementNodal: eS1, cellGroup },
    { name: 's2', unit: 'Pa', space, components: 1, data: s2, elementNodal: eS2, cellGroup },
    { name: 's3', unit: 'Pa', space, components: 1, data: s3, elementNodal: eS3, cellGroup },
  ];
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { physics: 'elastic', model: 'axisym', bcs: p.bcs.map((x) => x.type), nn } }),
    fields, scalars: { mises_max: scalar(mmax, 'Pa'), u_max: scalar(umax, 'm'), ...reaction },
    stats: { dof: R.pat.n, nnz: R.pat.nnz, solver: S.kind, ...(S.kind === 'amg-pcg' ? { iterations: S.lastIterations, residual: S.lastResidual } : {}) },
    timer,
  });
  attachMesh(sol, m);
  withNotes(sol, p.notes);
  return Object.assign(sol, { detail: { dof: R.pat.n }, u });
}

/** von Mises and principal stresses (s1 >= s2 >= s3) of entry i of [srr, szz, sphi, srz] values. */
function axisymInvariants(acc: Float64Array, i: number, mises: Float64Array, s1: Float64Array, s2: Float64Array, s3: Float64Array): void {
  const rr = acc[4 * i]!, zz = acc[4 * i + 1]!, pp = acc[4 * i + 2]!, rz = acc[4 * i + 3]!;
  mises[i] = Math.sqrt(0.5 * ((rr - zz) ** 2 + (zz - pp) ** 2 + (pp - rr) ** 2) + 3 * rz * rz);
  const c = 0.5 * (rr + zz), h = Math.hypot(0.5 * (rr - zz), rz);
  const ps = [c + h, c - h, pp].sort((x, y) => y - x);
  s1[i] = ps[0]!; s2[i] = ps[1]!; s3[i] = ps[2]!;
}
