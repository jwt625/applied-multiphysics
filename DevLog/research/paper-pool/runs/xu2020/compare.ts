// Written after the key file was opened. Grades results-base.json and results-hand.json against the key and makes two
// ungraded diagnostic runs. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/xu2020/compare.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
type Any = any;
const HERE = fileURLToPath(new URL('.', import.meta.url));
const json = (f: string): Any => JSON.parse(readFileSync(HERE + f, 'utf8'));
const KEY = [{ L_mm: 7.5, Vpi: 3.1, col: 'Vpi_7p5mm_V' }, { L_mm: 13, Vpi: 1.9, col: 'Vpi_13mm_V' }], LIMIT = 0.10;
const graded: Any[] = [];
for (const [method, f] of [['engine', 'results-base.json'], ['hand estimate, overlap 1', 'results-hand.json']] as const)
  for (const r of json(f).rows) for (const k of KEY) { const e = r[k.col] / k.Vpi - 1; graded.push({ method, run: r.name, L_mm: k.L_mm, measured_V: k.Vpi, computed_V: +r[k.col].toFixed(4), error: +e.toFixed(4), limit: LIMIT, result: Math.abs(e) <= LIMIT ? 'pass' : 'miss' }); }
console.table(graded);
const diag: Any[] = [];
async function go(name: string, edit: (s: Any) => void) {
  const s = parseYaml(readFileSync(HERE + 'setup.yaml', 'utf8')).data as Any;
  edit(s);
  const sol: Any = await runStudy(await prepareRun({ spec: s, physicsId: 'ewg', hFactor: 1 } as Any));
  const VpiL = sol.scalars['ewg.VpiL_0'].value * 100;
  diag.push({ name, te: sol.scalars['ewg.teFraction_0'].value, VpiL_Vcm: VpiL, Vpi_7p5mm_V: VpiL / 0.75, Vpi_13mm_V: VpiL / 1.3, change: VpiL / json('results-base.json').rows[0].VpiL_Vcm - 1 });
}
const mat = (s: Any, id: string) => s.materials.find((m: Any) => m.id === id);
await go('silicon as a floating conductor (permittivity 1e6)', (s) => { const m = mat(s, 'Si'); delete m.ref; delete m.T; m.override = { n: 3.4757, eps_r: 1e6 }; });
await go('all listed inputs at their low-voltage end: gap 6.8 um, 0.8 um oxide in the gaps, film 610 nm, etch 290 nm, r33 30.8 pm/V', (s) => {
  s.params.g.value = 6.8; s.params.t_film.value = 610; s.params.t_slab.value = 320;
  const c = mat(s, 'Cover'); c.ref = 'materials/sio2-thermal-oxide'; delete c.override;
  mat(s, 'LN').override.r_eo.components.r33 = 30.8;
});
console.table(diag);
writeFileSync(HERE + 'comparison.json', JSON.stringify({ run_at: new Date().toISOString(), graded, diagnostics_not_graded: diag }, null, 1) + '\n');
