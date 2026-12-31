// SPDX-License-Identifier: GPL-3.0-or-later
// Cells of rubber at large deformation, plane strain, total Lagrangian: displacement P2 plus a cubic bubble, pressure
// linear and discontinuous (the Crouzeix-Raviart pair, stable for nearly incompressible solids). Bubble and pressure
// are eliminated cell by cell, so the global unknowns are the displacements of the nodes of the mesh.
import type { Mesh } from '@amp/spec/types';
import { shape } from '../common/lagrange.ts';

import type { Csr } from '../common/scalar.ts';
import { PLANE, cauchy, rubberStress } from './law.ts';

/** Seven-point rule of degree 5 (Radon): points and weights on the triangle of area 1/2. */
const R7 = ((): number[][] => { const q = Math.sqrt(15), a = (6 - q) / 21, b = (6 + q) / 21, wa = (155 - q) / 2400, wb = (155 + q) / 2400; return [[1 / 3, 1 / 3, 9 / 80], [a, a, wa], [1 - 2 * a, a, wa], [a, 1 - 2 * a, wa], [b, b, wb], [1 - 2 * b, b, wb], [b, 1 - 2 * b, wb]]; })();
const NQ = 7, NN = 7, ND = 14, NA = 12, NI = 5;
const CORNERS = [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]] as const;

export interface RubberConstants { c10: Float64Array; c01: Float64Array; K: Float64Array }

export class RubberCells {
  readonly mesh: Mesh; readonly cells: Int32Array; readonly law: RubberConstants;
  /** gradients of the seven functions and weight per point: 15 numbers */
  private G: Float64Array;
  /** bubble (2) and pressure (3) per cell, and what their elimination leaves (5 x 12 and 5) */
  readonly inner: Float64Array; private rec: Float64Array;
  private Ke = new Float64Array(ND * ND); private Kp = new Float64Array(ND * 3); private Kpp = new Float64Array(9);
  private P = new Float64Array(9); private H = new Float64Array(9); private A = new Float64Array(81); private F = new Float64Array(9);

