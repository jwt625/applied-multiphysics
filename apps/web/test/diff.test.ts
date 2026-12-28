// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPatch, createOpLog, parseSpecText } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { changedFields, diffPatch, jsonEq, encodeShare, decodeShare, setOp } from '../src/lib/state/diff.ts';

const text = readFileSync(new URL('../../../sims/kirsch-plate.yaml', import.meta.url), 'utf8');

test('diffPatch reproduces the target and round-trips through the op log and the share code', async () => {
  const reg = wave1Registry();
  const log0 = await createOpLog(text);
  const a = log0.data as any;
  const b = structuredClone(a);
  b.params.D.value = 7;
  b.mesh.refine[0].h = 'D/30';
  b.results.plots.push({ id: 'syy', type: 'plot2d', data: 'sol_std1', items: [{ id: 'syy_surf', type: 'surface', expr: 'solid.syy', unit: 'MPa' }] });
  delete b.description;
  const p = diffPatch(a, b);
  assert.equal(p.length, 4);
  const p2 = decodeShare(encodeShare(p));
  assert.deepEqual(p2, p);
  const log = await createOpLog(text, { registry: reg });
  await log.apply(p2, { actor: 'user' });
  assert.ok(jsonEq(log.data, b));
  assert.ok(parseSpecText(log.text, reg).ok);
  assert.ok(log.text.includes('# Plate with a hole'), 'comments kept by the splice');
  await log.undo({ actor: 'user' });
  assert.equal(log.text, text);
  assert.deepEqual(setOp(a, '/params/D/value', 10), []);
  assert.equal(setOp(a, '/params/D/value', 4)[0]!.op, 'replace');
  assert.deepEqual(setOp({ m: [{ id: 'x' }] }, '/m/0/override/C/components/C11', 1), [{ op: 'add', path: '/m/0/override', value: { C: { components: { C11: 1 } } } }]);
  void applyPatch;
});

test('changedFields: a list that got longer or shorter is a change of the whole list, not an error', () => {
  const a = [{ id: 'x', k: 1 }], b = [{ id: 'x', k: 1 }, { id: 'y', k: 2 }];
  assert.deepEqual(changedFields('/materials', a, b), ['/materials']);
  assert.deepEqual(changedFields('/materials', b, a), ['/materials']);
  assert.deepEqual(changedFields('/materials', a, [{ id: 'x', k: 3 }]), ['/materials/0/k']);
  assert.deepEqual(changedFields('/materials/0', { id: 'x', s: { u: 1, v: 2 } }, { id: 'x' }), ['/materials/0/s/u', '/materials/0/s/v']);
  assert.deepEqual(changedFields('/materials', a, a), []);
});

test('fields that changed: also when a list of the tree got longer or shorter, as after Undo of a deletion', async () => {
  const a = parseSpecText(text, wave1Registry()).data as { results: Record<string, unknown[]> };
  for (const sec of ['datasets', 'evaluations', 'tables', 'plots']) {
    const was = a.results[sec] ?? [], now = was.slice(0, -1), at = `/results/${sec}`;
    if (was.length) { assert.deepEqual(changedFields(at, was, now), [at]); assert.deepEqual(changedFields(at, now, was), [at]); }
  }
  const { plots, ...rest } = a.results;
  assert.ok(plots && changedFields('/results', a.results, rest).every((p) => p === '/results/plots'));
  assert.deepEqual(changedFields('/physics/0', { id: 'x', s: { a: 1, 'b/c': 2 } }, { id: 'x' }), ['/physics/0/s/a', '/physics/0/s/b~1c']);
  assert.deepEqual(changedFields('/p/0/v', 1, 2), ['/p/0/v']); assert.deepEqual(changedFields('/p', [1, 2], [1, 3]), ['/p/1']);
});
