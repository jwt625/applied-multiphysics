// SPDX-License-Identifier: GPL-3.0-or-later
// 32 bit factors with correction by a 64 bit residual (src/la/{factor32,solver32,precision}.ts): kernels against
// matrices with known solutions, several right-hand sides, no SIMD, scaling over SI units, fallback to 64 bit, count of
// negative eigenvalues, and the unchanged 64 bit path.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, blockPattern, buildElementPattern, matVec, SparseCholesky } from '../src/la/sparse.mjs';
import { SupernodalLDLT } from '../src/la/ldlt.mjs';
import { makeFactor } from '../src/la/ldlt-select.mjs';
import { Factor32, ScaledMatrix, releaseWork32 } from '../src/la/factor32.ts';
import { Solver32 } from '../src/la/solver32.ts';
import { getPrecision, noteFactor, precisionRecord, setMinFlops32, setPrecision, use32, withPrecisionRecord } from '../src/la/precision.ts';
import { setScalar32, simd32 } from '../src/la/wasm/front32.ts';

/** Laplace-like matrix of bs coupled unknowns on N^3 points: diagonal raised by `lift`, unknowns scaled by 10^(scale (c - 1)). */
function grid(N, bs, { lift = 0.01, scale = 0, cx = false } = {}) {
  const id = (i, j, k) => i + N * (j + N * k), el = [];
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) for (let c = 0; c < 8; c++) el.push(id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)));
  let pat = buildElementPattern(N ** 3, Int32Array.from(el), 8);
  if (bs > 1) pat = blockPattern(pat, bs);
  const re = new Float64Array(pat.nnz), im = new Float64Array(pat.nnz), s = Float64Array.from({ length: pat.n }, (_, i) => 10 ** (scale * ((i % bs) - 1)));
  for (let i = 0; i < pat.n; i++) {
    let d = 0, at = 0;
    for (let q = pat.rowptr[i]; q < pat.rowptr[i + 1]; q++) {
      const j = pat.colidx[q], a = Math.min(i, j), b = Math.max(i, j);
      if (i === j) { at = q; continue; }
      re[q] = -(1 + 0.5 * Math.sin(7.3 * a + 3.1 * b)); d -= re[q];
      if (cx) im[q] = 0.1 * Math.cos(a + b);
    }
    re[at] = d + lift; if (cx) im[at] = 0.3;
  }
  for (let i = 0; i < pat.n; i++) for (let q = pat.rowptr[i]; q < pat.rowptr[i + 1]; q++) { const f = s[i] * s[pat.colidx[q]]; re[q] *= f; im[q] *= f; }
  return { pat, re, im, s };
}
const wave = (n, k, s) => Float64Array.from({ length: n }, (_, i) => (1.5 + Math.sin(0.7 * i + k)) / s[i]);
/** largest error in units of the scaled unknowns (which are between 0.5 and 2.5) */
const error = (x, y, s) => x.reduce((m, v, i) => Math.max(m, Math.abs(v - y[i]) * s[i]), 0);
const mul = (g, re, im, x, y) => { const a = matVec(g.pat, re, x), b = matVec(g.pat, im, y); return a.map((v, i) => v - b[i]); };

for (const scalar of [false, true]) test(`factor and solves ${scalar ? 'without SIMD' : 'with SIMD'}, real and complex, front sizes from 1 up`, { skip: !scalar && !simd32() }, () => {
  const before = setScalar32(scalar);
  releaseWork32();
  try {
    for (const N of [2, 3, 4, 7]) for (const bs of [1, 2, 3]) for (const cx of [false, true]) {
      const g = grid(N, bs, { lift: cx ? -3 : 0.5, cx }), A = new ScaledMatrix(analyze(g.pat), g.re, cx ? g.im : null), f = new Factor32(A.sym, cx), len = g.pat.n * (cx ? 2 : 1);
      assert.ok(f.factor(A, { positive: !cx }).ok);
      const x = [0, 1, 2, 3, 4, 5].map((k) => wave(len, k, new Float64Array(len).fill(1))), b = x.map((v) => { const y = new Float64Array(len); A.multiply(v, y); return y; }), z = x.map(() => new Float64Array(len));
      for (const q of [1, 2, 4, 6]) { f.apply(b.slice(0, q), z); for (let k = 0; k < q; k++) assert.ok(error(z[k], x[k], new Float64Array(len).fill(1)) < 2e-3, `N ${N} bs ${bs} cx ${cx} q ${q}: ${error(z[k], x[k], new Float64Array(len).fill(1))}`); }
    }
  } finally { setScalar32(before); releaseWork32(); }
});

