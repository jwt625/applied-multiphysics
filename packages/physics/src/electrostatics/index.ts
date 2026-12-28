// SPDX-License-Identifier: GPL-3.0-or-later
// Electrostatics (C4 type 'electrostatics'), 2D (per unit length), 2D axisymmetric (full 3D body of revolution) and 3D:
//   -div(eps0 eps_r grad V) = rho_v,  V fixed on potential / ground boundaries, zero normal D elsewhere (natural).
// Terminals: boundaries of conductors; the Maxwell capacitance matrix C_ij = int eps grad V_i . grad V_j dV with
// V_i = 1 on terminal i and 0 on the others and on ground (energy form, symmetric by construction); dV = 2 pi r dr dz
// in axisymmetry, per unit length in 2D (F/m); F in axisymmetry and 3D. For a 2D two-conductor line, C'_0 (all eps_r = 1) gives the TEM
// L' = mu0 eps0 / C'_0 and Z0 = sqrt(L' / C').
// Anisotropic permittivity (2D planar; DevLog-036 R3): uniaxial eps_r.perp / eps_r.par with a crystal orientation,
// in-plane tensor per cell (aniso.ts); C_ij = int grad V_i . eps grad V_j dA. Without anisotropic materials the
// scalar path is unchanged.

import { requireHeld } from '../common/determined.ts';
import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { facetNodes, facetsOn, nCells, nNodes, cellMask } from '../common/mesh.ts';
import { assembleCells, matVec, restrict, pcgStats, SpdSolver, cellOrder } from '../common/scalar.ts';
import { makeSolution, StageTimer, scalar } from '../common/solution.ts';
import { attachMesh } from '../common/solution.ts';
import { bcsOf, cellProps, physicsNode } from '../common/ctx.ts';
import { compileField, spaceOf } from '../common/field.ts';
import { fieldForce, forceAxes, forceUnit, layerAround, type ForceBody } from '../common/force.ts';
import { assembleTensor2D, cellPermittivity } from './aniso.ts';

/** Vacuum permittivity, F/m (CODATA 2018). */
export const EPS0 = 8.8541878128e-12;
/** Vacuum permeability, H/m (CODATA 2018). */
export const MU0 = 1.25663706212e-6;

export interface ElectrostaticsProblem {
  mesh: Mesh;
  epsR: Float64Array;           // per cell (NaN = not in the domain)
  /** relative in-plane tensor per cell [xx, xy, yy] (2D planar); when given it replaces epsR in the assembly */
  epsTensor?: Float64Array;
  mask?: Uint8Array;
  /** terminal boundary selections, in matrix order */
  terminals: Array<{ id: string; select: string[] }>;
  ground?: string[];
  /** fixed potentials (in addition to terminals / ground) */
  potentials?: Array<{ select: string[]; V: number | ((x: ArrayLike<number>) => number) }>;
  /** also compute the vacuum capacitance (2D TEM lines: L', Z0) */
  vacuum?: boolean;
  /** bodies whose force is wanted: at 1 V on each terminal in turn, and at the applied potentials */
  forces?: ForceBody[];
  solver?: 'cholesky' | 'amg-pcg';
  spec?: unknown;
  progress?: RunContext['progress'];
}

/**
 * Values inside the bodies left out of the solve (metal whose walls are the electrode). Nodes there are not solved. A
 * body whose whole wall towards the solved region is electrode at one potential has that potential inside; in any
 * other body the potential is not known: NaN, so that a plot has a gap and a reading is empty instead of 0 V.
 * Returns the solution vector itself when nothing is left out.
 */
