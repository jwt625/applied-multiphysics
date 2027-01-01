// Ported from advanced-packaging-atlas/engine/src/em2d/ldlt-select.mjs at fe39985 (GPL-3.0-or-later). Changes: moved from em2d/ to la/; import ../la/ldlt.mjs -> ./ldlt.mjs; default 'wasm'; real-kernel selection re-exported from ./wasm/front-real.mjs (DevLog-016).
// SPDX-License-Identifier: GPL-3.0-or-later
// Factorization selector for the em2d / em3d complex LDL^T (lane L7 wave 5): 'base' (la/ldlt.mjs
// ComplexSupernodalLDLT), 'blocked' (JS, 4-column front update), 'wasm' (WebAssembly f64x2 front update, falls back to
// 'blocked' when SIMD is unavailable; factorFallbackWarning names that fallback, lane L13 / audit A3 M9).
// Default: DEFAULT_FACTOR ('wasm' since DevLog-100). License: GPL-3.0-or-later.

import { ComplexSupernodalLDLT, RESIDUAL32 } from './ldlt.mjs';
import { BlockedComplexLDLT } from './ldlt-blocked.mjs';
import { WasmComplexLDLT, wasmLdltSupported } from './ldlt-wasm.mjs';

import { noteFactor, use32 } from './precision.ts';
import { Solver32 } from './solver32.ts';

// Real SPD / LDL^T front kernel selection (lane P1, DevLog-016; default 'wasm' after its gate): state in the leaf module ./wasm/front-real.mjs (read
// by sparse.mjs factorNumeric / SparseCholesky and ldlt.mjs SupernodalLDLT), re-exported here.
export { DEFAULT_REAL_FACTOR, setDefaultRealFactor, wasmRealSupported } from './wasm/front-real.mjs';
import { DEFAULT_REAL_FACTOR as REAL_DEFAULT_LIVE, wasmRealSupported as realOk } from './wasm/front-real.mjs';
// Real triangular solve kernel (lane S4, DevLog-045; default 'wasm'): state in the leaf module ./wasm/solve-real.mjs.
export { DEFAULT_REAL_SOLVE, setDefaultRealSolve, wasmSolveSupported } from './wasm/solve-real.mjs';
// Complex triangular solve kernel (lane E8, DevLog-054; default 'wasm'): state in the leaf module ./wasm/solve-complex.mjs.
export { DEFAULT_COMPLEX_SOLVE, setDefaultComplexSolve, wasmComplexSolveSupported } from './wasm/solve-complex.mjs';

/** Warning text when the requested real kernel is not the one used ('wasm' without SIMD), else null. */
export function realFactorFallbackWarning(kind) {
  const k = kind ?? REAL_DEFAULT_LIVE;
  return k === 'wasm' && !realOk() ? "real factor 'wasm' requested but the WebAssembly SIMD module cannot be compiled (no SIMD, or the CSP lacks 'wasm-unsafe-eval'): using the blocked JS factor (same results, slower)" : null;
}

export let DEFAULT_FACTOR = 'wasm';
export const setDefaultFactor = (k) => (DEFAULT_FACTOR = k);

/**
 * opts: solves (right-hand sides to come, when known); single, keepWork (see ComplexSupernodalLDLT; such a factor is made in 32 bit too where that pays, and never corrected); precision (./precision.ts): 'auto' follows the setting of the study,
 * and a 32 bit factor then solves with correction and falls back to one of `kind`.
 */
export function makeFactor(kind, sym, opts) {
  if (opts?.single && use32(sym, true, opts?.precision)) return new ComplexPreconditioner32(sym, () => makeFactor64(kind, sym, opts), !!opts.keepWork);
  if (!opts?.single && use32(sym, true, opts?.precision, opts?.solves)) return new ComplexLDLT32(sym, () => makeFactor64(kind, sym, opts));
  // in 64 bit from the start: the record of the run hears of every factorisation
  const f = makeFactor64(kind, sym, opts), { factor } = f;
  f.factor = function (...a) {
    noteFactor(64);
    return factor.apply(this, a);
  };
  return f;
}
function makeFactor64(kind, sym, opts) {
  const k = kind ?? DEFAULT_FACTOR;
  if (k === 'base') return new ComplexSupernodalLDLT(sym, opts);
  if (k === 'wasm' && wasmLdltSupported()) return new WasmComplexLDLT(sym, opts);
  if (k !== 'blocked' && k !== 'wasm') throw new Error(`em2d: unknown factor ${k} (base | blocked | wasm)`);
  return new BlockedComplexLDLT(sym, opts);
}

/** Warning text when the requested factor is not the one makeFactor uses (wasm without SIMD), else null. */
export function factorFallbackWarning(kind) {
  const k = kind ?? DEFAULT_FACTOR;
  return k === 'wasm' && !wasmLdltSupported() ? "factor 'wasm' requested but WebAssembly SIMD is unavailable: using the blocked JS factor (same results, slower)" : null;
}

