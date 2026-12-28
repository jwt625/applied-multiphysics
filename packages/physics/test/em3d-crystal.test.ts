// SPDX-License-Identifier: GPL-3.0-or-later
// Crystals with two permittivities in a periodic cell of 3D electromagnetic waves (lane ln-mirror-cell, 2026-12-28): uniform cell
// against the ordinary and the extraordinary wave, layers against a 4 x 4 transfer matrix, a turned crystal in a turned cell,
// and the model path. Permittivities are test inputs unless a material file is named.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells } from '../src/common/mesh.ts';
import { solveCavity } from '../src/em3d/index.ts';
import { solveEmCell, type EmBands, type EmCellProblem, type EmCellSolution } from '../src/em3d/bloch.ts';
import { prepareRun, runStudy } from '../src/index.ts';
import { worst } from './solid-bloch-common.ts';

const C0 = 299792458, OMEGA = 2 * Math.PI;
type V3 = [number, number, number];
const pair = (a: string) => [`bnd:box.${a}min`, `bnd:box.${a}max`];
/** eps_perp I + (eps_par - eps_perp) c c^T, c the crystal axis */
const uni = (perp: number, par: number, c: V3): number[] => { const n = Math.hypot(...c), u = c.map((v) => v / n); return [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => (i === j ? perp : 0) + (par - perp) * u[i]! * u[j]!)); };
type Set = Partial<EmCellProblem> & { n: V3; size: V3; eps: number[][]; of?: (x: number, y: number, z: number) => number };
async function cell(o: Set): Promise<EmCellSolution & { bands: EmBands }> {
  const [x, y, z] = o.size, mesh = boxMesh({ x: [0, x], y: [0, y], z: [0, z], nx: o.n[0], ny: o.n[1], nz: o.n[2], cell: 'tet4' }), nT = nCells(mesh);
  const at = (t: number) => [0, 1, 2].map((d) => [0, 1, 2, 3].reduce((s, a) => s + mesh.nodes[3 * mesh.cells.conn[4 * t + a]! + d]! / 4, 0)) as V3;
  const s = await solveEmCell({ order: 2, muR: new Float64Array(nT).fill(1), pec: [], periodic: ['x', 'y', 'z'].map((a) => ({ id: a, select: pair(a) })), nModes: 6, epsR: new Float64Array(nT).fill(NaN), tensors: { of: Int32Array.from({ length: nT }, (_, t) => o.of?.(...at(t)) ?? 0), eps: o.eps }, ...o, mesh });
  for (const c of s.detail.check) assert.ok(c && (c.status === 'pass' || c.status === 'retried') && c.intervals.length > 0, JSON.stringify(c));
  assert.ok(s.detail.divergence < 1e-8);
  return Object.assign(s, { bands: (s as unknown as { wave2d: { bands: EmBands } }).wave2d.bands });
}
const along = (...k: number[][]) => ({ kPath: k.map((v, i) => ({ label: `P${i}`, k: v })), interpolate: 0 });

test('uniform crystal, turned axis: ordinary and extraordinary wave, error falls with h^4', async () => {
  const S: V3 = [1, 0.8, 0.7], perp = 5, par = 3, c: V3 = [0.3, 0.8, 0.52], cn = Math.hypot(...c), ks: V3[] = [[0.21, 0.13, 0.34], [0.5, 0, 0], [0.1, 0.45, 0.2]], R = [-2, -1, 0, 1, 2], err: number[] = [];
  const ref = (k: V3): number[] => {
    const out: number[] = [];
    for (const a of R) for (const b of R) for (const d of R) { const q = [(k[0] + a) / S[0], (k[1] + b) / S[1], (k[2] + d) / S[2]], q2 = q.reduce((s, v) => s + v * v, 0), l = q.reduce((s, v, i) => s + (v * c[i]!) / cn, 0) ** 2; out.push(C0 * Math.sqrt(q2 / perp), C0 * Math.sqrt(l / perp + (q2 - l) / par)); }
    return out.sort((p, q) => p - q).slice(0, 6);
  };
  for (const n of [2, 4]) { const s = await cell({ n: [n, n, n], size: S, eps: [uni(perp, par, c)], path: along(...ks) }); err.push(Math.max(...ks.map((k, i) => worst(s.bands.f[i]!, ref(k))))); }
  assert.ok(err[1]! < 3e-3 && err[0]! / err[1]! > 9, `errors ${err}`);
});

