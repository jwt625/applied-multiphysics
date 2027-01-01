// SPDX-License-Identifier: GPL-3.0-or-later
// Named edges of layer stacks as supports (DevLog-072), and thick plates that need them. References: exact frequencies of
// a plate held along its side faces from validation/solids/plate_waves.py; NAFEMS LE10 (5.38 MPa, eval/cases/a/SM-22.yaml).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { prepareRun, runStudy } from '../src/index.ts';
import { edgeNodes } from '../src/common/mesh.ts';
import { setGpuSolids } from '../src/elastic/on-gpu.ts';
import { setGpuSource } from '../src/gpu/device.ts';

type Any = any;
const at = (p: string): URL => new URL(`../../../${p}`, import.meta.url);
const YAML = createRequire(at('packages/eval/package.json'))('yaml') as { parse(s: string): Any };
const ref = JSON.parse(fs.readFileSync(at('validation/solids/plate_waves.json'), 'utf8')).square_plate;

const plate = (bcs: Any[], layers: Any[], study: Any = { id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 8 } }): Any => ({
  schema: 'amp-spec/0', id: 'plate', title: 'plate', params: {},
  geometry: { dim: 3, features: [{ id: 'q', type: 'rect', settings: { size: ['10 m', '10 m'], center: ['0 m', '0 m'] } }, { id: 'c', type: 'circle', settings: { radius: '2 m', center: ['0 m', '0 m'] } }, { id: 'f', type: 'fragment', settings: { inputs: ['q', 'c'] } }, { id: 'st', type: 'extrude', settings: { layers } }] },
  materials: [{ id: 's', override: { E: '200 GPa', nu: 0.3, rho: '8000 kg/m^3' }, select: ['dom:st'] }],
  physics: [{ id: 'el', type: 'elastic', select: ['dom:st'], settings: { model: '3d' }, bcs }], mesh: { size: { hmax: '2.5 m' } }, studies: [study],
});

test('edges of a stack: nodes of rims, vertical lines and circles at every mesh level; names and messages', async () => {
  const spec = plate([], [{ id: 'lo', thickness: '1 m', sketch: ['f'] }, { id: 'hi', thickness: '2 m', sketch: ['f'] }]);
  for (const hFactor of [1, 0.5]) {
    const m: Any = (await prepareRun({ spec, library: null, hFactor } as Any)).mesh, X = m.nodes as Float64Array;
    const where = (ok: (x: number, y: number, z: number) => boolean): number[] => Array.from({ length: X.length / 3 }, (_, v) => v).filter((v) => ok(X[3 * v]!, X[3 * v + 1]!, X[3 * v + 2]!));
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
    const same = (ids: string[], ok: (x: number, y: number, z: number) => boolean): void => { const w = where(ok); assert.ok(w.length > 2); assert.deepEqual([...edgeNodes(m, ids)], w, ids.join()); };
    same(['edg:q.left.lo.top'], (x, _y, z) => near(x, -5) && near(z, 1));
    same(['edg:q.left.hi.bottom'], (x, _y, z) => near(x, -5) && near(z, 1));
    same(['edg:q.left.hi'], (x, _y, z) => near(x, -5) && (near(z, 1) || near(z, 3)));
    same(['edg:q.p0.hi'], (x, y, z) => near(x, -5) && near(y, -5) && z >= 1 - 1e-9);
    same(['edg:q.p0'], (x, y) => near(x, -5) && near(y, -5));
    same(['edg:c.edge.lo.bottom'], (x, y, z) => near(Math.hypot(x, y), 2) && near(z, 0));
  }
  // a stack along x or y has the same edges
  const names = ['edg:q.left.lo.top', 'edg:q.left.hi.bottom', 'edg:q.p0.hi', 'edg:c.edge.lo.bottom'], along = async (axis: string): Promise<number[][]> => {
    const s = structuredClone(spec); s.geometry.features.at(-1).settings.axis = axis; const mm: Any = (await prepareRun({ spec: s, library: null } as Any)).mesh; return names.map((id) => [...edgeNodes(mm, [id])]);
  }, z = await along('z');
  for (const axis of ['x', 'y']) assert.deepEqual(await along(axis), z);
  const m: Any = (await prepareRun({ spec, library: null } as Any)).mesh;
  assert.throws(() => edgeNodes(m, ['edg:q.left.mid']), /matches no edge \(have: edg:/);
  spec.geometry.features = [{ id: 'st', type: 'box', settings: { size: ['1 m', '1 m', '1 m'], center: ['0 m', '0 m', '0 m'] } }];
  spec.physics[0].bcs = [{ id: 'b', type: 'fixed', select: ['edg:st.xmin'] }];
  await assert.rejects(async () => runStudy(await prepareRun({ spec, library: null } as Any)), /no named edges/);
});

test('thick square plate held along its side faces: exact frequencies of the standing plate waves', async () => {
  const one = [{ id: 's', thickness: '1 m', sketch: ['q'] }], hold = (id: string, sides: string[], u: string): Any => ({ id, type: 'displacement', select: sides.map((s) => `bnd:q.${s}`), settings: { uz: '0 m', [u]: '0 m' } });
  const spec = plate([hold('a', ['left', 'right'], 'uy'), hold('b', ['top', 'bottom'], 'ux')], one);
  spec.geometry.features.splice(1, 2);
  spec.mesh.size.hmax = '2 m';
  const err: number[] = [];
  for (const hFactor of [1, 0.5]) { const s: Any = await runStudy(await prepareRun({ spec, library: null, hFactor } as Any)); err.push(Math.max(...ref.f_Hz.map((f: number, i: number) => Math.abs(s.steps.values[i] / f - 1)))); }
  console.log('plate held at its side faces: largest relative error of 8 modes', err);
  assert.ok(err[1]! < 5e-3 && err[0]! / err[1]! > 6, String(err));
});

test('load carried by an edge: support force along the edge equals the load', async () => {
  const rim = ['left', 'right', 'top', 'bottom'].map((s) => `edg:q.${s}.s.bottom`);
  const spec = plate([{ id: 'rim', type: 'displacement', select: rim, settings: { uz: '0 m' } }, { id: 'pin', type: 'displacement', select: ['edg:q.p0.s'], settings: { ux: '0 m', uy: '0 m' } }, { id: 'guide', type: 'displacement', select: ['edg:q.p1.s'], settings: { uy: '0 m' } },
    { id: 'p', type: 'pressure', select: ['bnd:st.top'], settings: { p: '1 kPa' } }], [{ id: 's', thickness: '1 m', sketch: ['q'] }], { id: 'st1', type: 'stationary', physics: ['el'] });
  spec.geometry.features.splice(1, 2); spec.physics[0].settings.reactions = true;
  const s: Any = await runStudy(await prepareRun({ spec, library: null } as Any));
  assert.ok(Math.abs(s.scalars.Rz_rim.value / 1e5 - 1) < 1e-9 && Math.abs(s.scalars.Rx_pin.value) < 1e-3);
  // the loaded edge is named; under plain tension the same kind of supports carry nothing, and nothing is said
  const said = (x: Any): string[] => (x.notes as string[] ?? []).filter((n) => /A line or a point cannot hold a solid/.test(n));
  assert.equal(said(s).length, 1); assert.match(said(s)[0]!, /carry load: 'rim'/);
  const pull = structuredClone(spec), b = pull.physics[0].bcs;
  b[0].select = ['edg:q.left.s.bottom']; b.push({ id: 'z', type: 'displacement', select: ['edg:q.right.s.bottom'], settings: { uz: '0 m' } });
  b[3] = { id: 'p', type: 'pressure', select: ['bnd:q.left', 'bnd:q.right'], settings: { p: '-1 kPa' } };
  assert.deepEqual(said(await runStudy(await prepareRun({ spec: pull, library: null } as Any))), []);
  spec.physics[0].bcs = spec.physics[0].bcs.slice(0, 1); spec.studies = [{ id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 4 } }];
  assert.match(said(await runStudy(await prepareRun({ spec, library: null } as Any)))[0]!, /keep falling/);
});

