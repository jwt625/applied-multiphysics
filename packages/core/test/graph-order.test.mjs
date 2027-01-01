// SPDX-License-Identifier: GPL-3.0-or-later
// Elimination orders from the graph (la/graph-order.ts, DevLog-100): valid and repeatable permutations, sizes equal to those
// of the symbolic analysis, disconnected graphs, dense rows, tiny graphs, the same answer as with minimum degree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amdOrder, analyze, SparseCholesky, matVec } from '../src/la/sparse.mjs';
import { updateStackSize } from '../src/la/ldlt.mjs';
import { eliminationOrder, graphDissection, smallStack } from '../src/la/graph-order.ts';

/** pattern from a list of neighbours per row */
const pattern = (rows) => {
  const rowptr = new Int32Array(rows.length + 1), col = [];
  rows.forEach((r, i) => { for (const j of [...new Set([i, ...r])].sort((a, b) => a - b)) col.push(j); rowptr[i + 1] = col.length; });
  return { n: rows.length, rowptr, colidx: Int32Array.from(col), nnz: col.length };
};
/** 27-point grid with c unknowns per node */
function grid(nx, ny, nz, c = 1, shift = 0) {
  const rows = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const r = [];
    for (let z = Math.max(0, k - 1); z <= Math.min(nz - 1, k + 1); z++) for (let y = Math.max(0, j - 1); y <= Math.min(ny - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(nx - 1, i + 1); x++) for (let q = 0; q < c; q++) r.push(shift + c * (x + nx * (y + ny * z)) + q);
    for (let q = 0; q < c; q++) rows.push(r);
  }
  return rows;
}
const valid = (perm, n) => { assert.equal(perm.length, n); const seen = new Uint8Array(n); for (const v of perm) { assert.ok(v >= 0 && v < n && !seen[v], `entry ${v}`); seen[v] = 1; } };
/** every way to an order, without the lower limits of size */
const ways = { dissection: (p) => graphDissection(p, { leaf: 20 }), chosen: (p) => eliminationOrder(p, { small: 0, tryAbove: 0 }), stack: (p) => smallStack(p, amdOrder(p)).perm };

const cases = {
  'grid 3D, three unknowns per node': pattern(grid(9, 8, 7, 3)),
  'grid 2D': pattern(grid(40, 30, 1)),
  'two bodies and loose unknowns': pattern([...grid(8, 8, 4), ...grid(6, 7, 5, 2, 256), ...Array.from({ length: 30 }, () => [])]),
  'many small bodies': pattern(Array.from({ length: 200 }, (_, b) => grid(3, 1, 1, 1, 3 * b)).flat()),
  'only loose unknowns': pattern(Array.from({ length: 500 }, () => [])),
  chain: pattern(Array.from({ length: 900 }, (_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < 900))),
  'full matrix': pattern(Array.from({ length: 60 }, () => Array.from({ length: 60 }, (_, j) => j))),
  star: pattern(Array.from({ length: 700 }, (_, i) => (i ? [0] : Array.from({ length: 700 }, (_, j) => j)))),
};
{ // two unknowns that touch every other one
  const rows = grid(12, 12, 6), n = rows.length, all = Array.from({ length: n + 2 }, (_, j) => j);
  cases['two dense rows'] = pattern([...rows.map((r) => [...r, n, n + 1]), all, all]);
}

for (const [name, pat] of Object.entries(cases)) test(`orders: ${name}`, () => {
  for (const [way, f] of Object.entries(ways)) {
    const a = f(pat); valid(a, pat.n);
    assert.deepEqual(a, f({ ...pat, colidx: pat.colidx.slice() }), `${way}: the same pattern gives the same order`);
    const s = smallStack(pat, a), sym = analyze(pat, { perm: a });
    assert.equal(s.nnzL, sym.nnzL, `${way}: entries of L`); assert.equal(s.flops, sym.flops, `${way}: operations`);
    assert.equal(analyze(pat, { perm: s.perm }).nnzL, sym.nnzL);
  }
  const amd = analyze(pat, { perm: amdOrder(pat) });
  assert.ok(smallStack(pat, amd.perm).flops <= amd.flops, 'sorting the children adds no work');
  assert.ok(analyze(pat, { perm: ways.chosen(pat) }).flops <= amd.flops, 'the chosen order is never worse than minimum degree');
});

