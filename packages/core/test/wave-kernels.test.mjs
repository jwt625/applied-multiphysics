// SPDX-License-Identifier: GPL-3.0-or-later
// Kernels of the driven 3D waves: WebAssembly against the same loops in JavaScript and against dense arithmetic, and the
// iteration built on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arenaBytes, complexArena } from '../src/la/wasm/csr-complex.mjs';
import { gmresComplex, orthogonalise, } from '../src/la/gmres-complex.mjs';
import { gridSums } from '../src/la/wasm/grid-sums.mjs';
import { tensorForm } from '../src/la/wasm/tensor-form.mjs';

let seed = 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
const at = (v) => v.byteOffset;
const worst = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

/** Complex symmetric matrix with rows of uneven length, dense and by rows; `big` on the diagonal. */
function matrix(n, big) {
  const D = new Float64Array(2 * n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) if (i === j || rnd() > 0.5 - (0.45 * (i % 7)) / 7) for (const c of [0, 1]) D[2 * (n * i + j) + c] = D[2 * (n * j + i) + c] = rnd() + (i === j && !c ? big : 0);
  const ptr = [0], col = [], diag = [];
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) if (D[2 * (n * i + j)] !== 0) { if (i === j) diag.push(col.length); col.push(j); } ptr.push(col.length); }
  return { n, D, ptr, col, diag, nnz: col.length };
}
const dense = (M, x, keep) => {
  const y = new Float64Array(2 * M.n);
  for (let i = 0; i < M.n; i++) for (let j = 0; j < M.n; j++) if (keep(i, j)) { const a = M.D[2 * (M.n * i + j)], b = M.D[2 * (M.n * i + j) + 1]; y[2 * i] += a * x[2 * j] - b * x[2 * j + 1]; y[2 * i + 1] += a * x[2 * j + 1] + b * x[2 * j]; }
  return y;
};

test('sparse products and sweeps of a complex symmetric matrix: both kinds against dense arithmetic', () => {
  const M = matrix(41, 6), { n, nnz } = M, v = Float64Array.from({ length: 2 * n }, rnd), some = [3, 4, 9, 20, 40];
  for (const kind of ['js', 'wasm']) {
    const A = complexArena(2 * arenaBytes(nnz, 8) + arenaBytes(nnz, 4) + 3 * arenaBytes(n + 1, 4) + 3 * arenaBytes(2 * n, 8), kind), E = A.ex;
    const r = A.i32(n + 1), c = A.i32(nnz), d = A.i32(n), L = A.i32(some.length), re = A.f64(nnz), im = A.f64(nnz), inv = A.f64(2 * n), b = A.f64(2 * n), x = A.f64(2 * n);
    assert.equal(A.kind, kind);
    r.set(M.ptr); c.set(M.col); d.set(M.diag); L.set(some); b.set(v);
    for (let i = 0; i < n; i++) for (let q = M.ptr[i]; q < M.ptr[i + 1]; q++) { re[q] = M.D[2 * (n * i + c[q])]; im[q] = M.D[2 * (n * i + c[q]) + 1]; }
    for (let i = 0; i < n; i++) { const a = re[d[i]], e = im[d[i]], s = a * a + e * e; inv[2 * i] = a / s; inv[2 * i + 1] = -e / s; }
    const m = [at(r), at(c), at(d), at(re), at(im)];
    E.mul(...m, at(b), at(x), n); assert.ok(worst(x, dense(M, v, () => true)) < 1e-13, `${kind} mul`);
    E.fwd(...m, at(inv), at(b), at(x), n); assert.ok(worst(dense(M, x, (i, j) => j <= i), v) < 1e-13, `${kind} fwd`);
    E.bwd(...m, at(inv), at(b), at(x), n); assert.ok(worst(dense(M, x, (i, j) => j >= i), v) < 1e-13, `${kind} bwd`);
    E.upper(...m, at(b), at(x), n); assert.ok(worst(x, dense(M, v, (i, j) => j > i).map((t) => -t)) < 1e-13, `${kind} upper`);
    x.fill(0); E.lower(...m, at(b), at(x), n); assert.ok(worst(x, dense(M, v, (i, j) => j < i)) < 1e-13, `${kind} lower`);
    x.fill(0); E.less(at(r), at(c), at(re), at(im), at(b), at(x), at(L), some.length); assert.ok(worst(x, dense(M, v, (_, j) => some.includes(j)).map((t) => -t)) < 1e-13, `${kind} less`);
  }
});

