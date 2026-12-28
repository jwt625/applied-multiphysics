// SPDX-License-Identifier: GPL-3.0-or-later
// What an absorbing layer, a wavevector and a 2D section cannot do is said, not solved wrongly (lane transducer-fixes, 2026-12-27).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { boxMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import { withMemoryEstimate } from '../src/common/memory.ts';
import { solvePiezo } from '../src/coupled/piezo.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { eulerZXZ, piezoMatrix, rotate2, rotatePiezo, rotateStiffness, stiffnessMatrix } from '../src/coupled/tensors.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { ceramic, isotropic } from './piezo-waves-common.ts';

const val = (s: { scalars: Record<string, { value: number }> }, n: string): number => s.scalars[n]!.value;
const cellsOf = (m: Mesh, f: (x: number[]) => number): Int32Array => { const k = m.cells.conn.length / nCells(m), d = m.dim; return Int32Array.from({ length: nCells(m) }, (_, e) => f(Array.from({ length: d }, (_, c) => { let s = 0; for (let a = 0; a <= d; a++) s += m.nodes[d * m.cells.conn[k * e + a]! + c]! / (d + 1); return s; }))); };
const all = (m: Mesh) => ({ solid: new Uint8Array(nCells(m)).fill(1), matOf: new Int32Array(nCells(m)) });
/** facets of the top side with the middle at f(x) = i get their own boundary bnd:t<i> */
const strips = (m: Mesh, n: number, f: (x: number) => number): Mesh => {
  const top = m.entities.boundaries.findIndex((b) => b.id === 'bnd:rect.top'), nb = m.entities.boundaries.length, kf = m.facets.conn.length / m.facets.boundary.length;
  const boundary = m.facets.boundary.map((b, i) => { if (b !== top) return b; const j = f((m.nodes[2 * m.facets.conn[kf * i]!]! + m.nodes[2 * m.facets.conn[kf * i + 1]!]!) / 2); return j < 0 ? b : nb + j; });
  return { ...m, facets: { ...m.facets, boundary }, entities: { ...m.entities, boundaries: [...m.entities.boundaries, ...Array.from({ length: n }, (_, i) => ({ ...m.entities.boundaries[top]!, id: `bnd:t${i}` }))] } } as Mesh;
};
/** numbers like those of lithium niobate (class 3m), turned */
const trigonal = (deg: readonly [number, number, number]) => {
  const R = eulerZXZ(...(deg.map((x) => (x * Math.PI) / 180) as [number, number, number]));
  return { rho: 4600, C: rotateStiffness(stiffnessMatrix('trigonal-3m', { C11: 2e11, C12: 5.5e10, C13: 6.8e10, C14: 9e9, C33: 2.35e11, C44: 6e10 }), R), e: rotatePiezo(piezoMatrix('trigonal-3m', { e15: 3.7, e22: 2.4, e31: 0.3, e33: 1.7 }), R), eps: rotate2([[3.9e-10, 0, 0], [0, 3.9e-10, 0], [0, 0, 2.5e-10]], R) };
};

/** free plate of thickness h under a small oblique load, layers at both ends: field between them, and the note */
async function plate([E, nu, rho]: readonly [number, number, number], f: number, L: number, R0: number): Promise<{ u: number[]; note: boolean }> {
  const h = 1e-3, X = 2 * h, per = 6;
  const m = strips(rectTriMesh({ x: [-X - L * h, X + L * h], y: [0, h], nx: 2 * (2 + L) * per, ny: per, order: 2 }), 1, (x) => (Math.abs(x) < h / 3 ? 0 : -1));
  const s = await solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(nCells(m)), mats: [isotropic(E, nu, rho)], solidBcs: [{ type: 'traction', select: ['bnd:t0'], t: [1e6, 3e5] }], ground: [], potentials: [], terminals: [], freqs: [f], layers: { ids: ['l', 'r'], of: cellsOf(m, (x) => (x[0]! < -X ? 0 : x[0]! > X ? 1 : -1)), R0, order: 2 } });
  const at = Array.from({ length: m.nodes.length / 2 }, (_, v) => v).filter((v) => Math.abs(m.nodes[2 * v]!) < X * (1 - 1e-9)).sort((a, b) => Math.round((m.nodes[2 * a]! - m.nodes[2 * b]!) / (h * 1e-6)) || m.nodes[2 * a + 1]! - m.nodes[2 * b + 1]!);
  const re = s.fields.find((x) => x.name === 'u_re')!.data, im = s.fields.find((x) => x.name === 'u_im')!.data;
  return { u: at.flatMap((v) => [re[2 * v]!, im[2 * v]!, re[2 * v + 1]!, im[2 * v + 1]!]), note: !!(s as { notes?: string[] }).notes?.some((x) => /stand for an open body/.test(x)) };
}
const apart = (a: number[], b: number[]): number => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]!) ** 2, 0) / b.reduce((s, x) => s + x * x, 0));