  constructor(mesh: Mesh, cells: Int32Array, law: RubberConstants) {
    if (mesh.cells.type !== 'tri6') throw new Error('hyperelastic: quadratic triangles are needed');
    this.mesh = mesh; this.cells = cells; this.law = law;
    const n = cells.length;
    this.G = new Float64Array(n * NQ * 15); this.inner = new Float64Array(n * NI); this.rec = new Float64Array(n * NI * 13);
    for (let i = 0; i < n; i++) for (let q = 0; q < NQ; q++) this.G[15 * (NQ * i + q) + 14] = this.gradients(cells[i]!, R7[q]![0]!, R7[q]![1]!, this.G, 15 * (NQ * i + q)) * R7[q]![2]!;
  }
  /** Physical gradients of the seven functions at (x, y) of the reference cell; returns the Jacobian. */
  private gradients(c: number, x: number, y: number, out: Float64Array, at: number): number {
    const N = new Float64Array(6), d = new Float64Array(12), X = this.mesh.nodes, conn = this.mesh.cells.conn;
    shape('tri6', [x, y], N, d);
    let a = 0, b = 0, e = 0, f = 0;
    for (let k = 0; k < 6; k++) { const v = conn[6 * c + k]!; a += d[2 * k]! * X[2 * v]!; b += d[2 * k + 1]! * X[2 * v]!; e += d[2 * k]! * X[2 * v + 1]!; f += d[2 * k + 1]! * X[2 * v + 1]!; }
    const J = a * f - b * e;
    if (!(J > 0)) throw new Error('hyperelastic: the mesh has a folded cell');
    const set = (k: number, dx: number, dy: number): void => { out[at + 2 * k] = (dx * f - dy * e) / J; out[at + 2 * k + 1] = (dy * a - dx * b) / J; };
    for (let k = 0; k < 6; k++) set(k, d[2 * k]!, d[2 * k + 1]!);
    const z = 1 - x - y;
    set(6, 27 * y * (z - x), 27 * x * (z - y));
    return J;
  }
  private deform(i: number, u: Float64Array, inner: Float64Array, G: Float64Array, at: number): void {
    const c = this.cells[i]!, conn = this.mesh.cells.conn, F = this.F;
    let xx = 1, xy = 0, yx = 0, yy = 1;
    for (let k = 0; k < NN; k++) {
      const v = k < 6 ? conn[6 * c + k]! : -1, ux = v < 0 ? inner[NI * i]! : u[2 * v]!, uy = v < 0 ? inner[NI * i + 1]! : u[2 * v + 1]!, gx = G[at + 2 * k]!, gy = G[at + 2 * k + 1]!;
      xx += ux * gx; xy += ux * gy; yx += uy * gx; yy += uy * gy;
    }
    F[0] = xx; F[1] = xy; F[2] = 0; F[3] = yx; F[4] = yy; F[5] = 0; F[6] = 0; F[7] = 0; F[8] = 1;
  }
  /**
   * Internal forces into R (after elimination of the inner unknowns) and, with K, the tangent into its slots; `size`
   * collects the magnitude of the forces per direction. False when a cell is turned inside out.
   */
  assemble(u: Float64Array, inner: Float64Array, R: Float64Array, size: Float64Array | null, K?: Float64Array, slots?: Int32Array): boolean {
    const { cells, G, law, F, P, H, A, Ke, Kp, Kpp, rec } = this, conn = this.mesh.cells.conn, fe = new Float64Array(ND), rp = new Float64Array(3), M = new Float64Array(NI * (NI + 13));
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i]!, c10 = law.c10[c]!, c01 = law.c01[c]!, k1 = 1 / law.K[c]!, p0 = inner[NI * i + 2]!, p1 = inner[NI * i + 3]!, p2 = inner[NI * i + 4]!;
      Ke.fill(0); Kp.fill(0); Kpp.fill(0); fe.fill(0); rp.fill(0);
      for (let q = 0; q < NQ; q++) {
        const at = 15 * (NQ * i + q), w = G[at + 14]!, f1 = R7[q]![0]! - 1 / 3, f2 = R7[q]![1]! - 1 / 3, p = p0 + p1 * f1 + p2 * f2;
        this.deform(i, u, inner, G, at);
        // the tangent is needed for the elimination in any case
        const J = rubberStress(F, c10, c01, p, P, H, A, PLANE);
        if (!(J > 0)) return false;
        const a00 = A[0]!, a01 = A[1]!, a03 = A[3]!, a04 = A[4]!, a11 = A[10]!, a13 = A[12]!, a14 = A[13]!, a33 = A[30]!, a34 = A[31]!, a44 = A[40]!;
        for (let m = 0; m < NN; m++) {
          const x = G[at + 2 * m]!, y = G[at + 2 * m + 1]!;
          fe[2 * m]! += w * (P[0]! * x + P[1]! * y); fe[2 * m + 1]! += w * (P[3]! * x + P[4]! * y);
          const hx = w * (H[0]! * x + H[1]! * y), hy = w * (H[3]! * x + H[4]! * y);
          Kp[6 * m]! += hx; Kp[6 * m + 1]! += hx * f1; Kp[6 * m + 2]! += hx * f2; Kp[6 * m + 3]! += hy; Kp[6 * m + 4]! += hy * f1; Kp[6 * m + 5]! += hy * f2;
          const xx0 = w * (a00 * x + a01 * y), xx1 = w * (a01 * x + a11 * y), xy0 = w * (a03 * x + a13 * y), xy1 = w * (a04 * x + a14 * y), yy0 = w * (a33 * x + a34 * y), yy1 = w * (a34 * x + a44 * y), yx0 = w * (a03 * x + a04 * y), yx1 = w * (a13 * x + a14 * y);
          for (let n = m; n < NN; n++) {
            const X = G[at + 2 * n]!, Y = G[at + 2 * n + 1]!, r = 2 * m * ND + 2 * n;
            Ke[r]! += xx0 * X + xx1 * Y; Ke[r + 1]! += xy0 * X + xy1 * Y; Ke[r + ND]! += yx0 * X + yx1 * Y; Ke[r + ND + 1]! += yy0 * X + yy1 * Y;
          }
        }
        const e = w * (J - 1 - p * k1), wk = w * k1;
        rp[0]! += e; rp[1]! += e * f1; rp[2]! += e * f2;
        Kpp[0]! -= wk; Kpp[1]! -= wk * f1; Kpp[2]! -= wk * f2; Kpp[4]! -= wk * f1 * f1; Kpp[5]! -= wk * f1 * f2; Kpp[8]! -= wk * f2 * f2;
      }
      Kpp[3] = Kpp[1]!; Kpp[6] = Kpp[2]!; Kpp[7] = Kpp[5]!;
      for (let a = 0; a < ND; a++) for (let b = 0; b < a; b++) if (a >> 1 !== b >> 1) Ke[a * ND + b] = Ke[b * ND + a]!;
      if (size) for (let a = 0; a < NA; a++) size[2 * conn[6 * c + (a >> 1)]! + (a & 1)]! += Math.abs(fe[a]!);
      // eliminate bubble and pressure: M = [Kii | Kia | ri]
      const W = NI + 13;
      for (let r = 0; r < NI; r++) {
        for (let s = 0; s < NI; s++) M[r * W + s] = r < 2 ? (s < 2 ? Ke[(NA + r) * ND + NA + s]! : Kp[3 * (NA + r) + s - 2]!) : s < 2 ? Kp[3 * (NA + s) + r - 2]! : Kpp[3 * (r - 2) + s - 2]!;
        for (let b = 0; b < NA; b++) M[r * W + NI + b] = r < 2 ? Ke[(NA + r) * ND + b]! : Kp[3 * b + r - 2]!;
        M[r * W + NI + NA] = r < 2 ? fe[NA + r]! : rp[r - 2]!;
      }
      if (!gaussJordan(M, NI, W)) return false;
      for (let r = 0; r < NI; r++) for (let b = 0; b < 13; b++) rec[i * NI * 13 + 13 * r + b] = M[r * W + NI + b]!;
      for (let a = 0; a < NA; a++) {
        const c0 = Ke[NA * ND + a]!, c1 = Ke[(NA + 1) * ND + a]!, g0 = Kp[3 * a]!, g1 = Kp[3 * a + 1]!, g2 = Kp[3 * a + 2]!, da = 2 * conn[6 * c + (a >> 1)]! + (a & 1);
        const less = (b: number): number => c0 * M[NI + b]! + c1 * M[W + NI + b]! + g0 * M[2 * W + NI + b]! + g1 * M[3 * W + NI + b]! + g2 * M[4 * W + NI + b]!;
        R[da]! += fe[a]! - less(NA);
        if (K) for (let b = 0; b < NA; b++) K[slots![NA * NA * i + a * NA + b]!]! += Ke[a * ND + b]! - less(b);
      }
    }
    return true;
  }
  /** Change of the inner unknowns that belongs to the change `du` of the nodes, at the state of the last assembly. */
  innerStep(du: Float64Array, out: Float64Array): void {
    const conn = this.mesh.cells.conn, rec = this.rec;
    for (let i = 0; i < this.cells.length; i++) for (let r = 0; r < NI; r++) {
      const at = i * NI * 13 + 13 * r;
      let s = rec[at + NA]!;
      for (let b = 0; b < NA; b++) s += rec[at + b]! * du[2 * conn[6 * this.cells[i]! + (b >> 1)]! + (b & 1)]!;
      out[NI * i + r] = -s;
    }
  }
  /** Slots of the 12 x 12 entries of every cell in the block pattern. */
  slots(p: Csr): Int32Array {
    const out = new Int32Array(this.cells.length * NA * NA), conn = this.mesh.cells.conn;
    this.cells.forEach((c, i) => {
      const d = Array.from({ length: NA }, (_, a) => 2 * conn[6 * c + (a >> 1)]! + (a & 1));
      d.forEach((r, a) => d.forEach((s, b) => { let lo = p.rowptr[r]!, hi = p.rowptr[r + 1]! - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (p.colidx[m]! < s) lo = m + 1; else hi = m; } out[NA * NA * i + a * NA + b] = lo; }));
    });
    return out;
  }
  /** Cauchy stress xx, yy, zz, xy averaged at the nodes from the cells around, NaN outside. */
  nodalStress(u: Float64Array, inner: Float64Array): Float64Array {
    const conn = this.mesh.cells.conn, nn = this.mesh.nodes.length / 2, out = new Float64Array(4 * nn), count = new Uint16Array(nn), g = new Float64Array(14), s = new Float64Array(4);
    for (let i = 0; i < this.cells.length; i++) for (let a = 0; a < 6; a++) {
      const c = this.cells[i]!, v = conn[6 * c + a]!, [x, y] = CORNERS[a]!;
      this.gradients(c, x, y, g, 0); this.deform(i, u, inner, g, 0);
      const J = rubberStress(this.F, this.law.c10[c]!, this.law.c01[c]!, inner[NI * i + 2]! + inner[NI * i + 3]! * (x - 1 / 3) + inner[NI * i + 4]! * (y - 1 / 3), this.P, this.H);
      // the balance looks at the inner points of a cell; a corner can fold while they are still sound
      if (!(J > 0)) throw new Error('hyperelastic: a cell of the result is turned inside out at its edge. Use a finer mesh there, or less compression');
      cauchy(this.F, this.P, J, s);
      for (let k = 0; k < 4; k++) out[4 * v + k]! += s[k]!;
      count[v]!++;
    }
    for (let v = 0; v < nn; v++) for (let k = 0; k < 4; k++) out[4 * v + k] = count[v] ? out[4 * v + k]! / count[v]! : NaN;
    return out;
  }
  /** Area per node: a third of each cell at its corners' share, only used to spread the soft spring. */
  nodeArea(): Float64Array {
    const out = new Float64Array(this.mesh.nodes.length / 2), conn = this.mesh.cells.conn;
    this.cells.forEach((c, i) => { let a = 0; for (let q = 0; q < NQ; q++) a += this.G[15 * (NQ * i + q) + 14]!; for (let k = 0; k < 6; k++) out[conn[6 * c + k]!]! += a / 6; });
    return out;
  }
}

