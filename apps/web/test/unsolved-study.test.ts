// SPDX-License-Identifier: GPL-3.0-or-later
// A plot of a study that is not the solved one draws nothing and says so. Two studies can have a field of the same name
// (the TE and the TM modes, the voltage of a resistance and of a capacitance): the field of the solved one is not the other's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '@amp/spec';
import { prepareRun, runStudy } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalNodal, type AdapterRun } from '../src/lib/results/adapter.ts';
import { baseField, fieldRef, openingItem, plot1dData, plotGroup } from '../src/lib/results/plot-data.ts';
import { cutLinePatch, cutPointPatch, quickViewPatch, type QuickView } from '../src/lib/results/plot-ops.ts';
import { notSolvedText, plotReads, plotStays, plotUnsolved, plotWaited, sweepOfTable, unsolvedStudy } from '../src/lib/state/study-results.ts';
import { checkOthers, checkPlots } from '../scripts/plot-check.ts';
import { pickStep } from '../src/lib/gfx/step-pick.ts';
import { modeTable } from '../src/lib/state/modes.ts';

const load = (id: string) => parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as any;
async function solve(spec: any, study: string, hFactor = 3) {
	const st = spec.studies.find((x: any) => x.id === study), ctx = await prepareRun({ spec, physicsId: st.physics[0], studyId: study, hFactor, level: 0 } as Parameters<typeof prepareRun>[0]) as any;
	return { sol: await runStudy(ctx, { studyId: study }) as Solution, mesh: ctx.mesh as Mesh };
}
/** the rule before: the field by its name, whichever study is solved */
const byName: typeof baseField = (_data, g, expr, sol, _solved, physics, axisym) => ({ ref: g && sol ? fieldRef(expr, sol.fields, physics, axisym) : null, other: null });

// the last two: studies of the same physics, so neither the physics nor the field tells them apart
for (const [id, seen] of [['cu-tsv-rc', 'V'], ['silicon-strip-titania-coating', 'normE'], ['steel-bar-lengthwise', 'u'], ['graphene-heater-ring', 'T'], ['sic-microdisk-breathing', 'u']] as const) {
	test(`${id}: after solving each study alone the plots of the other one say that it is not solved`, async () => {
		const spec = load(id); let drawn = 0;
		for (const st of spec.studies.filter((x: any) => x.type !== 'parametric')) {
			const { sol, mesh } = await solve(spec, st.id), r = await checkPlots(spec, st.id, sol, mesh);
			assert.deepEqual(r.faults, []); assert.ok(r.other > 0);
			// the earlier rule is found
			drawn += (await checkOthers(spec, st.id, sol, mesh, { pick: pickStep, modes: modeTable, base: byName })).faults.filter((f) => f.message.includes(`draws ${seen}`) && f.message.includes(`of study ${st.id}`)).length;
			for (const g of spec.results.plots.filter((x: any) => x.type !== 'plot1d')) {
				const b = baseField(spec, g, g.items[0].expr, sol, st.id, spec.physics.map((p: any) => p.id), !!mesh.axisym), other = unsolvedStudy(spec, g.data, st.id);
				assert.equal(b.other, other); if (other) assert.equal(b.ref, null); else assert.ok(b.ref, `${g.id} is drawn`);
			}
		}
		assert.ok(drawn > 0, 'the field of the other study was drawn');
	});
}

test('the words of the view are those of the results adapter', async () => {
	const spec = load('cu-tsv-rc'), [a, b] = spec.studies.map((x: any) => x.id) as [string, string], { sol, mesh } = await solve(spec, a);
	const run: AdapterRun = { key: 'k', solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: [a], label: '' };
	assert.equal(evalNodal(spec, '1', run, { dataset: spec.results.datasets.find((d: any) => d.data === b).id }).error, notSolvedText(b));
});

