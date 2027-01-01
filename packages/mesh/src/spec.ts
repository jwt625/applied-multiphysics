// SPDX-License-Identifier: GPL-3.0-or-later
// @amp/mesh/spec: mesh an amp-spec/0 model (parsed data). Params are resolved by @amp/spec, the geometry by
// @amp/geom/spec; the `mesh` block maps to: size.hmax -> hmax, size.hmin -> hmin, size.grading -> grade (growth of the
// target size per unit distance), refine[{select, h}] -> local refinement by entity id (resolveEntityIds), budget.maxNodes -> the P1
// vertex budget `maxVertices` (not the tri6 node count; audit M7). 2D: CDT (tri3 / tri6). 3D: box list -> structured hex8 (h = hmax,
// along z size.hmaxZ; refine on boxes and box faces gives a graded grid, boxsize.ts); single cylinder -> extruded tet4;
// extrude feature or mixed boxes / z cylinders -> layer stack (stack.ts; tet4, or tet10 at order 2; the 2D size options
// and refine selections, on 2D sketch ids, act on the shared overlay mesh; z cells from each layer's nz / dz, else hmax;
// optional size.maxLayerAspect refines thin layers in plane, DevLog-065).
// revolve feature -> meridional 2D mesh turned about z (solid3d.ts; tet4 or curved tet10).
// 2D: `periodic` conditions of the physics (physics[*].bcs) make the mesher put the same nodes on both sides of each
// pair (DevLog-050); layer stacks mesh opposite side walls alike in the same way; box grids match by construction.

import { activeData, resolveParams } from '@amp/spec';
import { makeResolver, geometryFromSpec, type FeatureNodeLike } from '@amp/geom/spec';
import type { Mesh } from '@amp/geom';
import { mesh2d, type MeshOptions2D } from './mesh2d.ts';
import { meshBoxes } from './boxgrid.ts';
import { meshCylinder, meshRevolved } from './solid3d.ts';
import { meshStack } from './stack.ts';
import { periodicSelections } from './periodic.ts';
import { counted, type MeshCount } from './count.ts';

export interface SpecMeshOptions { order?: 1 | 2; cell3d?: 'tet4' | 'prism6'; /** graded box grids: nested level (every cell halved this many times) */ halvings?: number; /** only count (countFromSpec) */ count?: boolean; /** the geometry, when it is built already */ built?: ReturnType<typeof geometryFromSpec> }

