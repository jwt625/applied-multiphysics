// Follow-up on the joint (not blind). Changed copy of ../../blind-frozen/carlson2026-pulses/lib.ts: reads linear and quadratic
// meshes, and also the heat through each layer and the heat stored in each part. Run from the repo root.
import { Worker } from 'node:worker_threads';
import { buildModel, loadEngine, type Json } from '../../../packages/eval/src/repro/model.ts';
import { callPrepare } from '../../../packages/eval/src/registry.ts';
import { REPO_ROOT } from '../../../packages/eval/src/node-io.ts';

new Worker(`setInterval(()=>{const m=process.memoryUsage.rss()/1048576;if(m>2000){require('node:fs').writeSync(2,'MEMORY '+Math.round(m)+'\\n');process.kill(process.pid,'SIGKILL')}},100)`, { eval: true }).unref();
const engine = await loadEngine();
export const COARSE = 'sims/tes-chip-pulses.yaml', FINE = 'runs/blind-frozen/carlson2026-pulses/model.yaml';
export interface Case { model: string; params: Json; set: Json }
async function solve(study: 'steady' | 'pulse', c: Case, params: Json): Promise<{ sol: any; mesh: any; val: (n: string) => number; seconds: number }> {
  const t0 = performance.now();
  const { spec, physicsId } = buildModel(engine, { dir: REPO_ROOT, model: c.model, params: { ...c.params, ...params }, set: c.set, study, version: 1 } as never, null, { ids: [], params: {}, change: null, level: 1 });
  const ctx = await callPrepare(engine.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: 1, dtFactor: 1, signal: new AbortController().signal } as never) as any;
  const sol = await engine.registry.runStudy!(ctx) as any;
  return { sol, mesh: ctx.mesh, val: (n) => (sol.scalars[n] ?? sol.scalars[`ht.${n}`])?.value, seconds: (performance.now() - t0) / 1000 };
}
type Field = ArrayLike<number>;
/** mean over upward faces `ids` and their area */
function faceMean(m: any, ids: string[]): { mean: (T: Field) => number; area: number } {
  const w = new Map<number, number>(), idx = new Set(m.entities.boundaries.flatMap((b: any, i: number) => (ids.includes(b.id) ? [i] : []))), q = m.facets.conn.length / m.facets.boundary.length; let A = 0;
  if (idx.size !== ids.length) throw new Error(`faces not found: ${ids}`);
  for (let f = 0; f < m.facets.boundary.length; f++) if (idx.has(m.facets.boundary[f])) {
    const n = Array.from({ length: q }, (_, a) => m.facets.conn[q * f + a] as number), x = (i: number, d: number): number => m.nodes[3 * n[i]! + d];
    const S = Math.abs((x(1, 0) - x(0, 0)) * (x(2, 1) - x(0, 1)) - (x(1, 1) - x(0, 1)) * (x(2, 0) - x(0, 0))) / 2; A += S;
    for (let e = q === 6 ? 3 : 0; e < q; e++) w.set(n[e]!, (w.get(n[e]!) ?? 0) + S / 3);
  }
  const list = [...w]; return { area: A, mean: (T) => list.reduce((s, [i, v]) => s + v * T[i]!, 0) / A };
}
const QA = 0.1381966011250105, QB = 1 - 3 * QA, EDGES = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
/** integral over the domains whose id passes `pick` of f(T, dT/dz), four points per cell */
function volume(m: any, pick: (id: string) => boolean): { V: number; over: (T: Field, f: (T: number, Tz: number) => number) => number } {
  const q = m.cells.conn.length / m.cells.domain.length, cells: Array<{ n: number[]; v: number; gz: number[] }> = []; let V = 0;
  for (let c = 0; c < m.cells.domain.length; c++) if (pick(m.entities.domains[m.cells.domain[c]].id.slice(4))) {
    const n = Array.from({ length: q }, (_, a) => m.cells.conn[q * c + a] as number), x = (i: number, d: number): number => m.nodes[3 * n[i]! + d] - m.nodes[3 * n[0]! + d];
    const det = x(1, 0) * (x(2, 1) * x(3, 2) - x(2, 2) * x(3, 1)) - x(1, 1) * (x(2, 0) * x(3, 2) - x(2, 2) * x(3, 0)) + x(1, 2) * (x(2, 0) * x(3, 1) - x(2, 1) * x(3, 0));
    const g1 = (x(2, 0) * x(3, 1) - x(3, 0) * x(2, 1)) / det, g2 = (x(3, 0) * x(1, 1) - x(1, 0) * x(3, 1)) / det, g3 = (x(1, 0) * x(2, 1) - x(2, 0) * x(1, 1)) / det;
    if (q === 10) for (let e = 0; e < 6; e++) { const [a, b] = EDGES[e]!; for (let d = 0; d < 3; d++) if (Math.abs(x(4 + e, d) - (x(a, d) + x(b, d)) / 2) > 1e-9) throw new Error('order of the edge nodes'); }
    cells.push({ n, v: Math.abs(det) / 6, gz: [-g1 - g2 - g3, g1, g2, g3] }); V += Math.abs(det) / 6;
  }
  if (!cells.length) throw new Error('no cells');
  const pts = [0, 1, 2, 3].map((k) => [0, 1, 2, 3].map((i) => (i === k ? QB : QA)));
  return { V, over: (T, f) => {
    let s = 0;
    for (const { n, v, gz } of cells) for (const L of pts) {
      let t = 0, tz = 0;
      if (q === 4) for (let i = 0; i < 4; i++) { t += L[i]! * T[n[i]!]!; tz += gz[i]! * T[n[i]!]!; }
      else { for (let i = 0; i < 4; i++) { const T_ = T[n[i]!]!; t += L[i]! * (2 * L[i]! - 1) * T_; tz += (4 * L[i]! - 1) * gz[i]! * T_; }
        for (let e = 0; e < 6; e++) { const [a, b] = EDGES[e]!, T_ = T[n[4 + e]!]!; t += 4 * L[a]! * L[b]! * T_; tz += 4 * (L[a]! * gz[b]! + L[b]! * gz[a]!) * T_; } }
      s += v / 4 * f(t, tz);
    }
    return s;
  } };
}
const FREE = ['bnd:tes.film.top#1'], mean = (v: ReturnType<typeof volume>, T: Field): number => v.over(T, (t) => t) / v.V;
const has = (...ids: string[]) => (id: string): boolean => ids.includes(id);
const SI = (id: string): boolean => /\.(deep|mid|upper)$/.test(id), GOLD = (id: string): boolean => /\.(ribbon|body)$/.test(id), FILM = (id: string): boolean => /\.film$/.test(id);
const ABS = has('abs_o.ribbon', 'hit_a.ribbon', 'abs_o.body', 'hit_a.body');
const field = (sol: any): any[] => sol.fields.filter((f: any) => /(^|\.)T$/.test(f.name));
export interface Rest { G: number; T_src: number; P_pW: number; sensor_mK: number; square_mK: number; absorber_mK: number; attach_mK: number; silicon_mK: number; si_under_sensor_mK: number; si_under_square_mK: number; si_under_attach_mK: number; si_under_long_mK: number; long_mK: number; tries: number }
/** Source temperature (K) for which the sensor film has its mean at Tc, and the temperatures at rest. */
export async function source(c: Case, G: number, first: number, Tc = 0.092): Promise<Rest> {
  let Ts = first, last: [number, number] | null = null;
  for (let k = 1; ; k++) {
    const s = await solve('steady', c, { E_abs: 0, E_chip: 0, G_fb: G, T_src: Ts * 1e3 }), T = field(s.sol).at(-1)!.data as Field, m = s.mesh;
    const film = mean(volume(m, has('tes.film')), T), P = G * (Ts - faceMean(m, FREE).mean(T)), miss = film - Tc;
    if (Math.abs(miss) < 1e-7) { const a = (...i: string[]): number => 1e3 * mean(volume(m, has(...i)), T);
      return { G, T_src: Ts, P_pW: P * 1e12, sensor_mK: film * 1e3, square_mK: a('gpad.film'), absorber_mK: 1e3 * mean(volume(m, ABS), T), attach_mK: a('att_l.film', 'att_r.film'), silicon_mK: 1e3 * mean(volume(m, SI), T),
        si_under_sensor_mK: foot(m, T, ['tes']), si_under_square_mK: foot(m, T, ['gpad']), si_under_attach_mK: foot(m, T, ['att_l', 'att_r']), si_under_long_mK: foot(m, T, ['long_l', 'long_r']), long_mK: a('long_l.film', 'long_r.film'), tries: k }; }
    if (k >= 10) throw new Error(`source temperature: ${film}`);
    const slope: number = last && Math.abs(film - last[1]) > 1e-9 ? (Ts - last[0]) / (film - last[1]) : 1 + (4 * P / film) / G; last = [Ts, film]; Ts -= miss * slope;
  }
}
/** temperature (mK) of the silicon face under a pad, from the law of the layer on it: k = a T^4, so the heat per area is a (Tt^5 - Tb^5) / (5 D) */
function foot(m: any, T: Field, pads: string[]): number {
  const ep = volume(m, has(...pads.map((p) => `${p}.ep`))), top = faceMean(m, pads.map((p) => `bnd:${p}.ep.top`)).mean(T), D = ep.V / faceMean(m, pads.map((p) => `bnd:${p}.ep.top`)).area;
  return 1e3 * (top ** 5 - 5 * D * ep.over(T, (t, tz) => t ** 4 * tz) / ep.V) ** 0.2;
}
/** energy of the event as the time formula of the solver counts it, over the stated one */
export function counted(t: ArrayLike<number>, tp: number): number {
  const q = (x: number): number => x / tp ** 2 * Math.exp(-x / tp); let sum = 0, last = 0;
  for (let i = 1; i < t.length; i++) { const h = t[i]! - t[i - 1]!, w = i > 1 ? h / (t[i - 1]! - t[i - 2]!) : 0, c0 = i > 1 ? (1 + 2 * w) / (1 + w) : 1, c2 = i > 1 ? w * w / (1 + w) : 0; last = (h * q(t[i]!) + c2 * last) / c0; sum += last; }
  return sum;
}
const SD = 2e9 * 5e-7, CV = 19300 * 0.0037;
/** One event of 1 pJ. `h`: conductance of the joint at the sensor, null: gold */
export async function pulse(c: Case, G: number, Ts: number, event: 'absorber' | 'chip', h: number | null): Promise<any> {
  const s = await solve('pulse', c, { E_abs: event === 'absorber' ? 1 : 0, E_chip: event === 'chip' ? 1 : 0, G_fb: G, T_src: Ts * 1e3 }), m = s.mesh, E = 1e-12;
  const F = field(s.sol).map((f: any) => f.data as Field), t = Array.from((s.sol.steps?.values ?? s.sol.times) as ArrayLike<number>), n = t.length - 1;
  const face = faceMean(m, FREE), bath = faceMean(m, ['bnd:long_l.film.top', 'bnd:long_r.film.top']);
  const P = F.map((T) => G * (Ts - face.mean(T))), d = P.map((v) => P[0]! - v), B = F.map((T) => 5.3 * bath.area * (bath.mean(T) - 0.02));
  let k = 0; d.forEach((v, i) => { if (Math.abs(v) > Math.abs(d[k]!)) k = i; });
  const top = d[k]!; let te: number | null = null;
  for (let i = k + 1; i <= n; i++) if (d[i]! / top <= Math.exp(-1)) { const a = Math.log(Math.max(d[i - 1]! / top, 1e-300)), b = Math.log(Math.max(d[i]! / top, 1e-300)); te = t[i - 1]! + (t[i]! - t[i - 1]!) * (-1 - a) / (b - a) - t[k]!; break; }
  const cum = (y: number[]): number[] => { const o = [0]; for (let i = 1; i <= n; i++) o.push(o[i - 1]! + (t[i]! - t[i - 1]!) * (y[i]! - y[0]! + y[i - 1]! - y[0]!) / 2); return o; };
  const at = (y: number[], ms: number): number => { const x = ms * 1e-3, i = Math.max(0, t.findIndex((v, j) => j < n && t[j + 1]! >= x)); return y[i]! + (y[i + 1]! - y[i]!) * (x - t[i]!) / (t[i + 1]! - t[i]!); };
  const cE = counted(t, 5e-6), MS = [0.05, 0.2, 1, 2, 5, 20], part = (y: number[]): number[] => MS.map((q) => at(y, q) / (E * cE));
  /** extra heat up through the coupling layers since time 0, over the event energy, at the times MS (ms) */
  const up = (ids: string[], cond: (T: number) => number): number[] => { const v = volume(m, has(...ids)), D = 1e-5; return part(cum(F.map((T) => -v.over(T, (x, xz) => cond(x) * xz) / D))); };
  const ep = (T: number): number => 5 * SD * 1e-5 * T ** 4, hk = h === null ? (T: number) => 24 * T : () => h * 1e-5;
  const stored = (pick: (id: string) => boolean, f: (T: number) => number): number[] => { const v = volume(m, pick), y = F.map((T) => v.over(T, (x) => f(x))); return part(y.map((q) => q - y[0]!)); };
  const gold = (T: number): number => CV * T * T / 2;
  const back = cum(d.map((v) => v)), out = cum(B), E_stored = s.val('E_stored');
  let Tmax = 0; for (const T of F) for (let i = 0; i < T.length; i++) if (T[i]! > Tmax) Tmax = T[i]!;
  return { peak_pW: top * 1e12, t_peak_ms: t[k]! * 1e3, t_1e_ms: te === null ? null : te * 1e3, at_2ms_pW: at(d, 2) * 1e12, at_1ms_pW: at(d, 1) * 1e12, at_5ms_pW: at(d, 5) * 1e12, returned: back[n]! / (E * cE), to_bath: out[n]! / (E * cE), left: E_stored / (E * cE), counted: cE, closure: (back[n]! + out[n]! + E_stored) / (E * cE) - 1, E_error: s.val('E_error'), P0_pW: P[0]! * 1e12,
    MS, back: part(back), bath: part(out), ep_sensor: up(['tes.ep'], ep), ep_square: up(['gpad.ep'], ep), ep_attach: up(['att_l.ep', 'att_r.ep'], ep), ep_small: up(['small.ep'], ep), ep_long: up(['long_l.ep', 'long_r.ep'], ep), joint_up: up(['c_wide.joint', 'c_nar.joint'], hk),
    U_silicon: stored(SI, (T) => 2329 * 2.5e-4 * T ** 4 / 4), U_gold: stored(GOLD, gold), U_films: stored(FILM, (T) => gold(T) * 0.05),
    steps: n, nodes: m.nodes.length / 3, seconds: s.seconds, mb: Math.round(process.resourceUsage().maxRSS / 1024), Tmax_mK: Tmax * 1e3, t_ms: t.map((v) => v * 1e3), dP_pW: d.map((v) => v * 1e12), notes: (s.sol.notes ?? []).filter((q: string) => /warning/.test(q)) };
}
export const show = (o: object): string => JSON.stringify(o, (_, v) => (typeof v === 'number' ? Number(v.toPrecision(7)) : v));
