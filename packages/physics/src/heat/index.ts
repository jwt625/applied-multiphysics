// SPDX-License-Identifier: GPL-3.0-or-later
// Heat transfer in solids (C4 type 'heat'): rho cp dT/dt - div(k grad T) = Q on 2D (per unit depth), 2D axisymmetric
// (weight r) and 3D meshes (tri3/tri6, tet4/tet10, hex8). Boundary conditions: fixed temperature, inward heat flux q,
// convection q = h (T_ext - T), surface radiation q = eps sigma (T_amb^4 - T^4) (Newton linearisation, tangent
// 4 eps sigma T^3), insulation (natural). Every BC value and the source may be a field of (x, t) (common/field.ts;
// h may depend on space only). Steady (Newton when radiation is present) or transient: bdf1, bdf2 (BDF1 first
// step) or crank-nicolson (linear problems), consistent mass. Material values come from the spec / caller.
// Optional (DevLog-074): conductivity per direction and against temperature, flow with a given velocity and its inlet
// (general.ts), heat exchange per volume, growing time steps and the time to reach a level (steps.ts), energy balance.
// A heat capacity against temperature is stepped through the stored heat (storage.ts); a time study can start from the
// solution of a stationary study.
// A problem that uses none of them runs exactly the additions it ran before.

import { requireHeld } from '../common/determined.ts';
import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { NPC, facetNodes, facetsOn, nCells, nNodes, cellMask } from '../common/mesh.ts';
import { assembleCells, assembleFacets, cellOrder, facetSlots, restrict, SpdSolver, withStudySolver, type Csr, facetTable } from '../common/scalar.ts';
import { gatherX, facetJac } from '../common/lagrange.ts';
import { makeSolution, StageTimer, checkAbort, scalar, TELL_MS } from '../common/solution.ts';
import { attachMesh } from '../common/solution.ts';
import { CHANGE_T, LOAD_RESIDUAL, recorder, track } from '../common/convergence.ts';
import { bcsOf, cellProps, q as qty, physicsNode } from '../common/ctx.ts';
import { compileField, dependsOnTime, evalField, spaceOf, type FieldFn, type FieldValue } from '../common/field.ts';
import { assembleInlet, assembleKernel, checkFlow, facetKey, KernelSolver, type ConductivityLaw, type FlowSides, type HeatFlow, type Kernel, type StepReport } from './general.ts';
import { Storage, type Capacity } from './storage.ts';
import { bdf2 as bdf2Coefficients, growingSteps, LOAD_LIMIT, loadError, timeAtLevel } from './steps.ts';
import { heatExtras, heatReasons, type HeatExtrasContext } from './spec.ts';
import { harmonicReasons, solveHarmonic, type Sine } from './harmonic.ts';
import { solvedStudy, startReason } from '../studies.ts';
import { FRESH } from '@amp/spec/fresh';

/** Stefan-Boltzmann constant, W m^-2 K^-4 (CODATA 2018, exact in the 2019 SI: 2 pi^5 k^4 / (15 h^3 c^2)). */
export const SIGMA_SB = 5.670374419e-8;

export type Fn = (x: ArrayLike<number>, t: number) => number;
export type HeatBc =
  | { type: 'temperature'; select: string[]; T: FieldValue; /** sinusoidal part, frequency study only (harmonic.ts) */ sine?: Sine; /** balance: name of this condition in P_fixed_<id> */ id?: string }
  | { type: 'heat-flux'; select: string[]; q: FieldValue; sine?: Sine }
  | { type: 'convection'; select: string[]; h: FieldValue; T_ext: FieldValue; /** of T_ext */ sine?: Sine }
  | { type: 'radiation'; select: string[]; emissivity: number; T_amb: FieldValue }
  /** the flow enters here with temperature T; heat conducted back is carried in again (Danckwerts) */
  | { type: 'inlet'; select: string[]; T: FieldValue }
  | { type: 'insulation'; select: string[] };

export type TimeMethod = 'bdf1' | 'bdf2' | 'crank-nicolson';

export interface HeatProblem {
  mesh: Mesh;
  /** per-cell conductivity (W/(m K)); cells with NaN or outside `mask` are inactive */
  k: Float64Array;
  /** per-cell rho * cp (J/(m^3 K)), transient only */
  rhoCp?: Float64Array;
  /** volume source per cell (W/m^3) */
  Q?: Float64Array;
  /** volume sources as fields of (x, t) on cell sets (they add where they overlap) */
  sources?: Array<{ mask: Uint8Array; Q: FieldValue; sine?: Sine }>;
  mask?: Uint8Array;
  bcs: HeatBc[];
  /** transient: t0 to t1 by dt; T0 initial temperature (K: constant, per node, or a field of x); save: output times */
  transient?: { t0: number; t1: number; dt: number; T0: number | Float64Array | FieldValue; save?: number[]; method?: TimeMethod;
    /** growing steps: dt is the first one, each next one at most `growth` times (1 to 2) the one before and at most dtMax. dtMax is required when a load or boundary value depends on time; a change shorter
     * than a step is not seen, as with constant steps */
    growth?: number; dtMax?: number };
  /** conductivity per direction or against temperature: law of each cell, -1 = the isotropic value in `k` */
  conductivity?: { cell: Int32Array; laws: ConductivityLaw[] };
  /** heat capacity against temperature: law of each cell, -1 = the constant in `rhoCp`. Read by time steps and, at the
   * mean temperature, by the frequency study; a stationary solve does not use it */
  capacity?: Capacity;
  /** heat exchange per volume h (T_ext - T), W/(m^3 K); the same term as a first-order reaction */
  exchange?: Array<{ mask: Uint8Array; h: number; T_ext: FieldValue }>;
  /** heat carried by a flow of given velocity (needs rhoCp, also in a stationary solve) */
  flow?: HeatFlow[];
  /** scalars P_* (power into the body by path, last step) and E_* (energy over the run) with their errors */
  balance?: boolean;
  /** record a mean or extreme value at every step and the time at which it reaches levels */
  response?: HeatResponse[];
  newton?: { tol?: number; maxIt?: number };
  solver?: 'cholesky' | 'amg-pcg';
  spec?: unknown;
  signal?: AbortSignal;
  progress?: RunContext['progress'];
}

export interface HeatResponse {
  id: string; domains?: string[]; boundaries?: string[]; take: 'mean' | 'max' | 'min';
  /** fractions of the change from the start to the final value */
  fractions?: number[]; final?: 'last' | 'steady';
  /** temperatures, K */
  levels?: number[];
}

/** Paths of the energy balance: loads by path, and the column sums of the matrix terms that take heat out. */
type Path = 'source' | 'flux' | 'convection' | 'exchange' | 'inlet';

export interface Sys {
  /** balance: load of one path at time t, column sums of its matrix */
  path?: { F(k: Path, t: number): number; out: Partial<Record<Path, Float64Array>> };
  /** stored heat of the cells with a heat capacity against temperature, time steps only */
  store?: Storage;
  /** solver of the general kernel; absent = the plain linear or radiation problem */
  kernel?: Kernel;
  pat: Csr; K: Float64Array; M?: Float64Array;
  /** load vector at time t (cached when nothing depends on t) */
  F(t: number): Float64Array;
  timeDependentF: boolean;
  fixed: Uint8Array; fixedNodes: Int32Array; dir: Array<{ nodes: Int32Array; T: FieldValue; id?: string }>;
  rad: Array<{ facets: number[]; eps: number; Tamb: FieldValue }>; active: Uint8Array;
}

