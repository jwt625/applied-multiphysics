// SPDX-License-Identifier: GPL-3.0-or-later
// Semiconductor devices (C4 type 'semiconductor'), 2D (per unit length) and 2D axisymmetric, steady state: potential,
// electrons and holes with ohmic contacts and gates. Equations, tests and limits: DevLog-069. device.ts holds the
// discretisation, solver.ts the solver, materials.ts the laws. The bias is reached from equilibrium inside one run, so
// each point of a parametric study stands alone.

import type { PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { bcsOf, cellProps, physicsNode, q } from '../common/ctx.ts';
import { cellMask, nCells } from '../common/mesh.ts';
import { compileField, evalField, spaceOf } from '../common/field.ts';
import { attachMesh, checkAbort, makeSolution, scalar, StageTimer } from '../common/solution.ts';
import { cellOrder } from '../common/scalar.ts';
import { EPS0 } from '../electrostatics/index.ts';
import { buildDevice, triangles, type SemiProblem } from './device.ts';
import { DriftDiffusion, type Terminal } from './solver.ts';
import { mobilityOf, type MobilitySettings, type SemiMaterials } from './materials.ts';
import { FRESH } from '@amp/spec/fresh';

/** Exact constants of the SI (2019). */
const Q_E = 1.602176634e-19, K_B = 1.380649e-23;
/** A stated intrinsic density may differ from the law of the material by this fraction before a note says so. */
const NI_CHECK = 0.2;
/** The two evaluations of a contact current may differ by this fraction before a note says so. */
const CURRENT_CHECK = 1e-3;
/** The slope of the stored charge may differ from the capacitance by this fraction before a note says so. */
const STORED_CHECK = 0.01;
/** Constants of the SI and the electron mass (CODATA 2018), for the density of states of a free-electron band. */
const PLANCK = 6.62607015e-34, M_E = 9.1093837015e-31;
/** Error of the Boltzmann form in the carrier density, N / (sqrt(8) N_c), before a note says so. */
const DEGENERATE = 0.05;
/**
 * Largest negative coupling set to zero, as a fraction of the strongest one. Measured on bars and diodes with squashed
 * meshes (DevLog-069 s.7): up to 0.07 the current is 0.5 to 1.1 % off, from 0.087 on 2 to 4 %, at 0.14 18 to 38 %.
 */
const CLAMP_STOP = 0.08;
/** Contact cells may have this fraction of V_t mu / v_sat before a note says so (field-dependent mobility). */
const CONTACT_CELL = 0.25;

export type SemiSolution = Solution & { notes: string[]; terminals: Terminal[]; device: DriftDiffusion };

export async function solveSemiconductor(p: SemiProblem, o: { spec?: unknown; notes?: Set<string>; signal?: AbortSignal; progress?: (frac: number, text: string) => void } = {}): Promise<SemiSolution> {
  const timer = new StageTimer(), m = p.mesh, axi = !!m.axisym, notes = o.notes ?? new Set<string>();
  const dev = timer.time('assemble', () => buildDevice(p));
  if (dev.stats.clampedMax > CLAMP_STOP) throw new Error(`semiconductor: the mesh has flat triangles with obtuse angles at ${dev.stats.clamped} edge(s) that cannot be corrected; the current would be wrong by several percent or more. Use a mesh with better shaped triangles (cells about as wide as high)`);
  if (dev.stats.clamped) notes.add(`semiconductor: ${dev.stats.clamped} mesh edge(s) of ${dev.edges.n} lie opposite an obtuse angle; their negative coupling (largest ${(100 * dev.stats.clampedMax).toPrecision(2)} % of the strongest) was set to zero. Compare with a finer mesh`);
  let Nmax = 0;
  for (let i = 0; i < dev.nN; i++) if (dev.isSemi[i]) Nmax = Math.max(Nmax, Math.abs(dev.ND[i]! - dev.NA[i]!));
  const Nc = 2 * (2 * Math.PI * M_E * K_B * p.T / PLANCK ** 2) ** 1.5, boltzmann = Nmax / (Math.sqrt(8) * Nc);
  if (boltzmann > DEGENERATE) notes.add(`semiconductor: net doping up to ${(Nmax / 1e6).toPrecision(2)} 1/cm^3. Boltzmann statistics and an unchanged band gap are assumed; at this density both fail. ${boltzmann < 1 ? `The Boltzmann form alone is about ${(100 * boltzmann).toPrecision(2)} % off in the carrier density` : 'The Boltzmann form does not hold at all'} (estimate for a band with the mass of the free electron, ${(Nc / 1e6).toPrecision(3)} states per cm^3). Built-in voltage and injection from such regions are affected`);
  const dd = new DriftDiffusion(dev), target = [...p.contacts, ...(p.gates ?? [])].map((c) => c.V);
  let reverse = false;
  const biased = p.contacts.some((c) => c.V !== p.contacts[0]!.V);
  const top = Math.max(...target.map(Math.abs), 1e-300);
  dd.onStep = (b) => { checkAbort(o.signal); o.progress?.(Math.max(...b.map(Math.abs)) / top, `bias ${Math.max(...b.map(Math.abs)).toFixed(2)} V`); };
  timer.time('solve', () => dd.solveEquilibrium());
  checkAbort(o.signal);
  const q0 = dd.charges();
  let residual = 0;
  if (!dev.hasMobility && target.some((v) => v !== 0)) throw new Error('semiconductor: a voltage is applied; state settings.mobility');
  if (dev.hasMobility) residual = timer.time('solve', () => dd.rampTo(target));
  const terminals = dd.terminals(), scalars: Solution['scalars'] = {}, per = axi ? '' : '/m';
  const { Vt, C0 } = dev.scale, N = dev.nN;
  terminals.forEach((t, k) => {
    scalars[`V_${t.id}`] = scalar(t.V, 'V');
    const nodes = dev.termNodes[k]!;
    scalars[`psi_${t.id}`] = scalar(Vt * nodes.reduce((s, i) => s + dd.psi[i]!, 0) / nodes.length, 'V');
    if (t.I !== undefined) scalars[`I_${t.id}`] = scalar(t.I, `A${per}`);
  });
  const Imax = Math.max(...terminals.map((t) => Math.abs(t.I ?? 0)));
  for (const t of terminals) if (biased && t.Icheck !== undefined && Math.abs(t.Icheck - t.I!) > CURRENT_CHECK * Imax) notes.add(`semiconductor: the current of '${t.id}' is ${t.I!.toPrecision(4)} A${per} from the flux through the device and ${t.Icheck.toPrecision(4)} A${per} from the particle balance. Such a small current is not resolved well; use a finer mesh`);
  if (dev.hasMobility) {
    const q1 = dd.charges(), departs: string[] = [];
    timer.time('post', () => terminals.forEach((t, k) => {
      if (q1[k] === null) return;
      const { C, stored } = dd.capacitance(k);
      scalars[`Q_${t.id}`] = scalar(q1[k]! - q0[k]!, `C${per}`);
      if (C !== null) scalars[`C_${t.id}`] = scalar(C, `F${per}`);
      else notes.add(`semiconductor: the capacitance of '${t.id}' is left out, its linear solve did not converge`);
      if (C !== null && stored !== null && Math.abs(stored - C) > STORED_CHECK * Math.abs(C)) departs.push(`${t.id}: capacitance ${C.toPrecision(3)}, slope of Q ${stored.toPrecision(3)} F${per}`);
    }));
    if (departs.length) notes.add(`semiconductor: the capacitance is the one seen at the contact at low frequency. The charge Q counts all stored carriers, and part of them leaves through the other contact; its slope is not the capacitance (${departs.join('; ')}). At strong injection the capacitance can be negative: the current lags the voltage`);
    if (q1.some((v) => v === null)) notes.add('semiconductor: no charge or capacitance is given for the contacts, because several contacts of one doping kind share the same stored carriers. A model with one n and one p contact gives both');
    if (dev.fieldLaw) notes.add('semiconductor: the capacitance is taken at fixed mobility (its change with the field is left out). In one checked diode this is at most 0.6 % off up to 0.8 V, but 24 % at 0.9 V, close to the voltage where the capacitance changes sign');
    if (!p.srh && biased) notes.add('semiconductor: no recombination is stated, so carriers recombine at the contacts only');
  }
  if (biased && dd.forward(target) < 0) reverse = true;
  if (dev.fieldLaw && biased && p.mobility?.vsat) {
    const need = CONTACT_CELL * Vt * Math.min(...contactMobility(dd, p.contacts.length).map(([a, b], k) => (dev.contactType[k] === 'p' ? a / p.mobility!.vsat![0] : b / p.mobility!.vsat![1]))), have = contactCell(p, dd);
    if (have > need) notes.add(`semiconductor: with field-dependent mobility the current depends on the cells at the contacts, where the arriving carriers run at saturated velocity. The cells there are up to ${(1e9 * have).toPrecision(2)} nm, about ${(1e9 * need).toPrecision(2)} nm are needed. Refine the mesh at the contacts; comparing two overall refinements does not show this error (3 % too little current in a checked diode with 40 nm cells)`);
  }
  // fields: SI, insulator nodes without carriers are NaN, nodes outside the physics too
  const nodal = (f: (i: number) => number, semi = true) => Float64Array.from({ length: N }, (_, i) => ((semi ? dev.isSemi[i] : dev.active[i]) ? f(i) : NaN));
  const net = nodal((i) => dev.ND[i]! - dev.NA[i]!), n = nodal((i) => C0 * dd.n[i]!), pp = nodal((i) => C0 * dd.p[i]!);
  const E = field(p, (i) => -Vt * dd.psi[i]!);
  scalars.E_max = scalar(peakField(p, E, (i) => -Vt * dd.psi[i]!), 'V/m'); if (reverse) notes.add(`semiconductor: reverse bias with a peak field of ${(scalars.E_max.value / 100).toPrecision(3)} V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material`);
  scalars.n_i = scalar(dev.scale.ni, '1/m^3'); scalars.V_t = scalar(Vt, 'V');
  const space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  const F = (name: string, unit: string, data: Float64Array) => ({ name, unit, space, components: 1 as const, data });
  if (dd.stats.gmresFailures) notes.add(`semiconductor: ${dd.stats.gmresFailures} linear solve(s) on the way stopped early; the final state met its residual limit`);
  const sol = await makeSolution({
    mesh: m, ...(o.spec !== undefined ? { spec: o.spec } : { problemDigest: { physics: 'semiconductor', terminals: dev.termIds, N } }),
    fields: [F('psi', 'V', nodal((i) => Vt * dd.psi[i]!, false)), F('n', '1/m^3', n), F('p', '1/m^3', pp), F('phi_n', 'V', nodal((i) => Vt * dd.phin[i]!)), F('phi_p', 'V', nodal((i) => Vt * dd.phip[i]!)),
      F('N_net', '1/m^3', net), F('rho', 'C/m^3', nodal((i) => dev.scale.q * (pp[i]! - n[i]! + net[i]!))), { name: 'E', unit: 'V/m', space: 'DG0', components: 2, data: E }],
    scalars, stats: { ...FRESH, dof: dd.dof, nnz: dev.pat.nnz, solver: 'Newton, GMRES with Cholesky blocks', iterations: dd.stats.newton, residual }, timer,
  });
  attachMesh(sol, m);
  // the solver object stays out of messages between threads: it holds functions, which cannot be copied
  return Object.defineProperty(Object.assign(sol, { notes: [...notes], terminals }), 'device', { value: dd, enumerable: false }) as SemiSolution;
}

/** Smallest low-field mobility (electrons, holes) on each contact. */
function contactMobility(dd: DriftDiffusion, nc: number): Array<[number, number]> {
  const d = dd.dev, low = (k: number, m: Float64Array) => Math.min(...Array.from(d.termNodes[k]!, (i) => (d.isSemi[i] ? m[i]! : Infinity)));
  return Array.from({ length: nc }, (_, k) => [low(k, d.muN), low(k, d.muP)]);
}
/** Largest distance from a contact node to its nearest neighbour inside the semiconductor. */
function contactCell(p: SemiProblem, dd: DriftDiffusion): number {
  const d = dd.dev, X = p.mesh.nodes, near = new Map<number, number>();
  for (let e = 0; e < d.edges.n; e++) for (const [i, j] of [[d.edges.i[e]!, d.edges.j[e]!], [d.edges.j[e]!, d.edges.i[e]!]] as const) {
    if (d.termOf[i]! < 0 || d.termOf[i]! >= d.nContacts || d.termOf[j]! >= 0) continue;
    near.set(i, Math.min(near.get(i) ?? Infinity, Math.hypot(X[2 * i]! - X[2 * j]!, X[2 * i + 1]! - X[2 * j + 1]!)));
  }
  return Math.max(0, ...near.values());
}

/** Gradient of a nodal function per mesh cell (mean over a quadratic cell). */
function field(p: SemiProblem, v: (i: number) => number): Float64Array {
  const m = p.mesh, { tri, cell } = triangles(m), nc = nCells(m), parts = tri.length / 3 / nc, E = new Float64Array(2 * nc).fill(NaN), X = m.nodes;
  for (let t = 0; t < cell.length; t++) {
    const c = cell[t]!;
    if (!p.mask[c]) continue;
    const [i, j, k] = [tri[3 * t]!, tri[3 * t + 1]!, tri[3 * t + 2]!];
    const ax = X[2 * j]! - X[2 * i]!, ay = X[2 * j + 1]! - X[2 * i + 1]!, bx = X[2 * k]! - X[2 * i]!, by = X[2 * k + 1]! - X[2 * i + 1]!, D = ax * by - bx * ay;
    const u = v(j) - v(i), w = v(k) - v(i), ex = (u * by - w * ay) / D, ey = (w * ax - u * bx) / D;
    E[2 * c] = (E[2 * c]! || 0) + ex / parts; E[2 * c + 1] = (E[2 * c + 1]! || 0) + ey / parts;
  }
  return E;
}

/**
 * Largest field in the semiconductor. The field of a cell lags half a cell behind a junction, where it peaks; so where
 * the cells are within 30 % of the maximum, the gradient is taken at the nodes, from a quadratic fitted to the nodal
 * potential of the two surrounding rings of cells inside one domain. Cell value where a fit is not possible.
 */
function peakField(p: SemiProblem, E: Float64Array, v: (i: number) => number): number {
  const m = p.mesh, { tri, cell } = triangles(m), X = m.nodes, dom = (t: number) => m.cells.domain[cell[t]!]!, size = (t: number) => Math.hypot(E[2 * cell[t]!]!, E[2 * cell[t]! + 1]!);
  let max = 0;
  const star = new Map<number, number[]>();
  for (let t = 0; t < cell.length; t++) if (p.semi[cell[t]!]) {
    max = Math.max(max, size(t));
    for (let a = 0; a < 3; a++) { const i = tri[3 * t + a]!, s = star.get(i); if (s) s.push(t); else star.set(i, [t]); }
  }
  let peak = 0;
  for (const [i, ts] of star) for (const d of new Set(ts.filter((t) => size(t) > 0.7 * max).map(dom))) {
    const near = new Set<number>(), ring = (from: Iterable<number>) => { for (const j of [...from]) for (const t of star.get(j)!) if (dom(t) === d) for (let a = 0; a < 3; a++) near.add(tri[3 * t + a]!); };
    ring([i]); ring(near); near.delete(i);
    let h = 0;
    for (const j of near) h = Math.max(h, Math.hypot(X[2 * j]! - X[2 * i]!, X[2 * j + 1]! - X[2 * i + 1]!));
    // v - v_i = g . x + quadratic, weighted least squares by the normal equations
    const A = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0, 0]);
    for (const j of near) {
      const x = (X[2 * j]! - X[2 * i]!) / h, y = (X[2 * j + 1]! - X[2 * i + 1]!) / h, r = [x, y, x * x, x * y, y * y, v(j) - v(i)], w = 1 / (x * x + y * y);
      for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) A[a]![b]! += w * r[a]! * r[b]!;
    }
    const g = near.size >= 7 ? solveSmall(A) : null;
    peak = Math.max(peak, g ? Math.hypot(g[0]!, g[1]!) / h : Math.max(...ts.filter((t) => dom(t) === d).map(size)));
  }
  return peak;
}
/** Gauss elimination with pivoting of an augmented n x (n + 1) system; null when it is close to singular. */
function solveSmall(A: number[][]): number[] | null {
  const n = A.length;
  for (let k = 0; k < n; k++) {
    let q = k;
    for (let r = k + 1; r < n; r++) if (Math.abs(A[r]![k]!) > Math.abs(A[q]![k]!)) q = r;
    [A[k], A[q]] = [A[q]!, A[k]!];
    if (Math.abs(A[k]![k]!) < 1e-8) return null;
    for (let r = 0; r < n; r++) if (r !== k) { const f = A[r]![k]! / A[k]![k]!; for (let c = k; c <= n; c++) A[r]![c]! -= f * A[k]![c]!; }
  }
  return A.map((r, k) => r[n]! / r[k]!);
}

