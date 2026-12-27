// Ported from eo-modulator-atlas/engine/src/semi/device.mjs at 5ce99b3 (GPL-3.0-or-later). Changes: TypeScript; reads @amp/mesh meshes (tri3, or tri6 split into four), SI units; doping, mobility, n_i and constants come from the problem; axisymmetric weight; gates; mesh building left out.
// SPDX-License-Identifier: GPL-3.0-or-later
// Discretisation of the drift-diffusion problem on P1 triangles: Poisson stiffness, box-method edge couplings (sum of
// cot / 2 over semiconductor triangles), control volumes, doping per control volume, contacts and scaling.
// Scaled unknowns: potentials by V_t = kB T / q, densities by C0 (largest net doping). Lengths in m.

import type { Mesh } from '@amp/spec/types';
import { buildPattern, triangleSlots, entryIndex } from '@amp/core/la/sparse';
import { facetNodes, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { FRESH } from '@amp/spec/fresh';

export interface SemiConstants { q: number; kB: number; eps0: number }
export interface SemiMobility {
  /** low-field mobilities (electrons, holes) at total doping N (1/m^3), m^2/(V s) */
  low(N: number): [number, number];
  /** mobility at field F (V/m) over its low-field value mu0, per carrier; absent = no field dependence */
  field?: { n(mu0: number, F: number): number; p(mu0: number, F: number): number };
  /** saturated velocities (electrons, holes), m/s, where the high-field law states them */
  vsat?: [number, number];
}
export interface SemiProblem {
  mesh: Mesh;
  /** 1 = cell belongs to the physics */
  mask: Uint8Array;
  /** 1 = semiconductor cell; the other cells of the mask are insulators */
  semi: Uint8Array;
  epsR: Float64Array;
  /** [N_D, N_A] in 1/m^3 at a point of a semiconductor cell */
  doping(cell: number, x: number, y: number): [number, number];
  T: number;
  ni: number;
  constants: SemiConstants;
  /** absent: only the state with every contact at the same voltage can be solved */
  mobility?: SemiMobility;
  srh?: { tauN: number; tauP: number; Et: number };
  contacts: Array<{ id: string; select: string[]; V: number }>;
  gates?: Array<{ id: string; select: string[]; V: number; shift: number }>;
}

/** Mobility unit of the scaled continuity rows, m^2/(V s) (any constant). */
export const MU_REF = 0.1;
/** Centroid of the part of a triangle that belongs to its first vertex. */
const KITE = [11 / 18, 7 / 36, 7 / 36] as const;

export type Device = ReturnType<typeof buildDevice>;

/** Vertex triangles of the mesh and their cell: tri3 as is, tri6 split into four similar triangles. */
export function triangles(m: Mesh): { tri: Int32Array; cell: Int32Array } {
  const nc = nCells(m), c = m.cells.conn;
  if (m.cells.type === 'tri3') return { tri: Int32Array.from(c), cell: Int32Array.from({ length: nc }, (_, i) => i) };
  if (m.cells.type !== 'tri6') throw new Error(`semiconductor: needs a 2D triangle mesh, got ${m.cells.type}`);
  const tri = new Int32Array(12 * nc), cell = new Int32Array(4 * nc), sub = [0, 3, 5, 3, 1, 4, 5, 4, 2, 3, 4, 5];
  for (let e = 0; e < nc; e++) { for (let a = 0; a < 12; a++) tri[12 * e + a] = c[6 * e + sub[a]!]!; cell.fill(e, 4 * e, 4 * e + 4); }
  return { tri, cell };
}

/**
 * Lawson flips until no inner edge of a domain has opposite angles above 180 degrees together. Uniform refinement of an
 * obtuse triangle makes such edges; their box-method coupling would be negative. Nodes, and edges between domains, stay.
 */
function makeDelaunay(tri: Int32Array, dom: (t: number) => number, X: (i: number) => number, Y: (i: number) => number, n: number): number {
  const nT = tri.length / 3, nb = new Int32Array(3 * nT).fill(-1), open = new Map<number, number>();
  // slot 3 t + a: edge opposite vertex a of triangle t; nb holds the slot on the other side
  for (let s = 0; s < 3 * nT; s++) {
    const t = (s / 3) | 0, a = s % 3, i = tri[3 * t + (a + 1) % 3]!, j = tri[3 * t + (a + 2) % 3]!, k = i < j ? i * n + j : j * n + i, o = open.get(k);
    if (o === undefined) open.set(k, s); else { nb[s] = o; nb[o] = s; open.delete(k); }
  }
  /** cot of the angle at vertex c of the triangle (c, i, j) */
  const cot = (c: number, i: number, j: number) => {
    const ax = X(i) - X(c), ay = Y(i) - Y(c), bx = X(j) - X(c), by = Y(j) - Y(c);
    return (ax * bx + ay * by) / Math.abs(ax * by - ay * bx);
  };
  const stack = Array.from({ length: 3 * nT }, (_, s) => s);
  let flips = 0;
  while (stack.length && flips < 20 * nT) {
    const s = stack.pop()!, o = nb[s]!;
    if (o < 0) continue;
    const t = (s / 3) | 0, u = (o / 3) | 0, a = s % 3, b = o % 3;
    if (dom(t) !== dom(u)) continue;
    const c = tri[s]!, i = tri[3 * t + (a + 1) % 3]!, j = tri[3 * t + (a + 2) % 3]!, d = tri[o]!;
    if (cot(c, i, j) + cot(d, i, j) >= -1e-9) continue;
    // (c, i, j) and (d, j, i) become (c, i, d) and (d, j, c)
    const ci = nb[3 * t + (a + 2) % 3]!, jc = nb[3 * t + (a + 1) % 3]!, slot = (v: number, w: number) => 3 * v + w;
    const uj = [0, 1, 2].find((q) => tri[3 * u + q] === j)!, ui = 3 - b - uj, id = nb[slot(u, uj)]!, dj = nb[slot(u, ui)]!;
    tri.set([c, i, d], 3 * t); tri.set([d, j, c], 3 * u);
    const link = (x: number, y: number) => { nb[x] = y; if (y >= 0) nb[y] = x; };
    link(3 * t, id); link(3 * t + 1, 3 * u + 1); link(3 * t + 2, ci);
    link(3 * u, jc); link(3 * u + 2, dj);
    for (const e of [3 * t, 3 * t + 2, 3 * u, 3 * u + 2]) stack.push(e);
    flips++;
  }
  return flips;
}

export function buildDevice(p: SemiProblem) {
  const m = p.mesh, nN = nNodes(m), axi = !!m.axisym;
  const all = triangles(m), keep: number[] = [];
  for (let t = 0; t < all.cell.length; t++) if (p.mask[all.cell[t]!]) keep.push(t);
  const nT = keep.length, tri = new Int32Array(3 * nT), cell = new Int32Array(nT);
  keep.forEach((t, k) => { for (let a = 0; a < 3; a++) tri[3 * k + a] = all.tri[3 * t + a]!; cell[k] = all.cell[t]!; });
  const X = (i: number) => m.nodes[2 * i]!, Y = (i: number) => m.nodes[2 * i + 1]!;
  makeDelaunay(tri, (t) => m.cells.domain[cell[t]!]!, X, Y, nN);
  const { q, kB, eps0 } = p.constants, Vt = kB * p.T / q;
  const pat = buildPattern(nN, tri), slots = triangleSlots(pat, tri);
  const K = new Float64Array(pat.nnz), wSemi = new Float64Array(pat.nnz);
  const cvArea = new Float64Array(nN), nd = new Float64Array(nN), na = new Float64Array(nN);
  const isSemi = new Uint8Array(nN), active = new Uint8Array(nN);
  const grad = [0, 0, 0, 0, 0, 0], fT: number[] = [], fG: number[] = [], share: Array<[number, number, number]> = [];
  for (let t = 0; t < nT; t++) {
    const v = [tri[3 * t]!, tri[3 * t + 1]!, tri[3 * t + 2]!] as const, semi = p.semi[cell[t]!]!, eps = p.epsR[cell[t]!]!;
    const D = (X(v[1]) - X(v[0])) * (Y(v[2]) - Y(v[0])) - (X(v[2]) - X(v[0])) * (Y(v[1]) - Y(v[0]));
    for (let a = 0; a < 3; a++) {
      const j = v[(a + 1) % 3]!, k = v[(a + 2) % 3]!;
      grad[2 * a] = (Y(j) - Y(k)) / D;
      grad[2 * a + 1] = (X(k) - X(j)) / D;
    }
    const W = Math.abs(D) / 2 * (axi ? 2 * Math.PI * (X(v[0]) + X(v[1]) + X(v[2])) / 3 : 1);
    for (let a = 0; a < 3; a++) {
      active[v[a]!] = 1;
      for (let b = 0; b < 3; b++) {
        const g = W * (grad[2 * a]! * grad[2 * b]! + grad[2 * a + 1]! * grad[2 * b + 1]!), s = slots[9 * t + 3 * a + b]!;
        K[s]! += eps * g;
        if (semi && a !== b) wSemi[s]! -= g;
      }
    }
    if (!semi) continue;
    if (p.mobility?.field) {
      const k = fT.length / 3; fT.push(...v); fG.push(...grad);
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3, i = v[a]!, j = v[b]!;
        share.push([entryIndex(pat, Math.min(i, j), Math.max(i, j)), k, Math.abs(W * (grad[2 * a]! * grad[2 * b]! + grad[2 * a + 1]! * grad[2 * b + 1]!)) + 1e-6 * W * (grad[2 * a]! ** 2 + grad[2 * a + 1]! ** 2)]);
      }
    }
    for (let a = 0; a < 3; a++) {
      const i = v[a]!, j = v[(a + 1) % 3]!, k = v[(a + 2) % 3]!;
      const x = KITE[0] * X(i) + KITE[1] * X(j) + KITE[2] * X(k), y = KITE[0] * Y(i) + KITE[1] * Y(j) + KITE[2] * Y(k);
      const A = Math.abs(D) / 6 * (axi ? 2 * Math.PI * x : 1), [d, c] = p.doping(cell[t]!, x, y);
      if (!(d >= 0 && c >= 0 && Number.isFinite(d + c))) throw new Error(`semiconductor: the doping at (${x}, ${y}) m is ${d} (donors) and ${c} (acceptors) 1/m^3; it must be zero or positive`);
      isSemi[i] = 1; cvArea[i]! += A; nd[i]! += A * d; na[i]! += A * c;
    }
  }
  if (!isSemi.some((v) => v)) throw new Error('semiconductor: no semiconductor cell in the selection');
  // couplings that are still negative (obtuse angle opposite an outer edge or a domain edge) are set to zero and counted
  let wMax = 0, clamped = 0, clampedMax = 0;
  for (let z = 0; z < pat.nnz; z++) wMax = Math.max(wMax, Math.abs(wSemi[z]!));
  const eI: number[] = [], eJ: number[] = [], eW: number[] = [], sIJ: number[] = [], sJI: number[] = [];
  for (let i = 0; i < nN; i++) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) {
    const j = pat.colidx[z]!, w = wSemi[z]!;
    if (j <= i) continue;
    if (w < -1e-9 * wMax) { clamped++; clampedMax = Math.max(clampedMax, -w / wMax); }
    if (!(w > 1e-14 * wMax)) continue;
    eI.push(i); eJ.push(j); eW.push(w); sIJ.push(z); sJI.push(entryIndex(pat, j, i));
  }
  let C0 = p.ni;
  for (let i = 0; i < nN; i++) if (isSemi[i]) { nd[i]! /= cvArea[i]!; na[i]! /= cvArea[i]!; C0 = Math.max(C0, Math.abs(nd[i]! - na[i]!)); }
  const Chat = Float64Array.from(nd, (v, i) => (v - na[i]!) / C0);
  const muN = new Float64Array(nN), muP = new Float64Array(nN);
  if (p.mobility) for (let i = 0; i < nN; i++) if (isSemi[i]) [muN[i], muP[i]] = p.mobility.low(nd[i]! + na[i]!);
  // terminals: contacts first, then gates
  const termOf = new Int16Array(nN).fill(-1), gates = p.gates ?? [], terms = [...p.contacts, ...gates], nContacts = p.contacts.length;
  if (!nContacts) throw new Error('semiconductor: no contact. Add an ohmic contact on the boundary of the semiconductor');
  const termNodes = terms.map((c, k) => {
    const nodes = facetNodes(m, facetsOn(m, c.select)).filter((i) => active[i]);
    for (const i of nodes) {
      if (termOf[i]! >= 0) throw new Error(`semiconductor: '${terms[termOf[i]!]!.id}' and '${c.id}' touch each other`);
      termOf[i] = k;
      if (k >= nContacts && isSemi[i]) throw new Error(`semiconductor: gate '${c.id}' touches the semiconductor; it needs an insulator between, or use a contact`);
    }
    if (k < nContacts && nodes.filter((i) => isSemi[i]).length < 2) throw new Error(`semiconductor: contact '${c.id}' does not lie on the semiconductor. Use a gate on an insulator`);
    if (!nodes.length) throw new Error(`semiconductor: gate '${c.id}' does not lie on the selected domains`);
    return nodes;
  });
  const contactType = termNodes.slice(0, nContacts).map((nodes): 'n' | 'p' => { let s = 0; for (const i of nodes) if (isSemi[i]) s += cvArea[i]! * Chat[i]!; return s >= 0 ? 'n' : 'p'; });
  checkConnected(nN, eI, eJ, (i) => !!isSemi[i], (i) => termOf[i]! >= 0, 'a part of the semiconductor touches no contact; add one, or leave it out of the doping list');
  checkConnected(nN, Array.from(tri, (_, a) => tri[a]!), Array.from(tri, (_, a) => tri[a - a % 3 + (a + 1) % 3]!), (i) => !!active[i], (i) => termOf[i]! >= 0, 'a part of the model touches no contact and no gate, so its potential is not fixed');
  const niHat = p.ni / C0, kappa = 1 / (MU_REF * Vt);
  const e = p.srh ? Math.exp(p.srh.Et / Vt) : 1;
  return {
    nN, pat, K, isSemi, active, cvArea, ND: nd, NA: na, Chat, muN, muP, termOf, termNodes, nContacts, contactType,
    termIds: terms.map((c) => c.id), gateShift: gates.map((g) => g.shift / Vt), fieldLaw: p.mobility?.field ?? null, hasMobility: !!p.mobility,
    srh: p.srh ? { ...FRESH, tauN: p.srh.tauN, tauP: p.srh.tauP, n1: niHat * e, p1: niHat / e } : null,
    diag: Int32Array.from({ length: nN }, (_, i) => entryIndex(pat, i, i)),
    edges: { n: eI.length, i: Int32Array.from(eI), j: Int32Array.from(eJ), w: Float64Array.from(eW), sij: Int32Array.from(sIJ), sji: Int32Array.from(sJI) }, cells: p.mobility?.field ? driveCells(sIJ, fT, fG, share) : null,
    scale: { ...FRESH, Vt, ni: p.ni, C0, niHat, kappa, lambda2: q * C0 / (eps0 * Vt), q, eps0 },
    stats: { ...FRESH, clamped, clampedMax },
  };
}

