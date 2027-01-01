// SPDX-License-Identifier: GPL-3.0-or-later
// Axisymmetric magnetostatics (C4 type 'magnetostatics', dims '2d-axisym'): A = A_phi(r, z) phi_hat,
//   B_r = -dA/dz,  B_z = (1/r) d(r A)/dr = dA/dr + A/r,
// weak form (energy): int (1/mu) [dA/dz dw/dz + (dA/dr + A/r)(dw/dr + w/r)] r dr dz = int J_phi w r dr dz
// (the common 2 pi cancels). The A/r terms are evaluated at quadrature points only (r > 0 there); A = 0 on the axis
// (Dirichlet) and on magnetic-insulation boundaries (n x A = 0). Coils: homogenised J_phi = turns * I / area per coil
// domain. Far boundary: a large air domain (half disk R_b) with A = 0; the truncation shift of the central field of a
// current-loop system is -1.398 (R / R_b)^3 for the Helmholtz pair (dipole image, eval/expected/EM-04.json), so the
// gates use R_b >= 100 R (shift <= 1.4e-6). Inductance matrix from the flux linkage L_ij = int A_j J_i dV / (I_i I_j).
// Nodal B fields are averages of element values at the nodes (on the axis, A/r -> dA/dr).

import { requireHeld } from '../common/determined.ts';
import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { NPC, cellMask, facetNodes, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { cellPattern, restrict, pcgStats, SpdSolver, cellOrder, matVec } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable, shape, REF_DIM } from '../common/lagrange.ts';
import { elementSlots } from '@amp/core/la/sparse';
import { makeSolution, StageTimer, scalar } from '../common/solution.ts';
import { attachMesh } from '../common/solution.ts';
import { bcsOf, cellProps, optionalCellProp, physicsNode, q as qty } from '../common/ctx.ts';
import { MU0 } from '../electrostatics/index.ts';
import { refNodes } from '../elastic/index.ts';
import { FRESH } from '@amp/spec/fresh';
import { solveEddy, type EddyProblem } from './eddy.ts';

export interface Coil { id: string; select: string[]; turns: number; current: number }
export interface MagnetostaticsProblem {
  mesh: Mesh;                 // axisym (r, z) mesh, r = x >= 0
  muR: Float64Array;          // per cell
  mask?: Uint8Array;
  coils: Coil[];
  /** n x A = 0 boundaries (outer truncation); the axis r = 0 is always A = 0 */
  insulation: string[];
  /** solve each coil separately and return the inductance matrix (default: coils driven together) */
  inductance?: boolean;
  solver?: 'cholesky' | 'amg-pcg';
  spec?: unknown;
}

function assemble(m: Mesh, nu: Float64Array, mask: Uint8Array) {
  const k = NPC[m.cells.type], nc = nCells(m);
  const pat = cellPattern(m);
  const slots = elementSlots(pat, m.cells.conn, k) as Int32Array;
  const r = defaultRule(m.cells.type, 2 * cellOrder(m) + 2);
  const t = shapeTable(m.cells.type, r);
  const K = new Float64Array(pat.nnz);
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k), Ke = new Float64Array(k * k);
  const active = new Uint8Array(nNodes(m));
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    gatherX(m.nodes, 2, m.cells.conn, e, k, X);
    Ke.fill(0);
    for (let q = 0; q < r.n; q++) {
      const det = physGrad(t, q, X, 2, G);
      let rr = 0; for (let a = 0; a < k; a++) rr += t.N[q * k + a]! * X[2 * a]!;
      const w = det * r.wts[q]! * rr * nu[e]!;
      for (let a = 0; a < k; a++) {
        const ca = G[2 * a]! + t.N[q * k + a]! / rr, za = G[2 * a + 1]!;
        for (let b = 0; b < k; b++) Ke[k * a + b]! += (za * G[2 * b + 1]! + ca * (G[2 * b]! + t.N[q * k + b]! / rr)) * w;
      }
    }
    for (let a = 0; a < k; a++) { active[m.cells.conn[k * e + a]!] = 1; for (let b = 0; b < k; b++) K[slots[k * k * e + k * a + b]!]! += Ke[k * a + b]!; }
  }
  return { pat, K, active };
}

