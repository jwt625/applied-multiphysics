// Steps of the blind run: node run.ts <step>. Every solve is one line in results/<step>.jsonl; finished ones are skipped.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { held, run, show, LEVELS } from './lib.ts';
import type { Json } from '../../../packages/eval/src/repro/model.ts';
const dir = new URL('./results/', import.meta.url); mkdirSync(dir, { recursive: true });
const step = process.argv[2]!, only = process.argv[3], file = new URL(`${step}.jsonl`, dir);
const done = new Set(existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).id) : []);
/** Amendment 2: the fine mesh of the full plate with the printed joint went over 2 GB; slightly coarser in the plane, same cells over the thickness */
const level2: Json = { ...LEVELS.fine, 'mesh.size.hmax': '0.22 mm', 'mesh.refine.0.h': '0.044 mm' };
const CASES: Array<[string, Json]> = [['printed-full', { cutout: 0, ideal_joint: 0 }], ['printed-cutout', { cutout: 1, ideal_joint: 0 }], ['ideal-full', { cutout: 0, ideal_joint: 1 }], ['ideal-cutout', { cutout: 1, ideal_joint: 1 }]];
const put = async (id: string, f: () => Promise<object>): Promise<void> => { if (done.has(id) || (only && !id.includes(only))) return; const r = await f(); const l = `{"id":"${id}","at":"${new Date().toISOString()}",${show(r as never).slice(1)}`; appendFileSync(file, `${l}\n`); console.log(l.slice(0, 300)); };
const f = (id: string, k: string): string => `geometry.features.${id}.settings.${k}`;
const mm = (v: number): string => `${Number(v.toPrecision(8))} mm`;
const size = (id: string, w: number, h: number): Json => ({ [f(id, 'size')]: [mm(w), mm(h)] });
/** all pads grown by d on each side (attachment pads have their own range) */
const pads = (d: number): Json => ({ ...size('long_l', 0.6 + 2 * d, 4.4 + 2 * d), ...size('long_r', 0.6 + 2 * d, 3.6 + 2 * d), ...size('gpad', 1 + 2 * d, 1 + 2 * d) });
const contact = (h: number): Json => ({ [f('c_wide', 'size')]: ['w_rib', mm(h)], [f('c_wide', 'center')]: ['1.65 mm', mm(1.64 - h / 2)], [f('rib', 'size')]: ['w_rib', mm(0.56 + h)], [f('rib', 'center')]: ['1.65 mm', mm((1.64 - h + 2.2) / 2)],
  ...Object.fromEntries([['c_nar', '(1.76 mm + 1.65 mm + w_rib/2)/2'], ['c_g', '2.5 mm'], ['nar', '(1.65 mm + w_rib/2 + 2.55 mm)/2']].map(([i, x]) => [f(i!, 'center'), [x, `${mm(1.64 - h)} + w_nar/2`]])) });
const G = 'physics.ht.settings.conductivity';
const VARY: Array<[string, Json, Json]> = [
  ['base', {}, {}], ['attachment pads 0.1 mm', { a_att: 0.1 }, {}], ['attachment pads 0.3 mm', { a_att: 0.3 }, {}],
  ['joint 5.3 also on square pad and attachment pads', {}, { [G]: [{ select: ['dom:dev.deep', 'dom:dev.upper'], k: 'k_si*T^3' }, { select: ['dom:dev.ep'], k: '5*S_ep*d_film*D*T^4' }, { select: ['dom:dev.film'], k: 'k_au*T*d_film/D' }, { select: ['dom:c_wide.joint', 'dom:c_nar.joint'], k: 'if(ideal_joint > 0.5, k_au*T, h_joint*D)' }, { select: ['dom:c_g.joint', 'dom:c_l.joint', 'dom:c_r.joint'], k: 'h_joint*D' }, { select: ['dom:dev.ribbon', 'dom:dev.body'], k: 'k_au*T' }] }],
  ['small pad linked to the bath', {}, { 'physics.ht.bcs.bath.select': ['bnd:long_l.film.top', 'bnd:long_r.film.top', 'bnd:small.film.top'] }],
  ['electron-phonon 1.4e9', { S_ep: 1.4e9 }, {}], ['electron-phonon 3.8e9', { S_ep: 3.8e9 }, {}],
  ['absorber 30 um', { t_abs: 30 }, {}], ['absorber 60 um', { t_abs: 60 }, {}],
  ['square pad 0.03 mm smaller per side', {}, size('gpad', 0.94, 0.94)], ['square pad 0.03 mm larger per side', {}, size('gpad', 1.06, 1.06)],
  ['long and square pads 0.03 mm smaller per side', {}, pads(-0.03)], ['long and square pads 0.03 mm larger per side', {}, pads(0.03)],
  ['ribbon to absorber narrower, thinner', { w_rib: 0.12, t_rib: 22 }, {}], ['ribbon to absorber wider, thicker', { w_rib: 0.16, t_rib: 34 }, {}],
  ['narrow ribbon 0.04 mm', { w_nar: 0.04 }, {}], ['narrow ribbon 0.06 mm', { w_nar: 0.06 }, {}],
  ['contact 0.012 mm2', {}, contact(0.0714)], ['contact 0.020 mm2', {}, contact(0.1286)],
  // 0.18 mm would not hold the 0.14 mm ribbon and the read contact, so only the upper end; the lower end moves the free edges
  ['sensor 0.26 x 0.24 mm', {}, { [f('tes', 'size')]: ['0.26 mm', '0.24 mm'], [f('c_nar', 'size')]: ['0.13 mm - w_rib/2', 'w_nar'], [f('c_nar', 'center')]: ['(1.78 mm + 1.65 mm + w_rib/2)/2', '1.54 mm + w_nar/2'], [f('c_wide', 'size')]: ['w_rib', '0.12 mm'], [f('c_wide', 'center')]: ['1.65 mm', '1.60 mm'] }],
];
if (step === 'main') for (const [id, p] of CASES) await put(id, async () => { const r = await held(p, LEVELS.medium); return { tries: r.tries, main: r.main, fixed: r.fixed }; });
else if (step === 'levels') for (const l of ['coarse', 'medium', 'fine']) for (const [id, p] of CASES) await put(`${id} ${l}`, () => run(p, LEVELS[l]));
else if (step === 'fine2') await put('printed-full fine2', () => run(CASES[0]![1], level2));
else if (step === 'thickness') for (const D of [5, 20]) for (const [id, p] of CASES) await put(`${id} D ${D}`, () => run({ ...p, D }, LEVELS.medium));
else if (step === 'start') for (const [id, p] of CASES) await put(`${id} started from the bath temperature`, () => run(p, { ...LEVELS.coarse, 'physics.ht.bcs': [{ id: 'bath', type: 'convection', select: ['bnd:long_l.film.top', 'bnd:long_r.film.top'], settings: { h: 'h_bath', T_ext: 'T_bath' } }, { id: 'tes_hold', type: 'temperature', select: ['bnd:tes.film.top#1'], settings: { T: 'T_c' } }] }));
else if (step === 'sliders') for (const [id, p] of CASES) for (const q of [{ T_bath: 10 }, { T_bath: 60 }, { h_joint: 1 }, { h_joint: 50 }] as Json[]) await put(`${id} ${JSON.stringify(q).replace(/"/g, '')}`, () => run({ ...p, ...q }));
else if (step === 'vary') for (const [n, q, s] of VARY) for (const [id, p] of CASES) await put(`${id} | ${n}`, () => run({ ...p, ...q }, s));
else throw new Error('step: main, levels, thickness, start, sliders, vary');
