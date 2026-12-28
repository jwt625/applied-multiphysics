// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic faces of a piezoelectric body (lane transducer-cells, 2026-12-27). Displacement and potential repeat from
// cell to cell with the factor exp(-i k.a), as in elastic/bloch.ts: a node i is tied to one node r(i) of its class,
// u_i = p_i u_r. Partners share their unknowns; with a wavevector the element matrices are multiplied by conj(p_a) p_b
// when they are added (piezo.ts), so one map of unknowns serves all cases. An electrode has one voltage: with a factor
// other than 1 it cannot reach both sides of the cell unless that voltage is 0.

import type { Mesh } from '@amp/spec/types';
import { jacobiEigen } from '@amp/core/la/sparse';
import { FRESH } from '@amp/spec/fresh';
import { NPC, facetNodes, facetsOn } from '../common/mesh.ts';
import { PeriodicNodes } from '../common/bloch.ts';
import { SECTOR_MODES, type SolidPeriodic } from '../elastic/bloch.ts';
import { bcNodes, type SolidBc } from './assemble.ts';
import { rollerDirection } from './frames.ts';

export interface Ties {
  /** class of a node: its lowest node */
  root: Int32Array;
  /** u_i = p_i u_root */
  re: Float64Array; im: Float64Array;
  /** some factor is not 1 */
  turned: boolean;
  /** wavevector (1/m) and lattice vectors */
  k: number[]; lattice: number[][];
  /** half of a body, R the half turn about z: u(R x) = sign R u(x) */
  half?: HalfTurn;
}
export interface HalfTurn { m: number; sign: 1 | -1; centre: [number, number]; /** nodes on the axis */ axis: number[]; /** V(R x) = potential V(x) */ potential?: 1 | -1 }

/** Whole numbers of k.a / (2 pi) are the same as none: the factor is then exactly 1. */
export const isTurned = (conds: readonly SolidPeriodic[] | undefined): boolean => !!conds?.some((c) => Math.abs((c.k ?? 0) - Math.round(c.k ?? 0)) > 1e-12);

const place = (m: Mesh, v: number): string => Array.from({ length: m.dim }, (_, d) => m.nodes[m.dim * v + d]!.toPrecision(5)).join(', ');

/** Node classes and factors; `hasU`, `hasV`: nodes that carry a displacement and a potential. */
export function tiesOf(m: Mesh, conds: readonly SolidPeriodic[], hasU: Uint8Array, hasV: Uint8Array, matOf?: ArrayLike<number>): Ties {
  const half = conds.some((c) => c.m !== undefined);
  const sel = conds.map((c) => facetsOn(m, c.select));
  const pairs = (): PeriodicNodes => new PeriodicNodes(m, conds.map((c, i) => ({ id: c.id, facets: sel[i]!, ...(c.k !== undefined ? { k: c.k } : {}), ...(c.m !== undefined ? { m: c.m } : {}) })));
  let pm: PeriodicNodes;
  try { pm = pairs(); } catch (e) { if (half) throw new Error(`piezo: ${SECTOR_MODES}. ${(e as Error).message}`); throw e; }
  if (half && pm.turn!.sectors !== 2) throw new Error(`piezo: ${SECTOR_MODES}`);
  const turned = isTurned(conds), k = half ? [0, 0, 0].slice(0, m.dim) : pm.kFromReduced(conds.map((c) => (turned ? c.k ?? 0 : 0))), p = pm.phases(k), root = Int32Array.from(pm.root);
  conds.forEach((c, i) => { if (c.uniform) evenAlong(m, c, sel[i]!, pm.lattice[i]!, root, p, matOf); });
  for (let v = 0; v < pm.nn; v++) {
    const r = root[v]!;
    if (hasU[v] !== hasU[r] || hasV[v] !== hasV[r]) throw new Error(`piezo: periodic condition: at (${place(m, v)}) m and its partner at (${place(m, r)}) m the two sides belong to different physics; both sides of the cell must be alike`);
  }
  conds.forEach((c, i) => wholeSides(m, c.id, sel[i]!, hasU, hasV));
  return { root, re: p.re, im: p.im, turned, k, lattice: half ? [] : pm.lattice, ...(half ? { half: { ...FRESH, m: pm.turn!.m, sign: pm.turn!.m % 2 ? -1 as const : 1 as const, centre: pm.turn!.centre, axis: pm.turn!.axis } } : {}) };
}

