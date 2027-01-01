// SPDX-License-Identifier: GPL-3.0-or-later
// `emw` in a periodic cell (lane em-bands-3d, 2026-12-28): modes E(x + a) = E(x) exp(-j k.a) of a lossless cell with one to
// three periodic pairs of sides, electric or magnetic walls on the others, at one wavevector (eigen study) or along a path
// (bands study). Edge elements of order 1 or 2, curl (1/mu_r) curl E = k0^2 eps_r E, time convention exp(+j omega t).
// Images: the edge functions follow the order of the node numbers. The nodes are renumbered by (original node, translation),
// so an edge or a face and its image have the same order and their unknowns differ by the factor alone. The reduction to the
// originals and the Hermitian eigenproblem with its count of the modes are common/bloch.ts.
// Static fields: the curl vanishes for G phi, the gradients of the potentials that repeat with the same factor. The
// projection x - G (G^H M G)^-1 G^H M x takes them out of every search vector, and their number, known exactly, is taken off
// the count. Static fields that are no such gradient (uniform fields at the zone centre, the field between separate metals)
// are found by the search, at 0 Hz. Those of them that are the ends of bands stay in the list: as many as the null space is
// larger than that of the next wavevector on the path.

import { FRESH } from '@amp/spec/fresh';
import type { FieldData, Mesh, RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import { SparseCholesky, analyze, buildElementPattern, elementSlots, type SymbolicAnalysis } from '@amp/core/la/sparse';
import { csrMatMat, csrTranspose } from '@amp/core/la/amg';
import { tetMatricesP } from '@amp/core/fem/hcurl';
import { buildSpace } from '@amp/core/fem/space';
import { BlochReduction, PeriodicNodes, bandPath, embedValues, embedding, hermitianEigen, hermitianMul, isRealMatrix, pathReasons, type CVec, type Embedding, type HermitianResult } from '../common/bloch.ts';
import { bcsOf, cellProps, eigenStudy, optionalCellProp, physicsNode, q as quantityOf } from '../common/ctx.ts';
import { eigenCheckNote, markOpen } from '../common/eigen.ts';
import { NPC, facetsOn, selectEntities } from '../common/mesh.ts';
import { orientationMatrix, type OrientationSpec } from '../elastic/crystal.ts';
import { uniaxialEps } from '../electrostatics/aniso.ts';
import type { Csr } from '../common/scalar.ts';
import { StageTimer, attachMesh, checkAbort, makeSolution, scalar } from '../common/solution.ts';
import { CellEval, tensorMatrices, type Tensor } from './elements.ts';
import { C0, inCellOrder, toHcurlMesh, type HcurlMesh } from './base.ts';
import { cellDissection } from './order.ts';
import { cellForm, energyFields, energyOf, magnetic, magneticFields, permittivityFields, volumes } from './fields.ts';
import { curvedTetMatrices, mediaGroups, nodalFields, tetGrads } from './index.ts';

export const EM_CELL_NORMALIZATION = 'the largest |E| at a node is 1 V/m, its largest component real and positive; time convention exp(+j omega t), E(x + a) = E(x) exp(-j k.a)';

export interface EmCellProblem {
  mesh: Mesh; order: 1 | 2;
  /** per cell; cells with mask 0 are left out */
  epsR: Float64Array; muR: Float64Array; mask?: Uint8Array;
  /** crystals: relative permittivity as a real symmetric 3 x 3 matrix (row by row, model axes); of: its index per cell, -1 = epsR */
  tensors?: { of: Int32Array; eps: number[][] };
  pec: string[];
  /** k: k.a / (2 pi) along the pair, for one wavevector; m: half of a body that a half turn maps onto itself (alone): 0 or 1, E(R x) = (-1)^m R E(x) */
  periodic: Array<{ id: string; select: string[]; k?: number; m?: number }>;
  nModes: number;
  /** absent: one wavevector */
  path?: { kPath: Array<{ label: string; k: number[] }>; interpolate: number };
  shiftHz?: number | null;
  spec?: unknown; signal?: AbortSignal; progress?: RunContext['progress'];
}
export interface EmBands {
  labels: Array<{ index: number; label: string }>; k: number[][]; kReduced: number[][]; distance: number[]; f: number[][];
  lattice: { a: number[][]; b: number[][] }; fieldSteps: Array<{ step: number; label: string; k: number; band: number }>;
  /** half of a body: axis, m */
  turn?: { centre: [number, number]; sectors: number; m: number };
}
export interface EmCellDetail {
  /** per wavevector: residuals, gradients taken out, static fields found beside them, and the count of the modes (common/count.ts) */
  residual: number[][]; gradients: number[]; statics: number[]; check: Array<HermitianResult['check']>;
  /** largest share of a gradient left in a mode: |G^H M x| / |M x| */
  divergence: number;
}
export type EmCellSolution = Solution & { detail: EmCellDetail };

// ----------------------------------------------------------------------------------------------------------- images

/** Half of a body: E(R x) = sign R E(x) with R the half turn about z; side of each node: 0 none, 1 and 2 the two sides, 3 the axis. */
interface Half { sign: 1 | -1; side: Uint8Array }
/** The mesh with its nodes numbered by (original node, translation); `old`: new number -> number in the given mesh. */
function ordered(mesh: Mesh, pm: PeriodicNodes): { mesh: Mesh; old: Int32Array; root: Int32Array; T: Float64Array; key: (v: number, w: number) => string; half: Half | null } {
  const nn = pm.nn, span = Math.max(0, ...pm.lattice.map((a) => Math.hypot(...a))) || 1, t = Int32Array.from(pm.T, (x) => Math.round((1e6 * x) / span));
  const old = Int32Array.from({ ...FRESH, length: nn }, (_, i) => i).sort((a, b) => pm.root[a]! - pm.root[b]! || t[3 * a]! - t[3 * b]! || t[3 * a + 1]! - t[3 * b + 1]! || t[3 * a + 2]! - t[3 * b + 2]!);
  const at = new Int32Array(nn); old.forEach((v, i) => { at[v] = i; });
  const nodes = new Float64Array(3 * nn), T = new Float64Array(3 * nn), tq = new Int32Array(3 * nn), root = new Int32Array(nn);
  old.forEach((v, i) => { for (let d = 0; d < 3; d++) { nodes[3 * i + d] = mesh.nodes[3 * v + d]!; T[3 * i + d] = pm.T[3 * v + d]!; tq[3 * i + d] = t[3 * v + d]!; } root[i] = at[pm.root[v]!]!; });
  if (pm.turn) {
    // sides of a half turn: 1 and 2, the axis 3. Edges and faces with all corners on one side are images of those on the other
    const side = new Uint8Array(nn), name = (v: number, w: number): string => `${root[w]},${(side[v]! & side[w]!) ? 'side' : `${v}-${w}`}`;
    // T counts from the original to its image: the original may lie on either side
    for (let v = 0; v < nn; v++) if (root[v] !== v) { const back = T[3 * v]! < 0; side[v] = back ? 1 : 2; side[root[v]!] = back ? 2 : 1; }
    for (const v of pm.turn.axis) side[at[v]!] = 3;
    return { ...FRESH, old, root, T, half: { ...FRESH, sign: pm.turn.m % 2 ? -1 : 1, side }, mesh: { ...mesh, nodes, cells: { ...mesh.cells, conn: mesh.cells.conn.map((v) => at[v]!) }, facets: { ...mesh.facets, conn: mesh.facets.conn.map((v) => at[v]!) } }, key: name };
  }
  return {
    half: null, old, root, T, mesh: { ...mesh, nodes, cells: { ...mesh.cells, conn: mesh.cells.conn.map((v) => at[v]!) }, facets: { ...mesh.facets, conn: mesh.facets.conn.map((v) => at[v]!) } },
    // the original of w and its translation as seen from v
    key: (v, w) => `${root[w]},${tq[3 * w]! - tq[3 * v]!},${tq[3 * w + 1]! - tq[3 * v + 1]!},${tq[3 * w + 2]! - tq[3 * v + 2]!}`,
  };
}

/** Originals of unknowns that belong to edges or faces, and the node whose translation (less that of the original) an unknown has. */
interface Images { nn: number; root: Int32Array; first: Int32Array; /** half turn: 1 for an unknown on the other side than its original; the factor is then the sign */ over?: Uint8Array; sign?: 1 | -1 }
/** p = exp(-j k.(T of its first node - T of the first node of the original)) per unknown. */
function factors(im: Images, T: Float64Array, k: readonly number[]): CVec {
  const re = new Float64Array(im.nn), out = new Float64Array(im.nn);
  if (im.over) { for (let i = 0; i < im.nn; i++) re[i] = im.over[i] ? im.sign! : 1; return { re, im: out }; }
  for (let i = 0; i < im.nn; i++) {
    const a = im.first[i]!, b = im.first[im.root[i]!]!;
    let s = 0;
    for (let d = 0; d < 3; d++) s += k[d]! * (T[3 * a + d]! - T[3 * b + d]!);
    const x = Math.cos(s), y = -Math.sin(s), real = Math.abs(y) < 1e-12;   // the matrices of a factor 1 or -1 are real
    re[i] = real ? Math.sign(x) : x; out[i] = real ? 0 : y;
  }
  return { re, im: out };
}

// ------------------------------------------------------------------------------------------------------- the cell

/** Eigenvalues of a symmetric 3 x 3 matrix in rising order (Smith 1961). */
export function symEigen3(A: readonly number[]): [number, number, number] {
  const [a, b, c, , d, e, , , f] = A as [number, number, number, number, number, number, number, number, number], m = (a + d + f) / 3, p = Math.sqrt(((a - m) ** 2 + (d - m) ** 2 + (f - m) ** 2 + 2 * (b * b + c * c + e * e)) / 6);
  if (p < 1e-14 * Math.abs(m)) return [m, m, m];
  const [x, y, z] = [(a - m) / p, (d - m) / p, (f - m) / p], [u, v, w] = [b / p, c / p, e / p], t = Math.acos(Math.min(1, Math.max(-1, (x * (y * z - w * w) - u * (u * z - w * v) + v * (u * w - y * v)) / 2))) / 3, hi = m + 2 * p * Math.cos(t), lo = m + 2 * p * Math.cos(t + (2 * Math.PI) / 3);
  return [lo, 3 * m - hi - lo, hi];
}

type Space = { nDof: number; ndt: number; tetDofs: Int32Array; faceDofs: (v: ArrayLike<number>) => Int32Array };
interface Cell {
  mesh: Mesh; old: Int32Array; hm: HcurlMesh; space: Space; curved: boolean;
  /** edge elements: matrices before the reduction, reduction, images */
  pat: Csr; K: Float64Array; M: Float64Array; red: BlochReduction; im: Images;
  /** potentials (nodes, then edges for order 2): G^T M G before the reduction, reduction, images */
  hPat: Csr; H: Float64Array; hRed: BlochReduction; hIm: Images; hFixed: Uint8Array;
  T: Float64Array;
  /** static shift scale (pi / size)^2 / largest eps mu */
  scale: number;
  half: Half | null;
  /** volume of each cell; curl and mass matrix of a cell, overwritten by the next call */
  V: Float64Array; element: (t: number) => [Float64Array, Float64Array];
}

function buildCell(p: EmCellProblem, pm: PeriodicNodes): Cell {
  const { mesh, old, root, T, key, half } = ordered(p.mesh, pm), { order } = p;
  const hm = toHcurlMesh(mesh), space = buildSpace(hm, order) as unknown as Space, { nDof, ndt, tetDofs } = space, nE = hm.nEdges, nN = hm.nNodes, nT = hm.nTets, on = (t: number) => !p.mask || p.mask[t] === 1;
  // matrices of the whole cell
  const pat = buildElementPattern(nDof, tetDofs, ndt) as Csr, slots = elementSlots(pat, tetDofs, ndt) as Int32Array, K = new Float64Array(pat.nnz), M = new Float64Array(pat.nnz);
  const n2 = ndt * ndt, Se = new Float64Array(n2), Me = new Float64Array(n2), zero = new Float64Array(n2), zero2 = new Float64Array(n2), g = new Float64Array(12), P = new Float64Array(12), X = new Float64Array(30), work = {};
  const live = new Uint8Array(nDof), nodeLive = new Uint8Array(nN), edgeLive = new Uint8Array(nE);
  const crystals = (p.tensors?.eps ?? []).map((e) => ({ ...FRESH, top: symEigen3(e)[2]!, at: ((_x, _y, _z, r, i) => { r.set(e); i.fill(0); }) as Tensor })), full = crystals.length ? new CellEval(hm, order, true, 4) : null;
  let most = 0;
  const element = (t: number): [Float64Array, Float64Array] => {
    const eps = p.epsR[t]!, nu = 1 / p.muR[t]!, own = crystals[p.tensors?.of[t] ?? -1];
    if (own) tensorMatrices(full!.at(t), (_x, _y, _z, r, i) => { r.fill(0); i.fill(0); r[0] = r[4] = r[8] = nu; }, own.at, Se, zero, Me, zero2);
    else if (hm.geo10 && hm.curved[t]) {
      for (let a = 0; a < 10; a++) for (let d = 0; d < 3; d++) X[3 * a + d] = mesh.nodes[3 * hm.geo10[10 * t + a]! + d]!;
      curvedTetMatrices(order, X, nu, eps, Se, Me);
    } else {
      for (let a = 0; a < 4; a++) for (let d = 0; d < 3; d++) P[3 * a + d] = mesh.nodes[3 * hm.tets[4 * t + a]! + d]!;
      const V = tetGrads(P, g);
      tetMatricesP(order, g, V, { re: [nu, nu, nu], im: [0, 0, 0] }, { re: [eps, eps, eps], im: [0, 0, 0] }, Se, zero, Me, zero2, work);
    }
    return [Se, Me];
  };
  for (let t = 0; t < nT; t++) {
    if (!on(t)) continue;
    most = Math.max(most, (crystals[p.tensors?.of[t] ?? -1]?.top ?? p.epsR[t]!) * p.muR[t]!);
    element(t);
    for (let i = 0; i < ndt; i++) live[tetDofs[ndt * t + i]!] = 1;
    for (let i = 0; i < 4; i++) nodeLive[hm.tets[4 * t + i]!] = 1;
    for (let e = 0; e < 6; e++) edgeLive[hm.tetEdges[6 * t + e]!] = 1;
    for (let i = 0; i < n2; i++) { const s = slots[n2 * t + i]!; K[s]! += Se[i]!; M[s]! += Me[i]!; }
  }
  // electric walls
  const kf = NPC[mesh.facets.type], corners = (f: number): number[] => [0, 1, 2].map((i) => mesh.facets.conn[kf * f + i]!).sort((a, b) => a - b), nodeFixed = new Uint8Array(nN), edgeFixed = new Uint8Array(nE), held = Uint8Array.from(live, (v) => (v ? 0 : 1));
  for (const f of p.pec.length ? facetsOn(mesh, p.pec) : []) {
    const v = corners(f);
    for (const d of space.faceDofs(v)) held[d] = 1;
    for (const a of v) nodeFixed[a] = 1;
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) edgeFixed[hm.edgeIndex(v[i]!, v[j]!)!] = 1;
  }
  // images: edges and faces whose nodes have the same originals and lie alike
  const edgeRoot = new Int32Array(nE), faceVerts: number[] = [], seen = new Map<string, number>(), count = new Int32Array(nE);
  for (let e = 0; e < nE; e++) { const a = hm.edges[2 * e]!, k = `${root[a]};${key(a, hm.edges[2 * e + 1]!)}`, r = seen.get(k); if (r === undefined) seen.set(k, e); edgeRoot[e] = r ?? e; count[edgeRoot[e]!]!++; }
  const im: Images = { ...FRESH, nn: nDof, root: new Int32Array(nDof), first: new Int32Array(nDof) };
  for (let e = 0; e < nE; e++) for (let c = 0; c < order; c++) { im.root[c * nE + e] = c * nE + edgeRoot[e]!; im.first[c * nE + e] = hm.edges[2 * e]!; }
  if (order === 2) {
    const nF = (nDof - 2 * nE) / 2, done = new Uint8Array(nF), faces = new Map<string, number>();
    for (let t = 0; t < nT; t++) for (const [q, [i, j, k]] of ([[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]] as const).entries()) {
      const id = (tetDofs[ndt * t + 12 + 2 * q]! - 2 * nE) / 2;
      if (done[id]) continue;
      done[id] = 1;
      faceVerts[3 * id] = hm.tets[4 * t + i]!; faceVerts[3 * id + 1] = hm.tets[4 * t + j]!; faceVerts[3 * id + 2] = hm.tets[4 * t + k]!;
    }
    for (let id = 0; id < nF; id++) {
      const [a, b, c] = [faceVerts[3 * id]!, faceVerts[3 * id + 1]!, faceVerts[3 * id + 2]!], k = `${root[a]};${key(a, b)};${key(a, c)}`, r = faces.get(k) ?? id;
      if (r === id) faces.set(k, id);
      for (let s = 0; s < 2; s++) { im.root[2 * nE + 2 * id + s] = 2 * nE + 2 * r + s; im.first[2 * nE + 2 * id + s] = a; }
    }
  }
  // every edge on a periodic side needs its image, and a wall ends on both sides alike
  for (const f of pm.facets) { const v = corners(f); for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) if (count[edgeRoot[hm.edgeIndex(v[i]!, v[j]!)!]!]! < 2 && !(half && half.side[v[i]!] === 3 && half.side[v[j]!] === 3)) throw new Error('emw: the triangles on two periodic sides do not match; the mesh must have the same faces on both sides'); }
  for (let d = 0; d < nDof; d++) if (held[d] !== held[im.root[d]!]) { const a = im.first[d]!; throw new Error(`emw: the electric walls differ on two periodic sides, near (${Array.from(mesh.nodes.subarray(3 * a, 3 * a + 3)).join(', ')}) m; give both sides the same conditions`); }
  // half turn: which side an unknown lies on, and the field along the axis, which the turn leaves as it is
  const sideOf = (...v: number[]): number => (half ? v.reduce((s, x) => s & half.side[x]!, 3) : 0), away = (i: Images, on: Uint8Array): void => { i.sign = half!.sign; i.over = Uint8Array.from(on, (s, d) => (i.root[d] !== d && s !== on[i.root[d]!] ? 1 : 0)); };
  if (half) {
    const on = new Uint8Array(nDof);
    for (let e = 0; e < nE; e++) for (let c = 0; c < order; c++) on[c * nE + e] = sideOf(hm.edges[2 * e]!, hm.edges[2 * e + 1]!);
    for (let i = 2 * nE, q = 0; order === 2 && i < nDof; i += 2, q++) on[i] = on[i + 1] = sideOf(faceVerts[3 * q]!, faceVerts[3 * q + 1]!, faceVerts[3 * q + 2]!);
    away(im, on);
    if (half.sign < 0) for (let d = 0; d < nDof; d++) if (on[d] === 3) held[d] = 1;
  }
  const red = new BlochReduction(mesh, { ...FRESH, nn: nDof, root: im.root }, pat, held);
  // potentials
  const nH = order === 2 ? nN + nE : nN, hIm: Images = { ...FRESH, nn: nH, root: new Int32Array(nH), first: new Int32Array(nH) }, hHeld = new Uint8Array(nH);
  for (let v = 0; v < nN; v++) { hIm.root[v] = root[v]!; hIm.first[v] = v; hHeld[v] = !nodeLive[v] || nodeFixed[v] ? 1 : 0; }
  for (let v = 0; v < nN; v++) if (hHeld[v] && nodeLive[root[v]!]) hHeld[root[v]!] = 1;
  for (let v = 0; v < nN; v++) hHeld[v] = hHeld[root[v]!]!;
  if (order === 2) for (let e = 0; e < nE; e++) { hIm.root[nN + e] = nN + edgeRoot[e]!; hIm.first[nN + e] = hm.edges[2 * e]!; hHeld[nN + e] = !edgeLive[e] || edgeFixed[e] ? 1 : 0; }
  if (half) {
    const on = new Uint8Array(nH);
    for (let v = 0; v < nN; v++) on[v] = half.side[v]!;
    if (order === 2) for (let e = 0; e < nE; e++) on[nN + e] = sideOf(hm.edges[2 * e]!, hm.edges[2 * e + 1]!);
    away(hIm, on);
    if (half.sign < 0) for (let i = 0; i < nH; i++) if (on[i] === 3) hHeld[i] = 1;
  }
  const gp = new Int32Array(nDof + 1), gc: number[] = [], gv: number[] = [];
  for (let d = 0; d < nDof; d++) { if (d < nE) { gc.push(hm.edges[2 * d]!, hm.edges[2 * d + 1]!); gv.push(-1, 1); } else if (d < 2 * nE && order === 2) { gc.push(nN + d - nE); gv.push(1); } gp[d + 1] = gc.length; }
  const G = { ...FRESH, n: nDof, m: nH, rowptr: gp, colidx: Int32Array.from(gc), val: Float64Array.from(gv) }, A = csrMatMat(csrTranspose(G), csrMatMat({ ...FRESH, n: nDof, m: nDof, rowptr: pat.rowptr, colidx: pat.colidx, val: M }, G));
  const hPat: Csr = { ...FRESH, n: nH, rowptr: A.rowptr, colidx: A.colidx, nnz: A.colidx.length };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < nN; v++) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d]!, mesh.nodes[3 * v + d]!); hi[d] = Math.max(hi[d]!, mesh.nodes[3 * v + d]!); }
  return { ...FRESH, mesh, old, hm, space, curved: !!hm.geo10, pat, K, M, red, im, hPat, H: A.val, hRed: new BlochReduction(mesh, { ...FRESH, nn: nH, root: hIm.root }, hPat, hHeld), hIm, hFixed: hHeld, T, scale: (Math.PI / Math.hypot(...hi.map((v, d) => v - lo[d]!))) ** 2 / most, half, element, V: volumes(hm, new CellEval(hm, order, true, 2), new CellEval(hm, order, true, 4), p.mask) };
}