export function build(p: HeatProblem, timer: StageTimer): Sys {
  const m = p.mesh, n = nNodes(m), nc = nCells(m);
  const axi = !!m.axisym;
  const w = axi ? 'r' as const : 'none' as const;
  const mask = p.mask ?? Uint8Array.from(p.k, (v, c) => (Number.isFinite(v) || (p.conductivity?.cell[c] ?? -1) >= 0 ? 1 : 0));
  // general kernel: a flow, or a conductivity against temperature. Constant conductivity per direction stays a plain
  // matrix, assembled once by the same kernel
  const laws = p.conductivity?.laws ?? [], cap = p.capacity, capped = p.transient ? cap : undefined, kernel: Kernel | null = laws.length || p.flow?.length || capped ? {
    mesh: m, mask, k: p.k, cell: p.conductivity?.cell ?? new Int32Array(nc).fill(-1), laws, flow: p.flow ?? [], ...(p.rhoCp ? { rhoCp: p.rhoCp } : {}), ...(capped ? { differences: true } : {}),
    source: (x, c, t, out) => {
      out[0] = p.Q && Number.isFinite(p.Q[c]!) ? p.Q[c]! : 0; out[1] = 0;
      for (const q of p.sources ?? []) if (q.mask[c]) out[0]! += evalField(q.Q, x, t);
      for (const q of p.exchange ?? []) if (q.mask[c]) { out[0]! += q.h * evalField(q.T_ext, x, t); out[1]! += q.h; }
    },
  } : null;
  if (cap) for (const f of p.flow ?? []) for (let c = 0; c < nc; c++) if (f.mask[c] && mask[c] && cap.cell[c]! >= 0) throw new Error(`heat: a flow with a heat capacity that depends on temperature is not supported (${m.entities.domains[m.cells.domain[c]!]?.id ?? 'a domain'}). State a constant cp there`);
  if (p.flow?.length && !p.rhoCp) throw new Error('heat: a flow needs density and heat capacity (rho, cp), also in a stationary study');
  const general = !!kernel && (kernel.flow.length > 0 || !!capped || laws.some((l) => l.k.some((q) => !q.constant)));
  const k = Float64Array.from(p.k, (v, c) => (mask[c] && !kernel ? v : 0));
  const A = timer.time('assemble', () => assembleCells(m, {
    k, mask, weight: w, ...(p.rhoCp || capped ? { m: Float64Array.from(p.rhoCp ?? new Float64Array(nc), (v, c) => (mask[c] && !((cap?.cell[c] ?? -1) >= 0) ? v : 0)) } : {}),
  }));
  const K = A.K!;
  if (kernel && !general) {
    const info = timer.time('assemble', () => assembleKernel(kernel, A.pat, new Float64Array(n), 0, null, new Float64Array(n), null, K));
    if (info.bad) throw new Error(`heat: the conductivity must be positive: ${info.bad}`);
  }
  const sides: FlowSides | null = p.flow?.length ? checkFlow(kernel!) : null;
  const dir: Sys['dir'] = [], rad: Sys['rad'] = [], held = new Uint8Array(n);   // held: nodes that see a given temperature
  const loads: Array<((F: Float64Array, t: number) => void) & { path?: Path }> = [];
  const load = (path: Path, f: (F: Float64Array, t: number) => void): void => { loads.push(Object.assign(f, { path })); };
  // column sums of the matrix terms that take heat out of the body (energy balance only; K itself is not touched)
  const out: Partial<Record<Path, Float64Array>> = {};
  const columns = (path: Path, add: (V: Float64Array) => void): void => {
    if (!p.balance) return;
    const V = new Float64Array(A.pat.nnz), c = (out[path] ??= new Float64Array(n)); add(V);
    for (let z = 0; z < V.length; z++) c[A.pat.colidx[z]!]! += V[z]!;
  };
  let timeDep = false;
  if (p.Q) {
    const f = Float64Array.from(p.Q, (v, c) => (mask[c] && Number.isFinite(v) ? v : 0));
    load('source', (F) => { const a = assembleCells(m, { mask, weight: w, f }); for (let i = 0; i < n; i++) F[i]! += a.F![i]!; });
  }
  for (const src of p.sources ?? []) {
    const sm = Uint8Array.from(src.mask, (v, c) => (v && mask[c] ? 1 : 0));
    timeDep ||= dependsOnTime(src.Q);
    load('source', (F, t) => {
      const a = assembleCells(m, { mask: sm, weight: w, fFn: (x) => evalField(src.Q, x, t) });
      for (let i = 0; i < n; i++) F[i]! += a.F![i]!;
    });
  }
  for (const q of p.exchange ?? []) {
    if (!(q.h >= 0) || !Number.isFinite(q.h)) throw new Error(`heat: the heat exchange per volume must not be negative, got ${q.h} W/(m^3 K)`);
    const em = Uint8Array.from(q.mask, (v, c) => (v && mask[c] ? 1 : 0)), beta = Float64Array.from(em, (v) => (v ? q.h : 0));
    const add = (V: Float64Array): void => { const a = assembleCells(m, { mask: em, weight: w, m: beta }); for (let z = 0; z < V.length; z++) V[z]! += a.M![z]!; };
    add(K); columns('exchange', add);
    if (q.h > 0) { const nn = NPC[m.cells.type]; for (let c = 0; c < nc; c++) if (em[c]) for (let a = 0; a < nn; a++) held[m.cells.conn[nn * c + a]!] = 1; }
    timeDep ||= dependsOnTime(q.T_ext);
    load('exchange', (F, t) => { const a = assembleCells(m, { mask: em, weight: w, fFn: (x) => q.h * evalField(q.T_ext, x, t) }); for (let i = 0; i < n; i++) F[i]! += a.F![i]!; });
  }
  const covered = new Set<string>();   // outer sides with a temperature or an inlet
  timer.time('assemble', () => {
    for (const b of p.bcs) {
      if (sides && (b.type === 'temperature' || b.type === 'inlet')) for (const f of facetsOn(m, b.select)) covered.add(facetKey(m, f));
      if (b.type === 'inlet') {
        if (!sides) throw new Error('heat: an inlet needs a flow in the domain behind it');
        const fs = facetsOn(m, b.select), name = b.select.join(', ');
        assembleInlet(kernel!, A.pat, sides, fs, { Kval: K }, name);
        columns('inlet', (V) => assembleInlet(kernel!, A.pat, sides, fs, { Kval: V }, name));
        for (const v of facetNodes(m, fs)) held[v] = 1;
        timeDep ||= dependsOnTime(b.T);
        load('inlet', (F, t) => assembleInlet(kernel!, A.pat, sides, fs, { F, Tin: (x) => evalField(b.T, x, t) }, name));
        continue;
      }
      if (b.type === 'temperature') { dir.push({ nodes: facetNodes(m, facetsOn(m, b.select)), T: b.T, ...(b.id !== undefined ? { id: b.id } : {}) }); continue; }
      if (b.type === 'insulation') { facetsOn(m, b.select); continue; } // selection checked; natural BC
      const fs = facetsOn(m, b.select);
      if (b.type === 'heat-flux') {
        timeDep ||= dependsOnTime(b.q);
        load('flux', (F, t) => assembleFacets(m, A.pat, fs, { g: typeof b.q === 'number' ? b.q : (x) => evalField(b.q, x, t), F, weight: w }));
      } else if (b.type === 'convection') {
        // h without a statement: a function of one argument can only depend on space
        if (dependsOnTime(b.h) && !((b.h as { time?: boolean }).time === undefined && (b.h as FieldFn).length === 1)) throw new Error('heat: a time-dependent convection coefficient h is not supported (h may depend on space)');
        assembleFacets(m, A.pat, fs, { h: typeof b.h === 'number' ? b.h : (x) => evalField(b.h, x), Kval: K, weight: w });
        columns('convection', (V) => assembleFacets(m, A.pat, fs, { h: typeof b.h === 'number' ? b.h : (x) => evalField(b.h, x), Kval: V, weight: w }));
        for (const v of facetNodes(m, fs)) if ((typeof b.h === 'number' ? b.h : evalField(b.h, m.nodes.subarray(m.dim * v, m.dim * (v + 1)))) !== 0) held[v] = 1;
        timeDep ||= dependsOnTime(b.T_ext);
        load('convection', (F, t) => assembleFacets(m, A.pat, fs, { g: (x) => evalField(b.h, x) * evalField(b.T_ext, x, t), F, weight: w }));
      } else if (b.type === 'radiation') { rad.push({ facets: fs, eps: b.emissivity, Tamb: b.T_amb }); if (b.emissivity !== 0) for (const v of facetNodes(m, fs)) held[v] = 1; }
    }
  });
  if (sides) {
    const open = sides.through.find((q) => q.un < 0 && !covered.has(q.key));
    if (open) throw new Error(`heat: the flow enters ${m.entities.domains[m.cells.domain[open.cell]!]?.id ?? 'the domain'} through a boundary that has neither a temperature nor an inlet condition, so the heat it brings in is not known. Add an inlet condition there`);
  }
  if (!p.transient) {
    for (const d of dir) for (const v of d.nodes) held[v] = 1;
    requireHeld(m, mask, held, (place) => `heat: nothing fixes the temperature${place}: no temperature, convection or surface-radiation condition touches it. A stationary study then has no unique solution, and none at all when heat enters. Add one of these conditions, or use a time study`);
  }
  let cache: Float64Array | null = null;
  const F = (t: number): Float64Array => {
    if (cache && !timeDep) return cache;
    const out = new Float64Array(n);
    for (const l of loads) l(out, t);
    if (!timeDep) cache = out;
    return out;
  };
  timer.time('assemble', () => F(p.transient?.t0 ?? 0));
  const fixed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (!A.active[i]) fixed[i] = 1;   // nodes outside the heat domain: removed
  for (const d of dir) for (const v of d.nodes) fixed[v] = 1;
  const fixedNodes = Int32Array.from({ length: n }, (_, i) => i).filter((i) => fixed[i] && A.active[i]);
  const pathF = (k: Path, t: number): number => { const v = new Float64Array(n); for (const l of loads) if (l.path === k) l(v, t); return v.reduce((s, q) => s + q, 0); };
  return { pat: A.pat, K, ...(A.M ? { M: A.M } : {}), F, timeDependentF: timeDep, fixed, fixedNodes, dir, rad, active: A.active, ...(general ? { kernel: kernel! } : {}), ...(capped ? { store: timer.time('assemble', () => new Storage(m, mask, A.pat, capped)) } : {}), ...(p.balance ? { path: { F: pathF, out } } : {}) };
}

