// SPDX-License-Identifier: GPL-3.0-or-later
// 32 bit envelope LU of the periodic cells in 2D (src/wave2d/lu.ts): against known solutions, and the 64 bit factor after
// a correction that does not converge.
import assert from 'node:assert/strict';
import test from 'node:test';
import { setMinFlops32, setPrecision, withPrecisionRecord } from '@amp/core/la/precision';
import { simd32 } from '@amp/core/la/wasm/front32';
import type { Csr } from '../src/wave2d/kernel.ts';
import { EnvelopeLU } from '../src/wave2d/lu.ts';

interface Cell { pat: Csr; re: Float64Array; im: Float64Array; unit: Float64Array }
/** 9-point grid of m x m points, values without any symmetry, unknowns in units from 10^-scale to 10^scale */
function cell(m: number, scale: number): Cell {
  const n = m * m, rowptr = new Int32Array(n + 1), col: number[] = [], re: number[] = [], im: number[] = [], unit = Float64Array.from({ length: n }, (_, i) => 10 ** (scale * ((i % 3) - 1)));
  for (let y = 0, i = 0; y < m; y++) for (let x = 0; x < m; x++, i++) {
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      if (x + a < 0 || x + a >= m || y + b < 0 || y + b >= m) continue;
      const j = i + a + m * b, f = unit[i]! * unit[j]!;
      col.push(j); re.push(f * (i === j ? 9 : -1 - 0.4 * Math.sin(3 * i + 7 * j))); im.push(f * (i === j ? 1 : 0.5 * Math.cos(5 * i - 2 * j)));
    }
    rowptr[i + 1] = col.length;
  }
  return { pat: { n, rowptr, colidx: Int32Array.from(col) } as Csr, re: Float64Array.from(re), im: Float64Array.from(im), unit };
}
function load(c: Cell, x: Float64Array, y: Float64Array): [Float64Array, Float64Array] {
  const p = new Float64Array(c.pat.n), q = new Float64Array(c.pat.n);
  for (let i = 0; i < c.pat.n; i++) for (let k = c.pat.rowptr[i]!; k < c.pat.rowptr[i + 1]!; k++) { const j = c.pat.colidx[k]!; p[i]! += c.re[k]! * x[j]! - c.im[k]! * y[j]!; q[i]! += c.re[k]! * y[j]! + c.im[k]! * x[j]!; }
  return [p, q];
}
const known = (c: Cell): [Float64Array, Float64Array] => [c.unit.map((u, i) => (1 + Math.sin(i) / 2) / u), c.unit.map((u, i) => (1 + Math.cos(2 * i) / 2) / u)];
const off = (c: Cell, a: Float64Array, b: Float64Array): number => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!) * c.unit[i]!), 0);

test('32 bit envelope LU against known solutions', { skip: !simd32() }, async () => {
  const limit = setMinFlops32(0);
  try {
    for (const m of [2, 5, 20]) for (const scale of [0, 12]) {
      const c = cell(m, scale), [x, y] = known(c), [p, q] = load(c, x, y), lu = new EnvelopeLU(c.pat);
      const { value, precision } = await withPrecisionRecord(() => { lu.factor(c.re, c.im); return { a: lu.solve(p, q), b: lu.solveRefined(c.re, c.im, p, q) }; });
      assert.equal(precision!.bits, 32, `m ${m} scale ${scale} ${JSON.stringify(precision)}`); assert.ok(precision!.correction! <= 1e-7);
      for (const r of [value.a, value.b]) assert.ok(off(c, r.re, x) < 1e-7 && off(c, r.im, y) < 1e-7, `m ${m} scale ${scale}: ${off(c, r.re, x)}`);
      if (!scale) assert.ok(value.b.relResidual < 1e-11);
    }
  } finally { setMinFlops32(limit); }
});

test('a correction that does not converge ends in the 64 bit factor, with the bytes of the 64 bit path', { skip: !simd32() }, async () => {
  const limit = setMinFlops32(0);
  try {
    const c = cell(12, 0), [x, y] = known(c), [p, q] = load(c, x, y), a = new EnvelopeLU(c.pat), b = new EnvelopeLU(c.pat);
    setPrecision('double'); b.factor(c.re, c.im); setPrecision('auto');
    const want = b.solve(p, q);
    const { value, precision } = await withPrecisionRecord(() => {
      a.factor(c.re, c.im);
      (a as unknown as { f32: { mem: { H: Float32Array } } }).f32.mem.H.fill(NaN);
      const first = a.solve(p, q); a.factor(c.re, c.im);
      return [first, a.solve(p, q)];
    });
    assert.deepEqual(value, [want, want]);
    assert.deepEqual([precision!.single, precision!.double, precision!.fallback, precision!.bits], [1, 2, 2, 'mixed']);
  } finally { setMinFlops32(limit); setPrecision('auto'); }
});
