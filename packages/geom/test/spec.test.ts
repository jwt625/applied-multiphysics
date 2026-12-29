// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, parseSpecText, resolveParams } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { registerGeomFeatures, makeResolver, geometryFromSpec, GEOM_FEATURES } from '../src/spec.ts';

test('registrations supersede the provisional seed and every sims/*.yaml validates', () => {
  const reg = registerGeomFeatures(wave1Registry());
  for (const r of GEOM_FEATURES) {
    const got = reg.get('feature', r.type)!;
    assert.equal(got.owner, '@amp/geom');
    assert.ok(!got.provisional);
  }
  for (const f of ['kirsch-plate', 'heat-plate-fin', 'helmholtz-coil', 'si-rib-waveguide', 'cylinder-cavity', 'box-acoustics']) {
    const text = readFileSync(new URL(`../../../sims/${f}.yaml`, import.meta.url), 'utf8');
    // the provisional physics types do not know every setting of the real ones; those are checked with the full registry
    // in apps/web/test/play-setup.test.ts
    assert.deepEqual(parseSpecText(text, reg).issues.filter((i) => !(i.path[0] === 'physics' && i.code === 'unknown_key')).map((i) => i.message), [], f);
  }
});

test('geometryFromSpec: kirsch-plate gives the ids the spec selects', () => {
  const text = readFileSync(new URL('../../../sims/kirsch-plate.yaml', import.meta.url), 'utf8');
  const data = parseYaml(text).data as { params: unknown; geometry: { dim: number; features: Array<{ id: string; type: string }> } };
  const G = geometryFromSpec(data.geometry, makeResolver(resolveParams(data.params).scope));
  assert.equal(G.dim, 2);
  if (G.dim !== 2) return;
  assert.deepEqual(G.geometry.entities.domains.map((d) => d.id), ['dom:plate']);
  assert.deepEqual(G.geometry.entities.boundaries.map((d) => d.id).sort(), ['bnd:hole.edge', 'bnd:quarter.bottom', 'bnd:quarter.left', 'bnd:quarter.right', 'bnd:quarter.top']);
  assert.deepEqual(G.geometry.bbox.map((v) => Math.round(v * 1e9) / 1e9), [0, 0, 0.1, 0.1]);
});

test('3D primitives: box and cylinder resolve to SI', () => {
  const R = makeResolver(new Map());
  const G = geometryFromSpec({ dim: 3, features: [{ id: 'room', type: 'box', settings: { size: ['1 m', '0.8 m', '0.6 m'], center: ['0.5 m', '0.4 m', '0.3 m'] } }] }, R);
  assert.deepEqual(G, { dim: 3, solids: [{ type: 'box', id: 'room', x: [0, 1], y: [0, 0.8], z: [0, 0.6] }] });
});

test('a sketch part used up by a difference of the same layer gets a hint, with keepTools none', () => {
  const issues = (keep: string) => parseSpecText(`schema: amp-spec/0
id: hint
title: hint
geometry:
  dim: 3
  features:
    - {id: box, type: rect, settings: {center: [0 mm, 0 mm], size: [4 mm, 4 mm]}}
    - {id: post, type: circle, settings: {center: [0 mm, 0 mm], radius: 1 mm}}
    - {id: rest, type: difference, settings: {base: box, tools: [post]${keep}}}
    - {id: st, type: extrude, settings: {layers: [{id: a, thickness: 1 mm, sketch: [post, rest]}]}}
materials: []
physics: []
studies: []
`, registerGeomFeatures(wave1Registry())).issues.filter((i) => i.code === 'consumed_feature');
  const [h] = issues(''); assert.equal(h?.severity, 'notice'); assert.match(h!.message, /^'post' is used up by the difference 'rest' and is no part of layer 'a'; set keepTools: true in 'rest'/);
  assert.equal(issues(', keepTools: true').length, 0);
});

test('cells through a layer: a parameter or a formula with a whole result, else a plain refusal', () => {
  const reg = registerGeomFeatures(wave1Registry());
  const text = (nz: string, n = '3') => `schema: amp-spec/0
id: a
title: a
params:
  n: {value: ${n}, unit: "1"}
  th: {value: 0.3, unit: um}
geometry:
  dim: 3
  features:
    - {id: r, type: rect, settings: {size: [1 um, 1 um], center: ["0 um - th/2", 0 um]}}
    - {id: s, type: extrude, settings: {layers: [{id: l, thickness: th, nz: ${nz}, sketch: [r]}]}}
`;
  const cells = (nz: string, n?: string) => { const { data } = parseYaml(text(nz, n)) as { data: any }; return (geometryFromSpec(data.geometry, makeResolver(resolveParams(data.params).scope)) as any).stack.layers[0].nz; };
  const issues = (nz: string, n?: string) => parseSpecText(text(nz, n), reg).issues.filter((i) => i.path[0] === 'geometry').map((i) => i.message);
  for (const [nz, want] of [['4', 4], ['n', 3], ['"2*n"', 6], ['"th/0.1[um]"', 3], ['"th/0.1 um"', 3]] as Array<[string, number]>) { assert.deepEqual(issues(nz), [], nz); assert.equal(cells(nz), want, nz); }
  assert.match(issues('n', '2.5').join(), /must be a whole number \(got 2\.5/);
  assert.match(issues('"n - 3"').join(), /must be >= 1/);
  assert.match(issues('th').join(), /expected a quantity in 1, got m/);
});