/** Radiation residual and tangent on facets: R_a = int eps sigma (T^4 - Tamb^4) N_a, J_ab = int 4 eps sigma T^3 N_a N_b. */
function radiation(m: Mesh, S: Sys, T: Float64Array, t: number, R: Float64Array, Jval: Float64Array | null): void {
  if (!S.rad.length) return;
  const dim = m.dim, type = m.facets.type, kf = NPC[type];
  const tb = facetTable(m, 4 * cellOrder(m) + 2);
  const X = new Float64Array(kf * dim), P = new Float64Array(dim);
  const axi = !!m.axisym;
  const Je = new Float64Array(kf * kf), Re = new Float64Array(kf);
  for (const r of S.rad) {
    // Jacobian slots once per facet list and pattern (facetSlots cache; DevLog-045 R3, DevLog-054): same entries and
    // order as the former search per entry, so the Jacobian is bitwise unchanged
    const slots = Jval ? facetSlots(m, S.pat, r.facets) : null;
    for (let fi = 0; fi < r.facets.length; fi++) {
      const f = r.facets[fi]!;
      gatherX(m.nodes, dim, m.facets.conn, f, kf, X);
      Je.fill(0); Re.fill(0);
      for (let qp = 0; qp < tb.rule.n; qp++) {
        let w = facetJac(tb, qp, X, dim) * tb.rule.wts[qp]!;
        let Tq = 0;
        P.fill(0);
        for (let a = 0; a < kf; a++) { const Na = tb.N[qp * kf + a]!; Tq += Na * T[m.facets.conn[kf * f + a]!]!; for (let d = 0; d < dim; d++) P[d]! += Na * X[dim * a + d]!; }
        if (axi) w *= P[0]!;
        const Ta = evalField(r.Tamb, P, t);
        const res = r.eps * SIGMA_SB * (Tq ** 4 - Ta ** 4), tan = 4 * r.eps * SIGMA_SB * Tq ** 3;
        for (let a = 0; a < kf; a++) {
          const Na = tb.N[qp * kf + a]!;
          Re[a]! += res * Na * w;
          for (let b = 0; b < kf; b++) Je[kf * a + b]! += tan * Na * tb.N[qp * kf + b]! * w;
        }
      }
      for (let a = 0; a < kf; a++) {
        const ia = m.facets.conn[kf * f + a]!;
        R[ia]! += Re[a]!;
        if (slots) for (let b = 0; b < kf; b++) Jval![slots[kf * kf * fi + kf * a + b]!]! += Je[kf * a + b]!;
      }
    }
  }
}

export function applyDirichlet(m: Mesh, S: Sys, T: Float64Array, t: number): void {
  const x = new Float64Array(m.dim);
  for (const d of S.dir) for (const v of d.nodes) {
    if (typeof d.T === 'number') T[v] = d.T;
    else { for (let c = 0; c < m.dim; c++) x[c] = m.nodes[m.dim * v + c]!; T[v] = d.T(x, t); }
  }
}

type Cache = { s: SpdSolver | null; R: ReturnType<typeof restrict> | null; a: number };

/**
 * One step: (K + a M) T + R_rad(T) = rhs with rhs = F(t) + extra, by Newton on the free nodes (one linear solve when
 * there is no radiation; the factorization is reused while a is unchanged). a = 0 for steady.
 */
function solveStep(m: Mesh, S: Sys, c: Cache, kind: 'cholesky' | 'amg-pcg', T: Float64Array, a: number, rhs: Float64Array,
  t: number, timer: StageTimer, tol: number, maxIt: number, steady = true): number {
  const n = nNodes(m), pat = S.pat;
  const nonlinear = S.rad.length > 0;
  const A = new Float64Array(pat.nnz);
  const r = new Float64Array(n), tmp = new Float64Array(n);
  let fn = 0; for (let i = 0; i < n; i++) if (!S.fixed[i]) fn += rhs[i]! ** 2;
  fn = Math.sqrt(fn);
  let it = 0, done = !nonlinear, last = Infinity;
  const tc = nonlinear ? track('nonlinear', ...CHANGE_T)?.begin(tol) : null, tr = nonlinear && fn > 0 ? track('nonlinear', ...LOAD_RESIDUAL)?.begin(tol) : null;
  for (; it < (nonlinear ? maxIt : 1); it++) {
    for (let z = 0; z < pat.nnz; z++) A[z] = S.K[z]! + (a && S.M ? a * S.M[z]! : 0);
    r.fill(0);
    radiation(m, S, T, t, r, nonlinear ? A : null);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) s += A[z]! * T[pat.colidx[z]!]!;
      // A includes the radiation tangent; the residual uses the operator without it
      if (nonlinear) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) s -= (A[z]! - S.K[z]! - (a && S.M ? a * S.M[z]! : 0)) * T[pat.colidx[z]!]!;
      tmp[i] = rhs[i]! - s - r[i]!;
    }
    if (!c.R) c.R = restrict(pat, A, Uint8Array.from(S.fixed, (f) => (f ? 0 : 1)));
    const R = c.R;
    const b = new Float64Array(R.pat.n);
    let rn = 0;
    for (let i = 0; i < n; i++) if (!S.fixed[i]) { b[R.map[i]!] = tmp[i]!; rn += tmp[i]! ** 2; }
    tr?.push(Math.sqrt(rn) / Math.max(fn, 1e-300));
    if (nonlinear && it > 0 && Math.sqrt(rn) <= tol * Math.max(fn, 1e-300)) { done = true; break; }
    if (!c.s || nonlinear || c.a !== a) {
      const vals = new Float64Array(R.pat.nnz);
      for (let z = 0; z < R.pat.nnz; z++) vals[z] = A[R.src[z]!]!;
      if (!c.s) c.s = new SpdSolver(R.pat, kind);
      timer.time('factor', () => c.s!.factor(vals));
      c.a = a;
    }
    const dT = timer.time('solve', () => c.s!.solve(b));
    let dmax = 0, tmax = 0;
    for (let i = 0; i < n; i++) if (!S.fixed[i]) { const d = dT[R.map[i]!]!; T[i]! += d; dmax = Math.max(dmax, Math.abs(d)); tmax = Math.max(tmax, Math.abs(T[i]!)); }
    last = dmax / Math.max(tmax, 1e-300);
    tc?.push(last);
    if (nonlinear && dmax <= tol * tmax) { it++; done = true; break; }
  }
  // a last change at round-off level counts as converged; anything else is no result
  tc?.end(done || last <= Math.max(tol, 1e-9)); tr?.end(done || last <= Math.max(tol, 1e-9));
  if (!done && !(last <= Math.max(tol, 1e-9))) throw new Error(`heat: ${steady ? 'the stationary solve' : `the time step to t = ${Number(t.toPrecision(6))} s`} with surface radiation did not converge in ${maxIt} iterations (last relative change ${last.toExponential(2)}). No result is given. ${steady ? 'Lower the load, or approach the state with a time study' : 'Use smaller time steps'}`);
  return it;
}

