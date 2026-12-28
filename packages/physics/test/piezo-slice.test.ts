// SPDX-License-Identifier: GPL-3.0-or-later
// Thin slice of a body that does not vary along one direction, with all three displacements (`uniform` periodic pair).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { boxMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { solvePiezo } from '../src/coupled/piezo.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { ceramic } from './piezo-waves-common.ts';

const q = (value: unknown, unit: string) => ({ value, unit });
interface O { mode: '2d' | 'free' | 'uniform'; euler: number[]; nz?: number; w?: number; k?: number; side?: number; study?: object; h?: number; lowMat?: string; stack?: boolean; bare?: boolean }
/** Two strips in opposite phase on lithium niobate, losses, sides that repeat. */
function cell(o: O): Spec {
  const flat = o.mode === '2d', dom = ['dom:up', 'dom:low'], w = o.w ?? 0.1;
  const rect = (id: string, x: number, y: number, sx: number, sy: number) => ({ id, type: 'rect', settings: { size: q([sx, sy], 'um'), center: q([x, y], 'um') } });
  const layer = (id: string) => ({ id, thickness: q(w, 'um'), nz: o.nz ?? 1, sketch: ['up', 'low', 'a', 'b'] });
  return {
    schema: 'amp-spec/0', id: 't', title: 't',
    geometry: { dim: flat ? 2 : 3, features: [rect('up', 0, -1, 2, 2), rect('low', 0, -3, 2, 2), rect('a', -0.5, 0.05, 0.5, 0.1), rect('b', 0.5, 0.05, 0.5, 0.1), ...(flat ? [] : [{ id: 'slice', type: 'extrude', settings: { layers: o.stack ? [layer('s'), layer('t')] : [layer('s')] } }])] },
    materials: [{ id: 'LN', ref: 'materials/linbo3-congruent', override: { loss_factor: 0.05 }, select: dom }, { id: 'Al', ref: 'materials/aluminum', select: ['dom:a', 'dom:b'] }],
    physics: [{ id: 's', type: 'elastic', select: [...dom, 'dom:a', 'dom:b'], settings: { model: flat ? 'plane-strain' : '3d' }, bcs: [
      { id: 'sides', type: 'periodic', select: ['bnd:up.left', 'bnd:up.right', 'bnd:low.left', 'bnd:low.right'], ...(o.side ? { settings: { k: o.side } } : {}) },
      ...(flat ? [] : [{ id: 'along', type: 'periodic', select: ['bnd:slice.bottom', 'bnd:slice.top'], settings: { ...(o.mode === 'uniform' ? { uniform: true } : {}), ...(o.k ? { k: o.k } : {}) } }])] },
    ...(o.bare ? [] : [{ id: 'e', type: 'electrostatics', select: dom, bcs: [{ id: 'g', type: 'ground', select: ['bnd:a.bottom'] }, o.side ? { id: 'v', type: 'ground', select: ['bnd:b.bottom'] } : { id: 'v', type: 'terminal', select: ['bnd:b.bottom'], settings: { V: q(1, 'V') } }] }])],
    ...(o.bare ? {} : { couplings: [{ id: 'c', type: 'piezoelectric', from: 's', to: 'e', settings: { euler: o.euler.map((x) => q(x, 'deg')), stress: ['sxx'] } }] }),
    mesh: { size: { hmax: q(o.h ?? 0.25, 'um') } }, studies: [{ id: 'st', physics: o.bare ? ['s'] : ['s', 'e'], ...(o.study ?? { type: 'frequency', settings: { values: [q(1.7, 'GHz')] } }) }],
  } as unknown as Spec;
}
const run = async (o: O): Promise<Solution> => runStudy(await prepareRun(cell(o) as unknown as Record<string, unknown>));
/** admittance per metre of slice */
const Y = (s: Solution, o: O, n = 'Y_v_re'): number => s.scalars[n]!.value / (o.mode === '2d' ? 1 : (o.w ?? 0.1) * 1e-6 * (o.stack ? 2 : 1));
/** surface normal to c, waves along crystal x: the crystal also moves along the strips */
const FULL = [0, -90, 0];

