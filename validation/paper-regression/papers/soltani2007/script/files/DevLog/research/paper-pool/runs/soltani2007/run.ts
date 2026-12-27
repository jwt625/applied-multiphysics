// Repeats the soltani2007 pilot with the repo engine. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/soltani2007/run.ts <stage>
// stages: index | test | freeze (once, before the first disk run) | base | identify | convergence | sensitivity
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
const lib = defaultLibrary() as Any;
const nSi = (nm: number): number => lib.getProperty('silicon', 'n', { lambda: nm * 1e-9, T: 293, alternative: 'li1980_eq22' }).value;
const nOx = (nm: number): number => lib.getProperty('sio2-thermal-oxide', 'n', { lambda: nm * 1e-9 }).value;
const text = readFileSync(HERE + 'setup.yaml', 'utf8');
const json = (f: string): Any => JSON.parse(readFileSync(HERE + f, 'utf8'));
const save = (f: string, d: unknown) => writeFileSync(HERE + f, JSON.stringify(d, null, 1) + '\n');
let peakMB = 0, solves = 0;
const mem = () => { peakMB = Math.max(peakMB, process.resourceUsage().maxRSS / 1024); };   // kB in Node on every platform

export interface Opt { params?: Record<string, number>; edit?: (s: Any) => void; h?: number; order?: 1 | 2; dSi?: number; dOx?: number; noCap?: boolean; freeze?: number }
interface Mode { lam: number; ez: number; order: number }

/** All modes near nmShift for one m, with the permittivity taken at nmIndex. */
async function solve(m: number, nmShift: number, nmIndex: number, o: Opt, nModes = 3): Promise<{ modes: Mode[]; dof: number; residual: number }> {
  const s = parseYaml(text).data as Any;
  const set = (k: string, v: number) => { s.params[k] = { ...s.params[k], value: v }; };
  const ox = (nOx(nmIndex) + (o.dOx ?? 0)) ** 2;
  set('eps_si', (nSi(nmIndex) + (o.dSi ?? 0)) ** 2); set('eps_ox', ox); set('eps_cap', o.noCap ? 1 : ox);
  for (const [k, v] of Object.entries(o.params ?? {})) set(k, v);
  s.physics[0].settings = { azimuthal: [1], order: o.order ?? 2 };
  s.studies[0].settings = { nModes, shift: `${C0 / nmShift / 1000} THz` };
  o.edit?.(s);
  const ctx: Any = await prepareRun({ spec: s, hFactor: o.h ?? 1 } as Any);
  ctx.spec.physics[0].settings.azimuthal = [m];   // the spec schema stops at 64; the solver itself has no such limit
  const sol: Any = await (registry as Any)['emw-axisym'].run(ctx);
  const X = ctx.mesh.nodes as Float64Array, t = s.params.td.value * 1e-9, R = s.params.R.value * 1e-6;
  const pts: Array<[number, number]> = [];   // [r, node] inside the middle half of the silicon thickness
  for (let i = 0; i < X.length / 2; i++) if (X[2 * i]! < R && Math.abs(X[2 * i + 1]! - t / 2) < t / 4) pts.push([X[2 * i]!, i]);
  pts.sort((a, b) => a[0] - b[0]);
  const modes: Mode[] = Array.from(sol.steps.values as Float64Array, (f, k) => {
    const E = sol.fields[k].data as Float64Array;
    const v = pts.map(([, i]) => E[3 * i]!);
    const pk = Math.max(...v.map(Math.abs));
    let last = 0, n = 0;
    for (const x of v) if (Math.abs(x) > 0.1 * pk) { const g = Math.sign(x); if (last && g !== last) n++; last = g; }
    return { lam: C0 / f * 1e9, ez: sol.scalars[`ezFraction_${k}`].value, order: n + 1 };
  });
  solves++; mem();
  return { modes, dof: sol.stats.dof, residual: sol.stats.residual };
}