test('a layer that leaves the field of an open plate says nothing, one that does not says so', async () => {
  const mt = [2e11, 0.3, 7800] as const;
  // open: the field does not depend on the layer; the check is silent for both layers
  {
    const f = 2e6;
    const a = await plate(mt, f, 3, 1e-6), b = await plate(mt, f, 4, 1e-4);
    assert.ok(apart(a.u, b.u) < 0.01, `${f}: ${apart(a.u, b.u)}`); assert.ok(!a.note && !b.note, `${f}`);
  }
  // near the frequency where two branches meet, one of them with its energy against its phase: the field is that of the layer
  {
    const f = 2.85e6;
    const a = await plate(mt, f, 3, 1e-6), b = await plate(mt, f, 4, 1e-4);
    assert.ok(apart(a.u, b.u) > 0.2, `${f}: ${apart(a.u, b.u)}`); assert.ok(a.note && b.note, `${f}`);
  }
});

test('a cut whose power runs back into the body is reported, the same crystal turned is not', async () => {
  const lam = 4.5e-6, X = 4 * lam, H = lam, L = lam, per = 6;
  const m = strips(rectTriMesh({ x: [-X - L, X + L], y: [-H - L, 0], nx: 10 * per, ny: 2 * per, order: 2 }), 1, (x) => (Math.abs(x) < 0.49 * lam ? 0 : -1));
  for (const [cut, bad] of [[[0, 0, 0], true], [[90, -90, -90], false]] as const) {
    const s = await solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(nCells(m)).fill(1), mats: [trigonal(cut)], solidBcs: [{ type: 'traction', select: ['bnd:t0'], t: [3e5, 1e6] }], ground: ['bnd:t0'], potentials: [], terminals: [], freqs: [1e9], layers: { ids: ['l', 'r', 'b'], of: cellsOf(m, (x) => (x[0]! < -X ? 0 : x[0]! > X ? 1 : x[1]! < -H ? 2 : -1)), R0: 1e-6, order: 2 } });
    const n = ((s as { notes?: string[] }).notes ?? []).filter((x) => /stand for an open body at 1 GHz/.test(x));
    assert.equal(n.some((x) => /runs from it back into the body/.test(x)), bad, `${cut}: ${n.join()}`); assert.equal(n.length > 0, bad, `${cut}: ${n.join()}`);
  }
});

