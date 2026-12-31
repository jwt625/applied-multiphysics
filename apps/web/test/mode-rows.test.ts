// SPDX-License-Identifier: GPL-3.0-or-later
// Values of a mode, a frequency or a plot stand only where they belong: the numbered scalars of a coupled solution on the
// line of their mode, a plot at its own step after a mode was clicked, a far field at its own frequency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import type { Wave2DExtras } from '../src/lib/engine/protocol.ts';
import { modeTable } from '../src/lib/state/modes.ts';
import { openPlot, openPlotById } from '../src/lib/state/show-plot.ts';
import { farFieldAt } from '../src/lib/gfx/driven.ts';
import { pickStep } from '../src/lib/gfx/step-pick.ts';
import { checkFields, checkModes, checkPlots } from '../scripts/plot-check.ts';

const spec = parseYaml(readFileSync(new URL('../../../sims/gaas-microdisk-om.yaml', import.meta.url), 'utf8')).data as any;
const ctx = await prepareRun({ spec, physicsId: spec.studies[0].physics[0], studyId: 'eig', hFactor: 2, level: 0 } as Parameters<typeof prepareRun>[0]) as any;
const sol = await runStudy(ctx, { studyId: 'eig' }) as Solution, mesh = ctx.mesh as Mesh;

test('disk with optical and mechanical modes: every number stands on the line of its mode', () => {
	const t = modeTable(sol)!, col = (k: string) => { const i = t.columns.findIndex((c) => c.key === k); assert.ok(i >= 0, k); return t.rows.map((r) => r.cells[i]!); };
	assert.equal(t.rows.length, 10);
	const v = (k: string) => { const x = sol.scalars[k]!.value; return Number.isFinite(x) ? x : null; }, none = (n: number) => Array<null>(n).fill(null);
	for (const base of ['meff', 'xzpf']) for (const key of [base, `mech.${base}`]) assert.deepEqual(col(key), [...none(4), ...[0, 1, 2, 3, 4, 5].map((k) => v(`mech.${base}_${k}`))], key);
	assert.deepEqual(col('opt.m'), [...[0, 1, 2, 3].map((k) => v(`opt.m_${k}`)), ...none(6)]);
	// the frequencies of the scalars are those of the lines, so a column of its own would repeat them
	for (let k = 0; k < 6; k++) assert.equal(sol.scalars[`mech.f_${k}`]!.value, t.rows[4 + k]!.value);
	assert.deepEqual(t.columns.filter((c) => /(^|\.)f$/.test(c.key)), []);
});

test('mode lines by hand: one physics keeps its numbers, a mode that does not exist is left out', () => {
	const steps = { kind: 'eigen' as const, values: Float64Array.of(5, 6, 7), unit: 'Hz' }, q = (value: number) => ({ value, unit: '1' });
	const one = modeTable({ steps, scalars: { Q_0: q(1), Q_2: q(3) }, fields: [] })!;
	assert.deepEqual(one.rows.map((r) => r.cells), [[1], [null], [3]]);
	const f = (physics: string, step?: number) => ({ physics, ...(step === undefined ? {} : { step }) }), two = modeTable({ steps, scalars: { 'b.Q_0': q(1), 'b.Q_1': q(2), 'c.R_1': q(4) }, fields: [f('a', 0), f('a', 1), f('b', 2), f('c')] })!;
	assert.deepEqual(two.rows.map((r) => r.cells), [[null, null], [null, 4], [1, null]], 'b has one mode, on the last line; c has no steps of its own');
});

test('the check of all models finds numbers on a wrong line and a field of another step', async () => {
	const { faults } = await checkPlots(spec, 'eig', sol, mesh); assert.deepEqual(faults, []);
	// the two former rules: line = number of the scalar, and the n-th stored entry of a field, clamped
	const oldModes = (s: Parameters<typeof modeTable>[0]) => modeTable(s && { ...s, fields: [] }), oldPick = (list: readonly FieldData[], step: number | 'last') => ({ field: list[step === 'last' ? list.length - 1 : Math.min(step, list.length - 1)] ?? null, missing: '' });
	assert.ok(checkModes(sol, oldModes).some((x) => x.name === 'mech.meff' && x.step === 2)); assert.deepEqual(checkModes(sol), []);
	const wrong = checkFields(sol, oldPick);
	assert.ok(wrong.some((x) => x.name === 'opt.E_rphiz' && x.step === 5 && /of step 3 instead/.test(x.message))); assert.ok(wrong.some((x) => x.name === 'mech.u' && x.step === 0)); assert.deepEqual(checkFields(sol, pickStep), []);
	// a plot set to a step that its field does not have draws nothing: a fault of the model
	const bad = structuredClone(spec); bad.results.plots[0].steps = 6;
	assert.match((await checkPlots(bad, 'eig', sol, mesh)).faults.map((x) => x.message).join(), /opt\.E_rphiz has no step 6 \(it has 0 to 3\)|has no step 6/);
});

