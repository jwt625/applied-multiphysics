// SPDX-License-Identifier: GPL-3.0-or-later
// Heat kernel for conductivity per direction and against temperature, and for heat carried by a flow (DevLog-074):
//   R_a = int grad N_a . K(T) grad T + N_a rho cp u . grad T
//       + int tau u . grad N_a [rho cp (dT/dt + u . grad T) + b (T - T_ext) - Q - div(K(T) grad T)]
// K = sum_i k_i(T) e_i e_i^T with axes e_i that are constant in a cell. The second line is the streamline-upwind term
// (Brooks and Hughes, Comput. Methods Appl. Mech. Eng. 32, 199 (1982)) with the complete residual;
// tau = h / (2 p |u|) max(0, 1 - 1 / Pe), Pe = rho cp |u| h / (2 p k_u): zero where the mesh resolves the flow.
// Sources, mass, exchange and boundary terms of the plain Galerkin form are assembled by index.ts.

import type { Mesh } from '@amp/spec/types';
import { elementSlots } from '@amp/core/la/sparse';
import { gmres } from '@amp/core/la/gmres-real';
import { NPC, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder, facetSlots, facetTable, restrict, SpdSolver, type Csr } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import type { StageTimer } from '../common/solution.ts';
import { CHANGE_T, FIRST_RESIDUAL, RESIDUAL, track } from '../common/convergence.ts';
import { SparseLU } from './lu.ts';
import type { Storage } from './storage.ts';

/** Conductivity, W/(m K), or heat capacity, J/(kg K), against temperature. Outside `range` the end value is used while iterating; a result there is an error. */
export interface KOfT {
  value(T: number): number; slope(T: number): number; constant?: boolean; range?: [number, number]; label: string;
  /** temperatures at which a table bends (heat capacity: the integral starts a new piece there) */
  breaks?: number[];
  /** value and slope at all temperatures of a list in one call; the same numbers as value() and slope() to rounding */
  many?(T: Float64Array, value: Float64Array, slope: Float64Array): void;
}
/** One value: the same in all directions. `dim` values: along the rows of `axes` (unit vectors; default the coordinate axes). */
export interface ConductivityLaw { k: KOfT[]; axes?: Float64Array }
export interface HeatFlow { mask: Uint8Array; /** velocity (m/s) at x */ u: (x: Float64Array, out: Float64Array) => void; /** false: no streamline-upwind term */ stabilize?: boolean }

export const constantK = (v: number, label = 'k'): KOfT => ({ value: () => v, slope: () => 0, constant: true, label });

export interface Kernel {
  mesh: Mesh; mask: Uint8Array; k: Float64Array;
  /** law of each cell, -1 = the isotropic constant k */
  cell: Int32Array; laws: ConductivityLaw[];
  flow: HeatFlow[]; rhoCp?: Float64Array;
  /** gradients from differences within a cell: a uniform temperature then conducts exactly nothing. Needed where conduction is faster than storing by many powers of ten */
  differences?: boolean;
  /** volume source and exchange coefficient at a point, for the streamline-upwind residual: [Q + b T_ext, b] */
  source(x: Float64Array, cell: number, t: number, out: Float64Array): void;
}
export interface KernelInfo { /** heat lost to the flow, int rho cp u . grad T (weight r in axisymmetry) */ carried: number; /** first value of k that is not positive */ bad?: string; /** temperature there, K */ badT?: number; /** first temperature outside the range of its law */ outside?: string; /** cells with a Peclet number above 1, and those of them without stabilisation */ coarse: number; off: number }

/** Second derivatives of the shape functions on the reference cell: nn x rd x rd, or null when all vanish. */
function refHessian(type: string, p: ArrayLike<number>): Float64Array | null {
  if (type === 'tri6' || type === 'tet10') {
    const d = type === 'tri6' ? 2 : 3, G: number[][] = [new Array<number>(d).fill(-1), ...Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j ? 1 : 0)))];
    const E = d === 2 ? [[0, 1], [1, 2], [2, 0]] : [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]];
    const H = new Float64Array((d + 1 + E.length) * d * d);
    for (let i = 0; i <= d; i++) for (let r = 0; r < d; r++) for (let c = 0; c < d; c++) H[d * d * i + d * r + c] = 4 * G[i]![r]! * G[i]![c]!;
    E.forEach(([a, b], e) => { for (let r = 0; r < d; r++) for (let c = 0; c < d; c++) H[d * d * (d + 1 + e) + d * r + c] = 4 * (G[a!]![r]! * G[b!]![c]! + G[b!]![r]! * G[a!]![c]!); });
    return H;
  }
  if (type === 'hex8') {
    const H = new Float64Array(72), C = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
    C.forEach((c, a) => { for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) if (r !== s) {
      const o = 3 - r - s, f = c[o] ? p[o]! : 1 - p[o]!; H[9 * a + 3 * r + s] = (c[r] ? 1 : -1) * (c[s] ? 1 : -1) * f;
    } });
    return H;
  }
  return null;
}

