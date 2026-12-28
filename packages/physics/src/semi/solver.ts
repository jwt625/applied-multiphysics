// Ported from eo-modulator-atlas/engine/src/semi/solver.mjs at 5ce99b3 (GPL-3.0-or-later). Changes: TypeScript; core linear algebra; fluxes and recombination written with expm1 of quasi-Fermi differences; contact currents by a weighted sum over all edges; capacitance from the linear response; gates; field mobility from the problem.
// SPDX-License-Identifier: GPL-3.0-or-later
// Steady drift-diffusion on the box-method device (device.ts): coupled Newton in (psi, phi_n, phi_p), GMRES with a
// Cholesky block preconditioner, Gummel warm start and fallback, bias ramp from equilibrium. Scaled rows:
//   F_psi_i = (K psi)_i - lambda^2 A_i (p - n + C)_i
//   F_n_i   = sum_j g_n [B(-D) n_i - B(D) n_j] + A_i kappa U_i,  D = psi_j - psi_i   (electrons leaving node i)
//   F_p_i   = sum_j g_p [B(D) p_i - B(-D) p_j] + A_i kappa U_i                       (holes leaving node i)
// Scharfetter and Gummel, IEEE Trans. Electron Devices 16, 64 (1969), box method on triangles.

import { bernoulli, gmres, ScaledSpdBlock } from '@amp/core/la/gmres-real';
import { RESIDUAL, recorder, track, UPDATE_VT, type Track } from '../common/convergence.ts';
import { MU_REF, type Device } from './device.ts';
import { FixedLU } from './lu.ts';
import { FRESH } from '@amp/spec/fresh';

const EXP_LIMIT = 500;
/** Largest quasi-Fermi update per node and Newton step, V_t. */
const PHI_STEP_CAP = 30;
/** Largest potential update per Newton step, V_t; larger steps are shortened as a whole. */
const PSI_STEP_CAP = 10;
/** A density falls at most by this factor per Newton step. */
const MIN_FACTOR = 1e-4;
/** GMRES iterations above which the next Newton iteration factorises again. */
const REFACTOR_GMRES = 6;
/** Factors are reused only after a step below this size, V_t. */
const REUSE_STEP_VT = 1;
const START = 'Start values', RAMP = ['Voltage step', 'size of the step', 'V'] as const;
const GUMMEL_MAX = 12, GUMMEL_TOL = 1e-3, GUMMEL_SLOW = 0.3;
/** Field-dependent mobility: its factors must change by less than this in the last iteration. */
const MOBILITY_TOL = 1e-5;
/** Bias steps up to this many V_t try Newton without a Gummel warm start. */
const SMALL_STEP_VT = 4;
const QUAD_STOP_VT = 1e-5;
const UPDATE_TOL = 1e-8, RESIDUAL_TOL = 1e-6, MAX_NEWTON = 40, FAST_NEWTON = 12;
/** Largest bias step (V): reverse or neutral, and rising forward bias. */
const MAX_STEP = 1, FORWARD_STEP = 0.1, MIN_STEP = 1e-3;
/** The ramp stops when the last CREEP_WINDOW steps made less than CREEP_PACE volts each and, at that pace, more than CREEP_LEFT steps are still to come. */
const CREEP_WINDOW = 30, CREEP_LEFT = 300, CREEP_PACE = 0.2;

export interface Terminal {
  id: string; V: number;
  /** current into the device (A/m, or A in axisymmetry); contacts only */
  I?: number;
  /** the same from minority residuals and recombination; absent where that way does not apply */
  Icheck?: number;
}
type State = { psi: Float64Array; phin: Float64Array; phip: Float64Array; bias: Float64Array; gN: Float64Array; gP: Float64Array };
type NewtonResult = { converged: boolean; iterations: number; residual: number };

const f64 = (n: number) => new Float64Array(n);
const clamp = (x: number, c: number) => (x > c ? c : x < -c ? -c : x);
const nodesOf = (idx: Int32Array, n: number) => { const o = new Int32Array(n); idx.forEach((k, i) => { if (k >= 0) o[k] = i; }); return o; };

export class DriftDiffusion {
  readonly dev: Device;
  readonly nPsi: number; readonly nCar: number;
  psi: Float64Array; phin: Float64Array; phip: Float64Array; n: Float64Array; p: Float64Array;
  /** volts per terminal */
  bias: Float64Array;
  stats = { newton: 0, gmres: 0, gummel: 0, factor: 0, steps: 0, gmresFailures: 0 };
  onStep: (bias: Float64Array) => void = () => {};
  private carFree: Uint8Array; private psiIdx: Int32Array; private carIdx: Int32Array; private psiNodes: Int32Array; private carNodes: Int32Array;
  private bi: Float64Array;
  private Fs: Float64Array; private Fn: Float64Array; private Fp: Float64Array;
  private J: { ss: Float64Array; sn: Float64Array; sp: Float64Array; ns: Float64Array; nn: Float64Array; np: Float64Array; ps: Float64Array; pp: Float64Array; pn: Float64Array };
  private gN: Float64Array; private gP: Float64Array; private facN: Float64Array; private facP: Float64Array;
  private S: ScaledSpdBlock; private Hn: ScaledSpdBlock; private Hp: ScaledSpdBlock;
  private u: Float64Array; private v: Float64Array; private hbuf: Float64Array;
  /** the carrier block is held by the plain LU instead of its symmetric form */
  private wide = { n: false, p: false }; private lu: { n?: FixedLU; p?: FixedLU } = {};
  private haveFactors = false; private work: Record<string, unknown> = {};

