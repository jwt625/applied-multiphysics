// SPDX-License-Identifier: GPL-3.0-or-later
// 3D electromagnetic waves in a periodic cell against closed forms (lane em-bands-3d, 2026-12-28). Permittivities are test inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells } from '../src/common/mesh.ts';
import { solveEmCell, type EmBands, type EmCellProblem, type EmCellSolution } from '../src/em3d/bloch.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { folded, roots, worst } from './solid-bloch-common.ts';

const C0 = 299792458, SIZE: [number, number, number] = [1, 0.8, 0.7];
const pair = (a: string) => [`bnd:box.${a}min`, `bnd:box.${a}max`];
type Set = Partial<EmCellProblem> & { n: [number, number, number]; size?: [number, number, number]; eps?: (x: number, y: number, z: number) => number };
async function cell(o: Set): Promise<EmCellSolution & { bands: EmBands }> {
  const [x, y, z] = o.size ?? SIZE, mesh = boxMesh({ x: [0, x], y: [0, y], z: [0, z], nx: o.n[0], ny: o.n[1], nz: o.n[2], cell: 'tet4' }), nT = nCells(mesh);
  const at = (t: number) => [0, 1, 2].map((d) => [0, 1, 2, 3].reduce((s, a) => s + mesh.nodes[3 * mesh.cells.conn[4 * t + a]! + d]! / 4, 0)) as [number, number, number];
  const s = await solveEmCell({ order: 2, muR: new Float64Array(nT).fill(1), pec: [], periodic: ['x', 'y', 'z'].map((a) => ({ id: a, select: pair(a) })), nModes: 6, epsR: Float64Array.from({ length: nT }, (_, t) => o.eps?.(...at(t)) ?? 1), ...o, mesh });
  return Object.assign(s, { bands: (s as unknown as { wave2d: { bands: EmBands } }).wave2d.bands });
}
const along = (...k: number[][]) => ({ kPath: k.map((v, i) => ({ label: `P${i}`, k: v })), interpolate: 0 });
/** Every list was counted: gradients and modes below a value together are the eigenvalues there. */
const counted = (s: EmCellSolution) => { for (const c of s.detail.check) assert.ok(c && (c.status === 'pass' || c.status === 'retried') && c.intervals.length > 0, JSON.stringify(c)); assert.equal(s.warnings, undefined); };
/** c |k + G| / (2 pi), two polarisations each. */
const empty = (k: number[], n: number, size = SIZE): number[] => {
  const out: number[] = [], R = [-2, -1, 0, 1, 2];
  for (const a of R) for (const b of R) for (const c of R) { const f = C0 * Math.hypot((k[0]! + a) / size[0], (k[1]! + b) / size[1], (k[2]! + c) / size[2]); out.push(f, f); }
  return out.sort((p, q) => p - q).slice(0, n);
};

test('empty cell: c |k + G| for general and degenerate wavevectors, error falls with h^4', async () => {
  const ks = [[0, 0, 0], [0.21, 0.13, 0.34], [0.5, 0, 0], [0.5, 0.5, 0.5]], err: number[] = [];
  for (const n of [2, 4]) {
    const s = await cell({ n: [n, n, n], path: along(...ks), nModes: n === 2 ? 6 : 10 });
    counted(s);
    const e = ks.map((k, i) => { const r = empty(k, 6), f = s.bands.f[i]!; r.forEach((v, b) => { if (v === 0) assert.equal(f[b], 0); }); return worst(f.slice(0, 6).filter((_, b) => r[b]), r.filter((v) => v)); });
    err.push(Math.max(...e));
    assert.deepEqual(s.detail.statics, [3, 0, 0, 0]);
    assert.ok(s.detail.divergence < 1e-8, `gradients left: ${s.detail.divergence}`);
    assert.ok(s.detail.gradients[0] === s.detail.gradients[1]! - 1, 'the constant potential gives no field at the zone centre only');
  }
  assert.ok(err[1]! < 3e-3 && err[0]! / err[1]! > 9, `errors ${err}`);
});

test('metal box: closed form with every multiple mode, error falls with h^4', async () => {
  const S = SIZE, ref: number[] = [];
  for (let l = 0; l < 4; l++) for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) {
    const zeros = [l, m, n].filter((v) => !v).length;
    if (zeros < 2) for (let q = 0; q < (zeros ? 1 : 2); q++) ref.push((C0 / 2) * Math.hypot(l / S[0], m / S[1], n / S[2]));
  }
  ref.sort((a, b) => a - b);
  const err: number[] = [];
  for (const n of [3, 6]) { const s = await cell({ n: [n, n, n], periodic: [], pec: ['x', 'y', 'z'].flatMap(pair), nModes: 6 }); counted(s); err.push(worst([0, 1, 2, 3, 4, 5].map((b) => s.scalars[`f_${b}`]!.value), ref.slice(0, 6))); }
  assert.ok(err[1]! < 1e-3 && err[0]! / err[1]! > 9, `errors ${err}`);
  const one = await cell({ n: [8, 8, 8], order: 1, periodic: [], pec: ['x', 'y', 'z'].flatMap(pair), nModes: 6 });
  assert.ok(worst([0, 1, 2, 3, 4, 5].map((b) => one.scalars[`f_${b}`]!.value), ref.slice(0, 6)) < 8e-3, 'order 1');
});

