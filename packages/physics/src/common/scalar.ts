// SPDX-License-Identifier: GPL-3.0-or-later
// Generic scalar H1 finite elements on C2 meshes (Lagrange P1/P2 on triangles and tets, Q1 on hexes; isoparametric):
//   K_ab = int k grad N_a . grad N_b w dV,  M_ab = int m N_a N_b w dV,  F_a = int f N_a w dV,
// with w = 1 (2D per unit depth, 3D) or w = r (axisymmetric meridional (r, z) plane, r = x coordinate). Facet terms
// R_ab = int h N_a N_b w dS and G_a = int g N_a w dS (Robin / flux). Every mesh node is a DOF (tri6 / tet10 nodes
// included). Solves: supernodal Cholesky (@amp/core la/sparse), or AMG-preconditioned CG on request.

import type { Mesh, SolverRecord } from '@amp/spec/types';
import { analyze, blockElementSlots, blockPattern, buildElementPattern, elementSlots, entryIndex, SparseCholesky } from '@amp/core/la/sparse';
import { buildAMG } from '@amp/core/la/amg';
import { hear, tellIterative, unheard, withinLimit } from './memory.ts';
import { NPC, nCells, nNodes } from './mesh.ts';
import { RESIDUAL, track } from './convergence.ts';
import { defaultRule, facetJac, gatherX, physGrad, shapeTable, type ShapeTable } from './lagrange.ts';

export interface Csr { n: number; rowptr: Int32Array; colidx: Int32Array; nnz: number }

export interface CellCoef {
  /** isotropic diffusion coefficient per cell */
  k?: Float64Array;
  /** mass coefficient per cell */
  m?: Float64Array;
  /** volume source per cell */
  f?: Float64Array;
  /** volume source as a function of the physical point (used instead of f when given; cell index for masks) */
  fFn?: (x: Float64Array, cell: number) => number;
  /** cells taking part (default all) */
  mask?: Uint8Array;
  /** extra weight: 'r' multiplies by the radius (axisym), 'invr' by 1/r */
  weight?: 'none' | 'r';
  /** integrand degree for the default rule (default 2 * order + 1 for curved P2 safety) */
  degree?: number;
}

export interface Assembled { pat: Csr; K?: Float64Array; M?: Float64Array; F?: Float64Array; active: Uint8Array }

export function cellOrder(m: Mesh): 1 | 2 {
  const t = m.cells.type;
  return t === 'tri6' || t === 'tet10' ? 2 : 1;
}

let patCache: WeakMap<Int32Array, Csr> = new WeakMap();

/** CSR pattern of the cell connectivity (cached per conn array). */
export function cellPattern(m: Mesh): Csr {
  const hit = patCache.get(m.cells.conn);
  if (hit) return hit;
  const p = buildElementPattern(nNodes(m), m.cells.conn, NPC[m.cells.type]) as Csr;
  patCache.set(m.cells.conn, p);
  return p;
}
export function clearPatternCache(): void { patCache = new WeakMap(); blockCache = new WeakMap(); }

let blockCache: WeakMap<Csr, Map<number, Csr>> = new WeakMap();

/** Block pattern of the cell connectivity (DOF = node * bs + component; core blockPattern), cached per node pattern and bs. */
export function cellBlockPattern(m: Mesh, bs: number): Csr {
  const node = cellPattern(m);
  let byBs = blockCache.get(node);
  if (!byBs) { byBs = new Map(); blockCache.set(node, byBs); }
  let p = byBs.get(bs);
  if (!p) { p = blockPattern(node, bs) as Csr; byBs.set(bs, p); }
  return p;
}

/**
 * Element-to-CSR slot map of a block pattern with the core blockPattern layout over the cells (cellBlockPattern, or an
 * equal pattern built elsewhere): nd^2 slots per cell, nd = k bs, local DOF bs a + c (row-major). Derived from the node
 * slots without a search per entry (DevLog-033 O6, DevLog-045); cached on `pat`.
 */
export function cellBlockSlots(m: Mesh, pat: Csr, bs: number): Int32Array {
  return blockElementSlots(cellPattern(m), pat, m.cells.conn, NPC[m.cells.type], bs) as Int32Array;
}

