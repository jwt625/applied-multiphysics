// SPDX-License-Identifier: GPL-3.0-or-later
// Names against names before there is a mesh: a body can be picked under its own name in one place and under the name of
// its layer, its shape or its array in another. The checks before a solve therefore compare the parts that the names
// stand for, read from the geometry of the model alone. A geometry that cannot be built yet leaves the names.
import { resolveParams, type Spec } from '@amp/spec';
import { addSolidNames, resolveEntityIds, revolve, type EntityTable } from '@amp/geom';
import { geometryFromSpec, makeResolver, type FeatureNodeLike } from '@amp/geom/spec';

const KEEP = 4, seen = new Map<string, EntityTable | null>();

function build(spec: Spec): EntityTable | null {
  try {
    const P = resolveParams(spec.params ?? {});
    const G = geometryFromSpec(spec.geometry as { dim: number; axisym?: boolean; features: FeatureNodeLike[] }, makeResolver(P.scope));
    if (G.dim === 2) return G.geometry.entities;
    if (G.stack) return G.stack.entities;
    if (G.revolve) return revolve(G.revolve.geometry, G.revolve.id, G.revolve.angle).entities;
    const t: EntityTable = { domains: G.solids.map((s) => ({ id: `dom:${s.id}` })), boundaries: [] };
    addSolidNames(t, G.solids);
    return t;
  } catch { return null; }
}

/** The bodies of the model as the mesh will name them; null while the geometry cannot be built. */
export function tableOf(spec: Spec): EntityTable | null {
  const key = JSON.stringify([spec.geometry, spec.params ?? {}]);
  let t = seen.get(key);
  if (t === undefined) {
    t = build(spec);
    while (seen.size >= KEEP) seen.delete(seen.keys().next().value!);
    seen.set(key, t);
  }
  return t;
}

const byName = (a: string, b: string): boolean => a === b || a.startsWith(`${b}#`) || b.startsWith(`${a}#`);
const partsOf = (t: EntityTable, ids: readonly string[]): Set<number> => new Set(resolveEntityIds(t, 'domains', ids).indices);

/** Do two selections of bodies have a part in common? */
export function share(spec: Spec, a: readonly string[], b: readonly string[]): boolean {
  if (a.some((x) => b.some((y) => byName(x, y)))) return true;
  const t = a.length && b.length ? tableOf(spec) : null;
  if (!t) return false;
  const B = partsOf(t, b);
  return [...partsOf(t, a)].some((d) => B.has(d));
}

/** Is every part of `sel` that lies in `within` named by `by`, under whatever name? */
export function covered(spec: Spec, sel: readonly string[], by: readonly string[], within: readonly string[]): boolean {
  if (sel.every((x) => by.includes(x))) return true;
  const t = by.length ? tableOf(spec) : null;
  if (!t || resolveEntityIds(t, 'domains', sel).unknown.length) return false;
  const B = partsOf(t, by), W = partsOf(t, within), own = [...partsOf(t, sel)].filter((d) => W.has(d));
  return own.length > 0 && own.every((d) => B.has(d));
}

/** The lists that name a body of `sel`, by their place, and the bodies of it that no list names; null where the geometry or the name does not tell. */
export function holders(spec: Spec, sel: string, lists: ReadonlyArray<readonly string[]>): { lists: Set<number>; bare: string[] } | null {
  const t = tableOf(spec);
  if (!t || resolveEntityIds(t, 'domains', [sel]).unknown.length) return null;
  const own = [...partsOf(t, [sel])], held = lists.map((l) => partsOf(t, l));
  return { lists: new Set(held.flatMap((h, i) => (own.some((d) => h.has(d)) ? [i] : []))), bare: own.filter((d) => !held.some((h) => h.has(d))).map((d) => t.domains[d]!.id) };
}
