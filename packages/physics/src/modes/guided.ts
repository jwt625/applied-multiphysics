// SPDX-License-Identifier: GPL-3.0-or-later
// Guided modes among the modes of a closed window (settings.guided).
// A window with metal walls has modes of its own, and where a guide holds no mode the first mode of the list is one of
// them. Light leaves a guide where the medium at the edge of the window has an index above the mode index, so a mode is
// guided when
//   1. its index lies above the cutoff: the largest index at the walls (largest principal value of a tensor), or the stated
//      index of the slab mode of a film that runs into the side walls,
//   2. its field is still there, above the cutoff, when electric walls are made magnetic and magnetic ones electric. The
//      first condition alone is not enough: walls close to a weak guide can lift a mode above the cutoff.
// For 2 the index alone does not do: the walls can lift one mode as given and a different one when exchanged. Fields are
// not compared one by one either, because modes of equal index (equal cores, square core) come in any mixture. The field
// must lie in the span of the modes of the second solve near its index. The distance in index that is needed to hold half
// of its power is the influence of the window, neffWallError_<k>; it must be smaller than the distance to the cutoff.
// Walls are the outer edges of the solved cells, also where cells follow that are not solved. Holes and conductors inside,
// and walls named in `keep`, stay as they are.
// A medium at the walls that absorbs is refused: the waves that leave have there indices n with n^2 = eps - s, s >= 0, on a
// line in the complex plane, and no real index separates them from the guided modes.

import type { Mesh } from '@amp/spec/types';
import { NPC, nCells, selectEntities } from '../common/mesh.ts';
import type { DomainEps, ModesOutput, ModesProblem } from './index.ts';

export interface GuidedOptions { cutoff?: number; /** boundary ids that are part of the guide: mirror planes, metal */ keep?: string[] }

/** Share of the power of a mode that the modes of the second solve near its index must hold. */
const SAME_FIELD = 0.5;
/** Largest number of modes of the second solve. */
const MAX_MODES = 64;
/** Influence of the walls on the index above which a note asks for a larger window. */
const WALL_NOTE = 1e-4;
const num = (v: number, d = 7) => String(Number(v.toPrecision(d)));
const plain = (id: string) => `'${id.replace(/^\w+:/, '')}'`;

/** Largest index of a medium over all directions of the field: largest principal value of [xx, xy, yy, zz]. */
export const largestIndex = (e: DomainEps): number => Math.sqrt(Math.max(0, typeof e === 'number' ? e : Math.max(e[3], (e[0] + e[2]) / 2 + Math.hypot((e[0] - e[2]) / 2, e[1]))));

/** Settings that go against `guided`, as sentences; read from the model, so that readiness and the run say the same. */
export function guidedConflicts(set: Record<string, unknown>, study: Record<string, unknown>, coupled: boolean): string[] {
  const out: string[] = [];
  if ((set.pml as unknown[] | undefined)?.length || set.bend) out.push('settings.guided is for closed windows. With absorbing layers or a bend every mode loses light: use neffShift, pmlFraction_<k> and settings.pmlCheck there');
  if (coupled) out.push('settings.guided together with thermo-optic or electro-optic couplings is not supported yet');
  if (study.neffShift !== undefined) out.push('settings.guided searches from the largest index of the model downwards, so that no guided mode is missed: remove neffShift from the study');
  return out;
}

export interface Walls { /** outer edges that are not kept: node pairs */ edges: Array<[number, number]>; /** edges with an electric wall inside or on kept boundaries */ fixed: Array<[number, number]>; /** the electric ones among `edges`, by position */ electric: boolean[]; /** largest index at these walls */ index: number; at: string; /** largest index that fills a whole side; light below it always escapes there */ side: number; /** domains at the walls that absorb */ lossy: string[] }

