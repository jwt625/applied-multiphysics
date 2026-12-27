// SPDX-License-Identifier: GPL-3.0-or-later
// Models of the eddy-current tests (DevLog-070); references from validation/magnetics/gen_reference.py. Dimensions and
// conductivities are example values.
import { readFileSync } from 'node:fs';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = any;
export const REF: Any = JSON.parse(readFileSync(new URL('../../../validation/magnetics/reference.json', import.meta.url), 'utf8'));
const m = (x: number) => `${x} m`;
export const circle = (id: string, r: number, x = 0, y = 0): Any => ({ id, type: 'circle', settings: { center: { value: [x, y], unit: 'm' }, radius: m(r) } });
export const rect = (id: string, x0: number, x1: number, y0: number, y1: number): Any => ({ id, type: 'rect', settings: { size: [m(x1 - x0), m(y1 - y0)], center: [m((x0 + x1) / 2), m((y0 + y1) / 2)] } });
export const diff = (id: string, base: string, tools: string[]): Any => ({ id, type: 'difference', settings: { base, tools, keepTools: true } });
export const bc = (id: string, type: string, select: string[], settings?: Any): Any => ({ id, type, select, ...(settings ? { settings } : {}) });

/** One model; metal domains get `metal`, the others mu_r = 1. `f` in Hz: frequency study, else stationary. */
export function model(o: { axisym?: boolean; features: Any[]; air: string[]; metal: string[]; mat: Any; bcs: Any[]; settings?: Any; hmax: number; refine?: Array<[string[], number]>; grading?: number; f?: number[] }): Any {
  return {
    schema: 'amp-spec/0', id: 'eddy', title: 'eddy', params: {},
    geometry: { dim: 2, ...(o.axisym ? { axisym: true } : {}), features: o.features },
    materials: [...(o.air.length ? [{ id: 'air_mat', override: { mu_r: 1 }, select: o.air }] : []), ...(o.metal.length ? [{ id: 'metal', override: { mu_r: 1, ...o.mat }, select: o.metal }] : [])],
    physics: [{ id: 'mf', type: 'magnetostatics', select: [...o.air, ...o.metal], settings: o.settings ?? {}, bcs: o.bcs }],
    mesh: { size: { hmax: m(o.hmax), ...(o.grading ? { grading: o.grading } : {}) }, ...(o.refine ? { refine: o.refine.map(([select, h]) => ({ select, h: m(h) })) } : {}) },
    studies: [{ id: 'st', physics: ['mf'], ...(o.f ? { type: 'frequency', settings: { values: o.f.map((f) => `${f} Hz`) } } : { type: 'stationary' }) }],
  };
}
export async function solve(spec: Any, hFactor = 1): Promise<Any> { return runStudy(await prepareRun({ spec, hFactor, library: null } as Any)); }
export const S = (sol: Any, name: string): number => { const v = sol.scalars[name]; if (!v) throw new Error(`no ${name}; have ${Object.keys(sol.scalars).join(', ')}`); return v.value; };
export const dev = (x: number, ref: number): number => Math.abs(x / ref - 1);
export const I1 = { turns: 1, current: '1 A', netCurrent: true };

const sig = (s: number) => ({ sigma: `${s} S/m` });
/** `per`: cells per skin depth at the conductor surfaces. */
export const roundWire = (row: Any, per: number, q: Any = REF.round_wire): Any => { return model({
  features: [circle('box', q.b), circle('wire', q.a), diff('air', 'box', ['wire'])], air: ['dom:air'], metal: ['dom:wire'], mat: { ...sig(q.sigma), mu_r: q.mu_r ?? 1 },
  bcs: [bc('w', 'coil-current', ['dom:wire'], { ...I1 }), bc('o', 'magnetic-insulation', ['bnd:box.edge'])], hmax: q.b / 6,
  refine: [[['dom:wire'], q.a / 3], [['bnd:wire.edge'], Math.min(q.a / 3, row.depth_over_radius * q.a / per)]], f: [row.f_Hz] }); };
export const twoWires = (row: Any, per: number, far = 60): Any => { const q = REF.two_wires, x = q.spacing / 2; return model({
  features: [circle('box', far * q.a), circle('p', q.a, -x), circle('n', q.a, x), diff('air', 'box', ['p', 'n'])], air: ['dom:air'], metal: ['dom:p', 'dom:n'], mat: sig(q.sigma),
  bcs: [bc('go', 'coil-current', ['dom:p'], { ...I1 }), bc('back', 'coil-current', ['dom:n'], { ...I1, current: '-1 A' }), bc('o', 'magnetic-insulation', ['bnd:box.edge'])], hmax: far * q.a / 6,
  refine: [[['dom:p', 'dom:n'], q.a / 3], [['bnd:p.edge', 'bnd:n.edge'], Math.min(q.a / 3, row.depth_over_radius * q.a / per)]], f: [row.f_Hz] }); };
export const londonCoax = (row: Any, h = 0.1e-6): Any => { const q = REF.london_coax; return model({
  features: [circle('sh', q.c), circle('hole', q.b), circle('core', q.a), diff('shell', 'sh', ['hole']), diff('gap', 'hole', ['core'])], air: ['dom:gap'], metal: ['dom:core', 'dom:shell'], mat: { london_depth: m(row.lambda) },
  bcs: [bc('w', 'coil-current', ['dom:core'], { ...I1 }), bc('r', 'return-conductor', ['dom:shell'])], hmax: 0.2e-6,
  refine: [[['bnd:core.edge', 'bnd:hole.edge'], Math.min(h, row.lambda / 2)]] }); };
export const sphere = (row: Any, per: number, far = 40, inside = 8): Any => { const q = REF.sphere, a = q.a, R = far * a; return model({ axisym: true,
  features: [rect('h1', 0, 2 * R, -2 * R, 2 * R), circle('s0', a), { id: 'ball', type: 'intersection', settings: { inputs: ['h1', 's0'] } }, rect('h2', 0, 2 * R, -2 * R, 2 * R), circle('b0', R), { id: 'space', type: 'intersection', settings: { inputs: ['h2', 'b0'] } }, diff('air', 'space', ['ball'])],
  air: ['dom:air'], metal: ['dom:ball'], mat: sig(q.sigma), bcs: [bc('far', 'external-field', ['bnd:b0.edge'], { Bz: '1 T' })], hmax: R / 5,
  refine: [[['dom:ball'], a / inside], [['bnd:s0.edge'], Math.min(a / 3, row.depth_over_radius * a / per)]], f: [row.f_Hz] }); };
export const foilCoil = (row: Any, per: number): Any => { const q = REF.foil_coil, h = Math.min(q.t / 2, row.depth_over_thickness * q.t / per), end = q.r0 + q.layers * q.t + (q.layers - 1) * q.gap;
  const foils = Array.from({ length: q.layers }, (_, i) => rect(`t${i}`, q.r0 + i * (q.t + q.gap), q.r0 + i * (q.t + q.gap) + q.t, 0, q.h)), ids = foils.map((x) => `dom:${x.id}`);
  return model({ axisym: true, features: [rect('box', 0, end, 0, q.h), ...foils, diff('air', 'box', foils.map((x) => x.id))], air: ['dom:air'], metal: ids, mat: sig(q.sigma),
    bcs: [bc('w', 'coil-current', ids, { ...I1, turns: q.layers })], hmax: q.h / 2, refine: [[ids, h]], f: [row.f_Hz] }); };
