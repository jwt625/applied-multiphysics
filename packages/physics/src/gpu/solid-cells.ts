// SPDX-License-Identifier: GPL-3.0-or-later
// Solid of tet10 cells without a stored matrix, in 64 bit on the processor: geometry per cell, product y = K u, load
// vector, diagonal, and the stiffness of the corner unknowns for the multigrid levels. The kernels of solid-kernels.ts do
// the same product in 32 bit from the same numbers.
//
// Straight cells: the strain is linear, so its values at the 4 corners are enough, and the integral of the product of two
// linear functions is det/120 (1 + delta). Gradient of corner j at corner v: 4 u_vj - u_j, own corner 3 u_v.
// Curved cells: the 14 points of the engine (quad.ts, degree 5), so K is the matrix that solveElastic assembles.

import type { Mesh } from '@amp/spec/types';
import { buildElementPattern } from '@amp/core/la/sparse';
import { gatherX, isAffineTet10, physGrad, shapeTable } from '../common/lagrange.ts';
import { symTetRule } from '../common/quad.ts';

/** Middle node on the side between two corners. */
export const EDGE = [[0, 4, 6, 7], [4, 0, 5, 8], [6, 5, 0, 9], [7, 8, 9, 0]] as const;
/** Corners of each middle node (nodes 4 to 9). */
export const ENDS = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
/** Points of a curved cell. */
export const POINTS = 14;
/** Numbers per cell: 9 of the inverse Jacobian (d xi_k / d x_r, k first), then lambda det/24 and mu det/24; a cell with a stiffness tensor: det/24 and -(1 + number of the tensor). */
export const GEO = 11;
/** Numbers per point of a curved cell: 9 of the inverse Jacobian and det x weight. */
export const PGEO = 10;

export interface Law { D: Float64Array; beta: Float64Array }
export interface SolidInput {
  mesh: Pick<Mesh, 'nodes' | 'cells'>; mask: ArrayLike<number>; E: Float64Array; nu: Float64Array;
  /** stiffness tensor per cell (-1: E and nu) and the tensors */
  of?: Int32Array; laws?: readonly Law[];
}

export interface SolidCells {
  /** nodes of the solid, cells, cells with straight sides (they come first) */
  nn: number; nc: number; ns: number;
  /** node of the mesh for each node of the solid; cell of the mesh for each cell */
  node: Int32Array; cell: Int32Array;
  conn: Int32Array;
  /** per cell, from its corners (curved cells too: the levels use them) */
  geo: Float64Array;
  /** per point of the curved cells */
  pgeo: Float64Array;
  /** tensor per cell (-1: none), tensors 36 numbers each */
  law: Int32Array | null; D: Float64Array; beta: Float64Array;
  /** lambda and mu per cell (0 with a tensor) */
  lame: Float64Array;
  X: Float64Array;
}

const rule14 = () => symTetRule(5)!;
let table: ReturnType<typeof shapeTable> | null = null;
/** shape functions at the points of a curved cell */
export const curvedTable = () => (table ??= shapeTable('tet10', rule14()));

/** d xi / d x from the corners; returns det */
function corners(X: Float64Array, g: Float64Array, o: number): number {
  const a = X[3]! - X[0]!, b = X[6]! - X[0]!, c = X[9]! - X[0]!, d = X[4]! - X[1]!, e = X[7]! - X[1]!, f = X[10]! - X[1]!, p = X[5]! - X[2]!, h = X[8]! - X[2]!, k = X[11]! - X[2]!;
  const det = a * (e * k - f * h) - b * (d * k - f * p) + c * (d * h - e * p), s = 1 / det;
  g[o] = (e * k - f * h) * s; g[o + 1] = (c * h - b * k) * s; g[o + 2] = (b * f - c * e) * s;
  g[o + 3] = (f * p - d * k) * s; g[o + 4] = (a * k - c * p) * s; g[o + 5] = (c * d - a * f) * s;
  g[o + 6] = (d * h - e * p) * s; g[o + 7] = (b * p - a * h) * s; g[o + 8] = (a * e - b * d) * s;
  return det;
}

