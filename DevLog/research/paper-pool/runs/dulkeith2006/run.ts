// Repeats the dulkeith2006 pilot with the repo engine. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/dulkeith2006/run.ts <stage>
// stages: freeze (hash the inputs, once, before the first run) | base | convergence | sensitivity | leakage
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, registry } from '../../../../../packages/physics/src/index.ts';
import { defaultLibrary } from '../../../../../packages/materials/src/node.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const C0 = 299792458;
type Any = any;
const load = (f: string): Any => parseYaml(readFileSync(HERE + f, 'utf8')).data;
const limits = JSON.parse(readFileSync(HERE + 'limits.json', 'utf8'));
const lib = defaultLibrary() as Any;
const nLib = (id: string, nm: number, o = {}): number => lib.getProperty(id, 'n', { lambda: nm * 1e-9, ...o }).value;
const save = (f: string, d: unknown) => { writeFileSync(HERE + f, JSON.stringify(d, null, 1) + '\n'); };

interface Opt { params?: Record<string, number>; level?: number; edit?: (s: Any, nm: number) => void }
interface Row { pol: string; lambda_nm: number; neff: number; ng: number; te_fraction: number; dof: number; residual: number; ms: number; modes: number[][]; notes?: string[] }

async function bound(pol: 'TE' | 'TM', nm: number, o: Opt = {}): Promise<Row> {
  const s = load('setup.yaml');
  s.params.lambda0 = { ...s.params.lambda0, value: nm / 1000 };
  for (const [k, v] of Object.entries(o.params ?? {})) s.params[k] = { ...s.params[k], value: v };
  if (pol === 'TM') s.physics[0].bcs = s.physics[0].bcs.filter((b: Any) => b.id !== 'sym_te');
  o.edit?.(s, nm);
  const t0 = performance.now();
  const ctx: Any = await prepareRun({ spec: s, hFactor: 2 ** -(o.level ?? 1) } as Any);
  const sol: Any = await (registry as Any)['em-modes'].run(ctx);
  const m = (sol.steps.values as Float64Array);
  const modes = Array.from(m, (v, k) => [v, sol.scalars[`ng_${k}`]?.value, sol.scalars[`teFraction_${k}`].value]);
  const k = modes.findIndex((x) => (pol === 'TE' ? x[2]! >= 0.5 : x[2]! < 0.5));   // highest index of the family
  if (k < 0) throw new Error(`no ${pol} mode at ${nm} nm: ${JSON.stringify(modes)}`);
  const r: Row = { pol, lambda_nm: nm, neff: modes[k]![0]!, ng: modes[k]![1]!, te_fraction: modes[k]![2]!, dof: sol.stats.dof, residual: sol.stats.residual, ms: Math.round(performance.now() - t0), modes, notes: [...ctx.notes, ...(sol.notes ?? [])] };
  console.log(`${pol} ${nm} nm level ${o.level ?? 1} ${JSON.stringify(o.params ?? {})}: neff ${r.neff.toFixed(5)} ng ${r.ng.toFixed(5)} TE fraction ${r.te_fraction.toFixed(3)} dof ${r.dof} ${r.ms} ms`);
  return r;
}
const strip = (r: Row) => { const { notes: _n, ...x } = r; return x; };

