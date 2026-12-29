// SPDX-License-Identifier: GPL-3.0-or-later
// Conditions and materials of a fluid that is solved together with a driven solid (fluid.ts), read from a model file.

import type { RunContext, Spec } from '@amp/spec/types';
import { bcsOf, cellProps, optionalCellProp, physicsNode, q, qVec } from '../common/ctx.ts';
import { cellMask } from '../common/mesh.ts';
import { coarseMesh } from './cell-check.ts';
import { fluidFrame, requireDryLayers, type DrivenFluid } from './fluid.ts';
import { layersOf } from './layer.ts';
import { drivenOnly } from '../wave2d/graded.ts';

const TAKES = ['sound-hard', 'pressure', 'pml', 'scattering', 'plane-wave'];

/** Everything but the materials. */
function conditions(spec: Spec, id: string, dim: number): Pick<DrivenFluid, 'pressure' | 'spheres' | 'wave'> {
  const bcs = bcsOf(spec, id), one = bcs.find((b) => b.type === 'plane-wave'), at = (b: { id: string }, k: string): string => `${b.id}.${k}`;
  const pressure = bcs.filter((b) => b.type === 'pressure').map((b) => ({ id: b.id, select: b.select, p: q(spec, (b.settings ?? {}).p, at(b, 'p')) }));
  const spheres = bcs.filter((b) => b.type === 'scattering').map((b) => ({ id: b.id, select: b.select, center: qVec(spec, (b.settings ?? {}).center, at(b, 'center')) }));
  let wave: DrivenFluid['wave'];
  if (one) {
    const s = (one.settings ?? {}) as { direction?: unknown; vector?: unknown; amplitude?: unknown };
    const v = dim === 2 ? ((a) => [Math.cos(a), Math.sin(a)])(q(spec, s.direction, at(one, 'direction'))) : qVec(spec, s.vector, at(one, 'vector')), l = Math.hypot(...v);
    if (!(l > 0)) throw new Error(`plane wave '${one.id}': its direction has no length`);
    wave = { id: one.id, d: v.map((x) => x / l), P: q(spec, s.amplitude, at(one, 'amplitude')) };
  }
  return { ...(pressure.length ? { pressure } : {}), ...(spheres.length ? { spheres } : {}), ...(wave ? { wave } : {}) };
}

/** The fluid of a frequency study; `solidId`: the solid it touches. */
export function fluidOf(ctx: RunContext, solidId: string): DrivenFluid {
  const { spec, mesh: m, physicsId: id } = ctx, bad = fluidReasons(spec, id, solidId);
  if (bad.length) throw new Error(`${id}: ${bad.join('; ')}`);
  const { mask, values } = cellProps(ctx, ['c', 'rho']), eta = optionalCellProp(ctx, 'loss_factor', mask).map((v) => v || 0), layers = layersOf(spec, id, m);
  return { id, cells: Uint8Array.from(mask), c: values.c!, rho: values.rho!, ...(eta.some((v) => v > 0) ? { eta } : {}), ...(layers ? { layers } : {}), ...conditions(spec, id, m.dim) };
}

/** Reasons why the fluid cannot take part in the frequency study of a solid. */
export function fluidReasons(spec: Spec, id: string, solidId: string): string[] {
  const out: string[] = [];
  try {
    const { dim, axisym } = spec.geometry as { dim: number; axisym?: boolean }, bcs = bcsOf(spec, id), has = (t: string): boolean => bcs.some((b) => b.type === t);
    out.push(...drivenOnly(spec, id));
    if (axisym) out.push('a solid and a fluid driven at given frequencies are solved in 2D and 3D, not axisymmetric');
    for (const b of bcs) if (!TAKES.includes(b.type)) out.push(`condition '${b.type}' is not solved together with a solid in a frequency study (${TAKES.join(', ')})`);
    if (bcs.filter((b) => b.type === 'plane-wave').length > 1) out.push('at most one plane wave');
    for (const b of bcs) {
      const s = (b.settings ?? {}) as { direction?: unknown; vector?: unknown; directions?: unknown; center?: unknown };
      if (b.type === 'plane-wave' && (dim === 3 ? s.vector : s.direction) === undefined) out.push(`plane wave '${b.id}': give ${dim === 3 ? 'its direction of travel as vector [x, y, z]' : 'its angle as direction'}${s.directions !== undefined ? '; a list of directions is not solved together with a solid' : ''}`);
      if (b.type === 'scattering' && (dim !== 3 || !Array.isArray(s.center) || s.center.length !== 3)) out.push(`scattering '${b.id}': next to a solid it is solved in 3D on a sphere; give its center [x, y, z]${dim === 3 ? '' : ', or use an absorbing layer (pml) in 2D'}`);
    }
    if (has('plane-wave') && has('pressure')) out.push('an incident wave together with a given pressure is not solved');
    if (has('plane-wave') && !has('pml') && !has('scattering')) out.push('an incident plane wave needs an open side, through which the scattered wave leaves: an absorbing layer (pml) or a sphere (scattering with center)');
    if (bcsOf(spec, solidId).some((b) => b.type === 'periodic')) out.push(`'${solidId}' has periodic sides; together with a fluid they are not solved`);
    if (out.length) return out;
    conditions(spec, id, dim);
    if (has('pml') || bcsOf(spec, solidId).some((b) => b.type === 'pml')) {
      const m = coarseMesh(spec, []);
      if (m) {
        const cells = cellMask(m, physicsNode(spec, id).select), layers = layersOf(spec, id, m), one = new Float64Array(cells.length).fill(1), f = { id, cells, c: one, rho: one, ...(layers ? { layers } : {}) };
        if (layers) fluidFrame(m, f, layers);
        requireDryLayers(m, f, cellMask(m, physicsNode(spec, solidId).select), layersOf(spec, solidId, m));
      }
    }
  } catch (e) { out.push((e as Error).message); }
  return out;
}