export function solidCells(s: SolidInput): SolidCells {
  const conn0 = s.mesh.cells.conn, nodes = s.mesh.nodes, nAll = conn0.length / 10, id = new Int32Array(nodes.length / 3).fill(-1), X = new Float64Array(30);
  const straight: number[] = [], curved: number[] = [];
  for (let e = 0; e < nAll; e++) if (s.mask[e]) {
    gatherX(nodes, 3, conn0, e, 10, X); (isAffineTet10(X) ? straight : curved).push(e);
    for (let a = 0; a < 10; a++) id[conn0[10 * e + a]!] = 0;
  }
  let nn = 0; for (let v = 0; v < id.length; v++) if (id[v] === 0) id[v] = nn++;
  const node = new Int32Array(nn); for (let v = 0; v < id.length; v++) if (id[v]! >= 0) node[id[v]!] = v;
  const ns = straight.length, nc = ns + curved.length, cell = new Int32Array(nc); cell.set(straight); cell.set(curved, ns);
  const conn = new Int32Array(10 * nc), geo = new Float64Array(GEO * nc), pgeo = new Float64Array(PGEO * POINTS * curved.length), lame = new Float64Array(2 * nc);
  const law = s.of && s.laws?.length ? new Int32Array(nc) : null, t = curvedTable(), G = new Float64Array(30);
  for (let i = 0; i < nc; i++) {
    const e = cell[i]!, o = GEO * i; for (let a = 0; a < 10; a++) conn[10 * i + a] = id[conn0[10 * e + a]!]!;
    gatherX(nodes, 3, conn0, e, 10, X);
    const det = corners(X, geo, o), l = law ? (law[i] = s.of![e]!) : -1;
    if (!(det > 0)) throw new Error(`physGrad: non-positive Jacobian ${det}: a mesh cell is turned over`);
    if (l >= 0) { geo[o + 9] = det / 24; geo[o + 10] = -(1 + l); }
    else {
      const E = s.E[e]!, nu = s.nu[e]!, la = (E * nu) / ((1 + nu) * (1 - 2 * nu)), mu = E / (2 * (1 + nu));
      lame[2 * i] = la; lame[2 * i + 1] = mu; geo[o + 9] = (la * det) / 24; geo[o + 10] = (mu * det) / 24;
    }
    if (i >= ns) for (let q = 0; q < POINTS; q++) {
      // the gradients of L1, L2, L3 are the rows of d xi / d x: from the gradients of the corner functions at the point
      const w = physGrad(t, q, X, 3, G) * t.rule.wts[q]!, p = PGEO * (POINTS * (i - ns) + q), x = [1, 2, 3].map((k) => 4 * t.rule.pts[3 * q + k - 1]! - 1);
      for (let k = 0; k < 3; k++) if (Math.abs(x[k]!) > 1e-3) for (let r = 0; r < 3; r++) pgeo[p + 3 * k + r] = G[3 * (k + 1) + r]! / x[k]!;
      else throw new Error('solid cells: a point where a corner function is flat');
      pgeo[p + 9] = w;
    }
  }
  const nl = s.laws?.length ?? 0, D = new Float64Array(36 * nl), beta = new Float64Array(6 * nl);
  s.laws?.forEach((l, i) => { D.set(l.D, 36 * i); beta.set(l.beta, 6 * i); });
  const Xn = new Float64Array(3 * nn); for (let v = 0; v < nn; v++) for (let d = 0; d < 3; d++) Xn[3 * v + d] = nodes[3 * node[v]! + d]!;
  return { nn, nc, ns, node, cell, conn, geo, pgeo, law, D, beta, lame, X: Xn };
}

/** Stress-free strain, equal in all directions, at the 10 nodes of a cell of the mesh; false when there is none. */
export type FreeStrain = (e: number, out: Float64Array) => boolean;

