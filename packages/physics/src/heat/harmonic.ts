// SPDX-License-Identifier: GPL-3.0-or-later
// Heat driven by a sine (frequency study): every value is mean + Re(amplitude exp(j phase) exp(j w t)), and with constant
// k, rho and cp the temperature is T_mean(x) + Re(A(x) exp(j w t)) after the start has died away, with
//   (K + j w M) A = F_amplitude,   A = given amplitude on boundaries of given temperature
// K, M and the load vectors are those of the stationary and time solvers (build in index.ts), so 2D, axisymmetric and 3D
// are the same path. Amplitudes are peak values, time factor exp(+j w t) as in the driven wave and magnetic solvers. T_mean
// is the stationary solution of the mean values. A heat capacity against temperature is read at T_mean, which holds for an
// amplitude that is small against it. What would make the problem nonlinear or depend on time otherwise is
// refused (harmonicReasons before a run, solveHarmonic for problems built in code).

import { covered } from '../common/parts.ts';
import { endDirect, freqSteps, tellDirect, tellStep } from '../common/step-results.ts';
import { analyze } from '@amp/core/la/sparse';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { classifyString, expressionRefs } from '@amp/spec';
import type { RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { NPC, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder, restrict } from '../common/scalar.ts';
import { gatherX } from '../common/lagrange.ts';
import { attachMesh, checkAbort, makeSolution, scalar, StageTimer } from '../common/solution.ts';
import { bcsOf, physicsNode, specReadiness } from '../common/ctx.ts';
import { dependsOnTime, type FieldFn, type FieldValue } from '../common/field.ts';
import { Storage } from './storage.ts';
import { applyDirichlet, build, solveHeat, type HeatBc, type HeatProblem } from './index.ts';

/** Sinusoidal part of a value: peak amplitude (of x) and phase (rad) against cos(w t). */
export interface Sine { amplitude: FieldValue; phase: number }

/** Largest cell, in thermal depths along the gradient of the amplitude, that is accepted without a warning. */
const MAX_CELL_PER_DEPTH = 1;
/** Largest residual, relative to the load, that a solve may leave. */
const LIMIT = 1e-8;
/** Conditions that a frequency study solves; the first four can carry an amplitude. */
export const DRIVEN = ['temperature', 'heat-flux', 'heat-source', 'convection'], LINEAR = [...DRIVEN, 'insulation', 'heat-exchange'];

/** True when a setting (quantity, expression, list) is an expression in `name` that no parameter defines. */
function reads(spec: Spec, v: unknown, name: string): boolean {
  if (Array.isArray(v)) return v.some((x) => reads(spec, x, name));
  const src = typeof v === 'string' ? v : v && typeof v === 'object' && 'expr' in v ? String(v.expr) : null;
  if (src === null || Object.hasOwn(spec.params ?? {}, name) || (typeof v === 'string' && classifyString(v).kind !== 'expr')) return false;
  try { return expressionRefs(src).includes(name); } catch { return false; }   // a broken expression is reported by the validator
}
const K_OF_T = 'a conductivity that depends on temperature is not supported in a frequency study, which is linear', IN_TIME = 'is an expression in the time t. In a frequency study the value is the mean, and the change is given by amplitude and phase; any other course in time needs a time study';

/** Reasons of the heat physics that depend on the type of the chosen study. */
export function harmonicReasons(spec: Spec, id: string, study: StudyNode): string[] {
  const bcs = bcsOf(spec, id), out: string[] = [], sine = bcs.filter((b) => b.settings?.amplitude !== undefined);
  if (study.type === 'time') for (const b of sine) out.push(`condition '${b.id}' has an amplitude, which only a frequency study reads. For the time study '${study.id}' write the sine into the value itself, such as 300[K] + 10[K]*cos(2*pi*f*t)`);
  if (study.type === 'time' || study.type === 'frequency') {
    // materials whose domains all have an entry of heatCapacity need no cp of their own
    const ph = physicsNode(spec, id) as { select?: string[]; settings?: { heatCapacity?: Array<{ select: string[] }> } }, given = (ph.settings?.heatCapacity ?? []).flatMap((e) => e.select), own = (m: { select: string[] }): boolean => covered(spec, m.select, given, ph.select ?? []);
    const need = (keep: boolean, props: string[]): string[] => specReadiness({ ...spec, materials: (spec.materials ?? []).filter((m) => own(m) === keep) } as Spec, id, { props }).filter((r) => r.startsWith('materials.'));
    out.push(...need(false, ['rho', 'cp']), ...need(true, ['rho']));
  }
  if (study.type !== 'frequency') return out;
  const s = (study.settings ?? {}) as { values?: unknown[] }, set = (physicsNode(spec, id) as { settings?: { conductivityOfT?: boolean; conductivity?: Array<{ k?: unknown; along?: unknown }> } }).settings;
  if (!s.values?.length) out.push(`study '${study.id}': heat needs frequencies (settings.values)`);
  if (!sine.length) out.push(`study '${study.id}': no condition of '${id}' has an amplitude, so nothing changes with time. Add amplitude to a ${DRIVEN.slice(0, 3).join(', ')} or ${DRIVEN[3]} condition`);
  for (const b of bcs) if (!LINEAR.includes(b.type)) out.push(`condition '${b.id}' (${b.type}) is not supported in a frequency study: ${b.type === 'surface-radiation' ? 'radiation is not linear in the temperature. Use convection with the coefficient of the small change, 4 emissivity sigma T^3, or a time study' : 'heat carried by a flow is solved in stationary and time studies'}`);
  if (set?.conductivityOfT) out.push(`'${id}': ${K_OF_T}. Remove conductivityOfT (the library value at the stated temperature is then used), or use a time study`);
  if (set?.conductivity?.some((e) => reads(spec, e.k, 'T') || reads(spec, e.along, 'T'))) out.push(`'${id}': ${K_OF_T}. State a constant conductivity, or use a time study`);
  for (const b of bcs) for (const [key, v] of Object.entries(b.settings ?? {})) if (reads(spec, v, 't')) out.push(`condition '${b.id}': ${key} ${IN_TIME}`);
  return out;
}

const times = (v: FieldValue, c: number): FieldValue => (typeof v === 'number' ? v * c : c === 1 ? v : Object.assign((x: ArrayLike<number>, t: number) => c * v(x, t), { time: (v as FieldFn & { time?: boolean }).time }));

/** The problem with every value replaced by the cosine (re) or minus-sine (im) part of its amplitude. */
function partOf(p: HeatProblem, im: boolean): HeatProblem {
  const a = (s?: Sine): FieldValue => (s ? times(s.amplitude, im ? Math.sin(s.phase) : Math.cos(s.phase)) : 0);
  const bcs = p.bcs.map((b): HeatBc => {
    switch (b.type) {
      case 'temperature': return { ...b, T: a(b.sine) };
      case 'heat-flux': return { ...b, q: a(b.sine) };
      case 'convection': return { ...b, T_ext: a(b.sine) };
      case 'insulation': return b;
      default: throw new Error(`heat: the condition '${b.type}' is not supported in a frequency study`);
    }
  });
  const { Q: _q, balance: _b, response: _r, capacity: _c, sources, exchange, ...rest } = p;
  return { ...rest, bcs, ...(sources ? { sources: sources.map((s) => ({ mask: s.mask, Q: a(s.sine) })) } : {}), ...(exchange ? { exchange: exchange.map((e) => ({ ...e, T_ext: 0 })) } : {}),
    transient: { t0: 0, t1: 1, dt: 1, T0: 0 } };   // marks a problem that needs no fixed temperature; nothing is stepped
}

function refuse(p: HeatProblem): void {
  if (!p.rhoCp && !p.capacity) throw new Error('heat: a frequency study needs density and heat capacity (rho, cp)');
  if (p.flow?.length) throw new Error('heat: heat carried by a flow is not supported in a frequency study');
  if (p.conductivity?.laws.some((l) => l.k.some((q) => !q.constant))) throw new Error(`heat: ${K_OF_T}. State a constant conductivity, or use a time study`);
  const values: Array<[string, FieldValue]> = [...(p.sources ?? []).flatMap((s): Array<[string, FieldValue]> => [['a heat source', s.Q], ...(s.sine ? [['the amplitude of a heat source', s.sine.amplitude] as [string, FieldValue]] : [])]), ...(p.exchange ?? []).map((e): [string, FieldValue] => ['the outer temperature of an exchange per volume', e.T_ext])];
  for (const b of p.bcs) {
    if (b.type === 'temperature' || b.type === 'inlet') values.push([`the temperature on ${b.select.join(', ')}`, b.T]);
    if (b.type === 'heat-flux') values.push([`the flux on ${b.select.join(', ')}`, b.q]);
    if (b.type === 'convection') values.push([`the outer temperature on ${b.select.join(', ')}`, b.T_ext]);
    if ('sine' in b && b.sine) values.push([`the amplitude on ${b.select.join(', ')}`, b.sine.amplitude]);
  }
  for (const [what, v] of values) if (dependsOnTime(v)) throw new Error(`heat: ${what} ${IN_TIME}`);
}

export async function solveHarmonic(given: HeatProblem, freqs: readonly number[], progress?: RunContext['progress']): Promise<Solution & { notes?: string[] }> {
  refuse(given);
  // cells with cp(T): nothing here, the mass matrix gets their part once the mean temperature is known
  const cap = given.capacity, p: HeatProblem = cap ? { ...given, rhoCp: Float64Array.from({ length: nCells(given.mesh) }, (_, c) => (cap.cell[c]! >= 0 ? 0 : given.rhoCp?.[c] ?? NaN)) } : given;
  if (!freqs.length || freqs.some((f) => !(f > 0) || !Number.isFinite(f))) throw new Error('heat: a frequency study needs frequencies above 0');
  const timer = new StageTimer(), m = p.mesh, n = nNodes(m), notes: string[] = [];
  const S = build(partOf(p, false), timer), I = build(partOf(p, true), timer), pat = S.pat;
  if (!S.M) throw new Error('heat: a frequency study needs density and heat capacity (rho, cp)');
  const M = S.M, Fr = S.F(0), Fi = I.F(0), Dr = new Float64Array(n), Di = new Float64Array(n);
  applyDirichlet(m, S, Dr, 0); applyDirichlet(m, I, Di, 0);
  const R = restrict(pat, S.K, Uint8Array.from(S.fixed, (f) => (f ? 0 : 1))), nf = R.pat.n;
  const at = (d: number): Float64Array => Float64Array.from(R.inv, (v) => m.nodes[m.dim * v + d]!);
  const sym = timer.time('analyze', () => analyze(R.pat, m.dim === 2 ? { ordering: 'nd', x: at(0), y: at(1) } : {}));

  // the mean state; without anything that holds the temperature there is none (all of the mean heat stays inside)
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1', fields: Solution['fields'] = [], scalars: Solution['scalars'] = {};
  let mean: Float64Array | null = null;
  if (p.balance || p.response?.length) notes.push('energy balance and response are not part of a frequency study');
  try {
    const { balance: _b, response: _r, transient: _t, ...rest } = p, s = await solveHeat(rest);
    mean = s.T; for (const [k, v] of Object.entries(s.timing)) timer.add(k, v);
    fields.push({ name: 'T_mean', unit: 'K', space, components: 1, data: mean });
    scalars.T_mean_max = s.scalars.T_max!; scalars.T_mean_min = s.scalars.T_min!;
  } catch (e) {
    if (!/^heat: nothing fixes the temperature/.test((e as Error).message)) throw e;
    notes.push('no mean temperature: no temperature or convection condition holds it, so only the amplitudes are given');
  }

  if (cap) {
    if (!mean) throw new Error('heat: a heat capacity that depends on temperature is read at the mean temperature, and nothing fixes one here. Add a temperature or convection condition, or state a constant cp');
    const store = new Storage(m, Uint8Array.from(cap.cell, (_, c) => (p.mask && !p.mask[c] ? 0 : 1)), pat, cap); store.add(mean, 1, new Float64Array(n), [M]);
    if (store.bad) throw new Error(`heat: the heat capacity must be positive: ${store.bad} (mean temperature)`);
    if (store.outside) throw new Error(`heat: the mean temperature is outside the range of the heat capacity: ${store.outside}`);
    const k = NPC[m.cells.type];
    for (let c = 0; c < cap.cell.length; c++) if (cap.cell[c]! >= 0 && (!p.mask || p.mask[c])) { let t = 0; for (let a = 0; a < k; a++) t += mean[m.cells.conn[k * c + a]!]! / k; const l = cap.laws[cap.cell[c]!]!; p.rhoCp![c] = l.rho * l.cp.value(t); }   // for the thermal depth
    notes.push('heat capacity: read at the mean temperature of each place, which holds for an amplitude that is small against it');
  }
  const Mf = Float64Array.from(R.src, (z) => M[z]!), grid = freqSteps(freqs);
  let resMax = 0, coarse = 0, coarseAt = '', below = false;
  for (const [i, f] of freqs.entries()) {
    checkAbort(p.signal); progress?.('solve', i / freqs.length, `frequency ${i + 1} of ${freqs.length}`, { of: freqs.length });
    const w = 2 * Math.PI * f, tag = freqs.length > 1 ? `_${i}` : '', re = Float64Array.from(Dr), im = Float64Array.from(Di);
    if (nf) {
      const Aim = Mf.map((v) => w * v), br = new Float64Array(nf), bi = new Float64Array(nf);
      for (let j = 0; j < nf; j++) {
        const v = R.inv[j]!; let r = Fr[v]!, s = Fi[v]!;
        for (let z = pat.rowptr[v]!; z < pat.rowptr[v + 1]!; z++) { const u = pat.colidx[z]!; if (S.fixed[u]) { const a = S.K[z]!, b = w * M[z]!; r -= a * Dr[u]! - b * Di[u]!; s -= a * Di[u]! + b * Dr[u]!; } }
        br[j] = r; bi[j] = s;
      }
      const fac = makeFactor(null, sym);
      timer.time('factor', () => { if (!fac.factor(R.val, Aim).ok) throw new Error(`heat: the system of equations could not be solved at ${f} Hz`); });
      const x = timer.time('solve', () => fac.solveRefined(R.pat, R.val, Aim, br, bi, { maxSteps: 3, tol: 1e-13 }));
      if (!(x.relResidual <= LIMIT) && br.some((v, j) => v !== 0 || bi[j] !== 0)) { tellDirect(grid, i, x.relResidual, LIMIT); throw new Error(`heat: the solution at ${f} Hz is not accurate (relative residual ${x.relResidual.toExponential(1)}). No result is given`); }
      if (Number.isFinite(x.relResidual)) resMax = Math.max(resMax, x.relResidual);
      tellDirect(grid, i, x.relResidual, LIMIT);
      for (let j = 0; j < nf; j++) { re[R.inv[j]!] = x.re[j]!; im[R.inv[j]!] = x.im[j]!; }
    }
    timer.start('post');
    const abs = re.map((v, j) => Math.hypot(v, im[j]!));
    let hi = 0; for (let j = 0; j < n; j++) if (S.active[j]) { hi = Math.max(hi, abs[j]!); if (mean && mean[j]! - abs[j]! < 0) below = true; }
    for (const [name, data] of [['T_re', re], ['T_im', im], ['T_abs', abs]] as const) fields.push({ name, unit: 'K', space, components: 1, data, step: i });
    const c = cellsInDepths(p, re, im, abs, hi, w);
    scalars[`freq${tag}`] = scalar(f, 'Hz'); scalars[`T_abs_max${tag}`] = scalar(hi, 'K');
    if (c.size > 0) scalars[`cellsPerDepth${tag}`] = scalar(1 / c.size, '1');
    if (c.size > coarse) { coarse = c.size; coarseAt = `${m.entities.domains[m.cells.domain[c.cell]!]!.id} at ${f} Hz`; }
    timer.stop('post');
    tellStep(progress, grid, i, scalars);
  }
  endDirect();
  if (coarse > MAX_CELL_PER_DEPTH) notes.push(`warning: the mesh does not resolve the decay of the amplitude: ${Number((1 / coarse).toPrecision(2))} cells per thermal depth sqrt(2 k / (rho cp w)) in ${coarseAt}. Refine there (mesh.refine) or lower the frequency`);
  if (below) notes.push('warning: mean minus amplitude falls below 0 K at some places; the stated amplitude is too large for the mean');
  const active = S.active.reduce((s, v) => s + v, 0);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { ...FRESH, physics: 'heat', bcs: p.bcs.map((b) => b.type), freqs: [...freqs], n } }), fields,
    steps: grid, scalars,
    stats: { ...FRESH, dof: active - S.fixedNodes.length, nnz: R.pat.nnz, solver: 'complex LDL^T', residual: resMax }, timer,
  });
  attachMesh(sol, m);
  return Object.assign(sol, notes.length ? { notes } : {});
}

