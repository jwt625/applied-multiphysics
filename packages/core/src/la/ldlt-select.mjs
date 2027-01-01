// Ported from advanced-packaging-atlas/engine/src/em2d/ldlt-select.mjs at fe39985 (GPL-3.0-or-later). Changes: moved from em2d/ to la/; import ../la/ldlt.mjs -> ./ldlt.mjs; default 'wasm'; real-kernel selection re-exported from ./wasm/front-real.mjs (DevLog-016).
// SPDX-License-Identifier: GPL-3.0-or-later
// Factorization selector for the em2d / em3d complex LDL^T (lane L7 wave 5): 'base' (la/ldlt.mjs
// ComplexSupernodalLDLT), 'blocked' (JS, 4-column front update), 'wasm' (WebAssembly f64x2 front update, falls back to
// 'blocked' when SIMD is unavailable; factorFallbackWarning names that fallback, lane L13 / audit A3 M9).
// Default: DEFAULT_FACTOR ('wasm' since DevLog-100). License: GPL-3.0-or-later.

import { ComplexSupernodalLDLT } from './ldlt.mjs';
import { BlockedComplexLDLT } from './ldlt-blocked.mjs';
import { WasmComplexLDLT, wasmLdltSupported } from './ldlt-wasm.mjs';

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

/** opts: single, keepWork (see ComplexSupernodalLDLT). */
export function makeFactor(kind, sym, opts) {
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
