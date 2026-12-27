// Compares the first result with the key (opened only after every other stage was saved). Run: node DevLog/research/paper-pool/runs/cai2019/compare.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
const HERE = fileURLToPath(new URL('.', import.meta.url)), J = (f: string) => JSON.parse(readFileSync(HERE + f, 'utf8'));
const key: any = parseYaml(readFileSync(HERE + '../blind/cai2019-ln-buried-oxide-leakage.key.yaml', 'utf8')).data;
const rows = J('first-result.json').rows, slab = J('results-tunnelling.json').rows.filter((r: any) => r.simple);
const L = (w: number, t: number) => rows.find((r: any) => r.w_rib === w && r.t_box === t).loss_dB_per_cm, S = (t: number) => slab.find((r: any) => r.t_box === t).loss_dB_per_cm;
const out = ['target,width_um,reference,simulated,error_percent,limit,result,simple_formula,simple_error_percent,simple_result'];
const pc = (a: number, b: number) => (100 * (a / b - 1)).toFixed(1), fac = (a: number, b: number) => (Math.max(a / b, b / a) <= 2.5 ? 'pass' : 'miss'), rel = (a: number, b: number) => (Math.abs(a / b - 1) <= 0.3 ? 'pass' : 'miss');
const d = key.targets[2].value, P: any = { 1: 2.5, 2: 1 }; // paper calculation "2-3" (middle) and "about 1"
for (const w of [1, 2]) { const m = d[`width_${w}um`], s = L(w, 1) - L(w, 2), f = S(1) - S(2); out.push(['measured difference 1 minus 2 um oxide', w, m, s.toFixed(4), pc(s, m), 'factor 2.5', fac(s, m), f.toFixed(4), pc(f, m), fac(f, m)].join(',')); }
for (const w of [1, 2]) out.push(['paper calculation 1 um oxide', w, P[w], L(w, 1).toFixed(4), pc(L(w, 1), P[w]), '30 %', rel(L(w, 1), P[w]), S(1).toFixed(4), pc(S(1), P[w]), rel(S(1), P[w])].join(','));
for (const [i, w] of [[0, 1], [1, 2]] as const) for (const [t, m] of key.targets[i].value) out.push([`total loss ${t} um oxide (upper bound)`, w, m, L(w, t).toPrecision(4), '', 'leakage below total', L(w, t) < m ? 'consistent' : 'above', S(t).toPrecision(4), '', ''].join(','));
writeFileSync(HERE + 'comparison.csv', out.join('\n') + '\n'); console.log(out.join('\n'));
