// SPDX-License-Identifier: GPL-3.0-or-later
// Inside a metal body that is left out of the electrostatic solve, line plots and point values show the potential of the
// electrode around it, or nothing where it is not known: never 0 V because nothing was solved there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '@amp/spec';
import { evalAverage, evalPoint } from '@amp/post';
import { prepareRun, runStudy } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalDataset, type AdapterRun } from '../src/lib/results/adapter.ts';

const load = () => parseYaml(readFileSync(new URL('../../../sims/microstrip-thick.yaml', import.meta.url), 'utf8')).data as any;
async function solve(spec: any) {
	const ctx = await prepareRun({ spec, physicsId: 'es', studyId: 'std1', hFactor: 3, level: 0 } as Parameters<typeof prepareRun>[0]) as any;
	const sol = await runStudy(ctx, { studyId: 'std1' }) as Solution, mesh = ctx.mesh as Mesh;
	const run: AdapterRun = { key: 'k', solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: ['std1'], label: '' };
	return { sol, mesh, line: (id: string) => { const d = evalDataset(spec, id, 'es.V', run); assert.equal(d.error, undefined); return { x: Array.from(d.points), v: Array.from(d.values!) }; } };
}
// strip: |x| <= 5 um, 10 um <= y <= 12 um
const inStrip = (x: number, y: number) => Math.abs(x) < 4.99e-6 && y > 10.01e-6 && y < 11.99e-6;

test('thick microstrip: 1 V throughout the strip, on both lines, at a point and as an average', async () => {
	const { sol, mesh, line } = await solve(load());
	for (const id of ['vline', 'hline']) {
		const { x, v } = line(id), inside = v.filter((_, i) => inStrip(x[2 * i]!, x[2 * i + 1]!));
		assert.ok(inside.length > 3, id); for (const u of inside) assert.ok(Math.abs(u - 1) < 1e-12, `${id}: ${u}`);
		assert.ok(v.every(Number.isFinite), `${id} has no gap`);
	}
	assert.ok(Math.abs(evalPoint(sol, 'es.V', [[0, 11e-6]], { mesh }).values[0]! - 1) < 1e-12);
	assert.ok(Math.abs(evalAverage(sol, 'es.V', { kind: 'domain', ids: ['dom:strip'] }, { mesh }).value - 1) < 1e-12);
});

test('a strip with one wall that is no electrode: its inside is a gap, the capacitance and the solved region stay finite', async () => {
	const spec = load(); spec.physics[0].bcs[0].select = ['bnd:strip.left', 'bnd:strip.right', 'bnd:strip.top'];
	const { sol, line } = await solve(spec), { x, v } = line('vline');
	assert.ok(Number.isFinite(sol.scalars.C_per_m!.value));
	assert.ok(v.some((u, i) => inStrip(x[2 * i]!, x[2 * i + 1]!) && Number.isNaN(u)));
	for (let i = 0; i < v.length; i++) { if (inStrip(x[2 * i]!, x[2 * i + 1]!)) assert.ok(!(v[i]! < 0.3), `no false 0: ${v[i]}`); else assert.ok(Number.isFinite(v[i]!)); }
});
