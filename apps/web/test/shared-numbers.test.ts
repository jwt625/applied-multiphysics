// SPDX-License-Identifier: GPL-3.0-or-later
// Guard against the V8 fault described in @amp/spec/fresh: records built behind a loop may share their numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, literals, scan, shipped } from '../../../tools/shared-numbers.ts';
import { count, lost, marked } from '../scripts/fresh-check.ts';
import open from '../../../tools/shared-numbers-open.json' with { type: 'json' };

const one = (body: string) => { const p = join(ROOT, 'packages/core/src/_text.ts'); return scan([p], { [p]: `const FRESH = Object.freeze({});\nexport function f(w: Float64Array, g: (x: unknown) => void) { let s = 0, n = 3; ${body} }` }).map((h) => h.numbers.join(',')); };
const LOOP = 'for (const x of w) s += x;';

test('the search finds the forms that gave wrong numbers and leaves out those that did not', () => {
  assert.deepEqual(one(`${LOOP} return { s, w };`), ['s']);
  assert.deepEqual(one(`${LOOP} const r = { w, in: { s } }; return r;`), ['in.s']);
  assert.deepEqual(one(`while (n--) s++; g([{ s }]);`), ['s']);
  assert.deepEqual(one(`${LOOP} return { ...FRESH, w, in: { s } };`), ['s'], 'a nested record needs its own spread');
  for (const ok of [`${LOOP} return { ...FRESH, s, w };`, 'const r = { s }; for (const x of w) r.s += x; return r;', `${LOOP} return w.map((x) => ({ x }));`, 'for (const x of w) g({ x });', `${LOOP} return { w, zero: 0 };`]) assert.deepEqual(one(ok), [], ok);
});

test('no new record without ...FRESH in the files that were repaired', () => {
  const files = shipped().filter((p) => /\bFRESH\b/.test(readFileSync(p, 'utf8'))), known = open.places as Record<string, string[]>;
  assert.ok(files.length > 30);
  const tally = (a: string[]) => { const m = new Map<string, number>(); for (const x of a) m.set(x, (m.get(x) ?? 0) + 1); return m; };
  const now = new Map<string, string[]>(); for (const h of scan(files)) now.set(h.file, [...(now.get(h.file) ?? []), h.numbers.join(', ')]);
  const fresh: string[] = [];
  for (const [f, a] of now) { const k = tally((known[f] ?? []).map((x) => x.split(' | ')[0]!)); for (const [x, n] of tally(a)) if (n > (k.get(x) ?? 0)) fresh.push(`${f}: { ${x} }`); }
  assert.deepEqual(fresh, [], 'start these records with ...FRESH from @amp/spec/fresh, or, when they hold integers only or are read before the function runs again, add them to tools/shared-numbers-open.json');
});

test('the build check counts per file', () => {
  const kinds = new Set(marked().map((p) => p.keys)), K = 'x0,x1,y0,y1', n = (s: string) => count(s, kinds);
  assert.ok(marked().some((p) => p.where.includes('wave2d/pml.ts') && p.keys === K));
  const box = 'function f(){return{...FRESH,x0:a,x1:b,y0:c,y1:d}}', plain = 'function g(){return{x0:a,x1:b,y0:c,y1:d}}', min = 'function f(){return{...e,x0:a,x1:b,y0:c,y1:d}}';
  assert.deepEqual(lost(n(box), n(min)), []);
  assert.deepEqual(lost(n(box), n(plain)), [`1 x { ${K} }`], 'one file alone, whatever the others hold');
  assert.deepEqual(lost(n(box + box), n(min + plain)), [`1 x { ${K} }`], 'one of two copies');
  assert.deepEqual(lost(n(box + plain), n(min + plain)), [], 'a plain record of the sources stays allowed');
  assert.deepEqual(lost(n(plain), n(plain)), [], 'protected record not in the file, plain one with the same keys is');
  assert.deepEqual(lost(n(box), n('')), [], 'removed as unused');
  assert.deepEqual(lost(n(`x={'x0':a,x1:b,y0:c,y1:d}`), n(plain)), [], 'quoted keys');
  assert.equal(literals('a.js', 'x={...e,a:1,...b,c:2}')[0]!.keys, 'a');
});