const stage = process.argv[2];
if (stage === 'freeze') {
  if (existsSync(HERE + 'frozen.json')) throw new Error('frozen.json exists: inputs are already frozen');
  const files = ['setup.yaml', 'setup-leakage.yaml', 'limits.json'].map((f) => [f, HERE + f]);
  files.push(...['DevLog/research/paper-pool/P1/dulkeith2006-si-wire-group-index.yaml', 'materials/silicon.yaml', 'materials/sio2-thermal-oxide.yaml', 'materials/air.yaml'].map((f) => [f, ROOT + f]));
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: Object.fromEntries(files.map(([n, p]) => [n, createHash('sha256').update(readFileSync(p!)).digest('hex')])) });
} else if (stage === 'base') {
  const rows: Any[] = [];
  let notes: string[] | undefined;
  for (const t of [...limits.gated, ...limits.secondary, ...limits.context_only.filter((x: Any) => x.pol)]) {
    const r = await bound(t.pol, t.lambda_nm);
    notes ??= r.notes;
    const err = r.ng / t.measured - 1;
    rows.push({ id: t.id, measured: t.measured, simulated: r.ng, error: err, limit: t.limit ?? null, result: t.limit ? (Math.abs(err) <= t.limit ? 'pass' : 'miss') : 'context', ...strip(r) });
  }
  const curve: Any[] = [];
  for (const nm of [1250, 1300, 1350, 1400, 1450, 1475, 1500, 1525, 1550, 1575, 1600, 1630]) for (const pol of ['TE', 'TM'] as const) curve.push(strip(await bound(pol, nm)));
  const d = curve.filter((r) => r.pol === 'TE' && r.lambda_nm >= 1475);
  const mx = d.reduce((a, r) => a + r.lambda_nm, 0) / d.length, my = d.reduce((a, r) => a + r.ng, 0) / d.length;
  const slope = d.reduce((a, r) => a + (r.lambda_nm - mx) * (r.ng - my), 0) / d.reduce((a, r) => a + (r.lambda_nm - mx) ** 2, 0);   // 1/nm
  save('results-base.json', { run_at: new Date().toISOString(), targets: rows, D_TE_ps_nm_km: slope / C0 * 1e15, curve, notes });
} else if (stage === 'convergence') {
  const out: Any[] = [];
  const pts: Array<['TE' | 'TM', number]> = [['TE', 1270], ['TE', 1550], ['TE', 1631], ['TM', 1250], ['TM', 1350], ['TM', 1510]];
  for (const [pol, nm] of pts) {
    for (const level of [0, 1, 2]) out.push({ kind: 'mesh', level, ...strip(await bound(pol, nm, { level })) });
    for (const f of [1.5, 2]) out.push({ kind: 'window', factor: f, ...strip(await bound(pol, nm, { params: { Wx: 2 * f, Wt: 1.5 * f, Wb: 2 * f } })) });
  }
  // independent check of the energy formula: n_g = n_eff - lambda dn_eff/dlambda, with the smooth silicon equation as index
  const smooth = (s: Any, nm: number) => { s.materials[0].override = { n: nLib('silicon', nm, { alternative: 'li1980_eq22', T: 293 }) }; };
  for (const [pol, nm] of pts) {
    const c = await bound(pol, nm, { edit: smooth }), a = await bound(pol, nm - 5, { edit: smooth }), b = await bound(pol, nm + 5, { edit: smooth });
    out.push({ kind: 'finite-difference', pol, lambda_nm: nm, ng_energy: c.ng, ng_difference: c.neff - nm * (b.neff - a.neff) / 10 });
  }
  save('results-convergence.json', { run_at: new Date().toISOString(), rows: out });
} else if (stage === 'sensitivity') {
  const cot85 = 1 / Math.tan(85 * Math.PI / 180);
  const dn = (d: number) => (s: Any, nm: number) => { s.materials[0].override = { n: nLib('silicon', nm) + d }; };
  const cases: Array<[string, Opt]> = [
    ['base', {}],
    ['width -10 nm', { params: { w_core: 515 } }], ['width +10 nm', { params: { w_core: 535 } }],
    ['height -5 nm', { params: { t_core: 221 } }], ['height +5 nm', { params: { t_core: 231 } }],
    ['silicon index -0.01', { edit: dn(-0.01) }], ['silicon index +0.01', { edit: dn(0.01) }],
    ['sidewall 85 deg, 525 nm at half height', { params: { cot_wall: cot85 } }],
    ['sidewall 85 deg, 525 nm at the top', { params: { cot_wall: cot85, w_core: 525 + 226 * cot85 } }],
    ['sidewall 85 deg, 525 nm at the bottom', { params: { cot_wall: cot85, w_core: 525 - 226 * cot85 } }],
    ['25 nm oxide mask left', { params: { t_mask: 25 }, edit: (s) => { s.materials[3].ref = 'materials/sio2-thermal-oxide'; } }],
    ['50 nm oxide mask left', { edit: (s) => { s.materials[3].ref = 'materials/sio2-thermal-oxide'; } }],
    ['oxide eps 2.13 constant (paper model)', { edit: (s) => { s.materials[1].override = { n: Math.sqrt(2.13) }; s.physics[0].settings.dispersion.dndlambda = { sio2: { value: 0, unit: '1/m' } }; } }],
    ['no material dispersion', { edit: (s) => { s.physics[0].settings.dispersion = false; } }],
  ];
  const out: Any[] = [];
  const base = new Map<string, number>();
  for (const [name, o] of cases) for (const [pol, nm] of [['TE', 1270], ['TE', 1550], ['TE', 1631], ['TM', 1250], ['TM', 1300], ['TM', 1350], ['TM', 1510]] as Array<['TE' | 'TM', number]>) {
    try {
      const r = strip(await bound(pol, nm, o));
      if (name === 'base') base.set(pol + nm, r.ng);
      out.push({ case: name, change: r.ng / base.get(pol + nm)! - 1, ...r });
    } catch (e) { console.log(`${name} ${pol} ${nm}: ${(e as Error).message}`); out.push({ case: name, pol, lambda_nm: nm, error: (e as Error).message }); }
  }
  save('results-sensitivity.json', { run_at: new Date().toISOString(), rows: out });
} else if (stage === 'leakage') {
  const out: Any[] = [];
  for (const nm of [1300, 1400, 1450, 1500, 1550, 1600]) for (const level of nm === 1500 ? [0, 1] : [0]) {
    const b = await bound('TM', nm);
    const s = load('setup-leakage.yaml');
    s.params.lambda0.value = nm / 1000;
    s.studies[0].settings.neffShift = b.neff + 0.005;
    const ctx: Any = await prepareRun({ spec: s, hFactor: 2 ** -level } as Any);
    const sol: Any = await (registry as Any)['em-modes'].run(ctx);
    const v = (n: string, k: number) => sol.scalars[`${n}_${k}`]?.value ?? null;
    const modes = Array.from(sol.steps.values as Float64Array, (x, k) => ({ neff: x, ng: v('ng', k), te_fraction: v('teFraction', k), loss_dB_per_cm: v('lossDbPerM', k) === null ? null : v('lossDbPerM', k) / 100, pml_fraction: v('pmlFraction', k) }));
    out.push({ lambda_nm: nm, level, bound_neff: b.neff, bound_ng: b.ng, dof: sol.stats.dof, modes });
    console.log(nm, level, b.neff.toFixed(4), JSON.stringify(modes));
  }
  save('results-leakage.json', { run_at: new Date().toISOString(), rows: out });
} else throw new Error('stage: freeze | base | convergence | sensitivity | leakage');
