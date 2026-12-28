// SPDX-License-Identifier: GPL-3.0-or-later
// Saved views (CONTRACTS C12): schema and checks, the operation round trip, and that a view changes no result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSpec } from '../src/validate.ts';
import { wave1Registry } from '../src/provisional/wave1.ts';
import { createOpLog } from '../src/oplog.ts';
import { parseStrict } from '../src/yaml-edit.mjs';
import { resultNodeHash } from '../src/results.ts';
import { checkView, elementCondition, parseMeet, viewLevel } from '../src/view.ts';
import { units } from '../src/units.ts';
import { readHero } from './heroes.ts';

const reg = wave1Registry();
type O = Record<string, any>;
const box = (views: O) => ({ ...(parseStrict(readHero('box-acoustics')).toJS() as O), views });
const codes = (d: unknown) => validateSpec(d, reg).issues.filter((i) => i.severity !== 'notice').map((i) => `${i.code} ${i.dotted}`);

test('a full view validates; every wrong part is named', () => {
  const ok = { camera: { from: [1, -1, 0.5], at: [0.5, 0.5, 0.5], zoom: 1.4, projection: 'parallel' }, base: 'none', show: ['bnd:room.xmin', 'edg bnd:room.xmin ^ bnd:room.zmin'], rest: 'outline', highlight: ['pnt bnd:room.xmax ^ bnd:room.ymax ^ bnd:room.zmax'], highlightColor: '#3987e5', elements: { where: 'fx < 0.5 || z > 1[mm]', of: ['dom:room'] }, color: 'plain', grid: true, axes: false };
  assert.deepEqual(codes(box({ geometry: ok, mesh: ok })), []);
  // an edit may remove what a picture names: said, but the model stays valid
  assert.deepEqual(validateSpec(box({ geometry: { hide: ['bnd:attic.xmin'] } }), reg).issues.filter((i) => i.path[0] === 'views').map((i) => [i.code, i.severity]), [['unknown_feature', 'notice']]);
  assert.deepEqual(codes(box({ geometry: { hide: ['dom:room'], show: ['dom:room'] } })), ['view_conflict views.geometry.show.0']);
  assert.deepEqual(codes(box({ mesh: { elements: { where: 'x < 3' } } })), ['expression views.mesh.elements.where']);
  assert.deepEqual(codes(box({ mesh: { elements: { where: 'x' } } })), ['expression views.mesh.elements.where']);
  assert.deepEqual(codes(box({ mesh: { camera: { at: [0.5, 0.5] } } })), ['space_dim views.mesh.camera.at']);
  assert.equal(codes(box({ mesh: { hide: ['room.xmin'] } })).length, 1);
  assert.equal(codes(box({ mesh: { colour: 'plain' } })).length, 1, 'unknown key');
});

test('a 3D plot of a revolved section takes a 3D camera, a 2D plot of it does not', () => {
  const v = { camera: { from: [1, -1, 0.3] as [number, number, number], at: [0.5, 0.5, 0.5] } }, o = { dim: 2, features: new Set<string>(), scope: new Map() };
  assert.deepEqual(checkView(v, { ...o, drawn: 3 }), []);
  assert.deepEqual(checkView(v, o).map((x) => x.path.join('.')), ['camera.at', 'camera.from']);
});

test('names of edges and points', () => {
  assert.deepEqual(parseMeet('edg bnd:a.top#1 ^ bnd:b.L1 ~2'), { kind: 'edg', faces: ['bnd:a.top#1', 'bnd:b.L1'], piece: 2 });
  assert.equal(viewLevel('pnt bnd:a ^ bnd:b'), 'pnt');
  assert.equal(viewLevel('dom:a'), 'dom');
  for (const bad of ['edg dom:a ^ bnd:b', 'edg ', 'bnd:a ^ bnd:b', 'edg bnd:a ^']) assert.equal(viewLevel(bad), null, bad);
});

test('condition on element centres: lengths, fractions of the box, params', () => {
  const scope = new Map([['w', { si: 0.002, dim: units.parseUnit('m').dim }]]);
  const P = Float64Array.of(0.001, 0, 0, 0.003, 0, 0, 0.004, 1, 0);
  assert.deepEqual([...elementCondition('x < w', scope)(P, [0, 0, 0], [0.004, 1, 1])], [1, 0, 0]);
  assert.deepEqual([...elementCondition('fx > 0.5 && !(fy > 0.5)', scope)(P, [0, 0, 0], [0.004, 1, 1])], [0, 1, 0]);
  assert.deepEqual([...elementCondition('1 < 2', scope)(P, [0, 0, 0], [1, 1, 1])], [1, 1, 1]);
  assert.throws(() => elementCondition('q < 1', scope));
  assert.throws(() => elementCondition('z < w', scope, 2));
});

test('a view is one operation, undone exactly, and leaves meshes, solutions and values alone', async () => {
  const text = readHero('box-acoustics'), log = await createOpLog(text, { registry: reg } as never);
  const op = await log.apply([{ op: 'add', path: '/views', value: { geometry: { hide: ['bnd:room.xmin'], rest: 'outline' } } }], { actor: 'user' });
  assert.deepEqual(op!.invalidates, ['plots']);
  await log.undo({ actor: 'user' });
  assert.equal(log.text, text);
  const d = parseStrict(readHero('kirsch-plate')).toJS() as O, i = d.results.plots.findIndex((p: O) => p.type === 'plot2d'), id = d.results.plots[i].id;
  const before = await resultNodeHash(d, id);
  d.results.plots[i].view = { hide: ['bnd:hole.edge'] };
  assert.deepEqual(codes(d), []);
  assert.equal(await resultNodeHash(d, id), before);
});
