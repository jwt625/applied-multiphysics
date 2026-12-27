// SPDX-License-Identifier: GPL-3.0-or-later
// Names of vibration modes (DevLog-072), checked against the frequencies that rod theory gives for each kind of motion, and
// the silicon example against beam theory with the Young modulus along [110].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = any;
const at = (p: string): URL => new URL(`../../../${p}`, import.meta.url);
const YAML = createRequire(at('packages/eval/package.json'))('yaml') as { parse(s: string): Any };
const box = (size: number[], nModes: number, hmax: number, override: Any = { E: '200 GPa', nu: 0.3, rho: '8000 kg/m^3' }): Any => ({ schema: 'amp-spec/0', id: 'b', title: 'b', params: {},
  geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { size: size.map((v) => `${v} m`), center: ['0 m', '0 m', '0 m'] } }] },
  materials: [{ id: 's', override, select: ['dom:b'] }], physics: [{ id: 'el', type: 'elastic', select: ['dom:b'], settings: { model: '3d' }, bcs: [] }],
  mesh: { size: { hmax: `${hmax} m` } }, studies: [{ id: 'e', type: 'eigen', physics: ['el'], settings: { nModes } }] });

test('free bar 1 x 0.1 x 0.06 m: each name appears at the frequency of its rod or beam theory', async () => {
  const s: Any = await runStudy(await prepareRun({ spec: box([1, 0.1, 0.06], 15, 0.05), library: null, hFactor: 0.5 } as Any));
  const names = s.modeNames as string[], f = Array.from(s.steps.values as Float64Array);
  assert.deepEqual(names.slice(0, 6), Array(6).fill('rigid motion'));
  const first = (n: string): number => { const i = names.indexOf(n); assert.ok(i > 0, `${n} not in ${names}`); return f[i]!; };
  const c = Math.sqrt(200e9 / 8000), G = 200e9 / 2.6, a = 0.1, b = 0.06;
  // rod: c / 2L; Euler beam: 4.7300^2 / (2 pi) c r / L^2; twisting: series for the torsion constant of a rectangle
  let sum = 0; for (let n = 1; n < 40; n += 2) sum += Math.tanh((n * Math.PI * a) / (2 * b)) / n ** 5;
  const J = (a * b ** 3 / 3) * (1 - ((192 * b) / (Math.PI ** 5 * a)) * sum), ip = (a * b * (a * a + b * b)) / 12;
  assert.ok(Math.abs(first('lengthwise') / (c / 2) - 1) < 0.01);
  assert.ok(Math.abs(first('twisting') / (Math.sqrt((G * J) / (8000 * ip)) / 2) - 1) < 0.02);
  for (const [n, t] of [['bending through the thickness', b], ['bending across the width', a]] as Array<[string, number]>) { const r = first(n) / (((4.7300407 ** 2 / (2 * Math.PI)) * c * t) / Math.sqrt(12)); assert.ok(r > 0.93 && r < 1.0, `${n} ${r}`); }
  assert.ok((s.notes as string[]).some((n) => /shape of the modes/.test(n)));
});

test('flat and compact bodies', async () => {
  const p: Any = await runStudy(await prepareRun({ spec: box([1, 0.9, 0.05], 9, 0.25), library: null } as Any));
  assert.equal(p.modeNames[6], 'bending of the plate');
  const q: Any = await runStudy(await prepareRun({ spec: box([1, 0.9, 0.8], 7, 0.5), library: null } as Any));
  assert.equal(q.modeNames, undefined);
});

test('silicon cantilever plate along [110]: first bending frequency between narrow-beam and wide-plate theory', async () => {
  const s: Any = await runStudy(await prepareRun({ spec: YAML.parse(fs.readFileSync(at('sims/silicon-cantilever-vibration.yaml'), 'utf8')), hFactor: 0.5 } as Any));
  const [C11, C12, C44] = [165.64e9, 63.94e9, 79.51e9], det = (C11 - C12) * (C11 + 2 * C12), s11 = (C11 + C12) / det, s12 = -C12 / det, q = s11 - s12 - 1 / (2 * C44);
  const sL = s11 - q / 2, sT = s12 + q / 2, beam = (m: number): number => ((1.8751041 ** 2 / (2 * Math.PI)) * Math.sqrt(m / 2329) * 5e-6) / Math.sqrt(12) / 1e-8;
  const lo = beam(1 / sL), hi = beam(1 / (sL - sT ** 2 / sL));   // free or suppressed bending across the width
  console.log('silicon cantilever', Array.from(s.steps.values as Float64Array, (f, i) => `${(f / 1e3).toFixed(1)} kHz ${s.modeNames[i]}`), 'theory', lo, hi);
  assert.ok(s.steps.values[0] > lo && s.steps.values[0] < hi);
  assert.equal(s.modeNames[0], 'bending through the thickness');
  assert.ok(s.modeNames.includes('twisting'));
});

