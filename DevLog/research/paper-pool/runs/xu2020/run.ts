// Repeats the xu2020 blind run with the repo engine. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/xu2020/run.ts <stage>
// stages: known | freeze (hash the inputs, once, before the first device run) | base | convergence | sensitivity | hand
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { defaultLibrary } from '../../../../../packages/materials/src/node.ts';

type Any = any;
const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const load = (f: string): Any => parseYaml(readFileSync(HERE + f, 'utf8')).data;
const save = (f: string, d: unknown) => writeFileSync(HERE + f, JSON.stringify(d, null, 1) + '\n');
const NE = ((defaultLibrary() as Any).getProperty('linbo3-congruent', 'n', { lambda: 1.55e-6 }).value as Any).par as number;

/** Pockels coefficients (pm/V) and relative permittivity, always changed together. */
const LN = (r33: number, r13: number, r22: number, r51: number, perp: number, par: number) => ({ r: { r13, r22, r33, r51 }, eps: { perp, par } });
const SETS = {
  main: LN(28.4, 8.3, 5.1, 29.0, 85.2, 28.7),
  a_clamped_1550: LN(28.0, 7.4, 2.7, 16.4, 44.3, 27.9),
  b_library_unclamped: LN(32.2, 10.0, 6.81, 32, 85.2, 28.7),
  c_library_clamped: LN(30.8, 8.6, 3.4, 28, 44.3, 27.9),
  d_r33_27: LN(27, 8.3, 5.1, 29.0, 85.2, 28.7),
  d_r33_29: LN(29, 8.3, 5.1, 29.0, 85.2, 28.7),
};
interface Opt { file?: string; set?: ReturnType<typeof LN>; params?: Record<string, number>; level?: number; edit?: (s: Any) => void }

async function run(name: string, o: Opt = {}): Promise<Any> {
  const s = load(o.file ?? 'setup.yaml');
  for (const [k, v] of Object.entries(o.params ?? {})) { if (!s.params[k]) throw new Error(`no parameter ${k}`); s.params[k] = { ...s.params[k], value: v }; }
  if (o.set) { const m = s.materials.find((x: Any) => x.id === 'LN'); m.override.eps_r.components = o.set.eps; m.override.r_eo.components = o.set.r; }
  o.edit?.(s);
  const t0 = performance.now();
  const ctx: Any = await prepareRun({ spec: s, physicsId: 'ewg', hFactor: 2 ** -(o.level ?? 0) } as Any);
  const sol: Any = await runStudy(ctx);
  const v = (n: string) => sol.scalars[`ewg.${n}`]?.value ?? null;
  const modes = Array.from(sol.steps.values as Float64Array, (neff, k) => ({ neff, te: v(`teFraction_${k}`), dA: v(`dneffdV_${k}`), dA_direct: v(`dneffdVdirect_${k}`), dB: v(`dneffdVB_${k}`), VpiL_Vcm: v(`VpiL_${k}`) * 100 }));
  const target = s.studies[0].settings.neffShift as number | undefined;   // known-answer case only: nearest mode
  const te = modes.map((m, k) => ({ ...m, k })).filter((m) => m.te > 0.5).sort((a, b) => (target ? Math.abs(a.neff - target) - Math.abs(b.neff - target) : b.neff - a.neff))[0];
  if (!te) throw new Error(`${name}: no TE mode: ${JSON.stringify(modes)}`);
  const r = { name, level: o.level ?? 0, ...(o.params ? { params: o.params } : {}), ...te, Vpi_7p5mm_V: te.VpiL_Vcm / 0.75, Vpi_13mm_V: te.VpiL_Vcm / 1.3, stats: sol.stats.byPhysics, seconds: (performance.now() - t0) / 1000, modes, notes: [...ctx.notes, ...(sol.notes ?? [])], ln: ctx.materials.LN };
  console.log(`${name} L${r.level}: mode ${te.k} neff ${te.neff.toFixed(6)} te ${te.te.toFixed(4)} dA ${te.dA.toExponential(5)} direct ${te.dA_direct?.toExponential(5)} dB ${te.dB?.toExponential(5)} VpiL ${te.VpiL_Vcm.toFixed(5)} V cm; ${r.seconds.toFixed(1)} s, rss ${(process.memoryUsage().rss / 2 ** 20).toFixed(0)} MB`);
  return r;
}
const slim = ({ notes: _n, ln: _l, stats, modes: _m, ...x }: Any) => ({ ...x, dof: { es: stats.es?.dof, ewg: stats.ewg?.dof } });
const change = (rows: Any[]) => rows.map((r) => ({ ...r, change: r.VpiL_Vcm / rows[0].VpiL_Vcm - 1 }));
/** overlap factor implied by a simulated VpiL: VpiL = lambda g / (2 n_e^3 r33 G) */
const implied = (VpiL_Vcm: number, r33: number, g = 7e-6, lam = 1.55e-6) => (lam * g) / (2 * NE ** 3 * r33 * 1e-12 * VpiL_Vcm / 100);