/** place of each stress component of a 3 x 3 matrix in the order xx yy zz yz xz xy */
const V = [0, 5, 4, 5, 1, 3, 4, 3, 2];

/**
 * y += s K u, all components (also those that supports hold). Returns the largest stress component of u at the corners of
 * the straight cells and the points of the curved ones; with `free` (as in addCellLoads) less the stress-free part.
 */
export function addProduct(M: SolidCells, u: Float64Array, y: Float64Array, s = 1, free: FreeStrain | null = null): number {
  const { conn, geo: g, nc, ns, D, pgeo } = M, H = new Float64Array(36), S = new Float64Array(36), x = new Float64Array(30), f = new Float64Array(30), z6 = new Float64Array(6), e6 = new Float64Array(6), th = new Float64Array(10);
  let top = 0;
  const E = EDGE as readonly (readonly number[])[];
  for (let e = 0; e < ns; e++) {
    const o = GEO * e, la = g[o + 9]!, mu = g[o + 10]!;
    const i0 = 3 * conn[10 * e]!, ux = u[i0]!, uy = u[i0 + 1]!, uz = u[i0 + 2]!;
    for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]!; x[3 * a] = u[i]! - ux; x[3 * a + 1] = u[i + 1]! - uy; x[3 * a + 2] = u[i + 2]! - uz; }
    for (let v = 0; v < 4; v++) {
      const h = 9 * v, W = E[v]!;
      for (let c = 0; c < 3; c++) {
        const z = v === 0 ? 0 : 4 * x[3 * W[0]! + c]!;
        const a = (v === 1 ? 3 * x[3 + c]! : 4 * x[3 * W[1]! + c]! - x[3 + c]!) - z, b = (v === 2 ? 3 * x[6 + c]! : 4 * x[3 * W[2]! + c]! - x[6 + c]!) - z, d = (v === 3 ? 3 * x[9 + c]! : 4 * x[3 * W[3]! + c]! - x[9 + c]!) - z;
        H[h + 3 * c] = a * g[o]! + b * g[o + 3]! + d * g[o + 6]!; H[h + 3 * c + 1] = a * g[o + 1]! + b * g[o + 4]! + d * g[o + 7]!; H[h + 3 * c + 2] = a * g[o + 2]! + b * g[o + 5]! + d * g[o + 8]!;
      }
      if (mu > 0) {
        const tr = la * (H[h]! + H[h + 4]! + H[h + 8]!), xy = mu * (H[h + 1]! + H[h + 3]!), xz = mu * (H[h + 2]! + H[h + 6]!), yz = mu * (H[h + 5]! + H[h + 7]!);
        S[h] = tr + 2 * mu * H[h]!; S[h + 4] = tr + 2 * mu * H[h + 4]!; S[h + 8] = tr + 2 * mu * H[h + 8]!; S[h + 1] = S[h + 3] = xy; S[h + 2] = S[h + 6] = xz; S[h + 5] = S[h + 7] = yz;
      } else {
        const l = 36 * (-mu - 1); e6[0] = H[h]!; e6[1] = H[h + 4]!; e6[2] = H[h + 8]!; e6[3] = H[h + 5]! + H[h + 7]!; e6[4] = H[h + 2]! + H[h + 6]!; e6[5] = H[h + 1]! + H[h + 3]!;
        for (let i = 0; i < 6; i++) { let t = 0; for (let j = 0; j < 6; j++) t += D[l + 6 * i + j]! * e6[j]!; z6[i] = la * t; }
        for (let i = 0; i < 9; i++) S[h + i] = z6[V[i]!]!;
      }
    }
    // stress from S: divided by det / 24
    const det24 = mu > 0 ? mu / M.lame[2 * e + 1]! : la;
    let m = 0;
    if (free?.(M.cell[e]!, th)) {
      if (mu > 0) { const b = 3 * la + 2 * mu; for (let i = 0; i < 36; i++) { const t = Math.abs(S[i]! - (V[i % 9]! < 3 ? b * th[(i / 9) | 0]! : 0)); if (t > m) m = t; } }
      else for (let i = 0; i < 36; i++) { const t = Math.abs(S[i]! - la * M.beta[6 * (-mu - 1) + V[i % 9]!]! * th[(i / 9) | 0]!); if (t > m) m = t; }
    } else for (let i = 0; i < 36; i++) { const t = Math.abs(S[i]!); if (t > m) m = t; }
    if (m > top * det24) top = m / det24;
    f.fill(0);
    for (let c = 0; c < 3; c++) {
      const s0 = S[3 * c]! + S[9 + 3 * c]! + S[18 + 3 * c]! + S[27 + 3 * c]!, s1 = S[3 * c + 1]! + S[10 + 3 * c]! + S[19 + 3 * c]! + S[28 + 3 * c]!, s2 = S[3 * c + 2]! + S[11 + 3 * c]! + S[20 + 3 * c]! + S[29 + 3 * c]!;
      for (let v = 0; v < 4; v++) {
        const h = 9 * v + 3 * c, a = 0.2 * (S[h]! + s0), b = 0.2 * (S[h + 1]! + s1), d = 0.2 * (S[h + 2]! + s2), W = E[v]!; let z = 0;
        for (let k = 0; k < 3; k++) {
          const t = a * g[o + 3 * k]! + b * g[o + 3 * k + 1]! + d * g[o + 3 * k + 2]!, j = k + 1; z -= t;
          if (j === v) f[3 * j + c]! += 3 * t; else { f[3 * W[j]! + c]! += 4 * t; f[3 * j + c]! -= t; }
        }
        if (v === 0) f[c]! += 3 * z; else { f[3 * W[0]! + c]! += 4 * z; f[c]! -= z; }
      }
    }
    for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]!; y[i]! += s * f[3 * a]!; y[i + 1]! += s * f[3 * a + 1]!; y[i + 2]! += s * f[3 * a + 2]!; }
  }
  const T = curvedTable(), dN = T.dN, h9 = new Float64Array(9), r9 = new Float64Array(9);
  for (let e = ns; e < nc; e++) {
    const l = M.law ? M.law[e]! : -1, la = M.lame[2 * e]!, mu = M.lame[2 * e + 1]!;
    const i0 = 3 * conn[10 * e]!, ux = u[i0]!, uy = u[i0 + 1]!, uz = u[i0 + 2]!;
    for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]!; x[3 * a] = u[i]! - ux; x[3 * a + 1] = u[i + 1]! - uy; x[3 * a + 2] = u[i + 2]! - uz; }
    f.fill(0); const warm = free ? free(M.cell[e]!, th) : false;
    for (let q = 0; q < POINTS; q++) {
      const p = PGEO * (POINTS * (e - ns) + q), w = pgeo[p + 9]!; r9.fill(0);
      for (let a = 1; a < 10; a++) { const o = 30 * q + 3 * a; for (let c = 0; c < 3; c++) { const t = x[3 * a + c]!; r9[3 * c]! += t * dN[o]!; r9[3 * c + 1]! += t * dN[o + 1]!; r9[3 * c + 2]! += t * dN[o + 2]!; } }
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) h9[3 * c + r] = r9[3 * c]! * pgeo[p + r]! + r9[3 * c + 1]! * pgeo[p + 3 + r]! + r9[3 * c + 2]! * pgeo[p + 6 + r]!;
      e6[0] = h9[0]!; e6[1] = h9[4]!; e6[2] = h9[8]!; e6[3] = h9[5]! + h9[7]!; e6[4] = h9[2]! + h9[6]!; e6[5] = h9[1]! + h9[3]!;
      if (l >= 0) for (let i = 0; i < 6; i++) { let t = 0; for (let j = 0; j < 6; j++) t += D[36 * l + 6 * i + j]! * e6[j]!; z6[i] = t; }
      else { const tr = la * (e6[0]! + e6[1]! + e6[2]!); for (let i = 0; i < 3; i++) { z6[i] = tr + 2 * mu * e6[i]!; z6[3 + i] = mu * e6[3 + i]!; } }
      if (warm) { let t = 0; for (let a = 0; a < 10; a++) t += T.N[10 * q + a]! * th[a]!; for (let i = 0; i < 6; i++) { const d = Math.abs(z6[i]! - t * (l >= 0 ? M.beta[6 * l + i]! : i < 3 ? 3 * la + 2 * mu : 0)); if (d > top) top = d; } }
      else for (let i = 0; i < 6; i++) { const t = Math.abs(z6[i]!); if (t > top) top = t; }
      for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) r9[3 * c + k] = w * (z6[V[3 * c]!]! * pgeo[p + 3 * k]! + z6[V[3 * c + 1]!]! * pgeo[p + 3 * k + 1]! + z6[V[3 * c + 2]!]! * pgeo[p + 3 * k + 2]!);
      for (let a = 0; a < 10; a++) { const o = 30 * q + 3 * a; for (let c = 0; c < 3; c++) f[3 * a + c]! += r9[3 * c]! * dN[o]! + r9[3 * c + 1]! * dN[o + 1]! + r9[3 * c + 2]! * dN[o + 2]!; }
    }
    for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]!; y[i]! += s * f[3 * a]!; y[i + 1]! += s * f[3 * a + 1]!; y[i + 2]! += s * f[3 * a + 2]!; }
  }
  return top;
}