/** Determinant of a complex n x n matrix [re, im]. */
function det(A: Array<Array<[number, number]>>): [number, number] {
  const M = A.map((r) => r.map((v) => [...v] as [number, number])), n = M.length; let d: [number, number] = [1, 0];
  const mul = (a: [number, number], b: [number, number]): [number, number] => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.hypot(...M[r]![i]!) > Math.hypot(...M[p]![i]!)) p = r;
    if (p !== i) { [M[i], M[p]] = [M[p]!, M[i]!]; d = [-d[0], -d[1]]; }
    const v = M[i]![i]!, m = v[0] ** 2 + v[1] ** 2; d = mul(d, v); if (!m) return [0, 0];
    for (let r = i + 1; r < n; r++) { const f = mul(M[r]![i]!, [v[0] / m, -v[1] / m]); for (let c = i; c < n; c++) { const t = mul(f, M[i]![c]!); M[r]![c]![0] -= t[0]; M[r]![c]![1] -= t[1]; } }
  }
  return d;
}

test('layers of a turned crystal and a plain material: frequencies of the 4 x 4 transfer matrix', async () => {
  const d = [0.4, 0.6], size: V3 = [0.25, 0.25, 1], crystal = uni(5, 3, [0.4, 0.7, 0.6]), plain = uni(2, 2, [0, 0, 1]), kr: V3 = [0.05, 0.03, 0.3];
  const kx = (OMEGA * kr[0]) / size[0], ky = (OMEGA * kr[1]) / size[1], kz = OMEGA * kr[2];
  /**
   * Fields exp(-j k.x), w = omega / c, h = Z0 H. Unknowns (Ex, Ey, hx, hy) along z: d/dz = -j P with Ez and hz taken out:
   * hz = (kx Ey - ky Ex) / w, D_z = (ky hx - kx hy) / w = e_zx Ex + e_zy Ey + e_zz Ez. exp(-j P d) by its series.
   */
  const step = (e: number[], w: number, L: number): Array<Array<[number, number]>> => {
    const z = [-e[6]! / e[8]!, -e[7]! / e[8]!, ky / (w * e[8]!), -kx / (w * e[8]!)], D = (r: number) => [e[3 * r]! + e[3 * r + 2]! * z[0]!, e[3 * r + 1]! + e[3 * r + 2]! * z[1]!, e[3 * r + 2]! * z[2]!, e[3 * r + 2]! * z[3]!], Dx = D(0), Dy = D(1);
    const P = [
      [0, 1, 2, 3].map((i) => kx * z[i]! + (i === 3 ? w : 0)),
      [0, 1, 2, 3].map((i) => ky * z[i]! - (i === 2 ? w : 0)),
      [0, 1, 2, 3].map((i) => -w * Dy[i]! + (i === 1 ? (kx * kx) / w : i === 0 ? (-kx * ky) / w : 0)),
      [0, 1, 2, 3].map((i) => w * Dx[i]! + (i === 0 ? (-ky * ky) / w : i === 1 ? (kx * ky) / w : 0)),
    ];
    const T = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => [i === j ? 1 : 0, 0] as [number, number]));
    let A = T.map((r) => r.map((v) => [...v] as [number, number]));
    for (let n = 1; n < 60; n++) { A = A.map((_, i) => A[0]!.map((__, j) => { let r = 0, s = 0; for (let q = 0; q < 4; q++) { r += P[i]![q]! * A[q]![j]![0]; s += P[i]![q]! * A[q]![j]![1]; } return [(s * L) / n, (-r * L) / n] as [number, number]; })); A.forEach((r, i) => r.forEach((v, j) => { T[i]![j]![0] += v[0]; T[i]![j]![1] += v[1]; })); }
    return T;
  };
  /** det(T - exp(-j kz)) at a frequency; its size falls to 0 at a mode */
  const miss = (f: number): number => {
    const w = (OMEGA * f) / C0, a = step(crystal, w, d[0]!), b = step(plain, w, d[1]!), T = b.map((r) => a[0]!.map((_, j) => r.reduce((s, v, q) => { const u = a[q]![j]!; return [s[0] + v[0] * u[0] - v[1] * u[1], s[1] + v[0] * u[1] + v[1] * u[0]] as [number, number]; }, [0, 0] as [number, number])));
    for (let i = 0; i < 4; i++) { T[i]![i]![0] -= Math.cos(kz); T[i]![i]![1] += Math.sin(kz); }
    return Math.hypot(...det(T));
  };
  const ref: number[] = [], N = 6000, top = 3.2e8, v = Array.from({ length: N }, (_, i) => miss(3e7 + ((top - 3e7) * i) / (N - 1)));
  for (let i = 1; i + 1 < N; i++) if (v[i]! < v[i - 1]! && v[i]! <= v[i + 1]!) {
    let a = 3e7 + ((top - 3e7) * (i - 1)) / (N - 1), b = 3e7 + ((top - 3e7) * (i + 1)) / (N - 1);
    for (let q = 0; q < 60; q++) { const l = a + (b - a) / 3, h = b - (b - a) / 3; if (miss(l) < miss(h)) b = h; else a = l; }
    if (miss((a + b) / 2) < 1e-5) ref.push((a + b) / 2);
  }
  const s = await cell({ n: [2, 2, 20], size, eps: [crystal, plain], of: (_x, _y, z) => (z < d[0]! ? 0 : 1), path: along(kr), nModes: 5 });
  assert.ok(ref.length >= 5, `${ref}`);
  const e = worst(s.bands.f[0]!, ref.slice(0, 5));
  assert.ok(e < 1e-3, `${e}: ${s.bands.f[0]} against ${ref}`);
});

