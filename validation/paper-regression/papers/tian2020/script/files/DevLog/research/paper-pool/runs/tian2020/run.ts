// Repeats the run. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/tian2020/run.ts <stage>
// stages: exact | freeze | base | convergence | sensitivity | withheld (reads withheld.json, written after the key was opened)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy, solvePiezo } from '../../../../../packages/physics/src/index.ts';
import { setEigenCheckListener, type EigenCheck } from '../../../../../packages/physics/src/common/eigen.ts';
import { makeMesh, rectTriMesh } from '../../../../../packages/physics/src/common/mesh.ts';
import { openModes, shortModes, type Layer } from './tmm.ts';

type Any = any;
const here = new URL('./', import.meta.url), root = new URL('../../../../../', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const save = (f: string, d: unknown) => writeFileSync(new URL(f, here), JSON.stringify(d, null, 1) + '\n');
const EPS0 = 8.8541878128e-12, LAYERS = ['si', 'ox', 'mo', 'aln', 'al'] as const, ID: Any = { si: 'Si', ox: 'Ox', mo: 'Mo', aln: 'AlN', al: 'Al' };
let peak = 0;
const t00 = performance.now();
const mem = () => { peak = Math.max(peak, process.memoryUsage().rss); return +(peak / 2 ** 20).toFixed(0); };
const base = () => parseYaml(read('setup.yaml')).data as Any;
const iso = (c: number) => ({ symmetry: 'cubic', unit: 'GPa', components: { C11: c / 1e9, C12: 0.44 * c / 1e9, C44: 0.28 * c / 1e9 } });   // only C11 enters

export interface Case { t?: Partial<Record<string, number>>; v?: Partial<Record<string, [number, number]>>; aln?: { cE: number; e: number; eps: number }; short?: boolean; only?: boolean; filler?: boolean; w?: number; noPiezo?: boolean }
const TABLE = { si: [2329, 8430], ox: [2200, 5640], mo: [10200, 6636], al: [2700, 6300] } as Record<string, [number, number]>;   // blind file, rho and v

function build(c: Case): Any {
  const s = base(), F = s.geometry.features;
  for (const [k, v] of Object.entries(c.t ?? {})) s.params[`t_${k}`].value = v;
  if (c.w) s.params.w.value = c.w;
  const mat = (k: string) => s.materials.find((m: Any) => m.id === ID[k]);
  for (const [k, rv] of Object.entries(c.v ?? {})) { const m = mat(k); delete m.ref; m.override = { ...(k === 'aln' ? m.override : {}), rho: { value: rv![0], unit: 'kg/m^3' }, C: iso(rv![0] * rv![1] ** 2) }; }
  if (c.aln) { const o = mat('aln').override; o.C.components.C33 = c.aln.cE / 1e9; o.e_piezo.components.e33 = c.aln.e; o.eps_r.components.par = c.aln.eps / EPS0; }
  if (c.noPiezo) { mat('aln').override.e_piezo.components.e33 = 0; }
  if (c.filler) { const o = mat('aln').override; Object.assign(o.C.components, { C11: 420, C12: 90, C13: 60, C44: 150 }); Object.assign(o.e_piezo.components, { e15: -0.5, e31: -0.6 }); o.eps_r.components.perp = 8; Object.assign(mat('mo').override.C.components, { C12: 120, C44: 100 }); }
  if (c.short) s.physics[1].bcs = [{ id: 'gnd', type: 'ground', select: ['bnd:aln.bottom', 'bnd:aln.top'] }, s.physics[1].bcs[2]];
  if (c.only) {   // single AlN plate
    s.geometry.features = F.filter((f: Any) => f.id === 'aln'); s.materials = [mat('aln')]; s.physics[0].select = ['dom:aln'];
    s.physics[0].bcs = [{ id: 'side_l', type: 'roller', select: ['bnd:aln.left'] }, { id: 'side_r', type: 'roller', select: ['bnd:aln.right'] }, { id: 'ff', type: 'free', select: ['bnd:aln.top', 'bnd:aln.bottom'] }];
  }
  delete s.provenance;
  return s;
}
/** the same layers for the phase formula, from the material records the engine used */
function layersOf(s: Any, ctx: Any): Layer[] {
  const P = s.params, um = 1e-6, rec = (id: string) => ctx.materials[id];
  const stiff = (id: string): number => { const o = s.materials.find((m: Any) => m.id === id).override?.C?.components; if (o) return (o.C33 ?? o.C11) * 1e9; const r = rec(id); return r['C.C11'] ?? (r.E * (1 - r.nu)) / ((1 + r.nu) * (1 - 2 * r.nu)); };
  const lay = (id: string, t: number): Layer => ({ t: t * um, rho: rec(id).rho, c: stiff(id) });
  const o = s.materials.find((m: Any) => m.id === 'AlN').override, e = o.e_piezo.components.e33, eps = o.eps_r.components.par * EPS0;
  const a = lay('AlN', P.t_aln.value); a.c += (e * e) / eps; a.piezo = { e, eps };
  if (s.geometry.features.length === 1) return [a];
  const ox = [lay("Ox", P.t_ox.value)];
  return [lay('Si', P.t_si.value), ...ox, lay('Mo', P.t_mo.value), a, lay('Al', P.t_al.value)];
}

interface Mode { n: number; f: number }
interface Spectrum { modes: Mode[]; dof: number; residual: number; checks: string[]; covered: boolean; contiguous: boolean; layers: Layer[]; ms: number; notes: string[]; rss: number }
/** number of sign changes of u_y along the side x = xmin */
function crossings(m: Any, u: Float64Array): number {
  let x0 = Infinity; for (let i = 0; i < m.nodes.length; i += 2) x0 = Math.min(x0, m.nodes[i]);
  const id: number[] = []; for (let i = 0; i < m.nodes.length / 2; i++) if (m.nodes[2 * i] <= x0 + 1e-13) id.push(i);
  id.sort((a, b) => m.nodes[2 * a + 1] - m.nodes[2 * b + 1]);
  let c = 0; for (let i = 1; i < id.length; i++) if (u[2 * id[i]! + 1]! * u[2 * id[i - 1]! + 1]! < 0) c++;
  return c;
}
async function sweep(solveAt: (shift: number, nModes: number) => Promise<{ sol: Any; mesh: Any }>, lo: number, hi: number, nEst: number) {
  const per = 24, want = 36, k = Math.max(1, Math.ceil(nEst / per)), all = new Map<number, number[]>(), checks: string[] = [], win: number[][] = [];
  let dof = 0, residual = 0;
  for (let i = 0; i < k; i++) {
    const shift = lo + ((hi - lo) * (i + 0.5)) / k;
    let ck: EigenCheck | null = null as Any;
    setEigenCheckListener((c) => { ck = c; });
    const { sol, mesh } = await solveAt(shift, want);
    mem();
    checks.push(ck?.status ?? 'none');
    const iv = ck?.intervals ?? []; if (iv.length) win.push([Math.sqrt(Math.max(0, Math.min(...iv.map((v) => v.lo)))) / (2 * Math.PI), Math.sqrt(Math.max(...iv.map((v) => v.hi))) / (2 * Math.PI)]);
    dof = sol.stats.dof; residual = Math.max(residual, sol.stats.residual ?? sol.stats.byPhysics?.["solid+es"]?.residual ?? NaN);
    const us = sol.fields.filter((f: Any) => f.name === 'u');
    Array.from(sol.steps.values as Float64Array).forEach((f, j) => { if (f < 1e6) return; const n = crossings(mesh, us[j].data); all.set(n, [...(all.get(n) ?? []), f]); });
  }
  win.sort((a, b) => a[0]! - b[0]!);
  let reach = lo; for (const [a, b] of win as Array<[number, number]>) if (a <= reach) reach = Math.max(reach, b);
  const modes: Mode[] = [];
  for (const [n, fs] of [...all].sort((a, b) => a[0] - b[0])) { if (Math.max(...fs) / Math.min(...fs) - 1 > 1e-7) throw new Error(`mode ${n}: two frequencies ${fs}`); const f = fs[0]!; if (f >= lo && f <= hi) modes.push({ n, f }); }
  return { modes, dof, residual, checks, covered: reach >= hi, contiguous: modes.every((m, i) => i === 0 || m.n === modes[i - 1]!.n + 1) };
}
async function engine(c: Case, hf = 1, lo = 0.95e9, hi = 5.05e9): Promise<Spectrum> {
  const t0 = performance.now(), s = build(c);
  let layers: Layer[] = [], notes: string[] = [];
  const prep = async (shift: number, nModes: number) => {
    s.params.f_shift.value = shift; s.studies[0].settings.nModes = nModes;
    const ctx = await prepareRun({ spec: s, physicsId: 'solid', studyId: 'eig', hFactor: hf } as Any) as Any;
    layers = layersOf(s, ctx); notes = ctx.notes;
    return ctx;
  };
  await prep(3e9, 36);
  const nEst = openModes(layers, lo, hi).length;
  const r = await sweep(async (sh, k) => { const ctx = await prep(sh, k); return { sol: await runStudy(ctx), mesh: ctx.mesh }; }, lo, hi, nEst);
  return { ...r, layers, notes, ms: Math.round(performance.now() - t0), rss: mem() };
}
/** own structured strip mesh, straight to the piezoelectric solver: element order 1 or 2 */
async function direct(L: Layer[], order: 1 | 2, h: number, lo: number, hi: number) {
  const t0 = performance.now(), ys = [0], dom: number[] = [], ends: number[] = [];
  L.forEach((l, i) => { const n = Math.max(1, Math.round(l.t / h)), y0 = ys[ys.length - 1]!; for (let j = 1; j <= n; j++) { ys.push(y0 + (l.t * j) / n); dom.push(i); } ends.push(ys.length - 1); });
  const H = ys[ys.length - 1]!, ny = dom.length;
  const m0 = rectTriMesh({ x: [0, 1e-7], y: [0, H], nx: 1, ny, order, id: 's', ys: (s) => { const q = s * ny, j = Math.min(ny - 1, Math.floor(q + 1e-9)); return (ys[j]! + (q - j) * (ys[j + 1]! - ys[j]!)) / H; } });
  const ip = L.findIndex((l) => l.piezo), row = 2 * order >= 4 ? 3 : 2, fc = Array.from(m0.facets.conn), fb = Array.from(m0.facets.boundary);
  for (const [tag, j] of [[4, ip === 0 ? 0 : ends[ip - 1]!], [5, ends[ip]!]] as const) { const a = order * j * row; fc.push(...(order === 1 ? [a, a + 1] : [a, a + 2, a + 1])); fb.push(tag); }
  const { hash: _h, ...rest } = m0 as Any;
  const domain = new Int32Array(2 * ny).map((_, e) => dom[Math.floor(e / 2)]!);
  const mesh = makeMesh({ ...rest, cells: { ...m0.cells, domain }, facets: { ...m0.facets, conn: Int32Array.from(fc), boundary: Int32Array.from(fb) }, entities: { domains: L.map((_, i) => ({ id: `dom:l${i}` })), boundaries: [...m0.entities.boundaries, { id: 'bnd:e0' }, { id: 'bnd:e1' }] } });
  const mats = L.map((l) => { const c = l.c - (l.piezo ? l.piezo.e ** 2 / l.piezo.eps : 0), C = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i === j ? (i < 3 ? c : 0.28 * c) : i < 3 && j < 3 ? 0.44 * c : 0))); const e = [[0, 0, 0, 0, 0, 0], [0, l.piezo?.e ?? 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]], p = l.piezo?.eps ?? EPS0; return { rho: l.rho, C, ...(l.piezo ? { e, eps: [[p, 0, 0], [0, p, 0], [0, 0, p]] } : {}) }; });
  const r = await sweep(async (sh, k) => ({ mesh, sol: await solvePiezo({ mesh, model: 'plane-strain', solid: new Uint8Array(2 * ny).fill(1), dielectric: Uint8Array.from(domain, (d) => (d === ip ? 1 : 0)), matOf: domain, mats, solidBcs: ['bnd:s.left', 'bnd:s.right'].map((x) => ({ type: 'displacement', select: [x], component: 0, value: 0 })), ground: ['bnd:e0'], potentials: [], floating: [{ id: 'top', select: ['bnd:e1'] }], study: { kind: 'eigen', nModes: k, shiftHz: sh } } as Any) }), lo, hi, openModes(L, lo, hi).length);
  return { ...r, ms: Math.round(performance.now() - t0), rss: mem() };
}

