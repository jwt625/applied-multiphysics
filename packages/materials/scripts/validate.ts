// SPDX-License-Identifier: GPL-3.0-or-later
// Gate 1 (DevLog-013): validate every materials/*.yaml; exit 1 on any issue.
import { loadMaterialsDir, DEFAULT_MATERIALS_DIR } from '../src/node.ts';
import { createLibrary } from '../src/library.ts';
import { relaxationModulus } from '../src/models.ts';
import { parseQuantity } from '../src/units.ts';
import type { ViscoelasticModel } from '../src/schema.ts';

const dir = process.argv[2] ?? DEFAULT_MATERIALS_DIR;
const r = loadMaterialsDir(dir);
for (const f of r.files) {
  const n = r.issues.filter((i) => i.file === f).length;
  console.log(`${n === 0 ? 'ok  ' : 'FAIL'} ${f}${n ? ` (${n} issues)` : ''}`);
}
for (const i of r.issues) console.log(`  ${i.file}: ${i.path}: ${i.message}`);
// Relaxation data beside the elastic default: shown, not forced to agree. A stated frequency f is read as t = 1 / (2 pi f).
const lib = r.issues.length ? undefined : createLibrary(r.docs);
for (const d of r.docs) {
  const E = d.properties.E;
  if (!lib || !d.models?.viscoelastic || d.models.viscoelastic.value === 'N/A' || !E || E.value === 'N/A') continue;
  const m = lib.getModel(d.id, 'viscoelastic'), v = m.data as ViscoelasticModel;
  if (v.modulus !== 'E') continue;
  const T = E.conditions?.T ? parseQuantity(E.conditions.T)?.si : undefined, f = E.conditions?.f ? parseQuantity(E.conditions.f)?.si : undefined;
  const show = (fn: () => number): string => { try { return `${(fn() / 1e9).toPrecision(4)} GPa`; } catch (e) { return `not evaluated (${(e as Error).message})`; } };
  console.log(`  ${d.id}: elastic E ${show(() => lib.getProperty(d.id, 'E', T === undefined ? {} : { T }).value as number)}; relaxation unrelaxed ${show(() => relaxationModulus(v, 0))}, relaxed ${show(() => relaxationModulus(v, Infinity))}${T !== undefined && f !== undefined ? `, at the stated test rate ${show(() => m.evaluate({ t: 1 / (2 * Math.PI * f), T }).values.E as number)}` : ''}`);
}
console.log(`${r.files.length} files, ${r.docs.length} valid, ${r.issues.length} issues`);
process.exit(r.issues.length ? 1 : 0);
