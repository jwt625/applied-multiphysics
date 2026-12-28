// SPDX-License-Identifier: GPL-3.0-or-later
// What a picture shows only when asked, and labels that say what is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import type { FieldData } from '@amp/spec/types';
import { parseSpecText, parseYaml } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { registerGeomFeatures } from '@amp/geom/spec';
import { meshCylinder } from '@amp/mesh';
import { buildMesh } from '../src/lib/engine/spec-adapter.ts';
import { beside, PICTURE_MIN } from '../src/lib/gfx/beside.ts';
import { drawnDeformed, largest, motionScale } from '../src/lib/gfx/motion.ts';
import { axisLabel, axisMargin, noRound } from '../src/lib/gfx/ticks.ts';
import { revolveSurface, revolvedByCell } from '../src/lib/post/revolve.ts';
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

test('every library plot of a deformed solid is bent, or says here why it is flat', () => {
	const flat: Record<string, string> = {
		'copper-via-array-surface-stress solid_view': 'stress, read at its place between the vias; the measured line, 0.2 um below the surface, is the plot line',
		'hot-arm-actuator T_map': 'temperature; the motion is the plot u_map beside it',
		'tsv-stress-3d stress_3d': 'stress inside and around the via, read at its true radius',
		'pzt4-cube V_open': 'electric potential of a mode with an open electrode; the movement of these modes has no plot of its own (u_short shows those with shorted electrodes)'
	};
	const seen = new Set<string>(), dir = new URL('../../../sims/', import.meta.url);
	let bent = 0;
	for (const file of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const text = readFileSync(new URL(file, dir), 'utf8');
		if (!text.includes('type: plot3d') || !text.includes('type: elastic')) continue;
		type Named = { id: string; type: string };
		const d = parseYaml(text).data as { physics: Named[]; studies: Array<Named & { physics?: string[] }>; results: { datasets: Array<Named & { data?: string }>; plots: Array<Named & { data: string; items: Array<{ type: string }> }> } };
		const elastic = d.physics.filter((x) => x.type === 'elastic').map((x) => x.id);
		for (const p of d.results.plots.filter((x) => x.type === 'plot3d')) {
			let ds = d.results.datasets.find((x) => x.id === p.data);
			while (ds && ds.type !== 'solution') ds = d.results.datasets.find((x) => x.id === ds!.data);
			const st = d.studies.find((x) => x.id === ds?.data);
			if (st?.physics && !st.physics.some((x) => elastic.includes(x))) continue;
			const id = `${file.slice(0, -5)} ${p.id}`, has = p.items.some((x) => x.type === 'deformation');
			assert.ok(has || flat[id], `${id}: add a deformation item, or the reason why it is flat`);
			assert.ok(!(has && flat[id]), `${id} is bent: take it off the list`);
			if (has) bent++; else seen.add(id);
		}
	}
	assert.deepEqual([...seen].sort(), Object.keys(flat).sort());
	assert.ok(bent > 15, String(bent));
});

