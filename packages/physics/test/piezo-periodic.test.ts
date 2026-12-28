// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic faces of piezoelectric bodies: surface and plate waves against partial waves, electrodes across the faces,
// two and three dimensions, doubled cells, and the driven response at a wavevector (lane transducer-cells, 2026-12-27).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, rectTriMesh, nCells } from '../src/common/mesh.ts';
import { assemblePiezo, potentialsAlone, solvePiezo, type PiezoProblem } from '../src/coupled/piezo.ts';
import { solvePiezoDriven, type PiezoDrivenProblem } from '../src/coupled/piezo-driven.ts';
import { periodicReasons } from '../src/elastic/bloch.ts';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { analyze } from '@amp/core/la/sparse';
import { restrict } from '../src/common/scalar.ts';
import { ceramic, plateWaves, surfaceWave } from './piezo-waves-common.ts';
import type { Mesh } from '@amp/spec/types';

const a = 1e-3, m0 = ceramic(0.4), cT = Math.sqrt(3e10 / 7000);
/** cell of a plate or a deep block; the upper side is split at `cuts` (shares of the width) into bnd:t0, bnd:t1, ... */
function cell(w: number, h: number, nx: number, ny: number, o: { grade?: number; cuts?: number[]; eta?: number; tanD?: number } = {}) {
  const g = o.grade ?? 1, r = rectTriMesh({ x: [0, w], y: [-h, 0], nx, ny, order: 2, ys: (s) => 1 - (1 - s) ** g }), nc = nCells(r);
  const kf = 3, boundary = Int32Array.from(r.facets.boundary), top = r.entities.boundaries.findIndex((b) => b.id === 'bnd:rect.top'), nb = r.entities.boundaries.length, cuts = o.cuts ?? [];
  if (cuts.length) for (let f = 0; f < boundary.length; f++) if (boundary[f] === top) { const x = r.nodes[2 * r.facets.conn[kf * f + 2]!]! / w; boundary[f] = nb + cuts.filter((c) => x > c).length; }
  const mesh = { ...r, facets: { ...r.facets, boundary }, entities: { ...r.entities, boundaries: [...r.entities.boundaries, ...[...cuts, 1].map((_, i) => ({ ...r.entities.boundaries[top]!, id: `bnd:t${i}` }))] } } as Mesh;
  return { mesh, model: 'plane-strain' as const, solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc).fill(1), matOf: new Int32Array(nc), mats: [ceramic(0.4, o.eta, o.tanD)], solidBcs: [] as PiezoProblem['solidBcs'], ground: [] as string[], potentials: [], floating: [] as PiezoProblem['floating'] };
}
const sides = (k: number, b = 'rect') => [{ id: 'px', select: [`bnd:${b}.left`, `bnd:${b}.right`], k }];
const freqs = (s: { steps?: { values: Float64Array } }) => [...s.steps!.values];

test('surface wave of a half space, free and shorted surface: partial waves', async () => {
  const c = cell(a / 8, 3 * a, 2, 40, { grade: 1.6 }), study = { kind: 'eigen' as const, nModes: 2 }, base = { ...c, solidBcs: [{ type: 'fixed' as const, select: ['bnd:rect.bottom'] }], periodic: sides(1 / 8), study };
  const open = freqs(await solvePiezo(base))[0]! * a, short = freqs(await solvePiezo({ ...base, ground: ['bnd:rect.top'] }))[0]! * a;
  const o = surfaceWave(m0, false, 1.04 * cT), s = surfaceWave(m0, true, 1.04 * cT);
  assert.ok(Math.abs(open / o - 1) < 1e-4 && Math.abs(short / s - 1) < 1e-4, `${open} ${o}, ${short} ${s}`);
  assert.ok(o / s - 1 > 0.005, 'the short slows the wave');
});

test('plate waves, free and shorted faces: partial waves, both signs of k, doubled cell', async () => {
  const h = 0.5 * a, k = (2 * Math.PI) / a;
  for (const shorted of [false, true]) {
    const run = async (w: number, nx: number, kx: number) => freqs(await solvePiezo({ ...cell(w, h, nx, 12), periodic: sides(kx), study: { kind: 'eigen', nModes: w > a / 3 ? 12 : 5 }, ...(shorted ? { ground: ['bnd:rect.top', 'bnd:rect.bottom'] } : {}) }));
    const f = await run(a / 4, 6, 0.25), ref = plateWaves(m0, h, k, shorted, 500, 9000).map((c) => (c * k) / (2 * Math.PI));
    for (let i = 0; i < 4; i++) assert.ok(ref.some((x) => Math.abs(f[i]! / x - 1) < 1.2e-4), `mode ${i}, shorted ${shorted}: ${f[i]} not in ${ref}`);
    const back = await run(a / 4, 6, -0.25), two = await run(a / 2, 12, 0.5);
    f.slice(0, 4).forEach((v, i) => { assert.ok(Math.abs(back[i]! / v - 1) < 1e-8); assert.ok(two.some((x) => Math.abs(x / v - 1) < 1e-8), `doubled cell lacks ${v}: ${two}`); });
  }
});

