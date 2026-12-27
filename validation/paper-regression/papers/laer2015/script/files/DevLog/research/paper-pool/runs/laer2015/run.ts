// Repeats the run. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/laer2015/run.ts
// Reads setup.yaml and cases.yaml; writes results.json and widths.csv; first-result.json and frozen.txt only if absent.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { shapeTable, physGrad, physPoint, gatherX } from '../../../../../packages/physics/src/common/lagrange.ts';
import { triRule } from '../../../../../packages/physics/src/common/quad.ts';
import { rotateStiffness, stiffnessMatrix, eulerZXZ } from '../../../../../packages/physics/src/coupled/tensors.ts';

const here = new URL('./', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const write = (f: string, t: string) => writeFileSync(new URL(f, here), t);
const setupText = read('setup.yaml'), casesText = read('cases.yaml');
const base = parseYaml(setupText).data as any, cs = parseYaml(casesText).data as any;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const t00 = performance.now(), started = new Date().toISOString();
const log = (s: string) => console.log(`${new Date().toISOString()} ${s}`);
const notes = new Set<string>();
if (!existsSync(new URL('frozen.txt', here))) write('frozen.txt', `${started}\nsetup.yaml sha256 ${sha(setupText)}\ncases.yaml sha256 ${sha(casesText)}\n`);

type Case = { w?: number; h?: number; wp?: number; hp?: number; angle?: number; free?: boolean; libC?: boolean; iso?: boolean; axis100?: boolean; sub?: [number, number] };
const LIB = { C11: 165.64, C12: 63.94, C44: 79.51 };   // materials/silicon.yaml C (Hall 1967)
const RHO = 2329;                                      // materials/silicon.yaml rho, checked against the engine's value below

const closed = (w_nm: number, c: Case) => {
  const C = c.iso ? iso() : c.libC ? LIB : base.materials[0].override.C.components;
  const c11p = c.axis100 ? C.C11 : (C.C11 + C.C12 + 2 * C.C44) / 2;
  const v = (x: number) => Math.sqrt((x * 1e9) / RHO) / (2 * w_nm * 1e-9) / 1e9;
  return { plate: v(c11p - C.C12 ** 2 / C.C11), bulk: v(c11p) };
};

async function solve(c: Case, hf: number) {
  const s = structuredClone(base), P = s.params;
  for (const k of ['w', 'h', 'wp', 'hp'] as const) if (c[k] !== undefined) P[k].value = c[k];
  if (c.angle) P.ins.value = P.h.value / 2 / Math.tan((c.angle * Math.PI) / 180);
  const w = P.w.value, cf = closed(w, c);
  P.f_shift.value = cf.plate;
  const si = s.materials[0], solid = s.physics[0], F = s.geometry.features;
  if (c.libC) { delete si.override.C; delete s.provenance.values['materials.Si.override.C']; }
  if (c.iso) si.override.C = { symmetry: 'cubic', unit: 'GPa', components: iso() };
  if (c.axis100) s.couplings[0].settings.euler.value = [0, 0, 0];
  if (c.free) {
    F.splice(1, 1); s.materials.splice(1, 1); solid.select = ['dom:wire'];
    solid.bcs = [{ id: 'free', type: 'free', select: ['bnd:wire.e0', 'bnd:wire.e1', 'bnd:wire.e2', 'bnd:wire.e3'] }];
    s.mesh.refine = [{ select: ['dom:wire'], h: '20 nm' }];
  }
  if (c.sub) {
    P.sw = { value: c.sub[0], unit: 'nm' }; P.sd = { value: c.sub[1], unit: 'nm' };
    F.push({ id: 'sub', type: 'rect', settings: { size: ['sw', 'sd'], center: ['0 nm', '-hp - sd/2'] } });
    s.materials[1].select.push('dom:sub'); solid.select.push('dom:sub');
    solid.bcs[0].select = ['bnd:sub.left', 'bnd:sub.right', 'bnd:sub.bottom'];
    s.studies[0].settings.nModes = 40;
  }
  const t0 = performance.now();
  const pr = await prepareRun({ spec: s, physicsId: 'solid', studyId: 'eig', hFactor: hf });
  if (Math.abs(pr.materials.Si!.rho! / RHO - 1) > 1e-9) throw new Error(`rho ${pr.materials.Si!.rho}`);
  const sol = await runStudy(pr) as any;
  for (const n of [...pr.notes, ...(sol.notes ?? [])]) notes.add(n);
  const m = pr.mesh, rule = triRule(4), tab = shapeTable(m.cells.type, rule), k = tab.nn, nc = m.cells.domain.length;
  const wireDom = m.entities.domains.findIndex((d) => d.id === 'dom:wire');
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k), pt = new Float64Array(2);
  const freqs: number[] = Array.from(sol.steps.values as Float64Array, (f) => f / 1e9);
  const us = sol.fields.filter((f: any) => f.name === 'u');
  const modes = freqs.map((f, i) => {
    const u = us[i].data as Float64Array;
    let a = 0, m2 = 0, s2 = 0, mw = 0, mx = 0;
    for (let e = 0; e < nc; e++) {
      const inW = m.cells.domain[e] === wireDom, rho = inW ? RHO : pr.materials.Ox!.rho!;
      gatherX(m.nodes, 2, m.cells.conn, e, k, X);
      for (let q = 0; q < rule.n; q++) {
        const dA = rho * physGrad(tab, q, X, 2, G) * rule.wts[q]!;
        physPoint(tab, q, X, 2, pt);
        let ux = 0, uy = 0;
        for (let j = 0; j < k; j++) { const v = m.cells.conn[k * e + j]!, N = tab.N[q * k + j]!; ux += N * u[2 * v]!; uy += N * u[2 * v + 1]!; }
        m2 += dA * (ux * ux + uy * uy);
        if (inW) { const sh = Math.sin((Math.PI * pt[0]!) / (w * 1e-9)); a += dA * ux * sh; s2 += dA * sh * sh; mw += dA * (ux * ux + uy * uy); mx += dA * ux * ux; }
      }
    }
    return { f_GHz: f, score: (a * a) / (m2 * s2), wire_mass_share: mw / m2, ux_share: mx / mw };
  });
  const o = [...modes].sort((p, q) => q.score - p.score);
  return { case: c, h_factor: hf, w_nm: w, f_GHz: o[0]!.f_GHz, score: o[0]!.score, runner_up: { f_GHz: o[1]!.f_GHz, score: o[1]!.score }, mixed: o[1]!.score > o[0]!.score / 2,
    wire_mass_share: o[0]!.wire_mass_share, ux_share: o[0]!.ux_share, closed_plate_GHz: cf.plate, closed_bulk_GHz: cf.bulk, dof: sol.stats.dof, residual: sol.stats.residual, ms: Math.round(performance.now() - t0), modes };
}
// isotropic C from the library Hill E, nu (materials/silicon.yaml): written as a cubic tensor with C44 = G
function iso() { const E = 162.58, nu = 0.2231, l = (E * nu) / ((1 + nu) * (1 - 2 * nu)), g = E / (2 * (1 + nu)); return { C11: l + 2 * g, C12: l, C44: g }; }
const show = (t: string, r: any) => log(`${t}: f ${r.f_GHz.toFixed(5)} GHz score ${r.score.toFixed(3)} next ${r.runner_up.f_GHz.toFixed(3)} (${r.runner_up.score.toFixed(3)})${r.mixed ? ' MIXED' : ''} plate ${r.closed_plate_GHz.toFixed(3)} dof ${r.dof} ${r.ms} ms`);