/**
 * Nodes at which a potential must be held because a constant one (times the factors) gives no field: one per connected body
 * that no electric wall holds and whose sides ask for no other factor. Union of nodes with the ratio of their values.
 */
function loosePotentials(c: Cell, ph: CVec): number[] {
  const nN = c.hm.nNodes, up = Int32Array.from({ ...FRESH, length: nN }, (_, i) => i), r = new Float64Array(nN).fill(1), s = new Float64Array(nN), tied = Uint8Array.from(c.hFixed.subarray(0, nN));
  // value(v) = (r + j s)(v) value(up(v))
  const find = (v: number): [number, number, number] => { let a = 1, b = 0, i = v; while (up[i] !== i) { const x = a * r[i]! - b * s[i]!; b = a * s[i]! + b * r[i]!; a = x; i = up[i]!; } if (i !== v) { up[v] = i; r[v] = a; s[v] = b; } return [i, a, b]; };
  /** value(v) = (x + j y) value(w) */
  const join = (v: number, w: number, x: number, y: number): void => {
    const [i, a, b] = find(v), [j, d, e] = find(w), t = x * d - y * e, u = x * e + y * d;   // factors have modulus 1
    if (i === j) { if (Math.hypot(a - t, b - u) > 1e-9) tied[i] = 1; return; }
    up[i] = j; r[i] = t * a + u * b; s[i] = u * a - t * b; if (tied[i]) tied[j] = 1;
  };
  for (let e = 0; e < c.hm.nEdges; e++) if (c.red.red[e]! >= 0) join(c.hm.edges[2 * e]!, c.hm.edges[2 * e + 1]!, 1, 0);
  for (let v = 0; v < nN; v++) { const w = c.hIm.root[v]!; if (w !== v && c.hRed.red[v]! >= 0) join(v, w, ph.re[v]!, ph.im[v]!); }
  const out: number[] = [];
  for (let v = 0; v < nN; v++) if (up[v] === v && !tied[v] && c.hRed.red[v]! >= 0) out.push(c.hRed.red[v]!);
  return out;
}

