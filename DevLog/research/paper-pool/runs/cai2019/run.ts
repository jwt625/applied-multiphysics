// Repeats the cai2019 blind test with the repo engine. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/cai2019/run.ts <stage>
// stages: slab | freeze | base | convergence <width> <oxide> | tunnelling | sensitivity <width> (one process each, for memory)
// After the first result the last three stages were changed only in mesh level and splitting, to stay under 2 GB.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, registry } from '../../../../../packages/physics/src/index.ts';
import { defaultLibrary } from '../../../../../packages/materials/src/node.ts';
import { slabMode, type Stack } from './exact.ts';

type Any = any;
const HERE = fileURLToPath(new URL('.', import.meta.url)), ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const load = (f: string): Any => parseYaml(readFileSync(HERE + f, 'utf8')).data;
const save = (f: string, d: unknown) => writeFileSync(HERE + f, JSON.stringify(d, null, 1) + '\n');
const rss = () => Math.round(process.resourceUsage().maxRSS / 1024); // peak of the whole process, MB (maxRSS is in kB)
const clone = (o: Any) => JSON.parse(JSON.stringify(o));
const LAM = 1.55, SHIFT = 0.002;

async function solve(spec: Any, level: number, shift: number): Promise<Any> {
  spec.studies[0].settings.neffShift = shift;
  const ctx: Any = await prepareRun({ spec, hFactor: 2 ** -level } as Any);
  const sol: Any = await (registry as Any)['em-modes'].run(ctx);
  return { ctx, sol };
}
const props = (ctx: Any, id: string) => ctx.materials[id];

// ------------------------------------------------------------------ known-answer slab
interface SlabCase { name: string; ln: 'library' | [number, number]; cut: string; prop: string; pol: 'TE' | 'TM'; tBox: number; tFilm?: number; axis?: 'y' | 'x'; level?: number; strength?: number; top?: [number, number] }
async function slab(c: SlabCase): Promise<Any> {
  const s = load('setup-slab.yaml');
  const level = c.level ?? 1, tFilm = c.tFilm ?? 0.5;
  s.params.t_box.value = c.tBox; s.params.t_film.value = tFilm * 1000;
  if (c.top) { s.params.Wt.value = c.top[0]; s.params.Lt.value = c.top[1]; }
  const ph = s.physics[0];
  if (c.strength) ph.settings.pml[0].strength = c.strength;
  if (Array.isArray(c.ln)) s.materials[0].override = { n: { symmetry: 'uniaxial', components: { perp: c.ln[0], par: c.ln[1] } } };
  ph.settings.crystals = [{ material: 'LN', cut: c.cut, propagation: c.prop }];
  // TE (E along the uniform axis) needs PEC side walls, TM the natural condition
  if (c.pol === 'TM') ph.bcs = ph.bcs.filter((b: Any) => b.id !== 'sides');
  if (c.axis === 'x') {
    for (const f of s.geometry.features) { f.settings.size.reverse(); f.settings.center.reverse(); }
    const m: Any = { left: 'bottom', right: 'top', top: 'right', bottom: 'left' };
    for (const b of ph.bcs) b.select = b.select.map((x: string) => x.replace(/\.(\w+)$/, (_: string, e: string) => '.' + m[e]));
  }
  // lab axes of the crystal: which lab axis carries the c axis
  const cLab = c.cut === 'z' ? 'y' : c.prop === 'z' ? 'z' : 'x';
  const probe: Any = await prepareRun({ spec: clone(s), hFactor: 2 } as Any);
  const L = props(probe, 'LN'), no = L['n.perp'], ne = L['n.par'];
  const e = (ax: string) => (ax === cLab ? ne * ne : no * no);
  const st: Stack = { pol: c.pol, ln: { u: e(c.axis === 'x' ? 'y' : 'x'), s: e(c.axis === 'x' ? 'x' : 'y'), z: e('z') }, ox: props(probe, 'SiO2').n ** 2, air: props(probe, 'Air').n ** 2, tFilm, tBox: c.tBox, lambda: LAM };
  const ex = slabMode(st);
  const { sol } = await solve(s, level, ex.bound + SHIFT);
  const v = (n: string, k: number) => sol.scalars[`${n}_${k}`]?.value;
  const nm = sol.steps.values.length;
  let k = -1;
  for (let i = 0; i < nm; i++) if ((v('pmlFraction', i) ?? 0) < 0.5 && (k < 0 || Math.abs(v('neff', i) - ex.bound) < Math.abs(v('neff', k) - ex.bound))) k = i;
  const loss = v('lossDbPerM', k) / 100;
  const r = { ...c, level, n_o: no, n_e: ne, exact_neff: ex.n, engine_neff: v('neff', k), exact_loss_dB_per_cm: ex.lossDbPerCm, engine_loss_dB_per_cm: loss, relative_error: loss / ex.lossDbPerCm - 1, absolute_error_dB_per_cm: loss - ex.lossDbPerCm, residual: sol.stats.residual, dof: sol.stats.dof };
  console.log(`${c.name} ${c.pol} stack ${c.axis ?? 'y'} film ${tFilm} oxide ${c.tBox} level ${level} a ${c.strength ?? 3}: exact ${ex.lossDbPerCm.toExponential(4)} engine ${loss.toExponential(4)} dB/cm rel ${r.relative_error.toExponential(1)} dn ${(r.engine_neff - ex.n).toExponential(1)}`);
  return r;
}