test('one electrode across the periodic faces, k = 0: same modes and admittance as in a cell where it does not touch them', async () => {
  // strip of half the width: in the middle, or cut by the faces; the crystal is uniform, so both are the same body
  const mid = cell(a, 0.4 * a, 12, 4, { cuts: [0.25, 0.75], eta: 0.02 }), cut = cell(a, 0.4 * a, 12, 4, { cuts: [0.25, 0.75], eta: 0.02 }), ground = ['bnd:rect.bottom'], periodic = sides(0);
  const inMid = { id: 's', select: ['bnd:t1'] }, atCut = { id: 's', select: ['bnd:t0', 'bnd:t2'] };
  const study = { kind: 'eigen' as const, nModes: 6 };
  const f1 = freqs(await solvePiezo({ ...mid, ground, floating: [inMid], periodic, study })), f2 = freqs(await solvePiezo({ ...cut, ground, floating: [atCut], periodic, study }));
  assert.equal(f1.filter((f) => f === 0).length, 2, 'two shifts, no turn');
  f1.forEach((f, i) => assert.ok(Math.abs(f - f2[i]!) <= 1e-6 * f1[5]!, `${f1} ${f2}`));
  const fr = [0.7 * f1[3]!, 1.01 * f1[3]!], drive = async (c: typeof mid, t: object) => solvePiezoDriven({ ...c, ground, periodic, terminals: [{ ...(t as { id: string; select: string[] }), V: 1 }], freqs: fr } as PiezoDrivenProblem);
  const y1 = await drive(mid, inMid), y2 = await drive(cut, atCut);
  for (const n of ['Y_s_re_0', 'Y_s_im_0', 'Y_s_re_1', 'Y_s_im_1']) assert.ok(Math.abs(y1.scalars[n]!.value - y2.scalars[n]!.value) < 1e-6 * y1.scalars.Y_s_abs_1!.value, n);
});

test('doubled cell with strips: driven currents double, modes are contained', async () => {
  const one = cell(a, 0.4 * a, 12, 4, { cuts: [0.25, 0.75], eta: 0.02 }), two = cell(2 * a, 0.4 * a, 24, 4, { cuts: [0.125, 0.375, 0.625, 0.875], eta: 0.02 });
  for (const k of [0, 0.2]) {
    const f = freqs(await solvePiezo({ ...one, ground: ['bnd:t1', 'bnd:rect.bottom'], periodic: sides(k), study: { kind: 'eigen', nModes: 4 } })).filter((x) => x > 0), all = freqs(await solvePiezo({ ...two, ground: ['bnd:t1', 'bnd:t3', 'bnd:rect.bottom'], periodic: sides(2 * k), study: { kind: 'eigen', nModes: 10 } }));
    f.slice(0, 2).forEach((v) => assert.ok(all.some((x) => Math.abs(x / v - 1) < 1e-7), `k ${k}: ${v} not in ${all}`));
  }
  const drive = (c: typeof one, sel: string[]) => solvePiezoDriven({ ...c, ground: ['bnd:rect.bottom'], periodic: sides(0), terminals: [{ id: 's', select: sel, V: 1 }], freqs: [2e6] });
  const x = await drive(one, ['bnd:t1']), y = await drive(two, ['bnd:t1', 'bnd:t3']);
  for (const n of ['Y_s_re', 'Y_s_im']) assert.ok(Math.abs(y.scalars[n]!.value / (2 * x.scalars[n]!.value) - 1) < 1e-8);
});

