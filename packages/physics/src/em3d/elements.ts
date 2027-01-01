// SPDX-License-Identifier: GPL-3.0-or-later
// Edge-element basis at quadrature points of the cells and faces of a tetrahedral mesh, for the driven solver: straight
// and curved (tet10) cells, fields N = J^-T N_ref, curls C = J curl_ref N / det J, gradients of the four vertex
// functions; on a face the tangential trace N = J (J^T J)^-1 N_ref of the same basis (vertices sorted ascending).

import { tensorForm } from '@amp/core/la/wasm/tensor-form';
import type { Mesh } from '@amp/spec/types';
import { ndBasis, evalVector } from '@amp/core/fem/hcurl';
import { NPC, nCells } from '../common/mesh.ts';
import { tetRule, triRule, type Rule } from '../common/quad.ts';
import { shapeTable } from '../common/lagrange.ts';
import { refTables, type HcurlMesh } from './base.ts';

export type Cx = [number, number];
export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cdiv = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
export const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
export const cscale = (a: Cx, s: number): Cx => [a[0] * s, a[1] * s];
export const cabs = (a: Cx): number => Math.hypot(a[0], a[1]);
/** Square root in the fourth quadrant (Re >= 0, Im <= 0): a wave exp(-j beta z) that decays or runs along +z. */
export function csqrtOut(z: Cx): Cx {
  const r = Math.hypot(z[0], z[1]), a = Math.sqrt(Math.max(0, (r + z[0]) / 2)), b = Math.sqrt(Math.max(0, (r - z[0]) / 2));
  return [a, z[1] > 0 ? b : -b];
}

/** Basis of one cell at a time; the arrays are overwritten by the next `at`. */
export class CellEval {
  readonly nq: number; readonly nb: number;
  /** weights times |det J|, points (nq x 3), fields and curls (nq x nb x 3), vertex-function gradients (nq x 4 x 3) */
  readonly w: Float64Array; readonly x: Float64Array; readonly N: Float64Array; readonly C: Float64Array; readonly G: Float64Array;
  /** vertex functions (nq x 4) */
  readonly L: Float64Array;
  private T: ReturnType<typeof refTables>;
  private S10: Float64Array;
  private X = new Float64Array(30);
  private hm: HcurlMesh; private useCurved: boolean;
  constructor(hm: HcurlMesh, order: 1 | 2, useCurved: boolean, nGauss: number) {
    this.hm = hm; this.useCurved = useCurved;
    this.T = refTables(order, nGauss);
    const rule = tetRule(nGauss), nq = this.T.nq, nb = this.T.nb;
    this.S10 = shapeTable('tet10', rule).N;
    this.nq = nq; this.nb = nb;
    this.w = new Float64Array(nq); this.x = new Float64Array(3 * nq); this.N = new Float64Array(3 * nq * nb); this.C = new Float64Array(3 * nq * nb);
    this.G = new Float64Array(12 * nq); this.L = new Float64Array(4 * nq);
    for (let q = 0; q < nq; q++) { const a = rule.pts[3 * q]!, b = rule.pts[3 * q + 1]!, c = rule.pts[3 * q + 2]!; this.L.set([1 - a - b - c, a, b, c], 4 * q); }
  }
  at(t: number): this {
    const { hm, T, X, nq, nb, w, x, N, C, G, L, S10 } = this;
    const curved = this.useCurved && !!hm.geo10 && hm.curved[t] === 1, nd = hm.nodes;
    if (curved) for (let a = 0; a < 10; a++) { const n = hm.geo10![10 * t + a]!; for (let d = 0; d < 3; d++) X[3 * a + d] = nd[3 * n + d]!; }
    else for (let a = 0; a < 4; a++) { const n = hm.tets[4 * t + a]!; for (let d = 0; d < 3; d++) X[3 * a + d] = nd[3 * n + d]!; }
    const J = new Float64Array(9), I = new Float64Array(9);
    let det = 0;
    for (let q = 0; q < nq; q++) {
      if (curved || q === 0) {
        J.fill(0);
        if (curved) for (let a = 0; a < 10; a++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) J[3 * r + c]! += X[3 * a + r]! * T.dN[(q * 10 + a) * 3 + c]!;
        else for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) J[3 * r + c] = X[3 * (c + 1) + r]! - X[r]!;
        const [a, b, c, d, e, f, g, h, k] = J as unknown as [number, number, number, number, number, number, number, number, number];
        const A = e * k - f * h, B = f * g - d * k, D = d * h - e * g;
        det = a * A + b * B + c * D;
        I[0] = A / det; I[1] = (c * h - b * k) / det; I[2] = (b * f - c * e) / det;
        I[3] = B / det; I[4] = (a * k - c * g) / det; I[5] = (c * d - a * f) / det;
        I[6] = D / det; I[7] = (b * g - a * h) / det; I[8] = (a * e - b * d) / det;
      }
      w[q] = T.w[q]! * Math.abs(det);
      for (let d = 0; d < 3; d++) {
        let s = 0;
        if (curved) for (let a = 0; a < 10; a++) s += S10[10 * q + a]! * X[3 * a + d]!;
        else for (let a = 0; a < 4; a++) s += L[4 * q + a]! * X[3 * a + d]!;
        x[3 * q + d] = s;
        const g1 = I[d]!, g2 = I[3 + d]!, g3 = I[6 + d]!;
        G[12 * q + d] = -(g1 + g2 + g3); G[12 * q + 3 + d] = g1; G[12 * q + 6 + d] = g2; G[12 * q + 9 + d] = g3;
      }
      for (let i = 0; i < nb; i++) {
        const o = 3 * (q * nb + i), n0 = T.Nref[o]!, n1 = T.Nref[o + 1]!, n2 = T.Nref[o + 2]!, c0 = T.Cref[o]!, c1 = T.Cref[o + 1]!, c2 = T.Cref[o + 2]!;
        N[o] = I[0]! * n0 + I[3]! * n1 + I[6]! * n2; N[o + 1] = I[1]! * n0 + I[4]! * n1 + I[7]! * n2; N[o + 2] = I[2]! * n0 + I[5]! * n1 + I[8]! * n2;
        C[o] = (J[0]! * c0 + J[1]! * c1 + J[2]! * c2) / det; C[o + 1] = (J[3]! * c0 + J[4]! * c1 + J[5]! * c2) / det; C[o + 2] = (J[6]! * c0 + J[7]! * c1 + J[8]! * c2) / det;
      }
    }
    return this;
  }
}