test('a tensor with three equal values is the number, and a cell turned with its crystal keeps its frequencies', async () => {
  const S: V3 = [1, 0.8, 0.7], path = along([0.21, 0.13, 0.34]), n = 6 * 27, a = await cell({ n: [3, 3, 3], size: S, eps: [uni(4, 4, [1, 0, 0])], path }), b = await cell({ n: [3, 3, 3], size: S, eps: [], tensors: undefined as never, epsR: new Float64Array(n).fill(4), path });
  assert.equal(a.detail.gradients[0], b.detail.gradients[0]);
  assert.ok(worst(a.bands.f[0]!, b.bands.f[0]!) < 1e-9);
  const c = await cell({ n: [4, 4, 4], size: [1, 0.8, 0.7], eps: [uni(5, 3, [0.3, 0.8, 0.52]), uni(1, 1, [0, 0, 1])], of: (x) => (x < 0.5 ? 0 : 1), path }), d = await cell({ n: [4, 4, 4], size: [0.8, 0.7, 1], eps: [uni(5, 3, [0.8, 0.52, 0.3]), uni(1, 1, [0, 0, 1])], of: (_x, _y, z) => (z < 0.5 ? 0 : 1), path: along([0.13, 0.34, 0.21]) });
  assert.ok(worst(c.bands.f[0]!, d.bands.f[0]!) < 2e-3, `${c.bands.f[0]} ${d.bands.f[0]}`);
});

