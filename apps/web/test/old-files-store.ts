// SPDX-License-Identifier: GPL-3.0-or-later
// Fills in the stored numbers of the sample of old model files (packages/spec/test/old-files/numbers.json) where `values`
// is empty, by solving with this version. Filled ones are never replaced: see "When a number moves" in the README there.
//   node --no-warnings apps/web/test/old-files-store.ts
import { writeFileSync } from 'node:fs';
import { AT, NUMBERS, solveOld } from './old-files-solve.ts';

let n = 0;
for (const s of NUMBERS.solves) {
  if (Object.keys(s.values).length) continue;
  const t0 = performance.now(), r = await solveOld(s);
  if (r.empty.length) throw new Error(r.empty.join('\n'));
  if (!Object.values(r.values).some(Array.isArray)) throw new Error(`${s.file}, study ${s.study}: no evaluation gives a number; take another study`);
  s.values = r.values; s.seconds = +((performance.now() - t0) / 1000).toFixed(1); n++;
  process.stdout.write(`${s.file} ${s.study}: ${Object.keys(r.values).length} values, ${s.seconds} s\n`);
}
// one line per value
if (n) writeFileSync(AT, JSON.stringify(NUMBERS, null, 1).replace(/\[\n\s+(-?[\d.e+-]+),\n\s+("[^"]*")\n\s+\]/g, '[$1, $2]') + '\n');
process.stdout.write(`${n} solves stored\n`);