const facetSlotCache: WeakMap<readonly number[], { pat: Csr; conn: Int32Array; slots: Int32Array }> = new WeakMap();

/**
 * CSR slots (k^2 per listed facet, row-major) of the facets' nodes in `pat`, cached per facets array and pattern, so
 * repeated facet assemblies (Newton, time steps) search once. Throws when an entry is not in the pattern.
 */
export function facetSlots(mesh: Mesh, pat: Csr, facets: readonly number[]): Int32Array {
  const hit = facetSlotCache.get(facets);
  if (hit && hit.pat === pat && hit.conn === mesh.facets.conn) return hit.slots;
  const k = NPC[mesh.facets.type], conn = mesh.facets.conn;
  const slots = new Int32Array(k * k * facets.length);
  facets.forEach((f, i) => {
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
      const z = entryIndex(pat, conn[k * f + a]!, conn[k * f + b]!) as number;
      if (z < 0) throw new Error(`CSR entry (${conn[k * f + a]}, ${conn[k * f + b]}) not in pattern`);
      slots[k * k * i + k * a + b] = z;
    }
  });
  facetSlotCache.set(facets, { pat, conn, slots });
  return slots;
}

/** Volume assembly of K (if k), M (if m), F (if f). */
export function assembleCells(mesh: Mesh, c: CellCoef, rule?: ReturnType<typeof defaultRule>): Assembled {
  const type = mesh.cells.type, dim = mesh.dim, k = NPC[type];
  const nc = nCells(mesh), nn = nNodes(mesh);
  const pat = cellPattern(mesh);
  const slots = elementSlots(pat, mesh.cells.conn, k) as Int32Array;
  const ord = cellOrder(mesh);
  const r = rule ?? defaultRule(type, c.degree ?? (type === 'hex8' ? 3 : 2 * ord + (c.weight === 'r' ? 1 : 0)));
  const t = shapeTable(type, r);
  const K = c.k ? new Float64Array(pat.nnz) : undefined;
  const M = c.m ? new Float64Array(pat.nnz) : undefined;
  const F = c.f || c.fFn ? new Float64Array(nn) : undefined;
  const P = new Float64Array(dim);
  const active = new Uint8Array(nn);
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim);
  const Ke = new Float64Array(k * k), Me = new Float64Array(k * k), Fe = new Float64Array(k);
  const axi = c.weight === 'r';
  for (let e = 0; e < nc; e++) {
    if (c.mask && !c.mask[e]) continue;
    gatherX(mesh.nodes, dim, mesh.cells.conn, e, k, X);
    Ke.fill(0); Me.fill(0); Fe.fill(0);
    const ke = c.k ? c.k[e]! : 0, me = c.m ? c.m[e]! : 0, fe = c.f ? c.f[e]! : 0;
    for (let q = 0; q < r.n; q++) {
      const det = physGrad(t, q, X, dim, G);
      let w = det * r.wts[q]!;
      if (axi) { let rr = 0; for (let a = 0; a < k; a++) rr += t.N[q * k + a]! * X[dim * a]!; w *= rr; }
      const Nq = t.N.subarray(q * k, q * k + k);
      let fq = fe;
      if (c.fFn) { P.fill(0); for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) P[d]! += Nq[a]! * X[dim * a + d]!; fq = c.fFn(P, e); }
      for (let a = 0; a < k; a++) {
        if (F) Fe[a]! += fq * Nq[a]! * w;
        for (let b = a; b < k; b++) {
          if (K) { let s = 0; for (let d = 0; d < dim; d++) s += G[dim * a + d]! * G[dim * b + d]!; Ke[k * a + b]! += ke * s * w; }
          if (M) Me[k * a + b]! += me * Nq[a]! * Nq[b]! * w;
        }
      }
    }
    const base = k * k * e;
    for (let a = 0; a < k; a++) {
      active[mesh.cells.conn[k * e + a]!] = 1;
      if (F) F[mesh.cells.conn[k * e + a]!]! += Fe[a]!;
      for (let b = 0; b < k; b++) {
        const v = a <= b ? k * a + b : k * b + a;
        if (K) K[slots[base + k * a + b]!]! += Ke[v]!;
        if (M) M[slots[base + k * a + b]!]! += Me[v]!;
      }
    }
  }
  return { pat, ...(K ? { K } : {}), ...(M ? { M } : {}), ...(F ? { F } : {}), active };
}

