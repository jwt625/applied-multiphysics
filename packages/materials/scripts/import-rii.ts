// SPDX-License-Identifier: GPL-3.0-or-later
// Import chosen entries of the refractiveindex.info database into materials/observations/optical-*. Usage:
//   node scripts/import-rii.ts <folder of the unpacked archive> [output folder]
// The entries and our additions are in rii-entries.yaml, with the commit and the archive checksum. Get the archive once:
//   https://codeload.github.com/polyanskiy/refractiveindex.info-database/tar.gz/<commit>
// Overwrites only files of the listed materials, all named optical-*; the same archive gives the same bytes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { DEFAULT_OBSERVATIONS_DIR } from '../src/observations-node.ts';
import { observationsCsv, riiTables, sourcesCsv, type RiiList } from '../src/rii.ts';

const [root, out = DEFAULT_OBSERVATIONS_DIR] = process.argv.slice(2);
if (!root) {
  console.error('usage: import-rii.ts <folder of the unpacked archive> [output folder]');
  process.exit(2);
}
const list = parse(readFileSync(resolve(import.meta.dirname, 'rii-entries.yaml'), 'utf8')) as RiiList;
mkdirSync(join(out, 'curves'), { recursive: true });
for (const m of list.materials) {
  if (!m.id.startsWith('optical-')) throw new Error(`'${m.id}': imported tables are named optical-<material>`);
  const t = riiTables(m, list, (entry) => readFileSync(join(root, 'database/data', `${entry}.yml`), 'utf8'));
  writeFileSync(join(out, `${m.id}.csv`), observationsCsv(t.observations));
  writeFileSync(join(out, `${m.id}.sources.csv`), sourcesCsv(t.sources));
  let points = 0;
  for (const [path, text] of t.curves) { writeFileSync(join(out, path), text); points += text.trimEnd().split('\n').length - 1; }
  console.log(`${m.id}: ${t.sources.length} data sets, ${t.observations.length} curves, ${points} points`);
}