test('orders: tiny graphs', () => {
  for (let n = 0; n <= 9; n++) for (const pat of [pattern(Array.from({ length: n }, () => [])), pattern(Array.from({ length: n }, (_, i) => (i ? [i - 1] : []).concat(i + 1 < n ? [i + 1] : [])))]) {
    valid(graphDissection(pat, { leaf: 1 }), n); valid(eliminationOrder(pat), n); valid(eliminationOrder(pat, { small: 0, tryAbove: 0 }), n);
    assert.equal(analyze(pat).n, n);
  }
});

test('orders: dense rows come last', () => {
  const pat = cases['two dense rows'], n = pat.n;
  assert.deepEqual([...graphDissection(pat, { leaf: 20 })].slice(-2).sort((a, b) => a - b), [n - 2, n - 1]);
});

test('orders: dissection beats minimum degree on a cube; the stack gets smaller', () => {
  const pat = pattern(grid(26, 26, 26)), amd = analyze(pat, { perm: amdOrder(pat) }), nd = analyze(pat, { perm: graphDissection(pat) }), sorted = analyze(pat, { perm: smallStack(pat, amd.perm).perm });
  assert.ok(nd.flops < 0.8 * amd.flops, `${nd.flops / amd.flops}`);
  assert.equal(sorted.nnzL, amd.nnzL);
  assert.ok(updateStackSize(sorted) < updateStackSize(amd), `${updateStackSize(sorted)} ${updateStackSize(amd)}`);
  assert.ok(analyze(pat, { ordering: 'graph' }).flops < 0.8 * amd.flops);
  assert.ok(analyze(pat).timing.ordering_ms >= 0);
});

test('orders: dissection only where the factor is large for its graph', () => {
  const few = pattern(grid(26, 26, 26)), many = pattern(grid(18, 18, 18, 3)), ratio = (pat) => analyze(pat).flops / analyze(pat, { perm: amdOrder(pat) }).flops;
  assert.equal(ratio(few), 1);
  assert.ok(ratio(many) < 0.8, `${ratio(many)}`);
});

test('orders: kept for a pattern, and made again after others have pushed it out', () => {
  const pat = pattern(grid(30, 30, 22)), a = eliminationOrder(pat), b = eliminationOrder({ ...pat, colidx: pat.colidx.slice() });
  assert.equal(a, b);
  for (let k = 0; k < 9; k++) eliminationOrder(pattern(grid(230 + k, 230, 1)));
  const c = eliminationOrder(pat); assert.notEqual(a, c); assert.deepEqual(a, c);
});

test('orders: the solution does not depend on the order', () => {
  const pat = cases['grid 3D, three unknowns per node'], n = pat.n, val = new Float64Array(pat.nnz);
  for (let i = 0; i < n; i++) for (let p = pat.rowptr[i]; p < pat.rowptr[i + 1]; p++) { const j = pat.colidx[p]; val[p] = i === j ? 100 : -1 / (1 + Math.abs(i - j) % 7); }
  const b = Float64Array.from({ length: n }, (_, i) => Math.sin(i)), xs = Object.values(ways).map((f) => { const s = new SparseCholesky(pat, f(pat)); assert.ok(s.factor(val)); return s.solve(b); });
  for (const x of xs) { const r = matVec(pat, val, x); for (let i = 0; i < n; i++) { assert.ok(Math.abs(r[i] - b[i]) < 1e-12); assert.ok(Math.abs(x[i] - xs[0][i]) < 1e-12); } }
});
