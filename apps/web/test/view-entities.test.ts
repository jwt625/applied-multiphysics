// SPDX-License-Identifier: GPL-3.0-or-later
// Views of the model (DevLog-086): faces of a mesh as entities, what a view leaves visible, elements left out by a
// condition, the ray under the cursor, and the edits behind Hide, Show only, Show all and Invert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPatch, parseSpecText, validateSpec, type View } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { registerGeomFeatures } from '@amp/geom/spec';
import { buildMesh } from '../src/lib/engine/spec-adapter.ts';
import { exterior } from '../src/lib/post/solid3d.ts';
import { entities2d } from '../src/lib/post/entities.ts';
import { angleTable, patternHit, patternSurface } from '../src/lib/gfx/pattern3d.ts';
import { grid3d, wallSides } from '../src/lib/gfx/grid3d.ts';
import { arrowShape, spreadNodes } from '../src/lib/gfx/arrows3d.ts';
import { decodeView, encodeView } from '../src/lib/gfx/view-link.ts';
import { cellCentres, keptCells, Scene } from '../src/lib/post/scene.ts';
import { along, find, hide, inBox, invert, nearLines, nextOf, resolve, rows, show, showAll, showOnly, viewPatch, type Entities } from '../src/lib/gfx/view-ops.ts';

const HEAD = `schema: amp-spec/0
id: two-layer
title: two layers
`;
const YAML = `${HEAD}geometry:
  dim: 3
  features:
    - {id: cell, type: rect, settings: {center: {value: [0, 0], unit: m}, size: {value: [2, 1], unit: m}}}
    - id: stack
      type: extrude
      settings:
        layers:
          - {id: lo, thickness: {value: 0.5, unit: m}, sketch: [cell], nz: 2}
          - {id: hi, thickness: {value: 0.25, unit: m}, sketch: [cell], nz: 1}
mesh:
  size: {hmax: {value: 0.5, unit: m}}
`;
const reg = registerGeomFeatures(wave1Registry());
const model = (y: string) => { const p = parseSpecText(y, reg); assert.ok(p.ok && p.spec, JSON.stringify(p.issues)); return { data: p.data, mesh: buildMesh(p.spec, p.params, 1).mesh }; };
const M = model(YAML), S = new Scene(M.mesh), L = S.lines();
const E: Entities = { dim: 3, dom: M.mesh.entities.domains, bnd: M.mesh.entities.boundaries, edg: L.edges, pnt: L.points, bodiesOf: L.bodies };
const LO = E.dom[0]!.id, HI = E.dom[1]!.id;
const draw = (v: View | null, extra: object = {}) => { const s = resolve(E, v); return S.surface({ dom: s.dom, face: s.face, on: null, ...extra }); };
const area = (r: { pos: Float32Array }) => { let a = 0; for (let i = 0; i < r.pos.length; i += 9) { const p = r.pos, u = [0, 1, 2].map((k) => p[i + 3 + k]! - p[i + k]!), v = [0, 1, 2].map((k) => p[i + 6 + k]! - p[i + k]!); a += 0.5 * Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!); } return a; };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-5 * b, `${a} vs ${b}`);
/** face at z (viewer frame) looking down from above */
const down = (x = 0.13, y = 0.07) => S.pick([x, y, 5], [0, 0, -1]);

test('no view: the drawn surface is the one drawn before', () => {
	const a = exterior(M.mesh), b = draw(null);
	assert.deepEqual([...b.pos], [...a.pos]);
	assert.deepEqual([...b.edges], [...a.edges]);
	assert.deepEqual([...b.features], [...a.features]);
	assert.equal(b.cells, b.total);
});

test('a stack has 2 bodies, 11 faces, 20 edges and 12 points', () => {
	assert.deepEqual([E.dom.length, E.edg.length, E.pnt.length], [2, 20, 12]);
	assert.equal(L.bodies.filter((b) => b.length === 2).length, 1, 'one face between the bodies');
	assert.equal(new Set(E.edg.map((e) => e.id)).size, 20);
});

test('a hidden body takes its own faces; the face between the bodies then shows', () => {
	const r = draw({ hide: [HI] });
	near(area(r), 2 * 2 + 2 * (2 + 1) * 0.5);
	const iface = L.bodies.findIndex((b) => b.length === 2);
	assert.ok(r.face.includes(iface));
	const s = resolve(E, { hide: [HI] });
	assert.equal(s.bnd[iface], 1);
	assert.equal(s.bnd.filter((x) => !x).length, L.bodies.filter((b) => b.length === 1 && E.dom[b[0]!]!.id === HI).length);
	near(area(draw({ hide: [HI] }, { faint: true }).faint!), 2 * 2 + 2 * (2 + 1) * 0.25);
});