/** integral of L_v N_a over the reference cell (4 x 10), and of N_a */
let moments: { LN: Float64Array; N: Float64Array } | null = null;
function loadMoments() {
  if (moments) return moments;
  const t = curvedTable(), LN = new Float64Array(40), N = new Float64Array(10);
  for (let q = 0; q < POINTS; q++) {
    const p = t.rule.pts, x = p[3 * q]!, y = p[3 * q + 1]!, z = p[3 * q + 2]!, L = [1 - x - y - z, x, y, z];
    for (let a = 0; a < 10; a++) { const n = t.N[10 * q + a]! * t.rule.wts[q]!; N[a]! += n; for (let v = 0; v < 4; v++) LN[10 * v + a]! += n * L[v]!; }
  }
  return (moments = { LN, N });
}

/**
 * Loads inside the cells, added to F (3 per node of the solid). `body`: force per volume, 3 per mesh
 * cell.
 */
export function addCellLoads(M: SolidCells, F: Float64Array, free: FreeStrain | null, body?: Float64Array): void {
  if (!free && !body) return;
  const { conn, geo: g, ns, nc, pgeo } = M, m = loadMoments(), th = new Float64Array(10), sg = new Float64Array(9), f = new Float64Array(30), T = curvedTable(), E = EDGE as readonly (readonly number[])[];
  for (let e = 0; e < nc; e++) {
    const o = GEO * e, l = M.law ? M.law[e]! : -1, c0 = M.cell[e]!, bx = body ? [body[3 * c0]!, body[3 * c0 + 1]!, body[3 * c0 + 2]!] : null, strain = free ? free(c0, th) : false;
    if (!strain && !bx) continue;
    f.fill(0); sg.fill(0);
    if (strain) { if (l >= 0) for (let i = 0; i < 9; i++) sg[i] = M.beta[6 * l + V[i]!]!; else sg[0] = sg[4] = sg[8] = 3 * M.lame[2 * e]! + 2 * M.lame[2 * e + 1]!; }
    if (e < ns) {
      const det = 24 * (g[o + 10]! > 0 ? g[o + 10]! / M.lame[2 * e + 1]! : g[o + 9]!);
      if (bx) for (let a = 0; a < 10; a++) for (let c = 0; c < 3; c++) f[3 * a + c]! += bx[c]! * m.N[a]! * det;
      if (strain) for (let v = 0; v < 4; v++) {
        let t = 0; for (let a = 0; a < 10; a++) t += m.LN[10 * v + a]! * th[a]!; t *= det;
        const W = E[v]!;
        for (let c = 0; c < 3; c++) {
          let z = 0;
          for (let k = 0; k < 3; k++) { const r = t * (sg[3 * c]! * g[o + 3 * k]! + sg[3 * c + 1]! * g[o + 3 * k + 1]! + sg[3 * c + 2]! * g[o + 3 * k + 2]!), j = k + 1; z -= r; if (j === v) f[3 * j + c]! += 3 * r; else { f[3 * W[j]! + c]! += 4 * r; f[3 * j + c]! -= r; } }
          if (v === 0) f[c]! += 3 * z; else { f[3 * W[0]! + c]! += 4 * z; f[c]! -= z; }
        }
      }
    } else for (let q = 0; q < POINTS; q++) {
      const p = PGEO * (POINTS * (e - ns) + q), w = pgeo[p + 9]!; let t = 0; for (let a = 0; a < 10; a++) t += T.N[10 * q + a]! * th[a]!; t *= w;
      if (bx) for (let a = 0; a < 10; a++) for (let c = 0; c < 3; c++) f[3 * a + c]! += bx[c]! * T.N[10 * q + a]! * w;
      if (strain) for (let c = 0; c < 3; c++) {
        const k0 = t * (sg[3 * c]! * pgeo[p]! + sg[3 * c + 1]! * pgeo[p + 1]! + sg[3 * c + 2]! * pgeo[p + 2]!), k1 = t * (sg[3 * c]! * pgeo[p + 3]! + sg[3 * c + 1]! * pgeo[p + 4]! + sg[3 * c + 2]! * pgeo[p + 5]!), k2 = t * (sg[3 * c]! * pgeo[p + 6]! + sg[3 * c + 1]! * pgeo[p + 7]! + sg[3 * c + 2]! * pgeo[p + 8]!);
        for (let a = 0; a < 10; a++) { const i = 30 * q + 3 * a; f[3 * a + c]! += k0 * T.dN[i]! + k1 * T.dN[i + 1]! + k2 * T.dN[i + 2]!; }
      }
    }
    for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]!; F[i]! += f[3 * a]!; F[i + 1]! += f[3 * a + 1]!; F[i + 2]! += f[3 * a + 2]!; }
  }
}