const MODEL = { physics: [{ id: 'p' }, { id: 'q' }], studies: [{ id: 'a', type: 'stationary', physics: ['p'] }, { id: 'b', type: 'stationary', physics: ['q'] }, { id: 's', type: 'parametric', settings: { study: 'b' } }], geometry: { dim: 2 },
	results: { datasets: [{ id: 'da', type: 'solution', data: 'a' }, { id: 'db', type: 'solution', data: 'b' }, { id: 'ds', type: 'solution', data: 's' }, { id: 'cut', type: 'cutline', data: 'db' }],
		evaluations: [{ id: 'ev', data: 'da', items: [] }], tables: [{ id: 't', from: 'ev' }],
		plots: [{ id: 'one', type: 'plot2d', data: 'da', items: [] }, { id: 'two', type: 'plot1d', items: [{ id: 'l', type: 'linegraph', data: 'cut' }, { id: 'off', type: 'linegraph', data: 'da', enabled: false }] }, { id: 'three', type: 'plot1d', items: [{ id: 'g', type: 'tablegraph', table: 't' }] }] } };

test('which study a plot waits for: through cut lines and tables, not for items that are off', () => {
	assert.equal(unsolvedStudy(MODEL, 'da', null), null, 'the default run is the first study'); assert.equal(unsolvedStudy(MODEL, 'cut', null), 'b'); assert.equal(unsolvedStudy(MODEL, 'cut', 's'), 'b', 'a sweep is not the study it repeats'); assert.equal(unsolvedStudy(MODEL, 'ds', 'b'), 's', 'one solve is not the sweep'); assert.equal(unsolvedStudy(MODEL, undefined, 'b'), null);
	assert.deepEqual(plotUnsolved(MODEL, 'one', 'a'), []); assert.deepEqual(plotUnsolved(MODEL, 'one', 'b'), ['a']); assert.deepEqual(plotUnsolved(MODEL, 'two', 'a'), ['b']); assert.deepEqual(plotUnsolved(MODEL, 'two', 'b'), []); assert.deepEqual(plotUnsolved(MODEL, 'three', 's'), ['a']); assert.deepEqual(plotUnsolved(MODEL, 'gone', 'a'), []);
	assert.equal(plotWaited(MODEL, 'two', 'a', 'b'), true); assert.equal(plotWaited(MODEL, 'two', 'b', 'b'), false); assert.equal(plotWaited(MODEL, 'one', 'a', 'b'), false);
	assert.equal(plotReads(MODEL, 'two', 'b'), true); assert.equal(plotReads(MODEL, 'two', 's'), false, 'a sweep is not the study it repeats'); assert.equal(plotReads(MODEL, 'two', 'a'), false); assert.equal(plotReads(MODEL, 'three', null), true, 'the default run'); assert.equal(plotReads(MODEL, null, 'a'), false);
	// opened before anything was solved: it stays when the first run answers for it
	assert.equal(plotStays(MODEL, 'two', undefined, 'b'), true); assert.equal(plotStays(MODEL, 'two', undefined, 'a'), false); assert.equal(plotStays(MODEL, null, undefined, 'b'), false);
	assert.equal(plotStays(MODEL, 'two', 'a', 'b'), true); assert.equal(plotStays(MODEL, 'two', 'b', 'b'), false);
});

test('a table over a sweep: one solved point is no curve, the plot asks for the sweep', async () => {
	const m = { ...MODEL, results: { ...MODEL.results, evaluations: [{ id: 'ev', data: 'ds', items: [{ id: 'v', type: 'global', expr: 'x' }] }] } }, g = plotGroup(m, 'three')!;
	assert.equal(sweepOfTable(m, g.items[0]!), 's'); assert.equal(sweepOfTable(MODEL, g.items[0]!), null);
	assert.deepEqual(plotUnsolved(m, 'three', 'b'), ['s']); assert.deepEqual(plotUnsolved(m, 'three', 's'), []); assert.deepEqual(plotUnsolved(m, 'three', 'a'), ['s']);
	assert.equal(plotStays(m, 'three', 'b', 's'), true); assert.equal(plotStays(m, 'three', undefined, 'b'), false);
	const run = { solution: { steps: { kind: 'freq', name: 'frequency', unit: 'Hz', values: [1, 2] }, fields: [], scalars: {} }, studies: ['b'] } as unknown as Parameters<typeof plot1dData>[3];
	const d = await plot1dData({} as Parameters<typeof plot1dData>[0], m, g, run);
	assert.deepEqual([d.series, d.errors], [[], [{ id: 'g', message: notSolvedText('s') }]]);
});

