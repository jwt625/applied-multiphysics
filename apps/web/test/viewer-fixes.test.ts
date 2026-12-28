// SPDX-License-Identifier: GPL-3.0-or-later
// What a picture shows only when asked, and labels that say what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { FieldData } from '@amp/spec/types';
import { parseSpecText, parseYaml } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { registerGeomFeatures } from '@amp/geom/spec';
import { meshCylinder } from '@amp/mesh';
import { buildMesh } from '../src/lib/engine/spec-adapter.ts';
import { drawnDeformed, largest } from '../src/lib/gfx/motion.ts';
import { axisLabel, axisMargin, noRound } from '../src/lib/gfx/ticks.ts';
import { evalDataset, type AdapterRun } from '../src/lib/results/adapter.ts';
import { exterior } from '../src/lib/post/solid3d.ts';

const f = (name: string, physics = 'solid'): FieldData => ({ name, unit: 'm', space: 'H1P2', components: 3, physics, data: new Float64Array(3) });

test('a 3D plot is bent only with a deformation item, a field without a plot only when it is the displacement', () => {
	const u = f('u');
	assert.equal(drawnDeformed(u, f('mises'), true), true);
	assert.equal(drawnDeformed(u, u, false), false);
	assert.equal(drawnDeformed(null, u, true), false);
	for (const n of ['u', 'normu', 'normU', 'u_re', 'u_im', 'u_abs']) assert.equal(drawnDeformed(f('u_re'), f(n), null), true, n);
	for (const x of [f('mises'), f('T', 'ht'), f('u', 'other'), null]) assert.equal(drawnDeformed(u, x, null), false, x?.name);
});

test('library plots of vibration and warpage ask for their bent shape', () => {
	for (const id of ['die-warpage-3d', 'glass-panel-buildup-step', 'layered-cantilever-bending', 'pzt5a-disc-resonances', 'pzt5a-rod-resonances', 'steel-bar-round', 'steel-bar-rectangular']) {
		const d = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as { results: { plots: Array<{ id: string; type: string; items: Array<{ type: string }> }> } };
		for (const p of d.results.plots.filter((x) => x.type === 'plot3d')) assert.ok(p.items.some((i) => i.type === 'deformation'), `${id} ${p.id}`);
	}
});

test('nodes without a value do not stop the normalisation; round-off reads 0', () => {
	assert.equal(largest(4, (i) => [NaN, 3, -7, NaN][i]!), 7);
	assert.equal(largest(2, () => NaN), 0);
	assert.equal(noRound(1.09e-17, 1), 0);
	assert.equal(noRound(4.83e-6, 1), 4.83e-6);
	assert.equal(noRound(2e-17, 1e-16), 2e-17);
});

test('axis labels are short and have room', () => {
	assert.equal(axisLabel(5e-4), '5e-4');
	assert.equal(axisLabel(-0.0025), '-0.0025');
	assert.equal(axisLabel(0.30000000000000004), '0.3');
	assert.equal(axisMargin(['0', '1']), 46);
	assert.ok(axisMargin(['-0.00025', '0']) >= 8 * 6.1 + 6);
});

const reg = registerGeomFeatures(wave1Registry());
const mesh = (y: string) => { const p = parseSpecText(y, reg); assert.ok(p.ok && p.spec, JSON.stringify(p.issues)); return buildMesh(p.spec, p.params, 1).mesh; };

test('lines of quadratic elements run through the node in the middle of each edge', () => {
	const m = meshCylinder({ id: 'c', radius: 0.5, height: 1, base: [0, 0, 0], axis: 'z' }, { mesh2d: { hmax: 0.2 }, dz: 0.2, cell: 'tet4', order: 2 } as never);
	assert.equal(m.cells.type, 'tet10');
	const corner = new Set<number>(), s = exterior(m), P = (n: number, k: number) => m.nodes[3 * n + k]!;
	for (let e = 0; e < m.cells.conn.length; e += 10) for (let k = 0; k < 4; k++) corner.add(m.cells.conn[e + k]!);
	for (const L of [s.edges, s.features]) {
		let bent = 0;
		assert.ok(L.length > 0);
		for (let i = 0; i < L.length; i += 4) {
			const [a, x, y, b] = [L[i]!, L[i + 1]!, L[i + 2]!, L[i + 3]!];
			assert.ok(corner.has(a) && corner.has(b) && x === y && !corner.has(x));
			const h = Math.hypot(...[0, 1, 2].map((k) => P(x, k) - (P(a, k) + P(b, k)) / 2)); // on the round side up to the arc
			assert.ok(h < 0.02, `${h}`); bent = Math.max(bent, h);
		}
		assert.ok(bent > 1e-3, 'the round edge is not its chord');
	}
});

