// SPDX-License-Identifier: GPL-3.0-or-later
// Rubber between rigid walls from a model file: line contact against the theory of Hertz, path of the study, refusals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { planStudy, prepareRun, runStudy } from '../src/index.ts';

type Any = any;
const C10 = 0.7e6, C01 = 0.2e6, G = 2 * (C10 + C01), K = 100 * G;
const box = (id: string, y: number): Any => ({ id, type: 'rect', settings: { size: ['8 mm', '1 mm'], center: ['0 mm', `${y} mm`] } });
/** Round rubber bar, radius 5 mm, between two flat plates; drawn with gaps of 0.2 mm that `start` closes. */
const bar = (travel: string[], o: { friction?: number; h?: string; hc?: string } = {}): Any => ({
  schema: 'amp-spec/0', id: 'bar', title: 'bar', params: { travel: { value: 0, unit: 'mm' } },
  geometry: { dim: 2, features: [{ id: 'bar', type: 'circle', settings: { radius: '5 mm', center: ['0 mm', '0 mm'] } }, box('low', -5.7), box('top', 5.7)] },
  materials: [{ id: 'rubber', select: ['dom:bar'], override: { C10: '0.7 MPa', C01: '0.2 MPa', bulk_modulus: `${K} Pa` } }],
  physics: [{ id: 'r', type: 'hyperelastic', select: ['dom:bar'], settings: { model: 'plane-strain' }, bcs: [
    { id: 'floor', type: 'contact', select: ['bnd:bar.edge'], settings: { wall: ['bnd:low.top'], start: ['0 mm', '0.2 mm'], friction: o.friction ?? 0 } },
    { id: 'press', type: 'contact', select: ['bnd:bar.edge'], settings: { wall: ['bnd:top.bottom'], start: ['0 mm', '-0.2 mm'], move: ['0 mm', '-travel'], friction: o.friction ?? 0 } }] }],
  mesh: { size: { hmax: o.h ?? '0.6 mm' }, refine: [{ select: ['bnd:bar.edge'], h: o.hc ?? '0.1 mm' }] },
  studies: [{ id: 'st', type: 'stationary', physics: ['r'], settings: { path: { param: 'travel', values: travel } } }],
});
const run = async (s: Any): Promise<Any> => runStudy(await prepareRun(s, { library: null }));

test('round bar between flat plates: force, width, pressure and approach follow Hertz at small load', async () => {
  const travel = [0.025, 0.05, 0.1], s = await run(bar(travel.map((t) => `${t} mm`))), R = 5e-3;
  const nu = (3 * K - 2 * G) / (2 * (3 * K + G)), E = (2 * G) / (1 - nu);
  travel.forEach((t, k) => {
    const v = (n: string): number => s.scalars[`${n}_${k}`].value, F = v('Fy_press'), b = Math.sqrt((4 * F * R) / (Math.PI * E));
    assert.ok(F > 0 && Math.abs(v('Fy_floor') + F) < 1e-6 * F, 'balance');
    // approach of the two plates; the formula takes the bar as a half plane at each contact
    const d = ((2 * F) / (Math.PI * E)) * (2 * Math.log((4 * R) / b) - 1);
    assert.ok(Math.abs(d / (t * 1e-3) - 1) < 4e-3, `approach ${d} at ${t} mm`);
    assert.ok(Math.abs(v('width_press') / 2 - b) < 0.1e-3, `half width ${v('width_press') / 2} against ${b}`);
    assert.ok(Math.abs(v('pmax_press') / ((2 * F) / (Math.PI * b)) - 1) < 0.02, `peak ${v('pmax_press')} against ${(2 * F) / (Math.PI * b)}`);
  });
});

test('path of a study: steps with their unit, fields per step, walls drawn where they are', async () => {
  const s = await run(bar(['0.002 mm', '0.1 mm'], { friction: 0.3, h: '1 mm', hc: '0.3 mm' }));
  assert.deepEqual([s.steps.kind, s.steps.name, s.steps.unit, [...s.steps.values]], ['param', 'travel', 'mm', [0.002, 0.1]]);
  assert.equal(s.fields.filter((f: Any) => f.name === 'u').length, 2);
  assert.ok(s.scalars.Fy_press_1.value > s.scalars.Fy_press_0.value);
  const u = s.fields.find((f: Any) => f.name === 'u' && f.step === 1).data, X = s.mesh.nodes, top = [...Array(X.length / 2).keys()].filter((v) => X[2 * v + 1] > 5.19e-3);
  assert.ok(top.length > 0 && top.every((v) => Math.abs(u[2 * v + 1] + 0.3e-3) < 1e-15), 'plate above: gap and travel');
  assert.ok(s.notes.some((n: string) => /narrower than 3 edges/.test(n)) && s.notes.some((n: string) => /friction depends on the way/.test(n)), s.notes.join('\n'));
});

