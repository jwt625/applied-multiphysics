// SPDX-License-Identifier: GPL-3.0-or-later
// Entries that are switched off or not finished (@amp/spec active.ts, DevLog-089 s.8), up to the solved values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeData, couplingHints, runnable, switchedOff, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '../src/index.ts';

const reg = physicsRegistry();
type D = Record<string, any>;
const model = (): D => ({
  schema: 'amp-spec/0', id: 't', title: 't', params: { w: '2 mm' },
  geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['w', 'w'], center: ['0 mm', '0 mm'] } }, { id: 'b', type: 'rect', settings: { size: ['w', 'w'], center: ['w', '0 mm'] } }] },
  materials: [{ id: 'm', select: ['dom:a'], override: { k: '1 W/(m*K)' } }],
  physics: [
    { id: 'ht', type: 'heat', select: ['dom:a'], bcs: [{ id: 't0', type: 'temperature', select: ['bnd:a.left'], settings: { T: '300 K' } }, { id: 't1', type: 'temperature', select: ['bnd:a.right'], settings: { T: '310 K' } }] },
    { id: 'es', type: 'electrostatics', select: ['dom:a'], bcs: [] },
  ],
  mesh: { size: { hmax: 'w/4' } },
  studies: [{ id: 's1', type: 'stationary', physics: ['ht'] }, { id: 's2', type: 'stationary', physics: ['es'] }],
  provenance: { values: { 'geometry.features.1.settings.size': { basis: 'user' }, 'physics.0.bcs.0': { basis: 'user' }, 'physics.0.bcs.1.settings.T': { basis: 'user' } } },
});
const at = (d: unknown) => validateSpec(d, reg).issues.map((i) => `${i.pointer} ${i.message}`);

test('the base model is complete', () => assert.deepEqual(at(model()), []));

test('switched off: not checked, not in the model that runs, paths of the others follow; places are those of the file', () => {
  const d = model();
  d.physics[0].bcs[0] = { id: 't0', type: 'temperature', select: [], enabled: false };
  assert.deepEqual(at(d), []);
  const v = validateSpec(d, reg);
  assert.deepEqual(v.spec!.physics![0]!.bcs!.map((b) => b.id), ['t1']);
  assert.deepEqual(Object.keys((activeData(d) as D).provenance.values), ['geometry.features.1.settings.size', 'physics.0.bcs.0.settings.T']);
  assert.equal(d.physics[0].bcs.length, 2, 'the model itself is not changed');
  d.physics[0].bcs[1].settings.T = '3 mm';
  assert.match(at(d)[0]!, /^\/physics\/0\/bcs\/1\/settings\/T /);
  const same = model();
  assert.equal(activeData(same), same);
});

test('a shape that is switched off: what still refers to it says so; its id stays taken', () => {
  const d = model();
  d.geometry.features[0].enabled = false;
  assert.ok(at(d).length >= 3 && at(d).every((x) => /it is disabled/.test(x)), at(d).join('\n'));
  d.geometry.features[0].enabled = undefined; delete d.geometry.features[0].enabled;
  d.geometry.features[1] = { id: 'a', type: 'rect', enabled: false };
  assert.match(at(d).join(), /geometry\/features\/1\/id duplicate id 'a': used by shape 1 and by shape 2 \(switched off\)/);
});

test('not finished: left out and named when the study does not read it, else the run is refused with the list', () => {
  const d = model();
  d.physics[1].bcs.push({ id: 'g', type: 'ground', select: [] });
  d.studies.push({ id: 's3', type: 'eigen', physics: ['ht'], settings: {} });
  d.params.gap = {};
  const heat = runnable(d, reg, { study: 's1' });
  assert.ok(heat.data && heat.check.ok);
  assert.deepEqual(heat.left.map((l) => [l.pointer.split('/').slice(1, 6).join('/'), l.what]).sort(), [['params/gap/value', 'parameter gap'], ['physics/1/bcs/0/select', 'condition g'], ['studies/2/settings/nModes', 'study s3']]);
  const es = runnable(d, reg, { study: 's2' });
  assert.equal(es.data, null, 'a condition of the solved physics is never left out silently');
  assert.match(es.needs.map((n) => `${n.what}: ${n.why}`).join(), /condition g: nothing selected yet/);
  assert.equal(runnable(d, reg, { study: 's3' }).data, null);
  // a parameter without a value that the solved part uses
  d.geometry.features[0].settings.size = ['gap', 'w'];
  const g = runnable(d, reg, { study: 's1' });
  assert.equal(g.data, null);
  assert.match(g.needs.map((n) => n.what).join(), /shape a|parameter gap/);
});

test('places in the list of a refusal are those of the file, after a switched-off entry and entries left out', () => {
  const d = model();
  d.physics[0].bcs.unshift({ id: 'off', type: 'temperature', select: [], enabled: false });
  d.physics[0].bcs.push({ id: 'new', type: 'temperature', select: ['bnd:b.left'] });
  assert.match(runnable(d, reg, { study: 's1' }).needs[0]!.pointer, /^\/physics\/0\/bcs\/3/);
});

