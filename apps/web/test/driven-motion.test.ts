// SPDX-License-Identifier: GPL-3.0-or-later
// 3D view of a driven solid: the shape is that of the motion Re(u e^(j phi)), and a plot may name its frequency by value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FieldData, Solution } from '@amp/spec/types';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams, surfaceItems } from '@amp/spec';
import { prepareRun, runStudy } from '@amp/physics';
import { displacement, largestPhase, realModeAt } from '../src/lib/gfx/motion.ts';
import { plotStep } from '../src/lib/gfx/step-pick.ts';
import { stepIndices, type AdapterRun } from '../src/lib/results/adapter.ts';
import { plot1dData } from '../src/lib/results/plot-data.ts';
import { lineFaults, localClient } from '../scripts/plot-check.ts';

const vec = (name: string, data: number[], step?: number): FieldData => ({ name, unit: 'm', space: 'H1P2', components: 3, physics: 'solid', data: Float64Array.from(data), ...(step !== undefined ? { step } : {}) });
const energy = (a: ArrayLike<number>): number => Array.from(a).reduce((s, x) => s + x * x, 0);
// near a resonance: a small real part of another shape, a large imaginary one
const RE = [0.2, 0, 0, 0, 0.1, 0], IM = [0, 0, 2.8, 0.3, 0, -2.5];

test('driven solid: the shape is taken at the phase of the largest motion, not from the real part', () => {
	const d = displacement([vec('u_re', [9, 9, 9, 9, 9, 9], 0), vec('u_im', [0, 0, 0, 0, 0, 0], 0), vec('u_re', RE, 1), vec('u_im', IM, 1)], 1, 'normu')!;
	assert.equal(d.field.name, 'u');
	const at = (phi: number) => energy(RE.map((x, i) => Math.cos(phi) * x - Math.sin(phi) * IM[i]!));
	for (let k = 0; k < 360; k++) assert.ok(at((k * Math.PI) / 180) <= energy(d.field.data) * (1 + 1e-12), `phase ${k}`);
	assert.ok(energy(d.field.data) > 100 * energy(RE)); assert.ok(energy(d.field.data) >= energy(IM));
	assert.ok(Math.abs(largestPhase([1, 2], [0, 0])) === 0, 'without losses: the real part');
});

test('a plot of one part of the displacement deforms by that part; real fields stay as they are', () => {
	const fs = [vec('u_re', RE, 0), vec('u_im', IM, 0)];
	assert.equal(displacement(fs, 0, 'u_re')!.field.data, fs[0]!.data); assert.equal(displacement(fs, 0, 'u_im')!.field.data, fs[1]!.data);
	// a stress at one moment is drawn on the shape of that moment
	assert.equal(displacement(fs, 0, 'sxx_re')!.field.data, fs[0]!.data); assert.equal(displacement(fs, 0, 'sxx_im')!.field.data, fs[1]!.data); assert.equal(displacement(fs, 0, 'sxx_im')!.phase, -Math.PI / 2);
	assert.deepEqual([...displacement(fs, 0, 'u', 0)!.field.data], RE);
	for (const f of [vec('u', RE), vec('u', RE, 0)]) { const d = displacement([f], 0, 'u')!; assert.equal(d.field, f); assert.equal(d.phase, null); }
	assert.equal(displacement([{ ...vec('E', RE), unit: 'V/m' }], 0), null);
});

test('a step given by its value is the nearest stored one, as in the tables; another unit is an error', () => {
	const sol = { fields: [0, 1, 2].map((k) => vec('u_re', RE, k)), steps: { kind: 'freq', values: Float64Array.of(1e9, 2.155e9, 3e9), unit: 'Hz' }, scalars: {} } as unknown as Solution, sel = { values: [2.15], unit: 'GHz' };
	assert.deepEqual(plotStep(sel, sol), { step: 1 }); assert.deepEqual(stepIndices(sol, sel), [1]);
	assert.deepEqual([plotStep([2], sol), plotStep('last', sol), plotStep('first', sol), plotStep(undefined, sol), plotStep(sel, null)], [{ step: 2 }, { step: 'last' }, { step: 0 }, {}, {}]);
	// several: a map draws one of them and says so
	assert.deepEqual([plotStep([1, 2], sol), plotStep([1, 2], sol, 2), plotStep([1, 2], sol, 0), plotStep('all', sol, 1), plotStep({ values: [1, 3], unit: 'GHz' }, sol)], [{ step: 1, of: 2 }, { step: 2, of: 2 }, { step: 1, of: 2 }, { step: 1, of: 3 }, { step: 0, of: 2 }]);
	assert.match(plotStep({ values: [1], unit: 's' }, sol).error!, /does not match/);
	// the opening item of the quick view hands the value on
	const results = { datasets: [{ id: 'd', type: 'solution', data: 'st' }], plots: [{ id: 'g', type: 'plot3d', data: 'd', steps: sel, items: [{ id: 'i', type: 'surface', expr: 'solid.normu' }] }] };
	assert.deepEqual(surfaceItems(results)[0]!.steps, sel);
});

test('the plot check finds a line graph that names a step and draws another one', async () => {
	const spec = parseYaml(readFileSync(new URL('../../../sims/aln-stack-overtones.yaml', import.meta.url), 'utf8')).data as any, id = spec.studies[0].id;
	const ctx = await prepareRun({ spec, studyId: id, physicsId: spec.studies[0].physics[0], hFactor: 3, level: 0 } as Parameters<typeof prepareRun>[0]) as any, solution = await runStudy(ctx, { studyId: id }) as Solution;
	const run: AdapterRun = { key: 'k', solution, mesh: ctx.mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: [id], label: '' }, g = spec.results.plots.find((x: any) => x.id === 'u_depth');
	const draw = (x: any) => plot1dData(localClient(), spec, x, run as never), { steps, ...last } = g;
	assert.deepEqual(steps, [3]); assert.deepEqual(lineFaults(spec, g, await draw(g), run), []);
	assert.match(lineFaults(spec, g, await draw(last), run)[0]!.message, /not that of step 3/);
	assert.equal((await draw({ ...g, steps: [1, 3] })).series.length, 2); assert.match(lineFaults(spec, { ...g, steps: [1, 3] }, await draw(last), run)[0]!.message, /2 steps named, 1 curves drawn/);
});

test('a real mode swings to both sides, also when its magnitude is drawn', () => {
	for (const magnitude of [false, true]) {
		for (const phi of [0, 0.4, 1.2, 2.5]) {
			const a = realModeAt(phi, magnitude), b = realModeAt(phi + Math.PI, magnitude);
			assert.ok(Math.abs(a.shape + b.shape) < 1e-12, 'half a period later the shape is the opposite one');
			assert.ok(Math.abs(a.value - (magnitude ? b.value : -b.value)) < 1e-12);
		}
	}
	assert.equal(realModeAt(Math.PI, true).value, 1);
	assert.equal(realModeAt(Math.PI, true).shape, -1);
});