const evenName = (c: SolidPeriodic): string => `piezo: periodic condition '${c.id}' with uniform: true`;
/** For every node the node of the sides that lies on the same line along the translation d. */
function linesAlong(m: Mesh, what: string, facets: readonly number[], d: readonly number[]): Int32Array {
  const nn = m.nodes.length / 3, len = Math.hypot(...d);
  const n = d.map((x) => x / len), a0 = Math.abs(n[0]!) < 0.6 ? [1, 0, 0] : [0, 1, 0], cross = (u: number[], v: number[]): number[] => [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const e1 = cross(n, a0), l1 = Math.hypot(...e1), s = e1.map((x) => x / l1), t = cross(n, s), dot = (v: number, e: readonly number[]): number => m.nodes[3 * v]! * e[0]! + m.nodes[3 * v + 1]! * e[1]! + m.nodes[3 * v + 2]! * e[2]!;
  let size = 0;
  for (let v = 0; v < nn; v++) size = Math.max(size, Math.abs(dot(v, s)), Math.abs(dot(v, t)));
  const tol = 1e-9 * size, grid = new Map<string, number[]>(), at = (v: number): [number, number] => [Math.round(dot(v, s) / (4 * tol)), Math.round(dot(v, t) / (4 * tol))];
  const near = (v: number): number => {
    const [x, y] = at(v);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const u of grid.get(`${x + i},${y + j}`) ?? []) if (Math.hypot(dot(u, s) - dot(v, s), dot(u, t) - dot(v, t)) < 2 * tol) return u;
    return -1;
  };
  // one node for each line, of either side
  for (const v of facetNodes(m, facets)) if (near(v) < 0) { const h = at(v).join(','), l = grid.get(h); if (l) l.push(v); else grid.set(h, [v]); }
  return Int32Array.from({ length: nn }, (_, v) => { const u = near(v); if (u < 0) throw new Error(`${what}: the node at (${place(m, v)}) m has no partner on the sides. The body must be the same all the way between them, on an extruded mesh`); return u; });
}

/** Electrode of the check below; key: what makes two of them the same (a given potential, or the terminal). */
export interface EvenElectrode { id: string; select: string[]; key: string }
/**
 * Loads, supports and electrodes of a slice in which nothing varies between the sides. Each must be the same at every
 * depth: on every line through the slice, whichever conditions cover its parts. Decided on the boundary facets and the
 * values there, at depths that do not repeat, so that no wave through the slice looks constant.
 */
