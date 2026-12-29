// SPDX-License-Identifier: GPL-3.0-or-later
// Conditions and materials of a fluid that is solved together with a driven solid (fluid.ts), read from a model file.

import type { Mesh, RunContext, Spec, StudyNode } from '@amp/spec/types';
import { bcsOf, cellProps, optionalCellProp, physicsNode, q, qVec } from '../common/ctx.ts';
import { PeriodicNodes } from '../common/bloch.ts';
import { NPC, cellMask, facetsOn } from '../common/mesh.ts';
import { periodicOf } from '../elastic/index.ts';
import type { SolidPeriodic } from '../elastic/bloch.ts';
import { coarseMesh } from './cell-check.ts';
import { fluidFrame, requireDryLayers, type DrivenFluid } from './fluid.ts';
import { layersOf } from './layer.ts';
import { drivenOnly } from '../wave2d/graded.ts';

const TAKES = ['sound-hard', 'pressure', 'pml', 'scattering', 'plane-wave', 'periodic'];

/** Everything but the materials. */
function conditions(spec: Spec, id: string, dim: number): Pick<DrivenFluid, 'pressure' | 'spheres' | 'planes' | 'wave'> {
  const bcs = bcsOf(spec, id), one = bcs.find((b) => b.type === 'plane-wave'), at = (b: { id: string }, k: string): string => `${b.id}.${k}`;
  const pressure = bcs.filter((b) => b.type === 'pressure').map((b) => ({ id: b.id, select: b.select, p: q(spec, (b.settings ?? {}).p, at(b, 'p')) }));
  const round = (b: { settings?: unknown }): boolean => (b.settings as { center?: unknown } | undefined)?.center !== undefined, planes = bcs.filter((b) => b.type === 'scattering' && !round(b)).map((b) => ({ id: b.id, select: b.select, ...((b.settings as { order?: unknown } | undefined)?.order === 2 ? { order: 2 as const } : {}) }));
  const spheres = bcs.filter((b) => b.type === 'scattering' && round(b)).map((b) => ({ id: b.id, select: b.select, center: qVec(spec, (b.settings ?? {}).center, at(b, 'center')) }));
  let wave: DrivenFluid['wave'];
  if (one) {
    const s = (one.settings ?? {}) as { direction?: unknown; vector?: unknown; amplitude?: unknown };
    const v = dim === 2 ? ((a) => [Math.cos(a), Math.sin(a)])(q(spec, s.direction, at(one, 'direction'))) : qVec(spec, s.vector, at(one, 'vector')), l = Math.hypot(...v);
    if (!(l > 0)) throw new Error(`plane wave '${one.id}': its direction has no length`);
    wave = { id: one.id, d: v.map((x) => x / l), P: q(spec, s.amplitude, at(one, 'amplitude')) };
  }
  return { ...(pressure.length ? { pressure } : {}), ...(spheres.length ? { spheres } : {}), ...(planes.length ? { planes } : {}), ...(wave ? { wave } : {}) };
}

/** The fluid that touches a solid in a study, by the coupling between them. */
export function fluidBeside(spec: Spec, solidId: string, study: StudyNode): string | undefined {
  return ((spec as { couplings?: Array<{ type: string; from: string; to: string }> }).couplings ?? []).find((c) => c.type === 'acoustic-structure' && c.from === solidId && (!study.physics || study.physics.includes(c.to)))?.to;
}

/** Periodic conditions of a solid with the sides of the fluid added: each pair of the fluid lies on the planes of one pair of the solid and takes its k. */
export function withFluidSides(spec: Spec, fluidId: string | undefined, m: Mesh, solid: readonly SolidPeriodic[]): SolidPeriodic[] {
  const own = fluidId ? bcsOf(spec, fluidId).filter((b) => b.type === 'periodic') : [];
  if (!own.length) return [...solid];
  const out = solid.map((c) => ({ ...c, select: [...c.select] })), plane = (select: string[], id: string): { d: number[]; at: number } => { const facets = facetsOn(m, select), d = new PeriodicNodes(m, [{ id, facets }]).lattice[0]!, v = m.facets.conn[NPC[m.facets.type] * facets[0]!]!; return { d, at: d.reduce((a, x, i) => a + x * m.nodes[m.dim * v + i]!, 0) }; };
  const at = solid.map((c) => plane(c.select, c.id));
  for (const b of own) {
    const { d, at: p } = plane(b.select, b.id), l2 = d.reduce((a, x) => a + x * x, 0);
    const i = at.findIndex((q) => { const s = Math.sign(q.d.reduce((a, x, j) => a + x * d[j]!, 0)), t = (p * s - q.at) / l2; return Math.hypot(...q.d.map((x, j) => x - s * d[j]!)) < 1e-6 * Math.sqrt(l2) && Math.min(Math.abs(t), Math.abs(t - 1), Math.abs(t + 1)) < 1e-6; });
    if (i < 0) throw new Error(`${fluidId}: the periodic condition '${b.id}' does not lie on the sides of a periodic condition of the solid; the solid and the fluid beside it repeat together, so give the solid its own condition on the same two planes`);
    out[i]!.select.push(...b.select);
  }
  return out;
}

