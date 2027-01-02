// SPDX-License-Identifier: GPL-3.0-or-later
// The fixed set of old model files (old-files/README.md): none is changed or missing, and every one opens in this
// version: it is read, passes the check of the format with the full registry and the library of materials, and gives no
// fault. Each is brought to the format of the site and to the newest one that has a converter. Links and browser records of old releases: apps/web/test/old-links.test.ts. Solved again:
// apps/web/test/old-files-solve.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseSpecText, formatIssues } from '../src/yaml.ts';
import { convertText, NEWEST, SPEC_VERSION } from '../src/format.ts';
import type { MaterialIndex } from '../src/validate.ts';
import type { Registry } from '../src/registry.ts';
import { HERE, listed, present } from './old-files/set.ts';

const files = listed(), models = files.filter((f) => f.path.endsWith('.yaml'));

test('no file of the set is changed, missing or outside the list', () => {
  const at = new Set(present()), bad: string[] = [];
  for (const f of files) {
    if (!at.has(f.path)) bad.push(`${f.path}: missing`);
    else if (createHash('sha256').update(readFileSync(new URL(f.path, HERE))).digest('hex') !== f.sha256) bad.push(`${f.path}: changed`);
  }
  for (const p of at) if (!files.some((f) => f.path === p)) bad.push(`${p}: not in checksums.txt`);
  assert.equal(new Set(files.map((f) => f.path)).size, files.length, 'a file is listed twice');
  assert.deepEqual(bad, [], `${bad.join('\n')}\nFiles of this set are never edited, renamed or removed: see old-files/README.md`);
});

// @amp/physics and @amp/materials depend on @amp/spec, so they are loaded by path, as in sims-live.test.ts
type Library = MaterialIndex & object;
const { physicsRegistry, studyReadiness } = await import(new URL('../../physics/src/index.ts', import.meta.url).href) as { physicsRegistry(): Registry; studyReadiness(spec: unknown, study: string, o: { library: Library }): { ready: boolean; reasons: string[] } };
const { defaultLibrary } = await import(new URL('../../materials/src/node.ts', import.meta.url).href) as { defaultLibrary(): Library };
const reg = physicsRegistry(), library = defaultLibrary();

// a few files per test: opening stays so short that the list of slow tests never takes it out of the quick run
const PART = 12, open = (path: string, to = NEWEST): ReturnType<typeof parseSpecText> => parseSpecText(convertText(readFileSync(new URL(path, HERE), 'utf8'), to).text, reg, { materials: library });
const FORMATS = [...new Set([SPEC_VERSION, NEWEST])];
for (let i = 0; i < models.length; i += PART) {
  const mine = models.slice(i, i + PART), name = `${mine[0]!.path} to ${mine.at(-1)!.path}`;
  test(`${name}: every file opens without a fault`, () => {
    const bad: string[] = [];
    for (const f of mine) for (const to of FORMATS) { const r = open(f.path, to), faults = r.issues.filter((x) => x.severity !== 'notice'); if (faults.length || !r.ok || !r.spec) bad.push(`${f.path} in format ${to}:\n${formatIssues(faults)}`); }
    assert.deepEqual(bad, [], bad.join('\n'));
  });
  test(`${name}: every study can start`, () => {
    const bad: string[] = [];
    for (const f of mine) { const spec = open(f.path).spec; for (const s of spec?.studies ?? []) { const q = studyReadiness(spec, s.id, { library }); if (!q.ready) bad.push(`${f.path}, study ${s.id}: ${q.reasons.join('; ')}`); } }
    assert.deepEqual(bad, [], bad.join('\n'));
  });
}
