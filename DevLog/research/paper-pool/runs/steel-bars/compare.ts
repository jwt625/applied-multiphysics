// Compares results.json with the key files (opened only after the results were frozen). From the repo root:
//   node DevLog/research/paper-pool/runs/steel-bars/compare.ts        writes comparison.csv
import { readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { timoshenko, cowper } from './formulas.ts';
const here = new URL('./', import.meta.url), rd = (f: string) => readFileSync(new URL(f, here), 'utf8');
const R = JSON.parse(rd('results.json')).cases, pre = JSON.parse(rd('precheck.json')), key = (f: string) => (parseYaml(rd(`../blind/${f}.key.yaml`)).data as any).targets;
const rows: any[] = [], pct = (a: number, b: number) => 100 * (a / b - 1);
const add = (part: string, item: string, meas: number, sim: number, lim: number, graded: boolean, simple: number, better: number | null, rhoFix = 1, ext = NaN) =>
  rows.push({ part, item, measured: meas, simulated: sim, error_pct: pct(sim, meas), limit_pct: lim, graded, result: !graded ? 'reported' : Math.abs(pct(sim, meas)) <= lim ? 'pass' : 'miss', simple_formula: simple, simple_error_pct: pct(simple, meas), better_formula: better ?? '', better_error_pct: better === null ? '' : pct(better, meas), error_with_paper_density_pct: pct(sim * rhoFix, meas), error_mesh_extrapolated_pct: pct(ext, meas) });
const [round, rect] = key('spinner1960-bar-flexure');
for (const [bar, rho, f] of round.value) { const c = R[`bend ${bar}`]; add('bending round', bar, f, c.f_Hz, 0.5, true, c.euler_Hz, c.timoshenko_Hz, Math.sqrt(c.material.rho / 1000 / rho), pre[`bend ${bar}`].f0); }
for (const [name, rho, f] of rect.value) { const [bar, d] = name.split(' '), id = `bend ${bar} ${d === 'flatwise' ? 'depth' : 'width'}`, c = R[id]; if (d && c.dir !== d) throw new Error(id); add('bending square and rectangular', name, f, c.f_Hz, 0.5, true, c.euler_Hz, c.timoshenko_Hz, Math.sqrt(c.material.rho / 1000 / rho), pre[id].f0); }
for (const [bar, ...f] of key('spinner1960-cylinder-longitudinal')[0].value) {
  const c = R[`long ${bar}`]; f.forEach((v: number, i: number) => add('lengthwise', `${bar} f${i + 1}`, v, c.f_Hz[i], 0.15, bar === 'II-1r', c.plain_Hz[i], c.rayleigh_Hz[i], 1, pre[`long ${bar}`][i].f0));
  if (bar === 'II-1r') for (const i of [1, 2]) add('lengthwise', `II-1r f${i + 1}/f1`, f[i] / f[0], c.f_Hz[i] / c.f_Hz[0], 0.15, true, c.plain_Hz[i] / c.plain_Hz[0], c.rayleigh_Hz[i] / c.rayleigh_Hz[0]);
}
for (const [tl, ...f] of key('tefft1961-square-bar-torsion')[0].value) { const c = Object.values<any>(R).find((q) => q.tl === tl)!; f.forEach((v: number, i: number) => add('twisting', `${c.bar} f${i + 1}`, v, c.f_Hz[i], 0.1, true, c.saint_venant_Hz[i], null, 1, tl === 1 ? NaN : pre[`twist ${c.bar}`][i].f0)); }
const cols = Object.keys(rows[0]); writeFileSync(new URL('comparison.csv', here), [cols.join(','), ...rows.map((r) => cols.map((c) => (typeof r[c] === 'number' ? (Number.isNaN(r[c]) ? '' : +r[c].toPrecision(7)) : r[c])).join(','))].join('\n') + '\n');
for (const r of rows) console.log(r.part.padEnd(32), r.item.padEnd(16), String(+r.measured.toPrecision(6)).padEnd(9), r.simulated.toPrecision(7), r.error_pct.toFixed(3).padStart(7), r.result.padEnd(8), 'simple', r.simple_error_pct.toFixed(3).padStart(7), 'better', r.better_error_pct === '' ? '-' : r.better_error_pct.toFixed(3), 'rho', r.error_with_paper_density_pct.toFixed(3), 'ext', r.error_mesh_extrapolated_pct.toFixed(3));
for (const p of new Set(rows.map((r) => r.part))) { const g = rows.filter((r) => r.part === p && r.graded), mx = (k: string) => Math.max(...g.map((r) => Math.abs(r[k] === '' ? NaN : r[k]))).toFixed(3), ok = (k: string) => g.filter((r) => Math.abs(r[k]) <= r.limit_pct && r[k] !== '').length; console.log(p, 'graded', g.length, 'pass', ok('error_pct'), 'max', mx('error_pct'), 'rms', Math.sqrt(g.reduce((s, r) => s + r.error_pct ** 2, 0) / g.length).toFixed(3), '| simple pass', ok('simple_error_pct'), 'max', mx('simple_error_pct'), '| better pass', ok('better_error_pct'), 'max', mx('better_error_pct')); }
{ const m = R['bend I-1'].material, t = (nu: number) => timoshenko(m.E, m.E / 2 / (1 + nu), m.rho, 0.0505, 0.025378 ** 2 / 16, cowper('round', nu)); console.log('Timoshenko I-1, nu 0.269 and 0.292 against 0.285, E held (%):', pct(t(0.269), t(0.285)).toFixed(3), pct(t(0.292), t(0.285)).toFixed(3)); }