/** Facet shape table for the mesh's facet type. */
export function facetTable(mesh: Mesh, degree = 5): ShapeTable {
  return shapeTable(mesh.facets.type, defaultRule(mesh.facets.type, degree));
}

/**
 * Facet integrals over the listed facets: adds h N_a N_b w dS into Kval (CSR slots of pat), g N_a w dS into F.
 * h, g given per listed facet (arrays aligned with `facets`) or as constants; or as functions of the quadrature point.
 */
export function assembleFacets(mesh: Mesh, pat: Csr, facets: readonly number[], o: {
  h?: number | ((x: Float64Array, f: number) => number); g?: number | ((x: Float64Array, f: number) => number);
  Kval?: Float64Array; F?: Float64Array; weight?: 'none' | 'r';
}): void {
  const dim = mesh.dim, type = mesh.facets.type, k = NPC[type];
  const t = facetTable(mesh, 2 * (cellOrder(mesh)) + 2);
  const X = new Float64Array(k * dim), P = new Float64Array(dim);
  const nodes = new Int32Array(k);
  const He = new Float64Array(k * k), Ge = new Float64Array(k);
  const slots = o.Kval && o.h !== undefined ? facetSlots(mesh, pat, facets) : null;
  let fi = -1;
  for (const f of facets) {
    fi++;
    for (let a = 0; a < k; a++) nodes[a] = mesh.facets.conn[k * f + a]!;
    gatherX(mesh.nodes, dim, mesh.facets.conn, f, k, X);
    He.fill(0); Ge.fill(0);
    for (let q = 0; q < t.rule.n; q++) {
      let w = facetJac(t, q, X, dim) * t.rule.wts[q]!;
      P.fill(0);
      for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) P[d]! += t.N[q * k + a]! * X[dim * a + d]!;
      if (o.weight === 'r') w *= P[0]!;
      const hv = o.h === undefined ? 0 : typeof o.h === 'number' ? o.h : o.h(P, f);
      const gv = o.g === undefined ? 0 : typeof o.g === 'number' ? o.g : o.g(P, f);
      for (let a = 0; a < k; a++) {
        const Na = t.N[q * k + a]!;
        Ge[a]! += gv * Na * w;
        if (hv !== 0) for (let b = 0; b < k; b++) He[k * a + b]! += hv * Na * t.N[q * k + b]! * w;
      }
    }
    if (o.F) for (let a = 0; a < k; a++) o.F[nodes[a]!]! += Ge[a]!;
    if (slots) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) o.Kval![slots[k * k * fi + k * a + b]!]! += He[k * a + b]!;
  }
}

/** CSR slot of (i, j) by binary search (throws if absent). */
export function entry(p: Csr, i: number, j: number): number {
  let lo = p.rowptr[i]!, hi = p.rowptr[i + 1]! - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, c = p.colidx[mid]!;
    if (c === j) return mid;
    if (c < j) lo = mid + 1; else hi = mid - 1;
  }
  throw new Error(`CSR entry (${i}, ${j}) not in pattern`);
}

export function matVec(p: Csr, val: Float64Array, x: Float64Array, out: Float64Array): Float64Array {
  for (let i = 0; i < p.n; i++) {
    let s = 0;
    for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) s += val[q]! * x[p.colidx[q]!]!;
    out[i] = s;
  }
  return out;
}

/** Restrict a CSR matrix to the rows/columns with free[i] = 1. */
export function restrict(p: Csr, val: Float64Array | null, free: Uint8Array): { pat: Csr; val: Float64Array; map: Int32Array; inv: Int32Array; src: Int32Array } {
  const n = p.n, map = new Int32Array(n).fill(-1);
  let nf = 0;
  for (let i = 0; i < n; i++) if (free[i]) map[i] = nf++;
  const inv = new Int32Array(nf);
  for (let i = 0; i < n; i++) if (map[i]! >= 0) inv[map[i]!] = i;
  const rowptr = new Int32Array(nf + 1);
  let nnz = 0;
  for (let i = 0; i < n; i++) {
    if (map[i]! < 0) continue;
    for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) if (map[p.colidx[q]!]! >= 0) nnz++;
    rowptr[map[i]! + 1] = nnz;
  }
  const colidx = new Int32Array(nnz), v = new Float64Array(nnz), src = new Int32Array(nnz);
  let z = 0;
  for (let i = 0; i < n; i++) {
    if (map[i]! < 0) continue;
    for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) {
      const c = map[p.colidx[q]!]!;
      if (c >= 0) { colidx[z] = c; if (val) v[z] = val[q]!; src[z] = q; z++; }
    }
  }
  return { pat: { n: nf, rowptr, colidx, nnz }, val: v, map, inv, src };
}

