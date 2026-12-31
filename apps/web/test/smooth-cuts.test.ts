// SPDX-License-Identifier: GPL-3.0-or-later
// Slices, isosurfaces and moving surfaces of 3D fields show the finite element solution (DevLog-094). Analytic test functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meshBoxes, meshCylinder } from '@amp/mesh';
import { shape } from '@amp/physics/common/lagrange';
import { attachMesh, sample } from '@amp/post';
import type { Mesh, Solution } from '@amp/spec/types';
import { divideFaces } from '../src/lib/gfx/divide.ts';
import type { Drawable } from '../src/lib/gfx/viewer3d.ts';
import { withPerDomain } from '../src/lib/post/field2d.ts';
import { bbox3, cutArea, cutPoints, placesAt, slicePoints, valuesAt, weights, CUT_TRIANGLES, type CutField, type CutPoints } from '../src/lib/post/solid3d.ts';

type P3 = [number, number, number];
const quad = (x: number, y: number, z: number) => 1 + 2 * x - y + 0.5 * z + 3 * x * x - 2 * y * y + z * z + 1.5 * x * y - 2.5 * y * z + 0.7 * x * z;
const at = (m: Mesh, f: (x: number, y: number, z: number) => number) => Float64Array.from({ length: m.nodes.length / 3 }, (_, i) => f(m.nodes[3 * i]!, m.nodes[3 * i + 1]!, m.nodes[3 * i + 2]!));
const scalar = (data: Float64Array): CutField => ({ data, components: 1, comp: 0 });
/** straight tet10 mesh of the unit cube: 6 tetrahedra per box, middle nodes on the edges */
function cubeTet10(n: number, split = 1): Mesh {
	const id = new Map<string, number>(), X: number[] = [], conn: number[] = [], dom: number[] = [];
	const node = (p: number[]) => { const k = p.join(); let i = id.get(k); if (i === undefined) { i = X.length / 3; id.set(k, i); X.push(...p.map((x) => x / (2 * n))); } return i; };
	const S = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
	for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) for (const s of S) {
		const u = [2 * i, 2 * j, 2 * k], v = [[...u]];
		for (const q of s) { u[q]! += 2; v.push([...u]); }
		const mid = (a: number, b: number) => v[a]!.map((x, d) => (x + v[b]![d]!) / 2);
		for (const p of [...v, mid(0, 1), mid(1, 2), mid(0, 2), mid(0, 3), mid(1, 3), mid(2, 3)]) conn.push(node(p));
		dom.push(split > 1 && k >= n / 2 ? 1 : 0);
	}
	const domains = split > 1 ? [{ id: 'low' }, { id: 'high' }] : [{ id: 'low' }];
	return { dim: 3, axisym: false, hash: `cube${n}${split}`, nodes: Float64Array.from(X), cells: { type: 'tet10', conn: Int32Array.from(conn), domain: Int32Array.from(dom) }, facets: { type: 'tri6', conn: new Int32Array(0), boundary: new Int32Array(0) }, entities: { domains, boundaries: [], edges: [], points: [] } } as unknown as Mesh;
}
const planes: Array<[string, P3, number]> = [['inside cells', [0, 0, 1], 0.37], ['through nodes and faces', [0, 0, 1], 0.5], ['through middle nodes', [1, 0, 0], 0.25], ['through edges', [Math.SQRT1_2, -Math.SQRT1_2, 0], 0], ['slanted', [2 / 3, 1 / 3, 2 / 3], 0.61], ['through one corner line', [Math.SQRT1_2, 0, Math.SQRT1_2], Math.SQRT1_2]];
/** points in double precision */
const X = (m: Mesh, p: CutPoints, i: number): P3 => { const k = p.w.length / p.n, o = [0, 0, 0] as P3; for (let a = 0; a < k; a++) for (let d = 0; d < 3; d++) o[d]! += p.w[k * i + a]! * m.nodes[3 * m.cells.conn[k * p.cell[i]! + a]! + d]!; return o; };
const value = (m: Mesh, p: CutPoints, D: Float64Array, i: number) => { const k = p.w.length / p.n; let s = 0; for (let a = 0; a < k; a++) s += p.w[k * i + a]! * D[m.cells.conn[k * p.cell[i]! + a]!]!; return s; };

