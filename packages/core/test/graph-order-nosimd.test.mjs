// SPDX-License-Identifier: GPL-3.0-or-later
// makeFactor in an engine without WebAssembly SIMD: the default falls back to JavaScript, says so, and solves to the same
// answer. SIMD is switched off before the engine loads, so this file must stay alone in its process (node --test does that).
import test from 'node:test';
import assert from 'node:assert/strict';

WebAssembly.validate = () => false;
const { buildElementPattern, analyze, amdOrder } = await import('../src/la/sparse.mjs');
const { makeFactor, factorFallbackWarning, DEFAULT_FACTOR } = await import('../src/la/ldlt-select.mjs');
const { wasmLdltSupported, WasmComplexLDLT } = await import('../src/la/ldlt-wasm.mjs');

test('without SIMD the default complex factor is the JavaScript one', () => {
  const m = 30, el = [];
  for (let j = 0; j + 1 < m; j++) for (let i = 0; i + 1 < m; i++) el.push(j * m + i, j * m + i + 1, (j + 1) * m + i, (j + 1) * m + i + 1);
  const n = m * m, pat = buildElementPattern(n, Int32Array.from(el), 4), re = new Float64Array(pat.nnz), im = new Float64Array(pat.nnz);
  for (let i = 0; i < n; i++) for (let p = pat.rowptr[i]; p < pat.rowptr[i + 1]; p++) { const d = pat.colidx[p] === i; re[p] = d ? 5 : -0.5; im[p] = d ? 0.3 : 0.01; }
  assert.equal(wasmLdltSupported(), false);
  assert.equal(DEFAULT_FACTOR, 'wasm');
  const f = makeFactor(null, analyze(pat));
  assert.ok(!(f instanceof WasmComplexLDLT));
  assert.match(factorFallbackWarning(null), /JS factor/);
  assert.ok(f.factor(re, im).ok);
  const br = Float64Array.from({ length: n }, (_, i) => Math.cos(i)), bi = new Float64Array(n), r = f.solveRefined(pat, re, im, br, bi, { maxSteps: 3, tol: 1e-13 });
  assert.ok(r.relResidual < 1e-12, String(r.relResidual));
  const g = makeFactor('base', analyze(pat, { perm: amdOrder(pat) })); g.factor(re, im);
  const x = g.solve(br, bi); for (let i = 0; i < n; i++) assert.ok(Math.hypot(x.re[i] - r.re[i], x.im[i] - r.im[i]) < 1e-12);
});
