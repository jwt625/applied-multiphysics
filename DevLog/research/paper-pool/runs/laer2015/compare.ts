// Compares results.json with the key file (opened only after the runs were finished). No solve; the values at the
// measured widths are log-log interpolated between the 15 nm steps of the sweep. From the repo root:
//   node DevLog/research/paper-pool/runs/laer2015/compare.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
const here = new URL('./', import.meta.url);
const r = JSON.parse(readFileSync(new URL('results.json', here), 'utf8'));
const key = parseYaml(readFileSync(new URL('../blind/laer2015-si-nanowire-brillouin.key.yaml', here), 'utf8')).data as any;
const T = (s: string) => key.targets.find((t: any) => t.quantity.startsWith(s));
const at = (w: number, k: string) => {
  const g = r.widths, i = g.findIndex((x: any, j: number) => j + 1 < g.length && x.w_nm <= w && w <= g[j + 1].w_nm);
  if (i < 0) throw new Error(`width ${w} outside the sweep`);
  const t = Math.log(w / g[i].w_nm) / Math.log(g[i + 1].w_nm / g[i].w_nm);
  return Math.exp((1 - t) * Math.log(g[i][k]) + t * Math.log(g[i + 1][k]));
};
const row = (target: string, x: string | number, meas: number, sim: number, closed: number | '', lim: number) => {
  const e = 100 * (sim / meas - 1);
  return { target, x, reference: meas, simulated: +sim.toFixed(4), error_pct: +e.toFixed(2), limit_pct: lim, verdict: Math.abs(e) <= lim ? 'pass' : 'miss', closed_form: closed === '' ? '' : +closed.toFixed(4), closed_error_pct: closed === '' ? '' : +(100 * (closed / meas - 1)).toFixed(2) };
};
const rows = [
  ...T('phonon frequency').points.map(([w, f]: number[]) => row('f_GHz (measured)', w!, f!, at(w!, 'f_GHz'), at(w!, 'closed_plate_GHz'), 3)),
  row('df/dw magnitude MHz/nm (paper simulation)', 450, T('frequency sensitivity').points[0], -r.slopes.df_dw_MHz_per_nm, r.convergence.at(-1).closed_plate_GHz * 1e3 / 450, 10),
  row('df/dh magnitude MHz/nm (paper simulation)', 450, T('frequency sensitivity').points[1], -r.slopes.df_dh_MHz_per_nm, 0, 10),
];
console.table(rows);
// width quoted at one face instead of mid-height: mid-height width = w +- (h/2)/tan(angle) (rectangular-section sweep)
for (const a of [85, 80]) for (const w of [412, 454]) { const d = 115 / Math.tan((a * Math.PI) / 180), f = at(w, 'f_GHz'); console.log(`face width ${w} nm, ${a} deg: ${at(w + d, 'f_GHz').toFixed(3)} (top) to ${at(w - d, 'f_GHz').toFixed(3)} (bottom) GHz, mid ${f.toFixed(3)}`); }
writeFileSync(new URL('comparison.csv', here), [Object.keys(rows[0]!).join(','), ...rows.map((x: any) => Object.values(x).join(','))].join('\n') + '\n');