test('NAFEMS LE10 at two mesh levels: stress at D moves towards 5.38 MPa in compression', async () => {
  const spec = YAML.parse(fs.readFileSync(at('sims/nafems-le10.yaml'), 'utf8')), v: number[] = [];
  for (const hFactor of [1, 0.5]) {
    const s: Any = await runStudy(await prepareRun({ spec, hFactor } as Any)), X = s.mesh.nodes, d = s.fields.find((f: Any) => f.name === 'syy').data;
    for (let n = 0; n < d.length; n++) if (Math.hypot(X[3 * n] - 2, X[3 * n + 1], X[3 * n + 2] - 0.3) < 1e-9) v.push(d[n] / -5.38e6 - 1);
  }
  console.log('LE10, relative difference to 5.38 MPa:', v);
  assert.ok(v.length === 2 && Math.abs(v[1]!) < 0.03 && Math.abs(v[1]!) < Math.abs(v[0]!));
});

test('supports on lines are named in coupled runs, and when one condition holds a face and an edge', async () => {
  const said = (x: Any): string[] => (x.notes as string[] ?? []).filter((n) => /A line or a point cannot hold a solid/.test(n));
  const run = async (spec: Any): Promise<Any> => runStudy(await prepareRun({ spec, library: null } as Any));
  const eig = { id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 3 } }, stat = { id: 'e', type: 'stationary', physics: ['el'] };
  const block = (bcs: Any[], study: Any): Any => { const s = plate(bcs, [{ id: 's', thickness: '4 m', sketch: ['q'] }], study); s.geometry.features.splice(1, 2); return s; };
  const press = { id: 'p', type: 'boundary-load', select: ['bnd:st.top'], settings: { traction: ['0 Pa', '0 Pa', '-1 kPa'] } };
  const edges = ['edg:q.left.s.bottom', 'edg:q.right.s.bottom'];
  // a face and an edge in one condition: named; an edge of the held face itself: nothing to say
  for (const [study, text] of [[stat, /carry load: 'h'/], [eig, /keep falling/]] as Array<[Any, RegExp]>) {
    const a = said(await run(block([{ id: 'h', type: 'fixed', select: ['bnd:q.left', edges[1]] }, press], study)));
    assert.equal(a.length, 1); assert.match(a[0]!, text);
    assert.deepEqual(said(await run(block([{ id: 'h', type: 'fixed', select: ['bnd:q.left', edges[0]] }, press], study))), []);
  }
  // piezoelectric (example constants)
  const piezo = (bcs: Any[], study: Any): Any => {
    const s = block(bcs, { ...study, physics: ['el', 'es'] });
    s.materials[0].override = { rho: '7500 kg/m^3', C: { symmetry: 'hexagonal-6mm', unit: 'GPa', components: { C11: 130, C12: 70, C13: 60, C33: 100, C44: 30 } }, e_piezo: { symmetry: 'hexagonal-6mm', unit: 'C/m^2', components: { e15: 8, e31: -3, e33: 10 } }, eps_r: 700 };
    s.physics.push({ id: 'es', type: 'electrostatics', select: ['dom:st'], bcs: [{ id: 'g', type: 'ground', select: ['bnd:st.bottom'] }] });
    s.couplings = [{ id: 'pz', type: 'piezoelectric', from: 'el', to: 'es' }];
    return s;
  };
  const held = { id: 'rim', type: 'fixed', select: edges };
  assert.match(said(await run(piezo([held, press], stat)))[0] ?? '', /carry load: 'rim'/);
  assert.match(said(await run(piezo([held], eig)))[0] ?? '', /keep falling/);
  assert.deepEqual(said(await run(piezo([{ id: 'h', type: 'fixed', select: ['bnd:q.left'] }, press], stat))), []);
  // a stop against rigid motion that carries nothing: a voltage deforms the block, no force
  const free = piezo([{ id: 'x', type: 'displacement', select: ['edg:q.p0.s'], settings: { ux: '0 m', uy: '0 m' } }, { id: 'y', type: 'displacement', select: ['edg:q.p1.s'], settings: { uy: '0 m' } }, { id: 'z', type: 'displacement', select: ['bnd:st.bottom'], settings: { uz: '0 m' } }], stat);
  free.physics[1].bcs.push({ id: 'v', type: 'potential', select: ['bnd:st.top'], settings: { V: '1 V' } });
  assert.deepEqual(said(await run(free)), []);
  // with a fluid on top
  const wet = plate([held], [{ id: 's', thickness: '4 m', sketch: ['q'] }, { id: 'w', thickness: '4 m', sketch: ['q'] }], { ...eig, physics: ['el', 'ac'] });
  wet.geometry.features.splice(1, 2);
  wet.materials = [{ id: 's', override: { E: '200 GPa', nu: 0.3, rho: '8000 kg/m^3' }, select: ['dom:st.s'] }, { id: 'w', override: { rho: '1000 kg/m^3', c: '1500 m/s' }, select: ['dom:st.w'] }];
  wet.physics[0].select = ['dom:st.s'];
  wet.physics.push({ id: 'ac', type: 'acoustics', select: ['dom:st.w'], bcs: [] });
  wet.couplings = [{ id: 'as', type: 'acoustic-structure', from: 'el', to: 'ac' }];
  assert.match(said(await run(wet))[0] ?? '', /keep falling/);
});

