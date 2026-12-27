// Repeats the pilot. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/ingerly2019/run.ts
// Reads setup.yaml and cases.yaml, writes results.json and results.csv next to this file.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';

const here = new URL('./', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const setupText = read('setup.yaml'), casesText = read('cases.yaml');
const base = parseYaml(setupText).data as any, cs = parseYaml(casesText).data as any;
const EPS0 = 8.8541878128e-12;
const D: number[] = cs.diameters_um;
const started = new Date(), t00 = performance.now();
const log = (s: string) => console.log(`${new Date().toISOString()} ${s}`);
const notes = new Set<string>();

type Opt = { t_ox_um?: number; t_b_um?: number; T_cu_K?: number; calib_fF?: number; barrier_is_copper?: boolean };
let epsR = NaN;
const calib = (CfF: number, L = 75e-6) => { const rh = cs.calibration.D_um / 2; return rh * (1 - Math.exp((-2 * Math.PI * EPS0 * epsR * L) / (CfF * 1e-15))); };

async function solve(d: number, o: Opt, h: number) {
  const spec = structuredClone(base);
  const tb = o.t_b_um ?? cs.baseline.t_b_um;
  const tox = o.t_ox_um ?? calib(o.calib_fF ?? cs.calibration.C_fF);
  spec.params.D.value = d; spec.params.t_ox.value = tox; spec.params.t_b.value = tb;
  const cu = spec.materials[0], ta = spec.materials[1];
  cu.T.value = o.T_cu_K ?? cs.baseline.T_cu_K;
  if (o.barrier_is_copper) { ta.ref = cu.ref; ta.T = structuredClone(cu.T); }
  const t0 = performance.now();
  const pr = await prepareRun({ spec, physicsId: 'ec', studyId: 'std_r', hFactor: h });
  const sr = await runStudy(pr) as any;
  const pc = await prepareRun({ spec, physicsId: 'es', studyId: 'std_c', hFactor: h });
  const sc = await runStudy(pc) as any;
  for (const n of [...pr.notes, ...pc.notes]) notes.add(n);
  const sCu = pr.materials.copper!.sigma!, sTa = o.barrier_is_copper ? sCu : pr.materials.tantalum!.sigma!, er = pc.materials.oxide!.eps_r!;
  const L = 75e-6, rh = (d / 2) * 1e-6, ri = rh - tox * 1e-6, rc = ri - tb * 1e-6;
  return {
    D_um: d, h_factor: h, t_ox_um: tox, t_b_um: tb, rho_cu_ohm_m: 1 / sCu, rho_ta_ohm_m: 1 / sTa, eps_r: er,
    R_mohm: sr.scalars.R_via.value * 1e3, C_fF: sc.scalars.C_metal_metal.value * 1e15,
    R_closed_mohm: 1e3 * L / (Math.PI * (sCu * rc ** 2 + sTa * (ri ** 2 - rc ** 2))),
    C_closed_fF: 1e15 * (2 * Math.PI * EPS0 * er * L) / Math.log(rh / ri),
    dof_R: sr.stats.dof, dof_C: sc.stats.dof, ms: Math.round(performance.now() - t0),
  };
}

// permittivity of the liner from materials/, needed for the calibration
epsR = (await prepareRun({ spec: structuredClone(base), physicsId: 'es', studyId: 'std_c' })).materials.oxide!.eps_r!;
log(`liner eps_r ${epsR}; calibrated thickness ${calib(cs.calibration.C_fF).toFixed(5)} um`);

const conv = [];
for (const h of cs.levels) for (const d of D) { const r = await solve(d, {}, h); conv.push(r); log(`baseline D=${d} h=${h} R=${r.R_mohm.toFixed(6)} (closed ${r.R_closed_mohm.toFixed(6)}) mohm C=${r.C_fF.toFixed(6)} (closed ${r.C_closed_fF.toFixed(6)}) fF dof ${r.dof_R}/${r.dof_C} ${r.ms} ms`); }
const at = (h: number) => conv.filter((r) => r.h_factor === h);
const fin = at(cs.levels.at(-1)), prev = at(cs.levels.at(-2));
const pct = (a: number, b: number) => 100 * (a / b - 1);
const row = (q: string, d: number | string, meas: number, sim: number, closed: number, lim: number | null) =>
  ({ quantity: q, D_um: d, measured: meas, simulated: sim, closed_form: closed, error_pct: pct(sim, meas), limit_pct: lim, verdict: lim === null ? 'calibration' : Math.abs(pct(sim, meas)) <= lim ? 'pass' : 'miss' });
const T = cs.targets;
const rows = [
  ...fin.map((r, i) => row('R_mohm', D[i]!, T.R_mohm.measured[i], r.R_mohm, r.R_closed_mohm, T.R_mohm.limit_pct[i])),
  ...fin.map((r, i) => row('C_fF', D[i]!, T.C_fF.measured[i], r.C_fF, r.C_closed_fF, T.C_fF.limit_pct[i])),
  row('C13_over_C7', '13/7', T.C13_over_C7.measured, fin[3]!.C_fF / fin[0]!.C_fF, fin[3]!.C_closed_fF / fin[0]!.C_closed_fF, T.C13_over_C7.limit_pct),
];
const change = fin.map((r, i) => ({ D_um: D[i], R_pct: pct(prev[i]!.R_mohm, r.R_mohm), C_pct: pct(prev[i]!.C_fF, r.C_fF) }));
const converged = change.every((c) => Math.max(Math.abs(c.R_pct), Math.abs(c.C_pct)) <= cs.convergence_limit_pct);
for (const r of rows) log(`${r.quantity} ${r.D_um}: measured ${r.measured} sim ${r.simulated.toFixed(3)} error ${r.error_pct.toFixed(1)} % limit ${r.limit_pct ?? '-'} ${r.verdict}`);
log(`converged ${converged}`);

const sens = [];
for (const s of cs.sensitivity) {
  const pts = []; for (const d of D) pts.push(await solve(d, s, cs.levels[1]));
  const v = { id: s.id, note: s.note, t_ox_um: pts[0]!.t_ox_um, R_mohm: pts.map((p) => p.R_mohm), C_fF: pts.map((p) => p.C_fF), ratio: pts[3]!.C_fF / pts[0]!.C_fF,
    R_error_pct: pts.map((p, i) => pct(p.R_mohm, T.R_mohm.measured[i])), C_error_pct: pts.map((p, i) => pct(p.C_fF, T.C_fF.measured[i])) };
  sens.push(v);
  log(`${s.id} t_ox ${v.t_ox_um.toFixed(3)} R_err ${v.R_error_pct.map((x) => x.toFixed(1)).join(' ')} C_err ${v.C_error_pct.map((x) => x.toFixed(1)).join(' ')} ratio ${v.ratio.toFixed(3)}`);
}
// Diagnosis added after the first result, closed form only, no effect on the verdicts: the constant liner thickness
// each measured capacitance would need on its own, and the "C proportional to diameter" null model from the 9 um point.
const diagnosis = D.map((d, i) => ({ D_um: d, liner_needed_um: (d / 2) * (1 - Math.exp((-2 * Math.PI * EPS0 * epsR * 75e-6) / (T.C_fF.measured[i] * 1e-15))),
  null_model_C_fF: (cs.calibration.C_fF * d) / cs.calibration.D_um, null_model_error_pct: pct((cs.calibration.C_fF * d) / cs.calibration.D_um, T.C_fF.measured[i]) }));
for (const g of diagnosis) log(`diagnosis D=${g.D_um} liner needed ${g.liner_needed_um.toFixed(3)} um; null model ${g.null_model_C_fF.toFixed(1)} fF ${g.null_model_error_pct.toFixed(1)} %`);
const sha = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
const out = { started: started.toISOString(), runtime_s: (performance.now() - t00) / 1e3, node: process.version, setup_sha256: sha(setupText), cases_sha256: sha(casesText), rows, converged, change_last_refinement: change, convergence: conv, sensitivity: sens, diagnosis, engine_notes: [...notes] };
writeFileSync(new URL('results.json', here), JSON.stringify(out, null, 1) + '\n');
writeFileSync(new URL('results.csv', here), ['quantity,D_um,measured,simulated,closed_form,error_pct,limit_pct,verdict', ...rows.map((r) => Object.values(r).map((x) => x ?? '').join(','))].join('\n') + '\n');
log(`done in ${out.runtime_s.toFixed(1)} s`);