test('electrodes that put a static field through a layer are refused; one that only lies on it is not', async () => {
  const m = strips(rectTriMesh({ x: [0, 3e-3], y: [-1e-3, 0], nx: 6, ny: 4, order: 2 }), 6, (x) => Math.floor(x / 5e-4)), n = nCells(m), base = { mesh: m, model: 'plane-strain' as const, ...all(m), dielectric: new Uint8Array(n).fill(1), mats: [ceramic(0.3)], solidBcs: [], potentials: [], freqs: [1e6] };
  const side = { ids: ['end'], of: cellsOf(m, (x) => (x[0]! > 2e-3 ? 0 : -1)), R0: 1e-6, order: 2 }, low = { ids: ['deep'], of: cellsOf(m, (x) => (x[1]! < -5e-4 ? 0 : -1)), R0: 1e-6, order: 2 };
  const T = { id: 'hot', select: ['bnd:t0'], V: 1 }, eigen = { kind: 'eigen' as const, nModes: 1, shiftHz: 1e6 };
  await assert.rejects(solvePiezoDriven({ ...base, terminals: [T], ground: ['bnd:rect.bottom'], layers: low }), /electrode 'ground' lies on the outer side of the absorbing layer 'deep'/);
  await assert.rejects(solvePiezo({ ...base, floating: [{ id: 'hot', select: ['bnd:t0'] }], ground: ['bnd:rect.bottom'], study: eigen, layers: low }), /lies on the outer side/);
  await assert.rejects(solvePiezoDriven({ ...base, terminals: [{ ...T, select: ['bnd:t3', 'bnd:t4'] }], ground: ['bnd:rect.bottom'], layers: side }), /electrodes 'ground' and 'hot' both run on into the absorbing layer 'end'/);
  // ground that runs on alone: the static field dies out on the way, so the capacitance is that without a layer (no coupling here)
  const { e: _, ...plain } = ceramic(0.3), Y = await Promise.all([{ layers: side }, {}].map((x) => solvePiezoDriven({ ...base, mats: [plain], terminals: [T], ground: ['bnd:rect.bottom'], ...x })));
  const [a, b] = Y.map((r) => val(r, 'Y_hot_im')) as [number, number];
  assert.ok(Math.abs(a / b - 1) < 1e-3 && Math.abs(val(Y[0]!, 'Y_hot_re')) < 1e-3 * b, `${a} ${b} ${val(Y[0]!, 'Y_hot_re')}`);
});

test('a plate near a thickness resonance and an oblique cubic cut, whose layers shape the field while no power runs back: reported; a thicker or milder case is not', async () => {
  // long layer of graded losses as the open plate: the error of the field between the ends
  const h = 2e-3, mt = isotropic(1.14e11, 0.33, 4500), cT = Math.sqrt(mt.C[3]![3]! / mt.rho), X = 2 * h, per = 6;
  for (const [F, bad] of [[1.78, true], [1.3, false]] as const) {
    const go = async (L: number, soft: boolean) => {
      const m = strips(rectTriMesh({ x: [-X - L * h, X + L * h], y: [0, h], nx: 2 * (2 + L) * per, ny: per, order: 2 }), 1, (x) => (Math.abs(x) < h / 3 ? 0 : -1)), n = 40, depth = (x: number[]): number => (Math.abs(x[0]!) - X) / (L * h);
      const s = await solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(nCells(m)), solidBcs: [{ type: 'traction', select: ['bnd:t0'], t: [0, 1e6] }], ground: [], potentials: [], terminals: [], freqs: [(F * cT) / (2 * h)],
        ...(soft ? { mats: [mt, ...Array.from({ length: n }, (_, i) => ({ ...mt, eta: 0.15 * ((i + 0.5) / n) ** 3 }))], matOf: cellsOf(m, (x) => (depth(x) > 0 ? 1 + Math.min(n - 1, Math.floor(depth(x) * n)) : 0)) } : { mats: [mt], layers: { ids: ['l', 'r'], of: cellsOf(m, (x) => (x[0]! < -X ? 0 : x[0]! > X ? 1 : -1)), R0: 1e-6, order: 2 } }) });
      const at = Array.from({ length: m.nodes.length / 2 }, (_, v) => v).filter((v) => Math.abs(m.nodes[2 * v]!) < X * (1 - 1e-9)).sort((a, b) => Math.round((m.nodes[2 * a]! - m.nodes[2 * b]!) / (h * 1e-6)) || m.nodes[2 * a + 1]! - m.nodes[2 * b + 1]!);
      return { s, u: at.flatMap((v) => ['u_re', 'u_im'].flatMap((c) => { const f = s.fields.find((x) => x.name === c)!.data; return [f[2 * v]!, f[2 * v + 1]!]; })) };
    };
    const a = await go(3, false), b = await go(80, true), n = ((a.s as { notes?: string[] }).notes ?? []).filter((x) => /may not stand for an open body at 1\.\d+ MHz: layers 10 % stronger would change the displacement/.test(x));
    assert.equal(apart(a.u, b.u) > 0.5, bad, `${F}: ${apart(a.u, b.u)}`); if (!bad) assert.ok(apart(a.u, b.u) < 0.02); assert.equal(n.length > 0, bad, `${F}: ${n.join()}`);
  }
  const lam = 4.5e-6, Y = 4 * lam, H = 1.5 * lam, q = 6;
  for (const [c44, L, bad] of [[30e9, 2, true], [80e9, 2, false]] as const) {
    const m = strips(rectTriMesh({ x: [-Y - L * lam, Y + L * lam], y: [-H - L * lam, 0], nx: 2 * (4 + L) * q, ny: (1.5 + L) * q, order: 2 }), 1, (x) => (Math.abs(x) < lam / 2 ? 0 : -1)), C = rotateStiffness(stiffnessMatrix('cubic', { C11: 200e9, C12: 50e9, C44: c44 }), eulerZXZ(Math.PI / 4, 0, 0));
    const s = await solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(nCells(m)), mats: [{ rho: 5000, C }], solidBcs: [{ type: 'traction', select: ['bnd:t0'], t: [3e5, 1e6] }], ground: [], potentials: [], terminals: [], freqs: [1e9], layers: { ids: ['l', 'r', 'b'], of: cellsOf(m, (x) => (x[0]! < -Y ? 0 : x[0]! > Y ? 1 : x[1]! < -H ? 2 : -1)), R0: 1e-6, order: 2 } });
    assert.equal(!!(s as { notes?: string[] }).notes?.some((x) => /stand for an open body at 1 GHz/.test(x)), bad, `${c44}`);
  }
});

