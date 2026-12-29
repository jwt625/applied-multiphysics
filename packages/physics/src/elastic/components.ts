// SPDX-License-Identifier: GPL-3.0-or-later
// Vector settings of the solid conditions -> components of the model (DevLog-072). The model has x, y (, z), or r and z in
// axisymmetry, where `uy` and `uz` both name the axial direction. A component that the model does not have stops the run.

import type { Mesh, Spec } from '@amp/spec/types';
import { bcsOf, qVec } from '../common/ctx.ts';
import { compileField, evalField, spaceOf } from '../common/field.ts';
import type { SolidBc } from '../coupled/assemble.ts';

/** Component index and setting name of every component that a displacement condition gives. */
export function displacementComponents(s: Record<string, unknown>, id: string, dim: number, axisym: boolean): Array<{ name: string; component: number }> {
  const given = ['ux', 'uy', 'uz'].filter((k) => s[k] !== undefined);
  if (axisym && s.uy !== undefined && s.uz !== undefined) throw new Error(`${id}: uy and uz both name the axial direction of an axisymmetric model; give one of them`);
  if (dim === 2 && !axisym && s.uz !== undefined) throw new Error(`${id}: a 2D model has no displacement uz; give ux and uy only. Plane strain already holds the direction out of the section`);
  if (!given.length) throw new Error(`${id}: displacement needs at least one of ${axisym ? 'ux (radial), uz (axial; uy means the same)' : ['ux', 'uy', 'uz'].slice(0, dim).join(', ')}`);
  return given.map((name) => ({ name, component: name === 'ux' ? 0 : name === 'uy' || axisym ? 1 : 2 }));
}

/** Components of a traction setting ({value: [..], unit} or a list), as many as the model has. */
export function tractionComponents(tr: unknown, id: string, dim: number, axisym: boolean): unknown[] {
  const v = tr as { value?: unknown; unit?: string } | undefined;
  const all = Array.isArray(tr) ? tr : v && typeof v === 'object' && Array.isArray(v.value) ? v.value.map((value: unknown) => ({ value, unit: v.unit })) : null;
  if (!all) throw new Error(`${id}.traction: expected a vector`);
  const zero = (c: unknown): boolean => { const x = c && typeof c === 'object' ? (c as { value?: unknown }).value : c; return x === 0 || (typeof x === 'string' && /^[-+]?0*\.?0*(\s|$)/.test(x) && /0/.test(x)); };
  if (all.length < dim || all.slice(dim).some((c) => !zero(c))) throw new Error(`${id}.traction: this model takes ${dim} components, ${axisym ? '[radial, axial]' : ['x', 'y', 'z'].slice(0, dim).join(', ')}; ${all.length} given`);
  return all.slice(0, dim);
}

/** Elastic BCs of the spec as solver BCs (fixed, roller, free, pressure, boundary-load), as elastic/index.ts reads them. */
export function solidBcsOf(spec: Spec, physicsId: string, mesh: Mesh): SolidBc[] {
  const out: SolidBc[] = [], sp = spaceOf(mesh);
  for (const b of bcsOf(spec, physicsId)) {
    const s = b.settings ?? {};
    switch (b.type) {
      case 'fixed': out.push({ type: 'fixed', select: b.select, id: b.id }); break;
      case 'roller': out.push({ type: 'roller', select: b.select, id: b.id, ...(s.normal !== undefined ? { normal: qVec(spec, s.normal, `${b.id}.normal`) } : {}) }); break;
      case 'displacement': for (const { name: k, component: c } of displacementComponents(s, b.id, mesh.dim, !!mesh.axisym)) { const f = compileField(spec, s[k], sp, `${b.id}.${k}`, 'space'); out.push({ type: 'displacement', select: b.select, id: b.id, component: c, value: typeof f === 'number' ? f : (x) => f(x, 0) }); } break;
      case 'free': case 'periodic': case 'pml': case 'damped-density': case 'port': break;   // read by the piezoelectric run; the other coupled runs refuse them before
      case 'pressure': { const pf = compileField(spec, s.p, sp, `${b.id}.p`, 'space'); out.push({ type: 'pressure', select: b.select, id: b.id, p: typeof pf === 'number' ? pf : (x) => pf(x, 0) }); break; }
      case 'boundary-load': {
        const comps = tractionComponents(s.traction, b.id, mesh.dim, !!mesh.axisym);
        const fs = comps.map((c, i) => compileField(spec, c as never, sp, `${b.id}.traction[${i}]`, 'space'));
        out.push({ type: 'traction', select: b.select, id: b.id, t: fs.every((v) => typeof v === 'number') ? (fs as number[]) : (x) => fs.map((f) => evalField(f, x)) });
        break;
      }
      default: throw new Error(`elastic: unsupported condition '${b.type}' in a coupled run`);
    }
  }
  return out;
}