/** K_dd of a gradient g: g^T Q_d g, six numbers of Q_d per component (xx yy zz yz xz xy, the last three doubled) */
const PAIR = [[0, 5, 4], [5, 1, 3], [4, 3, 2]];
function diagonalForms(D: Float64Array): Float64Array {
  const nl = D.length / 36, out = new Float64Array(18 * nl);
  for (let l = 0; l < nl; l++) for (let d = 0; d < 3; d++) { const q = (j: number, k: number) => D[36 * l + 6 * PAIR[d]![j]! + PAIR[d]![k]!]!; [q(0, 0), q(1, 1), q(2, 2), q(1, 2) + q(2, 1), q(0, 2) + q(2, 0), q(0, 1) + q(1, 0)].forEach((v, i) => { out[18 * l + 6 * d + i] = v; }); }
  return out;
}

/** Diagonal of K (straight sides everywhere: used by the smoother only). */
export function diagonal(M: SolidCells): Float64Array {
  const { conn, geo: g, nc } = M, out = new Float64Array(3 * M.nn), L = new Float64Array(12), forms = diagonalForms(M.D);
  for (let e = 0; e < nc; e++) {
    const o = GEO * e, la = g[o + 9]!, mu = g[o + 10]!, f = mu > 0 ? -1 : 18 * (-mu - 1);
    for (let d = 0; d < 3; d++) { L[3 + d] = g[o + d]!; L[6 + d] = g[o + 3 + d]!; L[9 + d] = g[o + 6 + d]!; L[d] = -L[3 + d]! - L[6 + d]! - L[9 + d]!; }
    const add = (i: number, x: number, y: number, z: number, s: number): void => {
      if (f < 0) { const q = mu * (x * x + y * y + z * z); out[i]! += s * ((la + mu) * x * x + q); out[i + 1]! += s * ((la + mu) * y * y + q); out[i + 2]! += s * ((la + mu) * z * z + q); return; }
      for (let d = 0; d < 3; d++) { const q = f + 6 * d; out[i + d]! += s * la * (forms[q]! * x * x + forms[q + 1]! * y * y + forms[q + 2]! * z * z + forms[q + 3]! * y * z + forms[q + 4]! * x * z + forms[q + 5]! * x * y); }
    };
    // integral of the square of a linear function: det/120 (sum of squares + square of the sum); det/24 is in la and mu
    for (let j = 0; j < 4; j++) add(3 * conn[10 * e + j]!, L[3 * j]!, L[3 * j + 1]!, L[3 * j + 2]!, 2.4);
    for (let j = 0; j < 6; j++) {
      const a = 3 * ENDS[j]![0]!, b = 3 * ENDS[j]![1]!, i = 3 * conn[10 * e + 4 + j]!, x = L[a]!, y = L[a + 1]!, z = L[a + 2]!, r = L[b]!, s = L[b + 1]!, t = L[b + 2]!;
      add(i, x, y, z, 3.2); add(i, r, s, t, 3.2); add(i, x + r, y + s, z + t, 3.2);
    }
  }
  return out;
}