export interface HeatDetail { times?: Float64Array; newton: number[]; dof: number; solver: string;
  /** general kernel: last change (K) and residual (relative to the first one) of the worst step */
  change?: number; residual?: number;
  /** every step of the recorded responses */
  response?: { t: Float64Array; y: Record<string, Float64Array> } }

const POWER_PATHS = ['source', 'flux', 'convection', 'radiation', 'exchange', 'flow', 'fixed'] as const;
type Powers = Record<(typeof POWER_PATHS)[number] | 'stored' | 'gross', number>;   // gross: in plus out through fixed temperatures

/** Weights of the mean over the selected domains or boundaries, or the nodes of an extreme value. */
function reading(m: Mesh, S: Sys, r: HeatResponse): (T: Float64Array) => number {
  const w = m.axisym ? 'r' as const : 'none' as const, n = nNodes(m), F = new Float64Array(n), nodes = new Set<number>();
  if (r.domains?.length) {
    const mask = cellMask(m, r.domains), nn = NPC[m.cells.type], a = assembleCells(m, { mask, weight: w, f: new Float64Array(nCells(m)).fill(1) });
    F.set(a.F!); for (let c = 0; c < mask.length; c++) if (mask[c]) for (let i = 0; i < nn; i++) nodes.add(m.cells.conn[nn * c + i]!);
  } else {
    const fs = facetsOn(m, r.boundaries ?? []); assembleFacets(m, S.pat, fs, { g: 1, F, weight: w }); for (const v of facetNodes(m, fs)) nodes.add(v);
  }
  for (const v of nodes) if (!S.active[v]) throw new Error(`heat: response '${r.id}' reads a place outside the heat domain`);
  const list = [...nodes], sum = F.reduce((a, v) => a + v, 0);
  if (!list.length || (r.take === 'mean' && !(sum > 0))) throw new Error(`heat: response '${r.id}' selects nothing to average`);
  if (r.take === 'mean') return (T) => { let s = 0; for (const v of list) s += F[v]! * T[v]!; return s / sum; };
  return (T) => { let s = T[list[0]!]!; for (const v of list) s = r.take === 'max' ? Math.max(s, T[v]!) : Math.min(s, T[v]!); return s; };
}

/** Loads and boundary values that depend on time, each at up to 24 places. */
function timeLoads(m: Mesh, p: HeatProblem): Array<{ name: string; temperature: boolean; g: Array<(t: number) => number> }> {
  const out: ReturnType<typeof timeLoads> = [];
  const add = (v: FieldValue, name: string, conn: Int32Array, k: number, list: number[], temperature = true): void => {
    if (!dependsOnTime(v) || !list.length) return;
    const step = Math.max(1, list.length / 24), g: Array<(t: number) => number> = [];
    for (let s = 0; s < list.length; s += step) {
      const e = list[Math.floor(s)]!, x = new Float64Array(m.dim);
      for (let a = 0; a < k; a++) for (let d = 0; d < m.dim; d++) x[d]! += m.nodes[m.dim * conn[k * e + a]! + d]! / k;
      g.push((t) => evalField(v, x, t));
    }
    out.push({ name, temperature, g });
  };
  const cells = (mask: Uint8Array): number[] => Array.from(mask.keys()).filter((c) => mask[c]), kc = NPC[m.cells.type], kf = NPC[m.facets.type];
  for (const s of p.sources ?? []) add(s.Q, 'a volume source', m.cells.conn, kc, cells(s.mask), false);
  for (const s of p.exchange ?? []) add(s.T_ext, 'the outer value of an exchange per volume', m.cells.conn, kc, cells(s.mask));
  for (const b of p.bcs) {
    if (b.type === 'insulation') continue;
    const [v, what] = b.type === 'heat-flux' ? [b.q, 'the flux'] : b.type === 'convection' ? [b.T_ext, 'the outer value'] : b.type === 'radiation' ? [b.T_amb, 'the outer value'] : [b.T, 'the given value'];
    if (dependsOnTime(v)) add(v, `${what} on ${b.select.join(', ')}`, m.facets.conn, kf, facetsOn(m, b.select), b.type !== 'heat-flux');
  }
  return out;
}

/** Temperature to start the iteration of a stationary solve from: the first value a condition states. */
function startTemperature(m: Mesh, p: HeatProblem): number {
  const x = Array.from({ length: m.dim }, (_, d) => m.nodes[d]!), at = (v: FieldValue, sel?: string[]): number => {
    if (typeof v === 'number') return v;
    const i = sel ? facetNodes(m, facetsOn(m, sel))[0] ?? 0 : 0; return evalField(v, sel ? Array.from({ length: m.dim }, (_, d) => m.nodes[m.dim * i + d]!) : x, 0);
  };
  for (const b of p.bcs) {
    if (b.type === 'temperature' || b.type === 'inlet') return at(b.T, b.select);
    if (b.type === 'convection') return at(b.T_ext, b.select);
    if (b.type === 'radiation') return at(b.T_amb, b.select);
  }
  return p.exchange?.length ? at(p.exchange[0]!.T_ext) : 0;
}

const mulAdd = (pat: Csr, val: Float64Array, x: Float64Array, s: number, out: Float64Array) => {
  for (let i = 0; i < pat.n; i++) { let z = 0; for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) z += val[q]! * x[pat.colidx[q]!]!; out[i]! += s * z; }
};