/** The gradients at one wavevector: their number, and their removal from a vector of the reduced unknowns. */
interface Gradients { dim: number; remove: (x: CVec) => void; share: (x: CVec) => number }
function gradients(c: Cell, k: readonly number[], M: CVec, keep: { emb: Embedding | null; sym: SymbolicAnalysis | null; real: SymbolicAnalysis | null }): Gradients {
  const { red, hRed, hm } = c, n = red.n, nH = hRed.n, ph = factors(c.hIm, c.T, k), nE = hm.nEdges, nN = hm.nNodes;
  if (!nH) return { ...FRESH, dim: 0, remove: () => {}, share: () => 0 };
  const A = hRed.reduce(c.hPat, c.H, null, ph), loose = loosePotentials(c, ph), hold = new Uint8Array(nH);
  for (const i of loose) hold[i] = 1;
  if (loose.length) for (let i = 0; i < nH; i++) for (let q = hRed.pat.rowptr[i]!; q < hRed.pat.rowptr[i + 1]!; q++) { const j = hRed.pat.colidx[q]!; if (hold[i] || hold[j]) { A.im[q] = 0; if (i !== j) A.re[q] = 0; } }
  const real = isRealMatrix(A);
  let solve: (x: Float64Array) => Float64Array;
  if (real) { const f = new SparseCholesky(hRed.pat, null, { sym: (keep.real ??= analyze(hRed.pat)), precision: 'double' }); if (!f.factor(A.re)) throw new Error('emw: internal: the matrix of the potentials is not positive definite'); solve = (x) => { const a = f.solve(x.slice(0, nH), new Float64Array(nH)) as Float64Array, b = f.solve(x.slice(nH), new Float64Array(nH)) as Float64Array, y = new Float64Array(2 * nH); y.set(a); y.set(b, nH); return y; }; }
  else { const e = (keep.emb ??= embedding(hRed.pat)), f = new SparseCholesky(e.pat, null, { sym: (keep.sym ??= analyze(e.pat)), precision: 'double' }); if (!f.factor(embedValues(e, A))) throw new Error('emw: internal: the matrix of the potentials is not positive definite'); solve = (x) => f.solve(x, new Float64Array(2 * nH)) as Float64Array; }
  // the gradient on the originals: (G phi)_d = p_b phi_b - p_a phi_a on edge (a, b), phi_e on the second function of an edge
  const ends = (i: number): Array<[number, number]> => { const d = red.at[i]!; return d < nE ? [[hm.edges[2 * d]!, -1], [hm.edges[2 * d + 1]!, 1]] : d < 2 * nE && c.space.ndt === 20 ? [[nN + d - nE, 1]] : []; };
  const ptr = new Int32Array(n + 1), col: number[] = [], gr: number[] = [], gi: number[] = [];
  for (let i = 0; i < n; i++) { for (const [h, s] of ends(i)) { const j = hRed.red[h]!; if (j >= 0 && !hold[j]) { col.push(j); gr.push(s * ph.re[h]!); gi.push(s * ph.im[h]!); } } ptr[i + 1] = col.length; }
  const Mx: CVec = { re: new Float64Array(n), im: new Float64Array(n) };
  /** G^H M x */
  const load = (x: CVec): Float64Array => {
    hermitianMul(red.pat, M, x, Mx);
    const y = new Float64Array(2 * nH);
    for (let i = 0; i < n; i++) for (let q = ptr[i]!; q < ptr[i + 1]!; q++) { const j = col[q]!, a = gr[q]!, b = gi[q]!; y[j]! += a * Mx.re[i]! + b * Mx.im[i]!; y[nH + j]! += a * Mx.im[i]! - b * Mx.re[i]!; }
    return y;
  };
  const size = (v: Float64Array): number => { let s = 0; for (const t of v) s += t * t; return s; };
  return {
    ...FRESH, dim: nH - loose.length,
    remove: (x) => { const z = solve(load(x)); for (let i = 0; i < n; i++) for (let q = ptr[i]!; q < ptr[i + 1]!; q++) { const j = col[q]!, a = gr[q]!, b = gi[q]!; x.re[i]! -= a * z[j]! - b * z[nH + j]!; x.im[i]! -= a * z[nH + j]! + b * z[j]!; } },
    share: (x) => { const y = load(x); return Math.sqrt(size(y) / (size(Mx.re) + size(Mx.im))); },
  };
}