export interface LinearStats { solver: string; dof: number; nnz: number; iterations?: number; residual?: number; factorMs?: number; solveMs?: number }

// ---------------------------------------------------------------------------------- linear solver from the study (S4)

/**
 * run.solver of a merged multiphysics solution (driver): byPhysics = the per-physics records (keyed like
 * stats.byPhysics); the top-level record is 'direct' with nulls when every record is direct, else the first iterative
 * kind in solve order with the maxima of rtol, iterations and residual over the records of that kind.
 */
export function mergeSolverRecords(byPhysics: ReadonlyArray<readonly [string, SolverRecord | undefined]>): (SolverRecord & { byPhysics: Record<string, SolverRecord> }) | undefined {
  const got = byPhysics.filter((x): x is readonly [string, SolverRecord] => !!x[1]).map(([k, r]) => [k, { kind: r.kind, rtol: r.rtol, iterations: r.iterations, residual: r.residual }] as const);
  if (!got.length) return undefined;
  const it = got.map((x) => x[1]).filter((r) => r.kind !== 'direct');
  const kind = it[0]?.kind;
  const same = it.filter((r) => r.kind === kind);
  const mx = (f: (r: SolverRecord) => number | null) => { const v = same.map(f).filter((x): x is number => x !== null); return v.length ? Math.max(...v) : null; };
  const top: SolverRecord = kind ? { kind, rtol: mx((r) => r.rtol), iterations: mx((r) => r.iterations), residual: mx((r) => r.residual) } : { kind: 'direct', rtol: null, iterations: null, residual: null };
  return { ...top, byPhysics: Object.fromEntries(got) };
}

/** Study-level linear solver setting (stationary study `settings.solver`, DevLog-045). */
export type SolverSetting = 'direct' | 'amg-pcg' | 'auto';
/**
 * Physics types whose SpdSolver follows the study setting: the scalar SPD problems (scalar smoothed-aggregation AMG) and
 * static elasticity (smoothed aggregation with the rigid-body near-nullspace, la/amg-sa.mjs, DevLog-060). Eigen
 * studies are not affected (their solver setting belongs to the eigen solve).
 */
export const STUDY_SOLVER_TYPES: readonly string[] = ['heat', 'electrostatics', 'currents', 'elastic'];
/**
 * 'auto' rule (measured, DevLog-045 s.3.3): the direct factor's cost per DOF (symbolic flops / n, from the AMD analysis the
 * direct path needs anyway) against AMG-PCG's roughly constant cost per DOF. Break-even measured near 3e5 flop/DOF
 * (3D tet10 heat, 15.6k-node pattern: 2.7e5 flop/DOF, direct and AMG-PCG within 10 %; 35.9k: 7.6e5, AMG-PCG 2.2x faster
 * in the solver stages; 2D tri6 646k: 4.0e4, direct 3.8x faster). AMG-PCG also when the factor would exceed
 * AUTO_MAX_FACTOR_BYTES.
 */
export const AUTO_FLOPS_PER_DOF = 3e5;
/** 'auto': AMG-PCG when the direct factor L would need more bytes than this (browser memory budget). */
export const AUTO_MAX_FACTOR_BYTES = 2 ** 30;

/**
 * Memory of a run with AMG-PCG, bytes, the assembly of the matrix included. Measured 2027-01-01 (peak of the process over that with the
 * prepared model): scalar problems 120 to 224 bytes per entry for 9 to 1 million entries, which the formula gives to -7 and +9 %;
 * elasticity with quadratic elements, whose coarse levels are small, 65 to 82.
 */
