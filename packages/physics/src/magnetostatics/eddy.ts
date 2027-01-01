// SPDX-License-Identifier: GPL-3.0-or-later
// Eddy currents, solid turns with a given net current and superconductors (DevLog-070), planar (A_z, per metre of
// length) and axisymmetric (A_phi). Phasors are peak amplitudes with exp(+j w t); w = 0 is the stationary case.
//   curl (nu curl A) = J,   J = -y (A - U / s),   y = j w sigma + 1 / (mu0 lambda^2),   s = 1 (planar) or r (axisymmetric)
// j w U is the voltage per metre (planar) or per radian (axisymmetric) of a conductor. With q = int y w dS and
// Y = int y / s dS of each conductor:  (K + M) A - q U = F,  -q^T A + Y U = I. K + M is factored once per frequency; the
// conductor voltages follow from the small dense system S = Y - q^T (K + M)^-1 q.
// Voltage of a coil: j w Lambda, so R = -w Im(Lambda / I) and L = Re(Lambda / I).

import { endDirect, freqSteps, tellDirect, tellStep } from '../common/step-results.ts';
import type { FieldData, Mesh, RunContext, Solution } from '@amp/spec/types';
import { analyze, elementSlots } from '@amp/core/la/sparse';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { NPC, cellMask, facetNodes, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { assembleFacets, cellOrder, cellPattern, facetTable, restrict } from '../common/scalar.ts';
import { defaultRule, facetJac, gatherX, physGrad, shapeTable, REF_DIM, shape } from '../common/lagrange.ts';
import { attachMesh, checkAbort, makeSolution, scalar, StageTimer } from '../common/solution.ts';
import { bodiesOf, requireHeld } from '../common/determined.ts';
import { fieldForce, forceAxes, forceUnit, layerAround, type ForceBody } from '../common/force.ts';
import { MU0 } from '../electrostatics/index.ts';
import { refNodes } from '../elastic/index.ts';
import { FRESH } from '@amp/spec/fresh';

type Cx = [number, number];
const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];

export interface EddyCoil { id: string; select: string[]; turns: number; current: number; /** each connected body is one solid turn */ solid: boolean }
export interface EddyFilm { id: string; select: string[]; lambda: number; thickness: number; /** absent: return conductor (planar), closed ring (axisymmetric) */ current?: number }
export interface EddyMagnet { id: string; select: string[]; Br: [number, number] }
export interface EddyProblem {
  mesh: Mesh;
  /** per cell; NaN outside the physics */
  muR: Float64Array;
  /** S/m, NaN or 0 where insulating */
  sigma: Float64Array;
  /** penetration depth in m, NaN where not superconducting */
  lambda: Float64Array;
  mask: Uint8Array;
  coils: EddyCoil[];
  films: EddyFilm[];
  /** planar conductors at zero voltage */
  returns: Array<{ id: string; select: string[] }>;
  insulation: string[];
  external: Array<{ select: string[]; Bx: number; By: number; Bz: number }>;
  /** permanent magnets (stationary): remanence in T along x, y or r, z; B = mu0 mu_r H + Br with mu_r of the material */
  magnets?: EddyMagnet[];
  /** bodies whose force is wanted (stationary) */
  forces?: ForceBody[];
  /** frequencies in Hz; null = stationary */
  freqs: number[] | null;
  inductance?: boolean;
  spec?: unknown;
  signal?: AbortSignal;
  progress?: RunContext['progress'];
}

/**
 * Cells (P2) per skin or penetration depth below which the run warns. Measured on round wires and foil turns (DevLog-070
 * section 6): the resistance is off by about 0.1 % at 0.7 cells, 1 % at 0.5, 6 % at a third.
 */
export const MIN_CELLS_PER_DEPTH = 0.7;

/** One conductor with an unknown voltage (or zero voltage when `held`). */
interface Turn {
  owner: string; held: boolean; label: string;
  /** return conductor at an unknown voltage, all of them the same, with the net current that closes the coils */
  tied?: boolean;
  /** cells, or facets of a film */
  cells: Int32Array; facets: number[] | null; Ls: number; /** film: share of the moving carriers in the energy 1/2 Ls |K|^2 */ kin?: number;
  current: number;
  /** nodes with an entry in q; q is y times qs (sigma part) and ql (superconducting part) */
  nodes: Int32Array; qs: Float64Array; ql: Float64Array; Ys: number; Yl: number;
}
/** A coil whose current distribution is known: load per ampere, and its resistance (NaN: not known). */
interface Known { owner: string; load: Float64Array; density: Float64Array | null; Rdc: number }

