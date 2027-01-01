// node visit.ts <yaml> absorber|chip [order]
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../packages/physics/src/index.ts';
import { evalTable } from '../../../../apps/web/src/lib/results/adapter.ts';
const [file, ev, order] = process.argv.slice(2); const spec = parseYaml(readFileSync(file!, 'utf8')).data as any;
if (ev === 'chip') { spec.params.E_abs.value = 0; spec.params.E_chip.value = 1; }
if (ev === 'rest') spec.params.E_abs.value = 0;
if (order) spec.physics[0].settings.order = Number(order);
const t0 = performance.now(), ctx = await prepareRun({ spec, studyId: 'pulse' } as any), t1 = performance.now(), sol = await runStudy(ctx, { studyId: 'pulse' }) as any, t2 = performance.now();
const run = { key: 'k', solution: sol, mesh: ctx.mesh, params: resolveParams(spec.params).scope, studies: ['pulse'], label: '' } as any;
const T = evalTable(spec, 'sig', [run]), U = evalTable(spec, 'temps', [run]); const c = T.columns.findIndex((q: any) => q.key === 'P_s');
const P = T.rows.map((r: any) => r.cells[c] as number), t = Array.from(sol.steps.values as number[]), d = P.map((v) => P[0]! - v);
let k = 0; d.forEach((v, i) => { if (Math.abs(v) > Math.abs(d[k]!)) k = i; }); let te = null; for (let i = k + 1; i < d.length; i++) if (d[i]! / d[k]! < Math.exp(-1)) { const a = Math.log(d[i - 1]! / d[k]!), b = Math.log(Math.max(d[i]! / d[k]!, 1e-9)); te = (t[i - 1]! + (t[i]! - t[i - 1]!) * (-1 - a) / (b - a) - t[k]!) * 1e3; break; }
console.log(JSON.stringify({ id: file!.split('/').pop() + ' ' + ev + ' ' + (order ?? ''), dof: sol.stats?.dof, nodes: (ctx.mesh as any).nodes.length / 3, steps: t.length - 1, mesh_s: (t1 - t0) / 1e3, solve_s: (t2 - t1) / 1e3, mb: process.resourceUsage().maxRSS / 1024, P0: P[0], peak: d[k], tpeak_ms: t[k]! * 1e3, te_ms: te, sensor0: U.rows[0]!.cells, errors: [...T.errors, ...U.errors], notes: sol.notes }));