export async function solveHeat(p: HeatProblem): Promise<Solution & { detail: HeatDetail; T: Float64Array; notes?: string[] }> {
  const timer = new StageTimer();
  const m = p.mesh, n = nNodes(m);
  const S = build(p, timer);
  const kind = p.solver ?? 'cholesky';
  const tol = p.newton?.tol ?? 1e-12, maxIt = p.newton?.maxIt ?? 50;
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  const cache: Cache = { s: null, R: null, a: NaN };
  const fields: Solution['fields'] = [];
  const newton: number[] = [];
  let T: Float64Array;
  let times: Float64Array | undefined;
  const method = p.transient?.method ?? 'bdf2';
  const notes: string[] = [];
  const radiate = S.rad.length ? (T: Float64Array, t: number, R: Float64Array, J: Float64Array | null): void => radiation(m, S, T, t, R, J) : null;
  const solver = S.kernel ? new KernelSolver(S.kernel, { pat: S.pat, K: S.K, ...(S.M ? { M: S.M } : {}), ...(S.store ? { store: S.store } : {}), fixed: S.fixed, rad: radiate }, kind) : null;
  const ktol = p.newton?.tol ?? 1e-10;
  let change = 0, residual = 0;
  // a conductivity of 0 along one axis can leave nothing that ties the temperatures together
  const flat = (e: unknown): never => {
    const c = p.conductivity?.cell.findIndex((l, i) => S.active[m.cells.conn[NPC[m.cells.type] * i]!] === 1 && l >= 0 && p.conductivity!.laws[l]!.k.some((k) => k.constant && k.value(0) === 0)) ?? -1;
    if (c >= 0 && /not positive definite|singular/i.test((e as Error).message)) throw new Error(`heat: the conductivity is 0 along ${p.conductivity!.laws[p.conductivity!.cell[c]!]!.k.length > 1 ? 'an axis' : 'every axis'} in ${m.entities.domains[m.cells.domain[c]!]?.id ?? 'a domain'}, so part of its temperatures is not determined. State a small positive value for that direction`);
    if (S.store && /not positive definite|singular/i.test((e as Error).message)) throw new Error('heat: within one time step conduction is faster than the storing of heat by so many powers of ten that the equations cannot be solved. Use longer time steps, or state a lower conductivity: temperature differences inside such a body are far too small to matter', { cause: e });
    throw e;
  };
  const solve = (T: Float64Array, a: number, hist: Float64Array | null, rhs: Float64Array, t: number, steady: boolean): void => {
    if (!solver) { try { newton.push(solveStep(m, S, cache, kind, T, a, rhs, t, timer, tol, maxIt, steady)); } catch (e) { flat(e); } return; }
    let r: StepReport;
    try { r = solver.step(T, t, a, hist, rhs, { tol: ktol, maxIt, timer, steady, ...(p.signal ? { signal: p.signal } : {}) }); } catch (e) { if (S.store) flat(e); throw e; }
    newton.push(r.iterations); change = Math.max(change, r.change); residual = Math.max(residual, r.residual);
  };
  // energy balance: power into the body by path at T and t; `rows` = what the equations of the fixed nodes leave over
  const sumOf = (v: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]!; return s; };
  const dot = (a: Float64Array | undefined, T: Float64Array): number => { let s = 0; if (a) for (let i = 0; i < n; i++) s += a[i]! * T[i]!; return s; };
  let perFixed: Record<string, number> = {};
  const lastOn = new Map<number, string>(); for (const d of S.dir) if (d.id !== undefined) for (const v of d.nodes) lastOn.set(v, d.id);
  const held = (r: Float64Array, scale: number): { fixed: number; gross: number } => {
    let fixed = 0, gross = 0; perFixed = {};
    for (const v of S.fixedNodes) { const q = -r[v]! * scale, id = lastOn.get(v); fixed += q; gross += Math.abs(q); if (id !== undefined) perFixed[id] = (perFixed[id] ?? 0) + q; }
    return { ...FRESH, fixed, gross };
  };
  const powers = (T: Float64Array, t: number, a: number, hist: Float64Array | null, rhs: Float64Array, before: Float64Array | null = null): Powers => {
    const by = (k: Path): number => S.path!.F(k, t) - dot(S.path!.out[k], T);
    let r: Float64Array, carried = 0;
    if (solver) { r = solver.residual(T, t, a, hist, rhs); carried = solver.info.carried; }
    else { r = new Float64Array(n); radiate?.(T, t, r, null); for (let i = 0; i < n; i++) r[i] = rhs[i]! - r[i]!; mulAdd(S.pat, S.K, T, -1, r); if (a) mulAdd(S.pat, S.M!, T, -a, r); }
    const rr = new Float64Array(n); radiate?.(T, t, rr, null);
    const fixed = held(r, 1);
    const st = new Float64Array(n); if (a && hist) { mulAdd(S.pat, S.M!, T, a, st); mulAdd(S.pat, S.M!, hist, -1, st); }
    if (S.store && before) { S.store.add(T, a, st); for (let i = 0; i < n; i++) st[i]! -= before[i]!; }
    return { ...FRESH, source: by('source'), flux: by('flux'), convection: by('convection'), radiation: -sumOf(rr), exchange: by('exchange'), flow: by('inlet') - carried, ...fixed, stored: sumOf(st) };
  };
  const inSum = (w: Powers): number => POWER_PATHS.reduce((s, k) => s + w[k], 0);
  // sum of the absolute terms behind the powers: below 1e-13 of it a power is round-off
  const grossTerms = (T: Float64Array, t: number, a: number): number => {
    const V = new Float64Array(S.pat.nnz); if (S.kernel) assembleKernel(S.kernel, S.pat, T, t, null, new Float64Array(n), V, null);
    let s = 0; for (let i = 0; i < n; i++) for (let z = S.pat.rowptr[i]!; z < S.pat.rowptr[i + 1]!; z++) { const j = S.pat.colidx[z]!; s += S.store ? Math.abs(V[z]! * (T[j]! - T[i]!)) + Math.abs((S.K[z]! + (a ? a * S.M![z]! : 0)) * T[j]!) : Math.abs((V[z]! + S.K[z]! + (a ? a * S.M![z]! : 0)) * T[j]!); }
    if (S.store && a) for (const v of heatOf(T)) s += a * Math.abs(v);
    return s;
  };
  const heatOf = (T: Float64Array): Float64Array => { const v = new Float64Array(n); S.store?.add(T, 1, v); return v; };
  let noise = 0, noiseE = 0;
  let power: Powers | null = null, energyIn = 0, energyBefore = 0, energyScale = 0, energyStored = 0;
  const readers = (p.transient ? p.response ?? [] : []).map((r) => ({ r, read: reading(m, S, r), y: [] as number[] })), clock: number[] = [];
  const record = (t: number): void => { if (readers.length) { clock.push(t); for (const q of readers) q.y.push(q.read(T)); } };
  if (!p.transient) {
    T = new Float64Array(n);
    const d0 = S.dir[0]?.T, r0 = S.rad[0]?.Tamb;
    T.fill(typeof d0 === 'number' ? d0 : typeof r0 === 'number' ? r0 : 0);   // Newton start
    if (solver) T.fill(startTemperature(m, p));
    applyDirichlet(m, S, T, 0);
    solve(T, 0, null, S.F(0), 0, true);
    if (p.balance) { power = powers(T, 0, 0, null, S.F(0)); noise = 1e-13 * grossTerms(T, 0, 0); }
    fields.push({ name: 'T', unit: 'K', space, components: 1, data: T });
  } else {
    const tr = p.transient;
    if (!S.M) throw new Error('heat: a time study needs density and heat capacity');
    if (method === 'crank-nicolson' && S.rad.length) throw new Error('heat: crank-nicolson is implemented for linear problems (no radiation); use bdf1 / bdf2');
    if (method === 'crank-nicolson' && S.store) throw new Error('heat: crank-nicolson is implemented for linear problems, not for a heat capacity that depends on temperature; use bdf1 or bdf2');
    if (method === 'crank-nicolson' && solver) throw new Error('heat: crank-nicolson is implemented for problems without flow and with a conductivity that does not depend on temperature; use bdf1 or bdf2');
    if (tr.growth === undefined && tr.dtMax !== undefined) throw new Error('heat: dtMax belongs to growing time steps; state growth as well');
    const grid = tr.growth !== undefined ? growingSteps(tr.t0, tr.t1, tr.dt, tr.growth, tr.dtMax ?? Infinity, tr.save ?? []) : null;
    const nSteps = grid ? grid.length - 1 : Math.round((tr.t1 - tr.t0) / tr.dt);
    if (!grid && Math.abs(nSteps * tr.dt - (tr.t1 - tr.t0)) > 1e-9 * Math.abs(tr.t1 - tr.t0)) throw new Error('heat: (stop - start) / dt must be an integer');
    const saveSteps = grid ? new Set(tr.save ? tr.save.map((t) => grid.reduce((b, v, i) => (Math.abs(v - t) < Math.abs(grid[b]! - t) ? i : b), 0)) : grid.map((_, i) => i))
      : new Set((tr.save ?? Array.from({ length: nSteps + 1 }, (_, i) => tr.t0 + i * tr.dt)).map((t) => {
      const s = Math.round((t - tr.t0) / tr.dt);
      if (Math.abs(tr.t0 + s * tr.dt - t) > 1e-9 * Math.max(1, Math.abs(t))) throw new Error(`heat: output time ${t} s is not on the dt grid`);
      return s;
    }));
    const x = new Float64Array(m.dim);
    if (tr.T0 instanceof Float64Array && tr.T0.length !== n) throw new Error(`heat: the initial temperatures belong to another mesh: ${tr.T0.length} values for ${n} nodes`);
    T = tr.T0 instanceof Float64Array ? Float64Array.from(tr.T0)
      : Float64Array.from({ length: n }, (_, i) => { for (let d = 0; d < m.dim; d++) x[d] = m.nodes[m.dim * i + d]!; return evalField(tr.T0 as FieldValue, x, tr.t0); });
    if (grid) {
      const loads = timeLoads(m, p);
      if (loads.length && tr.dtMax === undefined) throw new Error(`heat: growing time steps can pass over a change of ${loads[0]!.name}, which depends on time. Set dtMax, the longest step; it has to be shorter than the shortest change of the load`);
      const start = T[Math.max(0, S.active.indexOf(1))]!;
      for (const l of loads) { const e = loadError(grid, l.g, l.temperature ? start : 0, method); if (e.share > LOAD_LIMIT) notes.push(`warning: growing time steps do not follow ${l.name}: they miss about ${Number(Math.min(100, 100 * e.share).toPrecision(2))} % of it, most in the step to t = ${Number(e.at.toPrecision(4))} s. Lower dtMax`); }
      if (tr.dtMax === undefined && p.response?.length) notes.push(`growing time steps without dtMax: the longest step is ${Number(Math.max(...grid.slice(1).map((v, i) => v - grid[i]!)).toPrecision(3))} s, so the times to reach a level can come out late or early. Set dtMax to a small part of these times`);
    }
    let Tm1 = T.slice(), stored = S.store ? heatOf(T) : null, storedM1 = stored;   // S(T) of the last step and of the one before
    if (S.store?.bad) throw new Error(`heat: the heat capacity must be positive: ${S.store.bad} (initial temperature)`);
    if (S.store?.outside) throw new Error(`heat: the initial temperature is outside the range of the heat capacity: ${S.store.outside}`);
    const Sstart = stored; let jump = 1, jumpAt = tr.t0;
    const out: number[] = [];
    const push = (step: number, t: number) => { if (saveSteps.has(step)) { fields.push({ name: 'T', unit: 'K', space, components: 1, data: T.slice(), step: out.length }); out.push(t); } };
    push(0, tr.t0); record(tr.t0);
    const Tstart = p.balance ? T.slice() : null;
    let Fprev = S.F(tr.t0), told = -Infinity;
    const rec = recorder(), steps = track('time', 'Time step', 'reciprocal of the time step', '1/s')?.begin(undefined, '');
    for (let s = 1; s <= nSteps; s++) {
      checkAbort(p.signal);
      if (p.progress && performance.now() - told > TELL_MS) { told = performance.now(); p.progress('solve', (s - 1) / nSteps, `time step ${s} of ${nSteps}`, { of: nSteps }); }
      const t = grid ? grid[s]! : tr.t0 + s * tr.dt, dt = grid ? t - grid[s - 1]! : tr.dt;
      if (rec) { rec.at = `t = ${Number(t.toPrecision(4))} s`; steps?.push(1 / dt); }
      const Told = p.balance && method === 'crank-nicolson' ? T.slice() : null;
      const Ft = S.F(t);
      const rhs = new Float64Array(n);
      let a: number, hist: Float64Array | null = null, c2 = 0, c0 = 1, before: Float64Array | null = null;
      if (method === 'crank-nicolson') {
        // (M/dt + K/2) T1 = (M/dt - K/2) T0 + (F0 + F1)/2
        a = 2 / dt;   // scaled by 2: (K + (2/dt) M) T1 = (2/dt M - K) T0 + F0 + F1
        mulAdd(S.pat, S.M, T, a, rhs); mulAdd(S.pat, S.K, T, -1, rhs);
        for (let i = 0; i < n; i++) rhs[i]! += Fprev[i]! + Ft[i]!;
      } else {
        const bdf2 = method === 'bdf2' && s > 1;
        let w: Float64Array;
        if (grid && bdf2) {
          const [k0, k1, k2] = bdf2Coefficients(dt / (grid[s - 1]! - grid[s - 2]!));
          a = k0 / dt; c0 = k0; c2 = k2; if (stored) before = stored.map((v, i) => (k1 * v - k2 * storedM1![i]!) / dt); w = Float64Array.from(T, (v, i) => (k1 * v - k2 * Tm1[i]!) / dt);
        } else {
          a = bdf2 ? 1.5 / dt : 1 / dt; if (bdf2) { c0 = 1.5; c2 = 0.5; }
          if (stored) before = stored.map((v, i) => (bdf2 ? (2 * v - 0.5 * storedM1![i]!) / dt : v / dt));
          w = Float64Array.from(T, (v, i) => (bdf2 ? (2 * v - 0.5 * Tm1[i]!) / dt : v / dt));
        }
        hist = w;
        mulAdd(S.pat, S.M, w, 1, rhs);
        for (let i = 0; i < n; i++) rhs[i]! += Ft[i]!;
        if (before) for (let i = 0; i < n; i++) rhs[i]! += before[i]!;
      }
      Tm1 = T.slice();
      applyDirichlet(m, S, T, t);
      solve(T, a, hist, rhs, t, false);
      if (S.store) { storedM1 = stored; stored = heatOf(T); const r = S.store.change(Tm1, T); if (r > jump) { jump = r; jumpAt = t; } }
      if (p.balance) {
        if (Told) {   // Crank-Nicolson: mean of both ends; its equation is stated twice over
          const zero = new Float64Array(n), A = powers(Told, grid ? grid[s - 1]! : t - dt, 0, null, zero), B = powers(T, t, 0, null, zero), r = Float64Array.from(rhs);
          mulAdd(S.pat, S.K, T, -1, r); mulAdd(S.pat, S.M!, T, -a, r);
          const st = new Float64Array(n); mulAdd(S.pat, S.M!, T, 1 / dt, st); mulAdd(S.pat, S.M!, Told, -1 / dt, st);
          power = Object.fromEntries(Object.keys(A).map((k) => [k, (A[k as keyof Powers] + B[k as keyof Powers]) / 2])) as Powers;
          Object.assign(power, held(r, 0.5)); power.stored = sumOf(st);
        } else power = powers(T, t, a, hist, rhs, before);
        // the same time formula as the temperature, so that the sum over the run closes with the stored energy
        const dE = (dt * inSum(power) + c2 * energyBefore) / c0; energyIn += dE; energyBefore = dE; energyScale += dt * Math.max(power.gross, ...POWER_PATHS.map((k) => Math.abs(power![k])));
      }
      record(t);
      Fprev = Ft;
      push(s, t);
    }
    steps?.end(true); if (rec) rec.at = '';
    if (jump > 2) notes.push(`heat capacity: changes by up to a factor ${Number(jump.toPrecision(2))} within one time step (to t = ${Number(jumpAt.toPrecision(4))} s). The stored heat is still counted in full; to see what the step length does to the temperatures, repeat with smaller steps`);
    times = Float64Array.from(out);
    if (Tstart) {
      const d = new Float64Array(n); mulAdd(S.pat, S.M, T, 1, d); mulAdd(S.pat, S.M, Tstart, -1, d); if (stored) for (let i = 0; i < n; i++) d[i]! += stored[i]! - Sstart![i]!; energyStored = sumOf(d);
      const h = grid ? grid.at(-1)! - grid.at(-2)! : tr.dt; noise = 1e-13 * grossTerms(T, tr.t1, 1 / h);
      let s = 0; for (let z = 0; z < S.pat.nnz; z++) s += Math.abs(S.M[z]! * T[S.pat.colidx[z]!]!); if (stored) for (const v of stored) s += Math.abs(v); noiseE = 1e-13 * (s + (tr.t1 - tr.t0) * grossTerms(T, tr.t1, 0));
    }
  }
  const t0 = performance.now();
  let Tmax = -Infinity, Tmin = Infinity;
  for (let i = 0; i < n; i++) if (S.active[i]) { Tmax = Math.max(Tmax, T[i]!); Tmin = Math.min(Tmin, T[i]!); }
  // Q_total (DevLog-031 R5): integral of the volume heat sources (per-cell Q incl. coupled Joule heat, heat-source
  // conditions; at the last solved time) over the heat domain; boundary fluxes are in Q_boundary. W/m per unit depth in
  // 2D, W in axisymmetry (2 pi r) and 3D. Present only when the problem has a volume source.
  let Qtot: number | undefined;
  if (p.Q || p.sources?.length) {
    const mask = p.mask ?? Uint8Array.from(p.k, (v) => (Number.isFinite(v) ? 1 : 0));
    const w = m.axisym ? 'r' as const : 'none' as const, tEnd = p.transient ? p.transient.t1 : 0;
    const sum = (F?: Float64Array) => { let x = 0; if (F) for (let i = 0; i < F.length; i++) x += F[i]!; return x; };
    Qtot = 0;
    if (p.Q) Qtot += sum(assembleCells(m, { mask, weight: w, f: Float64Array.from(p.Q, (v, c) => (mask[c] && Number.isFinite(v) ? v : 0)) }).F);
    for (const src of p.sources ?? []) Qtot += sum(assembleCells(m, { mask: Uint8Array.from(src.mask, (v, c) => (v && mask[c] ? 1 : 0)), weight: w, fFn: (x) => evalField(src.Q, x, tEnd) }).F);
    if (m.axisym) Qtot *= 2 * Math.PI;
  }
  // Q_boundary (DevLog-083, B9): integral of the prescribed heat fluxes at the last solved time, same units as Q_total
  let Qbnd: number | undefined;
  for (const b of p.bcs) if (b.type === 'heat-flux') {
    const F = new Float64Array(n), tEnd = p.transient ? p.transient.t1 : 0;
    assembleFacets(m, S.pat, facetsOn(m, b.select), { g: typeof b.q === 'number' ? b.q : (x) => evalField(b.q, x, tEnd), F, weight: m.axisym ? 'r' : 'none' });
    Qbnd = (Qbnd ?? 0) + F.reduce((a, v) => a + v, 0) * (m.axisym ? 2 * Math.PI : 1);
  }
  const extra: Solution['scalars'] = {}, around = m.axisym ? 2 * Math.PI : 1, perM = m.dim === 2 && !m.axisym ? '/m' : '';
  if (power) {
    const w = power, big = Math.max(...POWER_PATHS.map((k) => Math.abs(w[k])), Math.abs(w.stored), w.gross);
    for (const k of POWER_PATHS) if (w[k] !== 0) extra[`P_${k}`] = scalar(w[k] * around, `W${perM}`);
    if (Object.keys(perFixed).length > 1) for (const [id, v] of Object.entries(perFixed)) extra[`P_fixed_${id}`] = scalar(v * around, `W${perM}`);
    if (big <= noise) notes.push('balance: no power flows; the listed powers are round-off, and P_error is given as 0');
    if (p.transient) extra.P_stored = scalar(w.stored * around, `W${perM}`);
    extra.P_error = scalar(big > noise ? Math.abs(inSum(w) - w.stored) / big : 0, '1');
    if (p.transient) {
      extra.E_in = scalar(energyIn * around, `J${perM}`); extra.E_stored = scalar(energyStored * around, `J${perM}`);
      extra.E_error = scalar(Math.max(energyScale, Math.abs(energyStored)) > noiseE ? Math.abs(energyIn - energyStored) / Math.max(energyScale, Math.abs(energyStored)) : 0, '1');
    }
  }
  if (readers.length) {
    let steady: Float64Array | null = null;
    if (readers.some((q) => q.r.fractions?.length && q.r.final === 'steady')) {
      if (S.timeDependentF || S.dir.some((d) => dependsOnTime(d.T)) || S.rad.some((r) => dependsOnTime(r.Tamb))) throw new Error("heat: response with final: steady needs loads and boundary values that do not change in time; use final: last");
      const { transient: _t, response: _r, balance: _b, ...rest } = p; steady = (await solveHeat(rest)).T;
    }
    const pct = (f: number): string => `${Number((100 * f).toPrecision(6))}`.replace('.', '_');
    for (const { r, read, y } of readers) {
      const first = y[0]!, end = r.final === 'steady' && steady ? read(steady) : y.at(-1)!, at = new Map<number, number>();
      if (r.fractions?.length) { extra[`start_${r.id}`] = scalar(first, 'K'); extra[`final_${r.id}`] = scalar(end, 'K'); }
      const reach = (level: number, name: string, text: string): number | undefined => {
        const t = timeAtLevel(clock, y, level);
        if (t === undefined) notes.push(`response '${r.id}': ${text} is not reached before the end of the run, so ${name} is not given`); else extra[name] = scalar(t - clock[0]!, 's');
        return t;
      };
      if (r.fractions?.length && end === first) notes.push(`response '${r.id}': the value does not change, so no rise time is given`);
      else for (const f of r.fractions ?? []) { const t = reach(first + f * (end - first), `time_${r.id}_${pct(f)}`, `${100 * f} % of the change`); if (t !== undefined) at.set(f, t); }
      if (at.has(0.1) && at.has(0.9)) extra[`rise_${r.id}`] = scalar(at.get(0.9)! - at.get(0.1)!, 's');
      (r.levels ?? []).forEach((v, i) => reach(v, `time_${r.id}_T${i + 1}`, `${v} K`));
    }
  }
  if (solver) {
    if (solver.nonlinear) notes.push(`iteration: ${p.transient ? `at most ${Math.max(...newton)} per time step` : `${newton[0]}`}, last change ${change.toExponential(1)} K, residual ${residual.toExponential(1)} of the first one`);
    if (solver.unsymmetric) {
      const { coarse, off } = solver.info, of = `of ${nCells(m)} cells are too coarse for the flow (cell Peclet number above 1)`;
      if (off) notes.push(`warning: flow: ${off} ${of} and stabilisation is switched off there, so the temperature can oscillate and leave the range of the given temperatures. Refine the mesh or switch stabilisation on`);
      if (coarse > off) notes.push(`flow: ${coarse - off} ${of} and use streamline-upwind stabilisation. In the last cells before a steep front the result can still rise above the highest or fall below the lowest given temperature`);
      if (!coarse) notes.push('flow: resolved by the mesh in every cell (cell Peclet number at most 1)');
    }
  }
  timer.add('post', performance.now() - t0);
  let nActive = 0; for (let i = 0; i < n; i++) nActive += S.active[i]!;
  const dof = nActive - S.fixedNodes.length;
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { physics: 'heat', bcs: p.bcs.map((b) => b.type), n } }),
    fields, ...(times ? { steps: { kind: 'time' as const, values: times, unit: 's' } } : {}),
    scalars: { T_max: scalar(Tmax, 'K'), T_min: scalar(Tmin, 'K'), ...(Qtot !== undefined ? { Q_total: scalar(Qtot, m.dim === 2 && !m.axisym ? 'W/m' : 'W') } : {}), ...(Qbnd !== undefined ? { Q_boundary: scalar(Qbnd, m.dim === 2 && !m.axisym ? 'W/m' : 'W') } : {}), ...extra },
    stats: { dof, nnz: S.pat.nnz, iterations: newton.reduce((s, v) => s + v, 0), solver: `${solver?.unsymmetric ? 'lu' : kind}${S.rad.length || solver?.nonlinear ? '+newton' : ''}${p.transient ? `+${method}` : ''}` },
    timer,
  });
  attachMesh(sol, m);
  return Object.assign(sol, { detail: { ...(times ? { times } : {}), newton, dof, solver: kind, ...(solver ? { ...FRESH, change, residual } : {}),
    ...(readers.length ? { response: { t: Float64Array.from(clock), y: Object.fromEntries(readers.map((q) => [q.r.id, Float64Array.from(q.y)])) } } : {}) }, T, ...(notes.length ? { notes } : {}) });
}