/** Largest extent of a cell along the gradient of the amplitude, in thermal depths there; cells below 1 % of the largest amplitude do not count. */
function cellsInDepths(p: HeatProblem, re: Float64Array, im: Float64Array, abs: Float64Array, top: number, w: number): { size: number; cell: number } {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], X = new Float64Array(k * dim), e1 = new Float64Array(dim);
  let size = 0, cell = -1;
  for (let c = 0; c < nCells(m); c++) {
    const law = p.conductivity?.cell[c] ?? -1, rc = p.rhoCp![c]!;
    if ((p.mask && !p.mask[c]) || (law < 0 && !Number.isFinite(p.k[c]!)) || !(rc > 0)) continue;
    let big = 0; for (let a = 0; a < k; a++) big = Math.max(big, abs[m.cells.conn[k * c + a]!]!);
    if (!(big > 0.01 * top)) continue;
    gatherX(m.nodes, dim, m.cells.conn, c, k, X);
    // direction of the steepest change between two nodes of the cell
    let best = 0, dir = 0, second = 0;
    for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) {
      const u = m.cells.conn[k * c + a]!, v = m.cells.conn[k * c + b]!; let l = 0; for (let d = 0; d < dim; d++) l += (X[dim * a + d]! - X[dim * b + d]!) ** 2;
      const g = Math.hypot(re[u]! - re[v]!, im[u]! - im[v]!) / Math.sqrt(l); if (g > best) { best = g; dir = a; second = b; }
    }
    if (!(best > 0)) continue;
    let l = 0; for (let d = 0; d < dim; d++) { e1[d] = X[dim * dir + d]! - X[dim * second + d]!; l += e1[d]! ** 2; }
    l = Math.sqrt(l); for (let d = 0; d < dim; d++) e1[d]! /= l;
    let lo = Infinity, hi = -Infinity; for (let a = 0; a < k; a++) { let s = 0; for (let d = 0; d < dim; d++) s += X[dim * a + d]! * e1[d]!; lo = Math.min(lo, s); hi = Math.max(hi, s); }
    let kd = p.k[c]!;
    if (law >= 0) {
      const L = p.conductivity!.laws[law]!;
      if (L.k.length === 1) kd = L.k[0]!.value(0);
      else { kd = 0; for (let i = 0; i < L.k.length; i++) { let s = 0; for (let d = 0; d < dim; d++) s += (L.axes ? L.axes[dim * i + d]! : i === d ? 1 : 0) * e1[d]!; kd += L.k[i]!.value(0) * s * s; } }
    }
    if (!(kd > 0)) continue;
    const h = (hi - lo) / Math.sqrt(2 * kd / (rc * w)); if (h > size) { size = h; cell = c; }
  }
  return { ...FRESH, size, cell };
}