/** The outer walls of the solved cells and the media at them. */
export function outerWalls(p: ModesProblem, keep: readonly string[] = []): Walls {
  const mesh: Mesh = p.mesh, k = NPC[mesh.cells.type], nc = nCells(mesh), nn = mesh.nodes.length / 2, X = mesh.nodes;
  const key = (a: number, b: number) => (a < b ? a * nn + b : b * nn + a);
  const live = (c: number) => !p.cellMask || !!p.cellMask[c];
  const own = new Map<number, number[]>(), count = new Map<number, number>();
  for (let c = 0; c < nc; c++) for (let a = 0; a < 3; a++) {
    const e = key(mesh.cells.conn[k * c + a]!, mesh.cells.conn[k * c + ((a + 1) % 3)]!);
    count.set(e, (count.get(e) ?? 0) + 1);
    if (!live(c)) continue;
    const l = own.get(e);
    if (l) l.push(c); else own.set(e, [c]);
  }
  const ids = (l: readonly string[]) => new Set(l.length ? selectEntities(mesh.entities, 'boundaries', l) : []);
  const kept = ids(keep), pec = ids(p.pec ?? []), keptEdge = new Set<number>(), pecEdge = new Set<number>();
  const kf = NPC[mesh.facets.type], nf = mesh.facets.conn.length / kf;
  for (let f = 0; f < nf; f++) {
    const e = key(mesh.facets.conn[kf * f]!, mesh.facets.conn[kf * f + 1]!), b = mesh.facets.boundary[f]!;
    if (kept.has(b)) keptEdge.add(e);
    if (pec.has(b)) pecEdge.add(e);
  }
  // edges of the solved cells: loops joined at nodes; the outer loop of each connected region holds its leftmost node
  const root = (t: Int32Array, i: number): number => { while (t[i] !== i) { t[i] = t[t[i]!]!; i = t[i]!; } return i; };
  const loop = Int32Array.from({ length: nn }, (_, i) => i), region = Int32Array.from({ length: nc }, (_, i) => i), rim: number[] = [];
  for (const [e, cs] of own) if (cs.length === 1) { rim.push(e); loop[root(loop, Math.floor(e / nn))] = root(loop, e % nn); } else region[root(region, cs[0]!)] = root(region, cs[1]!);
  const left = new Map<number, number>();
  for (const e of rim) { const r = root(region, own.get(e)![0]!); for (const n of [Math.floor(e / nn), e % nn]) { const b = left.get(r); if (b === undefined || X[2 * n]! < X[2 * b]!) left.set(r, n); } }
  // a cell without a solved neighbour is an electric wall for the solver
  const isPec = (e: number) => pecEdge.has(e) || (own.has(e) && count.get(e)! > own.get(e)!.length);
  const out: Walls = { edges: [], fixed: [], electric: [], index: 0, at: '', side: 0, lossy: [] }, wall: Array<{ a: number; b: number; n: number }> = [], rims = new Set(rim), lossy = new Set<string>();
  for (const e of new Set([...rim, ...pecEdge])) {
    if (!own.has(e)) continue;
    const a = Math.floor(e / nn), b = e % nn, c = own.get(e)![0]!;
    if (!rims.has(e) || keptEdge.has(e) || root(loop, a) !== root(loop, left.get(root(region, c))!)) { if (isPec(e)) out.fixed.push([a, b]); continue; }
    const d = mesh.cells.domain[c]!, n = largestIndex(p.eps[d]!), id = mesh.entities.domains[d]!.id, im = p.epsIm?.[d];
    out.edges.push([a, b]); out.electric.push(isPec(e)); wall.push({ a, b, n });
    if (im !== undefined && (typeof im === 'number' ? [im] : im).some((v) => v !== 0)) lossy.add(id);
    if (n > out.index) { out.index = n; out.at = id; }
  }
  if (!wall.length) throw new Error('em-modes: settings.guided needs outer walls that are not listed in keep');
  // sides of the window: walls that cover a whole line x = const or y = const at its extremes
  for (const ax of [0, 1]) {
    const at = (w: { a: number; b: number }, q: number) => [X[2 * w.a + q]!, X[2 * w.b + q]!], range = (q: number) => { let lo = Infinity, hi = -Infinity; for (const w of wall) for (const v of at(w, q)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi] as const; };
    const [lo, hi] = range(ax), [l2, h2] = range(1 - ax), tol = 1e-9 * (hi - lo);
    for (const v of [lo, hi]) {
      const on = wall.filter((w) => at(w, ax).every((c) => Math.abs(c - v) <= tol));
      const len = on.reduce((s, w) => { const [a, b] = at(w, 1 - ax) as [number, number]; return s + Math.abs(a - b); }, 0);
      if (len >= (1 - 1e-6) * (h2 - l2)) out.side = Math.max(out.side, on.reduce((m, w) => Math.min(m, w.n), Infinity));
    }
  }
  out.lossy = [...lossy];
  return out;
}

type M = { neff: number; fields?: { ex: Float64Array; ey: Float64Array; exIm?: Float64Array; eyIm?: Float64Array } };
interface Vec { r: Float64Array; i: Float64Array }

