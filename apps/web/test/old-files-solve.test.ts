// SPDX-License-Identifier: GPL-3.0-or-later
// A sample of the fixed set of old model files (packages/spec/test/old-files/, its README.md) solved by this version: the
// evaluations in the file give the stored numbers, and the formula of every plot of that study gives values. The sample holds every physics, coupling and kind of study of the set
// that solves in a few seconds; what it leaves out is listed in numbers.json.
// Numbers move only for a reason that the changelog names: then `node --no-warnings apps/web/test/old-files-store.ts`
// writes the new ones next to the old, and the reason goes into numbers.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NUMBERS, solveOld, differences } from './old-files-solve.ts';

for (const s of NUMBERS.solves) test(`${s.file}, study ${s.study}: same numbers as stored`, async () => {
  const now = await solveOld(s), bad = [...differences(s, now.values), ...now.empty];
  assert.deepEqual(bad, [], bad.join('\n'));
});
