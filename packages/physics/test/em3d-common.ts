// SPDX-License-Identifier: GPL-3.0-or-later
// Helpers of the driven 3D wave tests: run the solver on a fixture mesh without the preparation of a full model.
import type { Mesh, RunContext, Solution } from '@amp/spec/types';
import { solveDriven } from '../src/em3d/driven.ts';
import { prepareRun, runStudy } from '../src/index.ts';

export const C0 = 299792458, ETA0 = 376.730313412;
type Any = any;
export interface Setup { mesh: Mesh; materials?: Record<string, Record<string, number>>; on?: Record<string, string>; bcs: Any[]; f: number | number[]; settings?: Any; select?: string[] }
/** materials: values per material id; on: domain id -> material id (default: every domain holds 'air'). */
export async function drive(o: Setup): Promise<Solution & { wave3d: Any; notes?: string[]; v: (name: string) => number }> {
  const materials = { air: { eps_r: 1, mu_r: 1 }, ...o.materials }, doms = o.select ?? o.mesh.entities.domains.map((d) => d.id), by: Record<string, string[]> = {};
  for (const d of doms) (by[o.on?.[d] ?? 'air'] ??= []).push(d);
  const spec: Any = { schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 3, features: [] }, materials: Object.entries(by).map(([id, select]) => ({ id, select, override: materials[id as 'air'] })),
    physics: [{ id: 'em', type: 'emw', select: doms, bcs: o.bcs, settings: o.settings ?? {} }], studies: [{ id: 'fd', type: 'frequency', physics: ['em'], settings: { values: [o.f].flat().map((f) => `${f} Hz`) } }] };
  const ctx = { spec, physicsId: 'em', mesh: o.mesh, materials, study: spec.studies[0], progress: () => {}, signal: new AbortController().signal } as RunContext;
  const sol = await solveDriven(ctx);
  return Object.assign(sol, { v: (n: string) => { const x = sol.scalars[n]; if (!x) throw new Error(`no '${n}' in ${Object.keys(sol.scalars).join(' ')}`); return x.value; } }) as never;
}

export interface Stack { features: Any[]; layers: Any[]; hmax: number; refine?: Array<[string[], number]>; materials?: Any[]; bcs: Any[]; select?: string[]; f: number | number[]; settings?: Any }
/** The whole path of a model (geometry, mesh, materials, study) for a layer stack; lengths in mm, frequencies in Hz. */
export function stackSpec(o: Stack): Any {
  return { schema: 'amp-spec/0', id: 'driven', title: 'driven', geometry: { dim: 3, features: [...o.features, { id: 'st', type: 'extrude', settings: { layers: o.layers.map(([id, t, sketch, nz]: Any) => ({ id, thickness: mm(t), sketch, ...(nz ? { nz } : {}) })) } }] },
    materials: o.materials ?? [{ id: 'air', select: ['dom:st'], override: { eps_r: { value: 1, unit: '1' } } }],
    physics: [{ id: 'em', type: 'emw', select: o.select ?? ['dom:st'], bcs: o.bcs, ...(o.settings ? { settings: o.settings } : {}) }],
    studies: [{ id: 'fd', type: 'frequency', physics: ['em'], settings: { values: [o.f].flat().map((f) => `${f} Hz`) } }],
    mesh: { size: { hmax: mm(o.hmax), grading: { value: 0.6, unit: '1' } }, ...(o.refine ? { refine: o.refine.map(([select, h]) => ({ select, h: mm(h) })) } : {}) } };
}
export const mm = (v: number): string => `${v} mm`;
export const rect = (id: string, x: [number, number], y: [number, number]): Any => ({ id, type: 'rect', settings: { size: { value: [x[1] - x[0], y[1] - y[0]], unit: 'mm' }, center: { value: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2], unit: 'mm' } } });
export const circle = (id: string, r: number, c: [number, number] = [0, 0]): Any => ({ id, type: 'circle', settings: { center: { value: c, unit: 'mm' }, radius: mm(r) } });
export async function runSpec(spec: Any): Promise<Solution & { wave3d: Any; notes?: string[]; v: (name: string) => number }> {
  const sol = await runStudy(await prepareRun(spec) as never) as Any;
  return Object.assign(sol, { v: (n: string) => { const x = sol.scalars[n]; if (!x) throw new Error(`no '${n}' in ${Object.keys(sol.scalars).join(' ')}`); return x.value; } });
}
export type C = [number, number];
export const c = { mul: (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div: (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, add: (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], sub: (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]], exp: (a: C): C => [Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1])], abs: (a: C): number => Math.hypot(...a) };
export const S = (s: { v: (n: string) => number }, n: string): C => [s.v(`${n}_re`), s.v(`${n}_im`)];
/** Straight piece of WR-10 guide, 1 mm long, with a port at each end. */
export const boxed = (o: { f: number | number[]; hmax: number; port?: object }): Any => stackSpec({ features: [rect('g', [0, 2.54], [0, 1.27])], layers: [['a', 1, ['g']]], hmax: o.hmax, f: o.f,
  bcs: [{ id: 'w', type: 'pec', select: ['bottom', 'right', 'top', 'left'].map((x) => `bnd:g.${x}`) }, ...['bottom', 'top'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:g.a.${e}`], ...(o.port ? { settings: o.port } : {}) }))] });