interface DriveCells { tri: Int32Array; grad: Float64Array; ofEdge: Int32Array; weight: Float64Array }
/** Semiconductor triangles with their gradients, and for every edge the triangles beside it with weights that add up to 1. */
function driveCells(sij: number[], tri: number[], grad: number[], share: Array<[number, number, number]>): DriveCells {
  const at = new Map(sij.map((z, e) => [z, e])), cell = new Int32Array(2 * sij.length).fill(-1), w = new Float64Array(2 * sij.length);
  for (const [z, t, g] of share) { const e = at.get(z); if (e !== undefined) { const k = 2 * e + (cell[2 * e]! < 0 ? 0 : 1); cell[k] = t; w[k] = g; } }
  for (let e = 0; e < sij.length; e++) { const s = w[2 * e]! + w[2 * e + 1]!; w[2 * e]! /= s; w[2 * e + 1]! /= s; }
  return { tri: Int32Array.from(tri), grad: Float64Array.from(grad), ofEdge: cell, weight: w };
}

function checkConnected(n: number, a: ArrayLike<number>, b: ArrayLike<number>, member: (i: number) => boolean, held: (i: number) => boolean, text: string): void {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; } return i; };
  for (let e = 0; e < a.length; e++) { const x = find(a[e]!), y = find(b[e]!); if (x !== y) parent[x] = y; }
  const ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (member(i) && held(i)) ok[find(i)] = 1;
  for (let i = 0; i < n; i++) if (member(i) && !ok[find(i)]) throw new Error(`semiconductor: ${text}`);
}
