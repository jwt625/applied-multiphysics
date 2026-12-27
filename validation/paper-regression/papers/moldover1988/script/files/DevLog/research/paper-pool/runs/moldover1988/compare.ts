// Written after the key files were opened; solves nothing. node DevLog/research/paper-pool/runs/moldover1988/compare.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
const at = (f: string) => new URL(f, import.meta.url), key = (f: string) => (parseYaml(readFileSync(at(`../blind/${f}.key.yaml`), 'utf8')).data as any).targets;
const R = JSON.parse(readFileSync(at('first-result.json'), 'utf8')), p = R.prediction, x = R.plain_sphere_exact, S = key('moldover1988-steel-shell'), A = key('moldover1988-argon-sphere-modes');
const rows: Array<[string, string, number, number, number, number]> = [
  ['volume change, inside pressure', '1/Pa', S[0].value, p.inside_per_Pa, x.in, 4], ['volume change, outside pressure', '1/Pa', S[1].value, p.outside_per_Pa, x.out, 7], ['strongest shell mode', 'kHz', S[2].value, p.mode_kHz, x.f_kHz, 2.5],
  ...[0, 1, 2, 3, 4].map((i) => [`argon radial mode ${i + 2}`, 'Hz', A[0].value[i], p.argon_Hz[i], R.argon.exact_Hz[i], 0.05] as [string, string, number, number, number, number]),
  ['argon ratio mode 3 / mode 2', '1', A[1].value[0], p.argon_ratio_to_mode2[1], R.argon.exact_ratio[1], 0.02], ['argon ratio mode 6 / mode 2', '1', A[1].value[1], p.argon_ratio_to_mode2[4], R.argon.exact_ratio[4], 0.02]];
const e = (a: number, b: number) => 100 * (a / b - 1), v = (d: number, l: number) => (Math.abs(d) <= l ? 'pass' : 'miss');
const out = ['target,unit,measured,simulated,error_pct,limit_pct,verdict,formula,formula_error_pct,formula_verdict', ...rows.map(([n, u, m, s, f, l]) => [n, u, m, s, e(s, m).toFixed(4), l, v(e(s, m), l), f, e(f, m).toFixed(4), v(e(f, m), l)].map((c) => (typeof c === 'string' && c.includes(',') ? `"${c}"` : c)).join(','))].join('\n') + '\n';
writeFileSync(at('comparison.csv'), out); console.log(out);