export const amgBytes = (nnz: number, elastic: boolean): number => (elastic ? 80 * nnz : 120 * nnz + 1e8);

/** The 'auto' choice for a pattern with n rows and a symbolic analysis giving flops and nnzL. */
export function autoSolverChoice(n: number, flops: number, nnzL: number): { kind: 'cholesky' | 'amg-pcg'; reason: string } {
  const fpd = flops / Math.max(n, 1), bytes = 8 * nnzL;
  if (bytes > AUTO_MAX_FACTOR_BYTES) return { kind: 'amg-pcg', reason: `direct factor ${(bytes / 2 ** 20).toFixed(0)} MiB > ${AUTO_MAX_FACTOR_BYTES / 2 ** 20} MiB` };
  if (fpd >= AUTO_FLOPS_PER_DOF) return { kind: 'amg-pcg', reason: `direct factor ${fpd.toExponential(2)} flop/DOF >= ${AUTO_FLOPS_PER_DOF.toExponential(0)}` };
  return { kind: 'cholesky', reason: `direct factor ${fpd.toExponential(2)} flop/DOF < ${AUTO_FLOPS_PER_DOF.toExponential(0)}` };
}
/** AMG-PCG stops after 2000 iterations; a result whose relative residual is above rtol but within this factor of it is
 *  accepted (withStudySolver states it in a solution note), above it is an error. */
export const PCG_ACCEPT_FACTOR = 10;
/** Default relative residual of the study-selected AMG-PCG (||b - A x|| / ||b||). */
export const STUDY_AMG_RTOL = 1e-10;

interface SolveRecord { kind: 'cholesky' | 'amg-pcg'; dof: number; rtol?: number; iterations?: number; residual?: number; reason?: string; /** run.solver only (not in the study-setting note) */ silent?: boolean }

/**
 * Machine-readable record (C5 RunRecord.solver) of the linear solves of one module run: 'amg-pcg' when any solve was
 * iterative (rtol, iterations and residual: the maxima over the iterative solves), else 'direct' with nulls.
 */
export function solverRecordOf(records: ReadonlyArray<{ kind: 'cholesky' | 'amg-pcg'; rtol?: number; iterations?: number; residual?: number }>): SolverRecord {
  const it = records.filter((r) => r.kind === 'amg-pcg');
  if (!it.length) return { kind: 'direct', rtol: null, iterations: null, residual: null };
  return {
    kind: 'amg-pcg', rtol: it.some((r) => r.rtol !== undefined) ? Math.max(...it.map((r) => r.rtol ?? 0)) : null,
    iterations: Math.max(...it.map((r) => r.iterations ?? 0)), residual: Math.max(...it.map((r) => r.residual ?? 0)),
  };
}
interface Ambient { setting: SolverSetting | null; rtol: number; records: SolveRecord[] }
let ambient: Ambient | null = null;

/** What the study asks of linear solves: its setting, and a tolerance when it gives its own (for the solver on the graphics processor). */
export const askedSolver = (): { setting: SolverSetting | null; rtol?: number } => ({ setting: ambient?.setting ?? null, ...(ambient && ambient.rtol !== STUDY_AMG_RTOL ? { rtol: ambient.rtol } : {}) });
/** Adds a solve that did not go through SpdSolver to the record of the run. */
export function recordSolve(r: { dof: number; iterations: number; residual: number; rtol?: number }): void { ambient?.records.push({ kind: 'amg-pcg', ...r, silent: true }); }

/** The `solver` / `rtol` settings of a study node (undefined when absent; throws on a bad value). */
export function studySolverSetting(study: { settings?: unknown } | null | undefined): { solver: SolverSetting; rtol: number } | undefined {
  const s = (study?.settings ?? {}) as { solver?: unknown; rtol?: unknown };
  if (s.solver === undefined) return undefined;
  if (s.solver !== 'direct' && s.solver !== 'amg-pcg' && s.solver !== 'auto') throw new Error(`study solver '${String(s.solver)}': expected direct, amg-pcg or auto`);
  const rtol = s.rtol === undefined ? STUDY_AMG_RTOL : Number(s.rtol);
  if (!(rtol > 0 && rtol < 1)) throw new Error(`study rtol ${String(s.rtol)}: expected 0 < rtol < 1`);
  return { solver: s.solver, rtol };
}