export function requireEven(m: Mesh, conds: readonly SolidPeriodic[], bcs: readonly SolidBc[], electrodes: readonly EvenElectrode[], solid: Uint8Array, eigen: boolean): void {
  for (const c of conds) if (c.uniform && m.dim === 3) {
    const what = evenName(c), sides = facetsOn(m, c.select), d = new PeriodicNodes(m, [{ id: c.id, facets: sides }]).lattice[0]!, of = linesAlong(m, what, sides, d), d2 = d.reduce((a, x) => a + x * x, 0);
    const depth = (v: number): number => (m.nodes[3 * v]! * d[0]! + m.nodes[3 * v + 1]! * d[1]! + m.nodes[3 * v + 2]! * d[2]!) / d2, kf = NPC[m.facets.type], corners = m.facets.type.startsWith('tri') ? 3 : 4;
    let base = Infinity;
    for (const f of sides) base = Math.min(base, depth(m.facets.conn[kf * f]!));
    const at = Array.from({ length: 17 }, (_, i) => (0.137 + i * 0.6180339887) % 1);
    const stops = (id: string): Error => new Error(`${what}: '${id}' does not reach all the way through the slice, between the two sides. Nothing may vary there: put it on all of the boundary from side to side, or remove uniform`), varies = (id: string): Error => new Error(`${what}: the value of '${id}' varies through the slice, between the two sides. Nothing may vary there: give a value that does not, or remove uniform`);
    const differ = (ids: string[]): Error => new Error(`${what}: ${ids.map((i) => `'${i}'`).join(' and ')} follow one another through the slice, between the two sides, with different values. Nothing may vary there: give them the same value, or remove uniform`);
    type Item = { id: string; what: 'load' | 'support' | 'electrode'; value: (x: Float64Array, n: readonly number[]) => string | number[] };
    const items: Array<Item & { select: string[] }> = [], load = (id: string, select: string[], value: (x: Float64Array, n: readonly number[]) => number[]): void => { if (!eigen) items.push({ id, select, what: 'load', value }); };
    /** held and value of each component; NaN: not held here */
    const hold = (id: string, select: string[], axes: readonly number[], v: (x: Float64Array) => number): void => {
      const value = (x: Float64Array): number[] => [0, 1, 2].map((a) => (axes.includes(a) ? (eigen ? 0 : v(x)) : NaN)), isLine = (s: string): boolean => /^(pnt|edg):/.test(s), lone = select.filter(isLine), rest = select.filter((s) => !isLine(s));
      if (rest.length) items.push({ id, select: rest, what: 'support', value });
      if (!lone.length) return;
      // points and edges: whole lines through the slice
      const on = new Set(bcNodes(m, lone)), lines = new Set([...on].map((n) => of[n]!));
      for (let n = 0; n < of.length; n++) if (lines.has(of[n]!) && !on.has(n)) throw stops(id);
      for (const n of lines) { const h0 = depth(n) - base, y = at.map((h) => v(Float64Array.from(d, (t, j) => m.nodes[3 * n + j]! + (h - h0) * t))), big = Math.max(...y.map(Math.abs)); if (!eigen && y.some((t) => Math.abs(t - y[0]!) > 1e-9 * big)) throw varies(id); }
    };
    bcs.forEach((b, i) => {
      const id = b.id ?? `${b.type} ${i + 1}`;
      if (b.type === 'traction') load(id, b.select, (x, n) => (typeof b.t === 'function' ? b.t(x, Float64Array.from(n)) : b.t));
      else if (b.type === 'pressure') load(id, b.select, (x, n) => { const p = typeof b.p === 'function' ? b.p(x) : b.p; return n.map((t) => -p * t); });
      else if (b.type === 'fixed') hold(id, b.select, [0, 1, 2], () => 0);
      else if (b.type === 'displacement') { const { value } = b; hold(id, b.select, [b.component], (x) => (typeof value === 'function' ? value(x) : value)); }
      else { const r = rollerDirection(m, b.select, b.normal); if ('axis' in r) hold(id, b.select, [r.axis], () => 0); else items.push({ id, select: b.select, what: 'support', value: () => r.n }); }
    });
    for (const e of electrodes) items.push({ id: e.id, select: e.select, what: 'electrode', value: () => e.key });
    // facets that stand on the same edge of the section
    const feet = new Map<string, { a: number; b: number; list: Array<{ item: number; f: number }> }>();
    items.forEach((it, item) => { for (const f of facetsOn(m, it.select)) {
      const foot = [...new Set(Array.from({ length: corners }, (_, a) => of[m.facets.conn[kf * f + a]!]!))].sort((x, y) => x - y);
      if (foot.length !== 2) throw new Error(`${what}: '${it.id}' lies on a face across the slice, where a condition would hold at one depth only. Remove it, or remove uniform`);
      const key = foot.join(','), t = feet.get(key);
      if (t) t.list.push({ item, f }); else feet.set(key, { a: foot[0]!, b: foot[1]!, list: [{ item, f }] });
    } });
    // the solid cell at a facet of a load, on any type of mesh: it has all nodes of the facet
    const k = NPC[m.cells.type], touch = new Map<number, number[]>(), loaded = [...feet.values()].flatMap((t) => t.list.filter((q) => items[q.item]!.what === 'load').map((q) => q.f));
    for (const f of loaded) for (let q = 0; q < corners; q++) touch.set(m.facets.conn[kf * f + q]!, []);
    if (loaded.length) for (let i = 0; i < m.cells.conn.length; i++) { const e = Math.floor(i / k); if (solid[e]) touch.get(m.cells.conn[i]!)?.push(e); }
    const cells = new Map(loaded.map((f) => { const l = Array.from({ length: corners }, (_, q) => touch.get(m.facets.conn[kf * f + q]!)!); return [f, l[0]!.find((e) => l.every((t) => t.includes(e)))]; }));
    const found: Array<{ on: string; one: Item[]; same: boolean; x: number[]; y: number[] }> = [];
    let big = 0;
    for (const { a, b, list } of feet.values()) {
      const X = (v: number, j: number): number => m.nodes[3 * v + j]!, ab = [0, 1, 2].map((j) => X(b, j) - X(a, j)), ad = ab.reduce((s, t, j) => s + t * d[j]!, 0) / d2, e = ab.map((t, j) => t - ad * d[j]!), e2 = e.reduce((s, t) => s + t * t, 0), a0 = depth(a) - base;
      /** place of a node on the foot: along the edge 0 or 1, depth from 0 to 1 */
      const flat = list.map(({ item, f }) => ({ item, f, p: Array.from({ length: corners }, (_, q) => { const v = m.facets.conn[kf * f + q]!; return [of[v] === a ? 0 : 1, depth(v) - base] as const; }) }));
      const n0 = [e[1]! * d[2]! - e[2]! * d[1]!, e[2]! * d[0]! - e[0]! * d[2]!, e[0]! * d[1]! - e[1]! * d[0]!], n1 = Math.hypot(...n0);
      // also between any two depths where a facet begins or ends, however thin
      const cuts = [...new Set([0, 1, ...flat.flatMap((t) => t.p.map((y) => y[1]))])].sort((x, y) => x - y), depths = [...at, ...cuts.slice(1).map((h, i) => (h + cuts[i]!) / 2).filter((h) => h > 1e-9 && h < 1 - 1e-9)];
      for (const u of [0.31, 0.77]) {
        let first: { loads: number[]; hold: number[]; el: string; on: Record<Item['what'], Set<number>> } | null = null;
        for (const h of depths) {
          const x = Float64Array.from(d, (t, j) => X(a, j) + u * e[j]! + (h - a0) * t), hit = new Map<number, number>();
          for (const { item, f, p } of flat) {
            const area = (i: number, j: number): number => (p[j]![0] - p[i]![0]) * (h - p[i]![1]) - (p[j]![1] - p[i]![1]) * (u - p[i]![0]), s = p.map((_, i) => area(i, (i + 1) % corners));
            if (s.every((t) => t >= -1e-12) || s.every((t) => t <= 1e-12)) hit.set(item, f);
          }
          const now = { loads: [0, 0, 0], hold: [NaN, NaN, NaN], el: '', on: { load: new Set<number>(), support: new Set<number>(), electrode: new Set<number>() } };
          for (const i of [...hit.keys()].sort((p, q) => p - q)) {
            const it = items[i]!, f = hit.get(i)!;
            now.on[it.what].add(i);
            if (it.what === 'electrode') { const key = it.value(x, []) as string; if (!now.el.split('|').includes(key)) now.el += `|${key}`; continue; }
            // outward normal of the solid
            let n = n0.map((t) => t / n1);
            if (it.what === 'load') { const g = cells.get(f); if (g === undefined) continue; let s = 0; for (let j = 0; j < 3; j++) { let y = 0; for (let q = 0; q < k; q++) y += X(m.cells.conn[k * g + q]!, j) / k; s += n[j]! * (x[j]! - y); } if (s < 0) n = n.map((t) => -t); }
            const y = it.value(x, n) as number[];
            if (it.what === 'load') y.forEach((t, j) => { now.loads[j]! += t; big = Math.max(big, Math.abs(t)); }); else y.forEach((t, j) => { if (t === t) now.hold[j] = t; });
          }
          if (!first) { first = now; continue; }
          for (const kind of ['load', 'support', 'electrode'] as const) {
            const p = first.on[kind], q = now.on[kind], same = p.size === q.size && [...p].every((i) => q.has(i)), all = [...new Set([...p, ...q])], part = all.filter((i) => p.has(i) !== q.has(i)), one = (part.length ? part : all).map((i) => items[i]!);   // those that begin or end between the two depths
            if (kind === 'electrode') { if (first.el !== now.el) throw one.length > 1 ? new Error(`${what}: the electrodes ${one.map((i) => `'${i.id}'`).join(' and ')} follow one another through the slice with different potentials. Nothing may vary there: one electrode must reach from side to side, or remove uniform`) : stops(one[0]!.id); continue; }
            const [y, z] = kind === 'load' ? [first.loads, now.loads] : [first.hold, now.hold];
            if (y.some((t, j) => !(Object.is(t, z[j]) || t === z[j]))) found.push({ ...FRESH, on: kind, one, same, x: y, y: z });
          }
        }
      }
    }
    for (const g of found) {
      const scale = g.on === 'load' ? big : Math.max(...[...g.x, ...g.y].map((t) => (t === t ? Math.abs(t) : 0)));
      if (g.x.some((t, j) => (t !== t) !== (g.y[j] !== g.y[j]) || Math.abs(t - g.y[j]!) > 1e-9 * scale)) { const ids = [...new Set(g.one.map((i) => i.id))]; throw g.same ? varies(ids.join("', '")) : ids.length > 1 ? differ(ids) : stops(ids[0]!); }
    }
  }
}

