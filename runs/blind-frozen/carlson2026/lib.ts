// Blind run of the chip model: one solve, and the numbers read from it. Run from the repo root.
import { Worker } from 'node:worker_threads';
import { buildModel, loadEngine, type Json } from '../../../packages/eval/src/repro/model.ts';
import { callPrepare } from '../../../packages/eval/src/registry.ts';
import { REPO_ROOT } from '../../../packages/eval/src/node-io.ts';

// stop above 2 GB
new Worker(`setInterval(()=>{const m=process.memoryUsage.rss()/1048576;if(m>2000){require('node:fs').writeSync(2,'MEMORY '+Math.round(m)+'\\n');process.kill(process.pid,'SIGKILL')}},100)`, { eval: true }).unref();
const engine = await loadEngine();
export const SIM = 'sims/tes-chip-steady.yaml';
const level = (h: string, hs: string, nz: number): Json => ({ 'mesh.size.hmax': h, 'mesh.refine.0.h': hs, 'geometry.features.dev.settings.layers.deep.nz': nz, 'geometry.features.dev.settings.layers.upper.nz': nz });
/** coarse = the model file as it is; medium = main run; fine = check */
export const LEVELS: Record<string, Json> = { coarse: level('0.4 mm', '0.08 mm', 1), medium: level('0.25 mm', '0.05 mm', 2), fine: level('0.18 mm', '0.036 mm', 3) };
/** Uniform heat flux on the free face of the thermometer in place of the fixed temperature. P in W. */
const heater = (P: number, area: number): Json => ({ id: 'tes_hold', type: 'heat-flux', select: ['bnd:tes.film.top#1'], settings: { q: { value: P / area, unit: 'W/m^2' } } });
/** Amendment 1: the first condition carries no heat (h = 0); the engine starts its iteration from the temperature named there. */
export const flux = (P: number, area: number): Json => ({ 'physics.ht.bcs': [
  { id: 'start', type: 'convection', select: ['bnd:tes.film.top#1'], settings: { h: { value: 0, unit: 'W/(m^2*K)' }, T_ext: { value: 0.06, unit: 'K' } } }, heater(P, area),
  { id: 'bath', type: 'convection', select: ['bnd:long_l.film.top', 'bnd:long_r.film.top'], settings: { h: 'h_bath', T_ext: 'T_bath' } }] });
export const POINTS: Array<[number, number]> = [[0.12, 4.78], [0.12, 2.45], [0.12, 0.12], [1.1, 2.6], [2.0, 0.9], [2.45, 4.78]];