// rotation check: stiffness in the model frame
const cc = base.materials[0].override.C.components, Cr = rotateStiffness(stiffnessMatrix('cubic', cc), eulerZXZ(...(base.couplings[0].settings.euler.value as [number, number, number])));
log(`model-frame C (GPa): C11 ${Cr[0]![0]!.toFixed(3)} C22 ${Cr[1]![1]!.toFixed(3)} C12 ${Cr[0]![1]!.toFixed(3)} C66 ${Cr[5]![5]!.toFixed(3)} C16 ${Cr[0]![5]!.toExponential(1)} C15 ${Cr[0]![4]!.toExponential(1)}`);

const conv = [];
for (const hf of cs.levels) {
  const r = await solve({}, hf); conv.push(r); show(`baseline h ${hf}`, r);
  if (hf === 1) { for (const q of r.modes) log(`   ${q.f_GHz.toFixed(3)} GHz score ${q.score.toFixed(4)}`); }
}
const change = conv.slice(1).map((r, i) => 100 * (conv[i]!.f_GHz / r.f_GHz - 1));
const converged = Math.abs(change.at(-1)!) <= cs.convergence_limit_pct;
log(`changes per refinement (%): ${change.map((x) => x.toExponential(2)).join(' ')} converged ${converged}`);
const L = cs.sweep_level, widths = [], pillars = [], sens = [];
for (const w of cs.widths_nm) { const r = await solve({ w }, L); widths.push(r); show(`w ${w}`, r); }
if (!existsSync(new URL('first-result.json', here)) && converged) write('first-result.json', JSON.stringify({ saved: new Date().toISOString(), setup_sha256: sha(setupText), cases_sha256: sha(casesText), run_sha256: sha(read('run.ts')), convergence: conv, widths }, null, 1) + '\n');
for (const wp of cs.pillar_widths_nm) { const r = await solve({ wp }, L); pillars.push(r); show(`pillar ${wp}`, r); }
const ref = conv.find((r) => r.h_factor === L)!;
for (const x of cs.sensitivity) { const { id, ...c } = x; const r = await solve(c, L); sens.push({ id, df_pct: 100 * (r.f_GHz / ref.f_GHz - 1), ...r }); show(`${id} (${(100 * (r.f_GHz / ref.f_GHz - 1)).toFixed(2)} %)`, r); }
const g = (id: string) => sens.find((s) => s.id === id)!.f_GHz;
const slopes = { df_dw_MHz_per_nm: (1e3 * (g('width +10 nm') - g('width -10 nm'))) / 20, df_dh_MHz_per_nm: (1e3 * (g('height +10 nm') - g('height -10 nm'))) / 20 };
log(`slopes ${JSON.stringify(slopes)}`);
const out = { started, runtime_s: (performance.now() - t00) / 1e3, node: process.version, setup_sha256: sha(setupText), cases_sha256: sha(casesText), converged, change_pct: change, slopes, convergence: conv, widths, pillars, sensitivity: sens, engine_notes: [...notes] };
write('results.json', JSON.stringify(out, null, 1) + '\n');
write('widths.csv', ['width_nm,f_sim_GHz,score,f_closed_plate_GHz,f_closed_bulk_GHz', ...widths.map((r) => [r.w_nm, r.f_GHz, r.score, r.closed_plate_GHz, r.closed_bulk_GHz].join(','))].join('\n') + '\n');
log(`done in ${out.runtime_s.toFixed(1)} s`);