test('faces on their own, a hidden face, and names that no longer exist', () => {
	const iface = E.bnd[L.bodies.findIndex((b) => b.length === 2)]!.id;
	near(area(draw({ base: 'none', show: [iface] })), 2);
	draw(null);
	const top = E.bnd[down()[0]!.bnd]!.id;
	near(area(draw({ hide: [top] })), 2 * 2 + 2 * 3 * 0.75 - 2);
	assert.deepEqual(resolve(E, { hide: ['dom:gone'], show: ['bnd:gone.top'] }).unknown, ['dom:gone', 'bnd:gone.top']);
});

test('elements left out by a condition: whole elements, both sides of the cut add up', () => {
	const w = (src: string, of: Uint8Array | null = null) => S.surface({ dom: null, face: null, on: null, where: { src, params: [], of } });
	const a = w('fx < 0.5'), b = w('!(fx < 0.5)');
	assert.ok(a.cells > 0 && b.cells > 0);
	assert.equal(a.cells + b.cells, a.total);
	const inner = (r: typeof a) => [...r.face].filter((f) => f < 0).length;
	assert.ok(inner(a) > 0 && inner(a) === inner(b), 'the same element faces from both sides');
	const c = cellCentres(M.mesh), k = keptCells(M.mesh, 'fz < 0.5', [], null);
	for (let e = 0; e < k.length; e++) assert.equal(k[e], c[3 * e + 2]! < 0.375 ? 1 : 0);
	const only = w('fx < 0', Uint8Array.from([0, 1]));
	assert.equal(only.cells, [...M.mesh.cells.domain].filter((d) => d === 0).length, 'the condition holds for the named bodies only');
	assert.match(w('fx <').error, /./);
	assert.equal(w('x < w0').cells, a.total);
});

test('the ray goes through the bodies in order; a repeated click takes the next one', () => {
	draw(null);
	const h = down();
	assert.equal(h[0]!.drawn, true);
	near(h[0]!.t, 5 - 0.375);
	assert.deepEqual(along(E, h, 'dom'), [HI, LO]);
	assert.equal(along(E, h, 'bnd').length, 3);
	const c = along(E, h, 'dom');
	assert.equal(nextOf(c, null, false), HI);
	assert.equal(nextOf(c, HI, true), LO);
	assert.equal(nextOf(c, LO, true), HI);
	assert.equal(nextOf(c, HI, false), HI);
	draw({ hide: [HI] });
	assert.deepEqual(along(E, down(), 'dom'), [LO]);
	draw(null);
	assert.deepEqual(along(E, S.pick([0.13, 0.07, 5], [0, 0, -1], 0, { n: [0, 0, 1], d: -0.2 }), 'dom'), [LO], 'cut away by the section');
	// moved up by 1 m
	S.disp = Float64Array.from(M.mesh.nodes, (_, i) => (i % 3 === 2 ? 1 : 0));
	near(S.pick([0.13, 0.07, 5], [0, 0, -1], 1)[0]!.t, 4 - 0.375);
	S.disp = null;
});

test('edges on the screen: nearest first, those behind the surface last', () => {
	const P = Float32Array.from([0, 0, 1, 10, 0, 1, 0, 3, 1, 10, 3, 1, 0, 1, 9, 10, 1, 9]);
	assert.deepEqual(nearLines(P, [0, 1, 2], 5, 1, 4, 2), [0, 1, 2]);
	assert.deepEqual(nearLines(P, [0, 1, 2], 5, 1, 1.5, 2), [0, 2]);
});

test('Hide, Show, Show only, Show all, Invert', () => {
	let v = hide(E, null, [HI]);
	assert.deepEqual(v, { hide: [HI] });
	assert.equal(show(E, v, [HI]), null);
	v = showOnly(null, [LO]);
	assert.deepEqual(v, { base: 'none', show: [LO], rest: 'outline' });
	assert.deepEqual([...resolve(E, invert(E, v, 'dom')).dom], [0, 1]);
	assert.equal(showAll({ ...v!, grid: true })!.grid, true);
	assert.equal(resolve(E, showAll(v)).all, true);
	const e = E.edg[0]!.id;
	assert.equal(resolve(E, hide(E, null, [e])).edg[0], 0);
	const only = hide(E, showOnly(null, [LO, HI]), [HI]);
	assert.deepEqual([...resolve(E, only).dom], [1, 0]);
});

test('an edge or point is found by the faces that meet there, whole or by piece', () => {
	const e = E.edg.find((x) => !x.id.includes('~'))!;
	assert.deepEqual(find(E, [e.id]).edg, [E.edg.indexOf(e)]);
	assert.deepEqual(find(E, [`${e.id} ~1`]).edg, [E.edg.indexOf(e)]);
	assert.deepEqual(find(E, [`${e.id} ~9`]).unknown, [`${e.id} ~9`]);
});