/**
 * Run one physics module under the study's linear solver setting (driver hook, DevLog-045). For heat, electrostatics and
 * currents with `settings.solver` on the study, every SpdSolver the module creates with its default kind ('cholesky')
 * follows the setting: 'direct' (Cholesky), 'amg-pcg' (AMG-preconditioned CG to `settings.rtol`, default
 * STUDY_AMG_RTOL), 'auto' (autoSolverChoice on the AMD symbolic analysis: AMG-PCG when the direct factor costs
 * >= AUTO_FLOPS_PER_DOF flop per DOF or needs > AUTO_MAX_FACTOR_BYTES, else direct). The solution's stats.solver,
 * stats.residual and a note report the solver, tolerance, iterations and achieved relative residual. Without the
 * setting, or for other physics, the module runs unchanged. For these physics (outside eigen studies) the run record
 * gets `run.solver` (solverRecordOf over every SpdSolver the module created; with or without the setting). The setting is held in module state for the duration of
 * run(): one run at a time per JS realm (true for the worker and the eval harness's worker per case).
 */
export async function withStudySolver<T>(study: { settings?: unknown } | null | undefined, physicsType: string | undefined, run: () => Promise<T>): Promise<T> {
  if (!physicsType || !STUDY_SOLVER_TYPES.includes(physicsType) || (study as { type?: string } | null | undefined)?.type === 'eigen') return run();
  const st = studySolverSetting(study);
  const prev = ambient;
  // without a study setting the ambient only records the module's own choices (run.solver), nothing is switched
  const amb: Ambient = { setting: st?.solver ?? null, rtol: st?.rtol ?? STUDY_AMG_RTOL, records: [] };
  ambient = amb;
  let sol: T;
  try { sol = await run(); } finally { ambient = prev; }
  const recs = amb.records.filter((r) => !r.silent);
  const amg = recs.filter((r) => r.kind === 'amg-pcg');
  const o = sol as unknown as { stats?: { solver?: string; residual?: number }; notes?: string[]; run?: { solver?: SolverRecord } };
  if (o && o.run && amb.records.length) o.run.solver = solverRecordOf(amb.records);
  // AMG-PCG accepts a result up to PCG_ACCEPT_FACTOR x rtol (SpdSolver.pcg); a solve that stopped above rtol is stated
  // (DevLog-066), with or without a study setting; run.solver.residual keeps the achieved value
  const missed = amb.records.filter((r) => r.kind === 'amg-pcg' && r.rtol !== undefined && (r.residual ?? 0) > r.rtol);
  if (o && missed.length) {
    const worst = missed.reduce((a, r) => ((r.residual ?? 0) / r.rtol! > (a.residual ?? 0) / a.rtol! ? r : a));
    o.notes = [...(o.notes ?? []), `linear solver: AMG-PCG stopped above its tolerance in ${missed.length} solve(s) (worst: relative residual ${(worst.residual ?? 0).toExponential(2)} after ${worst.iterations ?? 0} iterations, rtol ${worst.rtol}, ${worst.dof} DOF); results accepted up to ${PCG_ACCEPT_FACTOR} x rtol`];
  }
  if (!st) return sol;
  if (o && o.stats && recs.length) {
    const maxDof = Math.max(...recs.map((r) => r.dof));
    const why = [...new Set(recs.map((r) => r.reason).filter(Boolean))];
    const head = `linear solver (study setting '${st.solver}'${why.length ? `; ${why.join('; ')}` : ''})`;
    let note: string;
    if (amg.length) {
      const it = amg.map((r) => r.iterations ?? 0), res = Math.max(...amg.map((r) => r.residual ?? 0));
      note = `${head}: amg-pcg, rtol ${st.rtol}, ${amg.length} solve(s), iterations ${Math.min(...it)}-${Math.max(...it)}, max relative residual ${res.toExponential(2)}, ${maxDof} DOF`;
      o.stats.solver = `${String(o.stats.solver ?? '').replace(/^cholesky/, 'amg-pcg')} (rtol ${st.rtol})`;
      o.stats.residual = Math.max(o.stats.residual ?? 0, res);
    } else note = `${head}: direct (Cholesky), ${maxDof} DOF`;
    o.notes = [...(o.notes ?? []), note];
  }
  return sol;
}

