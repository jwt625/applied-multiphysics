// SPDX-License-Identifier: GPL-3.0-or-later
// A time study that starts from the solution of a steady study (study setting startFrom;
// DevLog/lanes/2026-12-30-heat-cp-of-t.md): it stays at rest while nothing changes, moves to the new steady state after a
// load has changed, and is refused where it cannot work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nCells, rectTriMesh } from '../src/common/mesh.ts';
import { solveHeat } from '../src/heat/index.ts';
import { physicsRegistry, prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { validateSpec } from '@amp/spec';

type Any = any;
const GEO: Record<string, Any> = {
  '2D': [{ dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['10 mm', '4 mm'], center: ['5 mm', '2 mm'] } }] }, 'bnd:p.left', 'bnd:p.right', '1 mm'],
  axisymmetric: [{ dim: 2, axisym: true, features: [{ id: 'p', type: 'rect', settings: { size: ['10 mm', '4 mm'], center: ['5 mm', '2 mm'] } }] }, 'bnd:p.bottom', 'bnd:p.right', '1 mm'],
  '3D': [{ dim: 3, features: [{ id: 'p', type: 'box', settings: { size: ['10 mm', '4 mm', '4 mm'], center: ['5 mm', '2 mm', '2 mm'] } }] }, 'bnd:p.xmin', 'bnd:p.xmax', '2 mm'],
};
/** cold side at 20 mK, heat flux into another side; k and cp grow with T */
const spec = (dim: string, q: Any = '2 W/m^2', o: Any = {}): Any => { const [geometry, hot, cold, hmax] = GEO[dim]!; return { schema: 'amp-spec/0', id: 'c', title: 'c', geometry,
  materials: [{ id: 'm', override: { rho: '1000 kg/m^3' }, select: ['dom:p'] }],
  physics: [{ id: 'h', type: 'heat', select: ['dom:p'], settings: { conductivity: [{ select: ['dom:p'], k: '50[W/(m*K)]*(T/1[K])' }], heatCapacity: [{ select: ['dom:p'], cp: '3[J/(kg*K)]*(T/1[K])^3' }], balance: true, ...o.settings },
    bcs: [{ id: 'cold', type: 'temperature', select: [cold], settings: { T: '20 mK' } }, { id: 'hot', type: 'heat-flux', select: [hot], settings: { q } }] }],
  mesh: { size: { hmax } }, studies: [{ id: 'steady', type: 'stationary', physics: ['h'] }, { id: 'run', type: 'time', physics: ['h'], settings: { start: '0 s', stop: '10 ms', dt: '0.1 ms', method: 'bdf2', startFrom: 'steady', ...o.study } }] }; };
const go = async (s: Any, id = 'run'): Promise<Any> => { const r = studyReadiness(s, id); if (!r.ready) throw new Error(r.reasons.join('; ')); return runStudy(await prepareRun({ spec: s, studyId: id }), { studyId: id }); };

for (const dim of Object.keys(GEO)) test(`${dim}: starts at the steady state and stays at rest`, async () => {
  const S = await go(spec(dim), 'steady'), R = await go(spec(dim)), s0 = S.fields[0].data as Float64Array;
  assert.deepEqual(R.fields[0].data, s0); assert.equal(R.steps.values[0], 0);
  let e = 0; for (const f of R.fields) (f.data as Float64Array).forEach((v, i) => { e = Math.max(e, Math.abs(v / s0[i]! - 1)); });
  console.log(`  T ${S.scalars.T_min.value} to ${S.scalars.T_max.value.toFixed(4)} K, largest change ${e.toExponential(1)}, stored power ${(R.scalars.P_stored.value / R.scalars.P_flux.value).toExponential(1)} of the flux`);
  assert.ok(S.scalars.T_max.value > 0.03 && e < 1e-9 && Math.abs(R.scalars.P_stored.value / R.scalars.P_flux.value) < 1e-8);
  assert.ok(R.notes.some((n: string) => /starts from the solution of the stationary study 'steady'/.test(n)), R.notes.join());
});