test('static field that reaches a layer: reported through the power, on its side walls too; one potential on all electrodes does no harm', async () => {
  const lam = 4e-6, X = 2 * lam, H = 2 * lam, per = 6, m0 = strips(rectTriMesh({ x: [-X, X], y: [-H - lam, 0], nx: 4 * per, ny: 3 * per, order: 2 }), 1, (x) => (Math.abs(x) < lam / 4 ? 0 : -1)), n = nCells(m0);
  // lower part of the left side: the wall of the layer
  const kf = m0.facets.conn.length / m0.facets.boundary.length, left = m0.entities.boundaries.findIndex((b) => b.id === 'bnd:rect.left'), nb = m0.entities.boundaries.length;
  const m = { ...m0, facets: { ...m0.facets, boundary: m0.facets.boundary.map((b, i) => (b === left && m0.nodes[2 * m0.facets.conn[kf * i]! + 1]! + m0.nodes[2 * m0.facets.conn[kf * i + 1]! + 1]! < -2 * H ? nb : b)) }, entities: { ...m0.entities, boundaries: [...m0.entities.boundaries, { ...m0.entities.boundaries[left]!, id: 'bnd:wall' }] } } as Mesh;
  const { e: _, ...plain } = ceramic(0.3), base = { mesh: m, model: 'plane-strain' as const, ...all(m), dielectric: new Uint8Array(n).fill(1), potentials: [], freqs: [1e9], layers: { ids: ['b'], of: cellsOf(m, (x) => (x[1]! < -H ? 0 : -1)), R0: 1e-6, order: 2 } };
  const wall = await solvePiezoDriven({ ...base, mats: [plain], solidBcs: [], ground: ['bnd:wall'], terminals: [{ id: 'hot', select: ['bnd:t0'], V: 1 }] });
  assert.ok(val(wall, 'Y_hot_re') > 1e-3 * val(wall, 'Y_hot_im'), 'a conductance the body does not have');
  assert.ok((wall as { notes?: string[] }).notes?.some((x) => /'b' may not stand for an open body at 1 GHz: layers 10 % stronger would change the power taken in/.test(x)), String((wall as { notes?: string[] }).notes));
  const push = { ...base, mats: [ceramic(0.3, 0.02)], solidBcs: [{ type: 'traction' as const, select: ['bnd:t0'], t: [0, 1e6] }], terminals: [] }, a = await solvePiezoDriven({ ...push, ground: ['bnd:rect.bottom'] }), b = await solvePiezoDriven({ ...push, ground: ['bnd:rect.bottom'], layers: { ...push.layers, R0: 1e-5 } });
  assert.ok(Math.abs(val(a, 'P_in') / val(b, 'P_in') - 1) < 1e-2);
  await assert.rejects(solvePiezoDriven({ ...push, ground: ['bnd:rect.bottom'], terminals: [{ id: 'hot', select: ['bnd:t0'], V: 1 }] }), /outer side of the absorbing layer/);
});

