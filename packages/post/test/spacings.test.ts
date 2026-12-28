// SPDX-License-Identifier: GPL-3.0-or-later
// Spacings of eigenfrequencies: smooth count of a rectangle against area and perimeter, statistics of independent levels
// and of random symmetric matrices, histogram.
import test from 'node:test';
import assert from 'node:assert/strict';
import { density, independentLevels, levelSpacings, wignerLevels } from '../src/index.ts';
import { symEig } from '../../physics/src/wave2d/dense.ts';
import { seededRandom } from '@amp/core/la/arnoldi';

const share = (s: ArrayLike<number>, below: number) => Array.from(s).filter((x) => x < below).length / s.length;

test('rectangle fixed on its rim: the fitted count has the area and the perimeter in it, and the spacings are those of independent levels', () => {
  // sides chosen so that no two levels are equal
  const a = 1, b = Math.sqrt((1 + Math.sqrt(5)) / 2), k: number[] = [];
  for (let m = 1; m < 120; m++) for (let n = 1; n < 150; n++) k.push(Math.PI * Math.hypot(m / a, n / b));
  k.sort((x, y) => x - y);
  const list = k.slice(0, 3000), top = list.at(-1)!, r = levelSpacings(list, 2);
  const area = (a * b * top * top) / (4 * Math.PI), rim = (2 * (a + b) * top) / (4 * Math.PI);
  assert.ok(Math.abs(r.smooth[2]! / area - 1) < 0.01, `area term ${r.smooth[2]} against ${area}`);
  assert.ok(Math.abs(-r.smooth[1]! / rim - 1) < 0.1, `perimeter term ${r.smooth[1]} against ${-rim}`);
  assert.ok(Math.abs(share(r.s, 0.5) - (1 - Math.exp(-0.5))) < 0.03, `share below half the mean: ${share(r.s, 0.5)}`);
});

test('random symmetric matrix: few small spacings, as in the formula of Wigner', () => {
  const n = 400, rnd = seededRandom(5), A = new Float64Array(n * n), g = () => Math.sqrt(-2 * Math.log(1 - (rnd() + 1) / 2 + 1e-300)) * Math.cos(Math.PI * rnd());
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) A[i * n + j] = A[j * n + i] = g() * (i === j ? Math.SQRT2 : 1);
  // the middle of the spectrum, where the level density is smooth, moved to positive numbers
  const d = Array.from(symEig(A, n).d).sort((x, y) => x - y).slice(100, 300), r = levelSpacings(d.map((x) => x - d[0]! + 1), 2);
  assert.ok(share(r.s, 0.25) < 0.1, `share below a quarter: ${share(r.s, 0.25)} (formula 0.048, independent levels 0.22)`);
});

test('histogram: area 1, formulas have area and mean 1, short lists are refused', () => {
  const h = density([0.1, 0.3, 0.3, 1.2], 0.25);
  assert.deepEqual([...h], [1, 2, 0, 0, 1]);
  for (const p of [independentLevels, wignerLevels]) { let a = 0, m = 0; for (let i = 0; i < 40000; i++) { const s = (i + 0.5) * 1e-3; a += p(s) * 1e-3; m += s * p(s) * 1e-3; } assert.ok(Math.abs(a - 1) < 1e-5 && Math.abs(m - 1) < 1e-5); }
  assert.throws(() => levelSpacings([1, 2, 3], 2), /at least 50 modes/);
});
