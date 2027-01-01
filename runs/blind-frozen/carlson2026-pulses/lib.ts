// Blind run of the pulses: steady state with the feedback layer, one event, and the numbers read from it. Run from the repo root.
import { Worker } from 'node:worker_threads';
import { buildModel, loadEngine, type Json } from '../../../packages/eval/src/repro/model.ts';
import { callPrepare } from '../../../packages/eval/src/registry.ts';
import { REPO_ROOT } from '../../../packages/eval/src/node-io.ts';

new Worker(`setInterval(()=>{const m=process.memoryUsage.rss()/1048576;if(m>2000){require('node:fs').writeSync(2,'MEMORY '+Math.round(m)+'\\n');process.kill(process.pid,'SIGKILL')}},100)`, { eval: true }).unref();
const engine = await loadEngine();
export const MODEL = 'runs/blind-frozen/carlson2026-pulses/model.yaml';
const R6: number[][] = []; for (const [a, w] of [[0.445948490915965, 0.223381589678011], [0.091576213509771, 0.109951743655322]] as const) for (let k = 0; k < 3; k++) { const L = [a, a, a]; L[k] = 1 - 2 * a; R6.push([...L, w]); }

async function solve(study: 'steady' | 'pulse', params: Json, set: Json): Promise<{ sol: any; mesh: any; val: (n: string) => number; seconds: number }> {
  const t0 = performance.now();
  const { spec, physicsId } = buildModel(engine, { dir: REPO_ROOT, model: MODEL, params, set, study, version: 1 } as never, null, { ids: [], params: {}, change: null, level: 1 });
  const ctx = await callPrepare(engine.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: 1, dtFactor: 1, signal: new AbortController().signal } as never) as any;
  const sol = await engine.registry.runStudy!(ctx) as any;
  return { sol, mesh: ctx.mesh, val: (n) => (sol.scalars[n] ?? sol.scalars[`ht.${n}`])?.value, seconds: (performance.now() - t0) / 1000 };
}
/** weights of the nodes for the mean of T over upward faces `ids` (exact for quadratic triangles) and their area */
function faceMean(m: any, ids: string[]): { mean: (T: Float64Array) => number; area: number } {
  const w = new Map<number, number>(), idx = new Set(m.entities.boundaries.flatMap((b: any, i: number) => (ids.includes(b.id) ? [i] : []))); let A = 0;
  for (let f = 0; f < m.facets.boundary.length; f++) if (idx.has(m.facets.boundary[f])) {
    const n = Array.from({ length: 6 }, (_, a) => m.facets.conn[6 * f + a] as number), x = (i: number, d: number): number => m.nodes[3 * n[i]! + d];
    const S = Math.abs((x(1, 0) - x(0, 0)) * (x(2, 1) - x(0, 1)) - (x(1, 1) - x(0, 1)) * (x(2, 0) - x(0, 0))) / 2; A += S;
    for (let e = 3; e < 6; e++) w.set(n[e]!, (w.get(n[e]!) ?? 0) + S / 3);
  }
  const list = [...w]; return { area: A, mean: (T) => list.reduce((s, [i, v]) => s + v * T[i]!, 0) / A };
}
function domainMean(m: any, ids: string[]): (T: Float64Array) => number {
  const w = new Map<number, number>(); let V = 0;
  for (let c = 0; c < m.cells.domain.length; c++) if (ids.includes(m.entities.domains[m.cells.domain[c]].id.slice(4))) {
    const n = Array.from({ length: 10 }, (_, a) => m.cells.conn[10 * c + a] as number), x = (i: number, d: number): number => m.nodes[3 * n[i]! + d] - m.nodes[3 * n[0]! + d];
    const v = Math.abs(x(1, 0) * (x(2, 1) * x(3, 2) - x(2, 2) * x(3, 1)) - x(1, 1) * (x(2, 0) * x(3, 2) - x(2, 2) * x(3, 0)) + x(1, 2) * (x(2, 0) * x(3, 1) - x(2, 1) * x(3, 0))) / 6; V += v;
    n.forEach((i, k) => w.set(i, (w.get(i) ?? 0) + v * (k < 4 ? -1 / 20 : 1 / 5)));
  }
  const list = [...w]; return (T) => list.reduce((s, [i, v]) => s + v * T[i]!, 0) / V;
}
const FREE = ['bnd:tes.film.top#1'];
export const flowing = { E_abs: 0, E_chip: 0 };
/** Source temperature (mK) for which the sensor film has its mean at Tc, for a given conductance (W/K). `first`: a guess. */
export async function source(G: number, params: Json, set: Json, first: { P: number; face: number }, Tc = 0.092): Promise<{ T_src: number; P: number; film: number; face: number; tries: number }> {
  let Ts = first.face + first.P / G, last: [number, number] | null = null;
  for (let k = 1; ; k++) {
    const s = await solve('steady', { ...params, ...flowing, G_fb: G, T_src: Ts * 1e3 }, set), T = s.sol.fields.find((f: any) => /(^|\.)T$/.test(f.name)).data as Float64Array;
    const face = faceMean(s.mesh, FREE), film = domainMean(s.mesh, ['tes.film'])(T), fm = face.mean(T), P = G * (Ts - fm), miss = film - Tc;
    if (Math.abs(miss) < 1e-7 || k >= 6) return { T_src: Ts, P, film, face: fm, tries: k };
    const slope = last ? (Ts - last[0]) / (film - last[1]) : 1 + (4 * P / film) / G; last = [Ts, film]; Ts -= miss * slope;
  }
}
/** energy of the event as the time formula of the solver counts it, over the stated one */
export function counted(t: ArrayLike<number>, tp: number): number {
  const q = (x: number): number => x / tp ** 2 * Math.exp(-x / tp); let sum = 0, last = 0;
  for (let i = 1; i < t.length; i++) { const h = t[i]! - t[i - 1]!, w = i > 1 ? h / (t[i - 1]! - t[i - 2]!) : 0, c0 = i > 1 ? (1 + 2 * w) / (1 + w) : 1, c2 = i > 1 ? w * w / (1 + w) : 0; last = (h * q(t[i]!) + c2 * last) / c0; sum += last; }
  return sum;
}
export interface Pulse { peak_pW: number; t_peak_ms: number; t_1e_ms: number | null; P0_pW: number; signed_pW: number; counted: number; E_error: number; closure: number; steps: number; nodes: number; seconds: number; mb: number; notes: string[]; t_ms: number[]; dP_pW: number[]; Tabs_mK: number[]; Tmax_mK: number }
export async function pulse(params: Json, set: Json): Promise<Pulse> {
  const s = await solve('pulse', params, set), G = Number(params.G_fb), Ts = Number(params.T_src) * 1e-3, tp = Number(params.t_p ?? 5) * 1e-6, E = (Number(params.E_abs ?? 1) + Number(params.E_chip ?? 0)) * 1e-12;
  const F = s.sol.fields.filter((f: any) => /(^|\.)T$/.test(f.name)), t = Array.from((s.sol.steps?.values ?? s.sol.times) as ArrayLike<number>);
  const face = faceMean(s.mesh, FREE), bath = faceMean(s.mesh, ['bnd:long_l.film.top', 'bnd:long_r.film.top']), abs = domainMean(s.mesh, ['abs_o.ribbon', 'hit_a.ribbon', 'abs_o.body', 'hit_a.body']);
  const P = F.map((f: any) => G * (Ts - face.mean(f.data))) as number[], B = F.map((f: any) => 5.3 * bath.area * (bath.mean(f.data) - Number(params.T_bath ?? 20) * 1e-3)) as number[], d = P.map((v) => P[0]! - v);
  let k = 0; d.forEach((v, i) => { if (Math.abs(v) > Math.abs(d[k]!)) k = i; });
  const top = d[k]!; let te: number | null = null;
  for (let i = k + 1; i < d.length; i++) if (d[i]! / top <= Math.exp(-1)) { const a = Math.log(Math.max(d[i - 1]! / top, 1e-300)), b = Math.log(Math.max(d[i]! / top, 1e-300)); te = t[i - 1]! + (t[i]! - t[i - 1]!) * (-1 - a) / (b - a) - t[k]!; break; }
  let out = 0; for (let i = 1; i < t.length; i++) out += (t[i]! - t[i - 1]!) * ((B[i]! - B[0]! + d[i]!) + (B[i - 1]! - B[0]! + d[i - 1]!)) / 2;
  let Tmax = 0; for (const f of F) for (const v of f.data as Float64Array) if (v > Tmax) Tmax = v;
  const c = counted(t, tp);
  return { peak_pW: Math.abs(top) * 1e12, signed_pW: top * 1e12, t_peak_ms: t[k]! * 1e3, t_1e_ms: te === null ? null : te * 1e3, P0_pW: P[0]! * 1e12, counted: c, E_error: s.val('E_error'), closure: E > 0 ? (out + s.val('E_stored')) / (E * c) - 1 : NaN,
    steps: t.length - 1, nodes: s.mesh.nodes.length / 3, seconds: s.seconds, mb: Math.round(process.resourceUsage().maxRSS / 1024), notes: (s.sol.notes ?? []).filter((n: string) => !/^mesh/.test(n)),
    t_ms: t.map((v) => v * 1e3), dP_pW: d.map((v) => v * 1e12), Tabs_mK: F.map((f: any) => abs(f.data) * 1e3), Tmax_mK: Tmax * 1e3 };
}
export const show = (o: object): string => JSON.stringify(o, (_, v) => (typeof v === 'number' ? Number(v.toPrecision(7)) : v));
