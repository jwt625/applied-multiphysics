// SPDX-License-Identifier: GPL-3.0-or-later
// Guided modes among the modes of a closed window (settings.guided).
// A window with metal walls has modes of its own, and where a guide holds no mode the first mode of the list is one of
// them. Light leaves a guide where the medium at the edge of the window has an index above n_eff, so a mode is guided when
//   1. n_eff lies above the cutoff: the largest index at the walls, or the stated index of the slab mode of a film that
//      runs into the side walls,
//   2. this also holds, for the same field, when electric walls are made magnetic and magnetic ones electric. The first
//      condition alone is not enough: walls close to a weak guide can lift a mode above the cutoff.
// The change of n_eff between the two solves is the reported influence of the window, neffWallError_<k>.

import type { Mesh } from '@amp/spec/types';
import { NPC, nCells, selectEntities } from '../common/mesh.ts';
import type { DomainEps, ModesOutput, ModesProblem } from './index.ts';

export interface GuidedOptions { cutoff?: number; /** boundary ids that are part of the guide: mirror planes, metal */ keep?: string[] }

/** Smallest share |<E1, E2>|^2 of a mode in its partner of the second solve. */
const SAME_FIELD = 0.25;
const num = (v: number, d = 7) => String(Number(v.toPrecision(d)));
const indexOf = (e: DomainEps) => Math.sqrt(Math.max(0, ...(typeof e === 'number' ? [e] : [e[0], e[2], e[3]])));

export interface Walls { /** boundary ids at the edge of the window, without the kept ones */ ids: string[]; /** largest index at these walls */ index: number; at: string; /** largest index that fills a whole side; light below it always escapes there */ side: number }

/** The outer walls of the solved cells and the media at them. */
export function outerWalls(p: ModesProblem, keep: readonly string[] = []): Walls {
  const mesh: Mesh = p.mesh, k = NPC[mesh.cells.type], nc = nCells(mesh), nn = mesh.nodes.length / 2;
  const key = (a: number, b: number) => (a < b ? a * nn + b : b * nn + a);
  const cellsOf = new Map<number, number[]>();
  for (let c = 0; c < nc; c++) for (let a = 0; a < 3; a++) {
    const e = key(mesh.cells.conn[k * c + a]!, mesh.cells.conn[k * c + ((a + 1) % 3)]!), l = cellsOf.get(e);
    if (l) l.push(c); else cellsOf.set(e, [c]);
  }
  const kept = new Set(keep.length ? selectEntities(mesh.entities, 'boundaries', keep) : []);
  const kf = NPC[mesh.facets.type], nf = mesh.facets.conn.length / kf, ids = new Set<number>();
  const edges: Array<{ x: [number, number]; y: [number, number]; n: number; dom: number }> = [];
  for (let f = 0; f < nf; f++) {
    const b = mesh.facets.boundary[f]!, i = mesh.facets.conn[kf * f]!, j = mesh.facets.conn[kf * f + 1]!, cs = cellsOf.get(key(i, j)) ?? [];
    if (kept.has(b) || cs.length !== 1 || (p.cellMask && !p.cellMask[cs[0]!])) continue;
    const dom = mesh.cells.domain[cs[0]!]!;
    ids.add(b);
    edges.push({ x: [mesh.nodes[2 * i]!, mesh.nodes[2 * j]!], y: [mesh.nodes[2 * i + 1]!, mesh.nodes[2 * j + 1]!], n: indexOf(p.eps[dom]!), dom });
  }
  if (!edges.length) throw new Error('em-modes: settings.guided needs outer walls that are not listed in keep');
  const top = edges.reduce((a, e) => (e.n > a.n ? e : a));
  // sides of the window: all edges on one line x = const or y = const at its extremes
  let side = 0;
  for (const ax of ['x', 'y'] as const) {
    const all = edges.flatMap((e) => e[ax]), lo = Math.min(...all), hi = Math.max(...all), tol = 1e-9 * (hi - lo);
    for (const v of [lo, hi]) { const on = edges.filter((e) => e[ax].every((c) => Math.abs(c - v) <= tol)); if (on.length) side = Math.max(side, Math.min(...on.map((e) => e.n))); }
  }
  return { ids: [...ids].map((b) => mesh.entities.boundaries[b]!.id), index: top.n, at: mesh.entities.domains[top.dom]!.id, side };
}

type M = { neff: number; teFraction: number; fields?: { ex: Float64Array; ey: Float64Array; exIm?: Float64Array; eyIm?: Float64Array } };