  constructor(dev: Device) {
    this.dev = dev;
    const N = dev.nN, nnz = dev.pat.nnz, E = dev.edges.n;
    const psiFree = Uint8Array.from(dev.active, (a, i) => (a && dev.termOf[i]! < 0 ? 1 : 0));
    this.carFree = Uint8Array.from(dev.isSemi, (a, i) => (a && dev.termOf[i]! < 0 ? 1 : 0));
    this.psiIdx = new Int32Array(N).fill(-1); this.carIdx = new Int32Array(N).fill(-1);
    let a = 0, b = 0;
    for (let i = 0; i < N; i++) { if (psiFree[i]) this.psiIdx[i] = a++; if (this.carFree[i]) this.carIdx[i] = b++; }
    this.nPsi = a; this.nCar = b;
    if (!b) throw new Error('semiconductor: every node of the semiconductor lies on a contact; use a finer mesh');
    this.psiNodes = nodesOf(this.psiIdx, a); this.carNodes = nodesOf(this.carIdx, b);
    this.psi = f64(N); this.phin = f64(N); this.phip = f64(N); this.n = f64(N); this.p = f64(N);
    this.bias = f64(dev.termNodes.length); this.bi = f64(N);
    dev.termNodes.forEach((nodes, k) => {
      if (k >= dev.nContacts) { for (const i of nodes) this.bi[i] = -dev.gateShift[k - dev.nContacts]!; return; }
      let s = 0, w = 0;
      for (const i of nodes) if (dev.isSemi[i]) { this.bi[i] = Math.asinh(dev.Chat[i]! / (2 * dev.scale.niHat)); s += dev.cvArea[i]! * this.bi[i]!; w += dev.cvArea[i]!; }
      for (const i of nodes) if (!dev.isSemi[i]) this.bi[i] = s / w;
    });
    this.Fs = f64(N); this.Fn = f64(N); this.Fp = f64(N);
    this.J = { ss: f64(nnz), sn: f64(N), sp: f64(N), ns: f64(nnz), nn: f64(nnz), np: f64(N), ps: f64(nnz), pp: f64(nnz), pn: f64(N) };
    this.gN = f64(E); this.gP = f64(E); this.facN = f64(E).fill(1); this.facP = f64(E).fill(1);
    this.edgeMobility();
    this.S = new ScaledSpdBlock(dev.pat, psiFree); this.Hn = new ScaledSpdBlock(dev.pat, this.carFree); this.Hp = new ScaledSpdBlock(dev.pat, this.carFree, { sym: this.Hn.chol.sym });
    this.u = f64(N); this.v = f64(N); this.hbuf = f64(nnz);
  }

  get dof(): number { return this.nPsi + 2 * this.nCar; }

  // ------------------------------------------------------------------------------------------------------- state

  setBias(b: ArrayLike<number>): void {
    const { dev } = this;
    dev.termNodes.forEach((nodes, k) => {
      this.bias[k] = b[k]!;
      const vb = b[k]! / dev.scale.Vt;
      for (const i of nodes) { this.psi[i] = this.bi[i]! + vb; if (dev.isSemi[i]) { this.phin[i] = vb; this.phip[i] = vb; } }
    });
    this.carriers();
  }
  private carriers(): void {
    const { dev, psi, phin, phip } = this, ni = dev.scale.niHat;
    for (let i = 0; i < dev.nN; i++) {
      if (!dev.isSemi[i]) continue;
      let en = psi[i]! - phin[i]!, ep = phip[i]! - psi[i]!;
      if (en < -EXP_LIMIT) { en = -EXP_LIMIT; phin[i] = psi[i]! + EXP_LIMIT; }
      if (ep < -EXP_LIMIT) { ep = -EXP_LIMIT; phip[i] = psi[i]! - EXP_LIMIT; }
      if (!(en <= EXP_LIMIT && ep <= EXP_LIMIT)) throw new Error('semiconductor: carrier density out of range');
      this.n[i] = ni * Math.exp(en); this.p[i] = ni * Math.exp(ep);
    }
  }
  snapshot(): State { const c = (a: Float64Array) => a.slice(); return { psi: c(this.psi), phin: c(this.phin), phip: c(this.phip), bias: c(this.bias), gN: c(this.gN), gP: c(this.gP) }; }
  restore(s: State): void { for (const k of ['psi', 'phin', 'phip', 'bias', 'gN', 'gP'] as const) this[k].set(s[k]); this.carriers(); }

  private edgeMobility(): void {
    const { dev } = this, E = dev.edges;
    for (let e = 0; e < E.n; e++) {
      const i = E.i[e]!, j = E.j[e]!, w = E.w[e]! / (2 * MU_REF);
      this.gN[e] = w * (dev.muN[i]! + dev.muN[j]!) * this.facN[e]!;
      this.gP[e] = w * (dev.muP[i]! + dev.muP[j]!) * this.facP[e]!;
    }
  }
  /**
   * Field factors of the mobility from the driving force of each carrier, the size of the gradient of its quasi-Fermi level per
   * triangle (the field along one edge alone would be too small on edges oblique to the current). Below the intrinsic density,
   * where the level carries almost no current and is not well determined, the electric field takes over. Returns the largest change.
   */
  private fieldMobility(): number {
    const { dev } = this, law = dev.fieldLaw, c = dev.cells, E = dev.edges;
    if (!law || !c) return 0;
    const nT = c.tri.length / 3, ni = dev.scale.niHat;
    const size = (f: Float64Array, t: number) => {
      let x = 0, y = 0;
      for (let a = 0; a < 3; a++) { const v = f[c.tri[3 * t + a]!]!; x += v * c.grad[6 * t + 2 * a]!; y += v * c.grad[6 * t + 2 * a + 1]!; }
      return Math.hypot(x, y) * dev.scale.Vt;
    };
    const drive = ([[this.phin, this.n], [this.phip, this.p]] as const).map(([f, d]) => Float64Array.from({ length: nT }, (_, t) => {
      const m = (d[c.tri[3 * t]!]! + d[c.tri[3 * t + 1]!]! + d[c.tri[3 * t + 2]!]!) / 3, w = m / (m + ni);
      return w * size(f, t) + (1 - w) * size(this.psi, t);
    })) as [Float64Array, Float64Array];
    const at = (d: Float64Array, e: number) => c.weight[2 * e]! * d[c.ofEdge[2 * e]!]! + (c.ofEdge[2 * e + 1]! < 0 ? 0 : c.weight[2 * e + 1]! * d[c.ofEdge[2 * e + 1]!]!);
    let change = 0;
    for (let e = 0; e < E.n; e++) {
      const i = E.i[e]!, j = E.j[e]!;
      const a = law.n((dev.muN[i]! + dev.muN[j]!) / 2, at(drive[0], e)), b = law.p((dev.muP[i]! + dev.muP[j]!) / 2, at(drive[1], e));
      change = Math.max(change, Math.abs(a - this.facN[e]!), Math.abs(b - this.facP[e]!));
      this.facN[e] = a; this.facP[e] = b;
    }
    this.edgeMobility();
    return change;
  }