// ------------------------------------------------------------------------------------------------- spec binding

/** `start`: nodal temperatures a time study starts from, in place of settings.T0 (startFrom). */
export function heatProblemFromContext(ctx: RunContext, start?: Float64Array): HeatProblem {
  const spec = ctx.spec as Spec, m = ctx.mesh;
  const sp = spaceOf(m);
  const transient = ctx.study.type === 'time', driven = ctx.study.type === 'frequency';
  const more = heatExtras(ctx as HeatExtrasContext);
  const { mask, values } = more ? more.props(transient || driven) : cellProps(ctx, transient || driven ? ['k', 'rho', 'cp'] : ['k']);
  const nc = nCells(m);
  const k = Float64Array.from(values.k!, (v, c) => (mask[c] ? v : NaN));
  const bcs: HeatBc[] = [];
  const f = (v: unknown, what: string, vars: 'space' | 'time' | 'spacetime' = 'spacetime') => compileField(spec, v, sp, what, vars);
  const sources: Array<{ cm: Uint8Array; Q: FieldValue; sine?: Sine }> = [];
  const sine = (b: { id: string; settings?: Record<string, unknown> }): { sine?: Sine } => (driven && b.settings?.amplitude !== undefined
    ? { sine: { amplitude: f(b.settings.amplitude, `${b.id}.amplitude`, 'space'), phase: b.settings.phase === undefined ? 0 : qty(spec, b.settings.phase, `${b.id}.phase`) } } : {});
  for (const b of bcsOf(spec, ctx.physicsId)) {
    const s = b.settings ?? {};
    switch (b.type) {
      case 'temperature': bcs.push({ type: 'temperature', select: b.select, T: f(s.T, `${b.id}.T`), ...sine(b), ...(more?.fields.balance ? { id: b.id } : {}) }); break;
      case 'heat-flux': bcs.push({ type: 'heat-flux', select: b.select, q: f(s.q, `${b.id}.q`), ...sine(b) }); break;
      case 'convection': bcs.push({ type: 'convection', select: b.select, h: f(s.h, `${b.id}.h`, 'space'), T_ext: f(s.T_ext, `${b.id}.T_ext`), ...sine(b) }); break;
      case 'surface-radiation': bcs.push({ type: 'radiation', select: b.select, emissivity: qty(spec, s.emissivity, `${b.id}.emissivity`), T_amb: f(s.T_amb, `${b.id}.T_amb`) }); break;
      case 'insulation': bcs.push({ type: 'insulation', select: b.select }); break;
      case 'inlet': bcs.push({ type: 'inlet', select: b.select, T: f(s.T, `${b.id}.T`) }); break;
      case 'heat-exchange': case 'flow': break;   // heatExtras
      case 'heat-source': sources.push({ cm: cellMask(m, b.select), Q: f(s.Q, `${b.id}.Q`), ...sine(b) }); break;
      default: throw new Error(`heat: unsupported condition type '${b.type}'`);
    }
  }
  const p: HeatProblem = { mesh: m, k, mask, bcs, spec, signal: ctx.signal, progress: (...a) => ctx.progress?.(...a) };
  if (sources.length) p.sources = sources.map((sc) => ({ mask: sc.cm, Q: sc.Q, ...(sc.sine ? { sine: sc.sine } : {}) }));
  if (more) Object.assign(p, more.fields);
  if (more?.fields.flow || driven) p.rhoCp = Float64Array.from(values.rho!, (v, c) => v * values.cp![c]!);
  // coupled inputs (C11): Joule heat per cell from a currents physics, summed into the per-cell source Q
  const joule = (ctx.inputs ?? []).filter((i) => i.kind === 'joule-heating');
  if (joule.length) {
    const Q = new Float64Array(nc);
    for (const i of joule) {
      const q = i.data.Q as Float64Array;
      if (!(q instanceof Float64Array) || q.length !== nc) throw new Error(`heat: coupled input '${i.coupling}' Q is not per cell`);
      for (let c = 0; c < nc; c++) Q[c]! += q[c]!;
    }
    p.Q = Q;
  }
  if (transient) {
    const st = (ctx.study.settings ?? {}) as { start?: unknown; stop?: unknown; dt?: unknown; step?: unknown; method?: string; output?: unknown[]; growth?: number; dtMax?: unknown };
    const ph = physicsNode(spec, ctx.physicsId) as { settings?: { T0?: unknown } };
    if (!start && ph.settings?.T0 === undefined) throw new Error('heat: a time study needs physics settings.T0 (initial temperature)');
    const method = st.method;
    if (method !== 'bdf1' && method !== 'bdf2' && method !== 'crank-nicolson') throw new Error(`heat: time method '${method}' is not implemented (bdf1, bdf2, crank-nicolson)`);
    p.rhoCp = Float64Array.from(values.rho!, (v, c) => v * values.cp![c]!);
    p.transient = {
      t0: qty(spec, st.start, 'study.start'), t1: qty(spec, st.stop, 'study.stop'), dt: qty(spec, st.dt ?? st.step, 'study.dt'),
      T0: start ?? f(ph.settings!.T0, 'settings.T0', 'space'), method,
      ...(st.output ? { save: st.output.map((o, i) => qty(spec, o, `study.output[${i}]`)) } : {}),
      ...(st.growth !== undefined ? { growth: st.growth } : {}), ...(st.dtMax !== undefined ? { dtMax: qty(spec, st.dtMax, 'study.dtMax') } : {}),
    };
  }
  return p;
}