/** |<E1, E2>|^2 / (<E1, E1> <E2, E2>) of the transverse fields on the cells. */
function sameField(a: M, b: M, area: Float64Array): number {
  const A = a.fields!, B = b.fields!;
  let re = 0, im = 0, aa = 0, bb = 0;
  for (let t = 0; t < area.length; t++) for (const [r, i] of [['ex', 'exIm'], ['ey', 'eyIm']] as const) {
    const ar = A[r][t]!, ai = A[i]?.[t] ?? 0, br = B[r][t]!, bi = B[i]?.[t] ?? 0, w = area[t]!;
    re += w * (ar * br + ai * bi); im += w * (ar * bi - ai * br); aa += w * (ar * ar + ai * ai); bb += w * (br * br + bi * bi);
  }
  return (re * re + im * im) / (aa * bb);
}

export async function guidedModes(p: ModesProblem, o: GuidedOptions, solve: (p: ModesProblem) => Promise<ModesOutput>): Promise<ModesOutput> {
  if (p.transform) throw new Error('em-modes: settings.guided is for closed windows. With absorbing layers or a bend every mode loses light: use neffShift, pmlFraction_<k> and settings.pmlCheck there');
  const walls = outerWalls(p, o.keep), cutoff = o.cutoff ?? walls.index;
  if (!(cutoff > 0)) throw new Error('em-modes: settings.guided.cutoff must be > 0');
  if (cutoff < walls.side * (1 - 1e-9)) throw new Error(`em-modes: settings.guided.cutoff ${num(cutoff)} lies below the index ${num(walls.side)} of the medium that fills a whole side of the window; modes in between leak out there`);
  const mesh = p.mesh, k = NPC[mesh.cells.type], nc = nCells(mesh), area = new Float64Array(nc);
  for (let c = 0; c < nc; c++) {
    const [a, b, d] = [0, 1, 2].map((i) => mesh.cells.conn[k * c + i]!) as [number, number, number], X = mesh.nodes;
    area[c] = Math.abs((X[2 * b]! - X[2 * a]!) * (X[2 * d + 1]! - X[2 * a + 1]!) - (X[2 * d]! - X[2 * a]!) * (X[2 * b + 1]! - X[2 * a + 1]!)) / 2;
  }
  // the same window with electric and magnetic walls exchanged; kept boundaries stay as they are
  const names = (l: readonly string[]) => new Set(l.length ? selectEntities(mesh.entities, 'boundaries', l).map((b) => mesh.entities.boundaries[b]!.id) : []);
  const pec = names(p.pec ?? []), other = [...[...pec].filter((b) => !walls.ids.includes(b)), ...walls.ids.filter((b) => !pec.has(b))];
  const second = (await solve({ ...p, pec: other, nModes: p.nModes + 2, fields: true })).result.modes as M[];
  const where = o.cutoff === undefined ? `the index of ${walls.at}, the largest at the walls` : 'as stated';
  return solve({
    ...p, fields: true,
    pick: (modes) => {
      const above = (modes as M[]).filter((m) => m.neff > cutoff), errors: number[] = [], kept: M[] = [], doubtful: string[] = [];
      for (const m of above) {
        const best = second.map((s) => ({ s, share: sameField(m, s, area) })).reduce((a, b) => (b.share > a.share ? b : a));
        if (best.share >= SAME_FIELD && best.s.neff > cutoff) { kept.push(m); errors.push(Math.abs(best.s.neff - m.neff)); } else doubtful.push(num(m.neff));
      }
      const doubt = doubtful.length ? `n_eff ${doubtful.join(', ')}: above the cutoff only with the walls as given, not with electric and magnetic walls exchanged. The window decides here, not the guide: enlarge it` : '';
      if (!kept.length) {
        const n = (modes as M[])[0]?.neff;
        if (doubt) throw new Error(`em-modes: no guided mode can be confirmed. ${doubt}`);
        // the largest index belongs to a film that ends at the walls: its slab mode, not its index, is the cutoff
        if (o.cutoff === undefined && walls.index > walls.side * (1 + 1e-9)) throw new Error(`em-modes: cannot tell whether a mode is guided. ${walls.at} (index ${num(walls.index)}) reaches the wall but fills no whole side of the window, and the highest n_eff ${num(n ?? NaN)} lies below that index. If it is a film, set settings.guided.cutoff to the index of its slab mode; if that side is a mirror plane, name its boundaries in settings.guided.keep`);
        throw new Error(`em-modes: no guided mode. The highest n_eff ${num(n ?? NaN)} is not above the cutoff ${num(cutoff)} (${where}): it is a mode of the window`);
      }
      const left = modes.length - above.length;
      return {
        modes: kept, scalars: { neffWallError: errors },
        notes: [`em-modes guided modes: ${kept.length} above the cutoff ${num(cutoff)} (${where}); n_eff changes by ${errors.map((e) => num(e, 2)).join(', ')} when electric and magnetic walls are exchanged${left ? `; ${left} mode(s) of the window left out` : `; every mode found is guided, so there may be more: raise nModes`}`,
          ...(doubt ? [`em-modes guided modes: left out, ${doubt}`] : [])],
      };
    },
  });
}