/** Cells whose k(T) is evaluated in one call; bounds the memory of the lists. */
const BLOCK = 2048;
/** k(T) and its slope at the integration points of the cells [from, from + BLOCK), for laws that take lists. */
interface Block { from: number; at: Int32Array; value: Float64Array; slope: Float64Array }
function evaluateBlock(g: Kernel, from: number, T: Float64Array, N: Float64Array, nn: number, nq: number, B: Block): void {
  const to = Math.min(nCells(g.mesh), from + BLOCK), conn = g.mesh.cells.conn, lists = new Map<KOfT, number[]>();
  B.from = from; B.at.fill(-1, 0, to - from);
  let n = 0;
  for (let c = from; c < to; c++) {
    const law = g.mask[c] && g.cell[c]! >= 0 ? g.laws[g.cell[c]!]! : null;
    if (!law?.k.some((L) => L.many)) continue;
    B.at[c - from] = n;
    law.k.forEach((L, i) => { if (L.many) { let l = lists.get(L); if (!l) lists.set(L, l = []); l.push(c, n + i * nq); } });
    n += law.k.length * nq;
  }
  if (B.value.length < n) { B.value = new Float64Array(n); B.slope = new Float64Array(n); }
  for (const [L, l] of lists) {
    const m = l.length / 2 * nq, t = new Float64Array(m), v = new Float64Array(m), s = new Float64Array(m), r = L.range;
    for (let e = 0, z = 0; e < l.length; e += 2) for (let q = 0; q < nq; q++, z++) {
      let Tq = 0; for (let a = 0; a < nn; a++) Tq += N[q * nn + a]! * T[conn[nn * l[e]! + a]!]!;
      t[z] = r ? Math.min(r[1], Math.max(r[0], Tq)) : Tq;
    }
    L.many!(t, v, s);
    for (let e = 0; e < l.length; e += 2) { const z = e / 2 * nq; B.value.set(v.subarray(z, z + nq), l[e + 1]!); B.slope.set(s.subarray(z, z + nq), l[e + 1]!); }
  }
}

const CORNER: Record<string, string> = { tri3: 'tri3', tri6: 'tri3', tet4: 'tet4', tet10: 'tet4', hex8: 'hex8' };

/**
 * Adds the residual into R, the tangent into J, and the tangent without the slope of k into P (all in CSR slots of
 * `pat`). `rate`: dT/dt = a T - hist at the nodes (transient), used by the streamline-upwind term only.
 */
