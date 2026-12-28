// SPDX-License-Identifier: GPL-3.0-or-later
// Ports at a matched layer. The modes of a port are those of its section without damping, so none of its faces may lie in
// the layer: refused with the same sentence from the geometry, before a run, and from the mesh. (Modes of a section with
// damped parts were tried: in an open microstrip the damped parts bring in many modes of their own and |S21| stays
// uncertain by 0.01 to 0.02, 2026-12-27.) A computed port that ends in open space cuts off the field of its line, whatever
// lies beyond the edge: how much is estimated from the mode there. A lumped port has no such check: it is a sheet in the
// field that is solved and assumes no mode, and the layer goes on as the medium beside it. Measured with the layer 0 to 1 mm
// beside its side edge: between two plates (20 to 80 GHz) S11 the same within 0.001; at the end of an open strip 0.24 mm
// wide (60, 110 GHz) within 0.015, no more than between two positions farther away.

import type { Spec } from '@amp/spec/types';
import { makeResolver, geometryFromSpec } from '@amp/geom/spec';
import type { Stack } from '@amp/geom';
import { specScope, type BcLike } from '../common/ctx.ts';
import { selectEntities } from '../common/mesh.ts';
import type { DrivenSolver } from './solver.ts';

export const portInLayer = (port: string, layer: string): string => `port '${port}': its faces lie in the matched layer '${layer}', which damps the waves that the port sends and reads. Select only faces of domains outside the layer: beside a line the port ends where the layer begins, and a guide that ends in a layer has no port there`;

/** The stack of the model, kept for the next call: readiness is asked again after every edit. */
let last: { key: string; st: Stack | null } | null = null;
function stackOf(spec: Spec): Stack | null {
  const key = JSON.stringify([spec.geometry, spec.params]);
  if (last?.key !== key) {
    const G = geometryFromSpec(spec.geometry as Parameters<typeof geometryFromSpec>[0], makeResolver(specScope(spec)));
    last = { key, st: G.dim === 3 ? G.stack ?? null : null };
  }
  return last.st;
}

/** Ports with faces in the matched layer, from the geometry of a layer stack. */
export function portsInLayer(spec: Spec, bcs: readonly BcLike[]): string[] {
  const pml = bcs.find((b) => b.type === 'pml'), ports = bcs.filter((b) => b.type === 'port');
  if (!pml || !ports.length) return [];
  // a geometry or a selection with a fault of its own is told by their checks
  try {
    const st = stackOf(spec); if (!st) return [];
    const damped = new Set(selectEntities(st.entities, 'domains', pml.select)), at = (k: number, d2: number): number => st.domInfo.findIndex((x) => x.layer === k && x.d2 === d2);
    const beside = (i: number): number[] => { const B = st.bndInfo[i]!; return B.kind === 'cap' ? [B.below, B.above] : st.layers[B.layer]!.sketch!.edges.filter((e) => e.boundary === B.b2).flatMap((e) => [e.left, e.right]).map((d) => (d < 0 ? -1 : at(B.layer, d))); };
    return ports.filter((b) => selectEntities(st.entities, 'boundaries', b.select).some((i) => beside(i).some((d) => damped.has(d)))).map((b) => portInLayer(b.id, pml.id));
  } catch { return []; }
}

/** Edge of the outline of a port that nothing closes: neither a conductor nor a stated magnetic wall that meets the port there. */
export interface OpenEdge { facet: number; a: number; b: number; length: number }

/** `magnetic`: unit normals of the stated magnetic walls at an edge. One in the plane of the port does not close it. */
export function openEdges(s: DrivenSolver, facets: readonly number[], wall: (e: number) => boolean, magnetic: ReadonlyMap<number, number[][]>): OpenEdge[] {
  const nd = s.mesh.nodes, seen = new Map<number, OpenEdge & { n: number }>();
  for (const facet of facets) {
    const v = s.faces.vertices(facet);
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) {
      const a = v[i], b = v[j], e = s.hm.edgeIndex(a, b)!, h = seen.get(e);
      if (h) h.n++; else seen.set(e, { n: 1, facet, a, b, length: Math.hypot(...[0, 1, 2].map((d) => nd[3 * a + d]! - nd[3 * b + d]!)) });
    }
  }
  return [...seen].filter(([e, x]) => {
    if (x.n !== 1 || wall(e)) return false;
    const m = magnetic.get(e); if (!m) return true;
    const u = s.faces.at(x.facet).n.slice(0, 3);
    return !m.some((w) => Math.abs(w[0]! * u[0]! + w[1]! * u[1]! + w[2]! * u[2]!) < 0.99);
  }).map(([, x]) => x);
}

/** What a cut-off mode adds to S11 at most, about: `share` = part of the electric energy of the mode beyond the open edges.
 *  Fitted above 65 open microstrips between two ports whose true S11 is 0 (strip 0.24 mm, board 0.1 mm, eps 4.5; port edge
 *  0.12 to 1 mm beside the strip, layer there or up to 0.4 mm behind it; 30, 60, 90 GHz; 1 and 2 mm long; two meshes). */
export const cutError = (share: number): number => (1.8 * share) / (1 + 14 * share);
/** Estimated part of S11 above which a run tells it. */
export const CUT_WARN = 0.01;