// -------------------------------------------------------------------------------------------------------- the solve

/** Share of (pi / size)^2 / (eps mu) up to which an eigenvalue is a static field; a wave that slow is longer than 30 000 cells. */
const STATIC = 1e-9;

/** The condition must hold on the whole cut: a part left out would be a magnetic wall inside the body. */
function wholeCut(m: Mesh, facets: readonly number[], T: { centre: readonly number[]; a: readonly number[] }, mask?: Uint8Array): void {
  const kf = NPC[m.facets.type], k = NPC[m.cells.type], mine = new Set(facets), live = new Uint8Array(m.nodes.length / 3);
  for (let i = 0; i < m.cells.conn.length; i++) if (!mask || mask[Math.floor(i / k)]) live[m.cells.conn[i]!] = 1;
  const off = (v: number): number => Math.abs((m.nodes[3 * v + 1]! - T.centre[1]!) * T.a[0]! - (m.nodes[3 * v]! - T.centre[0]!) * T.a[1]!), size = facets.reduce((s, f) => Math.max(s, Math.hypot(m.nodes[3 * m.facets.conn[kf * f]!]! - T.centre[0]!, m.nodes[3 * m.facets.conn[kf * f]! + 1]! - T.centre[1]!)), 0);
  for (let f = 0; f < m.facets.boundary.length; f++) if (!mine.has(f) && [0, 1, 2].every((i) => { const v = m.facets.conn[kf * f + i]!; return live[v] && off(v) < 1e-9 * size; })) throw new Error(`emw: the boundary ${m.entities.boundaries[m.facets.boundary[f]!]!.id} lies on the cut through the axis but not in the periodic condition with m; select all boundaries of the cut`);
}