/** Load vector int J w r dr dz for J = 1 on the cells of `cm`, and the cross-section area of those cells. */
function unitLoad(m: Mesh, cm: Uint8Array): { F: Float64Array; area: number } {
  const k = NPC[m.cells.type], nc = nCells(m);
  const r = defaultRule(m.cells.type, 2 * cellOrder(m) + 1), t = shapeTable(m.cells.type, r);
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k), F = new Float64Array(nNodes(m));
  let area = 0;
  for (let e = 0; e < nc; e++) {
    if (!cm[e]) continue;
    gatherX(m.nodes, 2, m.cells.conn, e, k, X);
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, 2, G) * r.wts[q]!;
      let rr = 0; for (let a = 0; a < k; a++) rr += t.N[q * k + a]! * X[2 * a]!;
      area += w;
      for (let a = 0; a < k; a++) F[m.cells.conn[k * e + a]!]! += t.N[q * k + a]! * rr * w;
    }
  }
  return { ...FRESH, F, area };
}

const axisTolOf = (m: Mesh) => { let r = 0, lo = Infinity, hi = -Infinity; for (let i = 0; i < m.nodes.length / 2; i++) { r = Math.max(r, m.nodes[2 * i]!); lo = Math.min(lo, m.nodes[2 * i + 1]!); hi = Math.max(hi, m.nodes[2 * i + 1]!); } return 1e-12 * Math.max(r, hi - lo); };

/** Nodal B_r, B_z (averages of element values at the element nodes). */
export function nodalB(m: Mesh, A: Float64Array, mask: Uint8Array): { Br: Float64Array; Bz: Float64Array } {
  const k = NPC[m.cells.type], nc = nCells(m), nn = nNodes(m), rd = REF_DIM[m.cells.type]!;
  const Br = new Float64Array(nn), Bz = new Float64Array(nn), cnt = new Float64Array(nn);
  const rn = refNodes(m.cells.type);
  const axisTol = axisTolOf(m);
  const N = new Float64Array(k), dN = new Float64Array(k * rd), X = new Float64Array(2 * k), G = new Float64Array(2 * k);
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    gatherX(m.nodes, 2, m.cells.conn, e, k, X);
    for (let a = 0; a < k; a++) {
      shape(m.cells.type, rn[a]!, N, dN);
      physGrad({ type: m.cells.type, nn: k, rd, rule: { dim: 2, n: 1, pts: Float64Array.from(rn[a]!), wts: Float64Array.of(1) }, N, dN }, 0, X, 2, G);
      let dAr = 0, dAz = 0;
      for (let b = 0; b < k; b++) { const v = A[m.cells.conn[k * e + b]!]!; dAr += G[2 * b]! * v; dAz += G[2 * b + 1]! * v; }
      const node = m.cells.conn[k * e + a]!, rr = X[2 * a]!;
      const aOverR = Math.abs(rr) > axisTol ? A[node]! / rr : dAr;   // on the axis A ~ c r: A / r -> dA/dr
      Br[node]! += -dAz; Bz[node]! += dAr + aOverR; cnt[node]!++;
    }
  }
  for (let v = 0; v < nn; v++) if (cnt[v]) { Br[v]! /= cnt[v]!; Bz[v]! /= cnt[v]!; }
  return { Br, Bz };
}

