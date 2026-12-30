// SPDX-License-Identifier: GPL-3.0-or-later
// Every physics and every two-way coupling against every study type: solved, carried as a steady state, or refused with
// a sentence that names the physics, the study type and what it can do. Before studies.ts, solids, electrostatics and
// currents answered a frequency or time study with their stationary result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { modules, physicsRegistry, planStudy, prepareRun, registry, runStudy, studyReadiness, studyUse, COUPLINGS } from '../src/index.ts';
import { COUPLING_STUDIES, PHYSICS_STUDIES } from '../src/studies.ts';

type Any = any;
const TYPES = ['stationary', 'time', 'frequency', 'eigen', 'mode', 'bands'];
// written out here, not read from the code
const EXPECT: Record<string, string[]> = {
  heat: ['stationary', 'time', 'frequency'], moisture: ['stationary', 'time'], elastic: ['stationary', 'eigen', 'bands', 'frequency'], electrostatics: ['stationary'],
  currents: ['stationary'], magnetostatics: ['stationary', 'frequency'], semiconductor: ['stationary'], 'em-modes': ['mode'], emw: ['frequency', 'eigen', 'bands'],
  'emw-axisym': ['eigen'], 'emw-2d': ['frequency', 'eigen', 'bands'], acoustics: ['frequency', 'eigen'], circuit: ['frequency'], equation: ['eigen'], hyperelastic: ['stationary'],
};
const PAIRS: Record<string, string[]> = { piezoelectric: ['stationary', 'eigen', 'bands', 'frequency'], 'acoustic-structure': ['eigen', 'frequency'], optomechanical: ['eigen'] };
const sketch = (physics: string[], type: string, couplings: Any[] = []): Any => ({ schema: 'amp-spec/0', id: 's', title: 's', geometry: { dim: 2, features: [] }, materials: [],
  physics: physics.map((t, i) => ({ id: `p${i}`, type: t, select: [], bcs: [] })), couplings, studies: [{ id: 'st', type, physics: physics.map((_, i) => `p${i}`), settings: {} }] });

test('every physics states its studies, and the list of study types is complete', () => {
  assert.deepEqual(Object.keys(PHYSICS_STUDIES).sort(), modules.map((m) => m.type).sort());
  assert.deepEqual(Object.keys(EXPECT).sort(), modules.map((m) => m.type).sort());
  assert.deepEqual(Object.keys(COUPLING_STUDIES).sort(), COUPLINGS.filter((c) => c.kind === 'monolithic').map((c) => c.type).sort());
  assert.deepEqual(physicsRegistry().list('study').map((r) => r.type).sort(), [...TYPES, 'parametric'].sort());
});

test('each physics with each study type: readiness and run agree, and a refusal is a sentence', async () => {
  for (const [t, solves] of Object.entries(EXPECT)) for (const type of TYPES) for (const swept of [false, true]) {
    const spec = sketch([t], type), what = `${t}, ${type}`;
    if (swept) spec.studies.push({ id: 'sw', type: 'parametric', physics: ['p0'], settings: { study: 'st', sweep: [] } });
    const id = swept ? 'sw' : 'st', study = spec.studies.at(-1), told = (r: string): boolean => /cannot be solved in|^no study/.test(r);
    const reasons = studyReadiness(spec, id).reasons.filter(told), alone = registry[t]!.readiness(spec, 'p0').reasons.filter(told);
    if (solves.includes(type)) { assert.deepEqual([reasons, alone], [[], []], what); assert.equal(studyUse(spec, study, 'p0').as, 'solves'); continue; }
    assert.equal(reasons.length, 1, `${what}: ${reasons.join(' | ')}`); assert.ok(alone.length >= 1, what);
    assert.match(reasons[0]!, new RegExp(`^'p0' cannot be solved in an? ${type} study \\('st'`)); for (const s of solves) assert.ok(reasons[0]!.includes(s), reasons[0]);
    const ctx: Any = { spec, study, physicsId: 'p0', progress: () => {}, signal: new AbortController().signal, mesh: {}, materials: {} };
    await assert.rejects(registry[t]!.run(ctx), /cannot be solved in/, what);
    await assert.rejects(runStudy(ctx), /not ready: .*cannot be solved in/, what);
  }
});

test('two-way couplings with each study type', () => {
  for (const c of COUPLINGS.filter((x) => x.kind === 'monolithic')) for (const type of TYPES) {
    const r = planStudy(sketch([c.from, c.to], type, [{ id: 'c', type: c.type, from: 'p0', to: 'p1' }]), 'st').reasons.filter((x) => /cannot be solved in/.test(x));
    if (PAIRS[c.type]!.includes(type)) assert.deepEqual(r, [], `${c.type}, ${type}`);
    else { assert.equal(r.length, 1, r.join(' | ')); assert.ok(r[0]!.includes(`the ${c.type} coupling is solved in`), r[0]); }
  }
});

