// SPDX-License-Identifier: GPL-3.0-or-later
// Memory of the multifrontal factors: the stack of update matrices has its exact size and is not kept; the solutions stay right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ComplexSupernodalLDLT, SupernodalLDLT, updateStackSize } from '../src/la/ldlt.mjs';
import { BlockedComplexLDLT } from '../src/la/ldlt-blocked.mjs';
import { buildElementPattern, analyze } from '../src/la/sparse.mjs';
import { gmres } from '../src/la/krylov.mjs';

const N = 12, n = N ** 3, el = [], id = (i, j, k) => i + N * (j + N * k);
for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  if (i + 1 < N) el.push(id(i, j, k), id(i + 1, j, k));
  if (j + 1 < N) el.push(id(i, j, k), id(i, j + 1, k));
  if (k + 1 < N) el.push(id(i, j, k), id(i, j, k + 1));
}
const pat = buildElementPattern(n, Int32Array.from(el), 2), re = new Float64Array(pat.nnz), im = new Float64Array(pat.nnz), sym = analyze(pat);
for (let r = 0; r < n; r++) for (let p = pat.rowptr[r]; p < pat.rowptr[r + 1]; p++) { const c = pat.colidx[p]; re[p] = c === r ? 6.2 : -1; im[p] = c === r ? 0.3 : 0.01 * ((r + c) % 7); }
const b = Float64Array.from({ length: n }, (_, i) => Math.sin(i)), zero = new Float64Array(n);
const times = (xr, xi, yr, yi, ai = im) => { for (let r = 0; r < n; r++) { let s = 0, t = 0; for (let p = pat.rowptr[r]; p < pat.rowptr[r + 1]; p++) { const c = pat.colidx[p]; s += re[p] * xr[c] - ai[p] * xi[c]; t += re[p] * xi[c] + ai[p] * xr[c]; } yr[r] = s; yi[r] = t; } };
const miss = (x, y, ai) => { const r = new Float64Array(n), s = new Float64Array(n); times(x, y, r, s, ai); let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.hypot(r[i] - b[i], s[i])); return d; };

test('stack of update matrices: its size counted at every step from the open branches', () => {
  // the parents, from the lists of children; an update matrix is on the stack until its parent is made
  const parent = new Int32Array(sym.nsuper).fill(sym.nsuper), mu = (s) => sym.Sp[s + 1] - sym.Sp[s] - (sym.superStart[s + 1] - sym.superStart[s]);
  for (let s = 0; s < sym.nsuper; s++) for (let c = sym.childHead[s]; c !== -1; c = sym.childNext[c]) parent[c] = s;
  let most = 0;
  for (let s = 0; s < sym.nsuper; s++) { let live = 0; for (let c = 0; c <= s; c++) if (parent[c] > s) live += mu(c) ** 2; most = Math.max(most, live); }
  assert.ok(most > 0); assert.equal(updateStackSize(sym), most);
});

test('the factors solve twice in a row and keep no stack', () => {
  const size = updateStackSize(sym), kept = (f) => Object.values(f).some((v) => v instanceof Float64Array && v.length === size);
  for (const C of [ComplexSupernodalLDLT, BlockedComplexLDLT]) {
    const f = new C(sym);
    for (let k = 0; k < 2; k++) { assert.ok(f.factor(re, im).ok); const x = f.solve(b, zero); assert.ok(miss(x.re, x.im) < 1e-12); }
    assert.ok(!kept(f));
  }
  const f = new SupernodalLDLT(sym);
  for (let k = 0; k < 2; k++) { assert.ok(f.factor(re).ok); assert.ok(miss(f.solve(b), zero, new Float64Array(pat.nnz)) < 1e-12); }
  assert.ok(!kept(f));
});

test('GMRES makes the vectors it reaches, and takes them again', () => {
  const work = {}, run = () => gmres(times, null, b, zero, { rtol: 1e-10, maxIter: 200, restart: 60, work }), a = run(), many = work.Vr.length;
  assert.ok(a.converged && a.iterations < 60); assert.equal(many, a.iterations + 1); assert.equal(work.Vi.length, many);
  const c = run(); assert.deepEqual(c.re, a.re); assert.equal(work.Vr.length, many); assert.ok(miss(a.re, a.im) < 1e-8);
});
