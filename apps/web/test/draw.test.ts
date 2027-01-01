// SPDX-License-Identifier: GPL-3.0-or-later
// Drawing without the page (state/draw.ts, state/shape-handles.ts): what a click snaps to, typed lengths and angles, the
// settings of the drawn shape, and what a handle changes. Expected values written out by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { resolveParams, resolveQuantity } from '@amp/spec';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const D = await import('../src/lib/state/draw.ts'), H = await import('../src/lib/state/shape-handles.ts');
type O = Record<string, any>;
const um = { unit: 'um', f: 1e6 }, params = { X: '40 um', w: '6 um', h: { value: 5, unit: 'um' }, d: 'X/4' };
const model = (features: O[], p: O = params): O => ({ params: p, geometry: { dim: 2, features } });
const scopeOf = (d: O) => resolveParams(d.params).scope;
const base = model([
	{ id: 'plate', type: 'rect', settings: { size: ['X', '2*h'], center: ['0 um', '0 um'] } },
	{ id: 'hole', type: 'circle', settings: { center: ['0 um', '0 um'], radius: 'h/2' } },
	{ id: 'arm', type: 'polygon', settings: { points: [['X/2', '-w/2'], ['X/2 + 10 um', '0 um'], ['X/2', 'w/2']] } }
]);
const scope = scopeOf(base), shapes = D.flatShapes(base, scope);
const near = (x: number, y: number, o: O = {}) => D.snap(x * 1e-6, y * 1e-6, { shapes, px: 0.1e-6, reach: 10, unit: um, ...o });
const si = (t: unknown) => { const r = resolveQuantity(t, scope); return r.na ? NaN : r.si * 1e6; };

test('a click takes the formula of the corner it snaps to', () => {
	const c = near(20.3, 4.8);
	assert.deepEqual([c.kind, c.tx, c.ty, c.on], ['point', 'X/2', 'h', 'corner of plate']);
	// a point goes before an edge, an edge before the grid
	const e = near(-7.8, 5.4);
	assert.deepEqual([e.kind, e.tx, e.ty, e.on], ['edge', '-8 um', 'h', 'edge of plate']);
	assert.deepEqual([near(-7.8, 9.1).kind, near(-7.8, 9.1).tx, near(-7.8, 9.1).ty], ['grid', '-8 um', '10 um']);
	assert.deepEqual([near(0.4, 9.1).kind, near(0.4, 9.1).tx, near(0.4, 9.1).on], ['axis', '0 um', 'x = 0']);
	// without snapping: the place itself
	assert.deepEqual([near(-7.83, 9.12, { free: true }).tx, near(-7.83, 9.12, { free: true }).ty], ['-7.8 um', '9.1 um']);
	// the points of the line under way close it
	assert.equal(near(11.2, 11.1, { own: [{ x: 11e-6, y: 11e-6, tx: '11 um', ty: '11 um' }] }).tx, '11 um');
	// the radius of a body with an axis has no left side
	assert.equal(near(-3, 9.1, { axisym: true, shapes: [] }).tx, '0 um');
});

test('length and angle are typed, as numbers or formulas', () => {
	const from = { x: 20e-6, y: 5e-6, tx: 'X/2', ty: 'h' }, to = near(20.1, 12);
	const go = (l: string, a: string) => D.nextPoint(from, to, D.typedLength(l, um, scope), D.typedAngle(a, scope), um, scope) as { tx: string; ty: string; x: number; y: number };
	assert.deepEqual([go('3', '').tx, go('3', '').ty], ['X/2', 'h + 3 um']);
	assert.deepEqual([go('w', '180').tx, go('w', '180').ty], ['X/2 - w', 'h']);
	const p = go('w', '30');
	assert.ok(Math.abs(si(p.tx) - (20 + 6 * Math.cos(Math.PI / 6))) < 1e-9 && Math.abs(si(p.ty) - 8) < 1e-9, JSON.stringify(p));
	assert.ok(Math.abs(p.x * 1e6 - si(p.tx)) < 1e-9);
	assert.match((D.nextPoint(from, to, D.typedLength('nix', um, scope), null, um, scope) as { error: string }).error, /nix/);
	assert.match((D.typedLength('3 kg', um, scope) as { error: string }).error, /no length/);
});