export async function solveEddy(p: EddyProblem): Promise<Solution & { notes?: string[] }> {
  const timer = new StageTimer(), m = p.mesh, axi = !!m.axisym, n = nNodes(m), nc = nCells(m), k = NPC[m.cells.type], conn = m.cells.conn;
  const who = 'magnetostatics', notes: string[] = [], c = axi ? 2 * Math.PI : 1, dc = p.freqs === null;
  const steps = p.freqs ?? [0], multi = steps.length > 1;
  for (const f of steps) if (!dc && !(f > 0)) throw new Error(`${who}: a frequency study needs frequencies above zero; use a stationary study for direct current`);
  const domId = (e: number): string => m.entities.domains[m.cells.domain[e]!]!.id;
  const names = (cells: Iterable<number>): string => [...new Set([...cells].map(domId))].slice(0, 6).join(', ');

  // ---- which cell belongs to what
  timer.start('assemble');
  const isLondon = (e: number): boolean => p.lambda[e]! > 0, isMetal = (e: number): boolean => p.sigma[e]! > 0;
  const role = new Int8Array(nc);   // 0 insulating, 1 solid conductor, 2 strands
  const claimed = new Map<number, string>();
  const claim = (id: string, cells: Uint8Array): void => { for (let e = 0; e < nc; e++) if (cells[e]) {
    if (!p.mask[e]) throw new Error(`${id}: domain ${domId(e)} is not part of the physics`);
    const d = m.cells.domain[e]!, o = claimed.get(d);
    if (o !== undefined && o !== id) throw new Error(`domain ${domId(e)} is in both '${o}' and '${id}'; a conductor can carry one condition`);
    claimed.set(d, id);
  } };
  /** dcTurns: turns of normal metal in a stationary study, where the current distribution is known */
  const turns: Turn[] = [], dcTurns: Turn[] = [], known: Known[] = [];
  const bodyCells = (cells: Uint8Array): Int32Array[] => {
    const B = bodiesOf(m, cells), out: number[][] = Array.from({ length: B.count }, () => []);
    for (let e = 0; e < nc; e++) if (cells[e]) out[B.ofNode[conn[k * e]!]!]!.push(e);
    return out.map((x) => Int32Array.from(x));
  };
  const rule = defaultRule(m.cells.type, 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, rule);
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k);
  const radius = (q: number): number => { if (!axi) return 1; let r = 0; for (let a = 0; a < k; a++) r += t.N[q * k + a]! * X[2 * a]!; return r; };
  const mark = new Int32Array(n).fill(-1);
  const turnOf = (owner: string, label: string, cells: Int32Array, current: number, held: boolean): Turn => {
    const nodes: number[] = [], qs: number[] = [], ql: number[] = []; let Ys = 0, Yl = 0;
    for (const e of cells) {
      const s = isMetal(e) ? p.sigma[e]! : 0, l = isLondon(e) ? 1 / (MU0 * p.lambda[e]! ** 2) : 0;
      gatherX(m.nodes, 2, conn, e, k, X);
      for (let a = 0; a < k; a++) { const v = conn[k * e + a]!; if (mark[v]! < 0) { mark[v] = nodes.length; nodes.push(v); qs.push(0); ql.push(0); } }
      for (let q = 0; q < rule.n; q++) {
        const w = physGrad(t, q, X, 2, G) * rule.wts[q]!;
        const r = radius(q); Ys += s * w / r; Yl += l * w / r;
        for (let a = 0; a < k; a++) { const i = mark[conn[k * e + a]!]!, N = t.N[q * k + a]! * w; qs[i]! += s * N; ql[i]! += l * N; }
      }
    }
    for (const v of nodes) mark[v] = -1;
    return { ...FRESH, owner, label, held, cells, facets: null, Ls: 0, current, nodes: Int32Array.from(nodes), qs: Float64Array.from(qs), ql: Float64Array.from(ql), Ys, Yl };
  };
  const touchesAxis = (cells: Int32Array): boolean => { for (const e of cells) for (let a = 0; a < k; a++) if (Math.abs(m.nodes[2 * conn[k * e + a]!]!) <= axisTol) return true; return false; };
  let rMax = 0, zLo = Infinity, zHi = -Infinity;
  for (let i = 0; i < n; i++) { rMax = Math.max(rMax, Math.abs(m.nodes[2 * i]!)); zLo = Math.min(zLo, m.nodes[2 * i + 1]!); zHi = Math.max(zHi, m.nodes[2 * i + 1]!); }
  const axisTol = 1e-12 * Math.max(rMax, zHi - zLo);

  for (const coil of p.coils) {
    const cells = cellMask(m, coil.select); claim(coil.id, cells);
    if (!coil.solid) {
      // strands: J = turns I / area, uniform
      const load = new Float64Array(n), density = new Float64Array(nc); let area = 0;
      for (let e = 0; e < nc; e++) if (cells[e]) {
        if (isLondon(e)) throw new Error(`${coil.id}: domain ${domId(e)} is a superconductor; set netCurrent: true, since its current is not uniform`);
        role[e] = 2; gatherX(m.nodes, 2, conn, e, k, X);
        for (let q = 0; q < rule.n; q++) { const w = physGrad(t, q, X, 2, G) * rule.wts[q]!, r = radius(q); area += w; for (let a = 0; a < k; a++) load[conn[k * e + a]!]! += t.N[q * k + a]! * r * w; }
      }
      const J = coil.turns / area;
      for (let i = 0; i < n; i++) load[i]! *= J;
      for (let e = 0; e < nc; e++) if (cells[e]) density[e] = J;
      known.push({ owner: coil.id, load, density, Rdc: NaN });
      continue;
    }
    for (let e = 0; e < nc; e++) if (cells[e]) {
      if (!isMetal(e) && !isLondon(e)) throw new Error(`${coil.id}: the material of domain ${domId(e)} has no conductivity (sigma) and no penetration depth (london_depth), which a solid turn needs`);
      role[e] = 1;
    }
    const bodies = bodyCells(cells);
    if (bodies.length !== coil.turns) throw new Error(`${coil.id}: ${coil.turns} turns stated, but the selected domains form ${bodies.length} separate bod${bodies.length === 1 ? 'y' : 'ies'}; with netCurrent every turn is one body with a gap to the next`);
    const own = bodies.map((b, i) => {
      if (axi && touchesAxis(b)) throw new Error(`${coil.id}: a turn (${names(b)}) touches the axis; a ring that carries a given current needs an inner radius above zero`);
      return turnOf(coil.id, bodies.length > 1 ? `${coil.id}, turn ${i + 1}` : coil.id, b, coil.current, false);
    });
    if (dc && own.every((x) => x.Yl === 0)) {
      // direct current in normal metal: J = sigma E0 / s, with E0 from the current
      const load = new Float64Array(n); let R = 0;
      for (const x of own) { R += c / x.Ys; for (let i = 0; i < x.nodes.length; i++) load[x.nodes[i]!]! += x.qs[i]! / x.Ys; }
      known.push({ owner: coil.id, load, density: null, Rdc: R });
      for (const x of own) dcTurns.push(x);
    } else turns.push(...own);
  }
  for (const r of p.returns) {
    if (axi) throw new Error(`${r.id}: return-conductor is for planar models; a ring without a coil condition is already a closed conductor`);
    const cells = cellMask(m, r.select); claim(r.id, cells);
    if (dc) for (let e = 0; e < nc; e++) if (cells[e] && !isLondon(e)) throw new Error(`${r.id}: in a stationary study a return conductor of normal metal needs its current; use coil-current with netCurrent: true and the negative current`);
    for (let e = 0; e < nc; e++) if (cells[e]) { if (!isMetal(e) && !isLondon(e)) throw new Error(`${r.id}: the material of domain ${domId(e)} has no conductivity (sigma) or penetration depth (london_depth)`); role[e] = 1; }
    turns.push(turnOf(r.id, r.id, Int32Array.from(m.cells.domain.keys()).filter((e) => cells[e] === 1), 0, true));
  }
  // magnets: remanence per cell
  const rem = p.magnets?.length ? new Float64Array(2 * nc) : null, isMagnet = (e: number): boolean => !!rem && (rem[2 * e] !== 0 || rem[2 * e + 1] !== 0);
  for (const g of p.magnets ?? []) {
    if (!dc) throw new Error(`${g.id}: a magnet has a constant field and takes no part in a frequency study. Use a stationary study, or remove the condition and keep the permeability`);
    const cells = cellMask(m, g.select);
    for (let e = 0; e < nc; e++) if (cells[e]) {
      if (!p.mask[e]) throw new Error(`${g.id}: domain ${domId(e)} is not part of the physics`);
      if (isMagnet(e)) throw new Error(`domain ${domId(e)} is in two magnet conditions`);
      if (isLondon(e)) throw new Error(`${g.id}: domain ${domId(e)} is a superconductor and cannot be a magnet`);
      rem![2 * e] = g.Br[0]; rem![2 * e + 1] = g.Br[1];
      if (axi && g.Br[0]) for (let a = 0; a < k; a++) if (Math.abs(m.nodes[2 * conn[k * e + a]!]!) <= axisTol) throw new Error(`${g.id}: a magnet that points away from the axis cannot reach the axis, where that direction is not defined. Use direction [0, 1], or a ring`);
    }
  }
  // conductors without a condition
  const rest = new Uint8Array(nc);
  for (let e = 0; e < nc; e++) if (p.mask[e] && !role[e] && !claimed.has(m.cells.domain[e]!) && (isLondon(e) || (isMetal(e) && !dc))) { rest[e] = 1; role[e] = 1; }
  const passive = bodyCells(rest);
  passive.forEach((b) => turns.push(turnOf('', names(b), b, 0, axi)));
  if (passive.length) notes.push(axi ? `conducting rings without a coil condition carry induced current: ${names(passive.flatMap((b) => [...b]))}`
    : `conductors without a condition carry no net current, each connected body by itself: ${names(passive.flatMap((b) => [...b]))}`);
  // two solid conductors in contact would share nodes, and current could pass between them
  const ownerNode = new Int32Array(n).fill(-1);
  turns.forEach((x, i) => { for (const e of x.cells) for (let a = 0; a < k; a++) { const v = conn[k * e + a]!; if (ownerNode[v]! >= 0 && ownerNode[v] !== i) throw new Error(`${who}: the conductors ${x.label || names(x.cells)} and ${turns[ownerNode[v]!]!.label} touch each other; leave a gap or put them in one condition`); ownerNode[v] = i; } });
  // films
  if (p.films.length) {
    const seen = outerEdges(m, p.mask), kf = NPC[m.facets.type];
    for (const f of p.films) {
      const all = facetsOn(m, f.select);
      for (const q of all) if (!seen.has(edgeKey(m.facets.conn[kf * q]!, m.facets.conn[kf * q + 1]!, n))) throw new Error(`${f.id}: a superconducting film needs the field on one side only; leave the domain behind ${m.entities.boundaries[m.facets.boundary[q]!]!.id} out of the physics, or draw the film as a domain with london_depth`);
      const Ls = MU0 * f.lambda / Math.tanh(f.thickness / f.lambda);
      // current density ~ cosh((d - z) / lambda): int J^2 against int J^2 + int H^2 / lambda^2 gives 1/2 + u / sinh(2 u)
      const u = 2 * f.thickness / f.lambda, kin = 0.5 + (u > 700 ? 0 : u / 2 / Math.sinh(u));
      for (const part of facetGroups(m, all)) {
        const ql = new Float64Array(n); assembleFacets(m, cellPattern(m), part, { g: 1 / Ls, F: ql });
        const nodes = facetNodes(m, part), held = f.current === undefined, o = new Float64Array(n); let Yl = 0;
        assembleFacets(m, cellPattern(m), part, { g: axi ? (x) => 1 / (Ls * x[0]!) : 1 / Ls, F: o }); for (const v of nodes) Yl += o[v]!;
        turns.push({ owner: f.id, label: f.id, held, cells: new Int32Array(0), facets: part, Ls, kin, current: f.current ?? 0, nodes, qs: new Float64Array(nodes.length), ql: Float64Array.from(nodes, (v) => ql[v]!), Ys: 0, Yl });
      }
    }
  }

  // ---- matrices: K (field), Ms (sigma), Ml (superconducting part, volume and film)
  const pat = cellPattern(m), slots = elementSlots(pat, conn, k) as Int32Array;
  const K = new Float64Array(pat.nnz), Ms = new Float64Array(pat.nnz), active = new Uint8Array(n);
  const Ke = new Float64Array(k * k), Me = new Float64Array(k * k), Fm = rem ? new Float64Array(n) : null;
  for (let e = 0; e < nc; e++) {
    if (!p.mask[e]) continue;
    gatherX(m.nodes, 2, conn, e, k, X); Ke.fill(0); Me.fill(0);
    const nu = 1 / (MU0 * p.muR[e]!), solid = role[e] === 1;
    const s = solid && isMetal(e) ? p.sigma[e]! : 0, l = solid && isLondon(e) ? 1 / (MU0 * p.lambda[e]! ** 2) : 0;
    for (let q = 0; q < rule.n; q++) {
      const det = physGrad(t, q, X, 2, G) * rule.wts[q]!, r = radius(q), w = det * r;
      for (let a = 0; a < k; a++) {
        const Na = t.N[q * k + a]!, ca = G[2 * a]! + (axi ? Na / r : 0), za = G[2 * a + 1]!;
        if (Fm) Fm[conn[k * e + a]!]! += nu * w * (axi ? rem![2 * e + 1]! * ca - rem![2 * e]! * za : rem![2 * e]! * za - rem![2 * e + 1]! * ca);   // int nu Br . curl w
        for (let b = 0; b < k; b++) { const Nb = t.N[q * k + b]!; Ke[k * a + b]! += nu * w * (za * G[2 * b + 1]! + ca * (G[2 * b]! + (axi ? Nb / r : 0))); if (solid) Me[k * a + b]! += Na * Nb * w; }
      }
    }
    for (let a = 0; a < k; a++) active[conn[k * e + a]!] = 1;
    for (let i = 0; i < k * k; i++) { const z = slots[k * k * e + i]!; K[z]! += Ke[i]! + l * Me[i]!; Ms[z]! += s * Me[i]!; }
  }
  for (const x of turns) if (x.facets) assembleFacets(m, pat, x.facets, { h: 1 / x.Ls, Kval: K, weight: axi ? 'r' : 'none' });

  // ---- given values of A
  const fixed = new Uint8Array(n), A0 = new Float64Array(n);
  for (let i = 0; i < n; i++) if (!active[i] || (axi && Math.abs(m.nodes[2 * i]!) <= axisTol)) fixed[i] = 1;
  for (const b of p.external) {
    if (axi && (b.Bx || b.By)) throw new Error(`${who}: an external field of an axisymmetric model has only Bz`);
    if (!axi && b.Bz) throw new Error(`${who}: an external field of a planar model has only Bx and By`);
    for (const v of facetNodes(m, facetsOn(m, b.select))) { fixed[v] = 1; const x = m.nodes[2 * v]!, y = m.nodes[2 * v + 1]!; A0[v] = axi ? b.Bz * x / 2 : b.Bx * y - b.By * x; }
  }
  const onFar = new Uint8Array(n), onZero = new Uint8Array(n), Amax = A0.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
  for (const b of p.external) for (const v of facetNodes(m, facetsOn(m, b.select))) onFar[v] = 1;
  for (const v of facetNodes(m, facetsOn(m, p.insulation))) {
    // the insulation boundary is a field line at A = 0; it has to be one of the applied field too
    if (onFar[v] && Math.abs(A0[v]!) > 1e-6 * Amax) throw new Error(`${who}: a magnetic-insulation boundary meets the external field where the potential of that field is not zero. ${axi ? 'Only the axis can be such a boundary' : 'A symmetry plane with magnetic-insulation has to run along the applied field through the origin of the coordinates'}; move the model, or give that boundary external-field too`);
    fixed[v] = 1; A0[v] = 0; onZero[v] = 1;
  }
  let plane: ReturnType<typeof symmetryPlane> = null;
  if (!axi) givenPotential();
  const held = Uint8Array.from(fixed);
  for (const x of turns) if (x.held) for (const v of x.nodes) held[v] = 1;
  for (const x of turns) if (x.facets && x.nodes.every((v) => fixed[v])) throw new Error(`${x.label}: the film lies on a boundary where the potential is already given`);
  requireHeld(m, p.mask, held, (place) => `${who}: nothing fixes the vector potential${place}: ${axi ? 'it neither reaches the axis nor has a magnetic-insulation boundary' : 'give an outer boundary magnetic-insulation, or make one conductor the return conductor'}`);
  /**
   * Planar conductors and boundaries with a given potential. Such a boundary acts as a lossless conductor at zero voltage:
   * a conductor cut by it, or a return conductor next to it, must not share its current with it unnoticed.
   */
  function givenPotential(): void {
    const at = (x: Turn, on: Uint8Array): boolean => x.nodes.some((v) => on[v] === 1);
    for (const x of turns) if (!x.owner && (at(x, onZero) || at(x, onFar))) throw new Error(`${who}: the conductor ${x.label} has no condition and touches a boundary where the vector potential is given. ${at(x, onFar) ? 'Move the external-field boundary away from it' : 'If the boundary is a symmetry plane that cuts the conductor, give the conductor return-conductor (zero voltage by symmetry, net current free in the half); else leave a gap between them'}`);
    const ret = turns.filter((x) => x.held);
    plane = ret.length ? symmetryPlane(ret) : null;
    if (ret.length && p.external.length) {
      // zero voltage is right only where all insulation lies on a field line at A = 0 through the origin and every return conductor is cut by it
      const along = plane && plane.nodes.some((v) => onFar[v]) && p.external.every((b) => onZero.every((z, v) => !z || Math.abs(b.Bx * m.nodes[2 * v + 1]! - b.By * m.nodes[2 * v]!) <= 1e-6 * Amax));
      if (!along || !plane!.all || ret.some((x) => at(x, onFar))) throw new Error(`${ret[0]!.owner}: a return conductor in an external field has no defined voltage: its current would depend on the origin of the coordinates. Remove return-conductor (a conductor without a condition carries induced current with no net current). Only in half a model it is right: magnetic-insulation on the whole symmetry plane, from the external field on, and each return conductor cut by that plane; leave the condition off the other conductors`);
    }
    if (p.external.length && facetGroups(m, facetsOn(m, p.insulation)).some((g) => !facetNodes(m, g).some((v) => onFar[v]))) notes.push('warning: magnetic-insulation inside an external field sets the potential to zero there, so the net current on that boundary depends on the origin of the coordinates; right only where symmetry puts the origin at its centre');
    if (!ret.length || p.external.length || ret.some((x) => at(x, onZero)) || !onZero.includes(1)) return;
    if (bodiesOf(m, p.mask).count > 1) throw new Error(`${ret[0]!.owner}: the model falls into separate parts, and a return conductor closes the coils of one part only; put each part into a physics of its own, or remove the magnetic-insulation boundary`);
    for (const x of ret) x.tied = true;
  }
  /**
   * The symmetry plane that cuts the return conductors: a straight line at A = 0 with the whole model on one side,
   * insulated over its full length, and the only given potential that they touch. `all`: it cuts each of their bodies;
   * `deep`: none lies flat on it (contact longer than twice the depth), as a ground plate on the wall of a box does.
   */
  function symmetryPlane(ret: Turn[]): { nodes: number[]; all: boolean; deep: boolean } | null {
    const kf = NPC[m.facets.type], px = (v: number): number => m.nodes[2 * v]!, py = (v: number): number => m.nodes[2 * v + 1]!, tol = 1e-9 * Math.max(rMax, zHi - zLo);
    const bodies: number[][] = ret.flatMap((x) => {
      if (x.facets) return [[...x.nodes]];
      const on = new Uint8Array(nc); for (const e of x.cells) on[e] = 1;
      return bodyCells(on).map((b) => [...new Set([...b].flatMap((e) => [...conn.subarray(k * e, k * e + k)]))]);
    });
    const films = ret.flatMap((x) => (x.facets ? [x] : [])), filmNode = new Set(films.flatMap((x) => [...x.nodes])), walls = facetsOn(m, p.insulation);
    let line: { x: number; y: number; tx: number; ty: number } | null = null, cut = 0, deep = true;
    const off = (v: number): number => (px(v) - line!.x) * line!.ty - (py(v) - line!.y) * line!.tx;
    for (const b of bodies) {
      const touch = b.filter((v) => onZero[v]); if (!touch.length) continue;
      cut++;
      const mine = new Set(b);
      for (const f of walls) {
        const q = m.facets.conn.subarray(kf * f, kf * f + kf);
        // a face of the conductor on the wall; of a film, the wall at its end
        if (!(filmNode.has(b[0]!) ? q.some((v) => mine.has(v)) : q.every((v) => mine.has(v)))) continue;
        const h = Math.hypot(px(q[1]!) - px(q[0]!), py(q[1]!) - py(q[0]!));
        line ??= { x: px(q[0]!), y: py(q[0]!), tx: (px(q[1]!) - px(q[0]!)) / h, ty: (py(q[1]!) - py(q[0]!)) / h };
        if ([...q].some((v) => Math.abs(off(v)) > tol)) return null;
      }
      if (!line || touch.some((v) => Math.abs(off(v)) > tol)) return null;
      const t = touch.map((v) => px(v) * line!.tx + py(v) * line!.ty), depthOf = b.reduce((s, v) => Math.max(s, Math.abs(off(v))), 0);
      if (t.reduce((s, v) => Math.max(s, v), -Infinity) - t.reduce((s, v) => Math.min(s, v), Infinity) > 2.02 * depthOf) deep = false;
    }
    if (!line) return null;
    let lo = 0, hi = 0; const nodes: number[] = [];
    for (let v = 0; v < n; v++) if (active[v]) { const d = off(v); lo = Math.min(lo, d); hi = Math.max(hi, d); if (Math.abs(d) <= tol) nodes.push(v); }
    if ((lo < -tol && hi > tol) || nodes.some((v) => !onZero[v])) return null;
    return { nodes, all: cut === bodies.length, deep };
  }
  const net = p.coils.reduce((s, x) => s + x.current * x.turns, 0) + turns.reduce((s, x) => s + (x.facets ? x.current : 0), 0);
  const biggest = Math.max(0, ...p.coils.map((x) => Math.abs(x.current * x.turns)), ...turns.map((x) => Math.abs(x.current)));
  if (!axi && Math.abs(net) > 1e-9 * biggest && !turns.some((x) => x.held)) notes.push(`the stated currents add up to ${Number(net.toPrecision(6))} A; the rest returns on the outer boundary, so the inductance depends on where that boundary is`);

  const free = Uint8Array.from(fixed, (f) => (f ? 0 : 1)), R = restrict(pat, K, free), nf = R.pat.n;
  const Ims = Float64Array.from(R.src, (z) => Ms[z]!);
  const px = Float64Array.from(R.inv, (v) => m.nodes[2 * v]!), py = Float64Array.from(R.inv, (v) => m.nodes[2 * v + 1]!);
  timer.stop('assemble');
  const sym = timer.time('analyze', () => analyze(R.pat, { ordering: 'nd', x: px, y: py }));

  // ---- excitations: stated currents, then one ampere per coil for the matrix
  const loose = turns.filter((x) => !x.held || x.tied), tied = loose.flatMap((x, j) => (x.tied ? [j] : [])), back = axi ? [] : turns.filter((x) => x.held);
  const owners = [...p.coils.map((x) => ({ id: x.id, current: x.current })), ...p.films.filter((f) => f.current !== undefined).map((f) => ({ id: f.id, current: f.current! }))];
  /** Times that the current of a coil or film passes through the plane of a planar model. */
  const passes = new Map(owners.map((o) => [o.id, known.some((x) => x.owner === o.id) ? p.coils.find((x) => x.id === o.id)!.turns : loose.filter((x) => x.owner === o.id).length]));
  const total = (amp: Map<string, number>): number => owners.reduce((s, o) => s + (amp.get(o.id) ?? 0) * passes.get(o.id)!, 0);
  const fields: FieldData[] = [], scalars: Solution['scalars'] = {};
  const per = axi ? '' : '/m', space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  /** cells of one permeability and one magnetisation share their values at common nodes */
  const matter = (e: number): string => (isMagnet(e) ? `${p.muR[e]} ${rem![2 * e]} ${rem![2 * e + 1]}` : `${p.muR[e]}`), kinds = new Map<string, number>();
  for (let e = 0; e < nc; e++) if (p.mask[e] && !kinds.has(matter(e))) kinds.set(matter(e), kinds.size);
  const oneMu = kinds.size === 1;
  let leakMax = 0, leakOf = 1;
  const grid = freqSteps(steps);
  let resMax = 0, worst = Infinity, worstAt = '';
  for (let fi = 0; fi < steps.length; fi++) {
    checkAbort(p.signal);
    p.progress?.('solve', fi / steps.length, `frequency ${fi + 1} of ${steps.length}`, { of: steps.length });
    const f = steps[fi]!, w = 2 * Math.PI * f, tag = multi ? `_${fi}` : '';
    const put = (name: string, value: number, unit: string): void => { scalars[name + tag] = scalar(value, unit); };
    const Aim = Ims.map((v) => w * v), fac = makeFactor(null, sym);
    let left = 0;
    timer.time('factor', () => { const r = fac.factor(R.val, Aim); if (!r.ok) throw new Error(`${who}: the system of equations could not be solved at ${f} Hz`); });
    const y = (x: Turn, i: number): Cx => [x.ql[i]!, w * x.qs[i]!];
    const dot = (x: Turn, a: { re: Float64Array; im: Float64Array }): Cx => { let re = 0, im = 0; for (let i = 0; i < x.nodes.length; i++) { const v = x.nodes[i]!, z = mul(y(x, i), [a.re[v]!, a.im[v]!]); re += z[0]; im += z[1]; } return [re, im]; };
    const solveFull = (br: Float64Array, bi: Float64Array, given: boolean, refine: boolean): { re: Float64Array; im: Float64Array } => {
      const r = new Float64Array(nf), s = new Float64Array(nf);
      for (let j = 0; j < nf; j++) {
        const v = R.inv[j]!; r[j] = br[v]!; s[j] = bi[v]!;
        if (given && p.external.length) for (let z = pat.rowptr[v]!; z < pat.rowptr[v + 1]!; z++) { const u = pat.colidx[z]!; if (fixed[u] && A0[u]) { r[j]! -= K[z]! * A0[u]!; s[j]! -= w * Ms[z]! * A0[u]!; } }
      }
      let x: { re: Float64Array; im: Float64Array };
      if (refine) { const q = fac.solveRefined(R.pat, R.val, Aim, r, s, { maxSteps: 3, tol: 1e-13 }); left = Math.max(left, q.relResidual); x = q; } else x = fac.solve(r, s);
      const re = given ? Float64Array.from(A0) : new Float64Array(n), im = new Float64Array(n);
      for (let j = 0; j < nf; j++) { re[R.inv[j]!] = x.re[j]!; im[R.inv[j]!] = x.im[j]!; }
      return { re, im };
    };
    // dense system of the conductor voltages
    const N = loose.length, S: Cx[] = new Array(N * N);
    timer.start('solve');
    for (let j = 0; j < N; j++) {
      const br = new Float64Array(n), bi = new Float64Array(n), x = loose[j]!;
      for (let i = 0; i < x.nodes.length; i++) { const q = y(x, i); br[x.nodes[i]!] = q[0]; bi[x.nodes[i]!] = q[1]; }
      const a = solveFull(br, bi, false, true);
      for (let i = 0; i < N; i++) { const d = dot(loose[i]!, a); S[N * i + j] = i === j ? [x.Yl - d[0], w * x.Ys - d[1]] : [-d[0], -d[1]]; }
    }
    // return conductors at an unknown voltage: one row for their current, the others for equal voltage
    if (tied.length) {
      const t0 = tied[0]!;
      for (let j = 0; j < N; j++) { const v: Cx = [0, 0]; for (const i of tied) { v[0] += S[N * i + j]![0]; v[1] += S[N * i + j]![1]; } S[N * t0 + j] = v; }
      const d = Math.hypot(...S[N * t0 + t0]!);
      for (const i of tied.slice(1)) for (let j = 0; j < N; j++) S[N * i + j] = [j === i ? d : j === t0 ? -d : 0, 0];
    }
    const solveDense = denseLU(S, N);
    /** Current of a return conductor. */
    const currentOf = (x: Turn, a: { re: Float64Array; im: Float64Array; U: Cx[] }): Cx => {
      const d = dot(x, a); if (!x.tied) return [-d[0], -d[1]];
      const z = mul([x.Yl, w * x.Ys], a.U[loose.indexOf(x)]!); return [z[0] - d[0], z[1] - d[1]];
    };
    /** Untied return conductors are held at zero voltage: with coils they must take the whole return current. */
    const balanced = <T extends { re: Float64Array; im: Float64Array; U: Cx[] }>(amp: Map<string, number>, a: T): T => {
      const big = Math.max(0, ...owners.map((o) => Math.abs((amp.get(o.id) ?? 0) * passes.get(o.id)!)));
      if (!back.length || tied.length || !big) return a;
      const s: Cx = [total(amp), 0]; for (const x of back) { const i = currentOf(x, a); s[0] += i[0]; s[1] += i[1]; }
      const leak = Math.hypot(...s);
      if (leak <= 1e-6 * big) return a;
      if (!plane?.deep) throw new Error(`${back[0]!.owner}: the return conductor touches a magnetic-insulation boundary, which takes ${Number(leak.toPrecision(3))} A of the current of the coils without resistance. Leave a gap between the return conductor and that boundary, or remove the condition there`);
      if (leak / big > leakMax / leakOf) { leakMax = leak; leakOf = big; }
      return a;
    };
    const drive = (amp: Map<string, number>, given: boolean): { re: Float64Array; im: Float64Array; U: Cx[] } => {
      const br = new Float64Array(n), bi = new Float64Array(n);
      for (const q of known) { const I = amp.get(q.owner) ?? 0; if (I) for (let i = 0; i < n; i++) br[i]! += I * q.load[i]!; }
      if (given && Fm) for (let i = 0; i < n; i++) br[i]! += Fm[i]!;
      const a0 = known.length || (given && (p.external.length || Fm)) ? solveFull(br, bi, given, true) : null;
      const rhs = loose.map((x): Cx => { const d: Cx = a0 ? dot(x, a0) : [0, 0]; return [(amp.get(x.owner) ?? 0) + d[0], d[1]]; });
      if (tied.length) {
        const s: Cx = [-total(amp), 0]; for (const i of tied) { s[0] += rhs[i]![0]; s[1] += rhs[i]![1]; rhs[i] = [0, 0]; }
        rhs[tied[0]!] = s;
      }
      const U = solveDense(rhs);
      if (!N) return balanced(amp, { ...(a0 ?? { re: new Float64Array(n), im: new Float64Array(n) }), U });
      loose.forEach((x, j) => { for (let i = 0; i < x.nodes.length; i++) { const q = mul(y(x, i), U[j]!); br[x.nodes[i]!]! += q[0]; bi[x.nodes[i]!]! += q[1]; } });
      return balanced(amp, { ...solveFull(br, bi, given, true), U });
    };
    /** Flux linkage (coil voltage over j w) of an owner in a solution. */
    const linkage = (id: string, a: { re: Float64Array; im: Float64Array; U: Cx[] }): Cx => {
      const q = known.find((x) => x.owner === id); let re = 0, im = 0;
      if (q) for (let i = 0; i < n; i++) { re += q.load[i]! * a.re[i]!; im += q.load[i]! * a.im[i]!; }
      else loose.forEach((x, j) => { if (x.owner === id) { re += a.U[j]![0]; im += a.U[j]![1]; } });
      // the voltage is that between the coil and the return conductors
      if (tied.length) { const u = a.U[tied[0]!]!, t = passes.get(id)!; re -= t * u[0]; im -= t * u[1]; }
      return [c * re, c * im];
    };
    const a = drive(new Map(owners.map((o) => [o.id, o.current])), true);
    timer.stop('solve'); timer.start('post');

    // ---- per coil
    const Rdc = (id: string): number => { const q = known.find((x) => x.owner === id); if (q) return q.Rdc; return loose.reduce((s, x) => s + (x.owner !== id || x.Yl > 0 ? 0 : c / x.Ys), 0); };
    let LI = 0, RI = 0, RdcAll = 0;
    // direct current through the return conductors (none where a symmetry plane cuts them: it closes the current): their resistances in parallel, none with a superconductor among them
    const Gret = back.reduce((s, x) => s + (x.Yl > 0 ? Infinity : x.Ys), 0), Vret = back.length && !plane ? total(new Map(owners.map((o) => [o.id, o.current]))) / Gret : 0;
    // with an applied field the coil voltage also holds the voltage that this field induces (planar: up to a constant)
    const applied = !!rem || p.external.some((b) => b.Bx || b.By || b.Bz);
    const driven = owners.filter((o) => o.current !== 0), I0 = driven.length ? Math.abs(driven[0]!.current) : 0;
    const strands = p.coils.some((x) => !x.solid && x.current !== 0);
    for (const o of driven) {
      const v = linkage(o.id, a), L = v[0] / o.current, dcR = Rdc(o.id) + (Vret ? passes.get(o.id)! * Vret / o.current : 0);
      // direct current: the resistance is that of the metal; else from the voltage
      const Rac = dc ? dcR : -w * v[1] / o.current;
      if (!applied) put(`L_${o.id}`, L, `H${per}`);
      if ((!applied || dc) && Number.isFinite(Rac) && Number.isFinite(dcR)) put(`R_${o.id}`, Rac, `ohm${per}`);
      if (Number.isFinite(dcR) && !dc) put(`Rdc_${o.id}`, dcR, `ohm${per}`);
      LI += v[0] * o.current; RI += Rac * o.current ** 2; RdcAll += dcR;
    }
    if (driven.length && driven.every((o) => Math.abs(Math.abs(o.current) - I0) <= 1e-12 * I0)) {
      if (!applied) put(axi ? 'L' : 'L_per_m', LI / I0 ** 2, `H${per}`);
      if (!strands) { if (!applied || dc) put(axi ? 'R' : 'R_per_m', RI / I0 ** 2, `ohm${per}`); if (!dc) put(axi ? 'Rdc' : 'Rdc_per_m', RdcAll, `ohm${per}`); }
    }
    for (const x of turns) if (x.held && x.owner) { const d = currentOf(x, a); put(`I_${x.owner}_re`, d[0], 'A'); if (!dc) put(`I_${x.owner}_im`, d[1], 'A'); }

    // ---- fields and integrals
    const U = new Map<Turn, Cx>(loose.map((x, j) => [x, a.U[j]!])), cellTurn: Array<Turn | undefined> = new Array(nc);
    for (const x of [...turns, ...dcTurns]) for (const e of x.cells) cellTurn[e] = x;
    const dens = new Float64Array(nc), densIm = new Float64Array(nc);   // strands
    for (const q of known) if (q.density) { const I = owners.find((o) => o.id === q.owner)!.current; for (let e = 0; e < nc; e++) if (q.density[e]) dens[e] = q.density[e]! * I; }
    const E0 = (x: Turn): number => x.current / x.Ys;
    /** Current density at a point of a cell with radius r and potential (ar, ai). */
    const Jat = (e: number, r: number, ar: number, ai: number): Cx => {
      const x = cellTurn[e]; if (!x) return [dens[e]!, densIm[e]!];
      if (dc && x.Yl === 0) return [p.sigma[e]! * E0(x) / r, 0];
      const u = U.get(x), g: Cx = u ? [ar - u[0] / r, ai - u[1] / r] : [ar, ai];
      const l = isLondon(e) ? 1 / (MU0 * p.lambda[e]! ** 2) : 0, s = isMetal(e) ? w * p.sigma[e]! : 0;
      return [-(l * g[0] - s * g[1]), -(l * g[1] + s * g[0])];
    };
    let P = 0, W = 0, Wk = 0, Wf = 0; const mean = dc ? 0.5 : 0.25;
    const Qd = new Float64Array(nc), J2 = new Float64Array(nc), hd = new Float64Array(nc);
    for (let e = 0; e < nc; e++) {
      if (!p.mask[e]) continue;
      gatherX(m.nodes, 2, conn, e, k, X);
      const nu = 1 / (MU0 * p.muR[e]!), x = cellTurn[e]; let area = 0, gx: Cx = [0, 0], gy: Cx = [0, 0];
      for (let q = 0; q < rule.n; q++) {
        const det = physGrad(t, q, X, 2, G) * rule.wts[q]!, r = radius(q), dV = c * det * r;
        let ar = 0, ai = 0, xr = 0, xi = 0, yr = 0, yi = 0;
        for (let b = 0; b < k; b++) { const v = conn[k * e + b]!, Nb = t.N[q * k + b]!, re = a.re[v]!, im = a.im[v]!; ar += Nb * re; ai += Nb * im; xr += G[2 * b]! * re; xi += G[2 * b]! * im; yr += G[2 * b + 1]! * re; yi += G[2 * b + 1]! * im; }
        const br = axi ? ar / r : 0, bi = axi ? ai / r : 0;
        // a magnet: energy counted from the state without H, int H . dB = (B - Br)^2 / (2 mu)
        W += isMagnet(e) ? mean * nu * dV * (axi ? (xr + br - rem![2 * e + 1]!) ** 2 + (yr + rem![2 * e]!) ** 2 : (xr + rem![2 * e + 1]!) ** 2 + (yr - rem![2 * e]!) ** 2)
          : mean * nu * dV * ((xr + br) ** 2 + (xi + bi) ** 2 + yr * yr + yi * yi);
        area += det;
        if (!x) continue;
        const J = Jat(e, r, ar, ai), jj = J[0] ** 2 + J[1] ** 2;
        J2[e]! += jj * det;
        // loss from the electric field: with a superconducting part only the normal current dissipates
        if (isMetal(e)) { const l = isLondon(e) ? 1 / (MU0 * p.lambda[e]! ** 2) : 0, s = w * p.sigma[e]!; const d = dc ? jj / p.sigma[e]! : 0.5 * (jj / (l * l + s * s)) * w * s; Qd[e]! += d * det; P += d * dV; }
        if (isLondon(e)) { const l = 1 / (MU0 * p.lambda[e]! ** 2), s = isMetal(e) ? w * p.sigma[e]! : 0; Wk += mean * dV * jj * l / (l * l + s * s); }
        // gradient of J up to the constant y: of A - U / r
        const u = U.get(x) ?? [0, 0], q2 = axi ? 1 / (r * r) : 0;
        gx = [gx[0] + det * (xr + u[0] * q2), gx[1] + det * (xi + u[1] * q2)]; gy = [gy[0] + det * yr, gy[1] + det * yi];
      }
      if (area) { Qd[e]! /= area; J2[e]! /= area; }
      if (x && !(dc && x.Yl === 0)) {
        // extent of the cell along the gradient of the current density, over the skin or penetration depth
        const useRe = Math.hypot(gx[0], gy[0]) >= Math.hypot(gx[1], gy[1]), dx = useRe ? gx[0] : gx[1], dy = useRe ? gy[0] : gy[1], g = Math.hypot(dx, dy);
        if (g > 0) { let lo = Infinity, hi = -Infinity; for (let b = 0; b < k; b++) { const s = (X[2 * b]! * dx + X[2 * b + 1]! * dy) / g; if (s < lo) lo = s; if (s > hi) hi = s; } hd[e] = (hi - lo) / depth(isMetal(e) ? w * p.sigma[e]! * MU0 * p.muR[e]! : 0, isLondon(e) ? p.muR[e]! / p.lambda[e]! ** 2 : 0); }
      }
    }
    // energy of the films: 1/2 Ls |K|^2, K = -(A - U / s) / Ls, field inside the film and moving carriers together; the
    // carriers alone hold the share x.kin of it
    for (const x of turns) if (x.facets) {
      const z = filmSquare(m, x.facets, a, U.get(x) ?? [0, 0], axi) / x.Ls * mean * c; Wf += z; Wk += x.kin! * z;
    }
    let jm = 0; for (const x of turns) for (const e of x.cells) jm = Math.max(jm, J2[e]!);
    let hmax = 0, he = -1; for (let e = 0; e < nc; e++) if (J2[e]! >= 0.01 * jm && hd[e]! > hmax) { hmax = hd[e]!; he = e; }
    if (hmax > 0) { put('cellsPerDepth', 1 / hmax, '1'); if (1 / hmax < worst) { worst = 1 / hmax; worstAt = `${domId(he)}${dc ? '' : ` at ${f} Hz`}`; } }
    if (!dc) put('freq', f, 'Hz');
    if (turns.length || dcTurns.length) put('P_loss', P, axi ? 'W' : 'W/m');
    put('W_m', W, axi ? 'J' : 'J/m');
    if (Wk > 0 && I0 > 0 && !applied && driven.every((o) => Math.abs(Math.abs(o.current) - I0) <= 1e-12 * I0)) {
      put(axi ? 'L_kin' : 'Lkin_per_m', Wk / (mean * I0 ** 2), `H${per}`);
      if (Wf > 0) put(axi ? 'L_film' : 'Lfilm_per_m', Wf / (mean * I0 ** 2), `H${per}`);
    }

    // ---- forces
    for (const b of p.forces ?? []) {
      const L = layerAround(m, p.mask, b, (e) => (cellTurn[e] || role[e] === 2 ? 'carries current' : isMagnet(e) ? 'is a magnet' : null), (e) => p.muR[e]!), ax = forceAxes(m);
      notes.push(...L.notes);
      const F = fieldForce(m, L, a.re, (e, Gu, u, r, out) => {
        out[2] = axi ? -Gu[1]! : Gu[1]!; out[3] = axi ? Gu[0]! + u / r : -Gu[0]!;
        for (let i = 0; i < 2; i++) out[i] = out[2 + i]! / (MU0 * p.muR[e]!);
      });
      F.forEach((v, i) => { if (Number.isFinite(v)) put(`F_${b.id}_${ax[i]}`, v, forceUnit(m)); });
    }

    // ---- stored fields
    const an = axi ? 'A_phi' : 'A_z', [b1, b2] = axi ? ['Br', 'Bz'] as const : ['Bx', 'By'] as const;
    const add = (name: string, unit: string, data: Float64Array, more: Partial<FieldData> = {}): void => { fields.push({ name, unit, space, components: 1, data, ...(dc ? {} : { step: fi }), ...more }); };
    const Bre = fieldB(m, a.re, p.mask, axisTol), Bim = dc ? null : fieldB(m, a.im, p.mask, axisTol);
    const group = oneMu ? new Int32Array(0) : Int32Array.from(p.muR, (_, e) => (p.mask[e] ? kinds.get(matter(e))! : -1));
    const split = (el: Float64Array): Partial<FieldData> => (oneMu ? {} : { elementNodal: el, cellGroup: group });
    const re = dc ? '' : '_re';
    add(an + re, 'Wb/m', a.re); add(b1 + re, 'T', Bre.b1, split(Bre.e1)); add(b2 + re, 'T', Bre.b2, split(Bre.e2));
    if (Bim) { add(`${an}_im`, 'Wb/m', a.im); add(`${b1}_im`, 'T', Bim.b1, split(Bim.e1)); add(`${b2}_im`, 'T', Bim.b2, split(Bim.e2)); }
    const norm = (x1: Float64Array, x2: Float64Array, x3?: Float64Array, x4?: Float64Array) => x1.map((v, i) => Math.hypot(v, x2[i]!, x3?.[i] ?? 0, x4?.[i] ?? 0));
    add('normB', 'T', norm(Bre.b1, Bre.b2, Bim?.b1, Bim?.b2), split(oneMu ? Bre.e1 : norm(Bre.e1, Bre.e2, Bim?.e1, Bim?.e2)));
    if (turns.length || known.length) {
      // current density at the cell nodes: exact there, and different on the two sides of a conductor surface
      const Jr = new Float64Array(nc), Ji = new Float64Array(nc), eJ = new Float64Array(nc * k).fill(NaN), nJ = new Float64Array(n), cnt = new Int32Array(n), gJ = new Int32Array(nc).fill(-1);
      const ref = shapeTable(m.cells.type, { dim: 2, n: 1, pts: Float64Array.of(1 / 3, 1 / 3), wts: Float64Array.of(0.5) });
      for (let e = 0; e < nc; e++) if (p.mask[e]) {
        const on = !!cellTurn[e] || role[e] === 2; gJ[e] = on ? 1 + m.cells.domain[e]! : 0;
        gatherX(m.nodes, 2, conn, e, k, X); let r = 0, ar = 0, ai = 0;
        for (let b = 0; b < k; b++) { const v = conn[k * e + b]!, Nb = ref.N[b]!; r += Nb * X[2 * b]!; ar += Nb * a.re[v]!; ai += Nb * a.im[v]!; }
        const J = on ? Jat(e, axi ? r : 1, ar, ai) : [0, 0]; Jr[e] = J[0]!; Ji[e] = J[1]!;
        for (let b = 0; b < k; b++) { const v = conn[k * e + b]!, z = on ? Jat(e, axi ? X[2 * b]! : 1, a.re[v]!, a.im[v]!) : [0, 0], q = Math.hypot(z[0]!, z[1]!); eJ[k * e + b] = q; if (on) { nJ[v]! += q; cnt[v]!++; } }
      }
      for (let i = 0; i < n; i++) if (cnt[i]! > 1) nJ[i]! /= cnt[i]!;
      add(`J${re}`, 'A/m^2', Jr, { space: 'DG0' }); if (!dc) add('J_im', 'A/m^2', Ji, { space: 'DG0' });
      add('normJ', 'A/m^2', nJ, { elementNodal: eJ, cellGroup: gJ });
      add('Q', 'W/m^3', Qd, { space: 'DG0' });
    }
    timer.stop('post');

    if (p.inductance) timer.time('solve', () => {
      for (const oj of owners) {
        const s = drive(new Map([[oj.id, 1]]), false);
        for (const oi of owners) {
          const v = linkage(oi.id, s); put(`L_${oi.id}_${oj.id}`, v[0], `H${per}`);
          if (!dc) put(`R_${oi.id}_${oj.id}`, -w * v[1], `ohm${per}`);
        }
      }
    });
    resMax = Math.max(resMax, left);
    if (!dc) { tellDirect(grid, fi, left); tellStep(p.progress, grid, fi, scalars); }
  }
  endDirect();
  if (!dc && p.coils.some((x) => !x.solid)) notes.push(`${p.coils.filter((x) => !x.solid).map((x) => x.id).join(', ')}: fine strands with uniform current; the resistance of the strands is not part of the results`);
  if (p.external.some((b) => b.Bx || b.By || b.Bz) && owners.some((o) => o.current !== 0)) notes.push('an external field acts on coils that carry current: inductance and resistance of the coils are left out, because the coil voltage also holds the voltage induced by that field; run the coils without external-field for R and L');
  if (rem && owners.some((o) => o.current !== 0)) notes.push('a magnet acts on coils that carry current: the inductance from the coil voltage (L_<coil>) is left out, because the flux of the magnet is in it too; the inductance matrix (setting inductance) is that of the currents alone');
  if (leakMax) notes.push(`warning: the return conductor ${[...new Set(back.map((x) => x.owner))].join(', ')} is cut by a magnetic-insulation boundary, taken as a symmetry plane: up to ${Number(leakMax.toPrecision(3))} A for ${Number(leakOf.toPrecision(3))} A in the coils close through that boundary without resistance. Right for half a model whose other half carries the opposite currents; at the wall of a box leave a gap instead`);
  if (worst < MIN_CELLS_PER_DEPTH) notes.push(`warning: the mesh does not resolve the current near the surface: ${Number(worst.toPrecision(2))} cells per ${p.lambda.some((v) => v > 0) ? 'penetration or skin' : 'skin'} depth in ${worstAt}; expect errors of resistance and loss of about 1 % at 0.5 and 6 % at 0.33 cells. Add a refinement on the surfaces of the conductors or lower the frequency`);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { physics: who, coils: p.coils, freqs: p.freqs, n } }), fields,
    ...(dc ? {} : { steps: grid }), scalars,
    stats: { ...FRESH, dof: nf + loose.length, nnz: R.pat.nnz, solver: 'complex LDL^T', residual: resMax }, timer,
  });
  attachMesh(sol, m);
  return Object.assign(sol, notes.length ? { notes } : {});
}