test('entity list: bodies, their faces, their edges; a filter goes over all of them', () => {
	const s = resolve(E, { hide: [HI] }), r = rows(E, s, new Set());
	assert.deepEqual(r.map((x) => [x.id, x.on, x.kids]), [[LO, true, 6], [HI, false, 6]]);
	const f = rows(E, s, new Set([LO]));
	assert.equal(f.length, 8);
	const g = rows(E, s, new Set([LO, f[1]!.key]));
	assert.equal(g.length, 12, 'four edges of a face');
	assert.equal(new Set(g.map((x) => x.key)).size, 12);
	assert.ok(rows(E, s, new Set(), E.bnd[0]!.id).length >= 1);
});

test('a view is saved where its picture is, and the model stays valid', () => {
	const v: View = { hide: [HI], camera: { from: 'top' } };
	let d = applyPatch(M.data as never, viewPatch(M.data, { kind: 'mesh' }, v) as never).doc as object;
	assert.deepEqual((d as { views: unknown }).views, { mesh: v });
	assert.equal(validateSpec(d, reg).ok, true);
	d = applyPatch(d as never, viewPatch(d, { kind: 'geometry' }, { grid: true }) as never).doc as object;
	d = applyPatch(d as never, viewPatch(d, { kind: 'mesh' }, null) as never).doc as object;
	assert.deepEqual((d as { views: unknown }).views, { geometry: { grid: true } });
	d = applyPatch(d as never, viewPatch(d, { kind: 'geometry' }, null) as never).doc as object;
	assert.deepEqual(d, M.data);
});

test('2D: bodies on either side of a boundary, points where boundaries meet', () => {
	const m = model(`${HEAD}geometry:
  dim: 2
  features:
    - {id: cell, type: rect, settings: {center: {value: [0, 0], unit: m}, size: {value: [2, 1], unit: m}}}
mesh:
  size: {hmax: {value: 0.5, unit: m}}
`).mesh, r = entities2d(m);
	assert.deepEqual(r.bodies, m.entities.boundaries.map(() => [0]));
	assert.equal(r.points.length, 4);
	assert.equal(new Set(r.points.map((p) => p.id)).size, 4);
});

test('elements of a 2D mesh are left out too, and a view that names a removed body keeps the model valid', () => {
	const y = `${HEAD}geometry:
  dim: 2
  features:
    - {id: cell, type: rect, settings: {center: {value: [0, 0], unit: m}, size: {value: [2, 1], unit: m}}}
mesh:
  size: {hmax: {value: 0.2, unit: m}}
views:
  mesh: {hide: ["dom:gone"]}
`, p = parseSpecText(y, reg);
	assert.equal(p.ok, true);
	assert.deepEqual(p.issues.map((i) => [i.code, i.severity]), [['unknown_feature', 'notice']]);
	const m = buildMesh(p.spec!, p.params, 1).mesh, a = keptCells(m, 'fx < 0.5', [], null), b = keptCells(m, 'fx >= 0.5', [], null);
	assert.ok(a.includes(1) && b.includes(1));
	assert.ok(a.every((x, i) => x + b[i]! === 1));
});

test('a box selects what lies whole inside it', () => {
	const N = M.mesh.nodes, on = (nodes: ArrayLike<number>) => { const o = new Float32Array(3 * nodes.length); for (let i = 0; i < nodes.length; i++) { o[3 * i] = N[3 * nodes[i]!]!; o[3 * i + 1] = N[3 * nodes[i]! + 2]!; o[3 * i + 2] = 1; } return o; };
	const P = on(L.seg), Q = on(L.points.map((p) => p.node));
	assert.deepEqual(inBox(E, P, L.of, Q, [-9, -9, 9, 9], 'dom'), [0, 1]);
	// seen from the side: the lower body alone
	assert.deepEqual(inBox(E, P, L.of, Q, [-9, -9, 9, 0.51], 'dom'), [0]);
	assert.equal(inBox(E, P, L.of, Q, [-9, -9, 9, 0.51], 'pnt').length, 8);
	assert.equal(inBox(E, P, L.of, Q, [-0.5, -9, 0.5, 9], 'edg').length, 0);
});

test('length grid: walls behind the model, numbers at round lengths in the model frame', () => {
	assert.equal(wallSides([1, -1, 1]), '-+-');
	const g = grid3d([1, 0.5, 0.25], [1, 0.5, 0.25], '-+-', { unit: 'mm', f: 1e3 });
	const x = g.labels.filter((l) => l.axis === 0);
	assert.ok(x[0]!.text.startsWith('0') && x.at(-1)!.text.endsWith('mm'));
	for (const l of x) assert.ok(Math.abs((l.p[0] + 1) * 1e3 - Number.parseFloat(l.text)) < 1e-6);
});

