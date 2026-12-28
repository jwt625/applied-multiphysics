// SPDX-License-Identifier: GPL-3.0-or-later
// Mirror and array datasets against the full model solved on its own (DevLog-087): values, integrals, displacement of the
// drawn body and the picture at an instant. The two meshes differ, so the agreement is that of the meshes, not of the copy.
// Run: node --max-old-space-size=1536 --test apps/web/test/full-model.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '@amp/spec';
import { prepareRun, registry } from '@amp/physics';
import { evalDataset, evalItemValue, type AdapterRun } from '../src/lib/results/adapter.ts';
import { datasetShape } from '../src/lib/results/chains.ts';
import { pictureAsk, pictureOf } from '../src/lib/gfx/dataset-picture.ts';
import { drawnAs, waveValue } from '../src/lib/gfx/wave.ts';

type Spec = Record<string, any>;
interface Case { spec: Spec; run: AdapterRun; data: string }
const base = (id: string): Spec => parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as Spec;
async function solve(spec: Spec, study: string, node: Record<string, unknown> | null): Promise<Case> {
  spec.results = { datasets: [{ id: 'sol', type: 'solution', data: study }, ...(node ? [{ ...node, id: 'body', data: 'sol' }] : [])] };
  const ctx = await prepareRun({ spec, physicsId: spec.physics[0].id, studyId: study });
  return { spec, data: node ? 'body' : 'sol', run: { key: study, solution: await registry[spec.physics[0].type]!.run(ctx), mesh: ctx.mesh, params: resolveParams(spec.params).scope, studies: [study], label: '' } };
}
const add = (c: Case, r: Record<string, unknown[]>): Spec => ({ ...c.spec, results: { ...c.spec.results, ...r, datasets: [...c.spec.results.datasets, ...(r.datasets ?? [])] } });
const at = (c: Case, pts: number[][], expr: string): Float64Array => { const v = evalDataset(add(c, { datasets: [{ id: 'at', type: 'cutpoint', data: c.data, points: pts }] }), 'at', expr, c.run); assert.ok(v.values && !v.outside.length, `${expr}: ${v.error ?? `outside ${v.outside}`}`); return v.values; };
const near = (a: ArrayLike<number>, b: ArrayLike<number>, tol: number, what: string) => { let d = 0, m = 0; for (let i = 0; i < a.length; i++) { d = Math.max(d, Math.abs(a[i]! - b[i]!)); m = Math.max(m, Math.abs(b[i]!)); } assert.ok(m > 0 && d <= tol * m, `${what}: ${(d / m).toExponential(2)}`); if (process.env.SHOW) console.log(what, (d / m).toExponential(2)); };
const integral = (c: Case, expr: string, over: string[]): number => { const v = evalItemValue(add(c, { evaluations: [{ id: 'e', data: c.data, items: [{ id: 'i', type: 'integral', expr, ...(c.data === 'sol' ? { over } : {}) }] }] }), 'i', c.run); assert.ok('value' in v, JSON.stringify(v)); return v.si; };

