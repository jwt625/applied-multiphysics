// Written after the key file was opened. From the repo root: node DevLog/research/paper-pool/runs/godbole2026/compare.ts
// Reads results.json and the key file, writes comparison.csv. Limit: 35 % at layers 1, 2, 4, 5; layer 3 shown only.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
const here = new URL('./', import.meta.url), read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const r = JSON.parse(read('results.json')), key = parseYaml(read('../blind/godbole2026-glass-core-sequential-rdl-warpage.key.yaml')).data as any;
const meas: number[] = key.targets[0].value.map((v: number[]) => v[1]), model: number[] = key.targets[1].value.map((v: number[]) => v[1]);
const err = (x: number[], ref: number[]) => x.map((v, i) => 100 * (v / ref[i]! - 1));
const verdict = (e: number[]) => e.map((v, i) => (i === 2 ? 'not gated' : Math.abs(v) <= 35 ? 'pass' : 'miss'));
const fine = r.convergence.find((c: any) => c.h_mm === 5), cf = r.closed_form;
const cases: [string, number[], number[]][] = [
  ['baseline 5 mm mesh', fine.rows.map((x: any) => x.range_um), meas],
  ['plate formula', cf.map((c: any) => c.plate_um), meas], ['Stoney formula', cf.map((c: any) => c.stoney_um), meas],
  ['plate formula with large deflection', cf.map((c: any) => c.plate_large_deflection_um), meas],
  ...r.sensitivity.map((s: any) => [s.id, s.range_um, meas] as [string, number[], number[]]),
  ['plane-strain formula over the half diagonal vs authors model', cf.map((c: any) => 2 * c.plane_strain_section_um), model]];
const out = ['case,layers,reference_um,value_um,error_pct,verdict'];
for (const [id, v, ref] of cases) { const e = err(v, ref), d = ref === meas ? verdict(e) : e.map((x) => (Math.abs(x) <= 10 ? 'within 10 %' : 'outside 10 %'));
  v.forEach((x, i) => out.push([id, i + 1, ref[i], x.toFixed(2), e[i]!.toFixed(1), d[i]].join(',')));
  console.log(id.padEnd(62), e.map((x) => x.toFixed(1).padStart(6)).join(' '), d.map((x) => x[0]).join('')); }
writeFileSync(new URL('comparison.csv', here), out.join('\n') + '\n');