/** Decay length of a field with (d/dx)^2 A = (a + j b) A. */
const depth = (b: number, a: number): number => 1 / Math.sqrt((Math.hypot(a, b) + a) / 2);

const edgeKey = (a: number, b: number, n: number): number => Math.min(a, b) * n + Math.max(a, b);
/** Cell edges (by their end nodes) that belong to exactly one cell of the physics. */
function outerEdges(m: Mesh, mask: Uint8Array): Set<number> {
  const k = NPC[m.cells.type], nv = m.cells.type.startsWith('quad') ? 4 : 3, n = nNodes(m), out = new Set<number>();
  for (let e = 0; e < nCells(m); e++) if (mask[e]) for (let a = 0; a < nv; a++) { const q = edgeKey(m.cells.conn[k * e + a]!, m.cells.conn[k * e + ((a + 1) % nv)]!, n); if (!out.delete(q)) out.add(q); }
  return out;
}

/** Facets joined through shared nodes, one list per connected film. */
function facetGroups(m: Mesh, facets: number[]): number[][] {
  const kf = NPC[m.facets.type], up = new Map<number, number>();
  const root = (v: number): number => { while (up.get(v) !== v) v = up.get(v)!; return v; };
  for (const f of facets) { let r = -1; for (let a = 0; a < 2; a++) { const v = m.facets.conn[kf * f + a]!; if (!up.has(v)) up.set(v, v); const s = root(v); if (r < 0) r = s; else if (r !== s) up.set(s, r); } }
  const g = new Map<number, number[]>();
  for (const f of facets) { const r = root(m.facets.conn[kf * f]!); (g.get(r) ?? g.set(r, []).get(r)!).push(f); }
  return [...g.values()];
}