function conductorPotentials(m: Mesh, mask: Uint8Array, active: ArrayLike<number | boolean>, electrodes: Int32Array[]): (V: Float64Array) => Float64Array {
  const n = nNodes(m), conn = m.cells.conn, k = conn.length / mask.length;
  // bodies: nodes that no solved cell has, joined through the cells
  const root = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => { while (root[i] !== i) { root[i] = root[root[i]!]!; i = root[i]!; } return i; };
  const cells: number[] = [];
  for (let c = 0; c < mask.length; c++) {
    if (mask[c]) continue;
    let first = -1;
    for (let a = k * c; a < k * c + k; a++) { const v = conn[a]!; if (active[v]) continue; if (first < 0) { first = v; cells.push(c); } else root[find(v)] = find(first); }
  }
  if (!cells.length) return (V) => V;
  const isElectrode = new Uint8Array(n);
  for (const e of electrodes) for (const v of e) isElectrode[v] = 1;
  return (V) => {
    // potential per body: NaN once two wall nodes differ or one is not an electrode
    const at = new Map<number, number>(), out = V.slice();
    for (const c of cells) {
      let b = -1;
      for (let a = k * c; a < k * c + k; a++) if (!active[conn[a]!]) { b = find(conn[a]!); break; }
      for (let a = k * c; a < k * c + k; a++) {
        const v = conn[a]!;
        if (!active[v]) continue;
        const u = isElectrode[v] ? V[v]! : NaN, w = at.get(b);
        at.set(b, w === undefined || w === u ? u : NaN);
      }
    }
    for (const c of cells) for (let a = k * c; a < k * c + k; a++) { const v = conn[a]!; if (!active[v]) out[v] = at.get(find(v)) ?? NaN; }
    return out;
  };
}