/**
 * Nothing varies between the two sides: every node takes the unknowns of the node on the first side that lies on the same
 * line along the translation d. On a mesh of prisms (split or not) the functions left are exactly those of the section.
 */
function evenAlong(m: Mesh, c: SolidPeriodic, facets: readonly number[], d: readonly number[], root: Int32Array, p: { re: Float64Array; im: Float64Array }, matOf?: ArrayLike<number>): void {
  const what = evenName(c), nn = root.length, k = NPC[m.cells.type];
  if (m.dim !== 3) throw new Error(`${what}: it belongs to a 3D slice; a 2D model has no direction along which nothing varies`);
  if (Math.abs((c.k ?? 0) - Math.round(c.k ?? 0)) > 1e-12) throw new Error(`${what}: a wavevector along this pair is a variation between the sides; remove k or uniform`);
  const of = linesAlong(m, what, facets, d), low = new Map<number, number>(), re = Float64Array.from(p.re), im = Float64Array.from(p.im), old = Int32Array.from(root);
  // class of a node = that of its node on the side; the class keeps its lowest node, to which the factors refer
  for (let v = 0; v < nn; v++) { const r = old[of[v]!]!; if (!low.has(r)) low.set(r, v); }
  for (let v = 0; v < nn; v++) { const u = of[v]!, w = low.get(old[u]!)!, z = of[w]!; root[v] = w; p.re[v] = re[u]! * re[z]! + im[u]! * im[z]!; p.im[v] = im[u]! * re[z]! - re[u]! * im[z]!; }
  // cells stand on one another, and in the same material
  const seen = new Map<string, number>(), corners = m.cells.type.startsWith('tet') ? 4 : k;
  for (let e = 0; e < m.cells.domain.length; e++) {
    const foot = [...new Set(Array.from({ length: corners }, (_, a) => of[m.cells.conn[k * e + a]!]!))].sort((x, y) => x - y);
    if (corners === 4 && foot.length !== 3) throw new Error(`${what}: the mesh between the sides is not extruded`);
    if (!matOf) continue;
    const h = foot.join(','), i = seen.get(h);
    if (i === undefined) seen.set(h, matOf[e]!); else if (i !== matOf[e]) throw new Error(`${what}: near (${place(m, m.cells.conn[k * e]!)}) m the material changes between the sides`);
  }
}
/** The condition must hold on all of both sides: a part left out would be a free, charge-free surface inside the crystal. */
export function wholeSides(m: Mesh, id: string, facets: number[], hasU: Uint8Array, hasV: Uint8Array, who = 'piezo'): void {
  const dim = m.dim, kf = NPC[m.facets.type], nf = m.facets.conn.length / kf, x = (f: number, a: number, d: number): number => m.nodes[dim * m.facets.conn[kf * f + a]! + d]!;
  const f0 = facets[0]!, e = [1, 2].map((a) => Array.from({ length: dim }, (_, d) => x(f0, a, d) - x(f0, 0, d)));
  const n = dim === 2 ? [-e[0]![1]!, e[0]![0]!] : [e[0]![1]! * e[1]![2]! - e[0]![2]! * e[1]![1]!, e[0]![2]! * e[1]![0]! - e[0]![0]! * e[1]![2]!, e[0]![0]! * e[1]![1]! - e[0]![1]! * e[1]![0]!];
  const len = Math.hypot(...n), at = (f: number, a: number): number => { let s = 0; for (let d = 0; d < dim; d++) s += (n[d]! / len) * x(f, a, d); return s; };
  let lo = Infinity, hi = -Infinity;
  for (const f of facets) { const t = at(f, 0); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  if (hi - lo < 1e-9 * Math.abs(lo) || hi === lo) hi = lo;   // both sides of a half turn lie in one plane
  const tol = 1e-7 * (hi > lo ? hi - lo : Math.max(...Array.from({ ...FRESH, length: dim }, (_, d) => { let a = Infinity, b = -Infinity; for (let v = d; v < m.nodes.length; v += dim) { a = Math.min(a, m.nodes[v]!); b = Math.max(b, m.nodes[v]!); } return b - a; }))), mine = new Set(facets);
  for (let f = 0; f < nf; f++) {
    if (mine.has(f)) continue;
    let on = true;
    const t0 = at(f, 0);
    if (Math.abs(t0 - lo) > tol && Math.abs(t0 - hi) > tol) continue;
    for (let a = 0; a < dim && on; a++) { const t = at(f, a), v = m.facets.conn[kf * f + a]!; on = Math.abs(t - t0) < tol && (hasU[v] === 1 || hasV[v] === 1); }
    if (on) throw new Error(`${who}: the boundary ${m.entities.boundaries[m.facets.boundary[f]!]!.id} lies on a side of the periodic cell but not in the condition '${id}'; select all boundaries of both sides`);
  }
}

/** Combinations of motions without strain (nodal displacements) that are the same on both sides of every pair (k = 0), or go over into one another by a half turn. */
export function repeating(free: readonly Float64Array[], dim: number, root: Int32Array, half?: HalfTurn): Float64Array[] {
  const m = free.length;
  if (!m) return [];
  const H = new Float64Array(m * m), d = new Float64Array(m);
  let size = 0;
  const axis = new Set(half?.axis);
  for (let v = 0; v < root.length; v++) {
    const r = root[v]!;
    if (r === v && !axis.has(v)) continue;
    for (let c = 0; c < dim; c++) {
      const g = half ? half.sign * (c < 2 ? -1 : 1) : 1;
      for (let i = 0; i < m; i++) { const a = free[i]![dim * v + c]!, b = g * free[i]![dim * r + c]!; d[i] = a - b; size += a * a + b * b; }
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) H[m * i + j]! += d[i]! * d[j]!;
    }
  }
  const e = jacobiEigen(H, m), out: Float64Array[] = [];
  for (let q = 0; q < m; q++) {
    if (e.values[q]! > 1e-14 * size) continue;
    const u = new Float64Array(free[0]!.length);
    for (let i = 0; i < m; i++) { const c = e.vectors[m * i + q]!; for (let t = 0; t < u.length; t++) u[t]! += c * free[i]![t]!; }
    out.push(u);
  }
  return out;
}