/** eigenfrequency study of boxes (name: [x range, y range, z range], m), a polygon plate or a rectangle, steel-like */
const body = async (features: Any[], held: string[], hmax: number, nModes: number, dim = 3, more: Any = {}): Promise<Any> => {
  const sel = features.filter((x) => !['polygon', 'circle'].includes(x.type)).map((x) => `dom:${x.id}`);
  return runStudy(await prepareRun({ spec: { schema: 'amp-spec/0', id: 'b', title: 'b', params: {}, geometry: { dim, features }, materials: more.materials ?? [{ id: 's', override: { E: '200 GPa', nu: 0.3, rho: '8000 kg/m^3' }, select: sel }],
    physics: [{ id: 'el', type: 'elastic', select: sel, settings: { model: dim === 3 ? '3d' : more.model }, bcs: held.length ? [{ id: 'c', type: 'fixed', select: held }] : [] }], mesh: { size: { hmax: `${hmax} m` } }, studies: [{ id: 'e', type: 'eigen', physics: ['el'], settings: { nModes } }] }, library: null } as Any));
};
const block = (id: string, ...r: number[][]): Any => ({ id, type: 'box', settings: { size: r.map(([a, b]) => `${+(b! - a!).toFixed(9)} m`), center: r.map(([a, b]) => `${+((a! + b!) / 2).toFixed(9)} m`) } });
const strip = { id: 'q', type: 'rect', settings: { size: ['1 m', '0.1 m'], center: ['0.5 m', '0.05 m'] } };

test('no names where the shape or the support does not prove them', async () => {
  const cases: Array<[string, Any[], string[], number, number, number?, Any?]> = [
    ['tuning fork', [block('h', [0, 0.3], [0, 0.12], [0, 0.04]), block('p1', [0.3, 1.5], [0, 0.04], [0, 0.04]), block('p2', [0.3, 1.5], [0.08, 0.12], [0, 0.04])], ['bnd:h.xmin'], 0.06, 8],
    ['strip clamped along its long side', [strip], ['bnd:q.bottom'], 0.03, 8, 2, { model: 'plane-strain' }],
    ['ridge clamped along its bottom', [block('b', [0, 1], [0, 0.1], [0, 0.15])], ['bnd:b.zmin'], 0.06, 8],
    ['slab clamped at its bottom', [block('b', [0, 1], [0, 1], [0, 0.05])], ['bnd:b.zmin'], 0.12, 8],
    ['L beam', [block('b', [0, 1.5], [0, 0.2], [0, 0.03]), block('w', [0, 1.5], [0, 0.03], [0.03, 0.2])], ['bnd:b.xmin', 'bnd:w.xmin'], 0.08, 8],
    ['two separate beams', [block('p1', [0, 1], [0, 0.05], [0, 0.05]), block('p2', [0, 0.6], [0.2, 0.25], [0, 0.05])], ['bnd:p1.xmin', 'bnd:p2.xmin'], 0.05, 8],
    ['paddle on a beam', [block('b', [0, 1], [0.18, 0.22], [0, 0.02]), block('p', [1, 1.4], [0, 0.4], [0, 0.02])], ['bnd:b.xmin'], 0.05, 8],
    ['bar of two materials', [block('b', [0, 0.5], [0, 0.1], [0, 0.06]), block('p', [0.5, 1], [0, 0.1], [0, 0.06])], ['bnd:b.xmin'], 0.05, 4, 3, { materials: [{ id: 's', override: { E: '200 GPa', nu: 0.3, rho: '8000 kg/m^3' }, select: ['dom:b'] }, { id: 't', override: { E: '70 GPa', nu: 0.3, rho: '2700 kg/m^3' }, select: ['dom:p'] }] }],
  ];
  for (const [name, f, held, h, n, dim, more] of cases) {
    const s: Any = await body(f, held, h, n, dim, more);
    assert.equal(s.modeNames, undefined, `${name}: ${s.modeNames}`);
    assert.ok(!(s.notes as string[] ?? []).some((x) => /shape of the modes/.test(x)), name);
  }
});