/** The solution of the stationary study that a time study starts from: solved here, on the same mesh and with the same coupled input. */
async function startState(ctx: RunContext): Promise<{ T: Float64Array; notes: string[] } | null> {
  const id = ctx.study.type === 'time' ? (ctx.study.settings as { startFrom?: string } | undefined)?.startFrom : undefined;
  if (id === undefined) return null;
  const spec = ctx.spec as Spec, study = (spec.studies ?? []).find((s) => s.id === id) as RunContext['study'] | undefined, why = startReason(spec, ctx.study, ctx.physicsId);
  if (why || !study) throw new Error(`heat: ${why}`);
  const { balance: _b, response: _r, ...p } = heatProblemFromContext({ ...ctx, study, progress: () => {} });
  try {
    const s = await withStudySolver(study, 'heat', () => solveHeat(p)), T0 = (physicsNode(spec, ctx.physicsId) as { settings?: { T0?: unknown } }).settings?.T0;
    return { T: s.T, notes: [`the time study '${ctx.study.id}' starts from the solution of the stationary study '${id}' (${Number(s.scalars.T_min!.value.toPrecision(6))} to ${Number(s.scalars.T_max!.value.toPrecision(6))} K)${T0 !== undefined ? '; T0 of the physics is not used' : ''}`, ...(s.notes ?? []).map((q) => `${id}: ${q}`)] };
  } catch (e) { throw new Error(`the stationary study '${id}', from which '${ctx.study.id}' starts, gives no solution: ${(e as Error).message}`, { cause: e }); }
}