const slope = new Map<number, number>();   // d(solved wavelength)/d(index wavelength) per order, only to speed the iteration
/** Self-consistent resonance: index taken at the resonance wavelength itself. */
export async function resonance(p: number, m: number, guess: number, o: Opt = {}) {
  let x = guess, prev: [number, number] | undefined, dof = 0;
  for (let it = 1; it <= 8; it++) {
    const idx = o.freeze ?? x;
    const r = await solve(m, x, idx, o);
    dof = r.dof;
    const c = r.modes.filter((q) => q.ez < 0.5 && q.order === p).sort((a, b) => Math.abs(a.lam - x) - Math.abs(b.lam - x))[0];
    if (!c) throw new Error(`order ${p}, m ${m}: not found near ${x} nm: ${JSON.stringify(r.modes)}`);
    if (o.freeze || Math.abs(c.lam - idx) < 1e-4) return { p, m, lam: c.lam, iterations: it, mismatch_nm: c.lam - idx, ez: c.ez, n_si: nSi(idx) + (o.dSi ?? 0), dof };
    if (prev && Math.abs(idx - prev[0]) > 0.01) slope.set(p, (c.lam - prev[1]) / (idx - prev[0]));
    prev = [idx, c.lam];
    const s = slope.get(p) ?? -0.03;
    x = (c.lam - s * idx) / (1 - s);
  }
  throw new Error(`order ${p}, m ${m}: index iteration did not settle`);
}

const CENTRE = 1531.5;   // nm, middle of the scan 1518 to 1545 nm
/** Five consecutive azimuthal orders whose middle one is nearest the scan centre: mean spacing over their four intervals. */
async function family(p: number, o: Opt = {}, half = 2) {
  const g = json('reference.json').disk_model.modes.filter((q: Any) => q.p === p).sort((a: Any, b: Any) => Math.abs(a.lam - CENTRE) - Math.abs(b.lam - CENTRE))[0];
  let c = await resonance(p, g.m, g.lam + (off.get(p) ?? 0), o);
  for (let i = 0; i < 6 && Math.abs(c.lam - CENTRE) > 2.6; i++) { const k = c.lam > CENTRE ? 1 : -1; c = await resonance(p, c.m + k, c.lam - 5 * k, o); }
  if (!Object.keys(o).length) off.set(p, c.lam - json('reference.json').disk_model.modes.find((q: Any) => q.p === p && q.m === c.m).lam);
  const rows = [c];
  for (const k of [-1, 1]) { let last = c.lam, d = 5; for (let i = 1; i <= half; i++) { const r = await resonance(p, c.m + k * i, last - k * d, o); d = Math.abs(r.lam - last); last = r.lam; rows.push(r); } }
  rows.sort((a, b) => a.m - b.m);
  const mean = (rows[0]!.lam - rows.at(-1)!.lam) / (rows.length - 1);
  console.log(`order ${p}: spacing ${mean.toFixed(4)} nm, centre m ${c.m} ${c.lam.toFixed(3)} nm, dof ${c.dof}, peak ${peakMB.toFixed(0)} MB`);
  return { p, spacing_nm: mean, centre_m: c.m, centre_nm: c.lam, rows };
}
const off = new Map<number, number>();
const done = (t0: number) => ({ run_at: new Date().toISOString(), seconds: Math.round((performance.now() - t0) / 1000), peak_rss_MB: Math.round(peakMB), solves });