test('bars held at an end and plates held at their edge keep their names, in any direction', async () => {
  const has = (s: Any, i: number, name: string): void => assert.equal(s.modeNames?.[i], name, String(s.modeNames));
  const sq: Any = await body([block('b', [0, 1], [0, 0.1], [0, 0.1])], ['bnd:b.xmin'], 0.05, 6);
  for (const i of [0, 1]) has(sq, i, 'bending');
  assert.ok(sq.modeNames.includes('twisting') && sq.modeNames.includes('lengthwise'));
  const c = Math.cos(0.6), d = Math.sin(0.6), pts = [[0, 0], [1, 0], [1, 0.13], [0, 0.13]].map(([x, y]) => [`${(c * x! - d * y!).toFixed(6)} m`, `${(d * x! + c * y!).toFixed(6)} m`]);
  const turned: Any = await body([{ id: 'q', type: 'polygon', settings: { points: pts } }, { id: 'st', type: 'extrude', settings: { layers: [{ id: 'a', thickness: '0.1 m', sketch: ['q'] }] } }], ['bnd:q.e3.a'], 0.05, 6);
  has(turned, 0, 'bending through the thickness'); has(turned, 1, 'bending across the width');
  has(await body([strip], ['bnd:q.left'], 0.03, 6, 2, { model: 'plane-stress' }), 0, 'bending');
  const plate: Any = await body([block('b', [0, 0.5], [0, 0.4], [0, 0.02])], ['xmin', 'xmax', 'ymin', 'ymax'].map((x) => `bnd:b.${x}`), 0.07, 4);
  assert.deepEqual(plate.modeNames, Array(4).fill('bending of the plate'));
  const rod: Any = await body([{ id: 'o', type: 'circle', settings: { radius: '0.05 m', center: ['0 m', '0 m'] } }, { id: 'st', type: 'extrude', settings: { layers: [{ id: 'a', thickness: '1 m', sketch: ['o'] }] } }], ['bnd:st.bottom'], 0.05, 6);
  for (const i of [0, 1]) has(rod, i, 'bending');
  assert.ok(rod.modeNames.includes('twisting'));
});

test('thin held beam: named after its motion, not a rigid one; oblique rollers leave their free motions at 0 Hz', async () => {
  const c = Math.cos(0.6), d = Math.sin(0.6), turn = (x: number, y: number): string[] => [`${c * x - d * y} mm`, `${d * x + c * y} mm`];
  const run = async (pts: number[][], bcs: Any[], hmax: string, nModes: number): Promise<Any> => runStudy(await prepareRun({ library: null, spec: { schema: 'amp-spec/0', id: 'b', title: 'b', params: {}, geometry: { dim: 2, features: [{ id: 'q', type: 'polygon', settings: { points: pts.map(([x, y]) => turn(x!, y!)) } }] },
    materials: [{ id: 's', override: { E: '200 GPa', nu: 0.3, rho: '8000 kg/m^3' }, select: ['dom:q'] }], physics: [{ id: 'el', type: 'elastic', select: ['dom:q'], settings: { model: 'plane-stress' }, bcs }], mesh: { size: { hmax } }, studies: [{ id: 'e', type: 'eigen', physics: ['el'], settings: { nModes } }] } } as Any));
  const thin = await run([[0, 0], [1, 0], [1, 2e-4], [0, 2e-4]], [{ id: 'c', type: 'fixed', select: ['bnd:q.e3'] }], '1 um', 2);
  assert.ok(Math.abs(thin.steps.values[0] / 161.54 - 1) < 0.01, String(thin.steps.values));
  assert.deepEqual(thin.modeNames, ['bending', 'bending']);
  const slide = await run([[0, 0], [1, 0], [1, 0.2], [0, 0.2]], [{ id: 'r', type: 'roller', select: ['bnd:q.e0'] }], '0.1 mm', 3);
  assert.ok(slide.steps.values[0] === 0 && slide.steps.values[1] > 1e5, String(slide.steps.values));
});
