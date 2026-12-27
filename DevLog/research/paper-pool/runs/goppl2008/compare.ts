// After the keys were opened: compares the saved first results with ../blind/*.key.yaml. Changes no result.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const H = fileURLToPath(new URL('.', import.meta.url)), J = (f: string): any => JSON.parse(readFileSync(H + f, 'utf8'));
const ln = J('results-line.json'), fg = J('results-fingers.json').rows, fm = J('results-formulas.json');
const o = ['target,measured,simulated,error_pct,limit_pct,result,formula,formula_error_pct,formula_result'];
const row = (n: string, m: number, s: number, lim: number, f: number) => { const e = 100 * (s / m - 1), g = 100 * (f / m - 1), v = (x: number) => (Math.abs(x) <= lim ? 'pass' : 'miss'); o.push([n, m, s.toPrecision(5), e.toFixed(2), lim, v(e), f.toPrecision(5), g.toFixed(2), v(g)].join(',')); };
for (const [l, m] of [[28.449, 2.343], [14.22, 4.6846], [8.13, 8.1778]] as Array<[number, number]>) { const i = ln.lengths_mm.indexOf(l); row(`f ${l} mm (GHz)`, m, ln.base.f_GHz[i], 3, fm.line.partial_capacitance_with_oxide.f_GHz[i]); }
row('eps_eff', 5.05, ln.base.eps_eff, 6, fm.line.partial_capacitance_with_oxide.eps_eff);
for (const [N, m] of [[8, 370], [6, 750], [4, 1700], [2, 9800]] as Array<[number, number]>) row(`Q ${N} pairs`, m, fg.find((r: any) => r.pairs === N).Q.Q, 25, fm.fingers.find((r: any) => r.pairs === N).Q);
writeFileSync(H + 'comparison.csv', o.join('\n') + '\n'); console.log(o.join('\n'));
for (const r of fg) console.log(r.pairs, r.Cc_fF, r.Cg_fF, r.Q.Q, r.Q_distributed.Q, r.Q_distributed_with_Cg.Q);