export async function solveElectrostatics(p: ElectrostaticsProblem): Promise<Solution & { C: Float64Array; C0?: Float64Array }> {
  const timer = new StageTimer();
  const m = p.mesh, n = nNodes(m), axi = !!m.axisym;
  const T = p.epsTensor;
  if (T && (axi || m.dim !== 2)) throw new Error('electrostatics: a permittivity tensor is supported in 2D (planar) only');
  const mask = p.mask ?? (T ? Uint8Array.from({ length: T.length / 3 }, (_, c) => (Number.isFinite(T[3 * c]!) ? 1 : 0)) : Uint8Array.from(p.epsR, (v) => (Number.isFinite(v) ? 1 : 0)));
  const A = T
    ? timer.time('assemble', () => assembleTensor2D(m, Float64Array.from(T, (v, i) => (mask[(i / 3) | 0] ? EPS0 * v : 0)), mask))
    : timer.time('assemble', () => assembleCells(m, { k: Float64Array.from(p.epsR, (v, c) => (mask[c] ? EPS0 * v : 0)), mask, weight: axi ? 'r' : 'none' }));
  const fac = axi ? 2 * Math.PI : 1;
  const termNodes = p.terminals.map((t) => facetNodes(m, facetsOn(m, t.select)));
  const fixed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (!A.active[i]) fixed[i] = 1;
  const ground = p.ground?.length ? facetNodes(m, facetsOn(m, p.ground)) : new Int32Array(0);
  for (const v of ground) fixed[v] = 1;
  for (const t of termNodes) for (const v of t) fixed[v] = 1;
  const pots = (p.potentials ?? []).map((x) => ({ nodes: facetNodes(m, facetsOn(m, x.select)), V: x.V }));
  for (const x of pots) for (const v of x.nodes) fixed[v] = 1;
  if (p.terminals.length === 1 && !ground.length && !pots.length) throw new Error(`electrostatics: terminal '${p.terminals[0]!.id}' is the only electrode, so there is no field and no capacitance to report. Add a ground, a potential or a second terminal`);
  requireHeld(m, mask, fixed, (place) => `electrostatics: nothing fixes the potential${place}: no ground, potential or terminal touches it. Add one, or leave that body out of the selection`);
  const free = Uint8Array.from(fixed, (f) => (f ? 0 : 1));
  const R = timer.time('assemble', () => restrict(A.pat, A.K!, free));
  const S = new SpdSolver(R.pat, p.solver ?? 'cholesky');
  timer.time('factor', () => S.factor(R.val));
  const nt = p.terminals.length;
  const solveFor = (K: Float64Array, Sv: SpdSolver, term: number): Float64Array => {
    const uc = new Float64Array(n);
    if (term >= 0) for (const v of termNodes[term]!) uc[v] = 1;
    else for (const x of pots) for (const v of x.nodes) uc[v] = typeof x.V === 'number' ? x.V : x.V(m.nodes.subarray(m.dim * v, m.dim * v + m.dim));
    const b = new Float64Array(R.pat.n);
    for (let i = 0; i < n; i++) {
      if (!free[i]) continue;
      let s = 0;
      for (let z = A.pat.rowptr[i]!; z < A.pat.rowptr[i + 1]!; z++) { const c = A.pat.colidx[z]!; if (fixed[c]) s -= K[z]! * uc[c]!; }
      b[R.map[i]!] = s;
    }
    const x = timer.time('solve', () => Sv.solve(b));
    const u = uc.slice();
    for (let i = 0; i < n; i++) if (free[i]) u[i] = x[R.map[i]!]!;
    return u;
  };
  // terminal solves (other terminals, ground and potential boundaries at 0), then the applied-potential case (audit M1)
  const nV = nt + (pots.length ? 1 : 0);
  const Vs = Array.from({ length: nV }, (_, i) => { p.progress?.('solve', i / nV, `voltage ${i + 1} of ${nV}`, { of: nV }); return solveFor(A.K!, S, i < nt ? i : -1); });
  const capMatrix = (K: Float64Array, V: Float64Array[]) => {
    const C = new Float64Array(nt * nt), KV = new Float64Array(n);
    for (let j = 0; j < nt; j++) {
      matVec(A.pat, K, V[j]!, KV);
      for (let i = 0; i < nt; i++) { let s = 0; for (let q = 0; q < n; q++) s += V[i]![q]! * KV[q]!; C[i * nt + j] = fac * s; }
    }
    return C;
  };
  const t0 = performance.now();
  const C = capMatrix(A.K!, Vs);
  timer.add('post', performance.now() - t0);
  let C0: Float64Array | undefined;
  const scalars: Solution['scalars'] = {};
  // capacitance of a body: F (axisymmetric, 3D); per unit length: F/m (2D planar)
  const unit = axi || m.dim === 3 ? 'F' : 'F/m';
  for (let i = 0; i < nt; i++) for (let j = 0; j < nt; j++) scalars[`C_${p.terminals[i]!.id}_${p.terminals[j]!.id}`] = scalar(C[i * nt + j]!, unit);
  // forces, before the potentials inside the conductors are filled in for display
  const forceNotes: string[] = [];
  if (p.forces?.length) {
    const d = m.dim, pair = (e: number, Gu: ArrayLike<number>, _u: number, _r: number, out: Float64Array): void => {
      for (let i = 0; i < d; i++) { out[i] = -Gu[i]!; if (!T) out[d + i] = EPS0 * p.epsR[e]! * out[i]!; }
      if (T) { out[2] = EPS0 * (T[3 * e]! * out[0]! + T[3 * e + 1]! * out[1]!); out[3] = EPS0 * (T[3 * e + 1]! * out[0]! + T[3 * e + 2]! * out[1]!); }
    };
    for (const b of p.forces) {
      const L = layerAround(m, mask, b, () => null, (e) => (T ? (T[3 * e]! + T[3 * e + 2]!) / 2 : p.epsR[e]!)), ax = forceAxes(m);
      forceNotes.push(...L.notes);
      Vs.forEach((V, i) => fieldForce(m, L, V, pair).forEach((v, c) => { if (Number.isFinite(v)) scalars[`F_${b.id}_${ax[c]}${i < nt ? `_${p.terminals[i]!.id}` : ''}`] = scalar(v, forceUnit(m)); }));
    }
    if (nt) forceNotes.push('forces named after a terminal are those at 1 V on it, with 0 V on the other electrodes; they grow with the square of the voltage');
  }
  let S0used: SpdSolver | undefined;
  if (p.vacuum) {
    const A0 = timer.time('assemble', () => assembleCells(m, { k: Float64Array.from(mask, (v) => (v ? EPS0 : 0)), mask, weight: axi ? 'r' : 'none' }));
    const R0 = restrict(A0.pat, A0.K!, free);
    const S0 = new SpdSolver(R0.pat, p.solver ?? 'cholesky');
    S0used = S0;
    timer.time('factor', () => S0.factor(R0.val));
    const V0 = Array.from({ length: nt }, (_, i) => solveFor(A0.K!, S0, i));
    C0 = capMatrix(A0.K!, V0);
    if (!axi && nt === 1) {
      const Lp = (MU0 * EPS0) / C0[0]!;
      scalars["C_per_m"] = scalar(C[0]!, 'F/m');
      scalars["L_per_m"] = scalar(Lp, 'H/m');
      scalars["Z0"] = scalar(Math.sqrt(Lp / C[0]!), 'Ohm');
    }
  }
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  // the matrices above are done with the zero fill; what is shown gets the potential of the conductor, or none
  const shown = conductorPotentials(m, mask, A.active, Array.from(termNodes).concat(ground.length ? [ground] : [], pots.map((x) => x.nodes)));
  const fields: Solution['fields'] = Vs.map((V, i) => ({ name: i < nt ? 'V' : 'V_applied', unit: 'V', space, components: 1 as const, data: shown(V), ...(i < nt ? { step: i } : {}) }));
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { physics: 'electrostatics', terminals: p.terminals.map((t) => t.id), n } }),
    fields, ...(nt > 1 ? { steps: { kind: 'param' as const, values: Float64Array.from({ length: nt }, (_, i) => i), unit: '1' } } : {}),
    scalars, stats: { dof: R.pat.n, nnz: R.pat.nnz, solver: S.kind, ...pcgStats(S, ...(S0used ? [S0used] : [])) }, timer,
  });
  attachMesh(sol, m);
  const notes = [...forceNotes, ...(scalars.L_per_m ? ['electrostatics: L_per_m and Z0 follow from the capacitance without dielectric, so the magnetic field inside the conductors is left out (current on the surface, as at high frequency). The inductance of thick conductors at low frequency is larger; the magnetic solver includes that part'] : [])];
  if (notes.length) (sol as Solution & { notes?: string[] }).notes = notes;
  return Object.assign(sol, { C, ...(C0 ? { C0 } : {}) });
}

