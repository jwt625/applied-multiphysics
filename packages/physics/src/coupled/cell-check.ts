// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic sides, absorbing layers and electrodes of a solid checked before a run (lane transducer-fixes, 2026-12-27).
// The checks of the solver itself, on the coarsest mesh of the geometry: it has the same boundaries and domains.

import { meshFromSpec } from '@amp/mesh/spec';
import type { Mesh, Spec, StudyNode } from '@amp/spec/types';
import { bcsOf, physicsNode, q } from '../common/ctx.ts';
import { NPC, cellMask, facetNodes, facetsOn, nCells, nNodes, selectEntities } from '../common/mesh.ts';
import type { SolidPeriodic } from '../elastic/bloch.ts';
import { layerBoxes, layersOf, requireNoStaticField, type AbsorbingLayers, type LayerElectrode } from './layer.ts';
import { requireEven, tiesOf, type Ties } from './periodic.ts';
import { solidBcsOf } from '../elastic/components.ts';
import { fluidBeside, withFluidSides } from './fluid-spec.ts';
import { acrossSides, twoPotentials } from './piezo.ts';

/** Cell -> spec material index (cells without a material: -1). */
export function materialOfCell(spec: Spec, m: Mesh): Int32Array {
  const owner = new Int32Array(m.entities.domains.length).fill(-1);
  (spec.materials ?? []).forEach((mat, k) => { for (const d of selectEntities(m.entities, 'domains', mat.select)) owner[d] = k; });
  return Int32Array.from(m.cells.domain, (d) => owner[d]!);
}

const meshes = new Map<string, Mesh | null>();
/** Coarsest mesh; null when the geometry cannot be meshed (the run says why). */
export function coarseMesh(spec: Spec, sides: unknown): Mesh | null {
  const key = JSON.stringify([spec.geometry, spec.params, sides]);
  let m = meshes.get(key);
  if (m === undefined) {
    try { m = meshFromSpec({ ...(spec as unknown as Record<string, unknown>), mesh: { size: { hmax: { value: 1e6, unit: 'm' } } } }); } catch { m = null; }
    if (meshes.size >= 4) meshes.delete(meshes.keys().next().value!);
    meshes.set(key, m);
  }
  return m;
}

/** Reasons why the shape does not allow the periodic conditions and the layers of the solid in an eigen or frequency study. */
export function shapeReasons(spec: Spec, solidId: string, dielectricId: string | null, study: StudyNode, periodic: readonly SolidPeriodic[]): string[] {
  const own = bcsOf(spec, solidId), pml = own.some((b) => b.type === 'pml');
  if ((!pml && !periodic.length) || (study.type !== 'frequency' && study.type !== 'eigen')) return [];
  const m = coarseMesh(spec, [...own, ...bcsOf(spec, fluidBeside(spec, solidId, study) ?? solidId)].filter((b) => b.type === 'periodic'));
  if (!m) return [];
  const out: string[] = [], say = (f: () => void): void => { try { f(); } catch (e) { const t = (e as Error).message; if (!out.includes(t)) out.push(t); } };
  const solid = cellMask(m, physicsNode(spec, solidId).select), dielectric = dielectricId ? cellMask(m, physicsNode(spec, dielectricId).select) : new Uint8Array(nCells(m));
  const plates = !dielectricId ? [] : bcsOf(spec, dielectricId).filter((b) => ['ground', 'potential', 'terminal'].includes(b.type)).map((b): LayerElectrode => {
    const V = b.type === 'ground' ? 0 : b.type === 'potential' ? (study.type === 'eigen' ? 0 : q(spec, (b.settings ?? {}).V, `${b.id}.V`)) : undefined;
    return { id: b.type === 'ground' ? 'ground' : b.id, select: b.select, ...(V !== undefined ? { V } : {}) };
  });
  let ties: Ties | null = null, L: AbsorbingLayers | undefined;
  if (periodic.length) say(() => {
    const k = NPC[m.cells.type], hasU = new Uint8Array(nNodes(m)), hasV = new Uint8Array(nNodes(m));
    for (let i = 0; i < m.cells.conn.length; i++) { const e = Math.floor(i / k), v = m.cells.conn[i]!; if (solid[e]) hasU[v] = 1; if (dielectric[e]) hasV[v] = 1; }
    const fluid = fluidBeside(spec, solidId, study), all = withFluidSides(spec, fluid, m, periodic);
    ties = tiesOf(m, all, hasU, hasV, materialOfCell(spec, m));
    if (periodic.some((c) => c.uniform)) {
      const names = dielectricId ? bcsOf(spec, dielectricId).filter((b) => ['ground', 'potential', 'terminal'].includes(b.type)).map((b) => b.id) : [];
      requireEven(m, all, solidBcsOf(spec, solidId, m), plates.map((e, i) => ({ id: names[i]!, select: e.select, key: e.V !== undefined ? String(e.V) : `terminal ${e.id}` })), solid, study.type === 'eigen');
    }
  });
  const t = ties as Ties | null;
  if (t?.turned) for (const e of plates) if (e.V !== 0) say(() => {
    const at = new Map<number, number>();
    for (const v of facetNodes(m, facetsOn(m, e.select))) {
      const r = t.root[v]!, w = at.get(r);
      if (w === undefined) at.set(r, v);
      else if (Math.hypot(t.re[v]! - t.re[w]!, t.im[v]! - t.im[w]!) > 1e-9) throw new Error(acrossSides(e.id));
    }
  });
  // electrodes with a given potential that meet across the sides
  if (t) say(() => {
    const at = new Map<number, { i: number; x: [number, number] }>();
    plates.forEach((e, i) => { if (e.V !== undefined) for (const v of facetNodes(m, facetsOn(m, e.select))) {
      const r = t.root[v]!, x: [number, number] = [e.V * t.re[v]!, -e.V * t.im[v]!], w = at.get(r);
      if (!w) at.set(r, { i, x }); else if (w.i !== i && Math.hypot(x[0] - w.x[0], x[1] - w.x[1]) > 1e-9 * Math.max(Math.abs(e.V), Math.abs(plates[w.i]!.V!))) throw new Error(twoPotentials(plates[w.i]!.id, e.id));
    } });
  });
  if (pml) say(() => {
    L = layersOf(spec, solidId, m)!;
    requireNoStaticField(m, L, layerBoxes({ mesh: m, solid, dielectric }, L, t?.lattice ?? []), plates);
  });
  return out;
}