export function assembleKernel(g: Kernel, pat: Csr, T: Float64Array, t: number, rate: { a: number; hist: Float64Array } | null, R: Float64Array, J: Float64Array | null, P: Float64Array | null): KernelInfo {
  const m = g.mesh, type = m.cells.type, dim = m.dim, nn = NPC[type], nc = nCells(m), axi = !!m.axisym, p = cellOrder(m), conn = m.cells.conn;
  const slots = J || P ? elementSlots(pat, conn, nn) as Int32Array : null;
  const tab = shapeTable(type, defaultRule(type, type === 'hex8' ? 3 : 2 * p + 2)), rule = tab.rule;
  const X = new Float64Array(nn * dim), G = new Float64Array(nn * dim), x = new Float64Array(dim), u = new Float64Array(dim), gT = new Float64Array(dim), qT = new Float64Array(dim), sl = new Float64Array(dim), src = new Float64Array(2);
  const Re = new Float64Array(nn), Je = new Float64Array(nn * nn), Pe = new Float64Array(nn * nn), K = new Float64Array(dim * dim), KG = new Float64Array(nn * dim), ug = new Float64Array(nn), Lb = new Float64Array(nn), Te = new Float64Array(nn), He = new Float64Array(nn);
  const eye = new Float64Array(dim * dim); for (let i = 0; i < dim; i++) eye[dim * i + i] = 1;
  const flowOf = new Int32Array(nc).fill(-1); g.flow.forEach((f, i) => { for (let c = 0; c < nc; c++) if (f.mask[c] && g.mask[c]) flowOf[c] = i; });
  const mid = CORNER[type] as typeof type, c1 = NPC[mid], ct = shapeTable(mid, defaultRule(mid, 1)), Xc = new Float64Array(c1 * dim), Gc = new Float64Array(c1 * dim);
  const hess = g.flow.length ? Array.from({ length: rule.n }, (_, q) => refHessian(type, rule.pts.subarray(dim * q, dim * q + dim))) : [];
  const Inv = new Float64Array(dim * dim), Hp = new Float64Array(nn * dim * dim), Hx = new Float64Array(dim * dim * dim);
  const info: KernelInfo = { carried: 0, coarse: 0, off: 0 };
  const where = (c: number): string => m.entities.domains[m.cells.domain[c]!]?.id ?? `domain ${m.cells.domain[c]}`;
  const lists = g.laws.some((l) => l.k.some((L) => L.many)), B: Block = { from: -BLOCK, at: new Int32Array(lists ? BLOCK : 0), value: new Float64Array(0), slope: new Float64Array(0) };
  for (let c = 0; c < nc; c++) {
    if (!g.mask[c]) continue;
    if (lists && c >= B.from + BLOCK) evaluateBlock(g, c - c % BLOCK, T, tab.N, nn, rule.n, B);
    gatherX(m.nodes, dim, conn, c, nn, X);
    for (let a = 0; a < nn; a++) { Te[a] = T[conn[nn * c + a]!]!; He[a] = rate ? rate.hist[conn[nn * c + a]!]! : 0; }
    const T0 = g.differences ? Te[0]! : 0;
    Re.fill(0); Je.fill(0); Pe.fill(0);
    const law = g.cell[c]! >= 0 ? g.laws[g.cell[c]!]! : null, fl = flowOf[c]! >= 0 ? g.flow[flowOf[c]!]! : null, rc = fl ? g.rhoCp![c]! : 0;
    let coarse = false;
    for (let q = 0; q < rule.n; q++) {
      let w = physGrad(tab, q, X, dim, G) * rule.wts[q]!, Tq = 0, hq = 0;
      x.fill(0); gT.fill(0);
      for (let a = 0; a < nn; a++) {
        const N = tab.N[q * nn + a]!; Tq += N * Te[a]!; hq += N * He[a]!;
        for (let d = 0; d < dim; d++) { x[d]! += N * X[dim * a + d]!; gT[d]! += G[dim * a + d]! * (Te[a]! - T0); }
      }
      if (axi) w *= x[0]!;
      // conductivity tensor, its slope times grad T, and the sum of k_i' (e_i . grad T)^2
      K.fill(0); sl.fill(0);
      let bend = 0;
      if (!law) for (let i = 0; i < dim; i++) K[dim * i + i] = g.k[c]!;
      else {
        const ax = law.axes ?? eye, one = law.k.length === 1;
        let kv = 0, ks = 0;
        for (let i = 0; i < dim; i++) {
          if (i === 0 || !one) {
            const L = law.k[i]!, r = L.range, Tc = r ? Math.min(r[1], Math.max(r[0], Tq)) : Tq;
            if (r && Tc !== Tq && !info.outside && Math.abs(Tq - Tc) > 1e-9 * Math.abs(Tc)) info.outside = `${Number(Tq.toPrecision(6))} K in ${where(c)}; ${L.label} is given from ${Number(r[0].toPrecision(6))} to ${Number(r[1].toPrecision(6))} K`;
            const z = L.many ? B.at[c - B.from]! + i * rule.n + q : -1;
            kv = z < 0 ? L.value(Tc) : B.value[z]!; ks = Tc !== Tq || L.constant ? 0 : z < 0 ? L.slope(Tq) : B.slope[z]!;
            if (!(kv > 0 || (kv === 0 && L.constant)) || !Number.isFinite(kv)) { info.badT ??= Tq; info.bad ??= `${L.label} = ${kv} W/(m K) at ${Number(Tq.toPrecision(6))} K in ${where(c)}`; kv = Number.NaN; }
          }
          let eg = 0; for (let d = 0; d < dim; d++) eg += ax[dim * i + d]! * gT[d]!;
          bend += ks * eg * eg;
          for (let d = 0; d < dim; d++) { sl[d]! += ks * eg * ax[dim * i + d]!; for (let e = 0; e < dim; e++) K[dim * d + e]! += kv * ax[dim * i + d]! * ax[dim * i + e]!; }
        }
      }
      for (let d = 0; d < dim; d++) { let s = 0; for (let e = 0; e < dim; e++) s += K[dim * d + e]! * gT[e]!; qT[d] = s; }
      if (slots || fl) {
        // one value for all directions: K is k times the unit matrix
        if (!law || (!law.axes && law.k.length === 1)) { const k0 = K[0]!; for (let i = 0; i < nn * dim; i++) KG[i] = k0 * G[i]!; }
        else for (let b = 0; b < nn; b++) for (let d = 0; d < dim; d++) { let s = 0; for (let e = 0; e < dim; e++) s += K[dim * d + e]! * G[dim * b + e]!; KG[dim * b + d] = s; }
      }
      let ugT = 0, tau = 0, res = 0;
      if (fl) {
        fl.u(x, u);
        let u2 = 0; for (let d = 0; d < dim; d++) { u2 += u[d]! ** 2; ugT += u[d]! * gT[d]!; }
        for (let b = 0; b < nn; b++) { let s = 0; for (let d = 0; d < dim; d++) s += u[d]! * G[dim * b + d]!; ug[b] = s; }
        info.carried += rc * ugT * w;
        if (u2 > 0) {
          for (let a = 0; a < c1 * dim; a++) Xc[a] = X[a]!;
          physGrad(ct, 0, Xc, dim, Gc);
          let sum = 0; for (let a = 0; a < c1; a++) { let s = 0; for (let d = 0; d < dim; d++) s += u[d]! * Gc[dim * a + d]!; sum += Math.abs(s); }
          const um = Math.sqrt(u2), h = 2 * um / sum;
          let ku = 0; for (let d = 0; d < dim; d++) for (let e = 0; e < dim; e++) ku += u[d]! * K[dim * d + e]! * u[e]!;
          const inv = 2 * p * (ku / u2) / (rc * um * h);   // 1 / Peclet number of the cell
          if (inv < 1) coarse = true;
          if (inv < 1 && fl.stabilize !== false) { g.source(x, c, t, src); tau = h / (2 * p * um) * (1 - inv); if (src[1]! > 0) tau = 1 / Math.hypot(1 / tau, src[1]! / rc); }
        }
        if (tau > 0) {
          // physical second derivatives, curvature of the map included
          const Hr = hess[q];
          Lb.fill(0);
          if (Hr) {
            invert(tab.dN, q * nn * dim, X, nn, dim, Inv);
            Hx.fill(0);
            for (let b = 0; b < nn; b++) for (let d = 0; d < dim; d++) for (let i = 0; i < dim * dim; i++) Hx[dim * dim * d + i]! += X[dim * b + d]! * Hr[dim * dim * b + i]!;
            for (let b = 0; b < nn; b++) for (let j = 0; j < dim; j++) for (let k = 0; k < dim; k++) {
              let s = 0;
              for (let i = 0; i < dim; i++) for (let l = 0; l < dim; l++) { let v = Hr[dim * dim * b + dim * i + l]!; for (let d = 0; d < dim; d++) v -= G[dim * b + d]! * Hx[dim * dim * d + dim * i + l]!; s += v * Inv[dim * i + j]! * Inv[dim * l + k]!; }
              Hp[dim * dim * b + dim * j + k] = s; Lb[b]! += K[dim * j + k]! * s;
            }
          }
          if (axi) for (let b = 0; b < nn; b++) Lb[b]! += KG[dim * b]! / x[0]!;
          let div = bend; for (let b = 0; b < nn; b++) div += Lb[b]! * Te[b]!;
          res = rc * ((rate ? rate.a * Tq - hq : 0) + ugT) + src[1]! * Tq - src[0]! - div;
        }
      }
      if (!fl) {   // conduction only: the sums below without their flow terms, in the same order
        const q0 = qT[0]!, q1 = qT[1]!, q2 = dim === 3 ? qT[2]! : 0, l0 = sl[0]!, l1 = sl[1]!, l2 = dim === 3 ? sl[2]! : 0;
        for (let a = 0; a < nn; a++) {
          const g0 = G[dim * a]!, g1 = G[dim * a + 1]!, g2 = dim === 3 ? G[dim * a + 2]! : 0;
          Re[a]! += (g0 * q0 + g1 * q1 + g2 * q2) * w;
          if (!slots) continue;
          const f = g0 * l0 + g1 * l1 + g2 * l2;
          for (let b = 0; b < nn; b++) {
            const v = g0 * KG[dim * b]! + g1 * KG[dim * b + 1]! + (dim === 3 ? g2 * KG[dim * b + 2]! : 0);
            Pe[nn * a + b]! += v * w; Je[nn * a + b]! += (v + f * tab.N[q * nn + b]!) * w;
          }
        }
        continue;
      }
      for (let a = 0; a < nn; a++) {
        const N = tab.N[q * nn + a]!;
        let s = 0, f = 0; for (let d = 0; d < dim; d++) { s += G[dim * a + d]! * qT[d]!; f += G[dim * a + d]! * sl[d]!; }
        Re[a]! += (s + (fl ? N * rc * ugT + tau * ug[a]! * res : 0)) * w;
        if (slots) for (let b = 0; b < nn; b++) {
          const Nb = tab.N[q * nn + b]!;
          let v = 0; for (let d = 0; d < dim; d++) v += G[dim * a + d]! * KG[dim * b + d]!;
          if (fl) { v += N * rc * ug[b]!; if (tau > 0) v += tau * ug[a]! * (rc * ((rate ? rate.a * Nb : 0) + ug[b]!) + src[1]! * Nb - Lb[b]!); }
          Pe[nn * a + b]! += v * w; Je[nn * a + b]! += (v + f * Nb) * w;
        }
      }
    }
    if (coarse) { info.coarse++; if (fl!.stabilize === false) info.off++; }
    for (let a = 0; a < nn; a++) R[conn[nn * c + a]!]! += Re[a]!;
    if (slots) for (let i = 0, z = nn * nn * c; i < nn * nn; i++, z++) { if (J) J[slots[z]!]! += Je[i]!; if (P) P[slots[z]!]! += Pe[i]!; }
  }
  return info;
}

