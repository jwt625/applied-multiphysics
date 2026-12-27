// SPDX-License-Identifier: GPL-3.0-or-later
// Repeats the jacques2019 pilot. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/jacques2019/run.mjs <group> [...group]
// groups: metal-first metal doped metal-die doped-die metal-step doped-step extra (each writes <group>.csv here)
import { readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { evalAverage, evalPoint, cutPoints } from '../../../../../packages/post/src/index.ts';

const here = new URL('./', import.meta.url);
const load = (dev) => parseYaml(readFileSync(new URL(`${dev}.yaml`, here), 'utf8')).data;
const FIELDS = ['case', 'level', 'dof', 'neff', 'dneff', 'Ppi_mW', 'dT_core_K', 'dT_heater_K', 'Q_W_per_m', 'te_fraction', 'ms'];

/** One run: params overrides {name: [value, unit]}, level k = k nested halvings of the mesh. */
async function run(dev, over = {}, level = 0, studyId = 'mode', edit) {
  const spec = load(dev);
  for (const [k, [value, unit]] of Object.entries(over)) {
    if (!spec.params[k]) throw new Error(`no parameter ${k}`);
    spec.params[k] = { ...spec.params[k], value, ...(unit ? { unit } : {}) };
  }
  if (edit) edit(spec);
  const t0 = performance.now();
  const ctx = await prepareRun(spec, { physicsId: studyId === 'mode' ? 'ewg' : 'ht', studyId, hFactor: 2 ** -level });
  const sol = await runStudy(ctx);
  return { ctx, sol, ms: Math.round(performance.now() - t0) };
}
const avg = (r, ids, o = {}) => evalAverage(r.sol, 'ht.T', { kind: 'domain', ids }, { mesh: r.ctx.mesh, ...o }).value;
const sc = (r, n) => (r.sol.scalars[n] ?? r.sol.scalars[`ewg.${n}`] ?? r.sol.scalars[`ht.${n}`])?.value;

async function steady(dev, name, over, level, edit) {
  const r = await run(dev, over, level, 'mode', edit);
  const hot = dev === 'metal' ? ['dom:heater'] : ['dom:npp_l', 'dom:npp_r'];
  const T0 = over.T_ref ? over.T_ref[0] : 300;
  const row = { case: name, level, dof: r.sol.stats.dof, neff: sc(r, 'neff_0'), dneff: sc(r, 'dneff_0'), Ppi_mW: sc(r, 'Ppi_0') * 1e3,
    dT_core_K: avg(r, ['dom:core']) - T0, dT_heater_K: avg(r, hot) - T0, Q_W_per_m: sc(r, 'Q_total'), te_fraction: sc(r, 'teFraction_0'), ms: r.ms };
  console.log(JSON.stringify(row));
  return { r, row };
}
const csv = (file, rows, fields = FIELDS) => writeFileSync(new URL(file, here), `${fields.join(',')}\n${rows.map((r) => fields.map((f) => (String(r[f] ?? '').includes(',') ? `"${r[f]}"` : r[f] ?? '')).join(',')).join('\n')}\n`);

const groups = {
  'metal-first': async () => {
    const { r, row } = await steady('metal', 'first', {}, 0);
    console.log(Object.entries(r.sol.scalars).map(([k, v]) => `${k}=${v.value} ${v.unit}`).join('\n'));
    console.log(r.sol.fields.map((f) => f.name).join(' '), '\n', [...(r.ctx.notes ?? []), ...(r.sol.notes ?? [])].join('\n '));
    csv('metal-first.csv', [row]);
  },
};
const U = 'um';
/** Mesh levels, thermal and optical window, then one input at a time over the record's ranges. */
async function sweep(dev) {
  const rows = [];
  const add = async (name, over = {}, level = 1) => { rows.push((await steady(dev, name, over, level)).row); csv(`${dev}.csv`, rows); };
  for (const l of [0, 1, 2]) await add('baseline', {}, l);
  await add('window W 80 um', { W: [80, U] });
  await add('window W 160 um', { W: [160, U] });
  await add('window H 36 um', { H_win: [36, U] });
  await add('window W 80 H 36 um', { W: [80, U], H_win: [36, U] });
  await add('window W 160 H 72 um', { W: [160, U], H_win: [72, U] });
  await add('optical window +1 um wide', { wx: [dev === 'metal' ? 5 : 7, U] });
  await add('optical window 1.9 um above and below', { wy: [1.9, U] });
  if (dev === 'metal') { await add('TiN 50 nm', { t_h: [0.05, U] }); await add('TiN 200 nm', { t_h: [0.2, U] }); }
  else await add('N++ strips 220 nm thick', { t_n: [0.22, U] });
  await add('top oxide 0.5 um', { t_top: [0.5, U] });
  await add('top oxide 3 um', { t_top: [3, U] });
  await add('oxide dn/dT 0', { dndT_ox: [0, '1/K'] });
  await add('oxide n 1.55 as printed', { n_ox: [1.55, '1'] });
  await add('silicon dn/dT 1.818e-4 (materials/)', { dndT_si: [1.8181439688454373e-4, '1/K'] });
  await add('core film k 148', { k_core: [148, 'W/(m*K)'] });
  await add('top surface insulated (h 0.001)', { h_air: [0.001, 'W/(m^2*K)'] });
}
/** 725 um die on a 300 K chuck, wide model; P_pi against arm pitch with the second arm heated through the die. */
async function die(dev) {
  const u = await steady(dev, 'uniform 1 K', { T_sink: [301, 'K'], P_h: [1e-9, 'mW'] }, 1);
  const perK = u.row.dneff / u.row.dT_core_K, rows = [];
  for (const [name, t_sub, W, level] of [['die 725 um', 725, 4000, 0], ['die 725 um', 725, 4000, 1], ['die 725 um', 725, 4000, 2], ['die 300 um', 300, 4000, 1], ['die 750 um', 750, 4000, 1], ['die 725 um, model width 2000 um', 725, 2000, 1], ['die 725 um, model width 8000 um', 725, 8000, 1]]) {
    const { r, row } = await steady(dev, name, { t_sub: [t_sub, U], W: [W, U] }, level, (s) => { s.mesh.size.hmax = '40 um'; });
    for (const pitch of [50, 100, 150, 200]) {
      const dT = evalPoint(r.sol, 'ht.T', [[pitch * 1e-6, 0.11e-6]], { mesh: r.ctx.mesh }).values[0] - 300;
      row[`dT_arm2_${pitch}um_K`] = dT;
      row[`Ppi_pitch${pitch}_mW`] = row.Ppi_mW * row.dneff / (row.dneff - perK * dT);
    }
    rows.push(row);
    csv(`${dev}-die.csv`, rows, [...FIELDS, ...[50, 100, 150, 200].flatMap((p) => [`dT_arm2_${p}um_K`, `Ppi_pitch${p}_mW`])]);
  }
}
/** First time at which y (rising 0 to 1) reaches v, linear interpolation. */
const cross = (t, y, v) => { const i = y.findIndex((x) => x >= v); return i < 1 ? NaN : t[i - 1] + (t[i] - t[i - 1]) * (v - y[i - 1]) / (y[i] - y[i - 1]); };
/** Step response of the mean core temperature, phase taken proportional to it, transmission swing of exactly pi. */
async function step(dev) {
  const rows = [], C = 1 - Math.exp(-1);
  for (const [name, level, dt, over] of [['baseline', 0, 0.1, {}], ['baseline', 0, 0.05, {}], ['baseline', 0, 0.025, {}], ['baseline', 1, 0.05, {}],
    ['window W 80 H 36 um', 0, 0.05, { W: [80, U], H_win: [36, U] }], ['top oxide 0.5 um', 0, 0.05, { t_top: [0.5, U] }], ['top oxide 3 um', 0, 0.05, { t_top: [3, U] }]]) {
    const n = Math.round(100 / dt), keep = [];
    for (let i = 0; i <= n; i++) if (i * dt <= 20 || i % Math.round(1 / dt) === 0) keep.push(i);
    const r = await run(dev, over, level, 'step', (s) => { const st = s.studies.find((x) => x.id === 'step').settings; st.dt = `${dt} us`; st.stop = '100 us'; st.output = keep.map((i) => `${+(i * dt).toFixed(6)} us`); });
    const t = Array.from(r.sol.steps.values, (x) => x * 1e6), T = t.map((_, k) => avg(r, ['dom:core'], { step: k }) - 300);
    const end = T.at(-1), s = T.map((x) => x / end), I = s.map((x) => (1 - Math.cos(Math.PI * x)) / 2);
    const row = { case: name, level, dt_us: dt, dof: r.sol.stats.dof, dT_end_K: end, tau_temperature_us: cross(t, s, C), tau_transmission_us: cross(t, I, C), t10_90_transmission_us: cross(t, I, 0.9) - cross(t, I, 0.1), ms: r.ms };
    console.log(JSON.stringify(row)); rows.push(row);
    csv(`${dev}-step.csv`, rows, Object.keys(row));
    if (level === 1) csv(`${dev}-step-curve.csv`, t.map((x, k) => ({ t_us: x, dT_core_K: T[k], transmission_normalised: I[k] })), ['t_us', 'dT_core_K', 'transmission_normalised']);
  }
}
/** Added after the first results, from facts found in the paper that the record does not hold; not graded. */
groups.extra = async () => {
  const rows = [];
  const add = async (dev, name, over) => { rows.push((await steady(dev, `${dev}: ${name}`, over, 1)).row); csv('extra.csv', rows); };
  await add('metal', 'TiN 2.0 um wide (paper model 23.9 mW)', { w_h: [2, U] });
  await add('metal', 'silica dn/dT 1.0e-5 (paper)', { dndT_ox: [1e-5, '1/K'] });
  await add('doped', 'silica dn/dT 1.0e-5 (paper; paper model 25.5 mW)', { dndT_ox: [1e-5, '1/K'] });
  await add('metal', 'TiN 34 nm (from 0.54 kohm, 2.3e6 S/m, one 320 um strip)', { t_h: [0.034, U] });
  await add('metal', 'low corner: TiN 50 nm, top oxide 0.5 um', { t_h: [0.05, U], t_top: [0.5, U] });
  await add('metal', 'high corner: TiN 200 nm, top oxide 3 um', { t_h: [0.2, U], t_top: [3, U] });
};
for (const d of ['metal', 'doped']) { groups[d] = () => sweep(d); groups[`${d}-die`] = () => die(d); groups[`${d}-step`] = () => step(d); }
for (const g of process.argv.slice(2)) {
  if (!groups[g]) throw new Error(`unknown group ${g}: ${Object.keys(groups).join(', ')}`);
  await groups[g]();
}