export async function solveEmCell(p: EmCellProblem): Promise<EmCellSolution> {
  const timer = new StageTimer(), bands = !!p.path, bad = cellReasons(p.periodic.length, bands, p.path?.kPath);
  if (bad.length) throw new Error(bad.join('; '));
  timer.start('assemble');
  const pm = new PeriodicNodes(p.mesh, p.periodic.map((c) => ({ id: c.id, facets: facetsOn(p.mesh, c.select), ...(c.k !== undefined ? { k: c.k } : {}), ...(c.m !== undefined ? { m: c.m } : {}) }))), { turn } = pm;
  if (turn && turn.sectors !== 2) throw new Error(`emw: the sides are turned by ${360 / turn.sectors} degrees; light is solved for a half turn only (two sides on one line through the axis)`);
  if (turn) for (const e of p.tensors?.eps ?? []) if (Math.max(Math.abs(e[2]!), Math.abs(e[5]!)) > 1e-9 * Math.max(e[0]!, e[4]!, e[8]!)) throw new Error('emw: a half turn about z changes a crystal of this model, whose axis is neither along z nor in the plane across it; solve the whole body');
  if (turn) wholeCut(p.mesh, pm.facets, turn, p.mask);
  const c = buildCell(p, pm), { red } = c;
  timer.stop('assemble');
  if (!red.n) throw new Error('emw: no free unknowns (every edge lies on an electric wall)');
  const path = p.path ? bandPath(p.path.kPath, p.path.interpolate) : { k: [turn ? [] : pm.kSetting.map((v) => v ?? 0)], label: ['k'] as Array<string | null> }, b = pm.lattice.length && !turn ? pm.reciprocal() : [], kVec = path.k.map((k) => (b.length ? pm.kFromReduced(k) : [0, 0, 0])), nk = kVec.length;
  const near = !!p.shiftHz && p.shiftHz > 0, sigma = near ? (2 * Math.PI * p.shiftHz! / C0) ** 2 : -c.scale, small = STATIC * c.scale;
  const open: string[] = [], notes: string[] = [], say = (s: string | null): void => { if (s && !open.includes(s)) open.push(s); };
  const emb: { current: Embedding | null } = { current: null }, order = { perm: eliminationOrder(c, p) }, keep = { ...FRESH, emb: null, sym: null, real: null };
  const labelled = new Map<string, number>(); path.label.forEach((l, i) => { const key = path.k[i]!.map((v) => v.toFixed(12)).join(','); if (l !== null && !labelled.has(key)) labelled.set(key, i); });
  const shown = new Set(labelled.values()), all: Array<{ lambda: number[]; vecs: CVec[] }> = [], residual: number[][] = [], grads: number[] = [], statics: number[] = [], check: EmCellDetail['check'] = [];
  let applications = 0, factor = '', divergence = 0;
  for (let ki = 0; ki < nk; ki++) {
    checkAbort(p.signal);
    p.progress?.('solve', ki / nk, nk > 1 ? `wavevector ${ki + 1} of ${nk}` : `${red.n} unknowns`, { of: nk });
    timer.start('solve');
    const ph = factors(c.im, c.T, kVec[ki]!), K = red.reduce(c.pat, c.K, null, ph), M = red.reduce(c.pat, c.M, null, ph), g = gradients(c, kVec[ki]!, M, keep);
    const search = (want: number): HermitianResult => { const e = hermitianEigen({ ...FRESH, pat: red.pat, K, M, sigma, want, kPsd: true, tol: 1e-10, emb, order, without: g, ...(p.signal ? { signal: p.signal } : {}) }); applications += e.applications; return e; };
    const zeros = (e: HermitianResult): number => e.lambda.filter((l) => Math.abs(l) <= small).length;
    // room for the static fields, which can all fall out of the list
    let e = search(p.nModes);
    for (let z = zeros(e), had = 0; z > had && !near; z = zeros(e)) { had = z; e = search(p.nModes + z); }
    factor = e.factor;
    say(eigenCheckNote(e.check));
    if (e.unpaired) say(`emw: ${e.unpaired} mode(s) at wavevector ${ki + 1} were found without their partner in the solver; one of several modes of equal frequency may be missing`);
    const z = zeros(e);
    if (near && z) e = { ...e, lambda: e.lambda.filter((l) => Math.abs(l) > small), vecs: e.vecs.filter((_, i) => Math.abs(e.lambda[i]!) > small), residual: e.residual.filter((_, i) => Math.abs(e.lambda[i]!) > small) };
    e.vecs.forEach((x, i) => { if (Math.abs(e.lambda[i]!) > small) divergence = Math.max(divergence, g.share(x)); });
    all.push({ lambda: e.lambda, vecs: shown.has(ki) ? e.vecs : [] }); residual.push(e.residual); grads.push(g.dim); statics.push(near ? 0 : z); check.push(e.check);
    timer.stop('solve');
  }
  timer.start('post');
  // static fields that are the ends of bands: what the null space has more than that of the next wavevector
  const f: number[][] = [], picked: CVec[][] = [];
  let left = 0;
  for (let ki = 0; ki < nk; ki++) {
    const size = (i: number): number => grads[i]! + statics[i]!, beside = [ki - 1, ki + 1].filter((i) => i >= 0 && i < nk && path.k[i]!.some((v, d) => v !== path.k[ki]![d]!)).map(size);
    // one wavevector only: a wavevector beside it that has no static field besides gradients
    const next = beside.length ? Math.min(...beside) : gradientCount(c, kVec[ki]!.map((v, d) => v + b.reduce((s, r, i) => s + 1e-3 * (i + 1) * r[d]!, 0)));
    const drop = Math.max(0, Math.min(statics[ki]!, next - grads[ki]!)), { lambda, vecs } = all[ki]!;
    left = Math.max(left, drop);
    f.push(lambda.slice(drop, drop + p.nModes).map((l) => (Math.abs(l) <= small ? 0 : (C0 * Math.sqrt(l)) / (2 * Math.PI))));
    residual[ki] = residual[ki]!.slice(drop, drop + p.nModes); picked.push(vecs.slice(drop, drop + p.nModes));
  }
  const nb = Math.min(...f.map((r) => r.length)), scalars: Solution['scalars'] = {}, fields: FieldData[] = [], fieldSteps: EmBands['fieldSteps'] = [], stepF: number[] = [];
  for (let ki = 0; ki < nk; ki++) {
    f[ki]!.forEach((v, b) => { scalars[bands ? `f_${b}_${ki}` : `f_${b}`] = scalar(v, 'Hz'); });
    if (turn) scalars.m = scalar(turn.m, '1');
    else if (!bands) ['x', 'y', 'z'].forEach((x, d) => { scalars[`k${x}`] = scalar(kVec[ki]![d]!, '1/m'); });
    if (!shown.has(ki)) continue;
    const ph = factors(c.im, c.T, kVec[ki]!), at = factors(c.hIm, c.T, kVec[ki]!);
    picked[ki]!.forEach((x, m) => {
      const step = stepF.length;
      fields.push(...modeFields(c, p, x, ph, at, step, 2 * Math.PI * f[ki]![m]!));
      if (bands) ['x', 'y', 'z'].forEach((a, d) => { scalars[`k${a}_${step}`] = scalar(kVec[ki]![d]!, '1/m'); });
      stepF.push(f[ki]![m]!); fieldSteps.push({ ...FRESH, step, label: path.label[ki]!, k: ki, band: m });
    });
  }
  if (bands) for (let b = 0; b < nb; b++) { const col = f.map((r) => r[b]!); scalars[`fmax_${b}`] = scalar(Math.max(...col), 'Hz'); scalars[`fmin_${b}`] = scalar(Math.min(...col), 'Hz'); }
  const distance = [0];
  for (let i = 1; i < nk; i++) distance.push(distance[i - 1]! + Math.hypot(...kVec[i]!.map((v, d) => v - kVec[i - 1]![d]!)));
  timer.stop('post');
  const sol = await makeSolution({
    mesh: p.mesh, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { ...FRESH, module: 'emw-cell', order: p.order, nModes: p.nModes, k: path.k, pec: p.pec, shiftHz: p.shiftHz ?? null, mesh: p.mesh.hash } }),
    fields, steps: { kind: 'eigen', values: Float64Array.from(stepF), unit: 'Hz' }, scalars,
    stats: { ...FRESH, dof: red.n, nnz: red.pat.nnz, iterations: applications, residual: Math.max(0, ...residual.flatMap((r, i) => r.filter((_, b) => f[i]![b] !== 0))), solver: `${turn ? 'symmetric pencil of half the body' : 'Hermitian pencil of one periodic cell'}, shift-invert block Lanczos, ${factor} (supernodal), gradients removed by projection` }, timer,
  });
  attachMesh(sol, p.mesh);
  notes.push(bands ? `bands: ${nk} wavevectors, ${nb} bands in rising frequency; fields at the named points of the path, in its order` : turn ? `eigen: ${nb} modes that ${turn.m % 2 ? 'change sign with' : 'repeat after'} a half turn (m = ${turn.m}); m = ${turn.m % 2 ? 0 : 1} gives the others` : `eigen: ${nb} modes at the wavevector (${kVec[0]!.map((v) => v.toPrecision(6)).join(', ')}) 1/m`);
  if (left) notes.push(`emw: up to ${left} static field(s) at a wavevector are left out: no band ends in them`);
  const out = sol as Solution & { notes?: string[]; normalization?: string };
  out.notes = [...open, ...notes]; out.normalization = EM_CELL_NORMALIZATION;
  markOpen(sol, open);
  const data: EmBands = { labels: path.label.flatMap((l, index) => (l === null ? [] : [{ index, label: l }])), k: kVec, kReduced: path.k, distance, f, lattice: { a: pm.lattice, b }, fieldSteps, ...(turn ? { turn: { ...FRESH, centre: turn.centre, sectors: 2, m: turn.m } } : {}) };
  Object.assign(sol, { wave2d: { kind: 'emw', field: 'E', study: bands ? 'bands' : 'eigen', bands: data } });
  return Object.assign(sol, { detail: { ...FRESH, residual, gradients: grads, statics, check, divergence } });
}

