// SPDX-License-Identifier: GPL-3.0-or-later
// Array of a shape (DevLog-097): areas and lengths against exact values, names, touching and overlapping copies, counts,
// lattices, booleans, extrusion, solids, and the grating coupler against its typed outline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecText, parseYaml, resolveParams } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { MAX_COPIES, buildGeometry2D, copyName, deriv, domainAreas, resolveEntityIds, type Feature, type Geometry2D } from '../src/index.ts';
import { geometryFromSpec, isSketch, isStack3D, makeResolver, registerGeomFeatures, solidShapes, solidType, stepLength } from '../src/spec.ts';

const near = (a: number, b: number, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const build = (...features: Feature[]) => buildGeometry2D({ features });
const rect = (id: string, x0: number, x1: number, y0: number, y1: number): Feature => ({ id, type: 'rect', x: [x0, x1], y: [y0, y1] });
const arr = (id: string, input: string, count: number, step: [number, number]): Feature => ({ id, type: 'array', input, count, step });
/** what a name stands for */
const on = (g: Pick<Geometry2D, 'entities'>, id: string): string[] => { const k = id.startsWith('dom') ? 'domains' : id.startsWith('bnd') ? 'boundaries' : 'points'; return resolveEntityIds(g.entities, k, [id]).indices.map((i) => g.entities[k]![i]!.id); };
/** length of the boundaries a name stands for (Gauss-Legendre on the exact curves) */
const length = (g: Geometry2D, id: string): number => {
  const set = new Set(resolveEntityIds(g.entities, 'boundaries', [id]).indices), X = [-Math.sqrt(0.6), 0, Math.sqrt(0.6)], W = [5 / 18, 8 / 18, 5 / 18];
  return g.edges.reduce((a, e) => (set.has(e.boundary) ? a + X.reduce((b, x, k) => b + W[k]! * Math.hypot(...deriv(e.curve, 0.5 + x / 2)), 0) : a), 0);
};
const sum = (g: Geometry2D, id: string) => { const A = domainAreas(g); return resolveEntityIds(g.entities, 'domains', [id]).indices.reduce((a, i) => a + A[i]!, 0); };

test('separate copies: exact areas and lengths, names per copy and for all', () => {
  const g = build(rect('r', 0, 1, 0, 2), arr('a', 'r', 5, [3, 0.5]));
  assert.deepEqual(g.entities.domains.map((d) => d.id), ['dom:a.1', 'dom:a.2', 'dom:a.3', 'dom:a.4', 'dom:a.5']);
  for (const n of [1, 2, 3, 4, 5]) { near(sum(g, `dom:a.${n}`), 2); near(length(g, `bnd:a.${n}.top`), 1); near(length(g, `bnd:a.${n}.left`), 2); }
  near(sum(g, 'dom:a'), 10); near(sum(g, 'dom:r'), 10); near(length(g, 'bnd:a.top'), 5); near(length(g, 'bnd:r.left'), 10);
  assert.deepEqual(on(g, 'bnd:a.top'), [1, 2, 3, 4, 5].map((n) => `bnd:a.${n}.top`));
  assert.deepEqual(on(g, 'pnt:a.4.p2'), ['pnt:a.4.p2']); assert.equal(on(g, 'pnt:a.p2').length, 5);
  assert.deepEqual(g.bbox, [0, 0, 13, 4]);
  // disks and ellipses: pi r^2 and 2 pi r
  const c = build({ id: 'c', type: 'circle', c: [0, 0], r: 1 }, arr('d', 'c', 7, [0, -2.5]));
  near(sum(c, 'dom:d'), 7 * Math.PI, 1e-10); near(length(c, 'bnd:d.3.edge'), 2 * Math.PI, 1e-10);
  // the names a condition holds stay with the same copies when the count changes
  const more = build(rect('r', 0, 1, 0, 2), arr('a', 'r', 9, [3, 0.5]));
  for (const id of ['dom:a.4', 'bnd:a.4.top']) assert.deepEqual(on(more, id), on(g, id));
  assert.deepEqual(resolveEntityIds(g.entities, 'boundaries', ['bnd:a.6.top']).unknown, ['bnd:a.6.top']);
});

test('copies that touch are bodies with a common wall; both names mean it', () => {
  const g = build(rect('r', 0, 1, 0, 1), arr('a', 'r', 4, [1, 0]));
  assert.equal(g.entities.domains.length, 4); near(sum(g, 'dom:a'), 4);
  assert.equal(g.entities.boundaries.length, 4 * 4 - 3);
  assert.deepEqual(on(g, 'bnd:a.2.left'), ['bnd:a.1.right']); assert.deepEqual(on(g, 'bnd:a.1.right'), ['bnd:a.1.right']);
  near(length(g, 'bnd:a.left'), 4); near(length(g, 'bnd:a.top'), 4);
  // steps with rounding: 0.1 * k is not exact
  assert.equal(build(rect('r', 0.3, 0.4, 0, 0.1), arr('a', 'r', 50, [0.1, 0])).entities.domains.length, 50);
  // a common corner only
  assert.equal(build(rect('r', 0, 1, 0, 1), arr('a', 'r', 3, [1, 1])).entities.domains.length, 3);
  // half a wall in common
  const h = build(rect('r', 0, 1, 0, 1), arr('a', 'r', 2, [1, 0.5])); near(length(h, 'bnd:a.1.right'), 1); near(length(h, 'bnd:a.2.left'), 1); near(sum(h, 'dom:a'), 2);
});

test('copies that overlap: refused as bodies, one area in a union, as tools and in an intersection', () => {
  const r = rect('r', 0, 1, 0, 1), a = arr('a', 'r', 4, [0.6, 0]), slab = rect('s', -1, 5, -1, 0.5);
  assert.throws(() => build(r, a), /copies a\.1 and a\.2 overlap: make the step of a larger, or join them into one body with a union that has a as its input/);
  assert.throws(() => build(r, a, slab, { id: 'd', type: 'difference', target: 'a', tools: ['s'] }), /copies a\.1 and a\.2 overlap/);
  assert.throws(() => build(r, a, slab, { id: 'd', type: 'difference', target: 's', tools: ['a'], keepTools: true }), /copies a\.1 and a\.2 overlap/);
  const u = build(r, a, { id: 'u', type: 'union', inputs: ['a'] });
  assert.deepEqual(u.entities.domains.map((d) => d.id), ['dom:u']); near(sum(u, 'dom:u'), 2.8); near(length(u, 'bnd:a.top'), 2.8); near(length(u, 'bnd:a.3.top'), 1);
  near(length(u, 'bnd:a.left'), 1);
  near(sum(build(r, a, slab, { id: 'd', type: 'difference', target: 's', tools: ['a'] }), 'dom:d'), 9 - 1.4);
  near(sum(build(r, a, slab, { id: 'd', type: 'intersection', inputs: ['s', 'a'] }), 'dom:d'), 1.4);
  near(sum(build(r, a, slab, { id: 'd', type: 'union', inputs: ['s', 'a'] }), 'dom:d'), 9 + 1.4);
  // two disks of radius 1, centres 1 apart: 2 pi - lens
  const lens = 2 * Math.acos(0.5) - Math.sqrt(3) / 2;
  near(sum(build({ id: 'c', type: 'circle', c: [0, 0], r: 1 }, arr('a', 'c', 2, [1, 0]), { id: 'u', type: 'union', inputs: ['a'] }), 'dom:u'), 2 * Math.PI - lens, 1e-9);
  // touching copies melt too
  assert.equal(build(r, arr('a', 'r', 3, [1, 0]), { id: 'u', type: 'union', inputs: ['a'] }).entities.domains.length, 1);
  // fragment names the overlap by its copies
  assert.deepEqual(build(r, arr('a', 'r', 2, [0.5, 0]), { id: 'f', type: 'fragment', inputs: ['a'] }).entities.domains.map((d) => d.id), ['dom:a.1', 'dom:a.1&a.2', 'dom:a.2']);
});

test('counts and steps that cannot be', () => {
  const r = rect('r', 0, 1, 0, 1), of = (n: number, step: [number, number] = [2, 0]) => () => build(r, arr('a', 'r', n, step));
  assert.equal(of(1)().entities.domains[0]!.id, 'dom:a.1'); near(sum(of(1, [0, 0])(), 'dom:a'), 1);
  assert.throws(of(0), /a: the count is 0: an array has at least 1 copy/); assert.throws(of(-2), /the count is -2/);
  assert.throws(of(2.5), /whole number \(got 2\.5\)/); assert.throws(of(NaN), /whole number/);
  assert.throws(of(1e9), new RegExp(`1000000000 copies: at most ${MAX_COPIES} are built, because`));
  assert.throws(of(3, [0, 0]), /step is 0/); assert.throws(of(3, [Infinity, 0]), /finite/);
  assert.throws(() => build(r, arr('a', 'r', 50, [2, 0]), arr('b', 'a', 50, [0, 2])), /b: 50 x 50 = 2500 copies/);
  assert.throws(() => build(arr('a', 'r', 3, [2, 0]), r), /a: input 'r' is not defined before/);
});

test('an array of an array: a lattice, with no name that means two things', () => {
  const g = build(rect('r', 0, 1, 0, 1), arr('row', 'r', 3, [2, 0]), arr('lat', 'row', 4, [0.5, 2]));
  assert.equal(g.entities.domains.length, 12); near(sum(g, 'dom:lat'), 12); near(length(g, 'bnd:lat.top'), 12);
  assert.deepEqual(on(g, 'dom:lat.2'), ['dom:lat.2.1', 'dom:lat.2.2', 'dom:lat.2.3']);
  assert.deepEqual(on(g, 'dom:row.2'), ['dom:lat.1.2', 'dom:lat.2.2', 'dom:lat.3.2', 'dom:lat.4.2']);
  assert.deepEqual(on(g, 'bnd:lat.3.top'), ['bnd:lat.3.1.top', 'bnd:lat.3.2.top', 'bnd:lat.3.3.top']);
  assert.equal(on(g, 'bnd:r.top').length, 12); assert.equal(on(g, 'dom:row').length, 12);
  // lower left corner of copy 3 of copy 4
  const p = g.entities.points!.findIndex((q) => q.id === 'pnt:lat.4.3.p0'), v = g.pointVertex[p]!;
  assert.deepEqual([g.vertices[2 * v], g.vertices[2 * v + 1]], [1.5 + 4, 6]);
});

test('booleans before and after: names, areas, reuse of the input', () => {
  // ring = disk minus disk, repeated; a cut through all rings
  const ring: Feature[] = [{ id: 'o', type: 'circle', c: [0, 0], r: 2 }, { id: 'i', type: 'circle', c: [0, 0], r: 1 }, { id: 'ring', type: 'difference', target: 'o', tools: ['i'] }];
  const g = build(...ring, arr('a', 'ring', 3, [5, 0]));
  assert.deepEqual(g.entities.domains.map((d) => d.id), ['dom:a.1', 'dom:a.2', 'dom:a.3']); near(sum(g, 'dom:a.2'), 3 * Math.PI, 1e-10);
  near(length(g, 'bnd:a.2.i.edge'), 2 * Math.PI, 1e-10); near(length(g, 'bnd:i.edge'), 6 * Math.PI, 1e-10); assert.equal(on(g, 'dom:o').length, 3);
  const cut = build(...ring, arr('a', 'ring', 3, [5, 0]), rect('half', -3, 13, -3, 0), { id: 'top', type: 'difference', target: 'a', tools: ['half'] });
  near(sum(cut, 'dom:top') || sum(cut, 'dom:a'), 4.5 * Math.PI, 1e-10); near(sum(cut, 'dom:a.3'), 1.5 * Math.PI, 1e-10); near(length(cut, 'bnd:a.3.o.edge'), 2 * Math.PI, 1e-10);
  // slab with holes that stay as bodies: each hole is one with its wall
  const h = build(rect('s', 0, 10, 0, 2), { id: 'c', type: 'circle', c: [1, 1], r: 0.5 }, arr('a', 'c', 5, [2, 0]), { id: 'd', type: 'difference', target: 's', tools: ['a'], keepTools: true });
  near(sum(h, 'dom:d'), 20 - 1.25 * Math.PI, 1e-10); near(sum(h, 'dom:a'), 1.25 * Math.PI, 1e-10); near(length(h, 'bnd:a.edge'), 5 * Math.PI, 1e-10);
  // the input goes on standing for its own shape
  const twice = build(rect('r', 0, 1, 0, 1), arr('a', 'r', 2, [0, 2]), arr('b', 'r', 2, [3, 0]), rect('w', 1, 9, -9, 9), { id: 'q', type: 'intersection', inputs: ['b', 'w'] });
  assert.deepEqual(twice.entities.domains.map((d) => d.id), ['dom:a.1', 'dom:a.2', 'dom:q']); near(sum(twice, 'dom:q'), 1);
  // open lines
  const lines = build(rect('s', 0, 10, 0, 2), { id: 'l', type: 'polyline', points: [[1, 0], [1, 2]] }, arr('a', 'l', 4, [2, 0]));
  assert.equal(lines.entities.domains.length, 5); near(length(lines, 'bnd:a.e0'), 8); assert.equal(on(lines, 'bnd:a.4.e0').length, 1);
  assert.equal(copyName('a', 'r', 3, 'r#2'), 'a.3#2'); assert.equal(copyName('a', 'r', 3, 'rr.top'), 'a.3.rr.top'); assert.equal(copyName('a', 'r', null, 'r.top'), 'a.top');
});

// ---------------------------------------------------------------- in the model file

const reg = registerGeomFeatures(wave1Registry());
const model = (dim: number, features: string[], rest = '') => `schema: amp-spec/0
id: m
title: m
params:
  n: {value: 3}
  p: {value: 2, unit: um}
geometry:
  dim: ${dim}
  features:
${features.map((f) => `    - ${f}`).join('\n')}
${rest}`;
const said = (text: string) => parseSpecText(text, reg).issues.map((i) => `${i.dotted}: ${i.message}`);
const made = (text: string) => { const d = parseYaml(text).data as any; return geometryFromSpec(d.geometry, makeResolver(resolveParams(d.params).scope)) as any; };
const R = '{id: r, type: rect, settings: {size: [1 um, 1 um], center: [0 um, 0 um]}}', B = '{id: b, type: box, settings: {size: [1 um, 1 um, 1 um], center: [0 um, 0 um, 0 um]}}', C = '{id: c, type: cylinder, settings: {radius: 1 um, height: 1 um, base: [0 um, 0 um, 0.5 um], axis: z}}';
const A = (input: string, count: string, step: string, id = 'a') => `{id: ${id}, type: array, settings: {input: ${input}, count: ${count}, step: ${step}}}`;

test('model file: formulas, refusals at their field', () => {
  assert.deepEqual(said(model(2, [R, A('r', '"2*n + 1"', '["p + 1[um]", 0 um]')])), []);
  const G = made(model(2, [R, A('r', '"2*n + 1"', '["p + 1[um]", 0 um]')])).geometry; assert.equal(G.entities.domains.length, 7); near(G.bbox[2] * 1e6, 18.5);
  assert.deepEqual(said(model(2, [R, A('r', '"p/0.1[um]"', '{value: [3, 0], unit: um}')])), []);
  const one = (...f: string[]) => said(model(f[0] === '3' ? 3 : 2, f.slice(1)))[0] ?? '';
  assert.match(one('2', R, A('r', '0', '[p, 0 um]')), /features\.1\.settings\.count: the count is 0/);
  assert.match(one('2', R, A('r', '2.5', '[p, 0 um]')), /settings\.count: must be a whole number/);
  assert.match(one('2', R, A('r', 'p', '[p, 0 um]')), /settings\.count: expected a quantity in 1, got m/);
  assert.match(one('2', R, A('r', '5000', '[p, 0 um]')), /settings\.count: 5000 copies: at most 2000/);
  assert.match(one('2', R, A('r', '60', '[p, 0 um]'), A('a', '60', '[0 um, p]', 'l')), /features\.2\.settings\.count: 60 x 60 = 3600 copies/);
  assert.match(one('2', R, A('r', 'n', '[0 um, 0 um]')), /settings\.step: the step is 0/);
  assert.match(one('2', R, A('r', 'n', '[p, 0 um, 0 um]')), /settings\.step: the step of a 2D shape has 2 values \(x, y\), here 3/);
  assert.match(one('3', B, A('b', 'n', '[p, 0 um]')), /settings\.step: the step of a box has 3 values \(x, y, z\), here 2/);
  assert.match(one('2', A('r', 'n', '[p, 0 um]'), R), /settings\.input: 'r' is not an earlier geometry feature/);
  assert.match(one('3', R, '{id: e, type: extrude, settings: {layers: [{thickness: 1 um, sketch: [r]}]}}', A('e', 'n', '[p, 0 um]')), /settings\.input: extrude 'e' cannot be repeated: repeat the sketch/);
  assert.match(one('2', R, '{id: u, type: union, settings: {inputs: [r]}}'), /a union takes 2 or more shapes, or one array/);
  assert.deepEqual(said(model(2, [R, A('r', 'n', '[p, 0 um]'), '{id: u, type: union, settings: {inputs: [a]}}'])), []);
  assert.equal(said(model(2, ['{id: a, type: array, settings: {}}'])).length, 3);
});

test('a selection of copies that are gone is named, in materials, physics, conditions, refinements and results', () => {
  const rest = (last: string) => `materials:
  - {id: k, select: ["dom:a.1", "dom:a.4", "dom:a.5"], override: {k: 1 W/(m*K)}}
physics:
  - {id: h, type: heat, select: ["dom:a"], bcs: [{id: t, type: temperature, select: ["bnd:a.3.top", "bnd:a.top", "bnd:a.40.top"], settings: {T: 300 K}}]}
mesh: {size: {hmax: 1 um}, refine: [{select: ["bnd:l.2.4.top", "bnd:l.7", "dom:l.2.3"], h: 1 um}]}
results:
  datasets: [{id: s, type: solution, data: st}, {id: e, type: edge, data: s, select: ["bnd:a.0.top"]}]
studies: [{id: st, type: stationary, physics: [h]}]
${last}`;
  const all = said(model(2, [R, A('r', 'n', '[p, 0 um]'), A('a', '2', '[0 um, p]', 'l')], rest(''))).filter((x) => /not there/.test(x));
  assert.deepEqual(all.slice(0, 4), [
    "materials.0.select.1: 'dom:a.4', 'dom:a.5': not there: a has 3 copies, numbers 1 to 3",
    "physics.0.bcs.0.select.2: 'bnd:a.40.top': not there: a has 3 copies, numbers 1 to 3",
    "mesh.refine.0.select.0: 'bnd:l.2.4.top': not there: a has 3 copies, numbers 1 to 3",
    "mesh.refine.0.select.1: 'bnd:l.7': not there: l has 2 copies, numbers 1 to 2"]);
  assert.ok(all.some((x) => x.includes("'bnd:a.0.top': not there")), 'datasets');
  // the same model with more copies has nothing to say
  assert.deepEqual(said(model(2, [R, A('r', '40', '[p, 0 um]')], 'materials:\n  - {id: k, select: ["dom:a.40"], override: {k: 1 W/(m*K)}}')), []);
  // the name of all copies and of one of them, in two materials
  assert.match(said(model(2, [R, A('r', 'n', '[p, 0 um]')], 'materials:\n  - {id: k, select: ["dom:a"], override: {k: 1 W/(m*K)}}\n  - {id: j, select: ["dom:a.2"], override: {k: 1 W/(m*K)}}'))[0]!, /'dom:a\.2' overlaps 'dom:a' of material 'k'/);
  // overlap pieces of copies are names a model can hold
  assert.deepEqual(said(model(2, [R, A('r', '2', '[0.5 um, 0 um]'), '{id: f, type: fragment, settings: {inputs: [a]}}'], 'materials:\n  - {id: k, select: ["dom:a.1&a.2"], override: {k: 1 W/(m*K)}}')), []);
  assert.match(said(model(2, [R, A('r', '2', '[0.5 um, 0 um]'), '{id: f, type: fragment, settings: {inputs: [a]}}'], 'materials:\n  - {id: k, select: ["dom:a.2&a.3"], override: {k: 1 W/(m*K)}}'))[0]!, /'dom:a\.2&a\.3': not there/);
});

test('sketch of an extrude: copies in a layer, their walls and caps', () => {
  const text = model(3, [R, A('r', 'n', '[p, 0 um]'), '{id: w, type: rect, settings: {size: [9 um, 3 um], center: [2 um, 0 um]}}', '{id: e, type: extrude, settings: {layers: [{id: lo, thickness: 1 um, sketch: [w]}, {id: hi, thickness: 1 um, sketch: [a]}]}}']);
  assert.deepEqual(said(text), []);
  const st = made(text).stack, is = (id: string) => on(st, id);
  assert.deepEqual(is('dom:a.hi'), ['dom:a.1.hi', 'dom:a.2.hi', 'dom:a.3.hi']); assert.deepEqual(is('dom:a.2'), ['dom:a.2.hi']);
  assert.deepEqual(is('bnd:a.hi.top'), ['bnd:a.1.hi.top', 'bnd:a.2.hi.top', 'bnd:a.3.hi.top']); assert.equal(is('bnd:a.hi.bottom').length, 3); assert.equal(is('bnd:r.hi.top').length, 3);
  assert.deepEqual(is('bnd:a.left.hi'), ['bnd:a.1.left.hi', 'bnd:a.2.left.hi', 'bnd:a.3.left.hi']); assert.equal(is('bnd:a.left').length, 3);
  assert.match(said(model(3, [B, A('b', 'n', '[p, 0 um, 0 um]'), '{id: e, type: extrude, settings: {layers: [{thickness: 1 um, sketch: [a]}]}}'])).join(), /'a' is an array of solids; a layer sketch takes 2D features/);
});

test('boxes and cylinders: copies in x, y and z', () => {
  const G = made(model(3, [B, A('b', 'n', '[p, 0 um, 1 um]')]));
  assert.equal(G.stack, undefined); assert.deepEqual(G.solids.map((s: any) => s.id), ['a.1', 'a.2', 'a.3']);
  G.solids[2].x.forEach((x: number, i: number) => near(x * 1e6, [3.5, 4.5][i]!)); G.solids[2].z.forEach((x: number, i: number) => near(x * 1e6, [1.5, 2.5][i]!));
  const S = made(model(3, [B, C, A('c', 'n', '["2*p", 0 um, 0 um]'), A('a', '2', '[0 um, "2*p", 0 um]', 'l')])).stack;
  assert.equal(S.entities.domains.length, 7); assert.equal(on(S, 'dom:l').length, 6); assert.deepEqual(on(S, 'dom:l.2').length, 3); assert.equal(on(S, 'dom:a.2').length, 2);
  assert.equal(on(S, 'bnd:l.side').length, 6); assert.equal(on(S, 'bnd:l.2.3.side').length, 1); assert.equal(on(S, 'bnd:l.top').length, 6); assert.equal(on(S, 'bnd:c.top').length, 6);
  const bad = (...f: string[]) => () => made(model(3, f));
  assert.throws(bad(B, A('b', 'n', '[0.5 um, 0 um, 0 um]')), /a: copies a\.1 and a\.2 overlap: make the step of a larger; boxes and cylinders cannot be joined/);
  assert.throws(bad(C, A('c', 'n', '[1.3 um, 1.3 um, 0 um]')), /copies a\.1 and a\.2 overlap/);
  assert.equal(made(model(3, [C, A('c', 'n', '[1.5 um, 1.5 um, 0 um]')])).stack.entities.domains.length, 3);   // the boxes around them overlap, the cylinders do not
  assert.throws(bad(C.replace('axis: z', 'axis: x'), A('c', 'n', '[0 um, 3 um, 0 um]')), /only z-axis cylinders/);
  // what the interface asks
  const F = [{ id: 'r', type: 'rect' }, { id: 'b', type: 'box' }, { id: 'a', type: 'array', settings: { input: 'b' } }, { id: 'l', type: 'array', settings: { input: 'a' } }, { id: 'q', type: 'array', settings: { input: 'r' } }, { id: 'x', type: 'array', settings: {} }, { id: 'y', type: 'array', settings: { input: 'y' } }];
  assert.deepEqual(F.map((f) => stepLength(F, f)), [2, 3, 3, 3, 2, null, null]); assert.deepEqual(F.map((f) => solidType(F, f)), [null, 'box', 'box', 'box', null, null, null]); assert.equal(isSketch(F, F[4]!), true);
  assert.deepEqual(solidShapes(F.slice(1, 4)), [{ type: 'box', many: true }]);
  assert.equal(isStack3D({ dim: 3, features: F.slice(1, 4) }), false); assert.equal(isStack3D({ dim: 3, features: [{ id: 'c', type: 'cylinder' }] as never }), false);
});

test('grating coupler: slab, one groove and an array = the outline of 124 typed points; 60 periods by one value', () => {
  const at = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8'), G = (t: string): Geometry2D => made(t).geometry;
  const text = at('./fixtures/grating-array.yaml'), typed = G(at('../../../sims/si-grating-coupler-2d.yaml')), a = G(text);
  assert.equal(a.vertices.length, typed.vertices.length); assert.equal(a.edges.length, typed.edges.length);
  let far = 0;
  for (let i = 0; i < typed.vertices.length; i += 2) { let d = Infinity; for (let j = 0; j < a.vertices.length; j += 2) d = Math.min(d, Math.hypot(typed.vertices[i]! - a.vertices[j]!, typed.vertices[i + 1]! - a.vertices[j + 1]!)); far = Math.max(far, d); }
  assert.ok(far < 1e-20, `${far} m`);   // measured 2026-12-31: 3.4e-21 m on 24.9 um
  assert.deepEqual(a.entities.domains.map((d) => d.id).sort(), typed.entities.domains.map((d) => d.id).sort());
  for (const d of typed.entities.domains) near(sum(a, d.id) / sum(typed, d.id), 1);
  const etch = 70e-9, w = 315e-9;
  for (const n of [1, 17, 30]) { near(length(a, `bnd:grooves.${n}.left`) / etch, 1, 1e-9); near(length(a, `bnd:grooves.${n}.bottom`) / w, 1, 1e-9); }
  near(length(a, 'bnd:grooves.bottom') / (30 * w), 1, 1e-9);
  const b = G(text.replace('N: {value: 30', 'N: {value: 60')), L = 6e-6 + 60 * 630e-9;
  near(sum(b, 'dom:core') / (L * 220e-9 - 60 * w * etch), 1, 1e-9); near(length(b, 'bnd:grooves.bottom') / (60 * w), 1, 1e-9); near((b.bbox[2] - b.bbox[0]) / L, 1);
});
