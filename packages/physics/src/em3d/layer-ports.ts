// SPDX-License-Identifier: GPL-3.0-or-later
// Ports at a matched layer. The modes of a port are those of its section without damping, so none of its faces may lie in
// the layer: refused with the same sentence from the geometry, before a run, and from the mesh. (Modes of a section with
// damped parts were tried: in an open microstrip the damped parts bring in many modes of their own and |S21| stays
// uncertain by 0.01 to 0.02, 2026-12-27.) A port may end where the layer begins; how much of a mode is cut off there is
// estimated from its field at that edge.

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

/** Outline edges of a port without a wall where the matched layer begins, with the facet of the port and their length. */
export function edgesAtLayer(s: DrivenSolver, facets: readonly number[], layer: Uint8Array, wall: (e: number) => boolean): Array<{ facet: number; length: number }> {
  const hm = s.hm, seen = new Map<number, { n: number; facet: number; a: number; b: number }>();
  for (const facet of facets) { const v = s.faces.vertices(facet); for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) { const e = hm.edgeIndex(v[i], v[j])!, h = seen.get(e); if (h) h.n++; else seen.set(e, { n: 1, facet, a: v[i], b: v[j] }); } }
  const open = new Map([...seen].filter(([e, x]) => x.n === 1 && !wall(e))), touch = new Set<number>();
  if (open.size) for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && layer[t]) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const p = hm.tets[4 * t + i]!, q = hm.tets[4 * t + j]!, e = hm.edgeIndex(Math.min(p, q), Math.max(p, q))!; if (open.has(e)) touch.add(e); }
  const nd = s.mesh.nodes;
  return [...touch].map((e) => { const x = open.get(e)!; return { facet: x.facet, length: Math.hypot(...[0, 1, 2].map((d) => nd[3 * x.a + d]! - nd[3 * x.b + d]!)) }; });
}

/** Part of a mode beyond the edge of its port above which a run tells it. Open microstrip, 60 GHz: 0.02 with the layer 0.5 mm beside the strip (line impedance within 0.5 %), 0.08 at 0.25 mm (2.7 % off), 0.29 at 0.15 mm (6 % off, |S11| 0.029 in place of 0). */
export const CUT_WARN = 0.05;