export async function solveMagnetostatics(p: MagnetostaticsProblem): Promise<Solution & { A: Float64Array; L?: Float64Array }> {
  const timer = new StageTimer();
  const m = p.mesh, n = nNodes(m);
  if (!m.axisym) throw new Error('magnetostatics: this solver takes axisymmetric (r, z) meshes; planar models have one of their own');
  const mask = p.mask ?? Uint8Array.from(p.muR, (v) => (Number.isFinite(v) ? 1 : 0));
  const nu = Float64Array.from(p.muR, (v, c) => (mask[c] ? 1 / (MU0 * v) : 0));
  const S0 = timer.time('assemble', () => assemble(m, nu, mask));
  const loads = timer.time('assemble', () => p.coils.map((c) => { const u = unitLoad(m, cellMask(m, c.select)); return { ...u, J: (c.turns * c.current) / u.area }; }));
  const fixed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (!S0.active[i]) fixed[i] = 1;
  // axis nodes: r == 0 exactly (geometry places the axis at r = 0)
  let rMax = 0, zSpan = 0, zLo = Infinity, zHi = -Infinity;
  for (let i = 0; i < n; i++) { rMax = Math.max(rMax, m.nodes[2 * i]!); zLo = Math.min(zLo, m.nodes[2 * i + 1]!); zHi = Math.max(zHi, m.nodes[2 * i + 1]!); }
  zSpan = zHi - zLo;
  const axisTol = 1e-12 * Math.max(rMax, zSpan);   // relative to the bounding box (audit M4)
  for (let i = 0; i < n; i++) if (Math.abs(m.nodes[2 * i]!) <= axisTol) fixed[i] = 1;
  for (const v of facetNodes(m, facetsOn(m, p.insulation))) fixed[v] = 1;
  requireHeld(m, mask, fixed, (place) => `magnetostatics: nothing fixes the vector potential${place}: it neither reaches the axis nor has a magnetic-insulation boundary`);
  const free = Uint8Array.from(fixed, (f) => (f ? 0 : 1));
  const R = timer.time('assemble', () => restrict(S0.pat, S0.K, free));
  const S = new SpdSolver(R.pat, p.solver ?? 'cholesky');
  timer.time('factor', () => S.factor(R.val));
  const solveF = (F: Float64Array) => {
    const b = new Float64Array(R.pat.n);
    for (let i = 0; i < n; i++) if (free[i]) b[R.map[i]!] = F[i]!;
    const x = timer.time('solve', () => S.solve(b));
    const A = new Float64Array(n);
    for (let i = 0; i < n; i++) if (free[i]) A[i] = x[R.map[i]!]!;
    return A;
  };
  const Ftot = new Float64Array(n);
  for (const l of loads) for (let i = 0; i < n; i++) Ftot[i]! += l.J * l.F[i]!;
  const A = solveF(Ftot);
  const scalars: Solution['scalars'] = {};
  let L: Float64Array | undefined;
  const t0 = performance.now();
  // total energy W = 0.5 int A J dV (2 pi r measure): 2 pi * 0.5 * A . Ftot
  let AF = 0; for (let i = 0; i < n; i++) AF += A[i]! * Ftot[i]!;
  scalars.W_m = scalar(Math.PI * AF, 'J');
  if (p.inductance) {
    const nc = p.coils.length;
    // per ampere: a coil whose current is zero gets one ampere here
    const amp = p.coils.map((c) => c.current || 1), Js = loads.map((l, i) => (p.coils[i]!.turns * amp[i]!) / l.area);
    const As = loads.map((l, i) => solveF(l.F.map((v) => v * Js[i]!)));
    L = new Float64Array(nc * nc);
    for (let i = 0; i < nc; i++) for (let j = 0; j < nc; j++) {
      // flux linkage of coil i from coil j: int A_j J_i dV, J_i = turns I / area (per unit current: divide by I_i I_j)
      let s = 0; for (let q = 0; q < n; q++) s += As[j]![q]! * loads[i]!.F[q]! * Js[i]!;
      L[i * nc + j] = (2 * Math.PI * s) / (amp[i]! * amp[j]!);
      scalars[`L_${p.coils[i]!.id}_${p.coils[j]!.id}`] = scalar(L[i * nc + j]!, 'H');
    }
  }
  const { Br, Bz } = nodalB(m, A, mask);
  const normB = Float64Array.from(Br, (v, i) => Math.hypot(v, Bz[i]!));
  timer.add('post', performance.now() - t0);
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { physics: 'magnetostatics', coils: p.coils, n } }),
    fields: [
      { name: 'A_phi', unit: 'Wb/m', space, components: 1, data: A },
      { name: 'Br', unit: 'T', space, components: 1, data: Br },
      { name: 'Bz', unit: 'T', space, components: 1, data: Bz },
      { name: 'normB', unit: 'T', space, components: 1, data: normB },
    ],
    scalars, stats: { dof: R.pat.n, nnz: R.pat.nnz, solver: S.kind, ...pcgStats(S) }, timer,
  });
  attachMesh(sol, m);
  void matVec;
  return Object.assign(sol, { A, ...(L ? { L } : {}) });
}