export function metrics(all: Mode[]) {
  const m = all.filter((x) => x.f >= 1e9 && x.f <= 5e9), N = m.length, mean = (m[N - 1]!.f - m[0]!.f) / (N - 1);
  const d = m.slice(1).map((x, i) => ({ f: (x.f + m[i]!.f) / 2, d: x.f - m[i]!.f }));
  const maxima: Array<{ f: number; d: number; i: number }> = [], minima: typeof maxima = [];
  for (let i = 1; i < d.length - 1; i++) {
    const a = d[i - 1]!.d, b = d[i]!.d, c = d[i + 1]!.d, x = (0.5 * (a - c)) / (a - 2 * b + c), e = { f: d[i]!.f + x * b, d: b, i };
    if (b > a && b >= c) maxima.push(e); if (b < a && b <= c) minima.push(e);
  }
  const osc = maxima.slice(1).map((x, k) => { const s = d.slice(maxima[k]!.i, x.i + 1).map((y) => y.d); return { from_GHz: maxima[k]!.f / 1e9, to_GHz: x.f / 1e9, min_MHz: Math.min(...s) / 1e6, max_MHz: Math.max(...s) / 1e6 }; });
  const ref = m.reduce((a, b) => (Math.abs(b.f - 3e9) < Math.abs(a.f - 3e9) ? b : a)), dev = m.map((x) => ({ f: x.f, y: x.f - (ref.f + (x.n - ref.n) * mean) }));
  const at = (f: number) => { const i = dev.findIndex((x) => x.f >= f), a = dev[i - 1]!, b = dev[i]!; return (a.y + ((b.y - a.y) * (f - a.f)) / (b.f - a.f)) / 1e6; };
  return { count: N, n_first: m[0]!.n, n_last: m[N - 1]!.n, mean_MHz: mean / 1e6, maxima_GHz: maxima.map((x) => +(x.f / 1e9).toFixed(4)), minima_GHz: minima.map((x) => +(x.f / 1e9).toFixed(4)), range: osc.filter((o) => o.to_GHz < 3.5).at(-1), oscillations: osc, ref_GHz: ref.f / 1e9, deviation_MHz: { '1.2': at(1.2e9), '3.0': at(3e9), '4.9': at(4.9e9) } };
}
const tmmOf = (L: Layer[], short = false): Mode[] => { const o = openModes(L, 0.95e9, 5.05e9); if (!short) return o; const s = shortModes(L, 0.95e9, 5.05e9); return s.map((f, i) => ({ n: Math.round(o[0]!.n) + i, f })); };
const worst = (a: Mode[], b: Mode[]) => { const mb = new Map(b.map((x) => [x.n, x.f])); let r = 0, k = 0; for (const x of a) { const y = mb.get(x.n); if (y) { k++; r = Math.max(r, Math.abs(x.f / y - 1)); } } return { compared: k, max_rel: r }; };
const line = (t: string, m: Any) => console.log(`${t}: N ${m.count} mean ${m.mean_MHz.toFixed(4)} range ${m.range?.min_MHz.toFixed(3)}..${m.range?.max_MHz.toFixed(3)} max ${m.maxima_GHz.map((x: number) => x.toFixed(3)).join(' ')} dev ${Object.values(m.deviation_MHz).map((x: Any) => x.toFixed(2)).join(' ')}`);
const info = (r: Any) => ({ dof: r.dof, residual: r.residual, inertia_checks: r.checks.join(' '), windows_cover_band: r.covered, contiguous: r.contiguous, ms: r.ms, peak_rss_MiB: r.rss });
const csv = (f: string, a: Mode[], b: Mode[]) => { const m = new Map(b.map((x) => [x.n, x.f])); writeFileSync(new URL(f, here), 'mode,f_engine_Hz,f_phase_formula_Hz\n' + a.map((x) => `${x.n},${x.f.toFixed(1)},${m.get(x.n)?.toFixed(1) ?? ''}`).join('\n') + '\n'); };
const aln = (kt2: number, cD = 3300 * 11050 ** 2, e = 1.55) => ({ cE: cD * (1 - kt2), e, eps: e ** 2 / (kt2 * cD) });
const VARIANT: Case = { v: TABLE };