test('arrows: along the vector, length in proportion, none for a zero vector', () => {
	const at = spreadNodes(M.mesh, null, 4), v = new Float64Array(M.mesh.nodes.length);
	assert.ok(at.length > 8 && new Set(at).size === at.length);
	v[3 * at[0]! + 2] = 2; v[3 * at[1]!] = 1;
	const a = arrowShape(M.mesh, at, v, [0, 0, 0], 0.5), far = (n: number, k: number) => { let m = 0; a.node.forEach((q, i) => { if (q === n) m = Math.max(m, a.pos[3 * i + k]! - M.mesh.nodes[3 * n + k]!); }); return m; };
	assert.equal(a.max, 2);
	assert.deepEqual([...new Set(a.node)].sort((p, q) => p - q), [at[0]!, at[1]!].sort((p, q) => p - q));
	assert.ok(Math.abs(far(at[0]!, 2) - 0.5) < 1e-6 && Math.abs(far(at[1]!, 0) - 0.25) < 1e-6);
});

test('a link names the plot group', () => {
	const back = decodeView(encodeView({ ...decodeView(''), mode: 'results', plot: 'far_field' }));
	assert.equal(back.plot, 'far_field');
});

test('pattern of a short dipole: directivity 1.5 sin^2(theta)', () => {
	const d2r = Math.PI / 180, theta = Array.from({ length: 37 }, (_, i) => 5 * i * d2r), phi = Array.from({ length: 36 }, (_, j) => 10 * j * d2r);
	const v = theta.flatMap((t) => phi.map(() => 1.5 * Math.sin(t) ** 2)), T = { theta, phi, v };
	const p = patternSurface(T, { db: true, floor: 20 }), X = p.surface.pos, r = (i: number) => Math.hypot(X[3 * i]!, X[3 * i + 1]!, X[3 * i + 2]!);
	assert.ok(Math.abs(p.peak!.v - 1.76091) < 1e-5 && Math.abs(p.peak!.theta - Math.PI / 2) < 1e-12);
	assert.ok(Math.abs(p.range.min - (1.76091 - 20)) < 1e-5);
	let seen = 0;
	for (let i = 0; i < p.at.length; i++) {
		const t = theta[Math.floor(p.at[i]! / 36)]!, want = Math.max(0, 1 + (20 * Math.log10(Math.max(1e-12, Math.sin(t)))) / 20);
		assert.ok(Math.abs(r(i) - want) < 1e-6);
		if (want > 0) { assert.ok(Math.abs(X[3 * i + 2]! / r(i) - Math.cos(t)) < 1e-6); seen++; }
	}
	assert.ok(seen > 5000);
	// linear: the radius is the value; the surface closes over the missing last sample of phi
	const l = patternSurface(T), M1 = new Map<string, number>();
	assert.deepEqual(l.range, { min: 0, max: 1.5 });
	for (let f = 0; f < l.at.length; f += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) { const q = [a, b].map((k) => [0, 1, 2].map((d) => Math.round(1e5 * l.surface.pos[3 * (f + k) + d]!) + 0).join()).sort().join('|'); M1.set(q, (M1.get(q) ?? 0) + 1); }
	assert.ok([...M1.values()].every((n) => n === 2));
	// normals point outwards on the equator
	for (let i = 0; i < l.at.length; i++) if (Math.floor(l.at[i]! / 36) === 18) assert.ok([0, 1, 2].reduce((s, k) => s + l.surface.nrm![3 * i + k]! * l.surface.pos[3 * i + k]!, 0) > 0.9);
	assert.equal(patternHit(l, [5, 0, 0], [-1, 0, 0]), 18 * 36);
	assert.equal(patternHit(l, [5, 0, 3], [-1, 0, 0]), null);
});

test('two swept angles as directions: either order, degrees, and what is refused', () => {
	const m = { x: [0, 90, 180, 270], y: [0, 90, 180], v: Array.from({ length: 12 }, (_, k) => k), xName: 'phi', yName: 'theta', xUnit: 'deg', yUnit: 'deg', unit: 'dB' };
	const t = angleTable(m);
	assert.ok(typeof t !== 'string');
	assert.deepEqual([...Array.from(t.v)], m.v);
	assert.ok(t.inDb && Math.abs(t.theta[1]! - Math.PI / 2) < 1e-12);
	const s = angleTable({ ...m, x: m.y, y: m.x, xName: 'theta', yName: 'phi', v: m.x.flatMap((_, j) => m.y.map((_, i) => i * 4 + j)) });
	assert.ok(typeof s !== 'string');
	assert.deepEqual(Array.from(s.v), m.v);
	assert.match(angleTable({ ...m, xUnit: 'mm' }) as string, /two angles/);
	assert.match(angleTable({ ...m, y: [0, 90, 270] }) as string, /0 to 180/);
});