/** Inv[i][j] = d xi_i / d x_j at a quadrature point. */
function invert(dN: Float64Array, off: number, X: Float64Array, nn: number, dim: number, Inv: Float64Array): void {
  const A = new Float64Array(dim * dim);
  for (let a = 0; a < nn; a++) for (let r = 0; r < dim; r++) for (let c = 0; c < dim; c++) A[dim * r + c]! += X[dim * a + r]! * dN[off + dim * a + c]!;
  if (dim === 2) { const [a, b, c, d] = A as unknown as [number, number, number, number], D = a * d - b * c; Inv[0] = d / D; Inv[1] = -b / D; Inv[2] = -c / D; Inv[3] = a / D; return; }
  const [a, b, c, d, e, f, g, h, k] = A as unknown as [number, number, number, number, number, number, number, number, number];
  const D = a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  Inv.set([e * k - f * h, c * h - b * k, b * f - c * e, f * g - d * k, a * k - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v / D));
}

export interface StepSystem {
  pat: Csr; K: Float64Array; M?: Float64Array; fixed: Uint8Array;
  /** surface radiation: residual and tangent, or null */
  rad: ((T: Float64Array, t: number, R: Float64Array, J: Float64Array | null) => void) | null;
  /** heat capacity against temperature: a S(T) in place of a M T in its cells (time steps only) */
  store?: Storage;
}
export interface StepReport { iterations: number; change: number; residual: number }

