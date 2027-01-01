// SPDX-License-Identifier: GPL-3.0-or-later
// Iterative solution of (A0 + V K V^T) x = b of the driven 3D waves: GMRES with the two-level preconditioner, or in a sweep
// of a small model with the direct factor of a neighbouring frequency. In a sweep it starts from the fields solved before
// (start.ts) and keeps a factor as long as that is cheaper (reuse.ts). Every solve ends at the true residual of its matrix.
import { gmresComplex, letGo, type Basis } from '@amp/core/la/gmres-complex';
import { noteSteps } from '@amp/core/la/precision';
import type { makeFactor } from '@amp/core/la/ldlt-select';
import type { Csr } from '../common/scalar.ts';
import { RESIDUAL, track } from '../common/convergence.ts';
import { cmul, type Cx } from './elements.ts';
import { FactorRule } from './reuse.ts';
import { KeptFields } from './start.ts';
import { multiply } from './twolevel.ts';
import type { CVec } from './solver.ts';

/** A matrix A0 with a preconditioner M whose costly part, a factor, may be that of an earlier matrix. */
export interface Base {
  /** the matrix has changed: what is cheap follows it, the factor stays */
  take(): void;
  /** factor of the matrix as it is now */
  renew(): void;
  multiply(xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void;
  /** w = A0 M^-1 b in step j of a round, and M^-1 b in `last` (re, im in turn) */
  step(br: Basis, bi: Basis, wr: Float64Array, wi: Float64Array, j: number): void;
  /** sum of y_j M^-1 v_j over the steps of a round as they were, where M is not the same linear operation in all of them */
  combine?(y: Float64Array, m: number, ur: Float64Array, ui: Float64Array, zr: Float64Array, zi: Float64Array): void;
  readonly last: Float64Array;
  apply(br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array): void;
  /** arrays for the basis of GMRES, in 64 bit with `double`, else in 32; absent: it makes its own, in 64 bit */
  spare?(count: number): { Vr: Basis[]; Vi: Basis[] };
  readonly double?: boolean;
}

/** The direct factor of all unknowns as preconditioner. */
export class WholeFactor implements Base {
  readonly last: Float64Array;
  private pat: Csr; private re: Float64Array; private im: Float64Array; private fac: ReturnType<typeof makeFactor>; private z: CVec;
  readonly renew: () => void;
  constructor(pat: Csr, re: Float64Array, im: Float64Array, fac: ReturnType<typeof makeFactor>, renew: () => void) {
    this.pat = pat; this.re = re; this.im = im; this.fac = fac; this.renew = renew;
    this.last = new Float64Array(2 * pat.n); this.z = { re: new Float64Array(pat.n), im: new Float64Array(pat.n) };
  }
  take(): void { /* nothing but the factor */ }
  multiply(xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void { multiply(this.pat, this.re, this.im, xr, xi, yr, yi); }
  apply(br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array): void { this.fac.solve(br, bi, { re: zr, im: zi }); }
  step(br: Basis, bi: Basis, wr: Float64Array, wi: Float64Array): void {
    const { z, last } = this;
    this.fac.solve(br as Float64Array, bi as Float64Array, z); for (let i = 0; i < z.re.length; i++) { last[2 * i] = z.re[i]!; last[2 * i + 1] = z.im[i]!; }
    this.multiply(z.re, z.im, wr, wi);
  }
}

const LIMIT = 400;
export const RESTART = 50;
/** Relative residual of a good start from kept fields. */
const GOOD = 1e-5;

export class Iteration {
  /** in a sweep: fields solved before, and the rule for the factor */
  kept: KeptFields | null = null; rule: FactorRule | null = null;
  /** steps of every solve of the run, and time spent in factors after `matrix`, ms */
  readonly steps: number[] = []; late = 0;
  private base: Base; private k = 0; private sources = 1; private old = true;
  /** steps of a round of GMRES: as many vectors and answers of the factor are kept */
  restart = RESTART;
  readonly rtol: number; private whole: boolean;
  /** whole: the factor is that of all unknowns, so that one of the matrix itself needs no iteration */
  constructor(base: Base, rtol: number, whole = false) { this.base = base; this.rtol = rtol; this.whole = whole; }
  /** A new matrix at wavenumber k, for so many sources. */
  matrix(k: number, sources: number): void {
    this.k = k; this.sources = Math.max(1, sources); this.kept?.forget(); this.base.take(); this.old = true;
    if (!this.rule || this.rule.fresh) this.renew();
  }
  private renew(): void { const t = performance.now(); this.base.renew(); this.rule?.made(this.k); this.old = false; this.late += performance.now() - t; }