type Settings = {
  doping?: Array<{ select: string[]; type: 'donor' | 'acceptor'; N: unknown }>; ni?: unknown;
  mobility?: Record<string, unknown> & { kind: MobilitySettings['kind'] };
  recombination?: Array<{ kind: 'srh'; alternative?: string; tau_n?: unknown; tau_p?: unknown; Et?: unknown }>;
  constants?: Partial<Record<'q' | 'kB' | 'eps0', unknown>>;
};

export function semiProblemFromContext(ctx: RunContext, notes: Set<string>): SemiProblem {
  const spec = ctx.spec as Spec, id = ctx.physicsId, m = ctx.mesh, s = (physicsNode(spec, id).settings ?? {}) as Settings;
  if (!s.doping?.length) throw new Error('semiconductor: settings.doping is missing. Name every semiconductor domain there, with N = 0 where it is undoped');
  const { mask, values } = cellProps(ctx, ['eps_r']), space = spaceOf(m), nc = nCells(m);
  const semi = new Uint8Array(nc);
  const entries = s.doping.map((d, k) => {
    const on = cellMask(m, d.select);
    for (let c = 0; c < nc; c++) if (on[c]) { if (!mask[c]) throw new Error(`semiconductor: doping entry ${k + 1} names a domain that the physics does not select`); semi[c] = 1; }
    return { on, donor: d.type === 'donor', N: compileField(spec, d.N, space, `${id}.doping[${k}].N`, 'space') };
  });
  // one material for the whole semiconductor; a doped material left out of the list would silently be an insulator
  const table = (ctx as RunContext & { semiMaterials?: SemiMaterials }).semiMaterials ?? {}, used = new Set<string>();
  for (const mat of spec.materials ?? []) {
    const on = cellMask(m, mat.select);
    let inS = false, outS = false;
    for (let c = 0; c < nc; c++) if (on[c] && mask[c]) { if (semi[c]) inS = true; else outS = true; }
    if (inS) used.add(mat.id);
    // a library material that is no semiconductor (an oxide) needs no word
    if (outS && !inS && !mat.ref) notes.add(`semiconductor: material '${mat.id}' is not named in settings.doping and is treated as an insulator without carriers. If it is a semiconductor, name its domains there`);
    let isLaw = false;
    try { isLaw = !!table[mat.id]?.model?.('intrinsic_density'); } catch { /* not a semiconductor of the library */ }
    if (outS && (inS || isLaw)) throw new Error(`semiconductor: a part of material '${mat.id}' is not named in settings.doping. Add it (N = 0 where undoped), or leave it out of the physics`);
  }
  if (used.size !== 1) throw new Error(`semiconductor: the doped domains use the materials ${[...used].join(', ')}; one semiconductor material per physics is supported`);
  const mid = [...used][0]!, mat = table[mid] ?? {}, T = mat.T;
  if (T === undefined) throw new Error(`semiconductor: no temperature. Set T on the material '${mid}'`);
  const val = (v: unknown, what: string) => q(spec, v, `${id}.${what}`);
  let ni: number;
  if (s.ni !== undefined) {
    ni = val(s.ni, 'ni');
    let own: number | undefined;
    try { own = mat.model?.('intrinsic_density').evaluate({ T }).values.n_i; } catch { /* no law, or not at this temperature */ }
    if (own !== undefined && Math.abs(ni / own - 1) > NI_CHECK) notes.add(`semiconductor: the stated intrinsic density ${(ni / 1e6).toPrecision(3)} 1/cm^3 is used, while the law of ${mat.ref} gives ${(own / 1e6).toPrecision(3)} 1/cm^3 at ${T} K. Leave ni out to use the law`);
    else if (own === undefined && Math.abs(T - 300) > 1) notes.add(`semiconductor: the stated intrinsic density ${(ni / 1e6).toPrecision(3)} 1/cm^3 is used as it is at ${T} K. It changes strongly with temperature; state the value for ${T} K`);
  }
  else {
    if (!mat.model) throw new Error(`semiconductor: material '${mid}' has no library file, so settings.ni must state the intrinsic density`);
    const law = mat.model('intrinsic_density');
    ni = law.evaluate({ T }).values.n_i!;
    notes.add(`semiconductor: intrinsic density ${(ni / 1e6).toPrecision(4)} 1/cm^3 at ${T} K (${mat.ref}, ${law.source}, ${law.locator})`);
  }
  let mobility: SemiProblem['mobility'];
  if (s.mobility) {
    const { mu_n, mu_p, ...rest } = s.mobility as Record<string, unknown>;
    mobility = mobilityOf({ ...(rest as unknown as MobilitySettings), ...(mu_n !== undefined ? { mu_n: val(mu_n, 'mu_n') } : {}), ...(mu_p !== undefined ? { mu_p: val(mu_p, 'mu_p') } : {}) }, mat, mid, T, notes);
  }
  const r = s.recombination?.[0];
  let srh: SemiProblem['srh'];
  if (r) {
    if ((r.tau_n === undefined) !== (r.tau_p === undefined)) throw new Error('semiconductor: recombination needs both lifetimes, tau_n and tau_p');
    if (r.tau_n !== undefined) {
      if (r.alternative !== undefined) throw new Error('semiconductor: recombination takes stated lifetimes or a named set, not both');
      srh = { tauN: val(r.tau_n, 'tau_n'), tauP: val(r.tau_p, 'tau_p'), Et: r.Et !== undefined ? val(r.Et, 'Et') : 0 };
    } else {
      if (r.alternative === undefined || !mat.model) throw new Error('semiconductor: recombination has no lifetimes. State tau_n and tau_p with their source, or leave recombination out');
      const c = mat.model('srh', { alternative: r.alternative }).params!;
      srh = { tauN: c.tau_n!, tauP: c.tau_p!, Et: r.Et !== undefined ? val(r.Et, 'Et') : c.Et_minus_Ei! };
    }
  }
  const contacts: SemiProblem['contacts'] = [], gates: NonNullable<SemiProblem['gates']> = [];
  for (const b of bcsOf(spec, id)) {
    const V = val(b.settings?.V, `${b.id}.V`);
    if (b.type === 'contact') contacts.push({ id: b.id, select: b.select, V });
    else if (b.type === 'gate') gates.push({ id: b.id, select: b.select, V, shift: b.settings?.workFunctionShift !== undefined ? val(b.settings.workFunctionShift, `${b.id}.workFunctionShift`) : 0 });
    else throw new Error(`semiconductor: unsupported condition '${b.type}'`);
  }
  const k = s.constants ?? {}, at = [0, 0];
  return {
    mesh: m, mask, semi, epsR: values.eps_r!, T, ni, contacts, gates, ...(mobility ? { mobility } : {}), ...(srh ? { srh } : {}),
    constants: { q: k.q !== undefined ? val(k.q, 'q') : Q_E, kB: k.kB !== undefined ? val(k.kB, 'kB') : K_B, eps0: k.eps0 !== undefined ? val(k.eps0, 'eps0') : EPS0 },
    doping: (c, x, y) => {
      let d = 0, a = 0;
      at[0] = x; at[1] = y;
      for (const e of entries) if (e.on[c]) { const N = evalField(e.N, at); if (e.donor) d += N; else a += N; }
      return [d, a];
    },
  };
}