  // ---------------------------------------------------------------------------------------------------- assembly

  /** Electrons and holes leaving node i towards j along edge e (scaled particle flux). */
  private flux(e: number, Bp: number, D: number): [number, number] {
    const { edges: E } = this.dev, i = E.i[e]!, j = E.j[e]!, Bm = Bp + D;
    const dn = this.phin[j]! - this.phin[i]!, dp = this.phip[j]! - this.phip[i]!;
    return [
      this.gN[e]! * (Math.abs(dn) < 1 ? Bp * this.n[j]! * Math.expm1(dn) : Bm * this.n[i]! - Bp * this.n[j]!),
      this.gP[e]! * (Math.abs(dp) < 1 ? -Bp * this.p[i]! * Math.expm1(dp) : Bp * this.p[i]! - Bm * this.p[j]!),
    ];
  }
  /** Scaled recombination and its derivatives with respect to n and p at node i. */
  private srh(i: number): [number, number, number] {
    const r = this.dev.srh!, n = this.n[i]!, p = this.p[i]!, ni = this.dev.scale.niHat;
    const den = r.tauP * (n + r.n1) + r.tauN * (p + r.p1), d = this.phip[i]! - this.phin[i]!;
    const num = Math.abs(d) < 1 ? ni * ni * Math.expm1(d) : n * p - ni * ni;
    return [num / den, (p - num / den * r.tauP) / den, (n - num / den * r.tauN) / den];
  }