test('tet10: a quadratic is reproduced at every drawn point of a slice, also through nodes, edges and faces', () => {
	const m = cubeTet10(4), D = at(m, quad), c0: P3 = [0, 0, 0];
	for (const [name, n, d] of planes) for (const r of [1, 3, 4]) {
		const p = slicePoints(m, n, d, r), V = valuesAt(m, p, scalar(D));
		assert.ok(p.n > 0 && p.r === r, name);
		let e = 0, off = 0, f = 0;
		for (let i = 0; i < p.n; i++) { const x = X(m, p, i), q = quad(...x); e = Math.max(e, Math.abs(value(m, p, D, i) - q)); f = Math.max(f, Math.abs(V[i]! - q)); off = Math.max(off, Math.abs(n[0] * x[0] + n[1] * x[1] + n[2] * x[2] - d)); }
		assert.ok(e < 1e-13 && off < 1e-14, `${name}, r = ${r}: value ${e}, distance ${off}`);
		assert.ok(f < 1e-6, `${name}: drawn (single precision) ${f}`);
		const area = cutArea(placesAt(m, p, c0), p.index), full = [1, 1, 1, Math.SQRT2, NaN, Math.SQRT2][planes.findIndex((q) => q[0] === name)]!;
		if (full === full) assert.ok(Math.abs(area - full) < 1e-6, `${name}: area ${area}, no hole and nothing twice`);
	}
});

test('a field that jumps between two bodies keeps both values on a slice across, and one side on a slice along the face', () => {
	const m = cubeTet10(4, 2), { conn, domain } = m.cells, nC = domain.length, el = new Float64Array(10 * nC), f = [(z: number) => 5 + z * z, (z: number) => -3 + 2 * z];
	const sum = new Float64Array(m.nodes.length / 3), cnt = new Float64Array(sum.length);
	for (let i = 0; i < conn.length; i++) { el[i] = f[domain[Math.floor(i / 10)]!]!(m.nodes[3 * conn[i]! + 2]!); sum[conn[i]!]! += el[i]!; cnt[conn[i]!]!++; }
	const data = sum.map((x, i) => x / cnt[i]!), g = withPerDomain({ nodes: m.nodes, conn, domain, nT: nC, npe: 10, dim: 3 }, { space: 'H1P2', data, components: 1, elementNodal: el });
	const field: CutField = { ...scalar(data), perCell: g.perCell! }, p = slicePoints(m, [0, 1, 0], 0.3, 3), V = valuesAt(m, p, field);
	const both = [0, 0];
	for (let i = 0; i < p.n; i++) { const z = X(m, p, i)[2], k = domain[p.cell[i]!]!; assert.ok(Math.abs(V[i]! - f[k]!(z)) < 1e-6); if (Math.abs(z - 0.5) < 1e-12) both[k]!++; }
	assert.ok(both[0]! > 0 && both[1]! > 0, 'points of both bodies on the interface');
	const flat = slicePoints(m, [0, 0, 1], 0.5, 2), F = valuesAt(m, flat, field);
	assert.ok(F.every((v) => Math.abs(v - 5.25) < 1e-6), 'the body the normal points away from');
	// the probe reads the same values
	const S = attachMesh({ meshHash: m.hash, fields: [{ name: 's', unit: '1', space: 'H1P2', components: 1, data, elementNodal: el }], scalars: {}, run: {} } as unknown as Solution, m);
	const some = Array.from({ length: 60 }, (_, i) => Math.floor(((i + 0.5) * p.n) / 60)).filter((i) => Math.abs(X(m, p, i)[2] - 0.5) > 1e-3);
	const got = sample(S, 's', some.map((i) => X(m, p, i)), { mesh: m });
	some.forEach((i, k) => assert.ok(Math.abs(got[k]! - V[i]!) < 1e-6, `probe ${got[k]} drawn ${V[i]}`));
});

