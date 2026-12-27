// SPDX-License-Identifier: GPL-3.0-or-later
// Which cells a field has values in, from the model: a physics is solved on the domains of its `select`; the nodes of
// the other domains hold a fill (0) that is no result. Small on purpose: the graphics view loads it with the page.

import type { FieldData, Mesh } from '@amp/spec/types';
import { cellMask } from '@amp/physics/common/mesh';

/** Cells a field is solved in (1 per cell) and the selection they come from. */
export interface SolvedCells { cells: Uint8Array; select: readonly string[] }
/** The cells of a field, or null when it has values in every cell. */
export type SolvedOf = (f: FieldData) => SolvedCells | null;

interface Phys { id?: unknown; type?: unknown; select?: unknown }

/**
 * Solved cells per field, from the model. `study` names the study of the solution, whose single physics owns fields
 * without a physics tag. A selection that this mesh does not have gives null: then nothing is known, and all is read.
 */
export function solvedCells(spec: unknown, mesh: Mesh, study?: string): SolvedOf {
  const s = (spec ?? {}) as { physics?: Phys[]; studies?: Array<{ id?: unknown; physics?: unknown; settings?: { study?: unknown } }>; couplings?: Array<{ type?: unknown; from?: unknown; to?: unknown }> };
  const phys = Array.isArray(s.physics) ? s.physics : [];
  // a sweep names the study it repeats
  const node = (id: unknown) => (Array.isArray(s.studies) ? s.studies : []).find((x) => x?.id === id), first = node(study);
  const st = (node(first?.settings?.study) ?? first)?.physics;
  const inStudy = Array.isArray(st) ? st.map(String) : [];
  const done = new Map<string, SolvedCells | null>();
  const of = (id: string): SolvedCells | null => {
    const p = phys.find((x) => x?.id === id), sel = p?.select;
    if (!p || !Array.isArray(sel) || !sel.length || !sel.every((x) => typeof x === 'string')) return null;
    // the electrostatic solver writes the potential of conductors that are left out, and NaN where it is not known;
    // solved together with a piezoelectric solid it does not
    if (p.type === 'electrostatics' && !(Array.isArray(s.couplings) ? s.couplings : []).some((c) => c?.type === 'piezoelectric' && c.to === id && inStudy.includes(String(c.from)) && inStudy.includes(id))) return null;
    let cells: Uint8Array;
    try { cells = cellMask(mesh, sel as string[]); } catch { return null; }
    return cells.includes(0) && cells.includes(1) ? { cells, select: sel as string[] } : null;
  };
  return (f) => {
    const id = f.physics ?? (inStudy.length === 1 ? inStudy[0]! : undefined);
    if (id === undefined) return null;
    let r = done.get(id);
    if (r === undefined) { r = of(id); done.set(id, r); }
    return r;
  };
}