test('GMRES ends at the true residual, from zero, from a start and after a restart, and says when it does not', () => {
  const M = matrix(60, 5), { n } = M, br = Float64Array.from({ length: n }, rnd), bi = Float64Array.from({ length: n }, rnd);
  const product = (xr, xi, yr, yi) => { const x = new Float64Array(2 * n); for (let i = 0; i < n; i++) { x[2 * i] = xr[i]; x[2 * i + 1] = xi[i]; } const y = dense(M, x, () => true); for (let i = 0; i < n; i++) { yr[i] = y[2 * i]; yi[i] = y[2 * i + 1]; } };
  const precondition = (r, s, zr, zi) => { for (let i = 0; i < n; i++) { zr[i] = r[i] / 5; zi[i] = s[i] / 5; } };
  const sys = { product, precondition, step: ((r, s, wr, wi) => { const a = new Float64Array(n), b = new Float64Array(n); precondition(r, s, a, b); product(a, b, wr, wi); }) };
  const rest = (x) => { const a = new Float64Array(n), b = new Float64Array(n); product(x.re, x.im, a, b); let r = 0, s = 0; for (let i = 0; i < n; i++) { r += (a[i] - br[i]) ** 2 + (b[i] - bi[i]) ** 2; s += br[i] ** 2 + bi[i] ** 2; } return Math.sqrt(r / s); };
  const one = gmresComplex(sys, br, bi, { rtol: 1e-8, maxIter: 300, restart: 60 }), short = gmresComplex(sys, br, bi, { rtol: 1e-8, maxIter: 2000, restart: 25 });
  for (const r of [one, short]) { assert.ok(r.converged); assert.ok(rest(r) <= 1.03e-8); assert.ok(Math.abs(rest(r) - r.relres) < 1e-12); }
  const again = gmresComplex(sys, br, bi, { rtol: 1e-8, maxIter: 300, restart: 60, x0: one });
  assert.equal(again.iterations, 0); assert.ok(again.converged);
  const stopped = gmresComplex(sys, br, bi, { rtol: 1e-8, maxIter: 4, restart: 60 });
  assert.equal(stopped.iterations, 4); assert.equal(stopped.converged, false); assert.ok(Math.abs(rest(stopped) - stopped.relres) < 1e-12);
});

test('GMRES with a preconditioner that is a little different in every step: the answers of the steps, combined, keep the residual it counts', () => {
  const M = matrix(60, 5), { n } = M, br = Float64Array.from({ length: n }, rnd), bi = Float64Array.from({ length: n }, rnd), kept = [];
  const product = (xr, xi, yr, yi) => { const x = new Float64Array(2 * n); for (let i = 0; i < n; i++) { x[2 * i] = xr[i]; x[2 * i + 1] = xi[i]; } const y = dense(M, x, () => true); for (let i = 0; i < n; i++) { yr[i] = y[2 * i]; yi[i] = y[2 * i + 1]; } };
  let call = 0;
  const precondition = (r, s, zr, zi) => { call++; for (let i = 0; i < n; i++) { const f = (1 + 1e-3 * Math.sin(i * 7.1 + call * 3.3)) / 5; zr[i] = r[i] * f; zi[i] = s[i] * f; } };
  const step = (r, s, wr, wi, j) => { const a = new Float64Array(n), b = new Float64Array(n); precondition(r, s, a, b); kept[j] = [a, b]; product(a, b, wr, wi); };
  const combine = (y, m, _r, _s, zr, zi) => { zr.fill(0); zi.fill(0); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const [a, b] = kept[j], p = y[2 * j], q = y[2 * j + 1]; zr[i] += p * a[i] - q * b[i]; zi[i] += p * b[i] + q * a[i]; } };
  const o = { rtol: 1e-8, maxIter: 300, restart: 60 }, whole = gmresComplex({ product, precondition, step, combine }, br, bi, o), plain = gmresComplex({ product, precondition, step }, br, bi, o);
  assert.ok(whole.converged && whole.iterations <= 60, `${whole.iterations} steps in one round`);
  assert.ok(plain.iterations > whole.iterations, `${plain.iterations} steps when the sum is preconditioned anew, ${whole.iterations} with the answers of the steps`);
});