/** int |A - U / s|^2 s dS over facets. */
function filmSquare(m: Mesh, facets: number[], a: { re: Float64Array; im: Float64Array }, U: Cx, axi: boolean): number {
  const kf = NPC[m.facets.type], t = facetTable(m, 2 * cellOrder(m) + 2), X = new Float64Array(2 * kf);
  let sum = 0;
  for (const f of facets) {
    gatherX(m.nodes, 2, m.facets.conn, f, kf, X);
    for (let q = 0; q < t.rule.n; q++) {
      let r = 0, re = 0, im = 0;
      for (let b = 0; b < kf; b++) { const v = m.facets.conn[kf * f + b]!, N = t.N[q * kf + b]!; r += N * X[2 * b]!; re += N * a.re[v]!; im += N * a.im[v]!; }
      if (!axi) r = 1;
      sum += ((re - U[0] / r) ** 2 + (im - U[1] / r) ** 2) * r * facetJac(t, q, X, 2) * t.rule.wts[q]!;
    }
  }
  return sum;
}

/** Magnetic field at the nodes (averages of cell values) and in each cell at its nodes. Axisymmetric: B_r = -dA/dz, B_z = dA/dr + A/r; planar: B_x = dA/dy, B_y = -dA/dx. */
function fieldB(m: Mesh, A: Float64Array, mask: Uint8Array, axisTol: number): { b1: Float64Array; b2: Float64Array; e1: Float64Array; e2: Float64Array } {
  const type = m.cells.type, k = NPC[type], nc = nCells(m), n = nNodes(m), rd = REF_DIM[type]!, axi = !!m.axisym;
  const b1 = new Float64Array(n), b2 = new Float64Array(n), cnt = new Int32Array(n), e1 = new Float64Array(nc * k).fill(NaN), e2 = new Float64Array(nc * k).fill(NaN);
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k);
  const at = refNodes(type).map((r) => { const N = new Float64Array(k), dN = new Float64Array(k * rd); shape(type, r, N, dN); return { type, nn: k, rd, rule: { dim: 2, n: 1, pts: Float64Array.from(r), wts: Float64Array.of(1) }, N, dN }; });
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    gatherX(m.nodes, 2, m.cells.conn, e, k, X);
    for (let a = 0; a < k; a++) {
      physGrad(at[a]!, 0, X, 2, G);
      let d1 = 0, d2 = 0; for (let b = 0; b < k; b++) { const v = A[m.cells.conn[k * e + b]!]!; d1 += G[2 * b]! * v; d2 += G[2 * b + 1]! * v; }
      const v = m.cells.conn[k * e + a]!, r = X[2 * a]!;
      const p = axi ? -d2 : d2, q = axi ? d1 + (Math.abs(r) > axisTol ? A[v]! / r : d1) : -d1;
      e1[k * e + a] = p; e2[k * e + a] = q; b1[v]! += p; b2[v]! += q; cnt[v]!++;
    }
  }
  for (let v = 0; v < n; v++) if (cnt[v]) { b1[v]! /= cnt[v]!; b2[v]! /= cnt[v]!; }
  return { b1, b2, e1, e2 };
}