const stage = process.argv[2];
if (stage === 'exact') {
  const out: Any = { run_at: new Date().toISOString() };
  // 1. free silicon plate, 236 um: silicon values in all five layers of the same strip and mesh, no piezoelectricity
  const t = { si: 229.4 }, si: [number, number] = [2329, Math.sqrt(165.64e9 / 2329)];
  const r = await engine({ t, v: { si, ox: si, mo: si, al: si, aln: si }, noPiezo: true }), f1 = si[1] / (2 * 236e-6), ex = r.modes.map((m) => ({ n: m.n, f: m.n * f1 }));
  let ds = 0; r.modes.slice(1).forEach((m, i) => { ds = Math.max(ds, Math.abs((m.f - r.modes[i]!.f) / f1 - 1)); });
  out.free_plate = { modes: r.modes.length, n_first: r.modes[0]!.n, n_last: r.modes.at(-1)!.n, exact_first_n: Math.ceil(0.95e9 / f1), exact_last_n: Math.floor(5.05e9 / f1), ...worst(r.modes, ex), max_rel_spacing: ds, ...info(r) };
  // 2. piezoelectric plate, 20 um AlN, open: n vD / 2t; short: even n unchanged, odd n from tan X = X / kt2
  const p = aln(0.065), vD = 11050, tp = 20e-6;
  for (const short of [false, true]) {
    const q = await engine({ t: { aln: 20 }, only: true, short, aln: p });
    const exact = (n: number) => { if (!short || n % 2 === 0) return (n * vD) / (2 * tp); let a = ((n - 1) / 2) * Math.PI + (n === 1 ? 1e-9 : 0), b = (n * Math.PI) / 2; for (let i = 0; i < 100; i++) { const x = 0.5 * (a + b); if (0.065 * Math.tan(x) > x) b = x; else a = x; } return ((a + b) / 2 / Math.PI) * (vD / tp); };
    const e = q.modes.map((m) => ({ n: m.n, f: exact(m.n) }));
    let rs = 0; if (short) q.modes.filter((m) => m.n % 2).forEach((m) => { const o = (m.n * vD) / (2 * tp); rs = Math.max(rs, Math.abs((o - m.f) / (o - exact(m.n)) - 1)); });
    out[short ? 'piezo_plate_short' : 'piezo_plate_open'] = { modes: q.modes.length, n_first: q.modes[0]!.n, n_last: q.modes.at(-1)!.n, ...worst(q.modes, e), ...(short ? { max_rel_error_of_open_short_split: rs, formula_code_vs_exact: Math.max(...shortModes(q.layers, 0.95e9, 5.05e9).map((f, i) => Math.abs(f / e[i]!.f - 1))) } : {}), ...info(q), rows: q.modes.map((m) => [m.n, m.f, exact(m.n)]) };
  }
  save('results-exact.json', out); console.log(JSON.stringify(out, (k, v) => (k === 'rows' ? undefined : v), 1));
} else if (stage === 'freeze') {
  if (existsSync(new URL('frozen.json', here))) throw new Error('frozen.json exists');
  const h = (u: URL) => createHash('sha256').update(readFileSync(u)).digest('hex'), o: Any = {};
  for (const f of ['setup.yaml', 'plan.json', 'run.ts', 'tmm.ts']) o[f] = h(new URL(f, here));
  for (const f of ['DevLog/research/paper-pool/runs/blind/tian2020-hbar-sin-photonics.yaml', 'materials/silicon.yaml', 'materials/sio2-thermal-oxide.yaml', 'materials/fused-silica.yaml', 'materials/aluminum.yaml', 'materials/si3n4-lpcvd.yaml']) o[f] = h(new URL(f, root));
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: o });
} else if (stage === 'base') {
  const out: Any = { run_at: new Date().toISOString() };
  for (const [name, c] of [['main', {}], ['paper_table_velocities', VARIANT]] as Array<[string, Case]>) {
    const r = await engine(c), tm = tmmOf(r.layers), m = metrics(r.modes);
    out[name] = { engine: m, formula: metrics(tm), engine_vs_formula: { ...worst(r.modes, tm), same_count: r.modes.length === tm.length }, run: info(r), layers_v_mps: r.layers.map((l) => +Math.sqrt(l.c / l.rho).toFixed(1)), notes: r.notes };
    csv(`modes-${name}.csv`, r.modes, tm); line(name, m); line(name + ' formula', out[name].formula); console.log(JSON.stringify(out[name].engine_vs_formula), JSON.stringify(out[name].run));
  }
  save(existsSync(new URL('first-result.json', here)) ? 'results-base.json' : 'first-result.json', out);
} else if (stage === 'convergence') {
  const rows: Any[] = [], put = (k: string, r: Any, tm: Mode[]) => { const m = metrics(r.modes), t = metrics(tm); let e = 0; const mt = new Map(tm.map((x) => [x.n, x.f])); for (let i = 1; i < r.modes.length; i++) e = Math.max(e, Math.abs(r.modes[i].f - r.modes[i - 1].f - (mt.get(r.modes[i].n)! - mt.get(r.modes[i - 1].n)!))); rows.push({ mesh: k, mean_MHz: m.mean_MHz, mean_minus_formula_kHz: (m.mean_MHz - t.mean_MHz) * 1e3, max_local_spacing_error_kHz: e / 1e3, max_rel_frequency_error: worst(r.modes, tm).max_rel, range: m.range, maxima_GHz: m.maxima_GHz, deviation_MHz: m.deviation_MHz, ...info(r) }); line(k, m); console.log('  ', e / 1e3, 'kHz worst spacing error', JSON.stringify(info(r))); };
  const b = await engine({}); const L = b.layers, tm = tmmOf(L); put('engine mesh h 0.1 um, order 2', b, tm);
  put('engine mesh h 0.05 um (nested), order 2', await engine({}, 0.5), tm);
  for (const [o, h] of [[2, 0.4], [2, 0.2], [2, 0.1], [1, 0.1], [1, 0.05], [1, 0.025]] as Array<[1 | 2, number]>) put(`structured mesh h ${h} um, order ${o}`, await direct(L, o, h * 1e-6, 0.95e9, 5.05e9), tm);
  save('results-convergence.json', { run_at: new Date().toISOString(), rows });
} else if (stage === 'sensitivity') {
  const ox = Math.sqrt(73e9 * 0.84 / (1.16 * 0.68) / 2200);
  const cases: Array<[string, Case]> = [['base', {}], ['Si thickness -5 um (assumed)', { t: { si: 225 } }], ['Si thickness +5 um (assumed)', { t: { si: 235 } }],
    ['SiO2 thickness -5 % (assumed)', { t: { ox: 5.13 } }], ['SiO2 thickness +5 % (assumed)', { t: { ox: 5.67 } }], ['AlN thickness -5 % (assumed)', { t: { aln: 0.95 } }], ['AlN thickness +5 % (assumed)', { t: { aln: 1.05 } }],
    ['Al thickness -10 % (assumed)', { t: { al: 0.09 } }], ['Al thickness +10 % (assumed)', { t: { al: 0.11 } }], ['Mo thickness -10 % (assumed)', { t: { mo: 0.09 } }], ['Mo thickness +10 % (assumed)', { t: { mo: 0.11 } }],
    ['SiO2 velocity -2 %', { v: { ox: [2200, ox * 0.98] } }], ['SiO2 velocity +2 %', { v: { ox: [2200, ox * 1.02] } }], ['SiO2 velocity 5640 m/s (blind file)', { v: { ox: TABLE.ox! } }], ['Al 2700 kg/m3, 6300 m/s (blind file)', { v: { al: TABLE.al! } }],
    ['AlN kt2 5.5 % (stiffened C33 kept)', { aln: aln(0.055) }], ['AlN constant-field C33 403 GPa', { aln: { ...aln(0.065), cE: 3300 * 11050 ** 2 } }], ['series resonances (both electrodes at zero volt)', { short: true }],
    ['filler constants changed', { filler: true }]];
  const rows: Any[] = [];
  for (const [name, c] of cases) { try { const r = await engine(c), m = metrics(r.modes), t = tmmOf(r.layers, c.short); rows.push({ case: name, ...m, formula_max_rel: worst(r.modes, t).max_rel, ...info(r) }); line(name, m); } catch (e) { rows.push({ case: name, error: (e as Error).message }); console.log(name, (e as Error).message); } }
  save('results-sensitivity.json', { run_at: new Date().toISOString(), rows });
} else if (stage === 'withheld') {
  const w = JSON.parse(read('withheld.json')), out: Any = { run_at: new Date().toISOString(), label: 'not independent: thicknesses of the authors\' model table' };
  for (const [name, c] of [['main_constants', { t: w.thickness_um }], ['paper_table_velocities', { t: w.thickness_um, ...VARIANT }]] as Array<[string, Case]>) { const r = await engine(c), tm = tmmOf(r.layers); out[name] = { engine: metrics(r.modes), formula: metrics(tm), run: info(r) }; line(name, out[name].engine); csv(`modes-withheld-${name}.csv`, r.modes, tm); }
  save('results-withheld.json', out);
} else throw new Error('stage: exact | freeze | base | convergence | sensitivity | withheld');
console.log(`total ${((performance.now() - t00) / 1000).toFixed(1)} s, peak resident memory ${mem()} MiB`);
