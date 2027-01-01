// SPDX-License-Identifier: GPL-3.0-or-later
// Library solids on the processor and on the GPU of Node: largest difference of every evaluated number and field,
// iterations, corrections, seconds per stage, memory. One JSON line per model.
// node compare-solid.ts [--runs 5] [--gpu-only] [--out <jsonl>] [--solver amg-pcg] <sim>[:mesh factor][:edit] ...   edit: silicon (the silicon as a crystal)
import { appendFileSync, readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '../../../spec/src/index.ts';
import { defaultLibrary } from '../../../materials/src/node.ts';
import { prepareRun, runStudy } from '../../../physics/src/index.ts';
import { setGpuSolids } from '../../../physics/src/elastic/on-gpu.ts';
import { gpuKit, setGpuSource } from '../../../physics/src/gpu/device.ts';
import { evalItemValue } from '../../../../apps/web/src/lib/results/adapter.ts';
import { nodeGpu } from '../../src/node-gpu.ts';

const args = process.argv.slice(2), opt = (k: string, d: string): string => { const i = args.indexOf(`--${k}`); if (i < 0) return d; const v = args[i + 1]!; args.splice(i, 2); return v; };
const runs = Number(opt('runs', '1')), out = opt('out', ''), solver = opt('solver', ''), gpuOnly = args.includes('--gpu-only'), list = args.filter((a) => !a.startsWith('--'));
const g = await nodeGpu(); if (!g) { console.error('no graphics processor'); process.exit(1); }
setGpuSource(async () => ({ device: g.device as never, name: g.adapterInfo.architecture }));
const ROOT = new URL('../../../../', import.meta.url), med = (a: number[]): number => a.slice().sort((x, y) => x - y)[a.length >> 1]!, r4 = (x: number): number => Number(x.toPrecision(4));
const mb = (): number => process.memoryUsage().rss / 2 ** 20;
for (const s of list) {
  const [sim, h, edit] = s.split(':') as [string, string?, string?], spec = parseYaml(readFileSync(new URL(`sims/${sim}.yaml`, ROOT), 'utf8')).data as any;
  const solid = spec.physics.find((p: any) => p.type === 'elastic'), study = spec.studies.find((x: any) => x.type === 'stationary');
  if (edit === 'silicon') solid.settings = { ...solid.settings, crystals: [{ material: 'silicon', x: [1, 1, 0], z: [0, 0, 1] }] };
  if (solver) study.settings = { ...study.settings, solver };
  const first = study.physics?.[0] ?? solid.id, ctx = await prepareRun({ spec, library: defaultLibrary(), hFactor: Number(h || 1), physicsId: first, studyId: study.id } as never) as any;
  const one = async (gpu: boolean) => { setGpuSolids(gpu ? { from: 0 } : { off: true }); const t0 = performance.now(), sol = await runStudy({ ...ctx }, { studyId: study.id } as never) as any; return { sol, s: (performance.now() - t0) / 1000, mb: mb() }; };
  const items = (sol: any): Record<string, number> => {
    const o: Record<string, number> = {}; for (const [k, v] of Object.entries(sol.scalars ?? {})) o[k] = (v as any).value;
    const ds = new Map((spec.results?.datasets ?? []).map((d: any) => [d.id, d]));
    for (const ev of spec.results?.evaluations ?? []) { const d = ds.get(ev.data) as any; if (d && d.study && d.study !== study.id) continue; for (const it of ev.items ?? []) { const v = evalItemValue(spec, it.id, { key: 'x', solution: sol, mesh: ctx.mesh, params: resolveParams(spec.params).scope, studies: [study.id], label: '' } as never) as any; if (v.error === undefined) o[`${ev.id}.${it.id}`] = v.si ?? v.value; else if (args.includes('--errors')) console.error(it.id, v.error); } }
    return o;
  };
  const cpu: Awaited<ReturnType<typeof one>>[] = [], gpu: typeof cpu = [];
  for (let i = 0; i < runs + (runs > 1 ? 1 : 0); i++) { const c = gpuOnly ? null : await one(false), d = await one(true); if (i || runs === 1) { if (c) cpu.push(c); gpu.push(d); } }
  const G = gpu.at(-1)!.sol, kit = await gpuKit(), stage = (l: typeof cpu): Record<string, number> => { const o: Record<string, number> = {}; for (const k of ['assemble', 'factor', 'solve', 'post']) { const v = l.map((x) => ((t) => Object.entries(t).filter(([n]) => n === (`${solid.id}.${k}` in t ? `${solid.id}.${k}` : k)))(x.sol.timing as Record<string, number>).reduce((a, [, b]) => a + b, 0)); o[k] = r4(med(v) / 1000); } o.all = r4(med(l.map((x) => x.s))); return o; };
  const st = (sol: any) => sol.stats.byPhysics?.[solid.id] ?? sol.stats, note = (G.notes ?? []).filter((n: string) => /graphics/.test(n));
  const row: Record<string, unknown> = { sim, h: Number(h || 1), ...(edit ? { edit } : {}), unknowns: st(G).dof, cells: ctx.mesh.cells.domain.length, solver: st(G).solver, iterations: st(G).iterations, residual: st(G).residual, note, gpu: stage(gpu), gpuPeakMB: typeof kit === 'string' ? kit : r4(kit.peak / 2 ** 20), rssMB: Math.round(mb()), peakMB: Math.round(process.resourceUsage().maxRSS / 1024) };
  if (!gpuOnly) {
    // forces of supports against the largest of them: some are zero by symmetry
    const C = cpu.at(-1)!.sol, a = items(C), b = items(G), pre = Object.keys(a), force = (k: string): boolean => /(^|\.)R[xyz]_/.test(k), most = Math.max(0, ...pre.filter(force).map((k) => Math.abs(a[k]!))), worst: Array<[string, number, number]> = pre.map((k) => [k, a[k]!, a[k] === b[k] ? 0 : Math.abs(a[k]! - b[k]!) / Math.max(force(k) ? most : Math.abs(a[k]!), 1e-300)] as [string, number, number]).sort((x, y) => y[2] - x[2]);
    const fd: Record<string, number> = {}; for (const f of C.fields) { const q = G.fields.find((x: any) => x.name === f.name); if (!q || f.data.length !== q.data.length) continue; let d = 0, m = 0; for (let i = 0; i < f.data.length; i++) { if (Number.isNaN(f.data[i])) continue; d = Math.max(d, Math.abs(f.data[i] - q.data[i])); m = Math.max(m, Math.abs(f.data[i])); } fd[f.name] = r4(d / (m || 1)); }
    Object.assign(row, { cpuSolver: st(C).solver, cpuIterations: st(C).iterations, cpu: stage(cpu), items: pre.length, worst: worst.slice(0, 3).map(([k, v, e]) => [k, r4(v), r4(e)]), fields: fd });
  }
  const line = JSON.stringify(row); console.log(line); if (out) appendFileSync(out, `${line}\n`);
}
process.exit(0);