  private assemblePoisson(jac: boolean): void {
    const { dev, J } = this, { pat, K, scale } = dev;
    if (jac) J.ss.set(K);
    for (let i = 0; i < dev.nN; i++) {
      let s = 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) s += K[z]! * this.psi[pat.colidx[z]!]!;
      if (dev.isSemi[i]) {
        const A = scale.lambda2 * dev.cvArea[i]!;
        s -= A * (this.p[i]! - this.n[i]! + dev.Chat[i]!);
        if (jac) { J.ss[dev.diag[i]!]! += A * (this.n[i]! + this.p[i]!); J.sn[i] = -A * this.n[i]!; J.sp[i] = -A * this.p[i]!; }
      }
      this.Fs[i] = s;
    }
  }
  private assemble(jac: boolean): void {
    this.assemblePoisson(jac);
    const { dev, J, Fn, Fp } = this, E = dev.edges, d = dev.diag;
    Fn.fill(0); Fp.fill(0);
    if (jac) for (const k of ['ns', 'nn', 'np', 'ps', 'pp', 'pn'] as const) J[k].fill(0);
    const add = (M: Float64Array, i: number, j: number, e: number, a: number, b: number) => { M[d[i]!]! += a; M[E.sij[e]!]! += b; M[E.sji[e]!]! -= a; M[d[j]!]! -= b; };
    for (let e = 0; e < E.n; e++) {
      const i = E.i[e]!, j = E.j[e]!, D = this.psi[j]! - this.psi[i]!;
      const [Bp, dB] = bernoulli(D) as [number, number], Bm = Bp + D;
      const [fn, fp] = this.flux(e, Bp, D);
      Fn[i]! += fn; Fn[j]! -= fn; Fp[i]! += fp; Fp[j]! -= fp;
      if (!jac) continue;
      const g = this.gN[e]!, h = this.gP[e]!, ni = this.n[i]!, nj = this.n[j]!, pi = this.p[i]!, pj = this.p[j]!;
      // derivative with respect to D at fixed densities, then at fixed quasi-Fermi levels
      const an = g * ((dB + 1) * ni - dB * nj), ap = h * (dB * pi - (dB + 1) * pj);
      add(J.ns, i, j, e, -an + g * Bm * ni, an - g * Bp * nj);
      add(J.nn, i, j, e, -g * Bm * ni, g * Bp * nj);
      add(J.ps, i, j, e, -ap - h * Bp * pi, ap + h * Bm * pj);
      add(J.pp, i, j, e, h * Bp * pi, -h * Bm * pj);
    }
    if (dev.srh) for (let i = 0; i < dev.nN; i++) {
      if (!dev.isSemi[i]) continue;
      const A = dev.cvArea[i]! * dev.scale.kappa, [U, Un, Up] = this.srh(i);
      Fn[i]! += A * U; Fp[i]! += A * U;
      if (!jac) continue;
      const a = -A * Un * this.n[i]!, b = A * Up * this.p[i]!, z = d[i]!;
      J.nn[z]! += a; J.np[i]! += b; J.ns[z]! -= a + b;
      J.pn[i]! += a; J.pp[z]! += b; J.ps[z]! -= a + b;
    }
  }

  // --------------------------------------------------------------------------------------------- linear algebra

  /**
   * Factorise one carrier block, made symmetric by exp(-phi_n) (electrons) or exp(phi_p) (holes). Beyond a span of
   * 2 EXP_LIMIT V_t (26 V at 300 K) these factors no longer fit, and the block is factorised as it is.
   */
  private factorCarrier(c: 'n' | 'p'): void {
    const { dev } = this, sgn = c === 'n' ? -1 : 1, phi = c === 'n' ? this.phin : this.phip, w = c === 'n' ? this.u : this.v, A = c === 'n' ? this.J.nn : this.J.pp;
    let lo = Infinity, hi = -Infinity;
    for (const i of this.carNodes) { lo = Math.min(lo, phi[i]!); hi = Math.max(hi, phi[i]!); }
    this.wide[c] = hi - lo > 2 * EXP_LIMIT;
    if (this.wide[c]) return this.factorPlain(c, A, sgn);
    for (let i = 0; i < dev.nN; i++) w[i] = Math.exp(clamp(sgn * (phi[i]! - (lo + hi) / 2), EXP_LIMIT));
    const E = dev.edges, H = this.hbuf.fill(0);
    for (const i of this.carNodes) H[dev.diag[i]!] = sgn * w[i]! * A[dev.diag[i]!]!;
    for (let e = 0; e < E.n; e++) H[E.sij[e]!] = H[E.sji[e]!] = sgn / 2 * (w[E.i[e]!]! * A[E.sij[e]!]! + w[E.j[e]!]! * A[E.sji[e]!]!);
    const M = c === 'n' ? this.Hn : this.Hp;
    try { M.factor(H); } catch {
      // carriers cut off from every contact by a depleted region: the block is singular to rounding. Only a preconditioner, so a small shift is allowed
      for (const i of this.carNodes) H[dev.diag[i]!]! *= 1 + 1e-10;
      M.factor(H);
    }
  }
  private factorPlain(c: 'n' | 'p', A: Float64Array, sgn: number): void {
    const { sub, chol } = this.Hn, lu = this.lu[c] ??= new FixedLU(sub.pat, chol.sym.perm), val = Float64Array.from(sub.src, (z) => sgn * A[z]!);
    if (lu.factor(val)) return;
    // cut off from the contacts, as above
    for (let i = 0; i < sub.nf; i++) for (let z = sub.pat.rowptr[i]!; z < sub.pat.rowptr[i + 1]!; z++) if (sub.pat.colidx[z] === i) val[z]! *= 1 + 1e-10;
    if (!lu.factor(val)) throw new Error('semiconductor: a carrier block could not be factorised');
  }
  /** Solve sgn * (carrier block) x = b with the present factors; b is overwritten. */
  private solveCarrier(c: 'n' | 'p', b: Float64Array, x: Float64Array): void {
    if (this.wide[c]) return this.lu[c]!.solve(b, x);
    const w = c === 'n' ? this.u : this.v;
    for (let k = 0; k < b.length; k++) b[k]! *= w[this.carNodes[k]!]!;
    (c === 'n' ? this.Hn : this.Hp).solve(b, x);
  }
  private factorAll(): void { this.haveFactors = true; this.S.factor(this.J.ss); this.factorCarrier('n'); this.factorCarrier('p'); this.stats.factor++; }

  private b1 = f64(0); private b2 = f64(0); private b3 = f64(0); private t1 = f64(0); private t2 = f64(0); private t3 = f64(0);
  private precond(r: Float64Array, z: Float64Array): void {
    const { nPsi: a, nCar: c, J } = this;
    if (this.b1.length !== c) { this.b1 = f64(c); this.b2 = f64(c); this.b3 = f64(a); this.t1 = f64(c); this.t2 = f64(c); this.t3 = f64(a); }
    for (let k = 0; k < c; k++) { this.b1[k] = -r[a + k]!; this.b2[k] = r[a + c + k]!; }
    this.solveCarrier('n', this.b1, this.t1); this.solveCarrier('p', this.b2, this.t2);
    for (let k = 0; k < a; k++) { const i = this.psiNodes[k]!, q = this.carIdx[i]!; this.b3[k] = r[k]! - (q >= 0 ? J.sn[i]! * this.t1[q]! + J.sp[i]! * this.t2[q]! : 0); }
    this.S.solve(this.b3, this.t3);
    z.set(this.t3); z.set(this.t1, a); z.set(this.t2, a + c);
  }
  private xs = f64(0); private xn = f64(0); private xp = f64(0);
  private apply(x: Float64Array, y: Float64Array): void {
    const { dev, J, nPsi: a, nCar: c } = this, { pat, nN } = dev;
    if (this.xs.length !== nN) { this.xs = f64(nN); this.xn = f64(nN); this.xp = f64(nN); }
    const { xs, xn, xp } = this;
    this.psiNodes.forEach((i, k) => { xs[i] = x[k]!; });
    this.carNodes.forEach((i, k) => { xn[i] = x[a + k]!; xp[i] = x[a + c + k]!; });
    for (let i = 0; i < nN; i++) {
      const s = this.psiIdx[i]!, k = this.carIdx[i]!;
      if (s < 0) continue;
      let ys = 0, yn = 0, yp = 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) {
        const j = pat.colidx[z]!, sj = xs[j]!;
        ys += J.ss[z]! * sj;
        if (k >= 0) { yn += J.ns[z]! * sj + J.nn[z]! * xn[j]!; yp += J.ps[z]! * sj + J.pp[z]! * xp[j]!; }
      }
      y[s] = ys + (k >= 0 ? J.sn[i]! * xn[i]! + J.sp[i]! * xp[i]! : 0);
      if (k >= 0) { y[a + k] = yn + J.np[i]! * xp[i]!; y[a + c + k] = yp + J.pn[i]! * xn[i]!; }
    }
  }
  /** Inverse diagonal of the free rows. */
  private rowScale(): Float64Array {
    const d = f64(this.dof), { nPsi: a, nCar: c, J, dev } = this;
    this.psiNodes.forEach((i, k) => { d[k] = 1 / J.ss[dev.diag[i]!]!; });
    this.carNodes.forEach((i, k) => { d[a + k] = 1 / Math.abs(J.nn[dev.diag[i]!]!); d[a + c + k] = 1 / Math.abs(J.pp[dev.diag[i]!]!); });
    return d;
  }
  private residual(d: Float64Array, sign = 1): Float64Array {
    const o = f64(this.dof), { nPsi: a, nCar: c } = this;
    this.psiNodes.forEach((i, k) => { o[k] = sign * this.Fs[i]! * d[k]!; });
    this.carNodes.forEach((i, k) => { o[a + k] = sign * this.Fn[i]! * d[a + k]!; o[a + c + k] = sign * this.Fp[i]! * d[a + c + k]!; });
    return o;
  }
  private solveLinear(b: Float64Array, d: Float64Array, tol: number, fresh: boolean): { x: Float64Array; iterations: number } {
    const N = this.dof, tmp = f64(N);
    const mv = (x: Float64Array, y: Float64Array) => { this.apply(x, y); for (let k = 0; k < N; k++) y[k]! *= d[k]!; };
    const pc = (x: Float64Array, y: Float64Array) => { for (let k = 0; k < N; k++) tmp[k] = x[k]! / d[k]!; this.precond(tmp, y); };
    const tr = track('linear', 'GMRES', RESIDUAL), onIter = tr ? (_: number, e: number) => tr.push(e) : null;
    tr?.begin(tol);
    let lin = gmres(mv, pc, b, { tol, restart: 30, maxIter: fresh ? 150 : 3 * REFACTOR_GMRES, work: this.work, onIter });
    tr?.end(lin.converged);
    this.stats.gmres += lin.iterations;
    if (!lin.converged && !fresh) { this.factorAll(); tr?.begin(tol); lin = gmres(mv, pc, b, { tol, restart: 30, maxIter: 150, work: this.work, onIter }); tr?.end(lin.converged); this.stats.gmres += lin.iterations; }
    if (!lin.converged) this.stats.gmresFailures++;
    return lin;
  }

  // --------------------------------------------------------------------------------------------- nonlinear solves

  /** All terminals at 0 V: Poisson-Boltzmann from the charge-neutral guess. */
  solveEquilibrium(): void {
    const { dev } = this;
    // all curves of the run are named at its start
    track('nonlinear', 'Potential without bias', UPDATE_VT); track('nonlinear', 'Potential and carriers', UPDATE_VT); track('nonlinear', START, UPDATE_VT); track('linear', 'GMRES', RESIDUAL); track('ramp', ...RAMP);
    this.phin.fill(0); this.phip.fill(0);
    for (let i = 0; i < dev.nN; i++) this.psi[i] = dev.isSemi[i] ? Math.asinh(dev.Chat[i]! / (2 * dev.scale.niHat)) : 0;
    this.setBias(f64(this.bias.length));
    if (!this.poisson(200, 1e-12, false, track('nonlinear', 'Potential without bias', UPDATE_VT)?.begin(1e-12))) throw new Error('semiconductor: the state without bias did not converge. Use a finer mesh where the doping changes');
    this.fieldMobility();
  }
  /** Nonlinear Poisson at fixed quasi-Fermi levels. `chord`: keep the factors while the update shrinks. */
  private poisson(maxIt: number, tol: number, chord = false, tr?: Track | null): boolean {
    const b = f64(this.nPsi), z = f64(this.nPsi);
    let upd = Infinity, prev = Infinity;
    for (let it = 0; it < maxIt; it++) {
      this.assemblePoisson(true);
      const fresh = !chord || it === 0 || upd > 0.25 * prev;
      if (fresh) { this.S.factor(this.J.ss); this.haveFactors = false; }
      prev = upd;
      this.psiNodes.forEach((i, k) => { b[k] = -this.Fs[i]!; });
      this.S.solve(b, z);
      upd = 0;
      this.psiNodes.forEach((i, k) => { const d = z[k]!; this.psi[i]! += Math.abs(d) > 1 ? Math.sign(d) * (1 + Math.log(Math.abs(d))) : d; upd = Math.max(upd, Math.abs(d)); });
      this.carriers();
      tr?.push(upd);
      if (upd < tol) { tr?.end(true); return true; }
      if (!fresh && upd > prev) prev = Infinity;
    }
    return false;
  }
  /** Poisson, electrons, holes in turn; stops when converged or slow. */
  private gummel(): void {
    const c = this.nCar, b = f64(c), t = f64(c);
    const tr = track('nonlinear', START, UPDATE_VT)?.begin(GUMMEL_TOL);
    let prev = Infinity, best = Infinity, stall = 0;
    for (let it = 0; it < GUMMEL_MAX; it++) {
      const old = this.psi.slice();
      this.poisson(30, 1e-9, true);
      let mu = 0;
      for (let i = 0; i < old.length; i++) mu = Math.max(mu, Math.abs(this.psi[i]! - old[i]!));
      for (const k of ['n', 'p'] as const) {
        this.assemble(true); this.factorCarrier(k);
        const F = k === 'n' ? this.Fn : this.Fp, phi = k === 'n' ? this.phin : this.phip, s = k === 'n' ? -1 : 1;
        this.carNodes.forEach((i, q) => { b[q] = -F[i]!; });
        this.solveCarrier(k, b, t);
        this.carNodes.forEach((i, q) => { const d = clamp(Math.log(Math.max(1 + t[q]!, MIN_FACTOR)), PHI_STEP_CAP); phi[i]! += s * d; if (this.counts(i, k)) mu = Math.max(mu, Math.abs(d)); });
        this.carriers();
      }
      this.stats.gummel++; tr?.push(mu);
      if (mu < GUMMEL_TOL || (it >= 2 && mu > GUMMEL_SLOW * prev)) break;
      prev = mu;
      if (mu < 0.9 * best) { best = mu; stall = 0; } else if (++stall >= 4) break;
    }
    tr?.end(true);   // a guess for the next solve: slow progress ends it as well
    this.haveFactors = false;
  }
  /** Carrier counted in the convergence test: above 1e-6 of the equilibrium minority density. */
  private counts(i: number, c: 'n' | 'p'): boolean {
    const ni = this.dev.scale.niHat;
    return (c === 'n' ? this.n : this.p)[i]! > 1e-6 * ni * ni / Math.max(Math.abs(this.dev.Chat[i]!), ni);
  }
  private sizes(z: Float64Array): { psi: number; all: number } {
    const { nPsi: a, nCar: c } = this;
    let psi = 0, phi = 0;
    for (let k = 0; k < a; k++) psi = Math.max(psi, Math.abs(z[k]!));
    this.carNodes.forEach((i, k) => { if (this.counts(i, 'n')) phi = Math.max(phi, Math.abs(z[a + k]!)); if (this.counts(i, 'p')) phi = Math.max(phi, Math.abs(z[a + c + k]!)); });
    return { ...FRESH, psi, all: Math.max(psi, phi) };
  }
  /** Newton step of length t; densities change in the variables exp(-phi_n), exp(phi_p), in which continuity is linear. */
  private step(z: Float64Array, t: number): void {
    const { nPsi: a, nCar: c } = this, f = (x: number) => clamp(Math.log(Math.max(x, MIN_FACTOR)), PHI_STEP_CAP);
    this.psiNodes.forEach((i, k) => { this.psi[i]! += t * z[k]!; });
    this.carNodes.forEach((i, k) => { this.phin[i]! -= f(1 - t * z[a + k]!); this.phip[i]! += f(1 + t * z[a + c + k]!); });
  }
  private newton(maxIt: number): NewtonResult {
    const tr = track('nonlinear', 'Potential and carriers', UPDATE_VT)?.begin(UPDATE_TOL);
    let it = 0, done = false, lastGm = Infinity, lastStep = Infinity, prev = Infinity;
    const norm = (v: Float64Array) => { let s = 0; for (const x of v) s += x * x; return Math.sqrt(s); };
    while (it < maxIt && !done) {
      this.assemble(true);
      const fresh = !this.haveFactors || lastGm > REFACTOR_GMRES || lastStep > REUSE_STEP_VT;
      if (fresh) this.factorAll();
      const d = this.rowScale(), b = this.residual(d, -1), r0 = norm(b);
      const lin = this.solveLinear(b, d, it < 2 ? 1e-4 : 1e-10, fresh), z = lin.x;
      lastGm = lin.iterations;
      const s = this.sizes(z);
      it++; this.stats.newton++; tr?.push(s.all);
      if (s.all < UPDATE_TOL) {
        this.step(z, 1); this.carriers();
        if (this.fieldMobility() < MOBILITY_TOL) done = true; else lastStep = Infinity;
        continue;
      }
      let t = Math.min(1, PSI_STEP_CAP / s.psi), ok = false;
      const save = this.snapshot();
      for (let k = 0; k < 8 && !ok; k++) {
        this.step(z, t);
        let r = Infinity;
        try { this.carriers(); this.assemble(false); r = norm(this.residual(d)); } catch { /* step too long */ }
        ok = r <= (1 - 1e-4 * t) * r0;
        if (!ok) { this.restore(save); t *= 0.5; }
      }
      if (!ok) { this.step(z, t); this.carriers(); }
      const dmu = t === 1 ? this.fieldMobility() : 0;
      // a full step that squared the one before: the next one would be below the tolerance
      if (ok && t === 1 && s.all < QUAD_STOP_VT && s.all <= 10 * prev * prev && 10 * s.all * s.all < UPDATE_TOL && dmu < MOBILITY_TOL) done = true;
      prev = t === 1 ? s.all : Infinity;
      lastStep = t * s.all;
    }
    let residual = Infinity;
    if (done) {
      this.assemble(true);
      residual = this.sizes(this.residual(this.rowScale())).all;
    }
    tr?.end(residual <= RESIDUAL_TOL);
    return { ...FRESH, converged: residual <= RESIDUAL_TOL, iterations: it, residual };
  }

  /** From the present state to the bias `target` (V per terminal) in adaptive steps. Returns the last residual. */
  rampTo(target: ArrayLike<number>): number {
    const { dev } = this, tgt = Float64Array.from(target);
    if (!dev.hasMobility) throw new Error('semiconductor: the contacts are at different voltages, so a current flows; state settings.mobility');
    const far = (a: ArrayLike<number>, b: ArrayLike<number>) => { let m = 0; for (let k = 0; k < tgt.length; k++) m = Math.max(m, Math.abs(a[k]! - b[k]!)); return m; };
    if (this.flat(tgt)) return this.equilibriumAt(tgt);
    let h = MAX_STEP, residual = 0;
    const trail: number[] = [far(this.bias, tgt)];
    do {
      const from = this.snapshot(), left = far(from.bias, tgt), lim = this.forward(tgt) > Math.max(0, this.forward(from.bias)) ? Math.min(h, FORWARD_STEP) : h;
      const f = left > lim ? lim / left : 1, next = from.bias.map((v, k) => (f === 1 ? tgt[k]! : v + f * (tgt[k]! - v)));
      const small = far(next, from.bias) <= SMALL_STEP_VT * dev.scale.Vt;
      const rec = recorder();
      if (rec) rec.at = dev.termIds.map((id, k) => `${id} ${Number(next[k]!.toPrecision(4))} V`).join(', ');
      const attempt = (warm: boolean): NewtonResult => {
        try { this.restore(from); this.haveFactors = false; this.shift(from.bias, next); this.setBias(next); if (warm) this.gummel(); return this.newton(warm ? MAX_NEWTON : FAST_NEWTON); }
        catch { track('nonlinear', 'Potential and carriers', UPDATE_VT)?.end(false); return { converged: false, iterations: 0, residual: Infinity }; }
      };
      let r = attempt(!small);
      if (!r.converged && small) r = attempt(true);
      track('ramp', ...RAMP)?.tried(far(next, from.bias), r.converged);
      if (!r.converged) {
        this.restore(from); h = Math.min(h, lim) / 2;
        if (h < MIN_STEP) throw new Error(`semiconductor: no solution found near ${dev.termIds.map((id, k) => `${id} ${next[k]!.toFixed(3)} V`).join(', ')}. Refine the mesh at the junctions, or lower the voltage`);
        continue;
      }
      residual = r.residual; this.stats.steps++; this.onStep(this.bias);
      trail.push(far(this.bias, tgt));
      const now = trail.at(-1)!, pace = trail.length > CREEP_WINDOW ? (trail.at(-1 - CREEP_WINDOW)! - now) / CREEP_WINDOW : Infinity;
      if (pace < CREEP_PACE && now > CREEP_LEFT * pace) throw new Error(`semiconductor: near ${dev.termIds.map((id, k) => `${id} ${this.bias[k]!.toPrecision(3)} V`).join(', ')} the voltage rises by only ${pace.toPrecision(2)} V per step, and ${now.toPrecision(3)} V are left (about ${Math.round(now / pace)} steps). The solver finds no longer steps in this state; use a lower voltage`);
      if (r.iterations <= 5) h = Math.min(MAX_STEP, h * 1.5);
    } while (far(this.bias, tgt) > 0);
    return residual;
  }
  /** All contacts at one voltage: no current, both quasi-Fermi levels constant, whatever the gates do. */
  private flat(b: ArrayLike<number>): boolean {
    for (let k = 1; k < this.dev.nContacts; k++) if (b[k] !== b[0]) return false;
    return this.dev.nContacts > 0;
  }
  private equilibriumAt(tgt: Float64Array): number {
    const { dev } = this, v = tgt[0]! / dev.scale.Vt;
    this.phin.fill(v); this.phip.fill(v);
    for (let i = 0; i < dev.nN; i++) this.psi[i] = v + (dev.isSemi[i] ? Math.asinh(dev.Chat[i]! / (2 * dev.scale.niHat)) : 0);
    this.setBias(tgt); this.haveFactors = false;
    if (!this.poisson(200, 1e-12, false, track('nonlinear', 'Potential without current', UPDATE_VT)?.begin(1e-12))) throw new Error('semiconductor: the state without current did not converge. Use a finer mesh at the junctions and below the gate');
    this.fieldMobility(); this.assemble(true); this.stats.steps++; this.onStep(this.bias);
    return this.sizes(this.residual(this.rowScale())).all;
  }
  /** Mean voltage of the p contacts minus that of the n contacts; 0 when one kind is missing. */
  forward(b: ArrayLike<number>): number {
    const mean = (t: 'n' | 'p') => { const k = this.dev.contactType.flatMap((x, i) => (x === t ? [b[i]!] : [])); return k.length ? k.reduce((s, v) => s + v, 0) / k.length : NaN; };
    return mean('p') - mean('n') || 0;
  }
  /** First guess of a bias step: every doped side moves with the contacts of its kind. */
  private shift(from: ArrayLike<number>, to: ArrayLike<number>): void {
    const type = this.dev.contactType, by = (t: 'n' | 'p') => { const k = type.flatMap((x, i) => (x === t ? [to[i]! - from[i]!] : [])); return k.length ? k.reduce((s, v) => s + v, 0) / k.length / this.dev.scale.Vt : 0; };
    const dn = by('n'), dp = by('p');
    for (const i of this.carNodes) { const c = this.dev.Chat[i]!, d = c > 0 ? dn : c < 0 ? dp : (dn + dp) / 2; this.psi[i]! += d; this.phin[i]! += d; this.phip[i]! += d; }
  }

  // ----------------------------------------------------------------------------------------- currents and charges

  /** Terminal currents of the present state (see DevLog-069 s.1 for the two evaluations). */
  terminals(): Terminal[] {
    this.assemble(false);
    const { dev, Fn, Fp } = this, { edges: E, nContacts: nc, scale: s } = dev;
    const unit = s.q * MU_REF * s.Vt * s.C0;
    const out: Terminal[] = dev.termIds.map((id, k) => ({ id, V: this.bias[k]! }));
    if (!dev.hasMobility) return out;
    // weights: conduction problem with edge conductance g (n + p)
    const c = f64(E.n), H = this.hbuf.fill(0), jt = f64(E.n);
    let cMax = 0;
    for (let e = 0; e < E.n; e++) {
      const i = E.i[e]!, j = E.j[e]!, D = this.psi[j]! - this.psi[i]!;
      c[e] = this.gN[e]! * (this.n[i]! + this.n[j]!) + this.gP[e]! * (this.p[i]! + this.p[j]!);
      cMax = Math.max(cMax, c[e]!);
      const [a, b] = this.flux(e, bernoulli(D)[0]!, D);
      jt[e] = b - a;
    }
    for (let e = 0; e < E.n; e++) { const v = c[e] = Math.max(c[e]!, 1e-14 * cMax); H[dev.diag[E.i[e]!]!]! += v; H[dev.diag[E.j[e]!]!]! += v; H[E.sij[e]!]! -= v; H[E.sji[e]!]! -= v; }
    const W = new ScaledSpdBlock(dev.pat, this.carFree, { sym: this.Hn.chol.sym });
    W.factor(H);
    const recomb = this.recombination();
    for (let k = 0; k < nc; k++) {
      const w = f64(dev.nN), b = f64(this.nCar), x = f64(this.nCar);
      for (const i of dev.termNodes[k]!) w[i] = 1;
      for (let e = 0; e < E.n; e++) for (const [i, j] of [[E.i[e]!, E.j[e]!], [E.j[e]!, E.i[e]!]] as const) if (this.carIdx[i]! >= 0 && this.carIdx[j]! < 0) b[this.carIdx[i]!]! += c[e]! * w[j]!;
      W.solve(b, x);
      this.carNodes.forEach((i, q) => { w[i] = x[q]!; });
      let I = 0;
      for (let e = 0; e < E.n; e++) I += (w[E.i[e]!]! - w[E.j[e]!]!) * jt[e]!;
      out[k]!.I = unit * I;
      // second way: residual of the minority carrier here, of the majority carrier from particle balance
      const maj = dev.contactType[k]!;
      if (dev.contactType.filter((t) => t === maj).length !== 1 || nc < 2) continue;
      const sum = (F: Float64Array, q: number) => dev.termNodes[q]!.reduce((s0, i) => s0 + F[i]!, 0);
      const Fmaj = maj === 'n' ? Fn : Fp, Fmin = maj === 'n' ? Fp : Fn;
      let major = recomb;
      for (let q = 0; q < nc; q++) if (q !== k) major -= sum(Fmaj, q);
      out[k]!.Icheck = unit * (maj === 'n' ? sum(Fmin, k) - major : major - sum(Fmin, k));
    }
    return out;
  }
  private recombination(): number {
    const { dev } = this;
    let s = 0;
    if (dev.srh) for (let i = 0; i < dev.nN; i++) if (dev.isSemi[i]) s += dev.cvArea[i]! * dev.scale.kappa * this.srh(i)[0];
    return s;
  }

  /**
   * Terminal that a carrier kind can only enter by: the single contact of that kind, or the only contact of the model.
   * -1: more than one, so the stored charge cannot be given to one of them.
   */
  private owner(c: 'n' | 'p'): number {
    const own = this.dev.contactType.flatMap((t, k) => (t === c ? [k] : []));
    return own.length === 1 ? own[0]! : own.length === 0 && this.dev.nContacts === 1 ? 0 : -1;
  }
  /** Charge that has entered each terminal, up to a constant (C/m, C in axisymmetry); null where it is not defined. */
  charges(): Array<number | null> {
    this.assemblePoisson(false);
    let n = 0, p = 0;
    const { dev } = this;
    for (let i = 0; i < dev.nN; i++) if (dev.isSemi[i]) { n += dev.cvArea[i]! * this.n[i]!; p += dev.cvArea[i]! * this.p[i]!; }
    return this.toTerminals((k) => dev.termNodes[k]!.reduce((s, i) => s + this.Fs[i]!, 0), n, p);
  }
  private toTerminals(metal: (k: number) => number, n: number, p: number): Array<number | null> {
    const { dev } = this, s = dev.scale, own = [this.owner('n'), this.owner('p')], u = s.q * s.C0;
    return dev.termIds.map((_, k) => {
      if (k < dev.nContacts && own.includes(-1)) return null;
      return s.eps0 * s.Vt * metal(k) + (k === own[0] ? -u * n : 0) + (k === own[1] ? u * p : 0);
    });
  }
  /**
   * Terminal k. `C`: capacitance seen at the terminal, Im(Y) / omega of the small-signal response in the limit of low
   * frequency (null when a linear solve fails). `stored`: d(charge)/dV of `charges`, which counts every stored carrier;
   * larger than C as soon as injected carriers leave through the other contact instead of the one they came from.
   *
   * With all quantities x0 + i omega x1: J x0 = -(column of the terminal), J x1 = -(stored carriers of x0). The current of
   * order omega is the displacement current of x0 plus the particle current of x1. One linear solve each, same factors.
   */
  capacitance(k: number): { C: number | null; stored: number | null } {
    const { dev, J, nPsi: a, nCar: c } = this, { pat } = dev, h = 1 / dev.scale.Vt, both = (v: number | null) => ({ C: v, stored: v });
    this.assemble(true); this.factorAll();
    const ds = f64(dev.nN), dn = f64(dev.nN), dp = f64(dev.nN), d = this.rowScale(), b = f64(this.dof);
    for (const i of dev.termNodes[k]!) { ds[i] = h; if (dev.isSemi[i]) { dn[i] = h; dp[i] = h; } }
    for (const i of this.psiNodes) {
      const q = this.carIdx[i]!;
      let ys = 0, yn = 0, yp = 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) {
        const j = pat.colidx[z]!;
        if (dev.termOf[j] !== k) continue;
        ys += J.ss[z]! * ds[j]!;
        if (q >= 0) { yn += J.ns[z]! * ds[j]! + J.nn[z]! * dn[j]!; yp += J.ps[z]! * ds[j]! + J.pp[z]! * dp[j]!; }
      }
      const r = this.psiIdx[i]!;
      b[r] = -ys * d[r]!;
      if (q >= 0) { b[a + q] = -yn * d[a + q]!; b[a + c + q] = -yp * d[a + c + q]!; }
    }
    if (k >= dev.nContacts && this.flat(this.bias)) {
      // a gate at equilibrium leaves the quasi-Fermi levels where they are
      const rhs = f64(a), z = f64(a);
      this.psiNodes.forEach((i, r) => { rhs[r] = b[r]! / d[r]!; });
      this.S.solve(rhs, z); this.psiNodes.forEach((i, r) => { ds[i] = z[r]!; });
      return both(this.chargeRates(ds, dn, dp)[k]!);
    }
    const before = this.stats.gmresFailures, x = this.solveLinear(b, d, 1e-11, true).x;
    if (this.stats.gmresFailures > before) return both(null);
    this.psiNodes.forEach((i, r) => { ds[i] = x[r]!; });
    this.carNodes.forEach((i, r) => { dn[i] = x[a + r]!; dp[i] = x[a + c + r]!; });
    const stored = this.chargeRates(ds, dn, dp)[k]!;
    // a gate carries no particles, a single contact receives all of them
    if (stored === null || k >= dev.nContacts || dev.nContacts === 1) return both(stored);
    const Mn = f64(dev.nN), Mp = f64(dev.nN), rhs = f64(this.dof);
    let sn = 0, sp = 0;
    for (const i of this.carNodes) {
      const q = this.carIdx[i]!;
      sn += Mn[i] = dev.cvArea[i]! * this.n[i]! * (ds[i]! - dn[i]!); sp += Mp[i] = dev.cvArea[i]! * this.p[i]! * (dp[i]! - ds[i]!);
      rhs[a + q] = -Mn[i]! * d[a + q]!; rhs[a + c + q] = -Mp[i]! * d[a + c + q]!;
    }
    // rounding leaves a relative residual of 1e-10 to 4e-9 here in reverse bias, so 1e-11 as above cannot be asked for
    const y = this.solveLinear(rhs, d, 1e-8, true).x;
    if (this.stats.gmresFailures > before) return { ...FRESH, C: null, stored };
    const es = f64(dev.nN), en = f64(dev.nN), ep = f64(dev.nN);
    this.psiNodes.forEach((i, r) => { es[i] = y[r]!; });
    this.carNodes.forEach((i, r) => { en[i] = y[a + r]!; ep[i] = y[a + c + r]!; });
    // particles entering at the contacts: minority carriers from their rows there, majority carriers from the balance
    // of the whole device (stored + recombined - entered elsewhere), as for the direct current
    let rec = 0;
    if (dev.srh) for (const i of this.carNodes) {
      const [, Un, Up] = this.srh(i), A = dev.cvArea[i]! * dev.scale.kappa;
      rec += A * (Un * this.n[i]! * (es[i]! - en[i]!) + Up * this.p[i]! * (ep[i]! - es[i]!));
    }
    const enter = (c: 'n' | 'p', q: number) => {
      const [Js, Jc, e] = c === 'n' ? [J.ns, J.nn, en] : [J.ps, J.pp, ep];
      let t = 0;
      for (const i of dev.termNodes[q]!) if (dev.isSemi[i]) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const j = pat.colidx[z]!; if (this.carIdx[j]! >= 0) t += Js[z]! * es[j]! + Jc[z]! * e[j]!; }
      return t;
    };
    const major = (c: 'n' | 'p') => { let t = rec + (c === 'n' ? sn : sp); for (let q = 0; q < dev.nContacts; q++) if (q !== k) t -= enter(c, q); return t; };
    const In = this.owner('n') === k ? major('n') : enter('n', k), Ip = this.owner('p') === k ? major('p') : enter('p', k);
    const s = dev.scale;
    return { ...FRESH, C: s.eps0 * s.Vt * this.metalRate(k, ds, dn, dp) + s.q * s.C0 * (Ip - In), stored };
  }
  private chargeRates(ds: Float64Array, dn: Float64Array, dp: Float64Array): Array<number | null> {
    const { dev } = this;
    let sn = 0, sp = 0;
    for (let i = 0; i < dev.nN; i++) if (dev.isSemi[i]) { sn += dev.cvArea[i]! * this.n[i]! * (ds[i]! - dn[i]!); sp += dev.cvArea[i]! * this.p[i]! * (dp[i]! - ds[i]!); }
    return this.toTerminals((t) => this.metalRate(t, ds, dn, dp), sn, sp);
  }
  private metalRate(t: number, ds: Float64Array, dn: Float64Array, dp: Float64Array): number {
    const { dev, J } = this, { pat } = dev;
    return dev.termNodes[t]!.reduce((s, i) => {
      let y = dev.isSemi[i] ? J.sn[i]! * dn[i]! + J.sp[i]! * dp[i]! : 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) y += J.ss[z]! * ds[pat.colidx[z]!]!;
      return s + y;
    }, 0);
  }
}