test('slice of a ceramic poled in the plane, on the same section mesh: the 2D solution, driven and as modes', async () => {
  const X = 2e-3, H = 1e-3, w = 1e-4, mt = ceramic(0.4, 0.02), f = 1.3e6, n = { nx: 8, ny: 4 };
  const grid = rectTriMesh({ x: [0, X], y: [0, H], ...n, order: 2 }), slab = boxMesh({ x: [0, X], y: [0, H], z: [0, w], ...n, nz: 1, cell: 'tet10' });
  // every square cut along the diagonal that boxMesh takes
  const conn: number[] = [], at = (i: number, j: number): number => j * (2 * n.nx + 1) + i;
  for (let j = 0; j < 2 * n.ny; j += 2) for (let i = 0; i < 2 * n.nx; i += 2) conn.push(at(i, j), at(i + 2, j), at(i + 2, j + 2), at(i + 1, j), at(i + 2, j + 1), at(i + 1, j + 1), at(i, j), at(i + 2, j + 2), at(i, j + 2), at(i + 1, j + 1), at(i + 1, j + 2), at(i, j + 1));
  const flat: Mesh = { ...grid, cells: { ...grid.cells, conn: Int32Array.from(conn) } };
  const body = (m: Mesh, side: string) => ({ mesh: m, solid: new Uint8Array(nCells(m)).fill(1), dielectric: new Uint8Array(nCells(m)).fill(1), matOf: new Int32Array(nCells(m)), mats: [mt], solidBcs: [{ type: 'fixed' as const, select: [`${side}xmin`] }], potentials: [] });
  const b2 = { ...body(flat, 'bnd:rect.'), solidBcs: [{ type: 'fixed' as const, select: ['bnd:rect.left'] }], model: 'plane-strain' as const, ground: ['bnd:rect.bottom'] }, b3 = { ...body(slab, 'bnd:box.'), model: '3d' as const, ground: ['bnd:box.ymin'], periodic: [{ id: 'along', select: ['bnd:box.zmin', 'bnd:box.zmax'], uniform: true }] };
  const A = await solvePiezoDriven({ ...b2, terminals: [{ id: 'v', select: ['bnd:rect.top'], V: 1 }], freqs: [f] }), B = await solvePiezoDriven({ ...b3, terminals: [{ id: 'v', select: ['bnd:box.ymax'], V: 1 }], freqs: [f] });
  for (const c of ['Y_v_re', 'Y_v_im']) assert.ok(Math.abs(B.scalars[c]!.value / w / A.scalars[c]!.value - 1) < 1e-8, `${c} ${B.scalars[c]!.value / w} ${A.scalars[c]!.value}`);
  // unknowns: 3 displacements instead of 2, on the nodes of the section
  const N = 17 * 9, held = 9, volt = 2 * 17;
  assert.equal(A.stats!.dof, 2 * (N - held) + N - volt); assert.equal(B.stats!.dof, 3 * (N - held) + N - volt);
  const u = B.fields.find((x) => x.name === 'u_re')!.data;
  assert.ok(Math.max(...u.filter((_, i) => i % 3 === 2).map(Math.abs)) < 1e-9 * Math.max(...u.map(Math.abs)), 'nothing moves along the slice');
  const study = { kind: 'eigen' as const, nModes: 6 }, a = [...(await solvePiezo({ ...b2, floating: [], study })).steps!.values], c = [...(await solvePiezo({ ...b3, floating: [], study: { ...study, nModes: 10 } })).steps!.values];
  // the slice has these modes and those that move along it
  for (const x of a) assert.ok(c.some((y) => Math.abs(y / x - 1) < 1e-7) || x > c.at(-1)!, `${x} not in ${c}`);
});

test('slice with motion along the strips: the free slice comes to the same, whatever its length and number of cells', async () => {
  const b: O = { mode: 'uniform', euler: FULL }, B = await run(b), flat: O = { mode: '2d', euler: FULL };
  assert.ok(Math.abs(Y(await run(flat), flat) / Y(B, b) - 1) > 0.05, 'the 2D model leaves this motion out');
  const rough: O = { ...b, h: 0.5 }, R = await run(rough);
  for (const o of [{ ...rough, nz: 2 }, { ...rough, w: 0.3 }, { ...rough, stack: true }] as O[]) { const C = await run(o); assert.equal(C.stats!.dof, R.stats!.dof); assert.ok(Math.abs(Y(C, o) / Y(R, rough) - 1) < 1e-8); }
  const f: O = { ...b, mode: 'free' }, F = await run(f);
  assert.ok(F.stats!.dof! > 1.9 * B.stats!.dof!);
  assert.ok(Math.abs(Y(F, f) / Y(B, b) - 1) < 5e-3, `${Y(F, f)} ${Y(B, b)}`);
});

test('modes of a slice, also with a phase between the sides across it', async () => {
  const study = (nModes = 1) => ({ type: 'eigen', settings: { nModes, shift: q(1.7, 'GHz') } });
  const f = async (o: O): Promise<number> => (await run({ ...o, h: 0.5, study: study() })).steps!.values[0]!;
  for (const side of [0, 0.3]) {
    const b = await f({ mode: 'uniform', euler: FULL, side }), c = await f({ mode: 'uniform', euler: FULL, side, w: 0.2, nz: 2 }), d = await f({ mode: 'free', euler: FULL, side });
    assert.ok(Math.abs(c / b - 1) < 1e-9 && Math.abs(d / b - 1) < 5e-3, `${b} ${c} ${d}`);
  }
});