const stage = process.argv[2];
if (stage === 'known') {
  const rows: Any[] = [];
  for (const level of [0, 1]) {
    const r = await run('known', { file: 'setup-known.yaml', level });
    const neff = Math.sqrt(NE ** 2 - (1.55 / 2) ** 2), dA = -(NE ** 4) * 28.4e-12 / (2 * neff) / 2e-6;
    // sign: crystal z points along +x or -x by the frame rule; magnitude compared, sign reported
    const VpiL = 1.55e-6 / (4 * Math.abs(dA)) * 100;
    rows.push({ ...slim(r), closed_form: { neff, abs_dA: Math.abs(dA), VpiL_Vcm: VpiL, VpiL_with_ne3: 1.55e-6 * 2e-6 / (2 * NE ** 3 * 28.4e-12) * 100 }, error: { neff: r.neff / neff - 1, dA: Math.abs(r.dA / dA) - 1, dA_direct: Math.abs(r.dA_direct / dA) - 1, arms: r.dB / r.dA + 1, VpiL: r.VpiL_Vcm / VpiL - 1 } });
    console.log(rows.at(-1).closed_form, rows.at(-1).error);
  }
  save('results-known.json', { run_at: new Date().toISOString(), rows });
} else if (stage === 'freeze') {
  if (existsSync(HERE + 'frozen.json')) throw new Error('frozen.json exists: inputs are already frozen');
  const own = ['setup.yaml', 'setup-known.yaml', 'ASSUMPTIONS.md', 'run.ts'].map((f) => [f, HERE + f]);
  const lib = ['DevLog/research/paper-pool/runs/blind/xu2020-thick-film-iq-arm.yaml', 'materials/linbo3-congruent.yaml', 'materials/sio2-thermal-oxide.yaml', 'materials/silicon.yaml'].map((f) => [f, ROOT + f]);
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: Object.fromEntries([...own, ...lib].map(([n, p]) => [n, createHash('sha256').update(readFileSync(p!)).digest('hex')])) });
} else if (stage === 'base') {
  if (existsSync(HERE + 'results-base.json')) throw new Error('results-base.json exists: the first result is kept');
  const rows: Any[] = [];
  for (const [k, set] of Object.entries(SETS)) { const r = await run(k, { set }); rows.push(rows.length ? { ...slim(r), modes: r.modes, ln: r.ln } : { ...slim(r), modes: r.modes, ln: r.ln, notes: r.notes }); }
  save('results-base.json', { run_at: new Date().toISOString(), rows });
  writeFileSync(HERE + 'results-base.csv', 'run,r33_pm_V,eps_perp,eps_par,neff,VpiL_V_cm,Vpi_7.5mm_V,Vpi_13mm_V\n' + rows.map((r) => [r.name, (SETS as Any)[r.name].r.r33, (SETS as Any)[r.name].eps.perp, (SETS as Any)[r.name].eps.par, r.neff.toFixed(6), r.VpiL_Vcm.toFixed(5), r.Vpi_7p5mm_V.toFixed(4), r.Vpi_13mm_V.toFixed(4)].join(',')).join('\n') + '\n');
} else if (stage === 'convergence') {
  const rows: Any[] = [];
  const go = async (n: string, o: Opt) => { rows.push(slim(await run(n, o))); };
  await go('base', {});
  await go('coarse mesh', { level: -1 });
  await go('fine mesh', { level: 1 });
  await go('optical window 14 x 8 um', { params: { winW: 14, winH: 8 } });
  await go('optical window 18 x 9 um', { params: { winW: 18, winH: 9 } });
  await go('static domain half size', { params: { Wd: 500, Hd: 250 } });
  await go('static domain double size', { params: { Wd: 2000, Hd: 1000 } });
  save('results-convergence.json', { run_at: new Date().toISOString(), rows: change(rows) });
} else if (stage === 'sensitivity') {
  const rows: Any[] = [];
  const go = async (n: string, o: Opt) => { rows.push(slim(await run(n, o))); };
  const mat = (id: string, f: (m: Any) => void) => (s: Any) => f(s.materials.find((m: Any) => m.id === id));
  await go('base', {});
  for (const x of [2, 3]) await go(`buried oxide ${x} um`, { params: { t_box: x }, edit: x === 2 ? (s) => { s.params.winH.value = 3.9; } : undefined });
  await go('substrate permittivity 3.9 (stands for quartz)', { edit: mat('Si', (m) => { delete m.ref; delete m.T; m.override = { n: 1.444, eps_r: 3.9 }; }) });
  await go('0.8 um oxide in the gaps', { edit: mat('Cover', (m) => { m.ref = 'materials/sio2-thermal-oxide'; delete m.override; }) });
  for (const x of [1.53, 1.57]) await go(`wavelength ${x} um`, { params: { lambda0: x } });
  for (const x of [6.8, 7.2]) await go(`gap ${x} um`, { params: { g: x } });
  for (const x of [590, 610]) await go(`film ${x} nm, same etch depth`, { params: { t_film: x, t_slab: x - 300 } });
  for (const x of [290, 310]) await go(`etch depth ${600 - x} nm`, { params: { t_slab: x } });
  const p = await run('ribs 0.3 um away from the signal', { params: { off: 0.3 } }), m = await run('ribs 0.3 um towards the signal', { params: { off: -0.3 } });
  rows.push(slim(p), slim(m));
  const V = 1.55e-6 / (2 * (Math.abs(p.dA) + Math.abs(m.dA))) * 100;
  rows.push({ name: 'both ribs shifted 0.3 um the same way (from the two rows above)', VpiL_Vcm: V, Vpi_7p5mm_V: V / 0.75, Vpi_13mm_V: V / 1.3 });
  for (const x of [28, 30.8]) await go(`r33 ${x} pm/V only`, { set: LN(x, 8.3, 5.1, 29.0, 85.2, 28.7) });
  await go('electrodes as ideal conductors in the mode', { edit: (s) => {
    const e = s.physics.find((q: Any) => q.id === 'ewg');
    e.select = e.select.filter((d: string) => !/sig|gnd/.test(d));
    e.bcs.push({ id: 'metal', type: 'pec', select: ['bnd:sig.right', 'bnd:sig.bottom', 'bnd:sig.top', 'bnd:gnd_r.left', 'bnd:gnd_r.bottom', 'bnd:gnd_r.top'] });
  } });
  save('results-sensitivity.json', { run_at: new Date().toISOString(), rows: change(rows) });
} else if (stage === 'hand') {
  const base = JSON.parse(readFileSync(HERE + 'results-base.json', 'utf8')).rows as Any[];
  const rows = base.map((r) => { const r33 = (SETS as Any)[r.name].r.r33; const one = 1.55e-6 * 7e-6 / (2 * NE ** 3 * r33 * 1e-12) * 100; return { name: r.name, n_e: NE, r33, VpiL_overlap_1_Vcm: one, Vpi_7p5mm_V: one / 0.75, Vpi_13mm_V: one / 1.3, overlap_implied_by_simulation: implied(r.VpiL_Vcm, r33) }; });
  console.table(rows);
  save('results-hand.json', { run_at: new Date().toISOString(), formula: 'VpiL = lambda g / (2 n_e^3 r33 overlap)', rows });
} else throw new Error('stage: known | freeze | base | convergence | sensitivity | hand');
