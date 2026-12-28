// SPDX-License-Identifier: GPL-3.0-or-later
// No mode is lost (lane wave-machine-modes, 2026-12-27): equal and close eigenvalues, a shift far below soft bodies, large
// periodic cells. References: dense eigenvalues of the same matrices. Material values are test inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh } from '@amp/spec/types';
import { MODE_MAY_BE_MISSING, eigenCheckNote, shiftInvertEigen } from '../src/common/eigen.ts';
import { hermitianNegatives, SideSplit } from '../src/common/bloch-split.ts';
import { BlochReduction, PeriodicNodes, embedValues, embedding, type CVec } from '../src/common/bloch.ts';
import { boxMesh, facetsOn, nCells } from '../src/common/mesh.ts';
import { dofPattern, isoD } from '../src/coupled/assemble.ts';
import { assembleSolid, solidDofMap, solidLambdaScale } from '../src/elastic/modal.ts';
import { solveElasticBloch, type SolidBands } from '../src/elastic/bloch.ts';
import { symEig } from '../src/wave2d/dense.ts';

const random = (seed: number) => { let s = seed; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

test('two equal chains with soft links and uneven masses, shift far below: all double eigenvalues are found', () => {
  const h = 60, n = 2 * h;
  for (const free of [false, true]) for (const far of [1e2, 1e4, 1e6]) for (const seed of [1, 4, 5]) {
    const rnd = random(seed * 7919), k = Array.from({ length: h + 1 }, (_, i) => (i % 10 === 5 ? 1e-3 : 1) * (0.5 + rnd())), m = Array.from({ length: h }, () => 10 ** (-3 * rnd()));
    if (free) k[0] = k[h] = 0;
    const rowptr = new Int32Array(n + 1), col: number[] = [], K: number[] = [], M: number[] = [], A = new Float64Array(h * h);
    for (let i = 0; i < n; i++) {
      const c = i % h;
      for (const d of [-1, 0, 1]) { if (c + d < 0 || c + d >= h) continue; const v = d === 0 ? k[c]! + k[c + 1]! : -(d < 0 ? k[c]! : k[c + 1]!); col.push(i + d); K.push(v); M.push(d === 0 ? m[c]! : 0); if (i < h) A[i * h + i + d] = v / Math.sqrt(m[c]! * m[c + d]!); }
      rowptr[i + 1] = col.length;
    }
    const ref = Array.from(symEig(A, h).d).slice(0, 5), r = shiftInvertEigen({ pat: { n, rowptr, colidx: Int32Array.from(col), nnz: col.length }, K: Float64Array.from(K), M: Float64Array.from(M), sigma: -far * ref[4]!, nWant: 10, kPsd: true, tol: 1e-11, blockSize: 4, maxBasis: 40 });
    ref.forEach((l, i) => { for (const j of [0, 1]) assert.ok(Math.abs(r.lambda[2 * i + j]! - l) < 1e-7 * Math.max(l, ref[1]!), `free ${free}, shift ${far}, seed ${seed}: ${r.lambda} for ${ref}`); });
    assert.equal(r.stats.check!.status, 'pass');
  }
});

test('a search that does not settle, or a count that finds more, is said in plain words; a complete list says nothing', () => {
  const c = (o: object) => eigenCheckNote({ status: 'pass', intervals: [], attempts: 1, checkMs: 0, ...o } as Parameters<typeof eigenCheckNote>[0]);
  assert.equal(c({}), null);
  assert.equal(c({ status: 'retried', attempts: 2 }), null);
  assert.ok(c({ status: 'missed', attempts: 4, intervals: [{ lo: 0, hi: 1, count: 7, found: 5 }] })!.startsWith(MODE_MAY_BE_MISSING));
  assert.match(c({ status: 'missed', attempts: 4, intervals: [{ lo: 0, hi: 1, count: 7, found: 5 }] })!, /2 more must lie among those listed/);
  assert.ok(c({ status: 'skipped', reason: 'factor 9e9 stored entries' })!.startsWith(MODE_MAY_BE_MISSING));
  // two restarts are not enough here: values are returned, never as a complete list
  const n = 400, rowptr = Int32Array.from({ length: n + 1 }, (_, i) => i), K = Float64Array.from({ length: n }, (_, i) => 1 + 1e-7 * i);
  const r = shiftInvertEigen({ pat: { n, rowptr, colidx: Int32Array.from({ length: n }, (_, i) => i), nnz: n }, K, M: new Float64Array(n).fill(1), sigma: 0.5, nWant: 6, maxRestarts: 0 });
  assert.equal(r.stats.check!.status, 'missed');
  // unknowns that no element uses do not keep the count from being made
  const hole = (v: Float64Array) => v.map((x, i) => (i % 5 === 2 ? 0 : x)), e = shiftInvertEigen({ pat: { n, rowptr, colidx: Int32Array.from({ length: n }, (_, i) => i), nnz: n }, K: hole(K.map((_, i) => 1 + i)), M: hole(new Float64Array(n).fill(1)), sigma: 50.3, nWant: 6 });
  assert.equal(e.stats.check!.status, 'pass');
  assert.deepEqual(Array.from(e.lambda, Math.round), [47, 49, 50, 51, 52, 54]);
});

test('negative eigenvalues of a Hermitian matrix by pivots', () => {
  const rnd = random(5), n = 14;
  for (let t = 0; t < 20; t++) {
    const R = new Float64Array(n * n), I = new Float64Array(n * n), E = new Float64Array(4 * n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { const a = rnd() - 0.5 + (i === j ? (t - 10) / 5 : 0), b = i === j ? 0 : rnd() - 0.5; R[i * n + j] = R[j * n + i] = a; I[i * n + j] = b; I[j * n + i] = -b; }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { E[2 * n * i + j] = E[2 * n * (n + i) + n + j] = R[i * n + j]!; E[2 * n * i + n + j] = -I[i * n + j]!; E[2 * n * (n + i) + j] = I[i * n + j]!; }
    assert.equal(2 * hermitianNegatives(R, I, n)!, symEig(E, 2 * n).d.filter((l) => l < 0).length);
  }
});

type Mat = (x: number, y: number, z: number) => [number, number] | null;
/** Box cell with E and rho by place; null: empty. */
function cell(o: Parameters<typeof boxMesh>[0], mat: Mat) {
  const m = boxMesh(o), nc = nCells(m), npc = m.cells.conn.length / nc, E = new Float64Array(nc).fill(NaN), rho = new Float64Array(nc), mask = new Uint8Array(nc);
  for (let e = 0; e < nc; e++) { const c = [0, 0, 0]; for (let a = 0; a < 4; a++) for (let d = 0; d < 3; d++) c[d]! += m.nodes[3 * m.cells.conn[npc * e + a]! + d]! / 4; const r = mat(c[0]!, c[1]!, c[2]!); if (r) { E[e] = r[0]; rho[e] = r[1]; mask[e] = 1; } }
  return { mesh: m, model: '3d' as const, E, rho, mask, nu: new Float64Array(nc).fill(0.3), bcs: [] };
}
const side = (d: string) => ({ id: d, select: [`bnd:box.${d}min`, `bnd:box.${d}max`] });
/** All frequencies (Hz) at one wavevector from the dense matrices, and the split solver of the cell. */
function dense(c: ReturnType<typeof cell>, k: number[]) {
  const m: Mesh = c.mesh, { dm, active } = solidDofMap(m, c.mask), pat = dofPattern(m, dm), K = new Float64Array(pat.nnz), M = new Float64Array(pat.nnz), D = (e: number) => isoD('3d', c.E[e]!, 0.3);
  assembleSolid({ mesh: m, model: '3d', mask: c.mask, D, rho: c.rho, uDof: dm.map, pat, K, M });
  const pm = new PeriodicNodes(m, ['x', 'y'].slice(0, k.length).map((d) => ({ id: d, facets: facetsOn(m, side(d).select) }))), red = new BlochReduction(m, pm, pat, Uint8Array.from({ length: 3 * active.length }, (_, i) => (active[Math.floor(i / 3)] ? 0 : 1)), 3), ph = pm.phases(pm.kFromReduced(k));
  const em = embedding(red.pat), n = 2 * red.n, full = (v: CVec): Float64Array => { const x = embedValues(em, v), A = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let q = em.pat.rowptr[i]!; q < em.pat.rowptr[i + 1]!; q++) A[i * n + em.pat.colidx[q]!] = x[q]!; return A; };
  // L^-1 K L^-T with M = L L^T
  const L = full(red.reduce(pat, M, null, ph)), A = full(red.reduce(pat, K, null, ph));
  for (let j = 0; j < n; j++) for (let i = j; i < n; i++) { let s = L[i * n + j]!; for (let q = 0; q < j; q++) s -= L[i * n + q]! * L[j * n + q]!; L[i * n + j] = i === j ? Math.sqrt(s) : s / L[j * n + j]!; }
  for (let pass = 0; pass < 2; pass++) {
    for (let c2 = 0; c2 < n; c2++) for (let i = 0; i < n; i++) { let s = A[i * n + c2]!; for (let q = 0; q < i; q++) s -= L[i * n + q]! * A[q * n + c2]!; A[i * n + c2] = s / L[i * n + i]!; }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const t = A[i * n + j]!; A[i * n + j] = A[j * n + i]!; A[j * n + i] = t; }
  }
  const l = symEig(A, n).d.filter((_, i) => i % 2 === 0), sigma = -0.01 * solidLambdaScale(m, c.mask, D, c.rho, 6), at = (t: number) => K.map((v, q) => v - t * M[q]!);
  return { l, f: Array.from(l, (v) => Math.sqrt(Math.max(0, v)) / (2 * Math.PI)), split: new SideSplit(red, pat, at(sigma)), at, ph };
}
const bands = async (c: ReturnType<typeof cell>, ks: number[][], nModes: number, split: boolean) => {
  const s = await solveElasticBloch({ ...c, nModes, split, periodic: ['x', 'y'].slice(0, ks[0]!.length).map(side), path: { kPath: ks.map((k, i) => ({ label: `P${i}`, k })), interpolate: 0 } });
  return { f: (s as unknown as { wave2d: { bands: SolidBands } }).wave2d.bands.f, notes: (s as { notes?: string[] }).notes ?? [] };
};