// ------------------------------------------------------------------ rib
export interface Opt { p?: Record<string, number>; level?: number; edit?: (s: Any) => void; fields?: boolean }
const bare = (s: Any) => { const m = s.materials.find((x: Any) => x.id === 'LNsub'); m.ref = 'materials/sio2-thermal-oxide'; delete m.override; s.physics[0].settings.crystals = s.physics[0].settings.crystals.filter((c: Any) => c.material === 'LN'); };
function ribFraction(sol: Any, ctx: Any, k: number): number {
  const F = sol.fields.find((f: Any) => f.name === 'normE' && f.step === k).data, m = ctx.mesh;
  const rib = new Set(m.entities.domains.map((d: Any, i: number) => (/dom:rib/.test(d.id) ? i : -1)).filter((i: number) => i >= 0));
  const npc = m.cells.conn.length / m.cells.domain.length;
  let a = 0, b = 0;
  for (let c = 0; c < m.cells.domain.length; c++) {
    const [i, j, l] = [0, 1, 2].map((q) => m.cells.conn[npc * c + q]) as [number, number, number], X = m.nodes;
    const A = Math.abs((X[2 * j] - X[2 * i]) * (X[2 * l + 1] - X[2 * i + 1]) - (X[2 * l] - X[2 * i]) * (X[2 * j + 1] - X[2 * i + 1])) / 2;
    const w = A * F[c] ** 2; b += w; if (rib.has(m.cells.domain[c])) a += w;
  }
  return a / b;
}
/** Bound reference: substrate replaced by oxide, no absorbing layers. Quasi-TE fundamental = highest index with TE fraction >= 0.5. */
export async function bound(o: Opt): Promise<Any> {
  const s = load('setup.yaml');
  for (const [k, v] of Object.entries(o.p ?? {})) s.params[k].value = v;
  o.edit?.(s); bare(s); delete s.physics[0].settings.pml;
  s.studies[0].settings.nModes = 3;
  delete s.studies[0].settings.neffShift;
  const ctx: Any = await prepareRun({ spec: s, hFactor: 2 ** -(o.level ?? 1) } as Any);
  const sol: Any = await (registry as Any)['em-modes'].run(ctx);
  const n = sol.steps.values.length;
  for (let k = 0; k < n; k++) if (sol.scalars[`teFraction_${k}`].value >= 0.5) return { neff: sol.scalars[`neff_${k}`].value, te: sol.scalars[`teFraction_${k}`].value, rib: ribFraction(sol, ctx, k), k, sol, ctx, no: ctx.materials.LN['n.perp'], ne: ctx.materials.LN['n.par'], nox: ctx.materials.SiO2.n };
  throw new Error('no quasi-TE bound mode');
}
/** Leaky mode: nearest modes to the bound index; the one with the largest rib energy among |dn| < 0.02, TE fraction >= 0.5, layer fraction < 0.5. */
export async function leaky(o: Opt): Promise<Any> {
  const t0 = performance.now(), b = await bound(o), s = load('setup.yaml');
  for (const [k, v] of Object.entries(o.p ?? {})) s.params[k].value = v;
  o.edit?.(s);
  const { ctx, sol } = await solve(s, o.level ?? 1, b.neff + SHIFT);
  const v = (n: string, k: number) => sol.scalars[`${n}_${k}`]?.value;
  const all = Array.from(sol.steps.values as Float64Array, (x, k) => ({ neff: x, te: v('teFraction', k), loss: v('lossDbPerM', k) / 100, layer: v('pmlFraction', k), rib: ribFraction(sol, ctx, k) }));
  const ok = all.filter((m) => Math.abs(m.neff - b.neff) < 0.02 && m.te >= 0.5 && m.layer < 0.5).sort((x, y) => y.rib - x.rib);
  if (!ok[0] || ok[0].rib < 0.5 * b.rib) throw new Error(`mode not recognised: bound ${b.neff} ${JSON.stringify(all)}`);
  const m = ok[0];
  const r = { ...(o.p ?? {}), level: o.level ?? 1, bound_neff: b.neff, neff: m.neff, loss_dB_per_cm: m.loss, te_fraction: m.te, rib_fraction: m.rib, bound_rib_fraction: b.rib, layer_fraction: m.layer, residual: sol.stats.residual, dof: sol.stats.dof, ms: Math.round(performance.now() - t0), peak_rss_MB: rss() };
  console.log(JSON.stringify(r));
  return { ...r, candidates: all };
}