for (const scalar of [false, true]) test(`corrected solutions ${scalar ? 'without SIMD' : 'with SIMD'}, several right-hand sides, units from 1e-18 to 1e18`, { skip: !scalar && !simd32() }, () => {
  const before = setScalar32(scalar);
  releaseWork32();
  try {
    for (const scale of [0, 18]) {
      // positive
      let g = grid(6, 3, { scale }), n = g.pat.n, x = [0, 1, 2, 3, 4].map((k) => wave(n, k, g.s)), b = x.map((v) => matVec(g.pat, g.re, v));
      const c = new SparseCholesky(g.pat, null, { precision: 'single' });
      assert.ok(c.factor(g.re)); assert.ok(c.single); assert.equal(c.timing.kernel, 'f32');
      c.solveMany(b).forEach((y, k) => assert.ok(error(y, x[k], g.s) < 1e-7));
      assert.ok(error(c.solve(b[1], new Float64Array(n)), x[1], g.s) < 1e-7);
      // indefinite
      g = grid(6, 3, { scale, lift: -3 }); b = x.map((v) => matVec(g.pat, g.re, v));
      const f = new SupernodalLDLT(analyze(g.pat), { precision: 'single' }), all = new Float64Array(5 * n);
      b.forEach((v, k) => all.set(v, k * n));
      assert.ok(f.factor(g.re).ok); assert.ok(f.single); assert.equal(f.D, null);
      const y = f.solveMany(all, 5); x.forEach((v, k) => assert.ok(error(y.subarray(k * n, (k + 1) * n), v, g.s) < 1e-7));
      // complex
      g = grid(6, 3, { scale, lift: -3, cx: true });
      const h = makeFactor(null, analyze(g.pat), { precision: 'single' }), neg = g.im.map((v) => -v);
      assert.ok(h.factor(g.re, g.im).ok);
      const r = h.solveRefined(g.pat, g.re, g.im, mul(g, g.re, g.im, x[0], x[1]), mul(g, g.re, neg, x[1], x[0]));
      assert.ok(error(r.re, x[0], g.s) < 1e-7 && error(r.im, x[1], g.s) < 1e-7);
    }
  } finally { setScalar32(before); releaseWork32(); }
});

test('scaling changes no digit and brings every row near 1', () => {
  const g = grid(5, 3, { scale: 15 }), sym = analyze(g.pat), A = new ScaledMatrix(sym, g.re, null);
  assert.ok(A.re.every((v) => Math.abs(v) < 4));
  const back = A.values().re;
  for (const q of sym.lowerSrc) assert.equal(back[q], g.re[q]);
});