test('charge of a given potential at a wavevector: that of a terminal, on either side of the cell and inside', async () => {
  const m = strips(rectTriMesh({ x: [0, 1e-3], y: [-4e-4, 0], nx: 8, ny: 4, order: 2 }), 4, (x) => Math.floor(x * 4e3)), base = { mesh: m, model: 'plane-strain' as const, ...all(m), dielectric: new Uint8Array(nCells(m)).fill(1), mats: [ceramic(0.4, 0.01, 0.005)], solidBcs: [], ground: ['bnd:rect.bottom'], periodic: [{ id: 'x', select: ['bnd:rect.left', 'bnd:rect.right'], k: 0.2 }], freqs: [2e6] };
  let first = 0;
  for (const e of ['bnd:t0', 'bnd:t1', 'bnd:t3']) {
    const t = await solvePiezoDriven({ ...base, potentials: [], terminals: [{ id: 's', select: [e], V: 1 }] }), p = await solvePiezoDriven({ ...base, terminals: [], potentials: [{ id: 's', select: [e], V: 1 }] });
    const q = [val(t, 'Q_s_re'), val(t, 'Q_s_im')], d = Math.hypot(val(p, 'Q_s_re') - q[0]!, val(p, 'Q_s_im') - q[1]!);
    assert.ok(d < 1e-9 * Math.hypot(...q), `${e}: ${d}`);
    first ||= q[0]!; assert.ok(Math.abs(q[0]! / first - 1) < 1e-6);   // the place in the cell does not matter
  }
});

test('2D section of a trigonal crystal: exact where it is a mirror plane, and off for a cut that moves the crystal along the depth', async () => {
  const a = 1e-3, w = 1.25e-4, m2 = rectTriMesh({ x: [0, a], y: [0, a], nx: 6, ny: 6, order: 2 }), m3 = boxMesh({ x: [0, a], y: [0, a], z: [0, w], nx: 6, ny: 6, nz: 1, cell: 'tet10' });
  for (const [cut, same] of [[[90, -90, -90], true], [[0, 0, 0], false]] as const) {
    const mats = [trigonal(cut)], common = { mats, floating: [], potentials: [], study: { kind: 'eigen' as const, nModes: 1 } };
    const p = await solvePiezo({ ...common, mesh: m2, model: 'plane-strain', ...all(m2), dielectric: new Uint8Array(nCells(m2)).fill(1), solidBcs: [{ type: 'fixed', select: ['bnd:rect.bottom'] }], ground: ['bnd:rect.bottom'] });
    const s = await solvePiezo({ ...common, mesh: m3, model: '3d', ...all(m3), dielectric: new Uint8Array(nCells(m3)).fill(1), solidBcs: [{ type: 'fixed', select: ['bnd:box.ymin'] }], ground: ['bnd:box.ymin'], periodic: [{ id: 'z', select: ['bnd:box.zmin', 'bnd:box.zmax'] }], study: { kind: 'eigen', nModes: 3 } });
    const near = Math.min(...[...s.steps!.values].map((f) => Math.abs(f / p.steps!.values[0]! - 1)));
    assert.ok(same ? near < 1.5e-3 : near > 5e-3, `${cut}: ${near} ${p.steps!.values} ${s.steps!.values}`);
  }
});