export function meshFromSpec(model: Record<string, unknown>, o: SpecMeshOptions = {}): Mesh {
  const spec = activeData(model);
  const P = resolveParams(spec.params ?? {});
  if (P.issues.length) throw new Error(`mesh: params: ${P.issues.map((i) => i.message).join('; ')}`);
  const R = makeResolver(P.scope);
  const geo = spec.geometry as { dim: number; axisym?: boolean; features: FeatureNodeLike[] };
  const mb = (spec.mesh ?? {}) as { size?: { hmax?: unknown; hmaxZ?: unknown; hmin?: unknown; grading?: unknown; maxLayerAspect?: unknown }; refine?: Array<{ select: string[]; h: unknown }>; budget?: { maxNodes?: number } };
  const G = o.built ?? geometryFromSpec(geo, R), count = o.count ? { count: true } : {};
  const hmax = mb.size?.hmax !== undefined ? R.q(mb.size.hmax) : undefined;
  const boxes = G.dim === 3 && !G.stack && !G.revolve && G.solids.every((s) => s.type === 'box');
  if (mb.size?.hmaxZ !== undefined && !boxes) throw new Error('mesh: an element size along z works in geometries made of boxes only; the layers of an extrusion take a number of cells or a cell size of their own');
  if (G.dim === 2) {
    const opts: MeshOptions2D = { order: o.order ?? 1, ...count };
    if (hmax !== undefined) opts.hmax = hmax;
    if (mb.size?.hmin !== undefined) opts.hmin = R.q(mb.size.hmin);
    if (mb.size?.grading !== undefined) opts.grade = R.q(mb.size.grading);
    if (mb.refine) opts.refine = mb.refine.map((r) => ({ select: r.select, h: R.q(r.h) }));
    if (mb.budget?.maxNodes) opts.maxVertices = mb.budget.maxNodes;
    // periodic conditions of the physics: both sides of each pair get the same boundary nodes (DevLog-050)
    const per = periodicSelections(spec);
    if (per.length) opts.periodic = per;
    return mesh2d(G.geometry, opts);
  }
  if (!hmax) throw new Error('mesh: a 3D model needs a largest element size');
  if (G.stack) {
    const m2: MeshOptions2D = { hmax, ...count };
    if (mb.size?.hmin !== undefined) m2.hmin = R.q(mb.size.hmin);
    if (mb.size?.grading !== undefined) m2.grade = R.q(mb.size.grading);
    if (mb.refine) m2.refine = mb.refine.map((r) => ({ select: r.select, h: R.q(r.h) }));
    if (mb.budget?.maxNodes) m2.maxVertices = mb.budget.maxNodes;
    const per = periodicSelections(spec);
    // opt-in in-plane refinement of thin layers (DevLog-065 D6); absent = unchanged path
    return meshStack(G.stack, { mesh2d: m2, dz: hmax, order: o.order ?? 1, ...(mb.size?.maxLayerAspect !== undefined ? { maxLayerAspect: R.q(mb.size.maxLayerAspect) } : {}), ...(per.length ? { periodic: per } : {}) });
  }
  if (G.revolve) {
    const { geometry, id, angle, sectors } = G.revolve, m2: MeshOptions2D = { hmax, ...count };
    if (mb.size?.hmin !== undefined) m2.hmin = R.q(mb.size.hmin);
    if (mb.size?.grading !== undefined) m2.grade = R.q(mb.size.grading);
    if (mb.refine) m2.refine = mb.refine.map((r) => ({ select: r.select, h: R.q(r.h) }));
    if (mb.budget?.maxNodes) m2.maxVertices = mb.budget.maxNodes;
    // sectors: arcs at the largest radius no longer than hmax, at most 45 degrees each
    return meshRevolved(geometry, { id, angle, sectors: sectors ?? Math.max(3, Math.ceil(angle / (Math.PI / 4) - 1e-9), Math.ceil((angle * geometry.bbox[2]) / hmax - 1e-9)), mesh2d: m2, order: o.order ?? 1 });
  }
  if (boxes) {
    const graded = !!mb.refine?.length;
    return meshBoxes(G.solids.map((s) => (s.type === 'box' ? { id: s.id, ...(s.also ? { also: s.also } : {}), x: s.x, y: s.y, z: s.z } : (null as never))), {
      h: hmax, ...count, ...(mb.size?.hmaxZ !== undefined ? { hz: R.q(mb.size.hmaxZ) } : {}),
      ...(graded ? { refine: mb.refine!.map((r) => ({ select: r.select, h: R.q(r.h) })), halvings: o.halvings ?? 0, ...(mb.size?.grading !== undefined ? { growth: R.q(mb.size.grading) } : {}), ...(mb.size?.hmin !== undefined ? { hmin: R.q(mb.size.hmin) } : {}), ...(mb.budget?.maxNodes ? { maxNodes: mb.budget.maxNodes } : {}) } : {}),
    });
  }
  if (G.solids.length === 1 && G.solids[0]!.type === 'cylinder') {
    const c = G.solids[0]!;
    const m2: MeshOptions2D = { hmax, ...count };
    if (mb.size?.hmin !== undefined) m2.hmin = R.q(mb.size.hmin);
    if (mb.size?.grading !== undefined) m2.grade = R.q(mb.size.grading);
    if (mb.refine) m2.refine = mb.refine.map((r) => ({ select: r.select, h: R.q(r.h) }));
    if (mb.budget?.maxNodes) m2.maxVertices = mb.budget.maxNodes;
    return meshCylinder(c, { mesh2d: m2, dz: hmax, cell: o.cell3d ?? 'tet4', ...(o.order ? { order: o.order } : {}) });
  }
  throw new Error('mesh: this 3D geometry is not a box list, one cylinder or a layer stack; overlapping or rotated 3D solids need true 3D CSG (tier 2): write the model as an extrude feature with 2D sketches');
}

/** About how many cells meshFromSpec would make of a model, without making them: from the planes of a grid of boxes, or from
 *  the size field of a sketch. An error of the model is the one of meshFromSpec; the budget is not looked at. */
export const countFromSpec = (model: Record<string, unknown>, o: SpecMeshOptions = {}): number => countOf(model, o).cells;
/** The same with the limit of the mesher that the mesh would be above. */
export const countOf = (model: Record<string, unknown>, o: SpecMeshOptions = {}): MeshCount => counted(() => meshFromSpec(model, { ...o, count: true }));
export { MeshLimit } from './limit.ts';