test('refused with a sentence: uniform in 2D, with a wavevector along it, where the slice changes, for a solid alone at rest', async () => {
  const bad = cell({ mode: '2d', euler: FULL }) as unknown as { physics: Array<{ bcs: Array<{ settings?: object }> }> };
  bad.physics[0]!.bcs[0]!.settings = { uniform: true };
  await assert.rejects(async () => runStudy(await prepareRun(bad as unknown as Record<string, unknown>)), /belongs to a 3D slice/);
  await assert.rejects(run({ mode: 'uniform', euler: FULL, k: 0.2, side: 0.1 }), /a wavevector along this pair/);
  // the second layer holds one strip only
  const step = cell({ mode: 'uniform', euler: FULL, stack: true }) as unknown as { geometry: { features: Array<{ settings: { layers?: Array<{ sketch: string[] }> } }> } };
  step.geometry.features.at(-1)!.settings.layers![1]!.sketch = ['up', 'low', 'a'];
  await assert.rejects(async () => runStudy(await prepareRun(step as unknown as Record<string, unknown>)), /periodic/);
  assert.match(studyReadiness(cell({ mode: 'uniform', euler: FULL, bare: true, study: { type: 'eigen', settings: { nModes: 2, shift: q(1, 'GHz') } } }), 'st').reasons.join(), /uniform: true is solved in frequency studies/);
});

/**
 * Film cut normal to crystal x between two electrodes across its length, held along x and z there: nothing varies along
 * the film. The field E along crystal y makes the stress -e22 E through the thickness t (material row e2: -e22, e22, 0, e15),
 * which drives u = A sin(k y) with C11 k A cos(k t / 2) = -e22 E, k = omega sqrt(rho / C11). Admittance per width and per
 * length L between the electrodes: Y = i omega t / L (eps11 + e22^2 / C11 tan(k t / 2) / (k t / 2)); losses in C11 only.
 */
test('film driven by a field along it: thickness resonance against the closed form', async () => {
  const C11 = 200e9, e22 = 2.4, eps = 44, rho = 4640, eta = 0.01, L = 0.4e-6, t = 0.5e-6, d = 0.1e-6, freqs = [6, 6.5, 6.6, 7];
  const spec = {
    schema: 'amp-spec/0', id: 't', title: 't',
    geometry: { dim: 3, features: [{ id: 'f', type: 'rect', settings: { size: q([L, t], 'm'), center: q([0, 0], 'm') } }, { id: 'slice', type: 'extrude', settings: { layers: [{ id: 'l', thickness: q(d, 'm'), nz: 1, sketch: ['f'] }] } }] },
    materials: [{ id: 'M', select: ['dom:f'], override: { loss_factor: eta, rho: q(rho, 'kg/m^3'), C: { symmetry: 'trigonal-3m', unit: 'Pa', components: { C11, C12: 55e9, C13: 68e9, C14: 9e9, C33: 235e9, C44: 59e9 } }, e_piezo: { symmetry: 'trigonal-3m', unit: 'C/m^2', components: { e15: 3.7, e22, e31: 0.3, e33: 1.7 } }, eps_r: { symmetry: 'uniaxial', unit: '1', components: { perp: eps, par: 28 } } } }],
    physics: [
      { id: 's', type: 'elastic', select: ['dom:f'], settings: { model: '3d' }, bcs: [{ id: 'along', type: 'periodic', select: ['bnd:slice.bottom', 'bnd:slice.top'], settings: { uniform: true } }, { id: 'ends', type: 'displacement', select: ['bnd:f.left', 'bnd:f.right'], settings: { ux: q(0, 'm'), uz: q(0, 'm') } }] },
      { id: 'e', type: 'electrostatics', select: ['dom:f'], bcs: [{ id: 'g', type: 'ground', select: ['bnd:f.left'] }, { id: 'v', type: 'terminal', select: ['bnd:f.right'], settings: { V: q(1, 'V') } }] }],
    couplings: [{ id: 'c', type: 'piezoelectric', from: 's', to: 'e', settings: { crystals: [{ material: 'M', cut: 'x', propagation: 'z' }] } }],
    mesh: { size: { hmax: q(0.1, 'um') } }, studies: [{ id: 'st', type: 'frequency', physics: ['s', 'e'], settings: { values: freqs.map((f) => q(f, 'GHz')) } }],
  };
  const s = await runStudy(await prepareRun(spec as unknown as Record<string, unknown>));
  // tan z / z with z^2 = zr + i zi, by its poles: tan z / z = sum 2 / (((n - 1/2) pi)^2 - z^2)
  freqs.forEach((f, i) => {
    const w = 2e9 * Math.PI * f, z2 = (w * w * rho * (t / 2) ** 2) / C11 / (1 + eta * eta), zr = z2, zi = -eta * z2;
    let re = 0, im = 0;
    for (let n = 1; n < 20000; n++) { const p = ((n - 0.5) * Math.PI) ** 2 - zr, m = p * p + zi * zi; re += (2 * p) / m; im += (2 * zi) / m; }
    // e22^2 / (C11 (1 + i eta)) times that
    const a = (e22 * e22) / C11 / (1 + eta * eta), pr = a * (re + eta * im), pi = a * (im - eta * re), g = (w * t * d) / L;
    const Yr = -g * pi, Yi = g * (eps * 8.8541878128e-12 + pr), r = s.scalars[`Y_v_re_${i}`]!.value, x = s.scalars[`Y_v_im_${i}`]!.value;
    assert.ok(Math.hypot(r - Yr, x - Yi) < 6e-3 * Math.hypot(Yr, Yi), `${f} GHz: ${r} ${x} against ${Yr} ${Yi}`);
  });
});