/** Solver of the N x N complex system S (row-major) by elimination with partial pivoting. */
function denseLU(S: Cx[], N: number): (b: Cx[]) => Cx[] {
  const A = S.map((v): Cx => [v[0], v[1]]), perm = Array.from({ length: N }, (_, i) => i);
  const div = (a: Cx, b: Cx): Cx => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  for (let j = 0; j < N; j++) {
    let best = j; for (let i = j + 1; i < N; i++) if (Math.hypot(...A[N * i + j]!) > Math.hypot(...A[N * best + j]!)) best = i;
    if (!(Math.hypot(...A[N * best + j]!) > 0)) throw new Error('magnetostatics: the currents of the conductors are not determined; give the model an outer boundary or a return conductor');
    if (best !== j) { for (let q = 0; q < N; q++) { const s = A[N * j + q]!; A[N * j + q] = A[N * best + q]!; A[N * best + q] = s; } const s = perm[j]!; perm[j] = perm[best]!; perm[best] = s; }
    for (let i = j + 1; i < N; i++) { const g = div(A[N * i + j]!, A[N * j + j]!); A[N * i + j] = g; for (let q = j + 1; q < N; q++) { const s = mul(g, A[N * j + q]!), z = A[N * i + q]!; A[N * i + q] = [z[0] - s[0], z[1] - s[1]]; } }
  }
  return (b) => {
    const x = perm.map((i): Cx => [b[i]![0], b[i]![1]]);
    for (let i = 0; i < N; i++) for (let q = 0; q < i; q++) { const s = mul(A[N * i + q]!, x[q]!); x[i] = [x[i]![0] - s[0], x[i]![1] - s[1]]; }
    for (let i = N - 1; i >= 0; i--) { for (let q = i + 1; q < N; q++) { const s = mul(A[N * i + q]!, x[q]!); x[i] = [x[i]![0] - s[0], x[i]![1] - s[1]]; } x[i] = div(x[i]!, A[N * i + i]!); }
    return x;
  };
}