  /** x, the steps and the relative residual; null (only `whole`): the factor is now that of the matrix, solve with it */
  solve(b: CVec, V: readonly CVec[], K: readonly Cx[][]): { x: CVec; steps: number; residual: number; converged: boolean } | null {
    const { base, rule, rtol } = this, n = b.re.length, at = V.map((v) => { const a: number[] = []; for (let i = 0; i < n; i++) if (v.re[i] !== 0 || v.im[i] !== 0) a.push(i); return a; });
    /** y += V K V^T x, x with stride s */
    const ports = (xr: Float64Array, xi: Float64Array, o: 0 | 1, s: 1 | 2, yr: Float64Array, yi: Float64Array): void => {
      const p = V.map((v, m): Cx => { let r = 0, i = 0; for (const q of at[m]!) { const a = xr[s * q]!, c = xi[s * q + o]!; r += v.re[q]! * a - v.im[q]! * c; i += v.re[q]! * c + v.im[q]! * a; } return [r, i]; });
      V.forEach((v, m) => { let r = 0, i = 0; for (let l = 0; l < V.length; l++) { const z = cmul(K[m]![l]!, p[l]!); r += z[0]; i += z[1]; } if (r === 0 && i === 0) return; for (const q of at[m]!) { yr[q]! += r * v.re[q]! - i * v.im[q]!; yi[q]! += r * v.im[q]! + i * v.re[q]!; } });
    };
    const product = (xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void => { base.multiply(xr, xi, yr, yi); ports(xr, xi, 0, 1, yr, yi); };
    const sys = { product, combine: base.combine?.bind(base), step: (br: Basis, bi: Basis, wr: Float64Array, wi: Float64Array, j: number): void => { base.step(br, bi, wr, wi, j); ports(base.last, base.last, 1, 2, wr, wi); }, precondition: (br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array): void => base.apply(br, bi, zr, zi) };
    const digits = (rest: number): number => Math.max(0, Math.log10(rest / rtol));
    // with a direct factor of its own the matrix needs no start: none is made when even a good one would not save the factor
    if (this.whole && this.old && rule?.renew(this.k, digits(GOOD) * this.sources)) { this.renew(); return null; }
    const from = this.kept?.start(product, b) ?? null;
    if (base.spare) noteSteps(base.double ? 64 : 32, !!from && from.rest < 1);
    let x = from && from.rest < 1 ? from.x : null, rest = x ? from!.rest : 1, done = 0;
    if (this.old && rule?.renew(this.k, digits(rest) * this.sources)) this.renew();
    for (let old = 0;;) {
      if (this.whole && !this.old) return null;
      const tr = track('linear', 'GMRES', RESIDUAL)?.begin(rtol), most = this.old && rule ? this.restart : LIMIT;
      // its vectors take the place of the fronts, which lie idle between two factorisations
      const r = gmresComplex(sys, b.re, b.im, { rtol, maxIter: most, restart: this.restart, x0: x, ...(base.spare ? { work: base.spare(this.restart + 1), single: !base.double } : {}), onIter: tr ? (_, e) => tr.push(e) : null });
      tr?.end(r.converged); done += r.iterations;
      const won = digits(rest) - digits(r.relres), left = digits(r.relres);
      rule?.learn(this.k, won, r.iterations);
      if (x) letGo(x.re, x.im);
      x = { re: r.re, im: r.im }; rest = r.relres;
      if (r.converged || !this.old) { this.steps.push(done); if (r.converged) this.kept?.add(x); return { x, steps: done, residual: r.relres, converged: r.converged }; }
      // after every cycle with an old factor: go on with it, or is a new one the shorter way?
      old += r.iterations; if (old >= LIMIT || rule!.worse(won, r.iterations, left)) this.renew();
    }
  }
}
