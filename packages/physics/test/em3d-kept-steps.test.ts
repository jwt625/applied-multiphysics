// SPDX-License-Identifier: GPL-3.0-or-later
// Fields that a reduced sweep keeps: all while they fit, else those the results name and an even choice of the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evenSteps, FIELD_MEMORY, neededSteps } from '../src/em3d/kept-steps.ts';
import { rect, runSpec, stackSpec } from './em3d-common.ts';

const f = Array.from({ length: 21 }, (_, i) => (10 + i) * 1e9), F = ['E_re', 'normE'];
const model = (evals: object[], plots: object[], settings: object = {}) => ({ ...stackSpec({ features: [rect('p', [0, 6], [0, 1])], layers: [['g', 0.4, ['p']]], hmax: 1, f, settings: { farField: false, sweep: 'reduced', ...settings },
  bcs: [{ id: 'm', type: 'pec', select: ['bnd:st.bottom', 'bnd:st.top'] }, ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:p.${e}.g`], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } }))] }),
  results: { datasets: [{ id: 'sol', type: 'solution', data: 'fd' }, { id: 'other', type: 'solution', data: 'elsewhere' }, { id: 'pt', type: 'cutpoint', data: 'sol', points: [['3 mm', '0.5 mm', '0.2 mm']] }], evaluations: evals, plots } });
const need = (evals: object[], plots: object[]) => { const n = neededSteps(model(evals, plots), 'fd', f, F); return n === 'all' ? n : [...n].sort((a, b) => a - b); };
const max = (more: object) => ({ id: 'e', data: 'sol', items: [{ id: 'peak', type: 'max', expr: 'em.normE', method: 'nodal', over: ['dom:st'], ...more }] });

test('steps that the results name', () => {
  assert.deepEqual(need([], []), []);
  assert.deepEqual(need([max({ steps: 3 })], [{ id: 'a', type: 'plot3d', data: 'sol', steps: { values: [17.4], unit: 'GHz' }, items: [{ id: 's', type: 'slice', expr: 'em.normE' }] }]), [3, 7]);
  assert.deepEqual(need([max({ steps: 'last' })], [{ id: 'a', type: 'plot3d', data: 'sol', items: [{ id: 's', type: 'slice', expr: 'em.normE' }] }]), [20]);
  // a table or a curve of the field over the frequency reads each; one of S reads no field, and another study does not count
  assert.equal(need([max({})], []), 'all');
  assert.equal(need([], [{ id: 'a', type: 'plot1d', items: [{ id: 's', type: 'pointgraph', data: 'pt', expr: 'abs(em.E_re.x)' }] }]), 'all');
  assert.deepEqual(need([{ id: 'e', data: 'sol', items: [{ id: 'm', type: 'global', expr: 'em.S11_dB' }] }, { ...max({}), data: 'other' }], []), []);
});

test('an even choice around them', () => {
  assert.deepEqual([...evenSteps(21, new Set(), 5)].sort((a, b) => a - b), [0, 5, 10, 15, 20]);
  assert.deepEqual([...evenSteps(21, new Set([3]), 4)].sort((a, b) => a - b), [0, 3, 11, 20]);
  assert.equal(evenSteps(21, new Set([1, 2, 3, 4]), 2).size, 6, 'what is needed is kept beyond the limit');
  assert.equal(evenSteps(3, new Set(), 9).size, 3);
});

test('a reduced sweep over the limit keeps the chosen fields, the same as without a limit, and every single value', async () => {
  const spec = (settings: object = {}) => { const m = model([max({ steps: 4 })], [], settings); m.results.datasets = m.results.datasets.filter((d: { id: string }) => d.id !== 'other'); return m; }, at = (s: { fields: Array<{ step?: number }> }) => [...new Set(s.fields.map((x) => x.step))], before = FIELD_MEMORY.bytes;
  const whole = await runSpec(spec());
  assert.equal(at(whole).length, 21, 'small: all kept');
  assert.ok(!/fields: kept/.test((whole.notes ?? []).join()));
  try {
    FIELD_MEMORY.bytes = (6.5 / 21) * whole.fields.reduce((n, x) => n + x.data.byteLength + (x.elementNodal?.byteLength ?? 0), 0);
    const few = await runSpec(spec()), steps = at(few);
    assert.equal(steps.length, 6); for (const k of [0, 4, 20]) assert.ok(steps.includes(k));
    assert.deepEqual(few.scalars, whole.scalars);
    const pick = (s: typeof few) => s.fields.find((x) => x.name === 'normE' && x.step === 4)!.data;
    assert.deepEqual(pick(few), pick(whole));
    assert.match(few.notes!.join(), /fields: kept at 6 of 21 frequencies \(10, .*14, .*30 GHz\).*name it in a plot and compute again/);
    assert.equal(at(await runSpec(spec({ sweepFields: true }))).length, 21);
  } finally { FIELD_MEMORY.bytes = before; }
});