test('driven at a wavevector: poles of the admittance at the shorted modes, losses positive, the factor between the faces', async () => {
  const c = cell(a, 0.4 * a, 12, 4, { cuts: [0.25, 0.75] }), ground = ['bnd:rect.bottom'], k = 0.2;
  const f = freqs(await solvePiezo({ ...c, ground: [...ground, 'bnd:t1'], periodic: sides(k), study: { kind: 'eigen', nModes: 3 } })), d = 1e-5;
  const drive = (p: typeof c, fs: number[]) => solvePiezoDriven({ ...p, ground, periodic: sides(k), terminals: [{ id: 's', select: ['bnd:t1'], V: 1 }], freqs: fs });
  const s = await drive(c, f.flatMap((x) => [x * (1 - d), x * (1 + d)]));
  f.forEach((_, i) => { const B = [0, 1].map((j) => s.scalars[`Y_s_im_${2 * i + j}`]!.value); assert.ok(B[0]! > 0 && B[1]! < 0, `pole ${i}: ${B}`); assert.ok(Math.abs(s.scalars[`Y_s_re_${2 * i}`]!.value) < 1e-7 * Math.abs(B[0]!)); });
  const l = await drive(cell(a, 0.4 * a, 12, 4, { cuts: [0.25, 0.75], eta: 0.02 }), [f[1]!]);
  assert.ok(l.scalars.Y_s_re!.value > 0);
  const re = l.fields.find((x) => x.name === 'u_re')!.data, im = l.fields.find((x) => x.name === 'u_im')!.data, x = c.mesh.nodes, at = (X: number) => { for (let v = 0; v < x.length / 2; v++) if (Math.abs(x[2 * v]! - X) < 1e-9 && Math.abs(x[2 * v + 1]!) < 1e-9) return v; throw new Error('node'); };
  const p = at(0), q = at(a), ph = -2 * Math.PI * k;
  assert.ok(Math.hypot(re[2 * q]! - Math.cos(ph) * re[2 * p]! + Math.sin(ph) * im[2 * p]!, im[2 * q]! - Math.cos(ph) * im[2 * p]! - Math.sin(ph) * re[2 * p]!) < 1e-12 * Math.hypot(re[2 * p]!, im[2 * p]!) + 1e-30);
});

test('3D cell, periodic in two directions: the waves of the 2D plate', async () => {
  const h = 0.5 * a, mesh = boxMesh({ x: [0, a / 4], y: [-h, 0], z: [0, a / 8], nx: 2, ny: 4, nz: 1, cell: 'tet10' }), nc = nCells(mesh);
  const s = await solvePiezo({ mesh, model: '3d', solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc).fill(1), matOf: new Int32Array(nc), mats: [m0], solidBcs: [], ground: ['bnd:box.ymin', 'bnd:box.ymax'], potentials: [], floating: [],
    periodic: [{ id: 'px', select: ['bnd:box.xmin', 'bnd:box.xmax'], k: 0.25 }, { id: 'pz', select: ['bnd:box.zmin', 'bnd:box.zmax'] }], study: { kind: 'eigen', nModes: 6 } });
  const ref = plateWaves(m0, h, (2 * Math.PI) / a, true, 500, 3500).map((c) => c / a), f = freqs(s);
  // the 3D plate also has the waves that move along z, which the 2D section leaves out
  assert.ok(ref.length >= 2);
  assert.equal(ref.filter((r) => f.some((x) => Math.abs(x / r - 1) < 3e-3)).length, 2, `${ref} against ${f}`);
});

test('refused: electrodes that a wavevector does not allow, unlike sides, stationary studies', async () => {
  const c = cell(a, 0.4 * a, 4, 2, { cuts: [0.25, 0.75] }), ground = ['bnd:rect.bottom'], eigen = { kind: 'eigen' as const, nModes: 2 };
  const across = { ...c, ground, floating: [{ id: 'strip', select: ['bnd:t0', 'bnd:t2'] }], study: eigen };
  await assert.rejects(solvePiezo({ ...across, periodic: sides(0.2) }), /electrode 'strip' reaches both periodic sides/);
  await solvePiezo({ ...across, periodic: sides(1) });   // a whole number is k = 0
  await assert.rejects(solvePiezoDriven({ ...c, ground, potentials: [{ id: 'hot', select: ['bnd:t0', 'bnd:t2'], V: 1 }], terminals: [], periodic: sides(0.2), freqs: [1e6] }), /electrode 'hot' reaches both/);
  await assert.rejects(solvePiezo({ ...c, ground, floating: [{ id: 'l', select: ['bnd:t0'] }, { id: 'r', select: ['bnd:t2'] }], study: eigen, periodic: sides(0) }), /touch each other across/);
  await assert.rejects(solvePiezo({ ...c, ground, study: { kind: 'stationary' }, periodic: sides(0) }), /eigen and frequency/);
  await assert.rejects(solvePiezo({ ...c, ground, solidBcs: [{ type: 'fixed', select: ['bnd:rect.left'] }], study: eigen, periodic: sides(0) }), /one periodic side only/);
});