test('the length of a vector is that of the interpolated vector, as the probe reads it', () => {
	const m = cubeTet10(2), u = [quad, (x: number, y: number) => x * y - 0.2, (x: number, _: number, z: number) => z * z - x], data = new Float64Array(m.nodes.length);
	for (let i = 0; i < data.length; i++) { const n = Math.floor(i / 3); data[i] = u[i % 3]!(m.nodes[3 * n]!, m.nodes[3 * n + 1]!, m.nodes[3 * n + 2]!); }
	const iso = cutPoints(m, { data, components: 3, comp: -1 }, 1.5, 3), L = valuesAt(m, iso, { data, components: 3, comp: -1 });
	assert.ok(iso.n > 0 && L.every((v) => Math.abs(v - 1.5) < 1e-6), 'surface of equal length');
	const p = slicePoints(m, [2 / 3, 1 / 3, 2 / 3], 0.61, 3), V = valuesAt(m, p, { data, components: 3, comp: -1 }), A = valuesAt(m, p, { data, components: 3, comp: 'all' }), Y = valuesAt(m, p, { data, components: 3, comp: 1, a: 2, b: 1 });
	const S = attachMesh({ meshHash: m.hash, fields: [{ name: 'u', unit: '1', space: 'H1P2', components: 3, data }], scalars: {}, run: {} } as unknown as Solution, m), I = Array.from({ length: 40 }, (_, i) => Math.floor(((i + 0.5) * p.n) / 40)), got = sample(S, 'u', I.map((i) => X(m, p, i)), { mesh: m, component: 'norm' });
	for (let i = 0; i < p.n; i++) { const x = X(m, p, i), w = u.map((f) => f(...x)); assert.ok(Math.abs(V[i]! - Math.hypot(...w)) < 1e-6 && Math.abs(A[3 * i + 1]! - w[1]!) < 1e-6 && Math.abs(Y[i]! - 2 * w[1]! - 1) < 1e-6); }
	I.forEach((i, k) => assert.ok(Math.abs(got[k]! - V[i]!) < 1e-6));
});

test('isosurface of a quadratic: every corner on the true surface, closed, area of the sphere', () => {
	const m = cubeTet10(6), R = 0.31, D = at(m, (x, y, z) => (x - 0.5) ** 2 + (y - 0.5) ** 2 + (z - 0.5) ** 2), area: number[] = [];
	for (const r of [1, 3]) {
		const p = cutPoints(m, scalar(D), R * R, r), Q = placesAt(m, p, [0.5, 0.5, 0.5]);
		for (let i = 0; i < p.n; i++) { const x = X(m, p, i); assert.ok(Math.abs(Math.hypot(x[0] - 0.5, x[1] - 0.5, x[2] - 0.5) - R) < 1e-9, `r = ${r}`); }
		area.push(Math.abs(cutArea(Q, p.index) / (4 * Math.PI * R * R) - 1));
		// closed: every edge belongs to two triangles
		const key = (i: number) => [0, 1, 2].map((d) => Math.round(X(m, p, i)[d]! * 1e8)).join(), E = new Map<string, number>(), K = Array.from({ length: p.n }, (_, i) => key(i));
		for (let t = 0; t < p.index.length; t += 3) { const v = [0, 1, 2].map((k) => K[p.index[t + k]!]!); if (new Set(v).size < 3) continue; for (let k = 0; k < 3; k++) { const e = [v[k]!, v[(k + 1) % 3]!].sort().join('|'); E.set(e, (E.get(e) ?? 0) + 1); } }
		assert.ok([...E.values()].every((c) => c % 2 === 0), 'no gap between cells');
	}
	assert.ok(area[1]! < area[0]! / 8, `area errors ${area}`);
});

test('curved cells: the slice stays on the plane; hex8 and tet4: the field of the cell at every point; the limit of triangles holds', () => {
	const cyl = meshCylinder({ id: 'c', radius: 0.5, height: 1, base: [0, 0, 0], axis: 'z' }, { mesh2d: { hmax: 0.2 }, dz: 0.2, cell: 'tet4', order: 2 } as never), p = slicePoints(cyl, [1, 0, 0], 0.2, 3);
	for (let i = 0; i < p.n; i++) assert.ok(Math.abs(X(cyl, p, i)[0] - 0.2) < 1e-10);
	const half = 2 * Math.sqrt(0.25 - 0.04), A = cutArea(placesAt(cyl, p, bbox3(cyl.nodes).c), p.index);
	assert.ok(Math.abs(A / half - 1) < 2e-3, `area ${A}, ${half}`);
	const hex = meshBoxes([{ id: 'b', x: [0, 1], y: [0, 1], z: [0, 1] }], { h: 0.25 }), tri = (x: number, y: number, z: number) => 1 + x - 2 * y * z + 3 * x * y * z, D = at(hex, tri);
	for (const n of [[0, 0, 1], [2 / 3, 1 / 3, 2 / 3]] as P3[]) { const q = slicePoints(hex, n, 0.6, 3), V = valuesAt(hex, q, scalar(D)); for (let i = 0; i < q.n; i++) assert.ok(Math.abs(V[i]! - tri(...X(hex, q, i))) < 1e-6); }
	const flat = meshBoxes([{ id: 'b', x: [0, 0.5], y: [0, 0.5], z: [0, 0.01] }], { h: 0.01 }), big = slicePoints(flat, [0, 0, 1], 0.005, 6);
	assert.ok(big.index.length / 3 <= CUT_TRIANGLES && big.r < 6 && big.r > 1, `${big.index.length / 3} triangles, r = ${big.r}`);
});

