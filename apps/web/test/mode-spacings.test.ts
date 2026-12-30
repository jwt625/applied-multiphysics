// SPDX-License-Identifier: GPL-3.0-or-later
// Plot item `spacings`: valid only on an eigen study, offered there by the menu, drawn as bins of area 1 with the two comparison curves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, validateSpec } from '@amp/spec';
import type { PlotGroup } from '@amp/spec';
import type { ResultsClient, ResultsRun } from '../src/lib/results/api.ts';
import { physicsRegistry } from '@amp/physics';
import { plot1dData, plotGroup } from '../src/lib/results/plot-data.ts';
import { addMenu, type PlotCtx } from '../src/lib/results/plot-ops.ts';

const sim = (id: string) => (parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')) as { data: unknown }).data as { studies: Array<{ id: string }>; results: { plots: Array<{ id: string; type: string; items: unknown[] }> } };
const run = (kind: string, values: number[]) => ({ solution: { steps: { kind, values: Float64Array.from(values), unit: 'Hz' } }, mesh: { dim: 2 }, studies: sim('wave-billiard-triangle').studies.map((x) => x.id) }) as unknown as ResultsRun;

test('mode spacings: histogram of area 1 with two curves; other studies, short lists and a second item are refused', async () => {
	const spec = sim('wave-billiard-triangle'), g = plotGroup(spec, 'gaps')!;
	// a square: many equal frequencies, so the first bin is the highest
	const f: number[] = []; for (let m = 1; m < 40; m++) for (let n = 1; n < 40; n++) f.push(Math.hypot(m, n)); f.sort((a, b) => a - b);
	const d = await plot1dData({} as ResultsClient, spec, g, run('eigen', f.slice(0, 400)));
	assert.deepEqual(d.errors, []);
	assert.equal(d.series.length, 3);
	const { x, y } = d.series[0]!; let area = 0; for (let i = 1; i < x.length; i++) area += (Number(x[i]) - Number(x[i - 1])) * Number(y[i]);
	assert.ok(Math.abs(area - 1) < 1e-9, `area ${area}`);
	assert.equal(Math.max(...Array.from(y)), Number(y[1]));
	const says = async (group: PlotGroup, r: ResultsRun) => (await plot1dData({} as ResultsClient, spec, group, r)).errors[0]?.message ?? '';
	assert.match(await says(g, run('freq', f.slice(0, 400))), /eigen study/);
	assert.match(await says(g, run('eigen', f.slice(0, 20))), /at least 50 modes/);
	assert.match(await says({ ...g, items: [...g.items, { id: 'two', type: 'global', expr: 'a' }] } as unknown as PlotGroup, run('eigen', f.slice(0, 400))), /alone/);
});

test('mode spacings: menu and validation ask for an eigen study', () => {
	const entry = (id: string) => { const data = sim(id), g = data.results.plots.find((p) => p.type === 'plot1d')!; return addMenu({ data, mesh: null, sol: null, names: {} } as unknown as PlotCtx, 'plots', g.id).find((e) => e.type === 'spacings')!; };
	assert.equal(entry('wave-billiard-triangle').disabled, undefined);
	assert.match(entry('half-wave-dipole').disabled ?? '', /eigen study/);
	const bad = sim('silicon-unlike-guides'); bad.results.plots.push({ id: 'h', type: 'plot1d', items: [{ id: 'h1', type: 'spacings', data: 'sol_modes' }] });
	const v = validateSpec(bad as never, physicsRegistry()) as { issues: Array<{ message: string }> };
	assert.ok(v.issues.some((i) => /needs the solution of an eigen study/.test(i.message)), v.issues.map((i) => i.message).join('; '));
});