test('what is drawn is an ordinary shape', () => {
	const pt = (tx: string, ty: string) => ({ tx, ty, x: si(tx) / 1e6, y: si(ty) / 1e6 });
	assert.deepEqual(D.rectangle(pt('X/2', '-h'), pt('X/2 + w', 'h'), null, null), { type: 'rect', settings: { size: ['w', '2*h'], center: ['X/2 + w/2', '0 m'] }, to: pt('X/2 + w', 'h') });
	// one corner on a formula, the other on the grid: a plain size that hangs on the formula
	assert.deepEqual((D.rectangle(pt('X/2', 'h'), pt('14 um', '11 um'), null, null, um) as O).settings, { size: ['6 um', '6 um'], center: ['X/2 - 3 um', 'h + 3 um'] });
	assert.deepEqual((D.rectangle(pt('14 um', '11 um'), pt('X/2', 'h'), null, null, um) as O).settings, { size: ['6 um', '6 um'], center: ['X/2 - 3 um', 'h + 3 um'] });
	assert.equal((D.circle(pt('X/2', 'h'), pt('14 um', 'h'), null, um) as O).settings.radius, '6 um');
	const r = D.rectangle(pt('0 um', '0 um'), pt('-3 um', '4 um'), D.typedLength('w', um, scope), null) as O;
	assert.deepEqual(r.settings, { size: ['w', '4 um'], center: ['-w/2', '2 um'] });
	assert.deepEqual((D.circle(pt('X/2', '0 um'), pt('X', '0 um'), null, um) as O).settings, { center: ['X/2', '0 um'], radius: 'X/2' });
	const tri = [pt('0 um', '0 um'), pt('w', '0 um'), pt('0 um', 'h')];
	assert.deepEqual(D.outline([...tri, tri[0]!], true), { type: 'polygon', settings: { points: [['0 um', '0 um'], ['w', '0 um'], ['0 um', 'h']] } });
	assert.equal((D.outline(tri.slice(0, 2), false) as O).type, 'polyline');
	assert.match((D.outline(tri.slice(0, 2), true) as O).error, /three points/);
	assert.match((D.outline([tri[0]!, tri[1]!, pt('2*w', '0 um')], true) as O).error, /no area/);
});

const after = (d: O, ops: Array<{ path: string; value: unknown }>) => { const c = structuredClone(d); for (const o of ops) { const k = o.path.slice(1).split('/'), l = k.pop()!; let at: any = c; for (const x of k) at = at[x]; at[l] = o.value; } return c; };
const drag = (d: O, i: number, id: string, x: number, y: number) => { const ops = H.dragPatch(d, scopeOf(d), `/geometry/features/${i}`, id, x * 1e-6, y * 1e-6, um) as never[], e = after(d, ops); return { ops, shape: D.flatShapes(e, scopeOf(e))[i]!, data: e }; };

test('a handle changes the number, the parameter, or says why not', () => {
	const all = (i: number) => Object.fromEntries(H.shapeHandles(base, shapes[i]!).map((h: O) => [h.id, h]));
	assert.match(all(0).top.off, /height follows 2\*h/);
	assert.equal(all(0).right.off, undefined);
	assert.match(all(0).right.tip, /changes X, about the middle/);
	assert.match(all(1).r.off, /radius follows h\/2/);
	assert.deepEqual([all(2).v1.axis, all(2).v0.off !== undefined], ['y', true]);
	const p = drag(base, 0, 'right', 25, 0);
	assert.deepEqual(p.ops, [{ op: 'replace', path: '/params/X', value: '50 um' }]);
	assert.deepEqual(drag(base, 2, 'v1', 99, 3).ops, [{ op: 'replace', path: '/geometry/features/2/settings/points/1/1', value: '3 um' }]);
	assert.deepEqual(drag(base, 0, 'top', 0, 9).ops, []);
	// a parameter that is itself a formula
	const q = model([{ id: 'c', type: 'circle', settings: { center: ['0 um', '0 um'], radius: 'd' } }]);
	assert.match(H.shapeHandles(q, D.flatShapes(q, scopeOf(q))[0]!)[1]!.off!, /d, itself a formula/);
});

test('plain sides move alone, a parameter in two places is found by its effect', () => {
	const r = model([{ id: 'a', type: 'rect', settings: { size: { value: [4, 2], unit: 'um' }, center: ['1 um', { value: 0, unit: 'um' }] } }, { id: 'b', type: 'rect', settings: { size: ['w', '1 um'], center: ['w/2', '0 um'] } }, { id: 'e', type: 'ellipse', settings: { center: ['0 um', '0 um'], semiAxes: ['4 um', '2 um'], rotation: '90 deg' } }]);
	const right = drag(r, 0, 'right', 5, 0);
	assert.deepEqual(right.ops, [{ op: 'replace', path: '/geometry/features/0/settings/size/value/0', value: 6 }, { op: 'replace', path: '/geometry/features/0/settings/center/0', value: '2 um' }]);
	assert.ok(Math.abs(right.shape.pts[0]!.x * 1e6 + 1) < 1e-9, 'the left side stays');
	assert.deepEqual(drag(r, 0, 'right', -9, 0).ops, [], 'not through the other side');
	// the right side of b is at w: half from the size, half from the middle
	assert.deepEqual(drag(r, 1, 'right', 9, 0).ops, [{ op: 'replace', path: '/params/w', value: '9 um' }]);
	assert.deepEqual(drag(r, 0, 'mid', 3, -1).ops.map((o: O) => o.value), ['3 um', -1]);
	assert.deepEqual(drag(r, 2, 'rx', 1, 7).ops.map((o: O) => o.value), ['7 um']);
});