test('closed metal box of a crystal: exact waves, box and crystal turned together, any axis as in the periodic solver', async () => {
  const S: V3 = [1, 0.8, 0.7], perp = 5, par = 3, walls = ['x', 'y', 'z'].flatMap(pair), ref: number[] = [];
  // axis along the third side: E across the axis (ordinary), or H across it (extraordinary)
  for (let m = 0; m < 5; m++) for (let n = 0; n < 5; n++) for (let q = 0; q < 5; q++) { const t = (m / S[0]) ** 2 + (n / S[1]) ** 2, l = (q / S[2]) ** 2; if (m + n > 0 && q > 0) ref.push((C0 / 2) * Math.sqrt((t + l) / perp)); if (m > 0 && n > 0) ref.push((C0 / 2) * Math.sqrt(l / perp + t / par)); }
  ref.sort((a, b) => a - b);
  const a = 0.7, b = 0.4, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), R = [[ca, -sa * cb, sa * sb], [sa, ca * cb, -ca * sb], [0, sb, cb]];
  const solve = async (n: number, eps: number[], turn: boolean) => {
    const mesh = boxMesh({ x: [0, S[0]], y: [0, S[1]], z: [0, S[2]], nx: n, ny: n, nz: n, cell: 'tet4' }), nT = nCells(mesh);
    if (turn) for (let v = 0; v < mesh.nodes.length; v += 3) { const x = mesh.nodes.slice(v, v + 3); R.forEach((r, i) => { mesh.nodes[v + i] = r[0]! * x[0]! + r[1]! * x[1]! + r[2]! * x[2]!; }); }
    const p = { mesh, order: 2 as const, epsR: new Float64Array(nT).fill(NaN), muR: new Float64Array(nT).fill(1), tensors: { of: new Int32Array(nT), eps: [eps] }, pec: walls, nModes: 6 };
    const s = await solveCavity(p); assert.equal(s.detail.stats.eigenCheck, 'pass'); assert.ok(Math.max(...s.detail.divResidual) < 1e-8);
    return { p, f: Array.from(s.steps!.values), near: async () => Array.from((await solveCavity({ ...p, shiftHz: 1.02 * s.steps!.values[2]! })).steps!.values), ams: async () => Array.from((await solveCavity({ ...p, solver: 'ams' })).steps!.values) };
  };
  const c3: V3 = [R[0]![2]!, R[1]![2]!, R[2]![2]!], err: number[] = [];
  for (const n of [3, 6]) err.push(worst((await solve(n, uni(perp, par, c3), true)).f, ref.slice(0, 6)));
  assert.ok(err[1]! < 6e-4 && err[0]! / err[1]! > 9, `errors ${err}`);
  const o = await solve(3, uni(perp, par, [0.3, 0.8, 0.52]), false), e = await solveEmCell({ ...o.p, periodic: [] });
  assert.ok(worst(o.f, Array.from(e.steps!.values)) < 1e-8);
  const near = await o.near(); assert.ok(near.every((f) => o.f.some((g) => Math.abs(f / g - 1) < 1e-8) || f > o.f[5]!));
  assert.ok(worst(await o.ams(), o.f) < 1e-7);
});