test('the picture of the geometry leaves out shapes that are not finished, and what refers to them', () => {
  const d = model();
  d.geometry.features.push({ id: 'c', type: 'rect', settings: {} });
  d.materials.push({ id: 'n', select: ['dom:c'] });
  const r = runnable(d, reg, 'geometry');
  assert.deepEqual((r.data as D).geometry.features.map((f: D) => f.id), ['a', 'b']);
  assert.ok(r.left.some((l) => l.what === 'shape c'));
  assert.equal(runnable(d, reg, { study: 's1' }).data, null, 'a solve is not run on fewer shapes than the model has');
});

test('two solved physics that a coupling could join and none does', () => {
  const d = model();
  d.physics.push({ id: 'ec', type: 'currents', select: ['dom:a'] }, { id: 'el', type: 'elastic', select: ['dom:a'] });
  d.studies[0].physics = ['ec', 'ht', 'el'];
  const h = couplingHints(d, reg).filter((x) => x.study === 's1');
  assert.deepEqual(h.map((x) => [x.from, x.to, ...x.types]), [['ec', 'ht', 'joule-heating'], ['ht', 'el', 'thermal-expansion']]);
  d.couplings = [{ id: 'j', type: 'joule-heating', from: 'ec', to: 'ht' }];
  assert.deepEqual(couplingHints(d, reg).filter((x) => x.study === 's1').map((x) => x.from), ['ht']);
});

test('messages of entries just added are short', () => {
  const d = model();
  d.geometry.features[0].settings.size = ['', 'w'];
  d.physics[0].bcs[0].select = [];
  d.params.p = {};
  const m = at(d).join('\n');
  assert.match(m, /\/geometry\/features\/0\/settings\/size\/0 no value yet/);
  assert.match(m, /nothing selected yet/);
  assert.match(m, /\/params\/p.*(value|param)/);
  assert.doesNotMatch(m, /undefined|invalid value/);
});

test('a run with switched-off entries gives the values of the model without them', async () => {
  const off = model(), gone = model();
  off.physics[0].bcs[0].enabled = false; off.geometry.features[1].enabled = false;
  off.physics[0].bcs.push({ id: 'q', type: 'temperature', select: ['bnd:a.left'], settings: { T: '350 K' } });
  gone.physics[0].bcs[0].settings.T = '350 K'; gone.geometry.features.splice(1, 1); delete gone.provenance;
  const T = async (spec: D) => { const s = await runStudy(await prepareRun({ spec, studyId: 's1' } as never)) as D; return [...s.fields[0].data] as number[]; };
  const a = await T(off), b = await T(gone);
  assert.equal(a.length, b.length);
  assert.ok(a.every((v, i) => Math.abs(v - b[i]!) < 1e-9));
  assert.ok(Math.abs(Math.max(...a) - 350) < 1e-9);
});

test('what is switched off in the solved study is named, in other physics not', () => {
  const d = model();
  assert.deepEqual(switchedOff(d, 's1'), []);
  d.physics[0].bcs[0].enabled = false; d.geometry.features[1].enabled = false;
  d.physics.push({ id: 'zz', type: 'heat', select: [], bcs: [{ id: 'far', type: 'temperature', enabled: false, select: [] }] });
  assert.deepEqual(switchedOff(d, 's1'), [`shape ${d.geometry.features[1].id}`, `condition ${d.physics[0].bcs[0].id} of ${d.physics[0].id}`]);
  assert.deepEqual(switchedOff(d), switchedOff(d, 's1'), 'no study named: the first');
});

test('an id used twice stops the run with both places; neither entry is left out', () => {
  const d = model();
  d.results = { datasets: [{ id: 'sol', type: 'solution', data: 's1' }], plots: [{ id: 't0', type: 'plot2d', data: 'sol', items: [{ id: 'field', type: 'surface', expr: 'T' }] }] };
  const r = runnable(d, reg, { study: 's1' });
  assert.equal(r.data, null);
  assert.deepEqual(r.left, []);
  assert.deepEqual(r.needs.map((n) => [n.pointer, n.what]), [['/results/plots/0/id', "id 't0'"]]);
  assert.match(r.needs[0]!.why, /used by condition 1 of physics 'ht' and by plot 1;/);
  assert.ok(runnable(d, reg, 'geometry').data, 'the shapes can still be drawn');
  // also between two entries this study does not read, and beside an unfinished one
  const e = model();
  e.physics[1].bcs.push({ id: 'g', type: 'ground', select: [] }, { id: 'g', type: 'ground', select: ['bnd:a.left'] });
  assert.match(runnable(e, reg, { study: 's1' }).needs.map((n) => n.why).join(), /condition 1 of physics 'es' and by condition 2 of physics 'es'/);
  // the same id for two followed temperatures of a time study
  const h = model();
  h.physics[0].settings = { response: ['dom:a', 'bnd:a.left'].map((s) => ({ id: 'rise', select: [s], T: ['305 K'] })) };
  assert.match(at(h).join(), /duplicate id 'rise': used by response 1 and by response 2/);
});
