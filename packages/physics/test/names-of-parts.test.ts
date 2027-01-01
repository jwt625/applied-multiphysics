// SPDX-License-Identifier: GPL-3.0-or-later
// The checks before a solve compare the parts of the model, not the names: a body picked under its own name in one list
// and under the name of its layer in another is the same body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, studyReadiness } from '../src/index.ts';
import { covered, share, tableOf } from '../src/common/parts.ts';

type Any = any;
const load = (id: string): Any => structuredClone(parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), physicsRegistry()).data);
const reasons = (d: Any, study: string): string[] => studyReadiness(d, study).reasons;
/** the names of the drawn bodies that lie in these layers of the stack */
const inLayers = (d: Any, layers: string[]): string[] => tableOf(d)!.domains.map((e) => e.id).filter((x) => layers.some((l) => x.endsWith(`.${l}`)));

test('heat of a stack: materials picked body by body, heat capacity and conductivity by layer', () => {
  const d = load('tes-chip-pulses');
  assert.deepEqual(reasons(d, 'pulse'), []);
  const gold = d.materials.find((m: Any) => m.id === 'gold');
  gold.select = inLayers(d, ['joint', 'ribbon', 'body']);
  assert.ok(gold.select.length > 5 && !gold.select.includes('dom:dev.ribbon'));
  delete gold.override.k;
  assert.deepEqual(reasons(d, 'pulse'), []);
  // one body without a heat capacity is still said
  const hc = d.physics[0].settings.heatCapacity;
  d.physics[0].settings.heatCapacity = hc.filter((e: Any) => !e.select.includes('dom:dev.ribbon'));
  assert.ok(reasons(d, 'pulse').some((r) => /materials\.gold has no cp/.test(r)), String(reasons(d, 'pulse')));
  d.physics[0].settings.conductivity = d.physics[0].settings.conductivity.filter((e: Any) => !e.select.includes('dom:dev.ribbon'));
  assert.ok(reasons(d, 'steady').some((r) => /materials\.gold has no k/.test(r)));
});

test('a material is asked for its values when it shares a part with the physics under another name', () => {
  const d = load('tes-chip-pulses');
  d.physics[0].select = tableOf(d)!.domains.map((e) => e.id);
  d.physics[0].settings.conductivity = d.physics[0].settings.conductivity.filter((e: Any) => !e.select.includes('dom:dev.film'));
  delete d.materials.find((m: Any) => m.id === 'gold_film').override.k;
  assert.ok(reasons(d, 'steady').some((r) => /materials\.gold_film has no k/.test(r)), String(reasons(d, 'steady')));
});

test('parts of a model: names of layers and bodies, and a geometry that cannot be built', () => {
  const d = load('tes-chip-pulses');
  assert.ok(share(d, ['dom:dev.ribbon'], ['dom:rib.ribbon']) && !share(d, ['dom:dev.ribbon'], ['dom:dev.body']));
  assert.ok(covered(d, ['dom:rib.ribbon'], ['dom:dev.ribbon'], ['dom:dev']) && !covered(d, ['dom:dev.ribbon'], ['dom:rib.ribbon'], ['dom:dev']));
  // what the physics does not solve needs nothing
  assert.ok(covered(d, ['dom:dev.ribbon', 'dom:dev.body'], ['dom:dev.ribbon'], ['dom:dev.ribbon']));
  const broken = { ...d, geometry: { dim: 3, features: [{ id: 'dev', type: 'extrude', settings: {} }] } };
  assert.equal(tableOf(broken), null);
  assert.ok(share(broken, ['dom:a'], ['dom:a#1']) && !share(broken, ['dom:a'], ['dom:b']) && covered(broken, ['dom:a'], ['dom:a'], ['dom:a']) && !covered(broken, ['dom:a'], ['dom:b'], ['dom:a']));
});

test('modes: a name that stands for several bodies, each with a material of its own', () => {
  const model = (materials: Any[]): Any => ({
    schema: 'amp-spec/0', id: 'm', title: 'm',
    geometry: { dim: 2, features: [{ id: 'bar', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['0 m', '0 m'] } }, { id: 'row', type: 'array', settings: { input: 'bar', count: 2, step: ['3 um', '0 m'] } }] },
    materials, physics: [{ id: 'ewg', type: 'em-modes', select: ['dom:row'] }],
    studies: [{ id: 's', type: 'mode', physics: ['ewg'], settings: { wavelength: '1.55 um', nModes: 1 } }], mesh: { size: { hmax: '0.5 um' } },
  });
  const copies = tableOf(model([]))!.domains.map((e) => e.id);
  assert.equal(copies.length, 2);
  const [a, b] = copies as [string, string], good = { id: 'a', override: { n: 2 }, select: [a] };
  assert.deepEqual(reasons(model([good, { id: 'b', override: { n: 3 }, select: [b] }]), 's'), []);
  assert.ok(reasons(model([good, { id: 'b', override: {}, select: [b] }]), 's').some((r) => /material 'b': no n or eps_r/.test(r)));
  assert.ok(reasons(model([good]), 's').some((r) => r.includes(`domain ${b}: no material`)));
  assert.ok(reasons(model([]), 's').some((r) => /domain dom:row: no material/.test(r)));
});