/** Complex symmetric 3 x 3 tensor field: writes the 9 real and 9 imaginary entries at a point. */
export type Tensor = (x: number, y: number, z: number, re: Float64Array, im: Float64Array) => void;

const forms = new Map<string, ReturnType<typeof tensorForm>>();
/** Curl matrix with the tensor nu and mass matrix with the tensor eps (nb x nb, full, complex symmetric) by quadrature. */
export function tensorMatrices(E: CellEval, nu: Tensor, eps: Tensor, Sr: Float64Array, Si: Float64Array, Mr: Float64Array, Mi: Float64Array): void {
  const { nq, nb, w, x, N, C } = E, key = `${nq} ${nb}`, re = new Float64Array(9), im = new Float64Array(9);
  let F = forms.get(key); if (!F) forms.set(key, F = tensorForm(nq, nb));
  const one = (B: Float64Array, tensor: Tensor, Ar: Float64Array, Ai: Float64Array): void => {
    const { T } = F; F.B.set(B);
    for (let q = 0; q < nq; q++) { tensor(x[3 * q]!, x[3 * q + 1]!, x[3 * q + 2]!, re, im); for (let d = 0; d < 9; d++) { T[18 * q + 2 * d] = w[q]! * re[d]!; T[18 * q + 2 * d + 1] = w[q]! * im[d]!; } }
    const A = F.run();
    for (let i = 0; i < nb; i++) for (let j = i; j < nb; j++) { const o = nb * i + j, u = nb * j + i; Ar[o] = Ar[u] = A[2 * o]!; Ai[o] = Ai[u] = A[2 * o + 1]!; }
  };
  one(C, nu, Sr, Si); one(N, eps, Mr, Mi);
}
/**
 * The same two matrices between the coefficients of one cell, for the power they take up: x^H S x and x^H M x, imaginary parts
 * (the tensors are symmetric). At the points, without the matrices.
 */