test('soft arm on a stiff strip, one cell: both solvers give the dense frequencies; the count below any value is right', async () => {
  // a strip along x, an arm a million times softer, a weight at its end
  const c = cell({ x: [0, 0.02], y: [0, 0.12], z: [0, 0.002], nx: 2, ny: 6, nz: 1, cell: 'tet4' }, (_x, y) => (y < 0.02 ? [2e11, 8000] : y < 0.1 ? [2e5, 100] : [2e11, 8000]));
  const k = [0.17], d = dense(c, k);
  for (const split of [false, true]) {
    const r = await bands(c, [k], 8, split);
    r.f[0]!.forEach((v, i) => assert.ok(Math.abs(v / d.f[i]! - 1) < 1e-5, `split ${split}, mode ${i}: ${v} for ${d.f[i]}`));
    assert.ok(!r.notes.some((n) => n.startsWith(MODE_MAY_BE_MISSING)));
  }
  for (const i of [0, 1, 4, 9, 20]) assert.equal(d.split.below(d.at((d.l[i]! + d.l[i + 1]!) / 2), d.ph), i + 1);
});

test('equal posts on a plate: every one of many equal modes is there, in both solvers, over the wavevector', async () => {
  const post = (v: number) => Math.floor(v * 6) % 3 === 1;
  const c = cell({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 6, ny: 6, nz: 4, cell: 'tet4' }, (x, y, z) => (z < 0.25 ? [1e12, 8000] : post(x) && post(y) ? [1e9, 1000] : null)), ks = [[0.11, 0.2], [0.21, 0.37], [0.3, 0.45]];
  const a = await bands(c, ks, 14, false), b = await bands(c, ks, 14, true);
  for (const r of [a, b]) assert.ok(!r.notes.some((n) => n.startsWith(MODE_MAY_BE_MISSING)));
  a.f.forEach((l, i) => l.forEach((v, j) => assert.ok(Math.abs(b.f[i]![j]! / v - 1) < 1e-8, `k ${i} mode ${j}: ${v} ${b.f[i]![j]}`)));
  // four posts bend in two directions: eight modes close together at every wavevector, and none jumps
  for (const l of b.f) assert.ok(l[7]! / l[0]! < 1.2 && l[8]! / l[7]! > 1.2, `${l}`);
  for (let i = 1; i < 3; i++) for (let j = 0; j < 8; j++) assert.ok(Math.abs(b.f[i]![j]! / b.f[i - 1]![j]! - 1) < 0.02);
});
