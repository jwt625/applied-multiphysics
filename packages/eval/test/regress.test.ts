// SPDX-License-Identifier: GPL-3.0-or-later
// Regression set of finished paper reproductions: comparison rules, scheduling, altered inputs. Nothing is solved here.

import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { diffFlat, flatten, relDiff, SNAPSHOT, type Manifest } from '../src/regress/common.ts';
import { loadManifest, regress, schedule, type Report } from '../src/regress/run.ts';
import { altered } from '../src/regress/snapshot.ts';

test('relative difference: scale of small values, missing and infinite values', () => {
  assert.equal(relDiff(2, 2), 0);
  assert.ok(Math.abs(relDiff(1.001, 1) - 1e-3) < 1e-12);
  assert.ok(Math.abs(relDiff(2e-9, 1e-9, 1e-3) - 1e-6) < 1e-15, 'a value near zero counts on the scale of its limit');
  assert.equal(relDiff(NaN, 1), Infinity);
});

test('result files: changed, missing and text entries are found; run facts are not compared', () => {
  const old = flatten({ run_at: 'a', engine_notes: ['x'], rows: [{ id: 'a', f_GHz: 2, status: 'pass' }, { id: 'b', f_GHz: 3 }] });
  const d = diffFlat(flatten({ run_at: 'b', engine_notes: [], rows: [{ id: 'a', f_GHz: 2.002, status: 'miss' }, { id: 'b' }] }), old);
  assert.ok(Math.abs(d.max - 1e-3) < 1e-12); assert.equal(d.where, 'rows[0].f_GHz');
  assert.deepEqual(d.absent, ['rows[1].f_GHz']); assert.deepEqual(d.texts, [{ at: 'rows[0].status', before: 'pass', now: 'miss' }]);
});

test('scheduling: limits of memory and number hold, an oversized task runs alone, a failure stops nothing', async () => {
  let mem = 0, n = 0, maxMem = 0, maxN = 0;
  const task = (id: string, mb: number, seconds: number, bad = false) => ({ id, mb, seconds, go: async (): Promise<Report> => {
    if (mb > 1000) assert.equal(n, 0);
    mem += mb; n++; maxMem = Math.max(maxMem, mb > 1000 ? 0 : mem); maxN = Math.max(maxN, n);
    await new Promise((r) => { setTimeout(r, 5); }); mem -= mb; n--;
    if (bad) throw new Error('broken');
    return { id, status: 'same' } as Report;
  } });
  const r = await schedule([task('a', 600, 3), task('b', 600, 2), task('c', 300, 1, true), task('d', 100, 1), task('e', 5000, 9)], 3, 1000, () => {});
  assert.equal(r.length, 5); assert.equal(r.find((x) => x.id === 'c')!.status, 'failed');
  assert.ok(maxMem <= 1000 && maxN >= 2 && maxN <= 3);
});

test('snapshot: complete; an altered input is refused; a run never writes into an existing folder', async (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const m = loadManifest();
  assert.deepEqual(altered(SNAPSHOT, m), []);
  const e = m.entries.filter((x) => x.kind === 'setup' && x.state === 'compared').sort((a, b) => a.files.length - b.files.length)[0]!;
  // a small snapshot of one paper without engines and materials, one input changed by one line
  const dir = mkdtempSync(join(tmpdir(), 'amp-regress-')), small: Manifest = { ...m, engines: {}, materials: {}, entries: [e] };
  cpSync(join(SNAPSHOT, e.folder), join(dir, e.folder), { recursive: true }); writeFileSync(join(dir, 'manifest.json'), JSON.stringify(small));
  assert.deepEqual(altered(dir, small), []);
  const f = join(dir, e.folder, 'files', e.files[0]!.path); writeFileSync(f, readFileSync(f, 'utf8') + '\n');
  assert.equal(altered(dir, small).length, 1);
  const { reports } = await regress({ level: 'stage', snapshot: dir, out: join(dir, 'out') });
  assert.equal(reports[0]!.status, 'input altered'); assert.equal(reports[0]!.compared, 0);
  await assert.rejects(regress({ level: 'stage', snapshot: dir, out: join(dir, 'out') }), /exists/);
});