test('nodes without a value do not stop the normalisation; round-off reads 0', () => {
	assert.equal(largest(4, (i) => [NaN, 3, -7, NaN][i]!), 7);
	assert.equal(largest(2, () => NaN), 0);
	assert.equal(noRound(1.09e-17, 1.09e-17, 1, true), 0);
	assert.equal(noRound(4.83e-6, 4.83e-6, 1, true), 4.83e-6);
	assert.equal(noRound(-1e-17, -1e-17, 1), 0);
	assert.equal(noRound(1e-17, -1, 1e-17), 0);
	// a field of one sign keeps its small end: carriers of a junction, a negative charge
	assert.equal(noRound(1e8, 1e8, 1e24), 1e8);
	assert.equal(noRound(-1e8, -1e24, -1e8), -1e8);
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
	const m = mesh('schema: amp-spec/0\nid: r\ntitle: r\ngeometry:\n  dim: 2\n  axisym: true\n  features:\n    - {id: lo, type: rect, settings: {center: {value: [0.5, 0.5], unit: m}, size: {value: [1, 1], unit: m}}}\n    - {id: hi, type: rect, settings: {center: {value: [0.5, 1.5], unit: m}, size: {value: [1, 1], unit: m}}}\nmesh: {size: {hmax: {value: 0.4, unit: m}}}\n');
	const dom = m.cells.domain, npe = m.cells.conn.length / dom.length, cut: [number, number] = [0, 1.5 * Math.PI];
	const s = revolveSurface(m, 32, cut), o = { npe, components: 1, comp: 0, a: 2, b: 1, p1: true };
	const byNode = Float64Array.from(m.cells.conn, (_, i) => dom[Math.floor(i / npe)]!);
	const top = (d: number) => { for (let e = 0; e < dom.length; e++) if (dom[e] === d) return m.nodes[2 * m.cells.conn[npe * e]! + 1]! + m.nodes[2 * m.cells.conn[npe * e + 1]! + 1]! + m.nodes[2 * m.cells.conn[npe * e + 2]! + 1]! > 3; return false; };
	for (const v of [revolvedByCell(dom, s, { ...o, cellwise: true }), revolvedByCell(byNode, s, { ...o, cellwise: false })])
		for (let t = 0; t < v.length; t += 3) {
			assert.ok(v[t] === v[t + 1] && v[t] === v[t + 2] && (v[t] === 1 || v[t] === 3), 'one material per triangle');
			const z = (s.pos[3 * t + 2]! + s.pos[3 * t + 5]! + s.pos[3 * t + 8]!) / 3 + s.c0[2];
			if (Math.abs(z - 1) > 1e-6) assert.equal(top((v[t]! - 1) / 2), z > 1);
		}
	const on = Uint8Array.from(dom, (d) => (top(d) ? 1 : 0)), h = revolveSurface(m, 32, cut, on);
	assert.ok(Math.abs(h.c0[2] - 1.5) < 1e-12 && Math.abs(h.half[2] - 0.5) < 1e-12);
	for (let i = 2; i < h.pos.length; i += 3) assert.ok(Math.abs(h.pos[i]!) < 0.5 + 1e-6);
	assert.ok(h.pos.some((_, i) => i % 9 === 2 && [0, 3, 6].every((k) => Math.abs(h.pos[i + k]! + 0.5) < 1e-6)), 'closed where the left-out part began');
});

test('the curve panel and the picture never overlap, for any height of the toolbar', () => {
	for (const [w, h, phone] of [[390, 723, true], [760, 779, true], [667, 250, true], [434, 534, false], [850, 668, false], [1300, 900, false], [434, 260, false]] as const) for (const head of [30, 58, 84, 111, 190]) {
		if (h - head < 150) continue;
		const at = `${w}x${h}, toolbar to ${head}`, { stage: s, panel: p, stacked } = beside(w, h, head, phone);
		assert.ok(p.left >= s.left + s.width || p.top >= s.top + s.height || s.top >= p.top + p.height, at);
		assert.ok(p.top > head && p.left >= 0 && p.width > 0 && p.height > 0 && p.left + p.width <= w && p.top + p.height <= h, at);
		assert.ok(s.top + s.height <= h && s.height > 0, at);
		if (stacked) assert.ok(s.top > head, at);
		if (h > 500) assert.ok(s.width >= PICTURE_MIN && s.height >= 180, `${at}: picture ${s.width}x${s.height}`);
	}
});

test('the automatic deformation stays within 10 % of the moving body at every phase', () => {
	// a tetrahedron that moves, and a far one of air that does not
	const nodes = [0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0], m = { nodes, cells: { conn: [0, 1, 2, 3, 4, 5, 6, 7], domain: [0, 1] } };
	const RE = [0.2, 0, 0, 0, 0.1, 0, 0, 0, 0, 0.1, 0, 0, ...Array(12).fill(0)], IM = [0, 0, 2.8, 0.3, 0, -2.5, 0, 1, 0, 0.1, 0, 0, ...Array(12).fill(NaN)];
	const s = motionScale(m, [1, 0], RE, IM, 3);
	let mx = 0;
	for (let d = 0; d < 360; d++) for (let n = 0; n < 4; n++) {
		const f = (d * Math.PI) / 180;
		mx = Math.max(mx, s * Math.hypot(...[0, 1, 2].map((k) => Math.cos(f) * RE[3 * n + k]! - Math.sin(f) * IM[3 * n + k]!)));
	}
	assert.ok(mx <= 0.5 * (1 + 1e-12) && mx > 0.4999, String(mx));
	// a real field, solved everywhere
	assert.ok(Math.abs(motionScale(m, null, [2, ...Array(23).fill(0)], null, 3) - (0.1 * Math.hypot(100, 100, 100)) / 2) < 1e-9);
	assert.equal(motionScale(m, null, Array(24).fill(0), null, 3), 0);
	// 2D: two numbers per node
	assert.ok(Math.abs(motionScale({ nodes: [0, 0, 30, 0, 0, 40], cells: { conn: [0, 1, 2], domain: [0] } }, null, [0, 2, 0, 0, 0, 0], null, 2) - 2.5) < 1e-12);
});