test('a mirrored quarter of a plate is the half plate: displacement, stress, integral, drawn shape', async () => {
  const make = (half: boolean): Spec => {
    const s = base('kirsch-plate');
    s.params = { W: { value: 40, unit: 'mm' }, D: { value: 10, unit: 'mm' }, sigma_inf: s.params.sigma_inf, load_ratio: s.params.load_ratio, q_hole: s.params.q_hole }; s.mesh = { size: { hmax: 'W/40' }, refine: [{ select: ['bnd:hole.edge'], h: 'D/40' }] };
    if (half) { s.geometry.features[0].settings = { size: ['W/2', 'W'], center: ['W/4', '0 mm'] }; const b = s.physics[0].bcs; b[1] = { id: 'pin', type: 'displacement', select: ['pnt:quarter.p0'], settings: { uy: '0 mm' } }; b[3].select = ['bnd:quarter.bottom', 'bnd:hole.edge']; }
    return s;
  };
  const Q = await solve(make(false), 'std1', { type: 'mirror', planes: [{ normal: [0, 1] }] }), H = await solve(make(true), 'std1', null);
  const P = [[0.012, 0.004], [0.012, -0.004], [0.003, -0.009], [0.003, 0.009], [0.018, -0.017], [0.007, -0.001]], uy = (c: Case) => { const v = at(c, P, 'solid.u.y'), m = v.reduce((x, y) => x + y, 0) / v.length; return v.map((x) => x - m); };
  near(at(Q, P, 'solid.u.x'), at(H, P, 'solid.u.x'), 1e-4, 'u.x'); near(uy(Q), uy(H), 1e-4, 'u.y');   // the half plate is held at a corner
  for (const e of ['solid.sxx', 'solid.sxy', 'solid.mises']) near(at(Q, P, e), at(H, P, e), 1e-2, e);
  for (const e of ['solid.mises^2', 'solid.sxx']) near([integral(Q, e, ['dom:plate'])], [integral(H, e, ['dom:plate'])], 1e-4, `integral of ${e}`);
  const sh = datasetShape(Q.spec, 'body'), ask = pictureAsk(Q.run.solution, 0, 'solid.sxx', sh, ['solid'], false, 'solid.u'), p = pictureOf(evalDataset(Q.spec, 'body', 'solid.sxx', Q.run, { more: ask.more }), ask, { label: '', expr: '', eigen: false, axisym: false });
  assert.ok(!('error' in p) && p.disp && p.flat);
  const n = p.disp.length / 2, some = Array.from({ length: 40 }, (_, j) => Math.floor((j * n) / 40)).filter((i) => { const x = p.flat!.d.pos[2 * i]! + p.flat!.d.c0[0], y = p.flat!.d.pos[2 * i + 1]! + p.flat!.d.c0[1]; return Math.hypot(x, y) > 0.0055 && x > 1e-4 && x < 0.0199 && Math.abs(y) < 0.0199; });
  const X = some.map((i) => [p.flat!.d.pos[2 * i]! + p.flat!.d.c0[0], p.flat!.d.pos[2 * i + 1]! + p.flat!.d.c0[1]]);
  assert.ok(some.length > 10 && X.some((x) => x[1]! < 0) && X.some((x) => x[1]! > 0));
  near(some.map((i) => p.disp![2 * i]!), at(H, X, 'solid.u.x'), 1e-4, 'drawn motion along x');
  const y = some.map((i) => p.disp![2 * i + 1]!), w = at(H, X, 'solid.u.y'), k = w.reduce((q, v, i) => q + v - y[i]!, 0) / w.length;
  near(y, w.map((v) => v - k), 1e-4, 'drawn motion along y');
});

test('half a pair of wires around an axis, mirrored in z, is the pair: current keeps its direction, field and total', async () => {
  const make = (both: boolean): Spec => {
    const w = both ? ['up', 'down'] : ['up'], dom = w.map((x) => `dom:${x}`), wire = (id: string, z: string) => ({ id, type: 'circle', settings: { center: ['10 mm', z], radius: '1 mm' } });
    return {
      schema: 'amp-spec/0', id: 'pair', title: 'pair', params: {},
      geometry: { dim: 2, axisym: true, features: [{ id: 'box', type: 'rect', settings: both ? { size: ['40 mm', '80 mm'], center: ['20 mm', '0 mm'] } : { size: ['40 mm', '40 mm'], center: ['20 mm', '20 mm'] } }, wire('up', '3 mm'), ...(both ? [wire('down', '-3 mm')] : []), { id: 'air', type: 'difference', settings: { base: 'box', tools: w, keepTools: true } }] },
      materials: [{ id: 'a', override: { mu_r: 1, sigma: { value: 0, unit: 'S/m' } }, select: ['dom:air'] }, { id: 'c', override: { mu_r: 1, sigma: { value: 5.8e7, unit: 'S/m' } }, select: dom }],
      physics: [{ id: 'mf', type: 'magnetostatics', select: ['dom:air', ...dom], settings: { netCurrent: true }, bcs: [{ id: 'coil', type: 'coil-current', select: dom, settings: { turns: w.length, current: '1 A' } }, { id: 'outer', type: 'magnetic-insulation', select: ['bnd:box.right', 'bnd:box.top', ...(both ? ['bnd:box.bottom'] : [])] }] }],
      mesh: { size: { hmax: '1.5 mm' }, refine: [{ select: dom, h: '0.1 mm' }] }, studies: [{ id: 'std', type: 'frequency', physics: ['mf'], settings: { values: ['20 kHz'] } }]
    };
  };
  const one = await solve(make(false), 'std', { type: 'mirror', planes: [{ normal: [0, 1] }] }), two = await solve(make(true), 'std', null);
  const air = [[0.005, 0.002], [0.005, -0.002], [0.015, 0.006], [0.015, -0.006], [0.008, 0.001], [0.008, -0.001]], wire = [[0.0098, 0.0034], [0.0098, -0.0034], [0.0106, 0.0025], [0.0106, -0.0025]];
  for (const e of ['mf.A_phi_re', 'mf.A_phi_im']) near(at(one, air, e), at(two, air, e), 2e-3, e);
  // derivatives of the solved potential: the two halves of the pair, solved together, differ by as much between themselves
  for (const e of ['mf.Br_re', 'mf.Bz_re']) near(at(one, air, e), at(two, air, e), 2e-2, e);
  // values at a point go with the mesh: with 0.06 mm in the wires the current agrees to 5e-3
  for (const e of ['mf.J_re', 'mf.J_im']) near(at(one, wire, e), at(two, wire, e), 3e-2, e);
  // the current of both wires is 2 A; with the volume weight of the turn it is compared with the pair
  for (const e of ['mf.J_re', 'mf.J_re/(2*pi*r)']) near([integral(one, e, ['dom:up'])], [integral(two, e, ['dom:up', 'dom:down'])], 1e-3, `integral of ${e}`);
});