const stage = process.argv[2];
const t0 = performance.now();
const wrap = (rows: Any, extra = {}) => ({ run_at: new Date().toISOString(), seconds: Math.round((performance.now() - t0) / 1000), peak_rss_MB: rss(), ...extra, rows });
if (stage === 'slab') {
  const rows: Any[] = [];
  const kinds: Array<[string, SlabCase['ln'], string, string]> = [
    ['isotropic 2.211', [2.211, 2.211], 'y', 'z'],
    ['LN c along z (this paper)', 'library', 'y', 'z'],
    ['LN c along lab y', 'library', 'z', 'x'],
    ['LN c along lab x', 'library', 'y', 'x'],
    ['strong 1.9 / 2.5, c along z', [1.9, 2.5], 'y', 'z'],
    ['strong 1.9 / 2.5, c along lab y', [1.9, 2.5], 'z', 'x'],
    ['strong 1.9 / 2.5, c along lab x', [1.9, 2.5], 'y', 'x'],
  ];
  for (const [name, ln, cut, prop] of kinds) for (const pol of ['TE', 'TM'] as const) for (const axis of ['y', 'x'] as const) {
    try { rows.push(await slab({ name, ln, cut, prop, pol, tBox: 1, axis })); } catch (e) { console.log(name, pol, axis, (e as Error).message); rows.push({ name, pol, axis, error: (e as Error).message }); }
  }
  for (const tBox of [0.5, 1.5, 2, 3, 4]) for (const pol of ['TE', 'TM'] as const) rows.push(await slab({ name: 'LN c along z (this paper)', ln: 'library', cut: 'y', prop: 'z', pol, tBox }));
  for (const level of [0, 2]) for (const pol of ['TE', 'TM'] as const) rows.push(await slab({ name: 'LN c along z (this paper)', ln: 'library', cut: 'y', prop: 'z', pol, tBox: 1, level }));
  for (const strength of [1, 2, 6]) for (const pol of ['TE', 'TM'] as const) rows.push(await slab({ name: 'LN c along z (this paper)', ln: 'library', cut: 'y', prop: 'z', pol, tBox: 1, strength }));
  // top layer too close and too thin: gives a false loss floor (found on the first slab run, 2026-12-26)
  for (const tBox of [1, 2, 3]) for (const pol of ['TE', 'TM'] as const) rows.push(await slab({ name: 'top layer from 1.2 um, 0.5 um thick', ln: 'library', cut: 'y', prop: 'z', pol, tBox, top: [1.2, 0.5] }));
  save('results-slab.json', wrap(rows));
} else if (stage === 'freeze') {
  if (existsSync(HERE + 'frozen.json')) throw new Error('already frozen');
  const f = ['setup.yaml', 'assumptions.yaml', 'run.ts', 'exact.ts'].map((x) => [x, HERE + x]);
  f.push(...['DevLog/research/paper-pool/runs/blind/cai2019-ln-buried-oxide-leakage.yaml', 'materials/linbo3-congruent.yaml', 'materials/sio2-thermal-oxide.yaml', 'materials/air.yaml'].map((x) => [x, ROOT + x]));
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: Object.fromEntries(f.map(([n, p]) => [n, createHash('sha256').update(readFileSync(p!)).digest('hex')])) });
} else if (stage === 'base') {
  const rows: Any[] = [];
  for (const w_rib of [1, 2]) for (const t_box of [1, 1.5, 2]) rows.push(await leaky({ p: { w_rib, t_box } }));
  save(existsSync(HERE + 'first-result.json') ? 'results-base.json' : 'first-result.json', wrap(rows));
}
else if (stage === 'convergence') {
  const W = Number(process.argv[3]), T = Number(process.argv[4]);
  const rows: Any[] = [], go = async (kind: string, o: Opt) => { try { const r = await leaky(o); delete r.candidates; rows.push({ kind, ...r }); } catch (e) { console.log(kind, (e as Error).message); rows.push({ kind, ...o.p, error: (e as Error).message }); } };
  {
    const p = { w_rib: W, t_box: T };
    for (const level of [-1, 0, 0.5, 1]) await go('mesh', { p, level });
    await go('side window 3 -> 5 um', { p: { ...p, Wx: 5 }, level: 0 });
    await go('substrate window 0.8 -> 1.6 um', { p: { ...p, Ws: 1.6 }, level: 0 });
    await go('air window 1.5 -> 2 um', { p: { ...p, Wt: 2 }, level: 0 });
    for (const Lp of [1, 2.5]) await go(`side and bottom layer ${Lp} um`, { p: { ...p, Lp }, level: 0 });
    for (const a of [1.5, 5]) await go(`layer strength ${a}`, { p, level: 0, edit: (s) => { s.physics[0].settings.pml[0].strength = a; } });
  }
  // exact loss 0: oxide everywhere below the film, absorbing layers kept
  if (T === 2) await go('no substrate, true loss 0', { p: { w_rib: W, t_box: 2 }, level: 0, edit: bare });
  if (T === 2) await go('oxide 2.5 um', { p: { w_rib: W, t_box: 2.5 }, level: 0 });
  save(`results-convergence-${W}-${T}.json`, wrap(rows));
} else if (stage === 'tunnelling') {
  const rows: Any[] = [];
  const { tunnel } = await import('./tunnelling.ts');
  let b0: Any;
  for (const w_rib of [1, 2]) {
    const b = await bound({ p: { w_rib, t_box: 2 }, level: 1 }); b0 = b;
    for (const ys of [0.2, 0.3, 0.4]) for (const t_box of [1, 1.5, 2]) { const r = { w_rib, t_box, sample_depth_um: ys, bound_neff: b.neff, ...tunnel(b, t_box, ys, LAM) }; console.log(JSON.stringify(r)); rows.push(r); }
  }
  for (const t_box of [1, 1.5, 2]) { const e = slabMode({ pol: 'TE', ln: { u: b0.no ** 2, s: b0.no ** 2, z: b0.ne ** 2 }, ox: b0.nox ** 2, air: 1.000273 ** 2, tFilm: 0.5, tBox: t_box, lambda: LAM }); rows.push({ simple: 'uniform 500 nm film, exact one-dimensional', t_box, neff: e.n, loss_dB_per_cm: e.lossDbPerCm }); console.log(JSON.stringify(rows.at(-1))); }
  save('results-tunnelling.json', wrap(rows));
} else if (stage === 'sensitivity') {
  const cot = (d: number) => 1 / Math.tan(d * Math.PI / 180), rows: Any[] = [];
  const ln = (perp: number, par: number) => (s: Any) => { for (const m of s.materials) if (m.id.startsWith('LN')) m.override = { n: { symmetry: 'uniaxial', components: { perp, par } } }; };
  const b = await bound({ level: 0 }), { no, ne, nox } = b;
  const cases: Array<[string, (w: number, t: number) => Opt]> = [
    ['base', (w_rib, t_box) => ({ p: { w_rib, t_box } })],
    ...([-20, 20] as const).map((d): [string, (w: number, t: number) => Opt] => [`film ${d} nm, etch depth kept`, (w_rib, t_box) => ({ p: { w_rib, t_box, t_film: 500 + d, t_slab: 200 + d } })]),
    ...([-20, 20] as const).map((d): [string, (w: number, t: number) => Opt] => [`etch depth ${d} nm, film kept`, (w_rib, t_box) => ({ p: { w_rib, t_box, t_slab: 200 - d } })]),
    ...([-0.05, 0.05] as const).map((d): [string, (w: number, t: number) => Opt] => [`oxide ${d * 1000} nm`, (w_rib, t_box) => ({ p: { w_rib, t_box: t_box + d } })]),
    ...([75, 60] as const).map((d): [string, (w: number, t: number) => Opt] => [`wall ${d} deg, width at the top`, (w_rib, t_box) => ({ p: { w_rib, t_box, cot_wall: cot(d) } })]),
    ['wall 60 deg, width at the bottom', (w, t_box) => ({ p: { w_rib: w - 0.6 * cot(60), t_box, cot_wall: cot(60) } })],
    ['LN n_o +0.01', (w_rib, t_box) => ({ p: { w_rib, t_box }, edit: ln(no + 0.01, ne) })],
    ['LN n_e +0.01', (w_rib, t_box) => ({ p: { w_rib, t_box }, edit: ln(no, ne + 0.01) })],
    ['isotropic, n_o everywhere', (w_rib, t_box) => ({ p: { w_rib, t_box }, edit: ln(no, no) })],
    ['oxide index +0.01', (w_rib, t_box) => ({ p: { w_rib, t_box }, edit: (s) => { for (const m of s.materials) if (m.id === 'SiO2') m.override = { n: nox + 0.01 }; } })],
  ];
  const base = new Map<string, number>();
  for (const [name, o] of cases) for (const w of [Number(process.argv[3])]) for (const t of [1, 2]) {
    try { const r = await leaky({ ...o(w, t), level: 0 }); delete r.candidates; if (name === 'base') base.set(`${w} ${t}`, r.loss_dB_per_cm); rows.push({ case: name, W: w, BOX: t, ratio_to_base: r.loss_dB_per_cm / base.get(`${w} ${t}`)!, ...r }); }
    catch (e) { console.log(name, w, t, (e as Error).message); rows.push({ case: name, W: w, BOX: t, error: (e as Error).message }); }
  }
  save(`results-sensitivity-${process.argv[3]}.json`, wrap(rows));
} else throw new Error('stage: slab | freeze | base | convergence | tunnelling | sensitivity');