test('GMRES with its basis in 32 bit: the same number of steps to 1e-6, and the true residual is that', () => {
  const M = matrix(60, 5), { n } = M, br = Float64Array.from({ length: n }, rnd), bi = Float64Array.from({ length: n }, rnd);
  const product = (xr, xi, yr, yi) => { const x = new Float64Array(2 * n); for (let i = 0; i < n; i++) { x[2 * i] = xr[i]; x[2 * i + 1] = xi[i]; } const y = dense(M, x, () => true); for (let i = 0; i < n; i++) { yr[i] = y[2 * i]; yi[i] = y[2 * i + 1]; } };
  const precondition = (r, s, zr, zi) => { for (let i = 0; i < n; i++) { zr[i] = r[i] / 5; zi[i] = s[i] / 5; } }, step = (r, s, wr, wi) => { const a = new Float64Array(n), b = new Float64Array(n); precondition(r, s, a, b); product(a, b, wr, wi); };
  const o = { rtol: 1e-6, maxIter: 300, restart: 60 }, work = { Vr: [], Vi: [] }, wide = gmresComplex({ product, precondition, step }, br, bi, o), half = gmresComplex({ product, precondition, step }, br, bi, { ...o, single: true, work });
  assert.ok(work.Vr[0] instanceof Float32Array); assert.ok(half.converged && half.iterations <= wide.iterations + 1, `${half.iterations} ${wide.iterations}`);
  const a = new Float64Array(n), b = new Float64Array(n); product(half.re, half.im, a, b); let r = 0, t = 0; for (let i = 0; i < n; i++) { r += (a[i] - br[i]) ** 2 + (b[i] - bi[i]) ** 2; t += br[i] ** 2 + bi[i] ** 2; }
  assert.ok(Math.sqrt(r / t) <= 1.03e-6);
});

test('parts along orthonormal vectors are taken out, for every number of vectors', () => {
  const n = 50, Vr = [], Vi = [];
  for (let m = 0; m < 9; m++) {
    const wr = Float64Array.from({ length: n }, rnd), wi = Float64Array.from({ length: n }, rnd);
    orthogonalise(Vr, Vi, m, wr, wi, new Float64Array(2 * m));
    for (let k = 0; k < m; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += Vr[k] [i] * wr[i] + Vi[k] [i] * wi[i]; b += Vr[k] [i] * wi[i] - Vi[k] [i] * wr[i]; } assert.ok(Math.hypot(a, b) < 1e-14, `${m} ${k}`); }
    const s = Math.hypot(...wr, ...wi); Vr.push(wr.map((v) => v / s)); Vi.push(wi.map((v) => v / s));
  }
});

test('sums over a grid and element matrices: WebAssembly against JavaScript, the matrix against its definition', () => {
  const [a, b] = (['js', 'wasm']).map((kind) => {
    const g = gridSums(4000, kind), o = (i) => at(g.H) + 8 * i; seed = 7;
    for (let i = 0; i < g.H.length; i++) g.H[i] = i < 400 ? rnd() : 0;
    g.ex.spread(o(400), o(0), o(100), 12 * 8 * 8, 12 * 8 * 16);
    g.ex.line(o(400), o(0), 30, o(3900));
    return Array.from(g.H);
  });
  assert.ok(a.some((v, i) => i >= 400 && v !== 0)); assert.ok(a.slice(3900, 3912).every((v) => v !== 0)); assert.ok(worst(a, b) < 1e-13);
  const nq = 5, nb = 12, [p, q] = (['js', 'wasm']).map((kind) => {
    const f = tensorForm(nq, nb, kind); seed = 3;
    for (let i = 0; i < f.B.length; i++) f.B[i] = rnd();
    for (let k = 0; k < nq; k++) for (let i = 0; i < 3; i++) for (let j = 0; j <= i; j++) for (const c of [0, 1]) f.T[18 * k + 2 * (3 * i + j) + c] = f.T[18 * k + 2 * (3 * j + i) + c] = rnd();
    return { A: Float64Array.from(f.run()), B: Float64Array.from(f.B), T: Float64Array.from(f.T) };
  });
  let off = 0;
  for (let i = 0; i < nb; i++) for (let j = i; j < nb; j++) for (const c of [0, 1]) {
    let s = 0; for (let k = 0; k < nq; k++) for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) s += p.B[3 * (nb * k + i) + x] * p.T[18 * k + 2 * (3 * x + y) + c] * p.B[3 * (nb * k + j) + y];
    off = Math.max(off, Math.abs(s - p.A[2 * (nb * i + j) + c]), Math.abs(s - q.A[2 * (nb * i + j) + c]));
  }
  assert.ok(off < 1e-13, String(off));
});