export function magnetostaticsProblemFromContext(ctx: RunContext): MagnetostaticsProblem {
  const spec = ctx.spec as Spec;
  const { mask, values } = cellProps(ctx, ['mu_r']);
  const coils: Coil[] = [], insulation: string[] = [];
  for (const b of bcsOf(spec, ctx.physicsId)) {
    const s = b.settings ?? {};
    if (b.type === 'coil-current') {
      const turns = s.turns as number;
      if (!(Number.isInteger(turns) && turns >= 1)) throw new Error(`${b.id}: turns must be a positive integer`);
      coils.push({ id: b.id, select: b.select, turns, current: qty(spec, s.current, `${b.id}.current`) });
    } else if (b.type === 'magnetic-insulation') insulation.push(...b.select);
    else throw new Error(`magnetostatics: unsupported condition '${b.type}'`);
  }
  const ph = physicsNode(spec, ctx.physicsId) as { settings?: { inductance?: boolean } };
  return { mesh: ctx.mesh, muR: values.mu_r!, mask, coils, insulation, inductance: !!ph.settings?.inductance, spec };
}

type Settings = { inductance?: boolean; netCurrent?: boolean };
const NEW_BCS = new Set(['return-conductor', 'external-field', 'superconducting-film', 'force-calculation', 'magnet']);

/** True when the axisymmetric stationary solver above is enough: strands only, no superconductor. */
function plainCoils(ctx: RunContext): boolean {
  const spec = ctx.spec as Spec, ph = physicsNode(spec, ctx.physicsId) as { settings?: Settings };
  if (!ctx.mesh.axisym || ctx.study.type === 'frequency' || ph.settings?.netCurrent) return false;
  if (bcsOf(spec, ctx.physicsId).some((b) => NEW_BCS.has(b.type) || b.settings?.netCurrent)) return false;
  return !optionalCellProp(ctx, 'london_depth', new Uint8Array(ctx.mesh.cells.domain.length).fill(1)).some((v) => v > 0);
}