test('a revolved body keeps a jump between two materials and leaves out cells without values', () => {
	const rect = (id: string, z: number) => ({ id, type: 'rect', settings: { center: { value: [0.5, z], unit: 'm' }, size: { value: [1, 1], unit: 'm' } } });
	const spec = (domains: string[]) => ({ schema: 'amp-spec/0', id: 'r', title: 'r', geometry: { dim: 2, axisym: true, features: [rect('lo', 0.5), rect('hi', 1.5)] }, mesh: { size: { hmax: { value: 0.4, unit: 'm' } } },
		physics: [{ id: 'ht', type: 'heat', select: domains }], studies: [{ id: 'std', type: 'stationary', physics: ['ht'] }], results: { datasets: [{ id: 'sol', type: 'solution', data: 'std' }, { id: 'whole', type: 'revolve', data: 'sol', sweep: '360 deg', layers: 32 }] } });
	const m = mesh(JSON.stringify({ ...spec([]), physics: [], studies: [], results: undefined })), dom = m.cells.domain, npe = m.cells.conn.length / dom.length;
	const zMid = (e: number) => [0, 1, 2].reduce((s, k) => s + m.nodes[2 * m.cells.conn[npe * e + k]! + 1]! / 3, 0);
	const upper = dom[Array.from(dom, (_, e) => e).find((e) => zMid(e) > 1)!]!;
	const of = (name: string, space: string, data: Float64Array, more = {}) => ({ name, unit: '1', space, components: 1, physics: 'ht', data, ...more }) as unknown as FieldData;
	const mean = Float64Array.from({ length: m.nodes.length / 2 }, (_, i) => { const z = m.nodes[2 * i + 1]!; return Math.abs(z - 1) < 1e-9 ? 1.5 : z > 1 ? 2 : 1; });
	const run = (domains: string[], fields: FieldData[]) => ({ key: domains.join() || 'all', mesh: m, params: new Map(), studies: ['std'], label: '', solution: { meshHash: m.hash, fields, scalars: {}, run: { startedAt: '2026-12-27' } } }) as unknown as AdapterRun;
	const both = [of('cellwise', 'DG0', Float64Array.from(dom, (d) => (d === upper ? 2 : 1))), of('nodal', npe === 6 ? 'H1P2' : 'H1P1', mean, { elementNodal: Float64Array.from(m.cells.conn, (_, i) => (dom[Math.floor(i / npe)] === upper ? 2 : 1)) })];
	for (const f of both) for (const open of [false, true]) {
		const v = evalDataset(spec(['dom:lo', 'dom:hi']), 'whole', `ht.${f.name}`, run(['dom:lo', 'dom:hi'], both), { open });
		assert.ok(v.values && !v.error, v.error);
		for (let t = 0; t < v.values.length; t += 3) {
			const z = (v.points[3 * t + 2]! + v.points[3 * t + 5]! + v.points[3 * t + 8]!) / 3;
			for (const x of [0, 1, 2]) assert.ok(Math.abs(v.values[t + x]! - (z > 1 ? 2 : 1)) < 1e-9, `${f.name} at z = ${z}: ${v.values[t + x]}`);
		}
	}
	const half = evalDataset(spec(['dom:hi']), 'whole', 'ht.cellwise', run(['dom:hi'], both), { open: true }), P = half.points;
	assert.ok(half.values && half.values.every((x) => x === 2));
	let closed = 0;
	for (let i = 2; i < P.length; i += 3) assert.ok(P[i]! > 1 - 1e-9);
	for (let t = 0; t < P.length; t += 9) if ([2, 5, 8].every((k) => Math.abs(P[t + k]! - 1) < 1e-9)) closed++;
	assert.ok(closed > 0, 'closed where the left-out part began');
});