const stage = process.argv[2], t0 = performance.now();
if (stage === 'index') {
  const nm = Array.from({ length: 41 }, (_, i) => 1440 + 5 * i);
  save('index.json', { note: 'vacuum wavelength, index relative to vacuum, from materials/ (silicon li1980_eq22 at 293 K; sio2-thermal-oxide default)', nm, si: nm.map(nSi), sio2: nm.map(nOx) });
} else if (stage === 'test') {
  const ref = json('reference.json').tests, out: Any[] = [];
  // A: homogeneous disk between magnetic walls, air ring, metal wall (radial step). B: layered stack filled to a metal wall at 20 um.
  const A = (h: number): Opt => ({ h, freeze: 1550, params: { eps_si: ref.A.n ** 2 }, edit: (s) => {
    s.params.td = { value: 225, unit: 'nm' }; s.params.R = { value: 20, unit: 'um' };
    s.geometry.features = [
      { id: 'disk', type: 'polygon', settings: { points: [['Ri', '0 um'], ['R', '0 um'], ['R', 'td'], ['Ri', 'td']] } },
      { id: 'air', type: 'polygon', settings: { points: [['R', '0 um'], ['Ro', '0 um'], ['Ro', 'td'], ['R', 'td']] } }];
    s.materials = s.materials.filter((x: Any) => x.id === 'si' || x.id === 'gas');
    s.physics[0].select = ['dom:disk', 'dom:air'];
    s.physics[0].bcs[0].select = ['bnd:disk.e3', 'bnd:air.e1'];
    s.mesh.refine = [{ select: ['dom:disk'], h: '0.11 um' }, { select: ['bnd:disk.e1'], h: '0.03 um' }];
  } });
  const B = (h: number): Opt => ({ h, edit: (s) => {
    s.params.cot = { value: 0, unit: '1' };
    s.params.Ro = { value: 20, unit: 'um' };
    s.geometry.features = [
      { id: 'disk', type: 'polygon', settings: { points: [['Ri', '0 um'], ['Ro', '0 um'], ['Ro', 'td'], ['Ri', 'td']] } },
      { id: 'cap', type: 'polygon', settings: { points: [['Ri', 'td'], ['Ro', 'td'], ['Ro', 'td + tc'], ['Ri', 'td + tc']] } },
      { id: 'air', type: 'polygon', settings: { points: [['Ri', 'td + tc'], ['Ro', 'td + tc'], ['Ro', 'Ht'], ['Ri', 'Ht']] } },
      { id: 'box', type: 'polygon', settings: { points: [['Ri', '-Hb'], ['Ro', '-Hb'], ['Ro', '0 um'], ['Ri', '0 um']] } }];
    s.physics[0].bcs[0].select = ['bnd:disk.e1', 'bnd:disk.e3', 'bnd:cap.e1', 'bnd:cap.e3', 'bnd:air.e1', 'bnd:air.e2', 'bnd:air.e3', 'bnd:box.e0', 'bnd:box.e1', 'bnd:box.e3'];
    s.mesh.refine = [{ select: ['dom:disk'], h: '0.11 um' }];
  } });
  for (const [name, mk] of [['A', A], ['B', B]] as const) for (const h of [1, 0.5]) {
    const lam: Any[] = [];
    for (const q of ref[name].modes) { const r = await resonance(q.p, q.m, q.lam, mk(h)); lam.push({ ...r, exact: q.lam, error_nm: r.lam - q.lam }); }
    for (const p of new Set(ref[name].modes.map((q: Any) => q.p))) {
      const f = lam.filter((q) => q.p === p).sort((a, b) => a.m - b.m), n = f.length - 1;
      const row = { test: name, h, p, dof: f[0].dof, spacing: (f[0].lam - f[n].lam) / n, spacing_exact: (f[0].exact - f[n].exact) / n, max_wavelength_error_nm: Math.max(...f.map((q) => Math.abs(q.error_nm))), rows: f };
      console.log(name, h, p, row.dof, row.spacing.toFixed(6), row.spacing_exact.toFixed(6), row.max_wavelength_error_nm.toExponential(2));
      out.push(row);
    }
  }
  save('results-test.json', { ...done(t0), rows: out });
} else if (stage === 'freeze') {
  if (existsSync(HERE + 'frozen.json')) throw new Error('frozen.json exists: inputs are already frozen');
  const f = ['setup.yaml', 'plan.md', 'reference.py', 'reference.json', 'index.json', 'run.ts'].map((n) => [n, HERE + n]);
  f.push(...['DevLog/research/paper-pool/runs/blind/soltani2007-si-microdisk-mode-families.yaml', 'materials/silicon.yaml', 'materials/sio2-thermal-oxide.yaml', 'packages/physics/src/em-axisym/index.ts'].map((n) => [n, ROOT + n]));
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: Object.fromEntries(f.map(([n, p]) => [n, createHash('sha256').update(readFileSync(p!)).digest('hex')])) });
} else if (stage === 'base') {
  const fam: Any[] = [];
  for (let p = 1; p <= 10; p++) {
    const a = await family(p);
    const fixed: number[] = [];   // same modes with the index held at the centre wavelength: shows what dispersion adds
    for (const m of [a.rows[0]!.m, a.rows.at(-1)!.m]) fixed.push((await resonance(p, m, a.rows.find((q) => q.m === m)!.lam, { freeze: a.centre_nm })).lam);
    fam.push({ ...a, spacing_fixed_index_nm: (fixed[0]! - fixed[1]!) / (a.rows.length - 1) });
  }
  const as = await resonance(2, 218, json('reference.json').disk_model.modes.find((q: Any) => q.p === 2 && q.m === 218).lam + off.get(2)!);
  const nb = [await resonance(2, 217, as.lam + 5), await resonance(2, 219, as.lam - 5)];
  save('results-base.json', { ...done(t0), families: fam, assigned_mode: { ...as, spacing_nm: (nb[0]!.lam - nb[1]!.lam) / 2 } });
} else if (stage === 'identify') {
  // every mode of one m from the longest wavelength down: rank among TE-like modes must equal the counted order
  const m = 200, seen: Mode[] = [];
  for (const nm of [1700, 1640, 1590, 1545, 1505, 1465]) for (const q of (await solve(m, nm, 1531.5, {}, 6)).modes) if (!seen.some((x) => Math.abs(x.lam - q.lam) < 0.01)) seen.push(q);
  seen.sort((a, b) => b.lam - a.lam);
  save('results-identify.json', { ...done(t0), m, index_at_nm: 1531.5, modes: seen });
  for (const q of seen) console.log(q.lam.toFixed(2), q.ez.toFixed(3), q.order);
} else if (stage === 'convergence' || stage === 'sensitivity') {
  const cases: Array<[string, Opt]> = stage === 'convergence' ? [
    ['base mesh', {}], ['mesh halved', { h: 0.5 }], ['element order 1, mesh halved', { order: 1, h: 0.5 }], ['element order 1, mesh quartered', { order: 1, h: 0.25 }],
    ['window: inner wall 8 um', { params: { Ri: 8 } }], ['window: outer wall 23 um', { params: { Ro: 23 } }], ['window: 1.8 um above and below', { params: { Ht: 1.8, Hb: 1.8 } }],
  ] : [
    ['base', {}], ['no top oxide', { noCap: true }], ['top oxide 60 nm', { params: { tc: 60 } }],
    ['radius -20 nm', { params: { R: 19.98 } }], ['radius +20 nm', { params: { R: 20.02 } }],
    ['thickness -5 nm', { params: { td: 220 } }], ['thickness +5 nm', { params: { td: 230 } }],
    ['20 um at the bottom edge', { params: { R: 20 - 0.225 * 0.0874886635 } }], ['vertical wall', { params: { cot: 0 } }],
    ['silicon index -0.002', { dSi: -0.002 }], ['silicon index +0.002', { dSi: 0.002 }], ['oxide index +0.01', { dOx: 0.01 }],
    ['index fixed at 1531.5 nm', { freeze: 1531.5 }],
  ];
  const orders = stage === 'convergence' ? [1, 3, 5] : [1, 2, 3, 4, 5];
  const base = new Map(json('results-base.json').families.map((f: Any) => [f.p, f]));
  const out: Any[] = [];
  for (const [name, o] of cases) for (const p of orders) {
    const b: Any = base.get(p), a = b.rows[0], z = b.rows.at(-1), sh = shift(name);
    const x = await resonance(p, a.m, a.lam + sh, o), y = await resonance(p, z.m, z.lam + sh, o);   // the same two azimuthal orders as the base
    const sp = (x.lam - y.lam) / (z.m - a.m);
    out.push({ case: name, p, spacing_nm: sp, change_nm: sp - b.spacing_nm, change_pct: 100 * (sp / b.spacing_nm - 1), wavelength_change_nm: (x.lam + y.lam - a.lam - z.lam) / 2, dof: x.dof });
    console.log(name, p, sp.toFixed(5), (sp - b.spacing_nm).toFixed(5), out.at(-1).wavelength_change_nm.toFixed(4), x.dof, peakMB.toFixed(0));
  }
  save(`results-${stage}.json`, { ...done(t0), rows: out });
} else throw new Error('stage: index | test | freeze | base | identify | convergence | sensitivity');

/** Starting guess only: rough wavelength shift of a case, so that the eigen search starts near the mode. */
function shift(name: string): number { return ({ 'no top oxide': -2, 'top oxide 60 nm': 1.5, 'radius -20 nm': -1.2, 'radius +20 nm': 1.2, 'thickness -5 nm': -4, 'thickness +5 nm': 4 } as Record<string, number>)[name] ?? 0; }
console.log(JSON.stringify(done(t0)));