test('readiness says no where the run refuses: electrodes, layers and pairs that do not fit the shape', async () => {
  const q = (value: number | number[], unit: string) => ({ value, unit }), rect = (id: string, x: number, y: number) => ({ id, type: 'rect', settings: { center: q([x, y], 'mm'), size: q([1, 1], 'mm') } });
  const spec = (f: ReturnType<typeof rect>[], solid: object[], elec: object[], study: object = { type: 'frequency', settings: { values: [q(1, 'MHz')] } }): Spec => { const d = f.map((x) => `dom:${x.id}`); return { schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 2, features: f }, materials: [{ id: 'm', ref: 'materials/linbo3-congruent', select: d }],
    physics: [{ id: 's', type: 'elastic', select: d, settings: { model: 'plane-strain' }, bcs: solid }, { id: 'e', type: 'electrostatics', select: d, bcs: elec }], couplings: [{ id: 'c', type: 'piezoelectric', from: 's', to: 'e' }], mesh: { size: { hmax: q(0.5, 'mm') } }, studies: [{ id: 'st', physics: ['s', 'e'], ...study }] } as unknown as Spec; };
  const up = rect('up', 0, -0.5), low = rect('low', 0, -1.5), deep = rect('deep', 0, -2.5), next = rect('next', 1, -0.5), T = (settings: object = { V: q(1, 'V') }, at = 'bnd:up.top') => ({ id: 't', type: 'terminal', select: [at], settings }), g = (at: string) => ({ id: 'g', type: 'ground', select: [at] });
  const pml = (id: string, at: string, settings: object = {}) => ({ id, type: 'pml', select: [at], settings }), px = (k: number, ...at: string[]) => ({ id: 'px', type: 'periodic', select: at, settings: { k } }), both = ['bnd:up.left', 'bnd:up.right', 'bnd:low.left', 'bnd:low.right'];
  const cases: Array<[Spec, RegExp]> = [
    [spec([up, low], [px(0.2, ...both)], [g('bnd:low.bottom'), T()]), /electrode 't' reaches both periodic sides/],
    [spec([up, low], [px(0, ...both.slice(0, 2))], [g('bnd:low.bottom'), T()]), /lies on a side of the periodic cell but not in the condition/],
    [spec([up, next], [px(0, 'bnd:up.left', 'bnd:next.right'), pml('abs', 'dom:next')], [g('bnd:up.bottom'), T()]), /lies on a periodic side/],
    [spec([up, low], [pml('a', 'dom:up'), pml('b', 'dom:low')], [T()]), /covers the whole solid/],
    [spec([up, low, deep], [pml('abs', 'dom:low')], [T()]), /beside or between/],
    [spec([up, low, deep], [pml('a', 'dom:low'), pml('b', 'dom:deep', { R0: 1e-3 })], [T()]), /same R0 and order/],
    [spec([up, low], [pml('abs', 'dom:low')], [g('bnd:low.bottom'), T()]), /outer side of the absorbing layer 'abs'/],
  ];
  for (const [s, why] of cases) { assert.match(studyReadiness(s, 'st').reasons.join(' | '), why); await assert.rejects(async () => runStudy(await prepareRun({ spec: s as unknown as Record<string, unknown>, studyId: 'st' })), why); }
  const fine = spec([up, low], [pml('abs', 'dom:low')], [T()]);
  assert.deepEqual(studyReadiness(fine, 'st').reasons, []);
  // modes have no source: the phase is named in a note
  const r = await runStudy(await prepareRun({ spec: spec([up, low], [], [g('bnd:low.bottom'), T({ V: q(1, 'V'), phase: q(90, 'deg') })], { type: 'eigen', settings: { nModes: 1 } }) as unknown as Record<string, unknown>, studyId: 'st' }));
  assert.ok((r as { notes?: string[] }).notes?.some((x) => /phase of the terminal 't' has no part in an eigen study/.test(x)));
});

test('a driven cell at a wavevector says how much memory it needs before it is solved', async () => {
  const m = rectTriMesh({ x: [0, 1e-3], y: [-1e-3, 0], nx: 4, ny: 4, order: 2 }), at: string[] = [];
  const s = await withMemoryEstimate<Solution & { notes?: string[] }>({ hint: null, complex: true, from: 1, tell: (x) => at.push(x) }, () => solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(nCells(m)).fill(1), mats: [ceramic(0.4, 0.01)], solidBcs: [], ground: ['bnd:rect.bottom'], potentials: [], terminals: [], periodic: [{ id: 'x', select: ['bnd:rect.left', 'bnd:rect.right'], k: 0.2 }], freqs: [1e6], progress: () => { at.push('solve'); } }));
  assert.ok(s.stats.solver!.startsWith('complex LU') && at[0]!.startsWith('memory: about') && at.includes('solve'), at.join());
});
