// SPDX-License-Identifier: GPL-3.0-or-later
// Which cells a field has values in, from the model: a physics is solved on the domains of its `select`; the nodes of
// the other domains hold a fill (0) that is no result. Small on purpose: the graphics view loads it with the page.

import type { FieldData, Mesh } from '@amp/spec/types';
import { cellMask } from '@amp/physics/common/mesh';

/** Cells a field is solved in (1 per cell) and the selection they come from. */
export interface SolvedCells { cells: Uint8Array; select: readonly string[] }
/** The cells of a field, or null when it has values in every cell. */
export type SolvedOf = (f: FieldData) => SolvedCells | null;

/** `map`: drawn on surfaces, slices and bodies; `values`: evaluations, tables, points and lines */
export type SolvedUse = 'map' | 'values';

interface Phys { id?: unknown; type?: unknown; select?: unknown; bcs?: Array<{ type?: unknown; select?: unknown; enabled?: unknown }> }
/** a stress, by its name or in an expression: it has no values in the absorbing layers of a driven solid */
const STRESS = /(^|[^A-Za-z0-9_])s(xx|yy|zz|yz|xz|xy)(_re|_im)?(?![A-Za-z0-9_])/;

/** Waves that a plane wave falls on: in the absorbing layer the solver damps the scattered part and the incident one is
 *  absent or goes on undamped, so neither the total nor the scattered field means anything there. Maps leave the layer
 *  out; numbers and lines are read there as before, so that an integral over the whole model stays one. */
const PLANE_WAVE_TYPES = ['emw', 'emw-2d', 'acoustics'];
const on = (b: { type?: unknown; enabled?: unknown } | undefined, type: string): boolean => b?.type === type && b.enabled !== false;
const layerHidden = (p: Phys, stress: boolean, use: SolvedUse): boolean => (stress && p.type === 'elastic') || (use === 'map' && PLANE_WAVE_TYPES.includes(String(p.type)) && Array.isArray(p.bcs) && p.bcs.some((b) => on(b, 'plane-wave')));

/**
 * Solved cells per field, from the model. `study` names the study of the solution, whose single physics owns fields
 * without a physics tag; none given is the first study, as Compute solves it without a choice. A selection that this mesh does not have gives null: then nothing is known, and all is read.
 */
export function solvedCells(spec: unknown, mesh: Mesh, study?: string, use: SolvedUse = 'map'): SolvedOf {
  const s = (spec ?? {}) as { physics?: Phys[]; studies?: Array<{ id?: unknown; physics?: unknown; settings?: { study?: unknown } }>; couplings?: Array<{ type?: unknown; from?: unknown; to?: unknown }> };
  const phys = Array.isArray(s.physics) ? s.physics : [];
  // a sweep names the study it repeats
  const all = Array.isArray(s.studies) ? s.studies : [], node = (id: unknown) => all.find((x) => x?.id === id), first = study === undefined ? all[0] : node(study);
  const st = (node(first?.settings?.study) ?? first)?.physics;
  const inStudy = Array.isArray(st) ? st.map(String) : [];
  const done = new Map<string, SolvedCells | null>();
  const of = (id: string, stress: boolean): SolvedCells | null => {
    const p = phys.find((x) => x?.id === id), sel = p?.select;
    if (!p || !Array.isArray(sel) || !sel.length || !sel.every((x) => typeof x === 'string')) return null;
    // the electrostatic solver writes the potential of conductors that are left out, and NaN where it is not known;
    // solved together with a piezoelectric solid it does not
    if (p.type === 'electrostatics' && !(Array.isArray(s.couplings) ? s.couplings : []).some((c) => c?.type === 'piezoelectric' && c.to === id && inStudy.includes(String(c.from)) && inStudy.includes(id))) return null;
    let cells: Uint8Array;
    const layers = Array.isArray(p.bcs) && layerHidden(p, stress, use) ? p.bcs.filter((b) => on(b, 'pml') && Array.isArray(b.select)).flatMap((b) => b.select as string[]) : [];
    try {
      cells = cellMask(mesh, sel as string[]);
      if (layers.length) {
        const off = cellMask(mesh, layers);
        cells = cells.map((x, i) => (off[i] ? 0 : x));
        return { cells, select: [...new Set(Array.from(mesh.cells.domain).filter((_, i) => cells[i]))].map((d) => mesh.entities.domains[d]!.id) };
      }
    } catch { return null; }
    return cells.includes(0) && cells.includes(1) ? { cells, select: sel as string[] } : null;
  };
  return (f) => {
    const id = f.physics ?? (inStudy.length === 1 ? inStudy[0]! : undefined);
    if (id === undefined) return null;
    const stress = STRESS.test(f.name), key = stress ? `${id} stress` : id;
    let r = done.get(key);
    if (r === undefined) { r = of(id, stress); done.set(key, r); }
    return r;
  };
}