/** One solve of K T + a M T + a S(T) + kernel(T) + radiation(T) = rhs on the free nodes, by Newton with step halving. */
export class KernelSolver {
  readonly g: Kernel; private S: StepSystem; private kind: 'cholesky' | 'amg-pcg';
  private map: ReturnType<typeof restrict> | null = null;
  private spd: SpdSolver | null = null; private lu: SparseLU | null = null; private a = NaN;
  readonly nonlinear: boolean; readonly unsymmetric: boolean;
  info: KernelInfo = { carried: 0, coarse: 0, off: 0 };
  constructor(g: Kernel, S: StepSystem, kind: 'cholesky' | 'amg-pcg') {
    this.g = g; this.S = S; this.kind = kind; this.unsymmetric = g.flow.length > 0;
    this.nonlinear = !!S.rad || !!S.store || g.laws.some((l) => l.k.some((k) => !k.constant));
  }
  /** rhs minus all terms at T, on every node; k that is not positive gives NaN. */
  residual(T: Float64Array, t: number, a: number, hist: Float64Array | null, rhs: Float64Array, J: Float64Array | null = null, P: Float64Array | null = null): Float64Array {
    const { pat, K, M, rad, store } = this.S, n = pat.n, r = new Float64Array(n);
    this.info = assembleKernel(this.g, pat, T, t, hist ? { a, hist } : null, r, J, P);
    if (rad) { rad(T, t, r, J); if (P) rad(T, t, new Float64Array(n), P); }
    if (store && a) store.add(T, a, r, [J, P]);
    for (let i = 0; i < n; i++) {
      let s = 0; for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) s += (K[z]! + (a && M ? a * M[z]! : 0)) * T[pat.colidx[z]!]!;
      r[i] = rhs[i]! - s - r[i]!;
    }
    for (const V of [J, P]) if (V) for (let z = 0; z < pat.nnz; z++) V[z]! += K[z]! + (a && M ? a * M[z]! : 0);
    return r;
  }
  private norm(r: Float64Array): number { let s = 0; for (let i = 0; i < r.length; i++) if (!this.S.fixed[i]) s += r[i]! ** 2; return Math.sqrt(s); }
  step(T: Float64Array, t: number, a: number, hist: Float64Array | null, rhs: Float64Array, o: { tol: number; maxIt: number; timer: StageTimer; signal?: AbortSignal; steady: boolean }): StepReport {
    const { pat, fixed } = this.S, n = pat.n, start = T.slice(), when = o.steady ? 'the stationary solve' : `the time step to t = ${Number(t.toPrecision(6))} s`;
    let change = Infinity, r0 = 0, short = false;
    const tc = this.nonlinear ? track('nonlinear', ...CHANGE_T)?.begin(o.tol) : null, trr = this.nonlinear ? track('nonlinear', ...FIRST_RESIDUAL)?.begin() : null;
    const store = a ? this.S.store : undefined, least = store ? 1e-9 : 1 / 500;   // smallest part of a Newton step; cp as T^3 can ask for very small first ones
    // cp and k as powers of T vanish at 0 K: a step that asks for less heat than is left runs there
    const cold = (): void => {
      if (!store) return;
      const least = (v: Float64Array): number => { let s = Infinity; for (let i = 0; i < n; i++) if (!fixed[i]) s = Math.min(s, v[i]!); return s; };
      if (Math.min(least(T), this.info.badT ?? Infinity, store.badT ?? Infinity) < 0.05 * least(start)) throw new Error(`heat: the temperature runs towards 0 K (${when}). Either the step is too long for this cooling: use smaller time steps, or bdf1, which does not extrapolate. Or a surface temperature changes suddenly on a coarse mesh, and the cells beside it swing below the coldest value: use a finer mesh there or a longer first step`);
    };
    const stopK = (): never => { cold(); if (store?.bad && !this.info.bad) throw new Error(`heat: the heat capacity must be positive: ${store.bad} (${when}). Check the expression and the temperatures it is used at`); throw new Error(`heat: the conductivity must be positive: ${this.info.bad ?? 'a value is not finite'} (${when}). Check the expression and the temperatures it is used at`); };
    for (let it = 1; it <= o.maxIt; it++) {
      if (o.signal?.aborted) throw new Error('run cancelled');
      const reuse = !this.nonlinear && this.a === a;
      const J = reuse ? null : new Float64Array(pat.nnz), P = this.unsymmetric || reuse ? null : new Float64Array(pat.nnz);
      const r = o.timer.time('assemble', () => this.residual(T, t, a, hist, rhs, J, P)), rn = this.norm(r);
      if (!Number.isFinite(rn)) stopK();
      if (it === 1) r0 = rn;
      this.map ??= restrict(pat, new Float64Array(pat.nnz), Uint8Array.from(fixed, (f) => (f ? 0 : 1)));
      const R = this.map, b = new Float64Array(R.pat.n);
      for (let i = 0; i < R.pat.n; i++) b[i] = r[R.inv[i]!]!;
      const pick = (V: Float64Array): Float64Array => Float64Array.from(R.src, (s) => V[s]!);
      let d: Float64Array;
      if (this.unsymmetric) {
        if (J) { this.lu ??= new SparseLU(R.pat); const v = pick(J); o.timer.time('factor', () => this.lu!.factor(v)); this.a = a; }
        d = o.timer.time('solve', () => this.lu!.solve(b));
      } else {
        this.spd ??= new SpdSolver(R.pat, this.kind);
        const vP = pick(P!), vJ = pick(J!), M = this.spd;
        try { o.timer.time('factor', () => M.factor(vP)); } catch (e) { cold(); throw e; }
        // the first iteration of a stationary solve starts far away: fixed conductivity, no slope
        if (o.steady && it === 1) d = o.timer.time('solve', () => M.solve(b));
        else { const tl = track('linear', 'GMRES', RESIDUAL)?.begin(1e-10), lin = o.timer.time('solve', () => gmres(
          (v, out) => { for (let i = 0; i < R.pat.n; i++) { let s = 0; for (let z = R.pat.rowptr[i]!; z < R.pat.rowptr[i + 1]!; z++) s += vJ[z]! * v[R.pat.colidx[z]!]!; out[i] = s; } },
          (v, out) => { out.set(M.solve(v)); }, b, { tol: 1e-10, restart: 40, maxIter: 120, onIter: tl ? (_, e) => tl.push(e) : null })); tl?.end(lin.converged); d = lin.x; }
      }
      if (!this.nonlinear) { for (let i = 0; i < R.pat.n; i++) { T[R.inv[i]!]! += d[i]!; if (!Number.isFinite(d[i]!)) throw new Error('heat: the solve with flow gave a value that is not finite'); } return { iterations: 1, change: 0, residual: 0 }; }
      let dm = 0, tm = 0; for (let i = 0; i < R.pat.n; i++) { dm = Math.max(dm, Math.abs(d[i]!)); tm = Math.max(tm, Math.abs(T[R.inv[i]!]!)); }
      let floor = 0;
      if (store) {
        // where conduction is faster than storing by many powers of ten, the solve above hardly sees a uniform change:
        // correct it from the sum of all equations. Below `floor` the residual is round-off of the conduction
        const vJ = J!, dN = new Float64Array(n); for (let i = 0; i < R.pat.n; i++) dN[R.inv[i]!] = d[i]!;
        let left = 0, all = 0, g2 = 0;
        for (let i = 0; i < n; i++) if (!fixed[i]) {
          let s = 0, g = 0, one = 0; for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const c = pat.colidx[z]!; if (!fixed[c]) { s += vJ[z]! * (dN[c]! - dN[i]!); one += vJ[z]!; } g += Math.abs(vJ[z]! * T[c]!); }
          left += r[i]! - s - one * dN[i]!; all += one; g2 += g * g;
        }
        if (all > 0) { const shift = left / all; for (let i = 0; i < d.length; i++) d[i]! += shift; }
        dm = 0; for (const v of d) dm = Math.max(dm, Math.abs(v)); floor = 1e-15 * Math.sqrt(g2);
      }
      // halve the step until the residual falls; a change at round-off level is taken as it is
      const base = T.slice(); let lam = 1, rl = NaN;
      for (; ; lam /= 2) {
        for (let i = 0; i < R.pat.n; i++) T[R.inv[i]!] = base[R.inv[i]!]! + lam * d[i]!;
        rl = this.norm(o.timer.time('assemble', () => this.residual(T, t, a, hist, rhs)));
        if (Number.isFinite(rl) && (rl <= (1 - 1e-4 * lam) * rn || rl <= floor || dm <= 1e-7 * tm || (o.steady && it === 1) || lam < least)) break;
        if (lam < least) stopK();
      }
      const earlier = change; change = lam * dm; short = lam < 1;
      tc?.push(change / Math.max(tm, 1e-300)); trr?.push(rl / Math.max(r0, 1e-300));
      if (!short && (change <= o.tol * Math.max(tm, 1e-300) || (rl <= floor && change >= 0.1 * earlier && change <= 1e-6 * tm))) {
        if (this.info.outside) throw new Error(`heat: the temperature leaves the range of the conductivity (${when}): ${this.info.outside}. Change the load, or state k as an expression that holds there`);
        if (store?.outside) throw new Error(`heat: the temperature leaves the range of the heat capacity (${when}): ${store.outside}. Change the load, or state cp as an expression that holds there`);
        tc?.end(true); trr?.end(true);
        return { iterations: it, change, residual: rl <= floor ? 0 : rl / Math.max(r0, 1e-300) };   // floor: 0 without a stored-heat law
      }
    }
    T.set(start); tc?.end(false); trr?.end(false);
    throw new Error(`heat: ${when} did not converge in ${o.maxIt} iterations (last change ${change.toExponential(2)} K${short ? ', with shortened steps' : ''}${this.info.outside ? `; temperature outside the range of k: ${this.info.outside}` : ''}${store?.outside ? `; temperature outside the range of cp: ${store.outside}` : ''}). No result is given. ${o.steady ? 'Lower the load, or approach the state with a time study' : 'Use smaller time steps'}`);
  }
}