/** A symmetric preconditioner (one cycle: x = M^-1 b, x overwritten) and its level sizes. */
export interface Preconditioner { cycle: (b: Float64Array, x: Float64Array) => unknown; levels: { n: number; nnz: number }[] }

/**
 * Reusable SPD solver on a fixed restricted pattern: Cholesky (default) or AMG-PCG. With `o.amg` (vector
 * problems, e.g. elasticity: smoothed aggregation with the rigid-body modes, la/amg-sa.mjs) AMG-PCG uses the
 * preconditioner it builds from the matrix; without it, the scalar smoothed aggregation (la/amg.mjs, constant vector).
 */
export class SpdSolver {
  pat: Csr;
  kind: 'cholesky' | 'amg-pcg';
  private chol: SparseCholesky | null = null;
  private amg: Preconditioner | null = null;
  private val: Float64Array | null = null;
  private rec: SolveRecord | null = null;
  private amgBuild: ((A: Csr & { val: Float64Array }) => Preconditioner) | undefined;
  lastIterations = 0;
  lastResidual = 0;
  /** worst iteration count and relative residual over all solves of this object (AMG-PCG only) */
  maxIterations = 0;
  maxResidual = 0;
  rtol: number;
  /** AMG hierarchy sizes of the last factor() (AMG-PCG only) */
  get amgLevels(): { n: number; nnz: number }[] { return this.amg ? this.amg.levels : []; }
  constructor(pat: Csr, kind: 'cholesky' | 'amg-pcg' = 'cholesky', rtol = 1e-11, o: { amg?: (A: Csr & { val: Float64Array }) => Preconditioner } = {}) {
    this.pat = pat; this.kind = kind; this.rtol = rtol; this.amgBuild = o.amg;
    // study setting (withStudySolver): applies when the module asked for its default
    if (ambient && ambient.setting && kind === 'cholesky') {
      let useAmg = ambient.setting === 'amg-pcg', reason: string | undefined;
      if (ambient.setting === 'auto') {
        const sym = unheard(() => analyze(pat));
        const c = autoSolverChoice(pat.n, Number(sym.flops), Number(sym.nnzL)), by = withinLimit(sym, amgBytes(pat.nnz, !!o.amg), c.kind === 'cholesky');
        useAmg = !by.direct; reason = `auto: ${by.why || c.reason}`;
        if (!useAmg) { this.sym = sym; hear(sym); }   // reused by the direct factor (same AMD analysis SparseCholesky would compute)
      }
      if (useAmg) { this.kind = 'amg-pcg'; this.rtol = ambient.rtol; }
      this.rec = { kind: this.kind, dof: pat.n, ...(useAmg ? { rtol: this.rtol } : {}), ...(reason ? { reason } : {}) };
      ambient.records.push(this.rec);
    } else if (ambient) {
      // recorded for run.solver only (module's own kind; no setting, or an explicit kind)
      this.rec = { kind: this.kind, dof: pat.n, ...(this.kind === 'amg-pcg' ? { rtol: this.rtol } : {}), silent: true };
      ambient.records.push(this.rec);
    }
    if (this.kind === 'amg-pcg') tellIterative(pat.n, amgBytes(pat.nnz, !!o.amg), pat.nnz);
  }
  private sym: ReturnType<typeof analyze> | null = null;
  factor(val: Float64Array): void {
    this.val = val;
    if (this.kind === 'cholesky') {
      if (!this.chol) this.chol = this.sym ? new SparseCholesky(this.pat, null, { sym: this.sym }) : new SparseCholesky(this.pat);
      if (!this.chol.factor(val)) throw new Error('Cholesky: matrix not positive definite');
    } else if (this.amgBuild) {
      // a singular (under-constrained) system is an error here as on the direct path (DevLog-066)
      try { this.amg = this.amgBuild({ ...this.pat, val }); }
      catch (e) { const msg = (e as Error).message; throw new Error(/singular/.test(msg) ? `AMG-PCG: matrix not positive definite (${msg.replace(/^amg-sa: /, '')})` : msg); }
    } else {
      this.amg = buildAMG({ ...this.pat, val });
    }
  }
  get nnzL(): number { return this.chol ? Number(this.chol.nnzL) : 0; }
  solve(b: Float64Array, x0?: Float64Array): Float64Array {
    if (this.kind === 'cholesky') return this.chol!.solve(b, new Float64Array(b.length)) as Float64Array;
    return this.pcg(b, x0);
  }
  private pcg(b: Float64Array, x0?: Float64Array): Float64Array {
    const n = this.pat.n, A = this.val!;
    const x = x0 ? Float64Array.from(x0) : new Float64Array(n);
    const r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), q = new Float64Array(n);
    matVec(this.pat, A, x, q);
    let bn = 0;
    for (let i = 0; i < n; i++) { r[i] = b[i]! - q[i]!; bn += b[i]! * b[i]!; }
    bn = Math.sqrt(bn) || 1;
    z.fill(0); this.amg!.cycle(r, z);
    p.set(z);
    let rz = 0; for (let i = 0; i < n; i++) rz += r[i]! * z[i]!;
    let it = 0, rn = 0;
    const tr = track('linear', 'Conjugate gradients', RESIDUAL)?.begin(this.rtol);
    for (; it < 2000; it++) {
      rn = 0; for (let i = 0; i < n; i++) rn += r[i]! * r[i]!;
      rn = Math.sqrt(rn);
      tr?.push(rn / bn);
      if (rn <= this.rtol * bn) break;
      matVec(this.pat, A, p, q);
      let pq = 0; for (let i = 0; i < n; i++) pq += p[i]! * q[i]!;
      const al = rz / pq;
      for (let i = 0; i < n; i++) { x[i]! += al * p[i]!; r[i]! -= al * q[i]!; }
      z.fill(0); this.amg!.cycle(r, z);
      let rz2 = 0; for (let i = 0; i < n; i++) rz2 += r[i]! * z[i]!;
      const be = rz2 / rz; rz = rz2;
      for (let i = 0; i < n; i++) p[i] = z[i]! + be * p[i]!;
    }
    tr?.end(rn <= this.rtol * bn);
    this.lastIterations = it; this.lastResidual = rn / bn;
    this.maxIterations = Math.max(this.maxIterations, it); this.maxResidual = Math.max(this.maxResidual, rn / bn);
    if (this.rec) { this.rec.iterations = Math.max(this.rec.iterations ?? 0, it); this.rec.residual = Math.max(this.rec.residual ?? 0, rn / bn); }
    if (rn > this.rtol * bn * PCG_ACCEPT_FACTOR) throw new Error(`AMG-PCG did not converge: relres ${rn / bn} after ${it} iterations`);
    return x;
  }
}