/** M (n rows, W columns): the first n columns, a symmetric matrix, become the identity. False when singular. */
function gaussJordan(M: Float64Array, n: number, W: number): boolean {
  // displacement and pressure carry other units: the same scale on row and column makes the diagonal one, else the
  // small entries of the pressure drown in the rounding of the others (seen with cells of 30 um)
  for (let r = 0; r < n; r++) { const d = Math.abs(M[r * W + r]!); if (!(d > 0 && d < Infinity)) return false; SCALE[r] = 1 / Math.sqrt(d); }
  for (let r = 0; r < n; r++) for (let s = 0; s < W; s++) M[r * W + s]! *= SCALE[r]! * (s < n ? SCALE[s]! : 1);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let r = k + 1; r < n; r++) if (Math.abs(M[r * W + k]!) > Math.abs(M[p * W + k]!)) p = r;
    if (!(Math.abs(M[p * W + k]!) > 1e-300)) return false;
    if (p !== k) for (let s = 0; s < W; s++) { const t = M[k * W + s]!; M[k * W + s] = M[p * W + s]!; M[p * W + s] = t; }
    const d = 1 / M[k * W + k]!;
    for (let s = 0; s < W; s++) M[k * W + s]! *= d;
    for (let r = 0; r < n; r++) if (r !== k) { const f = M[r * W + k]!; if (f) for (let s = 0; s < W; s++) M[r * W + s]! -= f * M[k * W + s]!; }
  }
  for (let r = 0; r < n; r++) for (let s = n; s < W; s++) M[r * W + s]! *= SCALE[r]!;
  return true;
}
const SCALE = new Float64Array(NI);