/** Transverse field times the root of the cell area on the listed cells, so that a sum is an integral; length 1. */
function vec(m: M, cells: Int32Array | null, w: Float64Array): Vec {
  const n = w.length, F = m.fields!, v = { r: new Float64Array(2 * n), i: new Float64Array(2 * n) };
  for (let t = 0; t < n; t++) {
    const c = cells ? cells[t]! : t;
    v.r[t] = F.ex[c]! * w[t]!; v.r[n + t] = F.ey[c]! * w[t]!; v.i[t] = (F.exIm?.[c] ?? 0) * w[t]!; v.i[n + t] = (F.eyIm?.[c] ?? 0) * w[t]!;
  }
  return unit(v);
}
function unit(v: Vec): Vec {
  let s = 0;
  for (let t = 0; t < v.r.length; t++) s += v.r[t]! ** 2 + v.i[t]! ** 2;
  s = s > 0 ? 1 / Math.sqrt(s) : 0;
  for (let t = 0; t < v.r.length; t++) { v.r[t]! *= s; v.i[t]! *= s; }
  return v;
}
/** <a, b> with the first field conjugated. */
function dot(a: Vec, b: Vec): [number, number] {
  let r = 0, i = 0;
  for (let t = 0; t < a.r.length; t++) { r += a.r[t]! * b.r[t]! + a.i[t]! * b.i[t]!; i += a.r[t]! * b.i[t]! - a.i[t]! * b.r[t]!; }
  return [r, i];
}

/** Distance in index within which the modes of `second` hold half of the power of `m`; Infinity when all together do not. */
function distance(m: { neff: number; v: Vec }, second: Array<{ neff: number; v: Vec }>): number {
  const basis: Vec[] = [];
  let share = 0;
  for (const s of [...second].sort((a, b) => Math.abs(a.neff - m.neff) - Math.abs(b.neff - m.neff))) {
    const q: Vec = { r: s.v.r.slice(), i: s.v.i.slice() };
    for (const b of basis) { const [r, i] = dot(b, q); for (let t = 0; t < q.r.length; t++) { q.r[t]! -= r * b.r[t]! - i * b.i[t]!; q.i[t]! -= r * b.i[t]! + i * b.r[t]!; } }
    if (Math.hypot(...dot(q, q)) < 1e-12) continue;
    basis.push(unit(q));
    share += Math.hypot(...dot(q, m.v)) ** 2;
    if (share >= SAME_FIELD) return Math.abs(s.neff - m.neff);
  }
  return Infinity;
}