export interface Corners {
  /** corner nodes of the solid, and the corner (or -1) of each node */
  nv: number; node: Int32Array;
  /** the two corners of each node (twice the same for a corner) */
  ends: Int32Array;
  /** free corner unknown of each corner component, -1 where a support holds it */
  id: Int32Array;
  /** 3 node + component of each free corner unknown */
  inv: Int32Array;
  A: { n: number; rowptr: Int32Array; colidx: Int32Array; val: Float64Array };
}

/** Stiffness of the corner unknowns (linear cells), which is P^T K P for the interpolation from the corners to the middle nodes. */
export function cornerMatrix(M: SolidCells, held: Uint8Array): Corners {
  const { conn, geo: g, nc, nn, D } = M, cn = new Int32Array(nn).fill(-1), e4 = new Int32Array(4 * nc); let nv = 0;
  for (let e = 0; e < nc; e++) for (let a = 0; a < 4; a++) cn[conn[10 * e + a]!] = 0;
  const list: number[] = []; for (let v = 0; v < nn; v++) if (cn[v] === 0) { cn[v] = nv++; list.push(v); }
  const ends = new Int32Array(2 * nn); for (let v = 0; v < nn; v++) ends[2 * v] = ends[2 * v + 1] = cn[v]!;
  for (let e = 0; e < nc; e++) { for (let a = 0; a < 4; a++) e4[4 * e + a] = cn[conn[10 * e + a]!]!; for (let j = 0; j < 6; j++) { const v = conn[10 * e + 4 + j]!; ends[2 * v] = e4[4 * e + ENDS[j]![0]!]!; ends[2 * v + 1] = e4[4 * e + ENDS[j]![1]!]!; } }
  const pat = buildElementPattern(nv, e4, 4) as { rowptr: Int32Array; colidx: Int32Array }, { rowptr: pr, colidx: pc } = pat;
  const W = new Float64Array(9 * pr[nv]!), L = new Float64Array(12), B = new Float64Array(18), DB = new Float64Array(18), at = new Int32Array(nv);
  // cells of each corner, so that a row is filled with one pass over its columns
  const cs = new Int32Array(nv + 1), cl = new Int32Array(4 * nc); for (const v of e4) cs[v + 1]!++; for (let v = 0; v < nv; v++) cs[v + 1]! += cs[v]!; { const f = cs.slice(0, nv); for (let q = 0; q < 4 * nc; q++) cl[f[e4[q]!]!++] = q; }
  for (let v = 0; v < nv; v++) {
    for (let q = pr[v]!; q < pr[v + 1]!; q++) at[pc[q]!] = q;
    for (let q = cs[v]!; q < cs[v + 1]!; q++) {
      const e = cl[q]! >> 2, i = cl[q]! & 3, o = GEO * e, la = 4 * g[o + 9]!, mu = 4 * g[o + 10]!;
      for (let d = 0; d < 3; d++) { L[3 + d] = g[o + d]!; L[6 + d] = g[o + 3 + d]!; L[9 + d] = g[o + 6 + d]!; L[d] = -L[3 + d]! - L[6 + d]! - L[9 + d]!; }
      const x = L[3 * i]!, y = L[3 * i + 1]!, z = L[3 * i + 2]!;
      if (mu < 0) { // B_i^T D, 3 x 6
        const l = 36 * (-mu / 4 - 1); B.fill(0); B[0] = x; B[4] = z; B[5] = y; B[7] = y; B[9] = z; B[11] = x; B[14] = z; B[15] = y; B[16] = x;
        for (let c = 0; c < 3; c++) for (let j = 0; j < 6; j++) { let s = 0; for (let k = 0; k < 6; k++) s += B[6 * c + k]! * D[l + 6 * k + j]!; DB[6 * c + j] = la * s; }
      }
      for (let j = 0; j < 4; j++) {
        const r = L[3 * j]!, s = L[3 * j + 1]!, t = L[3 * j + 2]!, w = 9 * at[e4[4 * e + j]!]!;
        if (mu > 0) {
          const dd = mu * (x * r + y * s + z * t);
          W[w]! += (la + mu) * x * r + dd; W[w + 1]! += la * x * s + mu * y * r; W[w + 2]! += la * x * t + mu * z * r;
          W[w + 3]! += la * y * r + mu * x * s; W[w + 4]! += (la + mu) * y * s + dd; W[w + 5]! += la * y * t + mu * z * s;
          W[w + 6]! += la * z * r + mu * x * t; W[w + 7]! += la * z * s + mu * y * t; W[w + 8]! += (la + mu) * z * t + dd;
        } else for (let c = 0; c < 3; c++) {
          const b = 6 * c; W[w + 3 * c]! += DB[b]! * r + DB[b + 4]! * t + DB[b + 5]! * s; W[w + 3 * c + 1]! += DB[b + 1]! * s + DB[b + 3]! * t + DB[b + 5]! * r; W[w + 3 * c + 2]! += DB[b + 2]! * t + DB[b + 3]! * s + DB[b + 4]! * r;
        }
      }
    }
  }
  const id = new Int32Array(3 * nv), inv: number[] = []; for (let v = 0; v < nv; v++) for (let d = 0; d < 3; d++) { const i = 3 * list[v]! + d; if (held[i]) id[3 * v + d] = -1; else { id[3 * v + d] = inv.length; inv.push(i); } }
  const n = inv.length, rowptr = new Int32Array(n + 1); let nz = 0, row = 0;
  for (let v = 0; v < nv; v++) { let c = 0; for (let q = pr[v]!; q < pr[v + 1]!; q++) for (let d = 0; d < 3; d++) if (id[3 * pc[q]! + d]! >= 0) c++; for (let d = 0; d < 3; d++) if (id[3 * v + d]! >= 0) { nz += c; rowptr[++row] = nz; } }
  const colidx = new Int32Array(nz), val = new Float64Array(nz); let p = 0;
  for (let v = 0; v < nv; v++) for (let c = 0; c < 3; c++) if (id[3 * v + c]! >= 0) for (let q = pr[v]!; q < pr[v + 1]!; q++) for (let d = 0; d < 3; d++) { const j = id[3 * pc[q]! + d]!; if (j >= 0) { colidx[p] = j; val[p++] = W[9 * q + 3 * c + d]!; } }
  return { nv, node: Int32Array.from(list), ends, id, inv: Int32Array.from(inv), A: { n, rowptr, colidx, val } };
}