/** Solution.stats entries of iterative solves: worst iteration count and relative residual (empty for direct solves). */
export function pcgStats(...solvers: SpdSolver[]): { iterations?: number; residual?: number } {
  const it = solvers.filter((s) => s.kind === 'amg-pcg');
  return it.length ? { iterations: Math.max(...it.map((s) => s.maxIterations)), residual: Math.max(...it.map((s) => s.maxResidual)) } : {};
}

/**
 * Dirichlet elimination: given full K (on pat), F, fixed flags and values, returns the restricted system
 * (K_ff, F_f - K_fc u_c) and a function lifting a free solution to the full vector.
 */
export function eliminate(pat: Csr, K: Float64Array, F: Float64Array, fixed: Uint8Array, uFixed: Float64Array) {
  const n = pat.n, free = new Uint8Array(n);
  for (let i = 0; i < n; i++) free[i] = fixed[i] ? 0 : 1;
  const R = restrict(pat, K, free);
  const b = new Float64Array(R.pat.n);
  for (let i = 0; i < n; i++) {
    const fi = R.map[i]!;
    if (fi < 0) continue;
    let s = F[i]!;
    for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) { const c = pat.colidx[q]!; if (fixed[c]) s -= K[q]! * uFixed[c]!; }
    b[fi] = s;
  }
  const lift = (uf: Float64Array): Float64Array => {
    const u = new Float64Array(n);
    for (let i = 0; i < n; i++) u[i] = fixed[i] ? uFixed[i]! : uf[R.map[i]!]!;
    return u;
  };
  return { R, b, lift, free };
}