test('path of a study: refused where it cannot be followed', async () => {
  const plan = (s: Any): string => { try { const p = planStudy(s, 'st') as Any; return (p.reasons ?? []).join('\n'); } catch (e) { return (e as Error).message; } };
  const other = bar(['0.1 mm']); other.physics[0] = { id: 'r', type: 'elastic', select: ['dom:bar'], settings: { model: 'plane-strain' }, bcs: [{ id: 'f', type: 'fixed', select: ['bnd:bar.edge'] }] };
  other.materials[0].override = { E: '1 MPa', nu: 0.3 };
  assert.match(plan(other), /does not follow the path/);
  const shape = bar(['0.1 mm']); shape.geometry.features[0].settings.radius = '5 mm + travel';
  await assert.rejects(run(shape), /'travel' changes the geometry/);
  const self = bar(['0.1 mm']); self.physics[0].bcs[0].settings.wall = ['bnd:bar.edge'];
  await assert.rejects(run(self), /rubber and as wall/);
  const unit = bar(['0.1 Pa']);
  await assert.rejects(run(unit), /dimension/);
});

test('refused: soft bulk, two rubber bodies, a wall that is rubber itself, a start inside the wall, friction along the path', async () => {
  const at = async (edit: (s: Any) => void, why: RegExp): Promise<void> => { const s = bar(['0.1 mm'], { h: '1.5 mm', hc: '1 mm' }); edit(s); await assert.rejects(run(s), why); };
  await at((s) => { s.materials[0].override.bulk_modulus = '1 MPa'; }, /bulk modulus .* below the shear modulus/);
  await at((s) => { s.geometry.features.push({ id: 'b2', type: 'circle', settings: { radius: '1 mm', center: ['7 mm', '0 mm'] } }); s.physics[0].select.push('dom:b2'); s.materials[0].select.push('dom:b2'); }, /more than one body/);
  await at((s) => { s.materials.push({ ...s.materials[0], id: 'r2', select: ['dom:top'] }); s.physics.push({ id: 'p2', type: 'hyperelastic', select: ['dom:top'], settings: { model: 'plane-strain' }, bcs: [{ id: 'hold', type: 'fixed', select: ['bnd:top.top'] }] }); }, /wall of contact 'press' belongs to the deformable body of 'p2'/);
  await at((s) => { s.physics[0].bcs[0].settings.start = ['0 mm', '0.5 mm']; }, /starts 0\.300 mm inside the wall of contact 'floor'/);
  await at((s) => { s.params.mu = { value: 0, unit: '1' }; s.physics[0].bcs[0].settings.friction = 'mu'; s.studies[0].settings.path = { param: 'mu', values: [0, 0.3] }; }, /'mu' changes the friction of contact 'floor'/);
});

test('ring in the groove without friction, free to turn: every step is solved in one part', async () => {
  // its nodes swung between two places on the walls; the steps were then halved, and the model took six times as long
  const s = parseYaml(readFileSync(new URL('../../../sims/rubber-ring-in-groove.yaml', import.meta.url), 'utf8')).data as Any;
  s.params.mu.value = 0; s.params.press.value = 0.05;
  s.studies[0].settings.path.values = ['0.001 mm', '0.05*press', '0.1*press', '0.15*press', '0.2*press'];
  delete s.results; delete s.provenance;
  const r = await run(s), F = r.scalars.Fy_lid_4.value;
  assert.ok(!r.notes.some((n: string) => /smaller parts/.test(n)), r.notes.join('\n'));
  assert.ok(Math.abs(F + r.scalars.Fy_groove_4.value) < 1e-6 * F && Math.abs(r.scalars.Fx_groove_4.value) < 1e-5 * F, 'balance');
});