export function tensorPower(E: CellEval, nu: Tensor, eps: Tensor, xr: ArrayLike<number>, xi: ArrayLike<number>): [number, number] {
  const { nq, nb, w, x, N, C } = E, re = new Float64Array(9), im = new Float64Array(9), v = new Float64Array(6), out: [number, number] = [0, 0];
  for (let q = 0; q < nq; q++) for (let k = 0; k < 2; k++) {
    const B = k ? N : C; v.fill(0);
    for (let i = 0; i < nb; i++) { const o = 3 * (q * nb + i), a = xr[i]!, b = xi[i]!; for (let d = 0; d < 3; d++) { v[d]! += a * B[o + d]!; v[3 + d]! += b * B[o + d]!; } }
    (k ? eps : nu)(x[3 * q]!, x[3 * q + 1]!, x[3 * q + 2]!, re, im);
    let s = 0; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s += im[3 * r + c]! * (v[r]! * v[c]! + v[3 + r]! * v[3 + c]!);
    out[k]! += w[q]! * s;
  }
  return out;
}

/** Faces of the mesh facets: sorted vertices, geometry nodes, adjacent cells. */
export class Faces {
  readonly nb: number; readonly nq: number;
  /** weight times area element, points, tangential basis (nq x nb x 3), unit normal (nq x 3, sign arbitrary) */
  readonly w: Float64Array; readonly x: Float64Array; readonly N: Float64Array; readonly n: Float64Array;
  /** surface gradients of the three vertex functions (nq x 3 x 3) and their values (nq x 3) */
  readonly G: Float64Array; readonly L: Float64Array;
  private mesh: Mesh; private k: number;
  private Nref: Float64Array; private S: Float64Array; private dS: Float64Array; private wref: Float64Array;
  private cells: Map<string, number[]> | null = null;
  private order: 1 | 2; private part = new Map<number, Faces>();
  constructor(mesh: Mesh, order: 1 | 2, rule: Rule = triRule(4)) {
    this.mesh = mesh; this.k = NPC[mesh.facets.type]; this.order = order;
    const B = ndBasis(order, 3) as unknown[][], nq = rule.n, nb = B.length;
    this.nq = nq; this.nb = nb; this.wref = rule.wts;
    const T = shapeTable(this.k === 6 ? 'tri6' : 'tri3', rule);
    this.S = T.N; this.dS = T.dN;
    this.Nref = new Float64Array(2 * nq * nb); this.L = new Float64Array(3 * nq);
    const g = Float64Array.from([-1, -1, 1, 0, 0, 1]), o2 = new Float64Array(2);
    for (let q = 0; q < nq; q++) {
      const a = rule.pts[2 * q]!, b = rule.pts[2 * q + 1]!, l = [1 - a - b, a, b];
      this.L.set(l, 3 * q);
      for (let i = 0; i < nb; i++) { evalVector(B[i], l, g, 2, o2); this.Nref.set(o2, 2 * (q * nb + i)); }
    }
    this.w = new Float64Array(nq); this.x = new Float64Array(3 * nq); this.N = new Float64Array(3 * nq * nb); this.n = new Float64Array(3 * nq); this.G = new Float64Array(9 * nq);
  }
  /** Vertices of facet f in ascending order. */
  vertices(f: number): [number, number, number] {
    const c = this.mesh.facets.conn, o = this.k * f;
    return [c[o]!, c[o + 1]!, c[o + 2]!].sort((a, b) => a - b) as [number, number, number];
  }
  /** From now on `at(f)` integrates over a convex part of the flat facet f only: `poly` = its corners as the two coordinates of vertices 2 and 3. */
  cut(f: number, poly: readonly (readonly number[])[]): void {
    const r = triRule(4), pts: number[] = [], wts: number[] = [], [p] = poly as [readonly number[]];
    for (let i = 1; i + 1 < poly.length; i++) {
      const a = [0, 1].map((d) => poly[i]![d]! - p[d]!), b = [0, 1].map((d) => poly[i + 1]![d]! - p[d]!), J = Math.abs(a[0]! * b[1]! - a[1]! * b[0]!);
      if (J > 0) for (let q = 0; q < r.n; q++) { for (let d = 0; d < 2; d++) pts.push(p[d]! + a[d]! * r.pts[2 * q]! + b[d]! * r.pts[2 * q + 1]!); wts.push(r.wts[q]! * J); }
    }
    this.part.set(f, new Faces(this.mesh, this.order, { dim: 2, n: wts.length, pts: Float64Array.from(pts), wts: Float64Array.from(wts) }));
  }
  at(f: number): Faces {
    const own = this.part.get(f);
    if (own) return own.at(f);
    const { mesh, k, nq, nb, w, x, N, n, G, S, dS, Nref } = this, c = mesh.facets.conn, o = k * f, nd = mesh.nodes;
    const v = this.vertices(f), geo: number[] = [...v];
    if (k === 6) {
      const orig = [c[o]!, c[o + 1]!, c[o + 2]!], mids = [[0, 1], [1, 2], [2, 0]];
      for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) {
        const a = v[i], b = v[j], e = mids.findIndex(([p, r]) => (orig[p!] === a && orig[r!] === b) || (orig[p!] === b && orig[r!] === a));
        geo.push(c[o + 3 + e]!);
      }
    }
    for (let q = 0; q < nq; q++) {
      const a = [0, 0, 0], b = [0, 0, 0], p = [0, 0, 0];
      for (let i = 0; i < k; i++) for (let d = 0; d < 3; d++) {
        const X = nd[3 * geo[i]! + d]!;
        p[d]! += S[k * q + i]! * X; a[d]! += dS[2 * (k * q + i)]! * X; b[d]! += dS[2 * (k * q + i) + 1]! * X;
      }
      const aa = a[0]! ** 2 + a[1]! ** 2 + a[2]! ** 2, bb = b[0]! ** 2 + b[1]! ** 2 + b[2]! ** 2, ab = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, det = aa * bb - ab * ab, ar = Math.sqrt(det);
      w[q] = this.wref[q]! * ar;
      n[3 * q] = (a[1]! * b[2]! - a[2]! * b[1]!) / ar; n[3 * q + 1] = (a[2]! * b[0]! - a[0]! * b[2]!) / ar; n[3 * q + 2] = (a[0]! * b[1]! - a[1]! * b[0]!) / ar;
      for (let d = 0; d < 3; d++) {
        x[3 * q + d] = p[d]!;
        // columns of J (J^T J)^-1
        const g1 = (bb * a[d]! - ab * b[d]!) / det, g2 = (aa * b[d]! - ab * a[d]!) / det;
        G[9 * q + d] = -(g1 + g2); G[9 * q + 3 + d] = g1; G[9 * q + 6 + d] = g2;
        for (let i = 0; i < nb; i++) N[3 * (q * nb + i) + d] = g1 * Nref[2 * (q * nb + i)]! + g2 * Nref[2 * (q * nb + i) + 1]!;
      }
    }
    return this;
  }
  /** Cells of the mask that hold facet f (one on the outside, two inside the domain). */
  cellsOf(f: number, mask: Uint8Array): number[] {
    if (!this.cells) {
      const m = this.mesh, kc = NPC[m.cells.type], nc = nCells(m), kf = this.k, nf = m.facets.boundary.length;
      const map = new Map<string, number[]>();
      for (let g = 0; g < nf; g++) map.set([m.facets.conn[kf * g]!, m.facets.conn[kf * g + 1]!, m.facets.conn[kf * g + 2]!].sort((a, b) => a - b).join(), []);
      const onFacet = new Uint8Array(m.nodes.length / 3);
      for (let g = 0; g < nf; g++) for (let i = 0; i < 3; i++) onFacet[m.facets.conn[kf * g + i]!] = 1;
      for (let t = 0; t < nc; t++) {
        const u = [0, 1, 2, 3].map((i) => m.cells.conn[kc * t + i]!);
        if (u.reduce((s, a) => s + onFacet[a]!, 0) < 3) continue;
        for (let i = 0; i < 4; i++) map.get(u.filter((_, j) => j !== i).sort((a, b) => a - b).join())?.push(t);
      }
      this.cells = map;
    }
    return this.cells.get(this.vertices(f).join())!.filter((t) => mask[t]);
  }
}