/** Complex-symmetric LDL^T in 32 bit with the methods of ComplexSupernodalLDLT; every solve is corrected (./solver32.ts). */
class ComplexLDLT32 {
  constructor(sym, make64) {
    this.sym = sym;
    this.nPerturbed = 0;
    this.onProgress = null;
    this._make = make64;
    this._s = new Solver32(sym, { complex: true });
    this._f = null; // the 64 bit factor, once 32 bit was not enough
  }
  /** the 32 bit solver in use; null: 64 bit */
  get single() {
    return this._s;
  }
  factor(re, im, opts) {
    const t0 = performance.now();
    if (this._s) {
      const r = this._s.factor(re, im, { onProgress: this.onProgress });
      if (r) return { ok: true, nPerturbed: (this.nPerturbed = r.empty), ms: performance.now() - t0 };
      this._s = null;
    }
    return this._double(re, im, opts);
  }
  _double(re, im, opts, fallback = true) {
    this._f ??= this._make();
    if (this.onProgress) this._f.onProgress = this.onProgress;
    noteFactor(64, fallback);
    const r = this._f.factor(re, im, opts);
    this.nPerturbed = r.nPerturbed;
    return r;
  }
  _solve(br, bi, out) {
    const { worn } = this._s, r = worn ? null : this._s.solve([br], [bi], out ? [out.re] : null, out ? [out.im] : null);
    if (r) return { re: r.x[0], im: r.xi[0], steps: r.rounds };
    const v = this._s.leave();
    this._s = null;
    if (!this._double(v.re, v.im, undefined, !worn).ok) throw new Error('LDL^T: the factorisation in 64 bit failed');
    return null;
  }
  solve(br, bi, out = null) {
    const r = this._s && this._solve(br, bi, out);
    return r ? { re: r.re, im: r.im } : this._f.solve(br, bi, out);
  }
  solveRefined(pat, re, im, br, bi, opts) {
    const r = this._s && this._solve(br, bi, null);
    if (!r) return this._f.solveRefined(pat, re, im, br, bi, opts);
    const n = pat.n, rr = new Float64Array(n), ri = new Float64Array(n);
    const residual = (x, y) => {
      let rn = 0, bn = 0;
      for (let i = 0; i < n; i++) {
        let s = br[i], t = bi[i];
        for (let p = pat.rowptr[i]; p < pat.rowptr[i + 1]; p++) {
          const j = pat.colidx[p];
          s -= re[p] * x[j] - im[p] * y[j];
          t -= re[p] * y[j] + im[p] * x[j];
        }
        rr[i] = s;
        ri[i] = t;
        rn += s * s + t * t;
        bn += br[i] * br[i] + bi[i] * bi[i];
      }
      return Math.sqrt(rn) / (Math.sqrt(bn) || 1);
    };
    let rel = residual(r.re, r.im), steps = r.steps;
    // as SupernodalLDLT.solveRefined
    for (let k = 0; k < 2 && rel > RESIDUAL32; k++) {
      const d = this._s.solve([rr], [ri]);
      if (!d) break;
      const x = r.re.map((v, i) => v + d.x[0][i]), y = r.im.map((v, i) => v + d.xi[0][i]), now = residual(x, y);
      if (!(now < rel)) break;
      r.re.set(x);
      r.im.set(y);
      rel = now;
      steps += d.rounds;
    }
    return { re: r.re, im: r.im, relResidual: rel, steps };
  }
  idle() {
    return [];
  }
}

/** Complex-symmetric LDL^T in 32 bit for iterations that only precondition with it: one pass per solve, no correction. */
class ComplexPreconditioner32 {
  constructor(sym, make64, keepWork) {
    this.sym = sym;
    this.nPerturbed = 0;
    this.onProgress = null;
    this._make = make64;
    this._s = new Solver32(sym, { complex: true, keepWork });
    this._v = null;
    this._f = null;
  }
  get single() {
    return this._s;
  }
  factor(re, im, opts) {
    const t0 = performance.now();
    if (this._s) {
      const r = this._s.factor(re, im, { onProgress: this.onProgress });
      if (r) {
        this._s.preconditionOnly();
        return { ok: true, nPerturbed: (this.nPerturbed = r.nPerturbed), ms: performance.now() - t0 };
      }
      this._s = this._v = null;
    }
    this._f ??= this._make();
    if (this.onProgress) this._f.onProgress = this.onProgress;
    noteFactor(64, true);
    const r = this._f.factor(re, im, opts);
    this.nPerturbed = r.nPerturbed;
    return r;
  }
  solve(br, bi, out = null) {
    if (!this._s) return this._f.solve(br, bi, out);
    const { n } = this.sym;
    out ??= { re: new Float64Array(n), im: new Float64Array(n) };
    this._s.precondition(br, bi, (this._v ??= new Float64Array(2 * n)), out);
    return out;
  }
  idle() {
    return this._s ? this._s.idle() : this._f.idle();
  }
}