test('a far field and the spacings of modes are those of their own study', async () => {
	const farField = { theta: [0, 1], phi: [0, 1], realizedGain: [1, 2, 3, 4] };
	const run = (study: string) => ({ solution: { steps: { kind: 'freq', name: 'frequency', unit: 'Hz', values: [1, 2] }, fields: [], scalars: {}, wave3d: { perFrequency: [{ farField }, { farField }] } }, mesh: { dim: 3 }, studies: [study] }) as unknown as Parameters<typeof plot1dData>[3];
	const draw = (item: object, study: string) => { const m = { ...MODEL, results: { ...MODEL.results, plots: [{ id: 'g', type: 'plot1d', data: 'da', items: [item] }] } }; return plot1dData({} as Parameters<typeof plot1dData>[0], m, plotGroup(m, 'g')!, run(study)); };
	const gain = { id: 'i', type: 'farfield', quantity: 'realizedGain' }, own = await draw(gain, 'a'), other = await draw(gain, 'b');
	assert.deepEqual(own.errors, []); assert.ok(own.pattern);
	assert.equal(other.pattern, undefined); assert.deepEqual(other.errors, [{ id: 'i', message: notSolvedText('a') }]);
	assert.deepEqual((await draw({ id: 'i', type: 'spacings' }, 'b')).errors, [{ id: 'i', message: notSolvedText('a') }]);
});

test('quick view: opens on a plot of the solved study, else on the quantity of another one without its step', () => {
	const items = [{ group: 'one', expr: 'p.T', step: 5 }, { group: 'late', expr: 'q.T', step: 2 }], data = { ...MODEL, results: { ...MODEL.results, plots: [...MODEL.results.plots, { id: 'late', type: 'plot2d', data: 'db', items: [] }] } };
	assert.deepEqual(openingItem(data, items, 'a'), items[0]); assert.deepEqual(openingItem(data, items, 'b'), items[1]);
	assert.equal(openingItem(data, items.slice(0, 1), 'b')!.expr, 'p.T'); assert.equal(openingItem(data, items.slice(0, 1), 'b')!.step, undefined); assert.equal(openingItem(data, [], 'b'), null);
});

test('a line, a point or a saved view made from the shown solution belongs to its study', () => {
	const sol = { fields: [{ name: 'T', components: 1, space: 'H1P1' }], scalars: {} } as unknown as Solution, view: QuickView = { field: 'T', comp: -1, components: 1, axisym: false, step: 0, nSteps: 1, unit: 'K', rule: 'full', log: false, colormap: 'auto', contours: false, levels: 14, wire: false } as QuickView;
	const values = (p: { patch: readonly unknown[] } | null) => (p!.patch as Array<{ value?: unknown }>).flatMap((x) => (Array.isArray(x.value) ? x.value : [x.value])) as Array<Record<string, any>>;
	for (const [study, ds, expr] of [['a', 'da', 'p.T'], ['b', 'db', 'q.T'], [null, 'da', 'p.T']] as const) {
		const ctx = { data: MODEL, sol, study };
		assert.equal(values(cutLinePatch(ctx, [0, 0], [1, 0], null)).find((x) => x.type === 'cutline')!.data, ds); assert.equal(values(cutPointPatch(ctx, [0, 0])).find((x) => x.type === 'cutpoint')!.data, ds);
		const g = values(quickViewPatch(ctx, view)).find((x) => x.type === 'plot2d')!; assert.equal(g.data, ds); assert.equal(g.items[0].expr, expr);
	}
	// no dataset of that study yet: it is added, not the one of another study taken
	const bare = { ...MODEL, results: { datasets: [MODEL.results.datasets[0]!] } }, ctx = { data: bare, sol, study: 'b' };
	for (const p of [cutLinePatch(ctx, [0, 0], [1, 0], 'q.T'), cutPointPatch(ctx, [0, 0]), quickViewPatch(ctx, view)]) { const v = values(p), d = v.find((x) => x.type === 'solution')!; assert.equal(d.data, 'b'); assert.equal(v.find((x) => ['cutline', 'cutpoint', 'plot2d'].includes(x.type))!.data, d.id); assert.match(p!.pointer, p!.id.startsWith('pg') ? /plots\/0$/ : /datasets\/2$/); }
});