/** The fluid of a frequency study or of modes; `solidId`: the solid it touches. */
export function fluidOf(ctx: RunContext, solidId: string): DrivenFluid {
  const { spec, mesh: m, physicsId: id } = ctx, bad = fluidReasons(spec, id, solidId, ctx.study.type);
  if (bad.length) throw new Error(`${id}: ${bad.join('; ')}`);
  const { mask, values } = cellProps(ctx, ['c', 'rho']), eta = optionalCellProp(ctx, 'loss_factor', mask).map((v) => v || 0), layers = layersOf(spec, id, m);
  const sides = withFluidSides(spec, id, m, periodicOf({ spec, physicsId: solidId })).map((c) => ({ id: c.id, select: c.select }));
  return { id, cells: Uint8Array.from(mask), c: values.c!, rho: values.rho!, ...(eta.some((v) => v > 0) ? { eta } : {}), ...(layers ? { layers } : {}), ...conditions(spec, id, m.dim), ...(sides.length ? { sides } : {}) };
}

/** Reasons why the fluid cannot take part in the frequency study, or the study of modes, of a solid. */
export function fluidReasons(spec: Spec, id: string, solidId: string, study = 'frequency'): string[] {
  const out: string[] = [];
  try {
    const { dim, axisym } = spec.geometry as { dim: number; axisym?: boolean }, bcs = bcsOf(spec, id), has = (t: string): boolean => bcs.some((b) => b.type === t);
    out.push(...drivenOnly(spec, id));
    if (axisym) out.push(study === 'eigen' ? 'modes of a solid with an open or repeating fluid, or with a potential, are solved in 2D and 3D, not axisymmetric' : 'a solid and a fluid driven at given frequencies are solved in 2D and 3D, not axisymmetric');
    for (const b of bcs) if (!TAKES.includes(b.type)) out.push(`condition '${b.type}' is not solved together with a solid in ${study === 'eigen' ? 'an eigen' : 'a frequency'} study (${TAKES.join(', ')})`);
    if (bcs.filter((b) => b.type === 'plane-wave').length > 1) out.push('at most one plane wave');
    for (const b of bcs) {
      const s = (b.settings ?? {}) as { direction?: unknown; vector?: unknown; directions?: unknown; center?: unknown };
      if (b.type === 'plane-wave' && (dim === 3 ? s.vector : s.direction) === undefined) out.push(`plane wave '${b.id}': give ${dim === 3 ? 'its direction of travel as vector [x, y, z]' : 'its angle as direction'}${s.directions !== undefined ? '; a list of directions is not solved together with a solid' : ''}`);
      if (b.type === 'scattering' && s.center !== undefined && (dim !== 3 || !Array.isArray(s.center) || s.center.length !== 3)) out.push(`scattering '${b.id}': next to a solid a centre belongs to a sphere in 3D, [x, y, z]${dim === 3 ? '' : '; use an absorbing layer (pml) in 2D, or leave the centre out for waves along the normal of the boundary'}`);
      if (b.type === 'scattering' && s.center !== undefined && study === 'eigen') out.push(`scattering '${b.id}': an open sphere is not solved in an eigen study; use an absorbing layer (pml)`);
      if (b.type === 'scattering' && s.center !== undefined && (b.settings as { order?: unknown }).order === 1) out.push(`scattering '${b.id}': a sphere (center) is always of the second order; leave order out`);
      if (b.type === 'pressure' && study === 'eigen' && q(spec, (s as { p?: unknown }).p, `${b.id}.p`) !== 0) out.push(`pressure '${b.id}': modes have no source; give p = 0`);
    }
    if (has('plane-wave') && has('pressure')) out.push('an incident wave together with a given pressure is not solved');
    if (has('plane-wave') && !has('pml') && !has('scattering')) out.push('an incident plane wave needs an open side, through which the scattered wave leaves: an absorbing layer (pml) or a sphere (scattering with center)');
    const repeats = bcsOf(spec, solidId).filter((b) => b.type === 'periodic');
    if (study === 'eigen' && has('plane-wave')) out.push('modes have no source; remove the plane wave');
    if (repeats.length && has('plane-wave')) out.push('an incident plane wave together with periodic sides is not solved');
    if (repeats.some((b) => (b.settings as { m?: unknown } | undefined)?.m !== undefined)) out.push('half a body or a sector (periodic condition with m) is not solved together with a fluid');
    if (!repeats.length && has('periodic')) out.push(`periodic sides of the fluid need a periodic condition of the solid '${solidId}' on the same two planes`);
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