/** Sources and lumped elements of a terminal are read by the piezoelectric coupling only; here each terminal gets one volt in turn. */
const hasDrive = (b: { settings?: unknown }): boolean => Object.keys((b.settings ?? {}) as object).length > 0;
const DRIVE_TEXT = (id: string): string => `terminal '${id}': a source or a lumped element is read only for an electrode of a piezoelectric body; this study puts 1 V on each terminal in turn. Remove the settings, or give the boundary a potential`;

export function electrostaticsProblemFromContext(ctx: RunContext): ElectrostaticsProblem {
  const spec = ctx.spec as Spec;
  const an = cellPermittivity(ctx);
  const { mask, values } = an ? { mask: an.mask, values: { eps_r: an.epsR } } : cellProps(ctx, ['eps_r']);
  const forces: ForceBody[] = [], terminals: ElectrostaticsProblem['terminals'] = [], ground: string[] = [], potentials: NonNullable<ElectrostaticsProblem['potentials']> = [];
  let rho = false;
  for (const b of bcsOf(spec, ctx.physicsId)) {
    if (b.type === 'terminal') { if (hasDrive(b)) throw new Error(DRIVE_TEXT(b.id)); terminals.push({ id: b.id, select: b.select }); }
    else if (b.type === 'ground') ground.push(...b.select);
    else if (b.type === 'potential') { const f = compileField(spec, (b.settings ?? {}).V, spaceOf(ctx.mesh), `${b.id}.V`, 'space'); potentials.push({ select: b.select, V: typeof f === 'number' ? f : (x) => f(x, 0) }); }
    else if (b.type === 'zero-charge') continue;
    else if (b.type === 'force-calculation') forces.push({ id: b.id, select: b.select });
    else if (b.type === 'space-charge') rho = true;
    else throw new Error(`electrostatics: unsupported condition '${b.type}'`);
  }
  if (rho) throw new Error('electrostatics: space charge is not implemented in wave 1');
  void cellMask;
  return { mesh: ctx.mesh, epsR: values.eps_r!, ...(an ? { epsTensor: an.tensor! } : {}), mask, terminals, ground, potentials, ...(forces.length ? { forces } : {}), vacuum: ctx.mesh.dim === 2 && !ctx.mesh.axisym && terminals.length === 1, spec, progress: (...a) => ctx.progress?.(...a) };
}

export const electrostaticsModule: PhysicsModule = {
  type: 'electrostatics',
  dims: ['2d', '2d-axisym', '3d'],
  readiness(spec, physicsId) {
    const reasons: string[] = [];
    try {
      const ph = physicsNode(spec as Spec, physicsId);
      const ok = new Set(['terminal', 'ground', 'potential', 'zero-charge', 'force-calculation']);
      for (const b of ph.bcs ?? []) if (!ok.has(b.type)) reasons.push(`unsupported condition '${b.type}'`);
      for (const b of ph.bcs ?? []) if (b.type === 'terminal' && hasDrive(b)) reasons.push(DRIVE_TEXT(b.id));
      if (!(ph.bcs ?? []).some((b) => b.type === 'terminal' || b.type === 'potential')) reasons.push('no terminal or potential condition');
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) { return solveElectrostatics(electrostaticsProblemFromContext(ctx)); },
};

void nCells;