test('a loaded edge next to far larger support forces is named by both processors, an unloaded one by none', async (t) => {
  const { nodeGpu } = await import('../../rt/src/node-gpu.ts'), d = (await nodeGpu())?.device; if (!d) { t.skip('no graphics processor'); return; }
  const held = (id: string, at: string, settings: Any): Any => ({ id, type: 'displacement', select: [at], settings });
  // drawn by 1 mm: 27 MN at a node of the end faces; the edges hold the pressure from above
  const notes = async (p: string): Promise<string[]> => {
    const s = plate([held('l', 'bnd:q.left', { ux: '0 m' }), held('r', 'bnd:q.right', { ux: '1 mm' }), held('z0', 'edg:q.left.s.bottom', { uz: '0 m' }), held('z1', 'edg:q.right.s.bottom', { uz: '0 m' }), held('y0', 'edg:q.p0.s', { uy: '0 m' }), { id: 'p', type: 'pressure', select: ['bnd:st.top'], settings: { p } }], [{ id: 's', thickness: '4 m', sketch: ['q'] }], { id: 'st1', type: 'stationary', physics: ['el'] });
    s.geometry.features.splice(1, 2); return (await runStudy(await prepareRun({ spec: s, library: null } as Any)) as Any).notes ?? [];
  };
  try {
    for (const from of [Infinity, 0]) {
      setGpuSource(from ? null : async () => ({ device: d as never })); setGpuSolids({ from });
      const a = await notes('1 Pa'), b = await notes('0 Pa'); assert.equal(a.some((x) => /: solved on the graphics processor/.test(x)), !from);
      assert.match(a.join(), /carry load: 'z0', 'z1'/); assert.doesNotMatch(b.join(), /carry load/);
    }
  } finally { setGpuSource(null); setGpuSolids({}); }
});