export interface Out { P: number; Pbath: number; balance: number; T: Record<string, number>; points: Array<number | null>; paths: Record<string, number>; area: number; nodes: number; seconds: number; mb: number; notes: string[] }
export async function run(params: Json, set: Json = {}, model: string | Json = SIM): Promise<Out> {
  const t0 = performance.now();
  const { spec, study, physicsId } = buildModel(engine, { dir: REPO_ROOT, model, params, set, version: 1 } as never, null, { ids: [], params: {}, change: null, level: 1 });
  const ctx = await callPrepare(engine.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: 1, dtFactor: 1, signal: new AbortController().signal } as never) as any;
  const sol = await engine.registry.runStudy!(ctx) as any, m = ctx.mesh, X = m.nodes as Float64Array;
  const T = (sol.fields as any[]).find((f) => /(^|\.)T$/.test(f.name)).data as Float64Array;
  const val = (n: string): number => (sol.scalars[n] ?? sol.scalars[`ht.${n}`])?.value;
  const p3 = (i: number): number[] => [X[3 * i]!, X[3 * i + 1]!, X[3 * i + 2]!];
  const domains: Record<string, number> = {};
  for (let d = 0; d < m.entities.domains.length; d++) {
    let V = 0, s = 0;
    for (let c = 0; c < m.cells.domain.length; c++) if (m.cells.domain[c] === d) {
      const n = Array.from({ length: 10 }, (_, a) => m.cells.conn[10 * c + a] as number), [a, b, e, f] = n.slice(0, 4).map(p3) as number[][];
      const u = [0, 1, 2].map((k) => b![k]! - a![k]!), v = [0, 1, 2].map((k) => e![k]! - a![k]!), w = [0, 1, 2].map((k) => f![k]! - a![k]!);
      const vol = Math.abs(u[0]! * (v[1]! * w[2]! - v[2]! * w[1]!) - u[1]! * (v[0]! * w[2]! - v[2]! * w[0]!) + u[2]! * (v[0]! * w[1]! - v[1]! * w[0]!)) / 6;
      V += vol; n.forEach((i, k) => { s += vol * T[i]! * (k < 4 ? -1 / 20 : 1 / 5); });
    }
    domains[m.entities.domains[d].id.slice(4)] = s / V; domains[`V:${m.entities.domains[d].id.slice(4)}`] = V;
  }
  // integrals over horizontal faces at height z above a 2D part, of g(T), 6-node triangles with a 6-point rule of order 4
  const R6: number[][] = []; for (const [a, w] of [[0.445948490915965, 0.223381589678011], [0.091576213509771, 0.109951743655322]] as const) for (let k = 0; k < 3; k++) { const L = [a, a, a]; L[k] = 1 - 2 * a; R6.push([...L, w]); }
  const face = (want: (id: string) => boolean, g: (t: number) => number): { I: number; A: number } => {
    let I = 0, A = 0;
    const idx = new Set(m.entities.boundaries.flatMap((b: any, i: number) => ([b.id, ...(b.parent ?? [])].some(want) ? [i] : [])));
    const tag = m.facets.boundary ?? m.facets.entity ?? m.facets.tag;
    for (let f = 0; f < tag.length; f++) if (idx.has(tag[f])) {
      const n = Array.from({ length: 6 }, (_, a) => m.facets.conn[6 * f + a] as number), [a, b, c] = n.slice(0, 3).map(p3) as number[][];
      const S = Math.abs((b![0]! - a![0]!) * (c![1]! - a![1]!) - (b![1]! - a![1]!) * (c![0]! - a![0]!)) / 2; A += S;
      for (const [L0, L1, L2, w] of R6 as [number, number, number, number][]) { const N = [L0 * (2 * L0 - 1), L1 * (2 * L1 - 1), L2 * (2 * L2 - 1), 4 * L0 * L1, 4 * L1 * L2, 4 * L2 * L0]; I += S * w * g(n.reduce((s, i, k) => s + N[k]! * T[i]!, 0)); }
    }
    return { I, A };
  };
  const paths: Record<string, number> = {}, free = face((id) => id === 'bnd:tes.film.top#1', () => 0).A;
  const sc = (spec as any).params, si = (k: string, f: number): number => Number((params[k] as any) ?? sc[k].value) * f;   // overridden params are given in the unit of the file
  const Sd = si('S_ep', 1) * si('d_film', 1e-9), hj = si('h_joint', 1), hb = si('h_bath', 1), Tb = si('T_bath', 1e-3);
  for (const d of ['tes', 'gpad', 'small', 'att_l', 'att_r', 'long_l', 'long_r']) paths[`ep ${d}`] = Sd * (face((i) => i === `bnd:${d}.ep.top`, (t) => t ** 5).I - face((i) => i === `bnd:${d}.ep.bottom`, (t) => t ** 5).I);
  for (const d of ['long_l', 'long_r']) paths[`bath ${d}`] = face((i) => i === `bnd:${d}.film.top`, (t) => hb * (t - Tb)).I;
  paths['joint'] = Number(params.ideal_joint ?? 0) > 0.5 ? NaN : hj * ['c_wide', 'c_nar'].reduce((s, d) => s + face((i) => i === `bnd:${d}.joint.bottom`, (t) => t).I - face((i) => i === `bnd:${d}.joint.top`, (t) => t).I, 0);
  const points = POINTS.map(([x, y]) => { try { const v = engine.registry.sample!(sol, 'T', [[x * 1e-3, y * 1e-3, 0]] as never, { mesh: m } as never)[0] as number; return Number.isFinite(v) ? v : null; } catch { return null; } });
  const vm = (ids: string[]): number => { let s = 0, V = 0; for (const i of ids) { s += domains[i]! * domains[`V:${i}`]!; V += domains[`V:${i}`]!; } return s / V; };
  return { P: val('P_fixed') || val('P_flux'), Pbath: -val('P_convection'), balance: val('P_error'), area: free, paths, points,
    T: { tes: domains['tes.film']!, gpad: domains['gpad.film']!, absorber: vm(['abs.ribbon', 'abs.body']), silicon: vm(['si.deep', 'si.upper']), long_l: domains['long_l.film']!, long_r: domains['long_r.film']!, small: domains['small.film']! },
    nodes: X.length / 3, seconds: (performance.now() - t0) / 1000, mb: Math.round(process.resourceUsage().maxRSS / 1024), notes: (sol.notes ?? []).filter((s: string) => s.startsWith('iteration')) };
}
/** Thermometer heated by a uniform flux with its mean at Tc: secant in the power, started from the fixed-temperature solve. */
export async function held(params: Json, set: Json = {}): Promise<{ main: Out; fixed: Out; tries: number[][] }> {
  const Tc = 0.092, fixed = await run(params, set), tries: number[][] = [];
  let P0 = fixed.P, o = await run(params, { ...set, ...flux(P0, fixed.area) }); tries.push([P0, o.T.tes!]);
  let slope = P0 / o.T.tes! * 4;   // first guess of dP/dT; replaced by the secant
  while (Math.abs(o.T.tes! - Tc) > 1e-8 && tries.length < 8) {
    const P1 = P0 + slope * (Tc - o.T.tes!), T0 = o.T.tes!;
    o = await run(params, { ...set, ...flux(P1, fixed.area) }); tries.push([P1, o.T.tes!]); slope = (P1 - P0) / (o.T.tes! - T0); P0 = P1;
  }
  return { main: o, fixed, tries };
}
export const show = (o: Out): string => JSON.stringify(o, (k, v) => (typeof v === 'number' ? Number(v.toPrecision(7)) : v));