/** Nested dissection of the cells (order.ts); the unknowns of two images are one, so a cut through the cell closes around it. */
function eliminationOrder(c: Cell, p: EmCellProblem): Int32Array {
  const { ndt, tetDofs } = c.space, { nTets, tets } = c.hm, cells: number[] = [], centre = new Float64Array(3 * nTets);
  for (let t = 0; t < nTets; t++) { if (p.mask && !p.mask[t]) continue; cells.push(t); for (let i = 0; i < 4; i++) for (let d = 0; d < 3; d++) centre[3 * t + d]! += c.mesh.nodes[3 * tets[4 * t + i]! + d]! / 4; }
  return cellDissection(c.red.pat, cells, tetDofs.slice(0, ndt * nTets).map((d) => c.red.red[d]!), ndt, centre);
}

/** Number of gradients at a wavevector. */
const gradientCount = (c: Cell, k: readonly number[]): number => c.hRed.n - loosePotentials(c, factors(c.hIm, c.T, k)).length;

/** E at the nodes of the given mesh; with several materials also per cell, so that each side of an interface keeps its value. */
function modeFields(c: Cell, p: EmCellProblem, x: CVec, ph: CVec, at: CVec, step: number, omega: number): FieldData[] {
  const nD = c.space.nDof, re = new Float64Array(nD), im = new Float64Array(nD), nn = c.hm.nNodes, k = c.hm.geo10 ? 10 : 4, nT = c.hm.nTets;
  c.red.expand(x.re, x.im, ph, re, im);
  const group = mediaGroups((t) => { const i = p.tensors?.of[t] ?? -1; return i < 0 ? p.epsR[t]! : `crystal ${i}`; }, p.mask, nT), several = !!group;
  const pair = [re, im].map((v) => { const cell = several ? new Float64Array(3 * k * nT) : undefined; return { ...FRESH, cell, nodal: nodalFields(c.hm, p.order, c.space.tetDofs, v, c.curved, p.mask, cell) }; });
  // the mean over the cells at a node on a side takes in the cells at its images, so that the values repeat exactly with the factors
  const [R, I] = pair.map((q) => q.nodal) as [Float64Array, Float64Array], root = c.hIm.root, mean = new Float64Array(6 * nn), n = new Uint8Array(nn), over = c.hIm.over;
  // a half turn also turns the vector: x and y change sign; on the axis only the part that the turn leaves alone stays
  const flip = (v: number, d: number): number => (over?.[v] && d < 2 ? -1 : 1);
  if (c.half) for (let v = 0; v < nn; v++) if (c.half.side[v] === 3) for (let d = 0; d < 3; d++) if ((d < 2 ? -1 : 1) * c.half.sign < 0) { R[3 * v + d] = 0; I[3 * v + d] = 0; }
  for (let v = 0; v < nn; v++) { const o = root[v]!, a = at.re[v]!, b = at.im[v]!; n[o]!++; for (let d = 0; d < 3; d++) { const g = flip(v, d), s = g * R[3 * v + d]!, t = g * I[3 * v + d]!; mean[6 * o + d]! += a * s + b * t; mean[6 * o + 3 + d]! += a * t - b * s; } }
  for (let v = 0; v < nn; v++) { const o = root[v]!; if (n[o]! < 2) continue; const a = at.re[v]! / n[o]!, b = at.im[v]! / n[o]!; for (let d = 0; d < 3; d++) { const g = flip(v, d), s = g * mean[6 * o + d]!, t = g * mean[6 * o + 3 + d]!; R[3 * v + d] = a * s - b * t; I[3 * v + d] = a * t + b * s; } }
  const parts = pair.map(({ cell, nodal }) => {
    const node = new Float64Array(3 * nn), el = cell ?? null;
    c.old.forEach((o, i) => { for (let d = 0; d < 3; d++) node[3 * o + d] = nodal[3 * i + d]!; });
    if (el) inCellOrder(c.mesh, c.hm, el);   // the cells of c.mesh list their nodes as those of the given mesh
    return { node, el };
  }) as [{ node: Float64Array; el: Float64Array | null }, { node: Float64Array; el: Float64Array | null }];
  const norm = (a: Float64Array, b: Float64Array): Float64Array => Float64Array.from({ ...FRESH, length: a.length / 3 }, (_, i) => Math.hypot(a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!, b[3 * i]!, b[3 * i + 1]!, b[3 * i + 2]!));
  const size = norm(parts[0].node, parts[1].node);
  let v = 0; for (let i = 0; i < nn; i++) if (size[i]! > size[v]! * (1 + 1e-9)) v = i;
  let d = 0; for (let i = 1; i < 3; i++) if (Math.hypot(parts[0].node[3 * v + i]!, parts[1].node[3 * v + i]!) > Math.hypot(parts[0].node[3 * v + d]!, parts[1].node[3 * v + d]!) * (1 + 1e-9)) d = i;
  const a = parts[0].node[3 * v + d]!, b = parts[1].node[3 * v + d]!, h = (Math.hypot(a, b) || 1) * (size[v]! || 1), cr = a / h, ci = -b / h;
  const turn = (r: Float64Array, i: Float64Array): void => { for (let q = 0; q < r.length; q++) { const s = r[q]!, t = i[q]!; r[q] = s * cr - t * ci; i[q] = s * ci + t * cr; } };
  turn(parts[0].node, parts[1].node); if (several) turn(parts[0].el!, parts[1].el!);
  // H and the energies of the field in its final phase and size
  turn(re, im);
  const own = { mesh: c.mesh, hm: c.hm, tetDofs: c.space.tetDofs, ndt: c.space.ndt, mask: p.mask ?? null, mu: p.muR }, H = magnetic(own, new CellEval(c.hm, p.order, c.curved, 2), { re, im }, omega);
  for (const q of [H.re!, H.im]) { const node = new Float64Array(3 * nn); c.old.forEach((o, i) => { for (let j = 0; j < 3; j++) node[3 * o + j] = q.node[3 * i + j]!; }); q.node = node; }
  const { ndt, tetDofs } = c.space, we = new Float64Array(nT).fill(NaN), wm = new Float64Array(nT).fill(NaN), form = (A: Float64Array, t: number): number => cellForm(A, tetDofs, ndt, t, { re, im });
  for (let t = 0; t < nT; t++) if (!p.mask || p.mask[t]) { const [K, M] = c.element(t); [we[t], wm[t]] = energyOf(form(M, t), form(K, t), omega, c.V[t]!); }
  const base = { ...FRESH, unit: 'V/m', space: c.hm.geo10 ? 'H1P2' as const : 'H1P1' as const, step }, per = (e: Float64Array | null): Partial<FieldData> => (e ? { elementNodal: e, cellGroup: group! } : {});
  return [
    { ...base, name: 'E_re', components: 3, data: parts[0].node, ...per(parts[0].el) }, { ...base, name: 'E_im', components: 3, data: parts[1].node, ...per(parts[1].el) },
    { ...base, name: 'normE', components: 1, data: norm(parts[0].node, parts[1].node), ...per(several ? norm(parts[0].el!, parts[1].el!) : null) },
    ...magneticFields(c.hm, H, step), ...energyFields(we, wm, step), ...(p.tensors ? [] : permittivityFields(p.epsR, null, p.mask ?? null, step)),
  ];
}

