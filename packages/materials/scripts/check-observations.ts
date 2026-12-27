// SPDX-License-Identifier: GPL-3.0-or-later
// Check every table in materials/observations/ (or the folder given); exit 1 on any error, warnings do not fail.
// Values that may not be republished are kept in the git-ignored folder materials-private/ (same formats). When that
// folder is present it is checked too, as a second set; `--public` leaves it out. Printed lines name the set.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_MATERIALS_DIR, loadMaterialsDir } from '../src/node.ts';
import { checkObservations, parseCsv, toRow } from '../src/observations.ts';
import { readObservationFiles } from '../src/observations-node.ts';

/** In the `note` of a public source whose rows, or some of them, are left out: the source stays listed as a pointer. */
const POINTER = 'values not published here';
const LOCAL_DIR = resolve(DEFAULT_MATERIALS_DIR, '../materials-private/observations');

const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith('--'));
const sets = [{ name: 'public', files: readObservationFiles(folder) }];
if (!folder && !args.includes('--public') && existsSync(LOCAL_DIR)) sets.push({ name: 'local', files: readObservationFiles(LOCAL_DIR) });

const curatedIds = new Set(loadMaterialsDir().docs.map((d) => d.id));
const setOfRow = new Map<string, string>();
let failed = false;
for (const { name, files } of sets) {
  const pointers = new Set<string>();
  let rows = 0, repeated = 0;
  for (const [file, text] of files) {
    if (/^(interfaces\/)?curves\//.test(file)) continue;
    const t = parseCsv(text);
    for (const { cells } of t.rows) {
      const r = toRow(t.header, cells);
      if (file.endsWith('.sources.csv')) { if (r.note?.includes(POINTER)) pointers.add(`${file} source '${r.source_id}' is not used`); continue; }
      rows++;
      const id = r.obs_id ?? '', other = setOfRow.get(id);
      if (other !== undefined && other !== name) { console.log(`ERROR   ${name}: ${file} '${id}' is also in the ${other} set`); repeated++; }
      setOfRow.set(id, name);
    }
  }
  const issues = checkObservations({ files, curatedIds }).filter((i) => !pointers.has(`${i.file} ${i.message}`));
  for (const i of issues) console.log(`${i.severity === 'error' ? 'ERROR  ' : 'warning'} ${name}: ${i.file}:${i.line}${i.column ? ` [${i.column}]` : ''} ${i.message}`);
  const errors = issues.filter((i) => i.severity === 'error').length + repeated;
  console.log(`${name}: ${files.size} files, ${rows} rows, ${errors} errors, ${issues.length + repeated - errors} warnings`);
  if (errors) failed = true;
}
process.exitCode = failed ? 1 : 0;