test('a system beyond 32 bit is solved in 64 bit, and the record says so', { skip: !simd32() }, async () => {
  // soft by 1e-11: 64 bit still solves it to about 1e-5
  const hard = grid(6, 1, { lift: 1e-11 }), easy = grid(6, 1, { lift: 1 }), n = hard.pat.n, s = new Float64Array(n).fill(1), x = wave(n, 0, s);
  // conjugate gradients without enough contraction: the matrix is swapped for one the factor does not belong to
  const S = new Solver32(analyze(hard.pat));
  assert.ok(S.factor(easy.re, null, {}));
  S.A = new ScaledMatrix(S.sym, grid(6, 1, { lift: -4 }).re.map((v, q) => v * (1 + 3 * Math.sin(q * q))), null);
  const other = S.solve([x]);
  if (other) { const r = matVec(hard.pat, S.A.values().re, other.x[0]); assert.ok(r.length === n); }
  const { value, precision } = await withPrecisionRecord(() => {
    const c = new SparseCholesky(hard.pat, null, { precision: 'single' });
    // singular within 32 bit: whatever path is taken, the answer is that of the matrix
    assert.ok(c.factor(hard.re));
    const y = c.solve(matVec(hard.pat, hard.re, x));
    return { y, single: !!c.single };
  });
  assert.ok(error(value.y, x, s) < 1e-2);
  assert.equal(precision.fallback, value.single ? 0 : 1);
  // the first solve fails: the 64 bit factor comes from the kept matrix
  const c = new SparseCholesky(easy.pat, null, { precision: 'single' }), d = new SparseCholesky(easy.pat, null, { precision: 'double' }), b = matVec(easy.pat, easy.re, x);
  assert.ok(c.factor(easy.re) && d.factor(easy.re));
  c.single.solve = () => null;
  assert.deepEqual(c.solve(b), d.solve(b)); assert.equal(c.single, null);
  const f = new SupernodalLDLT(analyze(easy.pat), { precision: 'single' }), e = new SupernodalLDLT(analyze(easy.pat), { precision: 'double' });
  f.factor(easy.re); e.factor(easy.re); f.single.solve = () => null;
  assert.deepEqual(f.solve(b), e.solve(b));
  // once is enough: the next factor of the same system is a 64 bit one
  assert.ok(f.factor(easy.re).ok); assert.equal(f.single, null);
  const zero = new Float64Array(easy.pat.nnz), none = new Float64Array(n), k = makeFactor(null, analyze(easy.pat), { precision: 'single' }), m = makeFactor(null, analyze(easy.pat), { precision: 'double' });
  k.factor(easy.re, zero); m.factor(easy.re, zero); k.single.solve = () => null;
  assert.deepEqual(k.solve(b, none), m.solve(b, none)); assert.equal(k.single, null);
});

test('a matrix that is not positive definite fails as in 64 bit, NaN too', () => {
  const g = grid(5, 1, { lift: -3 }), c = new SparseCholesky(g.pat, null, { precision: 'single' });
  assert.equal(c.factor(g.re), false); assert.throws(() => c.solve(new Float64Array(g.pat.n)), /without a successful/);
  assert.equal(new SparseCholesky(g.pat, null, { precision: 'single' }).factor(g.re.map(() => NaN)), false);
  // singular: constant vector in the null space
  const z = grid(5, 1, { lift: 0 }), a = new SparseCholesky(z.pat, null, { precision: 'single' }), b = new SparseCholesky(z.pat, null, { precision: 'double' });
  assert.equal(a.factor(z.re), b.factor(z.re)); assert.equal(a.single, null);
});

test('number of negative eigenvalues: equal to 64 bit for shifts through the spectrum', () => {
  const g = grid(6, 1, { lift: 0 }), sym = analyze(g.pat), diag = [];
  for (let i = 0; i < g.pat.n; i++) for (let q = g.pat.rowptr[i]; q < g.pat.rowptr[i + 1]; q++) if (g.pat.colidx[q] === i) diag.push(q);
  let single = 0;
  const count = (precision, v) => { const f = new SupernodalLDLT(sym, { precision }), r = f.factor(v); if (f.single) single++; return r.nNeg; };
  for (let k = 1; k <= 60; k++) { const v = g.re.slice(); for (const q of diag) v[q] -= 0.37 * k; assert.equal(count('single', v), count('double', v), `shift ${0.37 * k}`); }
  assert.ok(single > 50, `${single} of 60 in 32 bit`);
  // next to an eigenvalue (the smallest one is 0): the sign of the last pivot is rounding in 32 bit
  for (const t of [1e-9, -1e-9, 1e-7, -1e-7]) { const v = g.re.slice(); for (const q of diag) v[q] -= t; assert.equal(count('single', v), t > 0 ? 1 : 0, `shift ${t}`); }
  assert.ok(Number.isNaN(new SupernodalLDLT(sym, { precision: 'single' }).factor(g.re.map((v, q) => (diag.includes(q) ? v - 1 : v)), { inertia: false }).nNeg));
});

