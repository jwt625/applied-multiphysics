// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import type { CellPeriod } from '@amp/post/array';
import { arrayCells, followMode, phaseText, type Cells } from '../src/lib/gfx/cells.ts';
import { waveOf } from '../src/lib/gfx/wave.ts';

// four nodes of a 1 m cell: 0, 1 on the left side, 2, 3 on the right; the field gains exp(-j 1.2) over the cell
const mesh = { dim: 2, nodes: Float64Array.from([0, 0, 0, 1, 1, 0, 1, 1]) } as unknown as Mesh;
const per: CellPeriod[] = [{ id: 'sides', d: [1, 0], a: Int32Array.from([0, 1]), b: Int32Array.from([2, 3]) }];
const f = (name: string, data: number[]) => ({ name, unit: '1', space: 'H1P1', components: 1, data: Float64Array.from(data) }) as FieldData;
const c = Math.cos(1.2), s = -Math.sin(1.2);
const re = f('u_re', [1, 2, c, 2 * c]), im = f('u_im', [0, 0, s, 2 * s]), abs = f('u_abs', [1, 2, 1, 2]);
const sol = { fields: [re, im, abs] } as unknown as Solution;

test('copies of a complex field carry its factor; a magnitude repeats; a lone real part is refused with the reason', () => {
	const w = waveOf(sol.fields, re, 0, false), A = arrayCells({ copies: [3], phase: 'floquet' }, per, mesh, sol, re, w) as Cells;
	assert.deepEqual([...A.inst2].map((x) => +x.toFixed(6)), [-1, 0, c, -s, 0, 0, 1, 0, 1, 0, c, s].map((x) => +x.toFixed(6)));
	assert.ok(A.phased && A.source === 'sides' && /68\.8°/.test(phaseText(A)));
	assert.ok('copies' in arrayCells({ copies: [3], phase: 'floquet' }, per, mesh, sol, abs, null)!);
	assert.match((arrayCells({ copies: [3], phase: 'floquet' }, per, mesh, sol, re, null) as { error: string }).error, /no stored imaginary part.*phase of -68\.8 deg/);
	const off = arrayCells({ copies: [3], phase: 'off' }, per, mesh, sol, re, w) as Cells;
	assert.equal(off.phased, false);
	assert.equal(arrayCells({ copies: [1], phase: 'floquet' }, per, mesh, sol, re, w), null);
	assert.match((arrayCells({ copies: [100, 100], phase: 'off', offsets: [[1, 0], [0, 1]] }, [], mesh, sol, re, w) as { error: string }).error, /more than the 400/);
	const k = arrayCells({ copies: [2], phase: 'stated', k: [1.2, 0] }, per, mesh, sol, re, w) as Cells;
	assert.ok(Math.abs(k.factors[0]!.im - s) < 1e-12);
});

test('a mode is followed by its shape when two branches change places', () => {
	const m = (step: number, a: number[]) => ({ ...f('u', a), step }) as FieldData;
	const a = { fields: [m(0, [1, 1, 0, 0]), m(1, [0, 0, 1, 1])] } as unknown as Solution, b = { fields: [m(0, [0, 0.1, 1, 1]), m(1, [1, 1, 0.1, 0])] } as unknown as Solution;
	assert.equal(followMode(a, 0, b, mesh.nodes, 2), 1);
	assert.equal(followMode(a, 1, b, mesh.nodes, 2), 0);
});

test('a sector is repeated in 3D by the length of its vector; or by its component along the axis; the others, which point elsewhere in every sector, are refused', () => {
	// two nodes on each side of a quarter ring; side b = side a turned by 90 degrees, u turned with it and in opposite phase (m = 2)
	const turn = { centre: [0, 0], sectors: 4, cos: 0, sin: 1, a: [1, 0], b: [0, 1] } as CellPeriod['turn'], P: CellPeriod[] = [{ id: 'around', d: [0, 0, 0], a: Int32Array.from([0, 1]), b: Int32Array.from([2, 3]), turn }];
	const M = { dim: 3, nodes: Float64Array.from([1, 0, 0, 2, 0, 0, 0, 1, 0, 0, 2, 0]) } as unknown as Mesh, v = (name: string, a: number[]) => ({ name, unit: 'm', space: 'H1P1', components: 3, data: Float64Array.from(a) }) as FieldData;
	const u = v('u_re', [1, 0, 0, 2, 0, 1, 0, -1, 0, 0, -2, -1]), w = v('u_im', new Array<number>(12).fill(0)), so = { fields: [u, w], wave2d: { bands: { turn: { sectors: 4, m: 2 } } } } as unknown as Solution;
	const A = arrayCells({ copies: [9], phase: 'floquet' }, P, M, so, u, waveOf(so.fields, u, -1, false)) as Cells;
	assert.equal(A.copies.length, 4, 'no more copies than sectors');
	assert.ok(A.phased && /180\.0° from one sector/.test(phaseText(A)));
	assert.match((arrayCells({ copies: [4], phase: 'floquet' }, P, M, so, u, waveOf(so.fields, u, 0, false)) as { error: string }).error, /another direction in every sector/);
	const z = arrayCells({ copies: [4], phase: 'floquet' }, P, M, so, u, waveOf(so.fields, u, 2, false)) as Cells;
	assert.equal(z.copies.length, 4, 'the component along the axis is the same in every sector');
});