/** Problem of the general solver (eddy.ts): planar, frequency study, solid turns, superconductors. */
export function eddyProblemFromContext(ctx: RunContext): EddyProblem & { notes: string[] } {
  const spec = ctx.spec as Spec, notes: string[] = [];
  const { mask, values } = cellProps(ctx, ['mu_r']);
  const set = (physicsNode(spec, ctx.physicsId) as { settings?: Settings }).settings ?? {};
  let freqs: number[] | null = null;
  if (ctx.study.type === 'frequency') {
    const s = (ctx.study.settings ?? {}) as { values?: unknown[]; wavelengths?: unknown[] };
    if (!s.values?.length) throw new Error(`magnetostatics: study '${ctx.study.id}' needs frequencies (settings.values)`);
    freqs = s.values.map((v, i) => qty(spec, v, `${ctx.study.id}.values[${i}]`));
  }
  const sigma = optionalCellProp(ctx, 'sigma', mask), lambda = optionalCellProp(ctx, 'london_depth', mask);
  // a library conductivity of a superconductor is that of the normal state: only a value stated in the model counts
  for (const mat of spec.materials ?? []) {
    const rec = ctx.materials[mat.id] ?? {};
    if (rec.london_depth !== undefined && rec.sigma !== undefined && !('sigma' in ((mat as { override?: object }).override ?? {}))) {
      const on = cellMask(ctx.mesh, mat.select); for (let e = 0; e < on.length; e++) if (on[e]) sigma[e] = NaN;
      notes.push(`material '${mat.id}': the library conductivity is that of the normal state and is not used next to the penetration depth; override sigma to add a normal current`);
    }
  }
  if (freqs) {
    const without = (spec.materials ?? []).filter((mat) => { const on = cellMask(ctx.mesh, mat.select); return on.some((v, e) => v === 1 && mask[e] === 1) && !on.some((v, e) => v === 1 && (sigma[e]! > 0 || lambda[e]! > 0)); }).map((mat) => mat.id);
    // a metal without a value comes first; air is expected here
    const isAir = (id: string): boolean => /^(air|vacuum)/i.test(String(spec.materials!.find((q) => q.id === id)?.ref ?? '').split('/').pop() || id);
    const solid = without.filter((id) => !isAir(id)), air = without.filter(isAir);
    if (solid.length) notes.push(`no conductivity, taken as insulating: ${solid.join(', ')}${air.length ? `; also ${air.join(', ')}` : ''}. State sigma for each metal among them`);
    else if (air.length) notes.push(`taken as insulating: ${air.join(', ')}`);
  }
  const p: EddyProblem = { mesh: ctx.mesh, muR: values.mu_r!, mask, sigma, lambda, coils: [], films: [], returns: [], insulation: [], external: [], freqs, inductance: !!set.inductance, spec, ...(ctx.signal ? { signal: ctx.signal } : {}), progress: (...a) => ctx.progress?.(...a) };
  for (const b of bcsOf(spec, ctx.physicsId)) {
    const s = b.settings ?? {}, opt = (k: string): number => (s[k] === undefined ? 0 : qty(spec, s[k], `${b.id}.${k}`));
    switch (b.type) {
      case 'coil-current': {
        const turns = s.turns as number;
        if (!(Number.isInteger(turns) && turns >= 1)) throw new Error(`${b.id}: turns must be a positive integer`);
        const solid = (s.netCurrent ?? set.netCurrent) as boolean | undefined;
        if (freqs && solid === undefined) { const on = cellMask(ctx.mesh, b.select); if (on.some((v, e) => v === 1 && sigma[e]! > 0)) throw new Error(`${b.id}: this coil has a conductivity. State netCurrent: true for solid turns with skin and proximity effect (one domain per turn), or netCurrent: false for fine strands with uniform current`); }
        p.coils.push({ id: b.id, select: b.select, turns, current: qty(spec, s.current, `${b.id}.current`), solid: !!solid });
        break;
      }
      case 'magnetic-insulation': p.insulation.push(...b.select); break;
      case 'return-conductor': p.returns.push({ id: b.id, select: b.select }); break;
      case 'external-field':
        if (s.Bx === undefined && s.By === undefined && s.Bz === undefined) throw new Error(`${b.id}: external-field has no component; state ${ctx.mesh.axisym ? 'Bz' : 'Bx or By'}`);
        p.external.push({ select: b.select, Bx: opt('Bx'), By: opt('By'), Bz: opt('Bz') }); break;
      case 'superconducting-film': p.films.push({ id: b.id, select: b.select, lambda: opt('london_depth'), thickness: opt('thickness'), ...(s.current !== undefined ? { current: opt('current') } : {}) }); break;
      case 'magnet': {
        const dir = s.direction as number[] | undefined, l = dir ? Math.hypot(...dir) : 1, d = dir ?? [0, 1];
        const on = cellMask(ctx.mesh, b.select), own = optionalCellProp(ctx, 'remanence', on).filter((v, e) => on[e] === 1);
        const Br = s.remanence !== undefined ? opt('remanence') : own[0]!;
        if (!own.every((v) => v === own[0]) && s.remanence === undefined && !own.every((v) => Number.isNaN(v))) throw new Error(`${b.id}: the selected domains have materials of different remanence; give each its own magnet condition`);
        if (!Number.isFinite(Br)) throw new Error(`${b.id}: the remanence is not known. State it in the condition, or give the material the property remanence`);
        (p.magnets ??= []).push({ id: b.id, select: b.select, Br: [Br * d[0]! / l, Br * d[1]! / l] }); break;
      }
      case 'force-calculation': (p.forces ??= []).push({ id: b.id, select: b.select }); break;
      default: throw new Error(`magnetostatics: unsupported condition '${b.type}'`);
    }
  }
  if (freqs && p.forces) throw new Error(`${p.forces[0]!.id}: a force is available in a stationary study only; in a frequency study it changes within each period. Use a stationary study, or remove the condition`);
  return { ...p, notes };
}

export const magnetostaticsModule: PhysicsModule = {
  type: 'magnetostatics',
  dims: ['2d', '2d-axisym'],
  readiness(spec, physicsId) {
    const reasons: string[] = [];
    try {
      const ph = physicsNode(spec as Spec, physicsId);
      const ok = new Set(['coil-current', 'magnetic-insulation', ...NEW_BCS]);
      for (const b of ph.bcs ?? []) if (!ok.has(b.type)) reasons.push(`unsupported condition '${b.type}'`);
      if ((spec as Spec).geometry.dim !== 2) reasons.push('magnetostatics solves planar and axisymmetric models only');
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) {
    if (plainCoils(ctx)) return solveMagnetostatics(magnetostaticsProblemFromContext(ctx));
    const { notes, ...p } = eddyProblemFromContext(ctx), sol = await solveEddy(p);
    if (notes.length) sol.notes = [...notes, ...(sol.notes ?? [])];
    return sol;
  },
};
