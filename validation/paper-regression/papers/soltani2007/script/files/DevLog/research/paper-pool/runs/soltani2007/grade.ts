// Written after the key was opened. Compares the saved first result with the key; changes no result. From the repo root:
//   node DevLog/research/paper-pool/runs/soltani2007/grade.ts
import { readFileSync, writeFileSync } from 'node:fs';
const H = new URL('.', import.meta.url);
const J = (f: string) => JSON.parse(readFileSync(new URL(f, H), 'utf8'));
const base = J('results-first.json'), ref = J('reference.json').disk_model.families;
const [M1, M2, LIM] = [5.08, 5.25, 0.015];   // nm, nm, relative: ../blind/*.key.yaml
const rows = [['radial_order', 'centre_m', 'centre_nm', 'spacing_nm', 'spacing_fixed_index_nm', 'simple_formula_nm', 'error_vs_5.08_pct', 'within_1.5_pct', 'formula_error_vs_5.08_pct', 'context_error_vs_5.25_pct', 'context_error_vs_5.08_at_1530.35_nm_pct'].join(',')];
for (const f of base.families) {
  const x = f.rows.slice(1).map((r: any, i: number) => [(r.lam + f.rows[i].lam) / 2, f.rows[i].lam - r.lam]);
  const mx = x.reduce((a: number, q: number[]) => a + q[0]!, 0) / 4, my = x.reduce((a: number, q: number[]) => a + q[1]!, 0) / 4;
  const k = x.reduce((a: number, q: number[]) => a + (q[0]! - mx) * (q[1]! - my), 0) / x.reduce((a: number, q: number[]) => a + (q[0]! - mx) ** 2, 0);
  const at = my + k * (1530.35 - mx), s = ref.find((q: any) => q.p === f.p).spacing_nm, pc = (v: number, m: number) => (100 * (v / m - 1)).toFixed(2);
  rows.push([f.p, f.centre_m, f.centre_nm.toFixed(3), f.spacing_nm.toFixed(4), f.spacing_fixed_index_nm.toFixed(4), s.toFixed(4), pc(f.spacing_nm, M1), f.p > 5 ? 'not graded' : Math.abs(f.spacing_nm / M1 - 1) <= LIM ? 'yes' : 'no', pc(s, M1), pc(f.spacing_nm, M2), pc(at, M1)].join(','));
}
writeFileSync(new URL('results.csv', H), rows.join('\n') + '\n');
console.log(rows.join('\n'));