test('complex factor that only preconditions: one pass, its work memory can be lent out between factorisations', { skip: !simd32() }, () => {
  const g = grid(6, 3, { lift: -3, cx: true }), n = g.pat.n, x = [wave(n, 0, g.s), wave(n, 1, g.s)], neg = g.im.map((v) => -v), b = [mul(g, g.re, g.im, x[0], x[1]), mul(g, g.re, neg, x[1], x[0])];
  const f = makeFactor('wasm', analyze(g.pat), { single: true, keepWork: true, precision: 'single' });
  assert.ok(f.factor(g.re, g.im).ok); assert.ok(f.single);
  for (let k = 0; k < 2; k++) {
    for (const a of f.idle()) a.fill(1e300);
    const r = f.solve(b[0], b[1]), e = Math.max(error(r.re, x[0], g.s), error(r.im, x[1], g.s));
    assert.ok(e < 1e-3 && e > 1e-12, String(e));
    assert.ok(f.factor(g.re, g.im).ok);
  }
  assert.ok(f.idle()[0].length > 0);
});

test('a factor that has solved for many time steps is replaced by a 64 bit one', { skip: !simd32() }, async () => {
  const g = grid(6, 1, { lift: 1 }), b = matVec(g.pat, g.re, wave(g.pat.n, 0, g.s)), sym = analyze(g.pat), need = Math.ceil(0.045 * sym.flops / sym.nnzL) + 1;
  for (const make of [() => new SparseCholesky(g.pat, null, { sym, precision: 'single' }), () => new SupernodalLDLT(sym, { precision: 'single' })]) {
    const { value: f, precision } = await withPrecisionRecord(() => { const f = make(); f.factor(g.re); assert.ok(f.single); for (let k = 0; k <= need; k++) f.solve(b); return f; });
    assert.equal(f.single, null); assert.deepEqual([precision.single, precision.double, precision.fallback], [1, 1, 0]);
    f.factor(g.re); assert.equal(f.single, null);
  }
});

test('setting: double gives the 64 bit path, auto follows the size, a named kernel is 64 bit', () => {
  const g = grid(8, 3), sym = analyze(g.pat), before = getPrecision(), limit = setMinFlops32(1);
  try {
    assert.equal(use32(sym, false), simd32());
    assert.equal(setPrecision('double'), before);
    assert.equal(use32(sym, false), false); assert.equal(use32(sym, false, 'auto'), false);
    const a = new SparseCholesky(g.pat, null, { sym }), b = new SparseCholesky(g.pat, null, { sym, factor: 'wasm' });
    a.factor(g.re); setPrecision('auto'); b.factor(g.re);
    assert.equal(a.single, null); assert.equal(b.single, null); const load = wave(g.pat.n, 0, g.s); assert.deepEqual(a.solve(load), b.solve(load)); // (Lx itself holds leftovers above the diagonal)
    setMinFlops32(Infinity); assert.equal(use32(sym, false), false);
    assert.throws(() => setPrecision('half'), /expected auto or double/);
  } finally { setPrecision(before); setMinFlops32(limit); }
});

test('a run that ends after the next one has begun leaves the record of that one', async () => {
  let go, end; const a = withPrecisionRecord(() => new Promise((r) => { go = r; })), b = withPrecisionRecord(() => new Promise((r) => { end = () => { noteFactor(32); r(); }; }));
  go(); assert.equal((await a).precision, null); end();
  const { precision } = await b; assert.equal(precision.single, 1); assert.equal(precision.bits, 32); assert.equal(precisionRecord(), null);
});