test('one-way couplings: a steady physics is carried by a time or mode study only', () => {
  const chain = (physics: string[], links: Array<[string, number, number]>, type: string): string[] => {
    const s = sketch(physics, type, links.map(([t, a, b], i) => ({ id: `c${i}`, type: t, from: `p${a}`, to: `p${b}` }))); return physics.map((_, i) => studyUse(s, s.studies[0], `p${i}`).as ?? 'no');
  };
  const solid: [string[], Array<[string, number, number]>] = [['currents', 'heat', 'elastic'], [['joule-heating', 0, 1], ['thermal-expansion', 1, 2]]];
  assert.deepEqual(chain(...solid, 'time'), ['steady', 'solves', 'steady']); assert.deepEqual(chain(...solid, 'stationary'), ['solves', 'solves', 'solves']);
  assert.deepEqual(chain(...solid, 'eigen'), ['no', 'no', 'solves']); assert.ok(chain(...solid, 'frequency').includes('no'));
  assert.deepEqual(chain(solid[0], [solid[1][0]!], 'time'), ['steady', 'solves', 'no']);   // a solid without a link is not carried
  assert.deepEqual(chain(['currents', 'heat', 'em-modes'], [['joule-heating', 0, 1], ['thermo-optic', 1, 2]], 'mode'), ['steady', 'steady', 'solves']);
  assert.deepEqual(chain(['electrostatics', 'em-modes'], [['electro-optic', 0, 1]], 'mode'), ['steady', 'solves']);
  assert.deepEqual(chain(['electrostatics', 'em-modes'], [], 'mode'), ['no', 'solves']);
  // modes at a steady temperature need a mode study for wavelength and number of modes; a time study gives two sets of steps
  assert.match(studyUse(sketch(['heat', 'em-modes'], 'time', [{ id: 'c', type: 'thermo-optic', from: 'p0', to: 'p1' }]), { id: 'st', type: 'time', physics: ['p0', 'p1'] } as Any, 'p1').reason!, /cannot be solved in a time study/);
  const s = sketch(['heat', 'em-modes'], 'stationary', [{ id: 'c', type: 'thermo-optic', from: 'p0', to: 'p1' }]);
  assert.match(studyUse(s, s.studies[0], 'p1').reason!, /the model has a mode study/); s.studies.push({ id: 'm', type: 'mode', physics: ['p1'] }); assert.equal(studyUse(s, s.studies[0], 'p1').as, 'modes');
});

test('solved for real: the same bar at rest, driven slowly, and refused in time; a sweep given as the study solves its inner study', async () => {
  const spec: Any = { schema: 'amp-spec/0', id: 's', title: 's', params: { F: { value: 1, unit: 'MPa' } }, geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['2 m', '1 m'], center: ['1 m', '0.5 m'] } }] },
    materials: [{ id: 'm', override: { E: '100 GPa', nu: '0', rho: '7800 kg/m^3', eps_r: '1', sigma: '1 S/m' }, select: ['dom:p'] }],
    physics: [{ id: 'a', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' }, bcs: [{ id: 'f', type: 'fixed', select: ['bnd:p.left'] }, { id: 'l', type: 'boundary-load', select: ['bnd:p.right'], settings: { traction: ['F', '0 Pa'] } }] }],
    mesh: { size: { hmax: '0.5 m' } }, studies: [{ id: 'rest', type: 'stationary', physics: ['a'] }, { id: 'sw', type: 'parametric', physics: ['a'], settings: { study: 'rest', sweep: [{ param: 'F', values: ['1 MPa'] }] } },
      { id: 'hz', type: 'frequency', physics: ['a'], settings: { values: ['100 Hz'] } }, { id: 'tr', type: 'time', physics: ['a'], settings: { start: '0 s', stop: '1 s', dt: '0.5 s', method: 'bdf1' } }] };
  const run = async (studyId: string): Promise<Any> => runStudy(await prepareRun({ spec, library: null, studyId } as Any));
  const at = await run('rest'), sw = await run('sw');
  assert.ok(Math.abs(at.scalars.u_max.value / 2e-5 - 1) < 1e-9, `${at.scalars.u_max.value}`);   // F L / E
  assert.equal(sw.scalars.u_max.value, at.scalars.u_max.value); assert.ok(sw.notes.some((n: string) => /'sw' is a parametric study: this run solves/.test(n)));
  const k = 2 * Math.PI * 100 * Math.sqrt(7800 / 1e11), hz = await run('hz');   // a bar driven at its end: u = F tan(k L) / (E k)
  assert.ok(Math.abs(hz.scalars.u_max.value / ((1e6 * Math.tan(2 * k)) / (1e11 * k)) - 1) < 1e-5, `${hz.scalars.u_max.value}`);
  assert.equal(studyReadiness(spec, 'tr').ready, false); await assert.rejects(run('tr'), /elasticity is solved in stationary, eigen, bands and frequency studies/);
});

test('modes inside a stationary study are allowed as before', () => {
  const spec = parseYaml(readFileSync(new URL('../../../sims/aln-block-heater.yaml', import.meta.url), 'utf8')).data as Any;
  spec.studies.push({ id: 'rest', type: 'stationary', physics: ['ht', 'ewg'] });
  assert.deepEqual(['ht', 'ewg'].map((p) => studyUse(spec, spec.studies.at(-1), p).as), ['solves', 'modes']);
});

test('all models: every study is one that its physics solve', () => {
  const dir = new URL('../../../sims/', import.meta.url); let n = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) { const s = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as Any; for (const st of s.studies ?? []) for (const p of st.physics ?? []) { n++; assert.equal(studyUse(s, st, p).reason, undefined, f); } }
  assert.ok(n > 150, `${n}`);
});