// ---------------------------------------------------------------------------------------------------- study wiring

export const EM_CELL_BC_TYPES = ['periodic', 'pec', 'pmc'] as const;
function cellReasons(periodic: number, bands: boolean, kPath?: unknown): string[] {
  if (!periodic) return bands ? ['emw: a bands study needs a cell with one or more periodic conditions'] : [];
  return bands ? pathReasons(kPath, periodic) : [];
}
/** Why a cell cannot be solved, from the model alone. */
export function emCellReadiness(spec: Spec, physicsId: string, study: StudyNode | undefined): string[] {
  const ph = physicsNode(spec, physicsId), bcs = ph.bcs ?? [], bad = bcs.filter((b) => !(EM_CELL_BC_TYPES as readonly string[]).includes(b.type)), out: string[] = [];
  if (bad.length) out.push(`unsupported BC types: ${bad.map((b) => b.type).join(', ')} (eigen and bands studies of emw support ${EM_CELL_BC_TYPES.join(', ')})`);
  const sides = bcs.filter((b) => b.type === 'periodic'), half = sides.filter((b) => (b.settings as { m?: unknown } | undefined)?.m !== undefined);
  for (const b of half) { const m = quantityOf(spec, (b.settings as { m: unknown }).m, `${b.id}.m`); if (m !== 0 && m !== 1) out.push(`emw: periodic condition '${b.id}': m = ${m}; for half a body m is 0 (the field repeats after a half turn) or 1 (it changes sign)`); }
  if (half.length && sides.length > 1) out.push('emw: a half turn (periodic condition with m) takes no further periodic condition');
  if (half.length && study?.type === 'bands') out.push('emw: a half turn (periodic condition with m) belongs to eigen studies, not to bands');
  if (spec.geometry && (spec.geometry as { dim?: number }).dim !== 3) out.push('emw needs a 3D geometry');
  return [...out, ...cellReasons(bcs.filter((b) => b.type === 'periodic').length, study?.type === 'bands', (study?.settings as { kPath?: unknown } | undefined)?.kPath)];
}