test('metal walls beside periodic sides: rectangular guide, and plates with their wave that starts at 0 Hz', async () => {
  const S = SIZE, k = 0.3, guide: number[] = [], plates: number[] = [];
  for (let g = -2; g < 3; g++) for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) if (m || n) for (let q = 0; q < (m && n ? 2 : 1); q++) guide.push(C0 * Math.hypot((k + g) / S[0], m / 2 / S[1], n / 2 / S[2]));
  for (let g = -2; g < 3; g++) for (let h = -2; h < 3; h++) for (let n = 0; n < 4; n++) for (let q = 0; q < (n ? 2 : 1); q++) plates.push(C0 * Math.hypot((k + g) / S[0], h / S[1], n / 2 / S[2]));
  const per = (...a: string[]) => a.map((x) => ({ id: x, select: pair(x) })), n: [number, number, number] = [4, 4, 4];
  const a = await cell({ n, periodic: per('x'), pec: ['y', 'z'].flatMap(pair), path: along([k]) }), b = await cell({ n, periodic: per('x', 'y'), pec: pair('z'), path: along([0, 0], [k, 0]) });
  counted(a); counted(b);
  assert.ok(worst(a.bands.f[0]!, guide.sort((x, y) => x - y).slice(0, 6)) < 2e-3, `${a.bands.f[0]}`);
  assert.ok(worst(b.bands.f[1]!, plates.sort((x, y) => x - y).slice(0, 6)) < 2e-3, `${b.bands.f[1]}`);
  // at the zone centre the uniform field between the plates is the end of that wave
  assert.deepEqual([b.detail.statics, b.bands.f[0]!.filter((v) => v === 0).length], [[1, 0], 1]);
});

test('layers of two materials: transfer matrix of both polarisations, along the layers and across', async () => {
  const eps = [11.7, 1], d = [0.3, 0.7], size: [number, number, number] = [0.25, 0.25, 1], kx = 0.2 / size[0];
  /** cos(K) = cos a cos b - (z + 1 / z) / 2 sin a sin b, z the ratio of k_z (E along the layers) or of k_z / eps; written free of roots of negative numbers */
  const ref = (kz: number, par: number): number[] => ['s', 'p'].flatMap((pol) => roots((f) => {
    const q2 = eps.map((e) => (2 * Math.PI) ** 2 * (e * (f / C0) ** 2 - par * par));
    const cs = q2.map((v, i) => (v >= 0 ? Math.cos(Math.sqrt(v) * d[i]!) : Math.cosh(Math.sqrt(-v) * d[i]!))), sn = q2.map((v, i) => (v > 0 ? Math.sin(Math.sqrt(v) * d[i]!) / Math.sqrt(v) : v < 0 ? Math.sinh(Math.sqrt(-v) * d[i]!) / Math.sqrt(-v) : d[i]!));
    const w = pol === 's' ? [1, 1] : eps;
    return cs[0]! * cs[1]! - 0.5 * ((w[1]! / w[0]!) * q2[0]! + (w[0]! / w[1]!) * q2[1]!) * sn[0]! * sn[1]! - Math.cos(2 * Math.PI * kz);
  }, 1e5, 4e8, 4000, 8)).sort((a, b) => a - b);
  const s = await cell({ n: [2, 2, 20], size, eps: (_x, _y, z) => (z < d[0]! ? eps[0]! : eps[1]!), path: along([0, 0, 0.5], [0.2, 0, 0.3]), nModes: 5 });
  counted(s);
  const e = [worst(s.bands.f[0]!, ref(0.5, 0).slice(0, 5)), worst(s.bands.f[1]!, ref(0.3, kx).slice(0, 5))];
  assert.ok(Math.max(...e) < 1e-3, `${e}`);
});