// ------------------------------------------------------------------------------------------------- flow and boundaries

const SIDES: Record<string, number[][]> = { tri3: [[0, 1], [1, 2], [2, 0]], tri6: [[0, 1], [1, 2], [2, 0]], tet4: [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]], tet10: [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]], hex8: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] };
const keyOf = (v: number[]): string => v.slice().sort((a, b) => a - b).join(',');

export interface FlowSides { /** facet index -> cell of the flow that touches it */ cellOf(f: number): number; /** sides of the heat domain where the flow enters or leaves: corner key and its share of the largest velocity */ through: Array<{ key: string; un: number; cell: number }> }

/** Outward unit normal (times the length element) at quadrature point q of facet f; `inside`: a point of the cell. */
function normalAt(m: Mesh, X: Float64Array, dN: Float64Array, off: number, nn: number, inside: ArrayLike<number>, x: ArrayLike<number>, out: Float64Array): void {
  if (m.dim === 2) { let tx = 0, ty = 0; for (let a = 0; a < nn; a++) { tx += dN[off + a]! * X[2 * a]!; ty += dN[off + a]! * X[2 * a + 1]!; } out[0] = ty; out[1] = -tx; }
  else {
    const s = [0, 0, 0], t = [0, 0, 0]; for (let a = 0; a < nn; a++) for (let d = 0; d < 3; d++) { s[d]! += dN[off + 2 * a]! * X[3 * a + d]!; t[d]! += dN[off + 2 * a + 1]! * X[3 * a + d]!; }
    out[0] = s[1]! * t[2]! - s[2]! * t[1]!; out[1] = s[2]! * t[0]! - s[0]! * t[2]!; out[2] = s[0]! * t[1]! - s[1]! * t[0]!;
  }
  let l = 0, o = 0; for (let d = 0; d < m.dim; d++) { l += out[d]! ** 2; o += out[d]! * (x[d]! - inside[d]!); }
  l = Math.sqrt(l) * (o < 0 ? -1 : 1); for (let d = 0; d < m.dim; d++) out[d]! /= l;
}