export async function guidedModes(p: ModesProblem, o: GuidedOptions, solve: (p: ModesProblem) => Promise<ModesOutput>): Promise<ModesOutput> {
  const walls = outerWalls(p, o.keep), cutoff = o.cutoff ?? walls.index;
  if (walls.lossy.length) throw new Error(`em-modes: settings.guided cannot decide here: the medium at the outer walls absorbs (${walls.lossy.map(plain).join(', ')}), and with absorption no single index separates guided light from light that leaves. Solve without settings.guided and judge the modes by their field and loss`);
  if (!(cutoff > 0)) throw new Error('em-modes: settings.guided.cutoff must be > 0');
  if (cutoff < walls.side * (1 - 1e-9)) throw new Error(`em-modes: settings.guided.cutoff ${num(cutoff)} lies below the index ${num(walls.side)} of the medium that fills a whole side of the window; modes in between leak out there`);
  // the solved cells alone, so that walls towards cells that are not solved can be exchanged as well
  const mesh = p.mesh, k = NPC[mesh.cells.type], nc = nCells(mesh), X = mesh.nodes, list: number[] = [];
  for (let c = 0; c < nc; c++) if (!p.cellMask || p.cellMask[c]) list.push(c);
  const cells = list.length < nc ? Int32Array.from(list) : null, conn = cells ? new Int32Array(k * list.length) : mesh.cells.conn;
  if (cells) list.forEach((c, t) => { for (let a = 0; a < k; a++) conn[k * t + a] = mesh.cells.conn[k * c + a]!; });
  const part: Mesh = cells ? { ...mesh, cells: { ...mesh.cells, conn, domain: Int32Array.from(list, (c) => mesh.cells.domain[c]!) } } : mesh;
  const w = Float64Array.from(list, (_, t) => {
    const a = conn[k * t]!, b = conn[k * t + 1]!, d = conn[k * t + 2]!;
    return Math.sqrt(Math.abs((X[2 * b]! - X[2 * a]!) * (X[2 * d + 1]! - X[2 * a + 1]!) - (X[2 * d]! - X[2 * a]!) * (X[2 * b + 1]! - X[2 * a + 1]!)) / 2);
  });
  const { cellMask: _mask, ...whole } = p;
  const other: ModesProblem = { ...whole, mesh: part, pec: [], pecEdges: [...walls.fixed, ...walls.edges.filter((_, i) => !walls.electric[i])], fields: true };
  /** Distance per mode; more modes of the second solve are taken until each one is found, since modes of equal index mix and may be missing from a short list. */
  const compare = async (above: M[]): Promise<{ d: number[]; complete: boolean }> => {
    const own = above.map((m) => ({ neff: m.neff, v: vec(m, cells, w) }));
    let model: unknown, ends = 0;
    for (let n = p.nModes + 2; ; n = Math.min(2 * n, MAX_MODES)) {
      const s = await solve({ ...other, nModes: n, ...(model ? { model } : {}) }), ms = s.result.modes as M[];
      model = s.model;
      const second = ms.filter((m) => m.neff > cutoff).map((m) => ({ neff: m.neff, v: vec(m, null, w) })), d = own.map((m) => distance(m, second));
      if (ms.length < n || second.length < ms.length) ends++;
      // a list that reaches the cutoff once can still lack a copy of equal modes: one longer list decides
      if (ends > 1 || n >= MAX_MODES || d.every((x, q) => x < above[q]!.neff - cutoff)) return { d, complete: ends > 0 };
    }
  };
  const where = o.cutoff === undefined ? `the index of ${plain(walls.at)}, the largest at the outer walls` : 'as stated';
  return solve({
    ...p, fields: true,
    pick: async (modes) => {
      const above = (modes as M[]).filter((m) => m.neff > cutoff), errors: number[] = [], kept: M[] = [], doubtful: string[] = [];
      const { d, complete } = above.length ? await compare(above) : { d: [], complete: true };
      above.forEach((m, q) => { if (d[q]! < m.neff - cutoff) { kept.push(m); errors.push(d[q]!); } else doubtful.push(num(m.neff)); });
      const doubt = !doubtful.length ? '' : complete
        ? `mode index ${doubtful.join(', ')}: above the cutoff ${num(cutoff)} with the walls as given, but not found again, or moved by more than its distance to the cutoff, when electric and magnetic walls are exchanged. The walls are too close to decide: enlarge the window`
        : `mode index ${doubtful.join(', ')}: not decided, because the window holds more than ${MAX_MODES} modes above the cutoff ${num(cutoff)}`;
      if (!kept.length) {
        const n = (modes as M[])[0]?.neff;
        if (doubt) throw new Error(`em-modes: no guided mode can be confirmed. ${doubt}`);
        // the largest index belongs to a film that ends at the walls: its slab mode, not its index, is the cutoff
        if (o.cutoff === undefined && walls.index > walls.side * (1 + 1e-9)) throw new Error(`em-modes: cannot tell whether a mode is guided. ${plain(walls.at)} (index ${num(walls.index)}) reaches the outer wall but fills no whole side of the window, and the highest mode index ${num(n ?? NaN)} lies below that index. If it is a film, set settings.guided.cutoff to the index of its slab mode; if that side is a mirror plane, name its boundaries in settings.guided.keep`);
        throw new Error(`em-modes: no guided mode. The highest mode index ${num(n ?? NaN)} is not above the cutoff ${num(cutoff)} (${where})${o.cutoff === undefined ? ': this light fills the space between the outer walls and is not held by the guide' : ''}`);
      }
      const left = modes.length - above.length, moved = errors.flatMap((e, i) => (e > WALL_NOTE ? [`${i} (by ${num(e, 2)})`] : []));
      return {
        modes: kept, scalars: { neffWallError: errors },
        notes: [`em-modes guided modes: ${kept.length} above the cutoff ${num(cutoff)} (${where}); the mode index changes by ${errors.map((e) => num(e, 2)).join(', ')} when electric and magnetic walls are exchanged${left ? `; ${left} other mode(s), not held by the guide, left out` : above.length === modes.length && !doubtful.length ? '; every mode found is guided, so there may be more: raise nModes' : ''}`,
          ...(moved.length ? [`em-modes guided modes: the walls still move mode ${moved.join(', ')}. Enlarge the window${o.cutoff !== undefined ? ', or check the stated cutoff: a mode of a film that runs into the walls looks like this' : ''}`] : []),
          ...(doubt ? [`em-modes guided modes: left out, ${doubt}`] : [])],
      };
    },
  });
}
