// SPDX-License-Identifier: GPL-3.0-or-later
// Versions of the model format (src/format.ts): an older text is brought up to date by splices, its comments stay, and the
// operations for Undo lead through the converted texts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONVERTERS, convertData, convertText, FormatError, formatOf, KNOWN_FORMATS, NEWEST, schemaId, SPEC_VERSION, tooNew, type Rule } from '../src/format.ts';
import { convertLog, createOpLog, replayJSONL } from '../src/oplog.ts';
import { parseYaml } from '../src/yaml.ts';
import type { JsonPatchOp } from '../src/patch.ts';

const OLD = `# made by hand
schema: amp-spec/0   # the format
id: a
title: "A  title"
params:
  w: { value: 2.0e0, unit: mm } # width
mesh:
  mesher: triangles # nothing read it
  size: { hmax: w/4 }
  budget: { maxDof: 5000 }
provenance:
  values:
    mesh.mesher: { basis: user }
    params.w: { basis: user } # own choice
`;

test('the site works with a format that has every converter before it', () => {
  assert.ok(SPEC_VERSION <= NEWEST && NEWEST === CONVERTERS.length);
  assert.ok(KNOWN_FORMATS.includes(schemaId(SPEC_VERSION)));
});

test('0 to 1: entries that nothing read go, with their origin; the rest of the text stays letter by letter', () => {
  const r = convertText(OLD, 1);
  assert.equal(r.from, 0);
  assert.equal(r.text, `# made by hand
schema: amp-spec/1   # the format
id: a
title: "A  title"
params:
  w: { value: 2.0e0, unit: mm } # width
mesh:
  size: { hmax: w/4 }
provenance:
  values:
    params.w: { basis: user } # own choice
`);
  assert.deepEqual(convertData(parseYaml(OLD).data, 1).data, parseYaml(r.text).data);
  assert.equal(convertText(r.text, 1).text, r.text, 'a second time changes nothing');
  // one of two entries of the budget stays
  assert.match(convertText(OLD.replace('maxDof: 5000', 'maxDof: 5000, maxNodes: 9'), 1).text, /budget: \{ maxNodes: 9 \}/);
});

test('a text of the same format, and one that is no model, come back as they are', () => {
  for (const t of [OLD, 'a: 1\n', 'schema: amp-eval/0\n', 'schema: 3\n']) assert.equal(convertText(t, 0).text, t);
  for (const t of ['a: 1\n', 'schema: amp-eval/0\n', 'schema: amp-spec/x\n']) { assert.deepEqual(convertText(t, 1), { text: t, from: null }); assert.equal(formatOf(parseYaml(t).data), null); }
  // the same line inside a text of several lines is no format
  const t = 'description: |\n  schema: amp-spec/1\nschema: amp-spec/0\nid: a\n';
  assert.match(convertText(t, 1).text, /^schema: amp-spec\/1$/m);
  assert.equal(convertText('{"schema": "amp-spec/0", "id": "a"}', 1).text, '{"schema": "amp-spec/1", "id": "a"}');
});

test('a newer format is refused in plain words', () => {
  assert.equal(tooNew(1, 1), '');
  assert.match(tooNew(2, 1), /newer version of the site/);
  assert.throws(() => convertText(OLD.replace('amp-spec/0', 'amp-spec/7'), 1), (e) => e instanceof FormatError && /newer version of the site/.test(e.message));
});

// a chain of three, as later versions will have: a key renamed, then a value moved
const CHAIN: ReadonlyArray<readonly Rule[]> = [
  [{ what: 'x is called len', patch: (d) => ('x' in d ? [{ op: 'move', from: '/x', path: '/len' }] : []) }],
  [],
  [{ what: 'len doubles', patch: (d) => ('len' in d ? [{ op: 'replace', path: '/len', value: Number(d.len) * 2 }] : []) }],
];
const replaceAll = (a: unknown, b: unknown): JsonPatchOp[] => Object.entries(b as object).filter(([k, v]) => JSON.stringify((a as Record<string, unknown>)[k]) !== JSON.stringify(v)).map(([k, value]) => ({ op: k in (a as object) ? 'replace' : 'add', path: `/${k}`, value }));

test('versions follow one another, each rule on what the one before left', () => {
  assert.equal(convertText('schema: amp-spec/0\nx: 2 # two\nz: 1\n', 3, CHAIN).text, 'schema: amp-spec/3\nlen: 4 # two\nz: 1\n');
  assert.equal(convertText('schema: amp-spec/2\nlen: 2\n', 3, CHAIN).text, 'schema: amp-spec/3\nlen: 4\n');
});

test('operations for Undo go along: edit, undo, redo and revert lead to the same places in the new format', async () => {
  const log = await createOpLog('schema: amp-spec/0\nx: 2 # two\nz: 1\n'), u = { actor: 'user' as const }, up = (t: string) => convertText(t, 3, CHAIN).text;
  await log.apply([{ op: 'replace', path: '/x', value: 3 }], { ...u, reason: 'three' });
  await log.apply([{ op: 'replace', path: '/z', value: 5 }], u);
  await log.undo(u); await log.redo(u);
  await log.apply([{ op: 'add', path: '/w', value: 1 }], u);
  await log.revert(1, u);
  await log.undo(u);
  const now = await convertLog(log.toJSONL(), up, replaceAll);
  assert.equal(now.text, 'schema: amp-spec/3\nlen: 6 # two\nz: 5\nw: 1\n');
  assert.deepEqual(now.ops.map((o) => [o.kind, o.target, o.reason]), log.ops.map((o) => [o.kind, o.target, o.reason]));
  assert.ok((await replayJSONL(now.toJSONL())).ok);
  assert.equal(now.canRedo, true);
  while (now.canUndo) await now.undo(u);
  assert.equal(now.text, up('schema: amp-spec/0\nx: 2 # two\nz: 1\n'));
});

test('a log of a version that said something else about a step keeps its operations', async () => {
  const u = { actor: 'user' as const }, log = await createOpLog('schema: amp-spec/0\nx: 2\n', { validate: () => ({ ok: false, errors: ['x: said then'] }) }), now = { validate: () => ({ ok: true, errors: [] }) };
  await log.apply([{ op: 'replace', path: '/x', value: 3 }], u);
  assert.equal((await replayJSONL(log.toJSONL(), now)).ok, false);
  const again = await convertLog(log.toJSONL(), (t) => t, replaceAll, now);
  assert.deepEqual([again.text, again.ops.length, again.canUndo], [log.text, 1, true]);
  assert.ok((await replayJSONL(again.toJSONL(), now)).ok);
});

test('a damaged log is refused, it does not make another model', async () => {
  const log = await createOpLog('schema: amp-spec/0\nx: 2\n');
  await log.apply([{ op: 'replace', path: '/x', value: 3 }], { actor: 'user' });
  await assert.rejects(convertLog(log.toJSONL().replace('"ins":"3"', '"ins":"4"'), (t) => t, replaceAll), /hash mismatch/);
});
