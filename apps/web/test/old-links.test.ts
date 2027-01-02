// SPDX-License-Identifier: GPL-3.0-or-later
// Links and browser records made by the code of old releases (packages/spec/test/old-files/stored/, its README.md)
// open in this version: the same model text, the edits at the entries they were made on, Undo still there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { applyPatch, convertData, convertLog, convertText, formatOf, NEWEST, parseSpecText, parseYaml, replayJSONL, resolveDotted, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { decodeView } from '../src/lib/gfx/view-link.ts';
import { decodeText, notAModel } from '../src/lib/own/files.ts';
import { diffPatch, getAt } from '../src/lib/state/diff.ts';
import { readLink, type History } from '../src/lib/state/link.ts';
import HISTORY from '../src/lib/state/link-history.json' with { type: 'json' };
import { OwnModels, type Store } from '../src/lib/state/own-models.ts';

interface Stored {
  release: string;
  over: Array<{ model: string; edit: string; code: string; sets: Array<{ at: string; value: unknown }> }>;
  views: Array<{ code: string; view: unknown }>;
  carried: Array<{ title: string; code: string; text: string }>;
  records: Array<{ key: string; raw: string; title: string; operations: number; before: string; text: string }>;
}
const DIR = new URL('../../../packages/spec/test/old-files/stored/', import.meta.url), reg = physicsRegistry();
const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const faults = (text: string): string => parseSpecText(convertText(text, NEWEST).text, reg).issues.filter((i) => i.severity !== 'notice').map((i) => `${i.dotted}: ${i.message}`).join('; ');

/**
 * A link of these releases holds its edits by the number of the entry and does not say on which version of the example
 * it was made. For these, the number stands for another entry in other versions: none of their edits is made and the page
 * says so. Every other link puts its edits at the entries they were made on.
 */
const SAID: Record<string, string[]> = {
  'v0.2.0': ['heat-plate-fin: a condition', 'acoustic-duct: a plot'],
  'v0.2.10': ['heat-plate-fin: a condition', 'acoustic-duct: a plot'],
  'v0.3.0': ['acoustic-duct: a plot'],
  'v0.3.21': ['acoustic-duct: a plot'],
};

for (const f of readdirSync(DIR).sort()) {
  const s = JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) as Stored;
  test(`${s.release}: links over library models`, async () => {
    const astray: string[] = [], said: string[] = [];
    for (const l of s.over) {
      const name = `${s.release} ${l.model}: ${l.edit}`;
      const file = parseYaml(readFileSync(new URL(`../../../sims/${l.model}.yaml`, import.meta.url), 'utf8')).data;
      const today = convertData(file).data, r = await readLink(l.code, { data: today, base: async (n) => (formatOf(file) === n ? file : null), history: async () => (HISTORY as unknown as Record<string, History>)[l.model]!, faults: (d) => validateSpec(d, reg).issues.filter((i) => i.severity !== 'notice').length });
      if ('no' in r) { assert.equal(r.no, 'unclear', name); said.push(`${l.model}: ${l.edit}`); continue; }
      try {
        const now = applyPatch(today, r.patch).doc;
        for (const x of l.sets) { const at = resolveDotted(now, x.at); assert.ok(at, `${x.at} is not there`); assert.deepEqual(getAt(now, at.map((k) => `/${k}`).join('')), x.value, x.at); }
        assert.equal(faults(JSON.stringify(now)), '');
      } catch (e) { astray.push(`${name}: ${(e as Error).message.split('\n')[0]}`); }
    }
    assert.deepEqual(astray, []);
    assert.deepEqual(said, SAID[s.release] ?? []);
  });
  test(`${s.release}: what a link says about the picture`, () => { for (const v of s.views) assert.deepEqual(decodeView(v.code), v.view); });
  if (s.carried.length) test(`${s.release}: links that carry a model`, () => {
    for (const l of s.carried) { const text = decodeText(l.code); assert.equal(notAModel(text), '', l.title); assert.equal(sha(text), l.text, l.title); assert.equal(faults(text), '', l.title); }
  });
  if (s.records.length) test(`${s.release}: models kept in the browser, with Undo`, async () => {
    const map = new Map(s.records.map((r) => [r.key, r.raw])), store: Store = { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
    const own = new OwnModels(store, { tab: 'B', site: 'N/A', now: () => '2027-01-01T00:00:00Z', newId: () => 'new' }), list = own.list();
    assert.deepEqual(list.bad, []);
    assert.deepEqual(list.models.map((m) => m.title).sort(), s.records.map((r) => r.title).sort());
    for (const r of s.records) {
      const o = own.open(r.key.slice('amp-own:'.length));
      assert.ok(o.state === 'ok', r.title);
      assert.equal(sha(o.record.text), r.text, r.title);
      assert.equal(faults(o.record.text), '', r.title);
      const back = await replayJSONL(o.record.log!, { registry: reg });
      assert.ok(back.ok && back.log, `${r.title}: ${back.errors.join('; ')}`);
      assert.deepEqual([back.log.text, back.log.ops.length], [o.record.text, r.operations], r.title);
      // brought to the newest format, with the same operations
      const to = (t: string): string => convertText(t, NEWEST).text, up = await convertLog(o.record.log!, to, diffPatch, { registry: reg });
      assert.deepEqual([up.text, up.ops.length, up.canRedo], [to(o.record.text), r.operations, back.log.canRedo], r.title);
      assert.ok((await replayJSONL(up.toJSONL(), { registry: reg })).ok, `${r.title}: the converted log holds`);
      while (up.canUndo) await up.undo({ actor: 'user' });
      assert.equal(up.text, to(up.genesis.text!), `${r.title}: back to the start in the newest format`);
      while (back.log.canUndo) await back.log.undo({ actor: 'user' });
      assert.equal(sha(back.log.text), r.before, `${r.title}: back to the start`);
    }
  });
}