test('symmetry walls: electric and magnetic half cells together give the modes of the full cell', async () => {
  const size: [number, number, number] = [1, 1, 1], block = (z0: number) => (x: number, y: number, z: number) => (Math.abs(x - 0.5) < 0.25 && Math.abs(y - 0.5) < 0.25 && Math.abs(z - z0) < 0.25 ? 6 : 1), k = [0.5, 0.2];
  const full = await cell({ n: [4, 4, 4], size, eps: block(0.5), path: along([...k, 0]), nModes: 6 });
  const half = (pec: string[]) => cell({ n: [4, 4, 2], size: [1, 1, 0.5], eps: block(0), periodic: ['x', 'y'].map((a) => ({ id: a, select: pair(a) })), pec, path: along(k), nModes: 6 });
  const e = await half(pair('z')), m = await half([]);
  for (const s of [full, e, m]) counted(s);
  const both = [...e.bands.f[0]!, ...m.bands.f[0]!].sort((a, b) => a - b).slice(0, 6);
  assert.ok(worst(both, full.bands.f[0]!) < 5e-4, `${both} ${full.bands.f[0]}`);
});

/** Cell of a triangular lattice, 1 mm period, as a whole model. */
const rhomb = (o: { eps?: object; bcs?: object[]; study?: object } = {}): Record<string, unknown> => ({
  schema: 'amp-spec/0', id: 'c', title: 'c', mesh: { size: { hmax: '0.3 mm' } },
  geometry: { dim: 3, features: [{ id: 'r', type: 'polygon', settings: { points: [['0 mm', '0 mm'], ['1 mm', '0 mm'], ['1.5 mm', `${Math.sqrt(3) / 2} mm`], ['0.5 mm', `${Math.sqrt(3) / 2} mm`]] } }, { id: 's', type: 'extrude', settings: { layers: [{ id: 'l', thickness: '0.5 mm', sketch: ['r'], nz: 2 }] } }] },
  materials: [{ id: 'air', select: ['dom:s'], override: { eps_r: 1, mu_r: 1, ...o.eps } }],
  physics: [{ id: 'em', type: 'emw', select: ['dom:s'], bcs: o.bcs ?? [{ id: 'p1', type: 'periodic', select: ['bnd:r.e3', 'bnd:r.e1'] }, { id: 'p2', type: 'periodic', select: ['bnd:r.e0', 'bnd:r.e2'] }, { id: 'p3', type: 'periodic', select: ['bnd:s.bottom', 'bnd:s.top'] }] }],
  studies: [{ id: 'st', physics: ['em'], type: 'bands', settings: { kPath: [{ label: 'K', k: [2 / 3, 1 / 3, 0] }, { label: 'P', k: [0.1, 0.35, 0.2] }], interpolate: 0, nBands: 8 }, ...o.study }],
});

test('a whole model on a triangular lattice: three waves of equal frequency at K, fields repeat with their factor', async () => {
  const p = await prepareRun(rhomb()), s = await runStudy(p) as unknown as EmCellSolution & { wave2d: { bands: EmBands } }, b = s.wave2d.bands;
  counted(s);
  b.kReduced.forEach((k, i) => { const e = worst(b.f[i]!, folded(b.lattice.b, k, () => [C0, C0], 8)); assert.ok(e < 3e-3, `${k}: ${e}`); });
  assert.ok(b.f[0]![5]! / b.f[0]![0]! - 1 < 3e-3, 'three waves of two polarisations');
  // E on the side of the second pair against E on the first
  const get = (n: string) => s.fields.find((f) => f.name === n && f.step === 8)!.data, re = get('E_re'), im = get('E_im'), x = p.mesh.nodes, nn = x.length / 3;
  let seen = 0;
  for (let v = 0; v < nn; v++) if (Math.abs(x[3 * v + 1]!) < 1e-9) for (let w = 0; w < nn; w++) if (Math.abs(x[3 * w]! - x[3 * v]! - 0.5e-3) + Math.abs(x[3 * w + 1]! - Math.sqrt(0.75) * 1e-3) + Math.abs(x[3 * w + 2]! - x[3 * v + 2]!) < 1e-9) {
    const c = Math.cos(2 * Math.PI * 0.35), d = -Math.sin(2 * Math.PI * 0.35); seen++;
    for (let a = 0; a < 3; a++) assert.ok(Math.hypot(re[3 * w + a]! - c * re[3 * v + a]! + d * im[3 * v + a]!, im[3 * w + a]! - c * im[3 * v + a]! - d * re[3 * v + a]!) < 1e-9, `node ${v}`);
  }
  assert.ok(seen > 5);
});

test('refused with a reason: loss, other conditions, a path without periodic sides', async () => {
  const why = (s: Record<string, unknown>) => studyReadiness(s as never, 'st').reasons.join('; ');
  const port = { id: 'x', type: 'scattering', select: ['bnd:s.top'] };
  assert.match(why(rhomb({ bcs: [port] })), /unsupported BC types: scattering.*needs a cell with one or more periodic/);
  assert.equal(why(rhomb()), '');
  await assert.rejects(async () => runStudy(await prepareRun(rhomb({ eps: { tan_delta: 0.01 } }))), /lossless materials only/);
});