test('an array of one wedge cell is three wedges solved together: complex field, and the picture at an instant', async () => {
  const one = base('anti-reflection-glass-wedges'), three = structuredClone(one);
  const g = three.geometry.features, w = [-1, 0, 1];
  g[0].settings.size[0] = '3*a'; g[3].settings.size[0] = '3*a';
  g.splice(1, 2, ...w.map((k) => ({ id: `wedge${k + 1}`, type: 'polygon', settings: { points: [[`${k}*a-a/2`, '0 um'], [`${k}*a+a/2`, '0 um'], [`${k}*a`, 'H']] } })), { id: 'air', type: 'difference', settings: { base: 'above', tools: w.map((k) => `wedge${k + 1}`), keepTools: true } });
  const doms = w.map((k) => `dom:wedge${k + 1}`); three.materials[1].select = [...doms, 'dom:glass']; three.physics[0].select = ['dom:air', ...doms, 'dom:glass'];
  const A = await solve(one, 's', { type: 'array', copies: [3] }), B = await solve(three, 's', null), P: number[][] = [];
  for (const x of [-250, -130, -20, 45, 120, 205, 290]) for (const y of [-300, 90, 500, 800]) P.push([x * 1e-9, y * 1e-9]);
  const v = (c: Case) => ['w.Ez_re', 'w.Ez_im'].map((e) => at(c, P, e)) as [Float64Array, Float64Array], [ar, ai] = v(A), [br, bi] = v(B), k = Math.sqrt(3);   // a port sends the same power in both: its field falls with the root of the width
  near([...ar, ...ai], [...br, ...bi].map((x) => k * x), 1e-3, 'complex field');
  // the drawn copies at 0, 90 and 180 degrees against the three cells at that instant
  const sh = datasetShape(A.spec, 'body'), ask = pictureAsk(A.run.solution, 0, 'w.Ez_re', sh, ['w'], false, null), p = pictureOf(evalDataset(A.spec, 'body', 'w.Ez_re', A.run, { more: ask.more }), ask, { label: '', expr: '', eigen: false, axisym: false });
  assert.ok(!('error' in p) && p.wave?.im && p.flat);
  const n = p.values.length, some = Array.from({ length: 60 }, (_, j) => Math.floor((j * n) / 60)), X = some.map((i) => [p.flat!.d.pos[2 * i]! + p.flat!.d.c0[0], p.flat!.d.pos[2 * i + 1]! + p.flat!.d.c0[1]].map((q, k) => q * (k ? 1 : 1 - 1e-6) + (k ? (250e-9 - q) * 1e-6 : 0))), re = at(B, X, 'w.Ez_re'), im = at(B, X, 'w.Ez_im');
  for (const deg of [0, 90, 180]) { const t = (deg * Math.PI) / 180, d = drawnAs(p.ask.wave!, { phase: t }); near(some.map((i) => waveValue([p.wave!.re[i]!], [p.wave!.im![i]!], d.mode, d.cs)), re.map((r, i) => k * (r * Math.cos(t) - im[i]! * Math.sin(t))), 2e-3, `picture at ${deg} degrees`); }
});