export const heatModule: PhysicsModule = {
  type: 'heat',
  dims: ['2d', '2d-axisym', '3d'],
  readiness(spec, physicsId, study) {
    const reasons: string[] = [];
    try {
      const ph = physicsNode(spec as Spec, physicsId);
      if (study) reasons.push(...harmonicReasons(spec as Spec, physicsId, solvedStudy(spec as Spec, study)));
      if (!ph.select?.length) reasons.push('physics has no domain selection');
      const types = new Set(['temperature', 'heat-flux', 'convection', 'surface-radiation', 'insulation', 'heat-source', 'inlet', 'heat-exchange', 'flow']);
      for (const b of (ph.bcs ?? [])) if (!types.has(b.type)) reasons.push(`unsupported condition '${b.type}'`);
      for (const st of (spec as Spec).studies ?? []) {
        const s = st as { type: string; physics?: string[]; settings?: { method?: string } };
        if (s.type === 'time' && (!s.physics || s.physics.includes(physicsId)) && s.settings?.method === 'generalized-alpha') reasons.push(`study '${(st as { id: string }).id}': generalized-alpha is not implemented for heat (bdf1, bdf2, crank-nicolson)`);
      }
      reasons.push(...heatReasons(spec as Spec, physicsId));
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) {
    ctx.progress('assemble', 0);
    const spec = ctx.spec as Spec, no = harmonicReasons(spec, ctx.physicsId, ctx.study);
    if (no.length) throw new Error(`heat: ${no.join('; ')}`);
    const start = await startState(ctx), p = heatProblemFromContext(ctx, start?.T), sine = bcsOf(spec, ctx.physicsId).filter((b) => b.settings?.amplitude !== undefined);
    const s: Solution & { notes?: string[] } = ctx.study.type === 'frequency'
      ? await solveHarmonic(p, (ctx.study.settings as { values: unknown[] }).values.map((v, i) => qty(spec, v, `study.values[${i}]`)), (...a) => ctx.progress(...a)) : await solveHeat(p);
    if (start) s.notes = [...start.notes, ...(s.notes ?? [])];
    if (ctx.study.type !== 'frequency' && sine.length) s.notes = [...(s.notes ?? []), `mean state: the amplitude of ${sine.map((b) => `'${b.id}'`).join(', ')} is read by a frequency study only`];
    ctx.progress('done', 1);
    return s;
  },
};