test('band structure: a wavevector stands on the line of each of its modes, and a lost or wrong one is found', async () => {
	const bands = parseYaml(readFileSync(new URL('../../../sims/phc-square-rods-bands.yaml', import.meta.url), 'utf8')).data as any, st = bands.studies[0];
	const c = await prepareRun({ spec: bands, physicsId: st.physics[0], studyId: st.id, hFactor: 3, level: 0 } as Parameters<typeof prepareRun>[0]) as any, b = await runStudy(c, { studyId: st.id }) as Solution, t = modeTable(b)!, i = t.columns.findIndex((x) => /(^|\.)kx$/.test(x.key)), key = t.columns[i]!.key;
	assert.ok(t.rows.length > Object.keys(b.scalars).filter((k) => /^kx_\d+$/.test(k)).length / 4 && t.rows.every((r) => r.cells[i] !== null));
	assert.deepEqual(checkModes(b), []);
	const bent = (f: (k: number, v: number | null) => number | null) => (s: Parameters<typeof modeTable>[0]) => { const x = modeTable(s)!; return { ...x, rows: x.rows.map((r) => ({ ...r, cells: r.cells.map((v, j) => (j === i ? f(r.k, v) : v)) })) }; };
	assert.ok(checkModes(b, bent((k, v) => (k === 2 ? null : v))).some((x) => x.name === key && x.step === 2));
	assert.ok(checkModes(b, bent((k, v) => (k === 2 ? v! + 1 : v))).some((x) => x.name === key && x.step === 2));
});

test('opening a plot forgets the mode clicked before, from the tree and by the agent', () => {
	let mode: number | null = 5; const log: string[] = [], v = { dropMode: () => { mode = null; }, select: (p: string) => { log.push(p); }, show: (id: string, type: string) => { log.push(`${id} ${type} ${mode}`); } };
	const plots = [{ id: 'a', type: 'plot1d' }, { id: 'b', type: 'plot2d' }];
	assert.deepEqual(openPlotById(v, plots, 'b'), { ok: true }); assert.deepEqual(log, ['/results/plots/1', 'b plot2d null']);
	mode = 5; openPlot(v, 'a', 'plot1d'); assert.equal(log.at(-1), 'a plot1d null');
	mode = 5; const no = openPlotById(v, plots, 'c'); assert.equal(no.ok, false); assert.match((no as { message: string }).message, /ids: a, b/); assert.equal(mode, 5, 'nothing was opened');
});

test('far field: the one of the shown frequency, or the reason why there is none', () => {
	const ff = (s: number) => ({ phi: [0, 1], sigma2d: [s, 2 * s] }), w = { kind: 'emw', perFrequency: [{ f: 1e8, farField: ff(1) }, { f: 2e8 }, { f: 3e8, farField: ff(3) }] } as unknown as Wave2DExtras;
	assert.deepEqual([0, 2].map((k) => [farFieldAt(w, k).ff!.f, farFieldAt(w, k).ff!.max, farFieldAt(w, k).missing]), [[1e8, 2, ''], [3e8, 6, '']]);
	assert.deepEqual(farFieldAt(w, 1), { ff: null, missing: 'no far field at this step' });
	assert.deepEqual(farFieldAt(w, 7), { ff: null, missing: 'no step 7 (the solve has 3)' });
});

test('band diagram: the wavevector of a line is that of its shape', async () => {
	const one = parseYaml(readFileSync(new URL('../../../sims/phc-square-rods-bands.yaml', import.meta.url), 'utf8')).data as any;
	Object.assign(one.studies[0].settings, { interpolate: 1, nBands: 3 });
	const c = await prepareRun({ spec: one, physicsId: one.studies[0].physics[0], studyId: one.studies[0].id, hFactor: 3, level: 0 } as Parameters<typeof prepareRun>[0]) as any;
	const s = await runStudy(c, { studyId: one.studies[0].id }) as Solution & { wave2d: { bands: { k: number[][]; fieldSteps: Array<{ step: number; k: number }> } } };
	const t = modeTable(s)!, b = s.wave2d.bands;
	for (const [i, key] of ['kx', 'ky'].entries()) { const at = t.columns.findIndex((x) => x.key.endsWith(key)); assert.deepEqual(t.rows.map((r) => r.cells[at]), b.fieldSteps.map((f) => b.k[f.k]![i])); }
	// the first three shapes belong to the first point of the path, the next ones to the second named point
	assert.notDeepEqual(b.fieldSteps.map((f) => f.k), b.fieldSteps.map((f) => f.step));
});