/** Permittivity per cell: a number, or for a crystal with two values its matrix in the axes of the model. */
export function permittivities(ctx: RunContext): { mask: Uint8Array; eps: Float64Array; tensors?: { of: Int32Array; eps: number[][] } } {
  const ph = physicsNode(ctx.spec, ctx.physicsId), list = (ph.settings as { crystals?: OrientationSpec[] } | undefined)?.crystals ?? [], doms = new Set(selectEntities(ctx.mesh.entities, 'domains', ph.select)), mats = ctx.spec.materials ?? [];
  for (const [i, c] of list.entries()) {
    if (!mats.some((m) => m.id === c.material)) throw new Error(`emw '${ctx.physicsId}': crystals names the material '${c.material}', which the model does not have (${mats.map((m) => m.id).join(', ')})`);
    if (list.findIndex((x) => x.material === c.material) !== i) throw new Error(`emw '${ctx.physicsId}': crystals lists the material '${c.material}' twice`);
  }
  const eps: number[][] = [], at = new Int32Array(ctx.mesh.entities.domains.length).fill(-1), table = { ...ctx.materials };
  for (const m of mats) {
    const mine = selectEntities(ctx.mesh.entities, 'domains', m.select).filter((d) => doms.has(d)), rec = ctx.materials[m.id];
    if (!mine.length || !rec) continue;
    if (typeof rec.eps_r === 'number') { if (list.some((c) => c.material === m.id)) throw new Error(`emw '${ctx.physicsId}': crystals lists the material '${m.id}', which has one permittivity (${rec.eps_r}) for all directions; take it off the list, or give eps_r as {symmetry: uniaxial, unit: '1', components: {perp, par}}`); continue; }
    const u = uniaxialEps(ctx.spec, rec, m.id, 'emw');
    if (!u) continue;
    if (!(u.perp > 0 && u.par > 0 && Number.isFinite(u.perp + u.par))) throw new Error(`emw: material '${m.id}' eps_r perp ${u.perp}, par ${u.par} must be finite and > 0`);
    const o = list.find((c) => c.material === m.id);
    if (!o) throw new Error(`emw: material '${m.id}' has two permittivities (perp ${u.perp}, par ${u.par} along the crystal axis z) but no orientation. List it under crystals in the settings of physics '${ctx.physicsId}', e.g. {material: ${m.id}, x: [1, 0, 0], z: [0, 0, 1]} = crystal directions along two model axes`);
    const R = orientationMatrix(o, o.rotation !== undefined ? quantityOf(ctx.spec, o.rotation, `crystals rotation of '${m.id}'`) : 0);
    for (const d of mine) at[d] = eps.length;
    eps.push([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => (i === j ? u.perp : 0) + (u.par - u.perp) * R[i]![2]! * R[j]![2]!)));
    table[m.id] = { ...rec, eps_r: NaN };
  }
  if (!eps.length) { const { mask, values } = cellProps(ctx, ['eps_r']); return { ...FRESH, mask, eps: values.eps_r! }; }
  // the numbers of the other materials; the crystals are masked in as NaN, which only their matrix replaces
  const other = cellProps({ ...ctx, materials: Object.fromEntries(Object.entries(table).map(([k, r]) => [k, Number.isNaN(r.eps_r) ? { ...r, eps_r: 1 } : r])) }, ['eps_r']), of = ctx.mesh.cells.domain.map((d) => at[d]!) as Int32Array;
  return { ...FRESH, mask: other.mask, eps: other.values.eps_r!.map((v, t) => (of[t]! >= 0 ? NaN : v)), tensors: { of: Int32Array.from(of), eps } };
}

export async function runEmCell(ctx: RunContext): Promise<Solution> {
  const bands = ctx.study.type === 'bands', no = emCellReadiness(ctx.spec, ctx.physicsId, ctx.study);
  if (no.length) throw new Error(no.join('; '));
  const { mask, eps, tensors } = permittivities(ctx), mu = optionalCellProp(ctx, 'mu_r', mask);
  for (const [prop, what] of [['tan_delta', 'tan_delta'], ['kappa', 'an extinction coefficient']] as const) { const v = optionalCellProp(ctx, prop, mask); for (let t = 0; t < v.length; t++) if (mask[t] && v[t]! > 0) throw new Error(`emw: a periodic cell is solved for lossless materials only, and a material here has ${what} above 0; set it to 0 for the bands without loss`); }
  for (let t = 0; t < eps.length; t++) if (mask[t] && !((tensors && tensors.of[t]! >= 0 || eps[t]! > 0) && mu[t]! > 0)) throw new Error('emw: a periodic cell needs positive eps_r and mu_r on every domain (no default)');
  const s = (ctx.study.settings ?? {}) as { kPath?: Array<{ label: string; k: number[] }>; interpolate?: number; nBands?: number; solver?: unknown };
  if (s.solver !== undefined && s.solver !== 'direct') throw new Error(`emw: a periodic cell is solved with the direct solver; solver '${String(s.solver)}' is not supported`);
  const order = ((physicsNode(ctx.spec, ctx.physicsId).settings as { order?: number } | undefined)?.order ?? 2) as 1 | 2, bcs = bcsOf(ctx.spec, ctx.physicsId);
  return solveEmCell({ ...FRESH,
    mesh: ctx.mesh, order, epsR: eps, muR: mu, mask, ...(tensors ? { tensors } : {}), pec: bcs.filter((b) => b.type === 'pec').flatMap((b) => b.select),
    periodic: bcs.filter((b) => b.type === 'periodic').map((b) => ({ id: b.id, select: b.select, ...(b.settings?.k !== undefined ? { k: quantityOf(ctx.spec, b.settings.k, `${b.id}.k`) } : {}), ...(b.settings?.m !== undefined ? { m: quantityOf(ctx.spec, b.settings.m, `${b.id}.m`) } : {}) })),
    ...(bands ? { ...FRESH, path: { ...FRESH, kPath: s.kPath ?? [], interpolate: s.interpolate ?? 4 }, nModes: s.nBands ?? 8 } : eigenStudy(ctx)), spec: ctx.spec, signal: ctx.signal, progress: ctx.progress,
  });
}
