// SPDX-License-Identifier: GPL-3.0-or-later
// Supports on edges or points of a 3D solid (DevLog-072). The displacement under a line or point force has no limit, so
// such a support holds less and less as the mesh is refined: what it carries, or a frequency that depends on it, does not
// converge. As a stop against rigid motion that carries no force it is fine.

import type { Mesh } from '@amp/spec/types';
import { bcNodes } from '../coupled/assemble.ts';
import { facetNodes, facetsOn } from '../common/mesh.ts';

type Condition = { type: string; select: string[]; component?: number; id?: string };
const small = (x: string): boolean => /^(edg|pnt):/.test(x);

/**
 * Conditions with edges or points among their selections, with the displacement components (3 * node + c) that they hold
 * there and that no face holds, of this or another condition.
 */
export function lineSupports(m: Mesh, bcs: readonly Condition[]): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  if (m.dim !== 3) return out;
  const held = bcs.filter((b) => b.type === 'fixed' || b.type === 'displacement' || b.type === 'roller');
  if (!held.some((b) => b.select.some(small))) return out;
  // a roller counts as holding all three: its direction may be oblique
  const comps = (b: Condition): number[] => (b.type === 'displacement' ? [b.component!] : [0, 1, 2]);
  const faces = new Set<number>();
  for (const b of held) { const s = b.select.filter((x) => !small(x)); if (s.length) for (const v of facetNodes(m, facetsOn(m, s))) for (const c of comps(b)) faces.add(3 * v + c); }
  for (const b of held) {
    const lines = b.select.filter(small);
    if (!lines.length) continue;
    const id = b.id ?? lines.join(', '), s = out.get(id) ?? new Set<number>();
    for (const v of bcNodes(m, lines)) for (const c of comps(b)) if (!faces.has(3 * v + c)) s.add(3 * v + c);
    if (s.size) out.set(id, s);
  }
  return out;
}

const list = (ids: string[]): string => ids.map((x) => `'${x}'`).join(', ');

/** Note of a stationary solve: supports of which a component carries more than `tol` (`r` = K u - F, N). */
export function loadedLineNotes(lines: Map<string, Set<number>>, r: ArrayLike<number>, tol: number): string[] {
  const ids = [...lines].filter(([, s]) => [...s].some((i) => Math.abs(r[i]!) > tol)).map(([id]) => id);
  return ids.length ? [`elastic: supports on edges or points of a 3D solid carry load: ${list(ids)}. A line or a point cannot hold a solid: the displacement, the force there and the stress nearby do not settle as the mesh is refined. Hold a face for a result that converges`] : [];
}

/** Note of an eigenfrequency study. */
export function lineModeNotes(m: Mesh, bcs: readonly Condition[]): string[] {
  const ids = [...lineSupports(m, bcs).keys()];
  return ids.length ? [`elastic: supports on edges or points of a 3D solid: ${list(ids)}. A line or a point cannot hold a solid: frequencies of modes that push against them keep falling as the mesh is refined. Hold a face for a result that converges`] : [];
}