export const semiconductorModule: PhysicsModule = {
  type: 'semiconductor',
  dims: ['2d', '2d-axisym'],
  readiness(spec, physicsId) {
    const reasons: string[] = [];
    try {
      const ph = physicsNode(spec as Spec, physicsId), s = (ph.settings ?? {}) as Settings;
      if (!s.doping?.length) reasons.push('settings.doping is missing: name every semiconductor domain (N = 0 where undoped)');
      if (!(ph.bcs ?? []).some((b) => b.type === 'contact')) reasons.push('no contact: the semiconductor needs at least one ohmic contact');
      for (const b of ph.bcs ?? []) if (b.type !== 'contact' && b.type !== 'gate') reasons.push(`unsupported condition '${b.type}'`);
      for (const st of (spec as Spec).studies ?? []) if (st.type !== 'stationary' && st.type !== 'parametric' && (st as { physics?: string[] }).physics?.includes(physicsId)) reasons.push(`study '${st.id}' is of type ${st.type}; a semiconductor is solved in a stationary study (sweep the voltage with a parametric study around it)`);
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) {
    const notes = new Set<string>(), p = semiProblemFromContext(ctx, notes);
    return solveSemiconductor(p, { spec: ctx.spec, notes, signal: ctx.signal, progress: (f, t) => ctx.progress('solve', f, t) });
  },
};
