// Steps of the follow-up (not blind), from the repo root: node run.ts repeat | a <part k/n> | b <part k/n> | fine <id> [event]
// One line per solve in results/*.jsonl; finished ones are skipped.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { COARSE, FINE, pulse, show, source, type Case, type Rest } from './lib.ts';
import type { Json } from '../../../packages/eval/src/repro/model.ts';
const [step, arg, only] = process.argv.slice(2), file = (s: string): URL => new URL(`./results/${s}.jsonl`, import.meta.url);
const read = (s: string): Map<string, any> => new Map(existsSync(file(s)) ? readFileSync(file(s), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.id, r]) : []);
const put = async (s: string, id: string, f: () => Promise<object>): Promise<any> => { const old = read(s).get(id); if (old) return old; const l = `{"id":"${id}","at":"${new Date().toISOString()}",${show(await f()).slice(1)}`; appendFileSync(file(s), `${l}\n`); console.log(l.slice(0, 330)); return JSON.parse(l); };
/** h null: ideal joint. pads: the same joint also on square pad and attachment pads. P: guess of the heat into the sensor (W) */
const SERIES = [...[5.3, null, 0.053, 0.53, 1.7, 17, 53, 530, 5300].map((h) => ({ h, pads: false })), ...[5.3, 0.053, 0.53, 53, 530, 5300].map((h) => ({ h, pads: true }))].map((c) => ({ ...c, id: `${c.h === null ? 'ideal' : c.h}${c.pads ? ' also pads' : ''}` }));
// the slider range of h_joint (1 to 50) is widened in memory only; the conductivity of the pads is set as in the frozen run.ts
const PADS: Json = { 'physics.ht.settings.conductivity': [{ select: ['dom:dev.deep', 'dom:dev.mid', 'dom:dev.upper'], k: 'k_si*T^3' }, { select: ['dom:dev.ep'], k: '5*S_ep*d_film*D*T^4' }, { select: ['dom:dev.film'], k: 'k_au*T*d_film/D' }, { select: ['dom:dev.joint'], k: 'h_joint*D' }, { select: ['dom:dev.ribbon', 'dom:dev.body'], k: 'k_au*T' }] };
const model = (c: { h: number | null; pads: boolean }, file: string): Case => ({ model: file, params: c.h === null ? { ideal_joint: 1 } : { ideal_joint: 0, h_joint: c.h }, set: { 'params.h_joint.range': [0.01, 1e4], ...(c.pads ? PADS : {}) } });
const G0 = 5.8369e-8, guess = (c: { h: number | null }, G: number): number => 0.0921 + (c.h === null || c.h > 50 ? 3.5e-9 : c.h < 1 ? 5e-10 : 1.65e-9) / G;
const split = <T>(a: T[]): T[] => { const [k, n] = (arg ?? '1/1').split('/').map(Number) as [number, number]; return a.filter((_, i) => i % n === k - 1); };
if (step === 'repeat') for (const e of ['absorber', 'chip'] as const) await put('repeat', `visitor model ${e}`, () => pulse(model(SERIES[0]!, COARSE), G0, 0.1204299, e, 5.3));
else if (step === 'a') for (const c of split(SERIES)) { const q = model(c, COARSE), r = await put('a', `${c.id} | rest`, () => source(q, G0, guess(c, G0))); for (const e of ['absorber', 'chip'] as const) await put('a', `${c.id} | ${e}`, () => pulse(q, G0, r.T_src, e, c.h)); }
else if (step === 'b') for (const c of split(SERIES)) {
  const q = model(c, COARSE), GOAL = 8.2, rest0 = read('a').get(`${c.id} | rest`) as Rest;
  const trial = async (G: number): Promise<any> => { const id = `${c.id} | G ${Number(G.toPrecision(5)).toExponential()}`, r = await put('b-trials', `${id} | rest`, () => source(q, G, 0.0921 + rest0.P_pW * 1e-12 / G)); return { ...await put('b-trials', `${id} | absorber`, () => pulse(q, G, r.T_src, 'absorber', c.h)), G, T_src: r.T_src }; };
  const L = await put('b', `${c.id} | layer`, async () => {
    const tau = (r: any): number => r.t_1e_ms ?? 99; let lo = await trial(1e-10), hi = await trial(1e-4);
    if (tau(lo) < GOAL || tau(hi) > GOAL) return { G: null, longest_ms: lo.t_1e_ms, shortest_ms: hi.t_1e_ms };
    const a = read('a').get(`${c.id} | absorber`); if (a) { const m = { ...a, G: G0 }; if (tau(m) > GOAL) lo = m; else hi = m; }
    for (let k = 0; k < 14; k++) {
      const wide = Math.log(hi.G / lo.G) > 3, x = wide || tau(lo) > 20 ? 0.5 : Math.min(0.95, Math.max(0.05, (tau(lo) - GOAL) / (tau(lo) - tau(hi)))), r = await trial(Number((lo.G * (hi.G / lo.G) ** x).toPrecision(5)));
      if (Math.abs(tau(r) - GOAL) < 0.02) return { G: r.G, T_src: r.T_src, t_1e_ms: r.t_1e_ms, longest_ms: null };
      if (tau(r) > GOAL) lo = r; else hi = r;
    }
    return { G: null, reason: 'no convergence in 14 trials' };
  });
  if (L.G) await put('b', `${c.id} | chip`, () => pulse(q, L.G, L.T_src, 'chip', c.h));
}
else if (step === 'fine') { const c = SERIES.find((s) => s.id === arg); if (!c) throw new Error(`no case '${arg}'`); const q = model(c, FINE), r = await put('fine', `${c.id} | rest`, () => source(q, G0, (read('a').get(`${c.id} | rest`) as Rest).T_src)); for (const e of ['absorber', 'chip'] as const) if (!only || only === e) await put('fine', `${c.id} | ${e}`, () => pulse(q, G0, r.T_src, e, c.h)); }
else throw new Error('step: repeat, a, b, fine');