test('equal plates side by side at a long wave: every mode as often as there are plates, near the search frequency', async () => {
  // rows 1, 3, 5 are empty, so four equal plates move without each other
  const run = async (n: number, nModes: number) => {
    const m = rectTriMesh({ x: [0, 0.5 * a], y: [0, 0.3 * a * (2 * n - 1)], nx: 2, ny: 2 * n - 1, order: 1 }), nc = nCells(m), on = new Uint8Array(nc);
    for (let e = 0; e < nc; e++) { let y = 0; for (let i = 0; i < 3; i++) y += m.nodes[2 * m.cells.conn[3 * e + i]! + 1]! / 3; on[e] = Math.floor(y / (0.3 * a)) % 2 ? 0 : 1; }
    const s = await solvePiezo({ mesh: m, model: 'plane-strain', solid: on, dielectric: on, matOf: new Int32Array(nc), mats: [m0], solidBcs: [], ground: [], potentials: [], floating: [], periodic: sides(1e-3), study: { kind: 'eigen', nModes, shiftHz: 2.8e6 } });
    assert.equal(s.warnings, undefined);
    return freqs(s);
  };
  const one = await run(1, 4), four = await run(4, 11);
  // the shear waves at a few Hz carry the rounding of the stiffness; they count, their value does not
  assert.equal(four.filter((f) => f < 100).length, 4, `${four}`);
  four.forEach((f, i) => { const r = one[Math.floor(i / 4)]!; assert.ok(f < 100 ? r < 100 : Math.abs(f / r - 1) < 1e-6, `${four} against ${one}`); });
});

test('a sector of a ring has no potential and no driving: refused, not ignored', async () => {
  const c = cell(a, 0.4 * a, 4, 2), periodic = [{ id: 'p', select: ['bnd:rect.left', 'bnd:rect.right'], m: 1 }], ground = ['bnd:rect.bottom'];
  await assert.rejects(solvePiezo({ ...c, ground, periodic, study: { kind: 'eigen', nModes: 2 } }), /azimuthal number m is solved for the modes of a solid alone/);
  await assert.rejects(solvePiezoDriven({ ...c, ground, terminals: [], periodic, freqs: [1e6] }), /azimuthal number m/);
  assert.match(periodicReasons({ study: 'frequency', axisym: false, periodic: 1, sector: true }).join(), /azimuthal number m is solved for the modes/);
});

test('below 0 the factor has as many negative pivots as there are potentials; not claimed for a stiffness that is not positive', () => {
  const c = cell(a, 0.4 * a, 4, 2, { cuts: [0.25, 0.75] }), base = { ...c, study: { kind: 'eigen' as const, nModes: 2 } };
  for (const p of [{ ...base, ground: ['bnd:rect.bottom'] }, { ...base, ground: ['bnd:rect.bottom'], floating: [{ id: 's', select: ['bnd:t1'] }], solidBcs: [{ type: 'fixed' as const, select: ['bnd:rect.bottom'] }] }] as PiezoProblem[]) {
    const s = assemblePiezo(p), free = Uint8Array.from(s.fixed, (f) => (f ? 0 : 1)), K = restrict(s.pat, s.K, free), M = restrict(s.pat, s.M, free), n = potentialsAlone(p, s.map, free, 3);
    assert.ok(n! > 0 && n! < K.pat.n);
    // values of the same size: V in units of 1e10 V/m
    const d = Float64Array.from({ length: K.pat.n }, (_, i) => { for (let q = K.pat.rowptr[i]!; q < K.pat.rowptr[i + 1]!; q++) if (K.pat.colidx[q] === i) return 1 / Math.sqrt(Math.abs(K.val[q]!)); return 1; });
    for (const theta of [-1e10, -1e13, -1e16]) {
      const A = new Float64Array(K.pat.nnz);
      for (let i = 0; i < K.pat.n; i++) for (let q = K.pat.rowptr[i]!; q < K.pat.rowptr[i + 1]!; q++) A[q] = d[i]! * d[K.pat.colidx[q]!]! * (K.val[q]! - theta * M.val[q]!);
      const r = new SupernodalLDLT(analyze(K.pat)).factor(A);
      assert.equal(Number(r.nNeg), n, `theta ${theta}`);
    }
  }
  const odd = { ...m0, C: m0.C.map((r, i) => r.map((v, j) => (i === 3 && j === 3 ? -v : v))) }, p = { ...base, mats: [odd], ground: ['bnd:rect.bottom'] } as PiezoProblem, s = assemblePiezo(p);
  assert.equal(potentialsAlone(p, s.map, Uint8Array.from(s.fixed, (f) => (f ? 0 : 1)), 3), undefined);
});