test('shape functions written out for tet10 are those of the solver', () => {
	const N = new Float64Array(10), dN = new Float64Array(30);
	for (const x of [[0.1, 0.2, 0.3], [0, 0.5, 0.5], [0.7, 0.1, 0.05]] as P3[]) { shape('tet10', x, N, dN); const w = weights('tet10', ...x); N.forEach((v, i) => assert.ok(Math.abs(v - w[i]!) < 1e-15)); }
});

test('a face divided for drawing: values and positions follow the quadratic basis, every triangle keeps its side, linear faces stay as they are', () => {
	const f = (x: number, y: number) => 1 + 2 * x - y + 3 * x * x - 2 * y * y + 1.5 * x * y, P = [[0, 0], [2, 0], [0, 1], [1, 0], [1, 0.5], [0, 0.5]], order = [0, 3, 5, 3, 1, 4, 5, 4, 2, 3, 4, 5];
	const d = { pos: Float32Array.from(order.flatMap((k) => [...P[k]!, 0])), val: Float32Array.from(order.map((k) => f(P[k]![0]!, P[k]![1]!))), nrm: null, disp: null } as unknown as Drawable;
	const e = divideFaces(d, 4), n = e.val.length;
	assert.equal(e.index!.length / 3, 16);
	for (let i = 0; i < n; i++) assert.ok(Math.abs(e.val[i]! - f(e.pos[3 * i]!, e.pos[3 * i + 1]!)) < 2e-6);
	let area = 0;
	for (let t = 0; t < e.index!.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => e.index![t + k]!) as [number, number, number], x = (i: number) => e.pos[3 * i]!, y = (i: number) => e.pos[3 * i + 1]!, A = ((x(b) - x(a)) * (y(c) - y(a)) - (x(c) - x(a)) * (y(b) - y(a))) / 2; assert.ok(A > 0); area += A; }
	assert.ok(Math.abs(area - 1) < 1e-6);
	assert.equal(divideFaces(d, 2), d);
	assert.equal(divideFaces({ ...d, pos: d.pos.slice(0, 27), val: d.val.slice(0, 9) }, 4).index, undefined);
});

test('a slice through curved and straight cells, and an isosurface of a field that is linear in some, have no holes between them', () => {
	const cyl = meshCylinder({ id: 'c', radius: 0.5, height: 1, base: [0, 0, 0], axis: 'z' }, { mesh2d: { hmax: 0.17 }, dz: 0.2, cell: 'tet4', order: 2 } as never), cube = cubeTet10(4);
	const rim = (x: P3) => Math.hypot(x[0], x[1]) > 0.49 || x[2] < 1e-9 || x[2] > 1 - 1e-9, side = (x: P3) => x.some((v) => v < 1e-9 || v > 1 - 1e-9);
	const holes = (m: Mesh, p: CutPoints, outside: (x: P3) => boolean): number => {
		// places as drawn: the corners that two triangles share have to be the same
		const Q = Array.from({ length: p.n }, (_, i) => X(m, p, i)), K = Q.map((x) => x.map((v) => Math.round(v * 1e9)).join()), E = new Map<string, [number, number, number]>();
		for (let t = 0; t < p.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = p.index[t + k]!, b = p.index[t + ((k + 1) % 3)]!; if (K[a] === K[b]) continue; const e = [K[a], K[b]].sort().join('|'), h = E.get(e); if (h) h[2]++; else E.set(e, [a, b, 1]); }
		return [...E.values()].filter(([a, b, c]) => c % 2 && !outside(Q[a]!.map((v, d) => (v + Q[b]![d]!) / 2) as P3)).length;
	};
	for (const [n, d] of [[[1, 0, 0], 0.21], [[0, 0, 1], 0.47], [[1 / 3, 2 / 3, 2 / 3], 0.4]] as Array<[P3, number]>) for (const r of [1, 2, 3, 4]) assert.equal(holes(cyl, slicePoints(cyl, n, d, r), rim), 0, `plane ${n}, r = ${r}`);
	// linear for x under 0.5, bent beyond
	const D = at(cube, (x, y, z) => z + 0.3 * y + (x > 0.5 ? 0.8 * (x - 0.5) ** 2 : 0));
	for (const r of [1, 3]) assert.equal(holes(cube, cutPoints(cube, scalar(D), 0.62, r), side), 0, `isosurface, r = ${r}`);
});