test('a flux that rises after the start: from one steady state to the next', async () => {
  const q = { expr: 'if(t > 0[s], 6, 2)', unit: 'W/m^2' }, S = await go(spec('2D'), 'steady'), E = await go(spec('2D', '6 W/m^2'), 'steady');
  const R = await go(spec('2D', q, { study: { stop: '20 s', dt: '1 ms', growth: 1.2, dtMax: '0.5 s' } }));
  assert.deepEqual(R.fields[0].data, S.fields[0].data);
  const T = R.fields.at(-1).data as Float64Array; let e = 0; T.forEach((v, i) => { e = Math.max(e, Math.abs(v / E.fields[0].data[i] - 1)); });
  console.log(`  distance from the new steady state at the end ${e.toExponential(1)}, energy error ${R.scalars.E_error.value.toExponential(1)}`); assert.ok(e < 1e-5 && R.scalars.E_error.value < 1e-9);
});

test('T0 is not needed, and a stated one is said to be unused; steps of the time study follow a sweep', async () => {
  const R = await go(spec('2D', undefined, { settings: { T0: '1 K' } })); assert.ok(R.notes.some((n: string) => /T0.*not used/.test(n)) && R.fields[0].data[0] < 0.5);
  const s = spec('2D'); delete s.studies[1].settings.startFrom; await assert.rejects(go(s), /T0/);
});

test('heat from a current: the steady study solves with the same current', async () => {
  const s = spec('2D'); s.materials[0].override.sigma = '1e3 S/m'; s.physics[0].bcs.pop();
  s.physics.push({ id: 'c', type: 'currents', select: ['dom:p'], bcs: [{ id: 'g', type: 'potential', select: ['bnd:p.left'], settings: { V: '0 V' } }, { id: 'v', type: 'potential', select: ['bnd:p.right'], settings: { V: '1 mV' } }] });
  s.couplings = [{ id: 'j', type: 'joule-heating', from: 'c', to: 'h' }]; for (const st of s.studies) st.physics = ['c', 'h'];
  const S = await go(s, 'steady'), R = await go(s), T = (x: Any, i: number) => x.fields.filter((f: Any) => f.name === 'T').at(i).data as Float64Array; let e = 0; T(R, -1).forEach((v, i) => { e = Math.max(e, Math.abs(v / T(S, 0)[i]! - 1)); });
  assert.ok(S.scalars.T_max.value > 0.0201 && e < 1e-9, `${S.scalars.T_max.value} ${e}`);
});

test('refused with a reason: no such study, a time study, itself, another physics, a steady study without a solution, another mesh', async () => {
  const issues = (s: Any): string => validateSpec(s, physicsRegistry()).issues.map((i) => i.message).join('; ');
  assert.equal(issues(spec('2D')), '');
  assert.match(issues(spec('2D', undefined, { study: { startFrom: 'gone' } })), /no study 'gone'/);
  assert.match(issues(spec('2D', undefined, { study: { startFrom: 'run' } })), /'run' is a time study.*stationary/);
  const two = spec('2D'); two.physics.push({ ...structuredClone(two.physics[0]), id: 'other' }); two.physics[1].bcs.forEach((b: Any) => { b.id += '2'; }); two.studies[0].physics = ['other'];
  await assert.rejects(go(two), /'steady'.*does not solve 'h'/);
  const free = spec('2D'); free.physics[0].bcs.shift(); await assert.rejects(go(free), /stationary study 'steady', from which 'run' starts.*nothing fixes the temperature/);
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 2, ny: 2, order: 2 });
  await assert.rejects(solveHeat({ mesh: m, k: new Float64Array(nCells(m)).fill(1), rhoCp: new Float64Array(nCells(m)).fill(1), bcs: [], transient: { t0: 0, t1: 1, dt: 1, T0: new Float64Array(3).fill(1) } }), /another mesh/);
});