test('in a model: stated values or the library index, its orientation, and what is refused', async () => {
  const um = (v: number) => ({ value: v, unit: 'um' }), size = 0.5, k = 0.3;
  const model = (o: { mat?: object; crystals?: object[]; settings?: object; bcs?: object[] }) => ({ schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 3, features: [{ id: 'cell', type: 'rect', settings: { size: [um(size), um(size)], center: [um(0), um(0)] } }, { id: 's', type: 'extrude', settings: { z0: um(0), layers: [{ id: 'l', thickness: um(size), sketch: ['cell'], nz: 3 }] } }] },
    materials: [{ id: 'LN', select: ['dom:cell'], ...(o.mat ?? { override: { mu_r: 1, eps_r: { symmetry: 'uniaxial', unit: '1', components: { perp: 5, par: 3 } } } }) }],
    physics: [{ id: 'em', type: 'emw', select: ['dom:s'], settings: { ...(o.crystals ? { crystals: o.crystals } : {}) }, bcs: o.bcs ?? [{ id: 'x', type: 'periodic', select: ['bnd:cell.left', 'bnd:cell.right'], settings: { k } }, { id: 'y', type: 'periodic', select: ['bnd:cell.bottom', 'bnd:cell.top'] }, { id: 'z', type: 'periodic', select: ['bnd:s.bottom', 'bnd:s.top'] }] }],
    mesh: { size: { hmax: um(0.2) } }, studies: [{ id: 'st', type: 'eigen', physics: ['em'], settings: { nModes: 2, ...o.settings } }] });
  const run = async (o: Parameters<typeof model>[0], n = 2) => { const s = await runStudy(await prepareRun(model(o) as never)); return Array.from({ length: n }, (_, i) => s.scalars[`f_${i}`]!.value); };
  const wave = (n: number) => (C0 * k) / (size * 1e-6 * n);
  // crystal axis along model y: a wave along x has the field along z (ordinary) or y (extraordinary)
  const y = [{ material: 'LN', y: [0, 0, 1], x: [1, 0, 0] }];
  assert.ok(worst(await run({ crystals: y }), [wave(Math.sqrt(5)), wave(Math.sqrt(3))]) < 1e-3);
  assert.ok(worst(await run({ crystals: [{ material: 'LN', x: [0, 0, 1], y: [1, 0, 0] }] }), [wave(Math.sqrt(5)), wave(Math.sqrt(5))]) < 1e-3, 'along the axis both are ordinary');
  const lib = { ref: 'materials/linbo3-congruent', override: { mu_r: 1 } }, p = await prepareRun(model({ mat: lib, crystals: y, settings: { shift: { value: 200, unit: 'THz' } } }) as never), rec = p.materials.LN!;
  assert.ok(Math.abs(Math.sqrt(rec['eps_r.perp']!) - 2.21) < 0.01 && Math.abs(Math.sqrt(rec['eps_r.par']!) - 2.14) < 0.01, `${JSON.stringify(rec)}`);
  assert.equal(rec.eps_r, undefined);
  await assert.rejects(run({}), /two permittivities .* no orientation/);
  await assert.rejects(run({ crystals: [...y, { material: 'x', y: [0, 0, 1], x: [1, 0, 0] }] }), /does not have/);
  await assert.rejects(run({ crystals: y, mat: { override: { mu_r: 1, eps_r: 4 } } }), /one permittivity/);
  // the same block in metal: three ordinary waves (one half period along the axis), then the extraordinary one across it
  const box = { crystals: y, settings: { nModes: 4 }, bcs: [{ id: 'w', type: 'pec', select: ['bnd:cell.left', 'bnd:cell.right', 'bnd:cell.top', 'bnd:cell.bottom', 'bnd:s.top', 'bnd:s.bottom'] }] }, half = C0 / (2 * size * 1e-6);
  assert.ok(worst(await run(box, 4), [2 / 5, 2 / 5, 3 / 5, 2 / 3].map((v) => half * Math.sqrt(v))) < 5e-3);
  await assert.rejects(run({ ...box, crystals: undefined as never }), /no orientation/);
  // the library index in the closed box, read at the search frequency
  const no2 = rec['eps_r.perp']!, ne2 = rec['eps_r.par']!, near = await run({ ...box, mat: lib, settings: { nModes: 4, shift: { value: 200, unit: 'THz' } } }, 4);
  for (const v of [2 / no2, 3 / no2, 2 / ne2]) assert.ok(near.some((g) => Math.abs(g / (half * Math.sqrt(v)) - 1) < 5e-3), `${near}`);
  await assert.rejects(run({ ...box, crystals: undefined as never, mat: lib, settings: { nModes: 4, shift: { value: 200, unit: 'THz' } } }), /its index depends on direction/);
  const driven = model(box) as unknown as { studies: object[] };
  driven.studies = [{ id: 'st', type: 'frequency', physics: ['em'], settings: { values: ['200 THz'] } }];
  await assert.rejects(prepareRun(driven as never).then(runStudy), /eigen and bands studies only/);
});
