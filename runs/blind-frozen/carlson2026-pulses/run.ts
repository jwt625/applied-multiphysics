// Steps of the pulse stage: node run.ts <step> [part of the id]. One line per solve in results/<step>.jsonl; finished ones are skipped.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pulse, source, show, type Pulse } from './lib.ts';
import type { Json } from '../../../packages/eval/src/repro/model.ts';
const dir = new URL('./results/', import.meta.url); mkdirSync(dir, { recursive: true });
const step = process.argv[2]!, only = process.argv[3], file = (s: string): URL => new URL(`${s}.jsonl`, dir);
const read = (s: string): Map<string, any> => new Map(existsSync(file(s)) ? readFileSync(file(s), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.id, r]) : []);
const put = async (s: string, id: string, f: () => Promise<object>): Promise<any> => { const old = read(s).get(id); if (old) return old; const r = await f(), l = `{"id":"${id}","at":"${new Date().toISOString()}",${show(r).slice(1)}`; appendFileSync(file(s), `${l}\n`); console.log(l.slice(0, 420)); return JSON.parse(l); };
/** frozen steady state (stage 1, uniform flux, full plate): heat into the sensor and mean of its film */
const JOINTS: Record<string, { p: Json; P: number }> = { printed: { p: { ideal_joint: 0 }, P: 1.652742e-9 }, ideal: { p: { ideal_joint: 1 }, P: 3.681167e-9 } };
const names = Object.keys(JOINTS), A: Json = { E_abs: 1, E_chip: 0 };
/** source temperature for a sensor mean of 92 mK, then the absorber event */
const trial = async (j: string, G: number): Promise<any> => {
  const id = `${j} G ${Number(G.toPrecision(6)).toExponential()}`, src = await put('trials', `${id} source`, () => source(G, JOINTS[j]!.p, {}, { P: JOINTS[j]!.P, face: 0.0921 }));
  return { ...await put('trials', `${id} absorber`, () => pulse({ ...JOINTS[j]!.p, ...A, G_fb: G, T_src: src.T_src * 1e3 }, {})), G, T_src: src.T_src };
};
const TOL = 0.01;   // ms
/** conductance at which the decay time equals `goal` (ms), regula falsi in log G between known trials; null when even 1e-10 W/K decays faster */
const calibrate = async (j: string, goal: number): Promise<object> => {
  const low = await trial(j, 1e-10); if (!(low.t_1e_ms > goal)) return { G: null, longest_ms: low.t_1e_ms, reason: 'the decay time cannot be reached with a positive conductance' };
  const seen: any[] = [low]; let G = 1e-7;
  for (let k = 0; k < 10; k++) {
    const r = await trial(j, G); seen.push(r); if (Math.abs(r.t_1e_ms - goal) < TOL) return { G: r.G, T_src: r.T_src, t_1e_ms: r.t_1e_ms };
    const up = seen.filter((q) => q.t_1e_ms > goal).sort((q, w) => w.G - q.G)[0], down = seen.filter((q) => q.t_1e_ms <= goal).sort((q, w) => q.G - w.G)[0];
    if (!down) { G = r.G * 10; continue; }
    const x = up === low ? Math.log(down.G / 5) : Math.log(up.G) + (up.t_1e_ms - goal) / (up.t_1e_ms - down.t_1e_ms) * Math.log(down.G / up.G); G = Number(Math.exp(x).toPrecision(5));
  }
  return { G: null, reason: 'no convergence in 10 trials' };
};
const layer = (id: string): { G: number; T_src: number } | null => { const v = read('layer').get(id); return v?.G ? v : null; };
const both = async (s: string, id: string, p: Json, set: Json = {}, E = 1): Promise<void> => { for (const [n, e] of [['absorber', { E_abs: E, E_chip: 0 }], ['chip', { E_abs: 0, E_chip: E }]] as const) if (!only || `${id} ${n}`.includes(only)) await put(s, `${id} ${n}`, () => pulse({ ...p, ...e }, set)); };
const level = (h: string, hs: string, hh: string, nz: number): Json => ({ 'mesh.size.hmax': h, 'mesh.refine.0.h': hs, 'mesh.refine.1.h': hh, ...Object.fromEntries(['deep', 'mid', 'upper'].map((l) => [`geometry.features.dev.settings.layers.${l}.nz`, nz])) });
const T = 'studies.pulse.settings.', f = (id: string, k: string): string => `geometry.features.${id}.settings.${k}`, mm = (v: number): string => `${Number(v.toPrecision(8))} mm`;
const pads = (d: number): Json => Object.fromEntries([['long_l', 0.6, 4.4], ['long_r', 0.6, 3.6], ['gpad', 1, 1]].map(([i, w, h]) => [f(i as string, 'size'), [mm(Number(w) + 2 * d), mm(Number(h) + 2 * d)]]));
const JOINT_ON_PADS: Json = { 'physics.ht.settings.conductivity': [{ select: ['dom:dev.deep', 'dom:dev.mid', 'dom:dev.upper'], k: 'k_si*T^3' }, { select: ['dom:dev.ep'], k: '5*S_ep*d_film*D*T^4' }, { select: ['dom:dev.film'], k: 'k_au*T*d_film/D' }, { select: ['dom:c_wide.joint', 'dom:c_nar.joint'], k: 'if(ideal_joint > 0.5, k_au*T, h_joint*D)' }, { select: ['dom:c_g.joint', 'dom:c_l.joint', 'dom:c_r.joint'], k: 'h_joint*D' }, { select: ['dom:dev.ribbon', 'dom:dev.body'], k: 'k_au*T' }] };
/** variations: name, parameters, edits, energy (pJ), steady state changes */
const VARY: Array<[string, Json, Json, number, boolean]> = [
  ['energy 0.5 pJ', {}, {}, 0.5, false], ['energy 1.5 pJ', {}, {}, 1.5, false], ['event 1 us', { t_p: 1 }, { [`${T}dt`]: '0.2 us' }, 1, false], ['event 50 us', { t_p: 50 }, {}, 1, false],
  ['absorber 30 um', { t_abs: 30 }, {}, 1, false], ['absorber 60 um', { t_abs: 60 }, {}, 1, false],
  ['attachment pads 0.1 mm', { a_att: 0.1 }, {}, 1, true], ['attachment pads 0.3 mm', { a_att: 0.3 }, {}, 1, true],
  ['long and square pads smaller', {}, pads(-0.03), 1, true], ['long and square pads larger', {}, pads(0.03), 1, true],
  ['ribbon to absorber narrower, thinner', { w_rib: 0.12, t_rib: 22 }, {}, 1, true], ['ribbon to absorber wider, thicker', { w_rib: 0.16, t_rib: 34 }, {}, 1, true],
  ['joint 5.3 also on square pad and attachment pads', {}, JOINT_ON_PADS, 1, true], ['electron-phonon 1.4e9', { S_ep: 1.4e9 }, {}, 1, true], ['electron-phonon 3.8e9', { S_ep: 3.8e9 }, {}, 1, true],
];
const each = async (id: (j: string) => string, run: (j: string, p: Json, L: { G: number; T_src: number }) => Promise<void>): Promise<void> => { for (const j of names) { const L = layer(id(j)); if (L) await run(j, { ...JOINTS[j]!.p, G_fb: L.G, T_src: L.T_src * 1e3 }, L); } };
/** a changed model needs its own source temperature; the conductance stays */
const own = async (s: string, id: string, p: Json, set: Json, L: { G: number }, j: string): Promise<number> => (await put(s, `${id} source`, () => source(L.G, p, set, { P: JOINTS[j]!.P, face: 0.0921 }))).T_src * 1e3;
if (step === 'calibrate') for (const [goal, tag] of [[8.2, ''], [7.2, ' 7.2 ms'], [9.2, ' 9.2 ms']] as const) for (const j of names) { if (only && `${j}${tag}` !== only) continue; await put('layer', `${j}${tag}`, () => calibrate(j, goal)); }
else if (step === 'main') await each((j) => j, (j, p) => both('main', j, p));
else if (step === 'range') for (const t of ['7.2 ms', '9.2 ms']) await each((j) => `${j} ${t}`, (j, p) => both('range', `${j} ${t}`, p));
else if (step === 'time') await each((j) => j, (j, p) => both('checks', `${j} fine steps`, p, { [`${T}dt`]: '0.5 us', [`${T}growth`]: 1.07, [`${T}dtMax`]: '0.5 ms' }));
else if (step === 'rest') await each((j) => j, async (j, p) => { await put('checks', `${j} no event`, () => pulse({ ...p, E_abs: 0, E_chip: 0 }, { [`${T}stop`]: '160 ms', [`${T}dtMax`]: '10 ms' })); });
else if (step === 'layers') await each((j) => j, async (j, p, L) => { const q = { ...p, D: 20 }; await both('checks', `${j} layers 20 um`, { ...q, T_src: await own('checks', `${j} layers 20 um`, q, {}, L, j) }); });
else if (step === 'mesh') await each((j) => j, async (j, p, L) => { const M = level('0.25 mm', '0.05 mm', '0.05 mm', 1); await both('checks', `${j} fine mesh`, { ...p, T_src: await own('checks', `${j} fine mesh`, p, M, L, j) }, M); });
else if (step === 'vary') for (const [n, q, set, E, steady] of VARY) await each((j) => j, async (j, p, L) => { const r = { ...p, ...q }; if (only && !`${j} ${n}`.includes(only)) return; await both('vary', `${j} | ${n} |`, { ...r, ...(steady ? { T_src: await own('vary', `${j} | ${n}`, r, set, L, j) } : {}) }, set, E); });
else throw new Error('step: calibrate, main, range, time, rest, layers, mesh, vary');
export type { Pulse };