/** Sides of the flow, and a stop when the velocity creates or destroys mass. */
export function checkFlow(g: Kernel): FlowSides {
  const m = g.mesh, dim = m.dim, nn = NPC[m.cells.type], nc = nCells(m), conn = m.cells.conn, sides = SIDES[m.cells.type]!, axi = !!m.axisym;
  const fl = new Int32Array(nc).fill(-1); g.flow.forEach((f, i) => { for (let c = 0; c < nc; c++) if (f.mask[c] && g.mask[c]) fl[c] = i; });
  const seen = new Map<string, { cells: number[]; v: number[] }>();
  for (let c = 0; c < nc; c++) if (g.mask[c]) for (const s of sides) {
    const v = s.map((i) => conn[nn * c + i]!), k = keyOf(v), h = seen.get(k); if (h) h.cells.push(c); else seen.set(k, { cells: [c], v });
  }
  const u = new Float64Array(dim), x = new Float64Array(dim), X = new Float64Array(nn * dim), G = new Float64Array(nn * dim);
  // weak divergence of rho cp u at the nodes: int rho cp u . grad N_a minus the flux through the outer sides
  const div = new Float64Array(nNodes(m)), tab = shapeTable(m.cells.type, defaultRule(m.cells.type, m.cells.type === 'hex8' ? 3 : 2 * cellOrder(m) + 1));
  let top = 0, vol = 0;
  for (let c = 0; c < nc; c++) if (fl[c]! >= 0) {
    gatherX(m.nodes, dim, conn, c, nn, X);
    for (let q = 0; q < tab.rule.n; q++) {
      let w = physGrad(tab, q, X, dim, G) * tab.rule.wts[q]!; x.fill(0);
      for (let a = 0; a < nn; a++) for (let d = 0; d < dim; d++) x[d]! += tab.N[q * nn + a]! * X[dim * a + d]!;
      vol += w; if (axi) w *= x[0]!;
      g.flow[fl[c]!]!.u(x, u);
      let s = 0; for (let d = 0; d < dim; d++) s += u[d]! ** 2;
      if (!Number.isFinite(s)) throw new Error('heat: the velocity of the flow is not finite everywhere');
      top = Math.max(top, g.rhoCp![c]! * Math.sqrt(s));
      for (let a = 0; a < nn; a++) { let f = 0; for (let d = 0; d < dim; d++) f += u[d]! * G[dim * a + d]!; div[conn[nn * c + a]!]! += g.rhoCp![c]! * f * w; }
    }
  }
  const through: FlowSides['through'] = [], ftype = m.facets.type, ft = facetTable(m, 2 * cellOrder(m) + 1), nf = NPC[ftype], cx = new Float64Array(dim), nv = new Float64Array(dim), Xf = new Float64Array(nf * dim);
  // nodes of a side with its midside nodes, in the order of the facet type
  const E: Record<string, number> = m.cells.type === 'tri6' ? { '0,1': 3, '1,2': 4, '0,2': 5 } : m.cells.type === 'tet10' ? { '0,1': 4, '1,2': 5, '0,2': 6, '0,3': 7, '1,3': 8, '2,3': 9 } : {};
  let maxR = 0; if (axi) for (let i = 0; i < m.nodes.length; i += 2) maxR = Math.max(maxR, m.nodes[i]!);
  for (const [k, s] of seen) {
    if (s.cells.length !== 1 || fl[s.cells[0]!]! < 0) continue;
    const c = s.cells[0]!, loc = sides.find((q) => keyOf(q.map((i) => conn[nn * c + i]!)) === k)!, all = [...loc];
    if (nf > loc.length) for (let i = 0; i < (loc.length === 2 ? 1 : 3); i++) { const a = loc[i]!, b = loc[(i + 1) % loc.length]!; all.push(E[a < b ? `${a},${b}` : `${b},${a}`]!); }
    cx.fill(0); const c1 = NPC[CORNER[m.cells.type] as typeof ftype]; for (let a = 0; a < c1; a++) for (let d = 0; d < dim; d++) cx[d]! += m.nodes[dim * conn[nn * c + a]! + d]! / c1;
    all.forEach((i, a) => { for (let d = 0; d < dim; d++) Xf[dim * a + d] = m.nodes[dim * conn[nn * c + i]! + d]!; });
    let flux = 0, area = 0;
    for (let q = 0; q < ft.rule.n; q++) {
      x.fill(0); for (let a = 0; a < nf; a++) for (let d = 0; d < dim; d++) x[d]! += ft.N[q * nf + a]! * Xf[dim * a + d]!;
      normalAt(m, Xf, ft.dN, q * nf * (dim - 1), nf, cx, x, nv);
      const w = lengthAt(m, Xf, ft.dN, q * nf * (dim - 1), nf) * ft.rule.wts[q]! * (axi ? x[0]! : 1);
      g.flow[fl[c]!]!.u(x, u); let un = 0; for (let d = 0; d < dim; d++) un += u[d]! * nv[d]!;
      un *= g.rhoCp![c]!; flux += un * w; area += w;
      all.forEach((i, a) => { div[conn[nn * c + i]!]! -= ft.N[q * nf + a]! * un * w; });
    }
    if (top > 0 && area > 0 && Math.abs(flux / area) > 1e-3 * top) through.push({ key: k, un: flux / area / top, cell: c });
  }
  let gen = 0; for (const d of div) gen += Math.abs(d);
  const scale = top * vol ** (1 - 1 / dim) * (axi ? maxR : 1);
  if (top > 0 && gen > 0.01 * scale) throw new Error(`heat: the stated velocity does not conserve mass: inside the flow, or where it meets another domain, it creates or destroys ${(100 * gen / scale).toPrecision(2)} % of the flow. State a velocity without divergence that runs along solid walls`);
  const cellAt = new Map<string, number>(); for (const [k, s] of seen) { const c = s.cells.find((q) => fl[q]! >= 0); if (c !== undefined) cellAt.set(k, c); }
  return { through, cellOf: (f) => cellAt.get(facetKey(m, f)) ?? -1 };
}
const corners = (type: string): number => (type === 'line2' || type === 'line3' ? 2 : type === 'quad4' ? 4 : 3);
export const facetKey = (m: Mesh, f: number): string => { const k = NPC[m.facets.type]; return keyOf(Array.from({ length: corners(m.facets.type) }, (_, a) => m.facets.conn[k * f + a]!)); };
function lengthAt(m: Mesh, X: Float64Array, dN: Float64Array, off: number, nn: number): number {
  if (m.dim === 2) { let tx = 0, ty = 0; for (let a = 0; a < nn; a++) { tx += dN[off + a]! * X[2 * a]!; ty += dN[off + a]! * X[2 * a + 1]!; } return Math.hypot(tx, ty); }
  const s = [0, 0, 0], t = [0, 0, 0]; for (let a = 0; a < nn; a++) for (let d = 0; d < 3; d++) { s[d]! += dN[off + 2 * a]! * X[3 * a + d]!; t[d]! += dN[off + 2 * a + 1]! * X[3 * a + d]!; }
  return Math.hypot(s[1]! * t[2]! - s[2]! * t[1]!, s[2]! * t[0]! - s[0]! * t[2]!, s[0]! * t[1]! - s[1]! * t[0]!);
}

/** Inlet terms on facets: h N_a N_b into Kval and h T_in N_a into F with h = rho cp |u . n|. */
export function assembleInlet(g: Kernel, pat: Csr, S: FlowSides, facets: readonly number[], o: { Kval?: Float64Array; F?: Float64Array; Tin?: (x: Float64Array) => number }, name: string): void {
  const m = g.mesh, dim = m.dim, nf = NPC[m.facets.type], ft = facetTable(m, 2 * cellOrder(m) + 2), nn = NPC[m.cells.type], c1 = NPC[CORNER[m.cells.type] as typeof m.cells.type];
  const X = new Float64Array(nf * dim), x = new Float64Array(dim), u = new Float64Array(dim), nv = new Float64Array(dim), cx = new Float64Array(dim), slots = o.Kval ? facetSlots(m, pat, facets) : null;
  const byCell = (c: number): HeatFlow => g.flow.find((f) => f.mask[c])!;
  facets.forEach((f, i) => {
    const c = S.cellOf(f); if (c < 0) throw new Error(`heat: the inlet '${name}' does not touch a domain with flow`);
    gatherX(m.nodes, dim, m.facets.conn, f, nf, X);
    cx.fill(0); for (let a = 0; a < c1; a++) for (let d = 0; d < dim; d++) cx[d]! += m.nodes[dim * m.cells.conn[nn * c + a]! + d]! / c1;
    for (let q = 0; q < ft.rule.n; q++) {
      x.fill(0); for (let a = 0; a < nf; a++) for (let d = 0; d < dim; d++) x[d]! += ft.N[q * nf + a]! * X[dim * a + d]!;
      normalAt(m, X, ft.dN, q * nf * (dim - 1), nf, cx, x, nv); byCell(c).u(x, u);
      let un = 0; for (let d = 0; d < dim; d++) un += u[d]! * nv[d]!;
      const w = lengthAt(m, X, ft.dN, q * nf * (dim - 1), nf) * ft.rule.wts[q]! * (m.axisym ? x[0]! : 1), h = g.rhoCp![c]! * Math.max(0, -un);
      if (un > 1e-9 * Math.hypot(...u)) throw new Error(`heat: the flow leaves through the inlet '${name}'. The inlet condition belongs to boundaries where the flow enters; an outlet needs no condition`);
      for (let a = 0; a < nf; a++) {
        const Na = ft.N[q * nf + a]!;
        if (o.F) o.F[m.facets.conn[nf * f + a]!]! += h * o.Tin!(x) * Na * w;
        if (slots) for (let b = 0; b < nf; b++) o.Kval![slots[nf * nf * i + nf * a + b]!]! += h * Na * ft.N[q * nf + b]! * w;
      }
    }
  });
}
