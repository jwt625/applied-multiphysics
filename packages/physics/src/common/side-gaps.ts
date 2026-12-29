// SPDX-License-Identifier: GPL-3.0-or-later
// Notes on where the conditions of a model lie. The name of a drawn side covers only the stretches that no other body
// owns: a body that lies on the side has a name of its own there. A mirror plane that names the side only then has a
// hole, and nothing else in a run shows it. Names and mesh only; no result depends on this file.

import type { Mesh, Spec } from '@amp/spec/types';
import { resolveEntityIds } from '@amp/geom';
import { nCells, nFacets, NPC } from './mesh.ts';

type PhysNode = NonNullable<Spec['physics']>[number];

/**
 * Conditions that mean a whole outer side. Not listed: the ones equal to stating nothing (pmc, sound-hard, free,
 * insulation, zero-charge), where a stretch left out changes nothing, and loads, heat, electrodes and supports, which
 * often cover a part on purpose. The axisymmetric wave solver names its open edges itself.
 */
const WHOLE = new Set(['roller', 'pec', 'periodic', 'scattering', 'port', 'impedance', 'magnetic-insulation']);
const OWN_NOTE = new Set(['emw-axisym']);

const CORNERS: Record<string, number> = { line2: 2, line3: 2, tri3: 3, tri6: 3, quad4: 4, tet4: 4, tet10: 4, hex8: 8 };
const num = (v: number): string => String(Number(v.toPrecision(4)));
function lengthUnit(size: number): [string, number] { for (const [u, f] of [['m', 1], ['mm', 1e-3], ['um', 1e-6]] as Array<[string, number]>) if (size >= f) return [u, f]; return ['nm', 1e-9]; }

interface Plane { n: number[]; at: number; /** share of the side by condition */ by: Map<number, number> }

/** Unit normal of a straight or flat facet and its length or area (corner nodes). */
function normalOf(m: Mesh, v: ArrayLike<number>, kv: number): { n: number[]; area: number } {
  const d = m.dim, X = (a: number, k: number): number => (k < d ? m.nodes[d * v[a]! + k]! : 0);
  if (d === 2) { const a = X(1, 0) - X(0, 0), b = X(1, 1) - X(0, 1), l = Math.hypot(a, b); return { n: [b / l, -a / l], area: l }; }
  const s = [0, 0, 0];
  for (let i = 1; i + 1 < kv; i++) {
    const u = [0, 1, 2].map((k) => X(i, k) - X(0, k)), w = [0, 1, 2].map((k) => X(i + 1, k) - X(0, k));
    s[0]! += u[1]! * w[2]! - u[2]! * w[1]!; s[1]! += u[2]! * w[0]! - u[0]! * w[2]!; s[2]! += u[0]! * w[1]! - u[1]! * w[0]!;
  }
  const l = Math.hypot(...s); return { n: s.map((x) => x / l), area: l / 2 };
}

/** Notes for one physics: stretches of a flat outer side left out by a condition, and numbered pieces of a metal wall inside. */
export function sideNotes(m: Mesh, ph: PhysNode): string[] {
  const bcs = (ph.bcs ?? []) as Array<{ id: string; type: string; select?: string[] }>;
  if (m.dim < 2 || !bcs.length) return [];
  const d = m.dim, kf = NPC[m.facets.type], kv = CORNERS[m.facets.type]!, kc = NPC[m.cells.type], cv = CORNERS[m.cells.type]!, nF = nFacets(m), nC = nCells(m);
  const names = m.entities.boundaries, find = (kind: 'domains' | 'boundaries', ids: readonly string[]): number[] => resolveEntityIds(m.entities, kind, ids).indices;
  const whole = bcs.map((b) => !OWN_NOTE.has(ph.type) && WHOLE.has(b.type)), numbered = new Map<number, number>();
  const owner = new Map<number, number[]>(), layers = new Set<number>();   // conditions of each boundary; absorbing domains
  bcs.forEach((b, i) => {
    for (const s of b.select ?? []) {
      const hit = find('boundaries', [s]);
      for (const e of hit) { const l = owner.get(e); if (l) l.push(i); else owner.set(e, [i]); if (b.type === 'pec' && /#\d+$/.test(s)) numbered.set(e, i); }
      if (b.type === 'pml') for (const e of find('domains', [s])) layers.add(e);
    }
  });
  if (!whole.some(Boolean) && !numbered.size) return [];
  const solved = new Uint8Array(m.entities.domains.length); for (const e of ph.select ? find('domains', ph.select) : solved.keys()) solved[e] = 1;
  const used = new Uint8Array(m.nodes.length / d), lo = Array<number>(d).fill(Infinity), hi = Array<number>(d).fill(-Infinity);
  for (let c = 0; c < nC; c++) if (solved[m.cells.domain[c]!]) for (let a = 0; a < cv; a++) used[m.cells.conn[kc * c + a]!] = 1;
  for (let i = 0; i < used.length; i++) if (used[i]) for (let k = 0; k < d; k++) { const x = m.nodes[d * i + k]!; if (x < lo[k]!) lo[k] = x; if (x > hi[k]!) hi[k] = x; }
  const size = Math.max(...hi.map((h, k) => h - lo[k]!)), tol = 1e-7 * size;
  const corners = (f: number): Int32Array | Uint32Array => m.facets.conn.subarray(kf * f, kf * f + kv) as Int32Array;
  const off = (P: { n: number[]; at: number }, v: number): number => { let s = -P.at; for (let k = 0; k < d; k++) s += P.n[k]! * m.nodes[d * v + k]!; return s; };

  // the flat outer sides that carry such a condition: the whole solved region lies on one side of them
  const planes: Plane[] = [], flat = new Map<number, Plane | null>();
  const facetsOf = new Map<number, number[]>();
  for (let f = 0; f < nF; f++) { const e = m.facets.boundary[f]!, l = facetsOf.get(e); if (l) l.push(f); else facetsOf.set(e, [f]); }
  for (const [e, own] of owner) {
    const fs = facetsOf.get(e); if (!fs || !own.some((i) => whole[i])) continue;
    const v0 = corners(fs[0]!), { n } = normalOf(m, v0, kv), at = n.reduce((s, x, k) => s + x * m.nodes[d * v0[0]! + k]!, 0), Q = { n, at };
    let P: Plane | null = null;
    if (fs.every((f) => corners(f).every((v) => Math.abs(off(Q, v)) < tol))) {
      P = planes.find((p) => corners(fs[0]!).every((v) => Math.abs(off(p, v)) < tol)) ?? null;
      if (!P) {
        let a = 0, b = 0; for (let i = 0; i < used.length; i++) if (used[i]) { const s = off(Q, i); if (s < a) a = s; if (s > b) b = s; }
        if (Math.min(-a, b) < tol) planes.push(P = { n, at, by: new Map() });
      }
    }
    flat.set(e, P);
  }
  // facets without a condition on these sides, and numbered wall pieces: which solved cells touch them
  const open = new Map<number, Plane>(), key = (v: ArrayLike<number>): string => Array.from(v).sort((a, b) => a - b).join();
  const touch = new Map<string, number[]>();
  for (let f = 0; f < nF; f++) {
    const e = m.facets.boundary[f]!, own = owner.get(e), v = corners(f);
    if (numbered.has(e)) touch.set(key(v), []);
    if (own) { const P = flat.get(e); if (P) { const i = own.find((q) => whole[q])!; P.by.set(i, (P.by.get(i) ?? 0) + normalOf(m, v, kv).area); } continue; }
    const P = planes.find((p) => v.every((q) => Math.abs(off(p, q)) < tol));
    if (P) { open.set(f, P); touch.set(key(v), []); }
  }
  if (!touch.size) return [];
  const near = new Uint8Array(used.length); for (const f of open.keys()) for (const v of corners(f)) near[v] = 1; for (const e of numbered.keys()) for (const f of facetsOf.get(e) ?? []) for (const v of corners(f)) near[v] = 1;
  const FACES = d === 2 ? [[0, 1], [1, 2], [2, 0]] : cv === 4 ? [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]] : [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  for (let c = 0; c < nC; c++) {
    if (!solved[m.cells.domain[c]!]) continue;
    for (const F of FACES) { if (!F.every((a) => near[m.cells.conn[kc * c + a]!])) continue; touch.get(key(F.map((a) => m.cells.conn[kc * c + a]!)))?.push(m.cells.domain[c]!); }
  }

  const out: string[] = [], [unit, uf] = lengthUnit(size), X = m.axisym ? ['r', 'z'] : ['x', 'y', 'z'];
  for (const P of planes) {
    const left = new Map<number, { a: number; lo: number[]; hi: number[] }>(); let free = 0;
    for (const [f, p] of open) {
      const v = corners(f), t = touch.get(key(v))!;
      if (p !== P || !t.length || t.some((q) => layers.has(q))) continue;   // the outer side of an absorbing layer needs none
      const e = m.facets.boundary[f]!, a = normalOf(m, v, kv).area, r = left.get(e) ?? { a: 0, lo: Array<number>(d).fill(Infinity), hi: Array<number>(d).fill(-Infinity) };
      r.a += a; free += a; left.set(e, r);
      for (const q of v) for (let k = 0; k < d; k++) { const x = m.nodes[d * q + k]!; r.lo[k] = Math.min(r.lo[k]!, x); r.hi[k] = Math.max(r.hi[k]!, x); }
    }
    if (!left.size) continue;
    const [i] = [...P.by].sort((a, b) => b[1] - a[1])[0]!, sum = free + [...P.by.values()].reduce((s, x) => s + x, 0), axis = P.n.findIndex((x) => Math.abs(Math.abs(x) - 1) < 1e-9);
    const list = [...left].sort((a, b) => b[1].a - a[1].a), b = bcs[i]!;
    const text = list.slice(0, 4).map(([e, r]) => `'${names[e]!.id}' (${r.lo.flatMap((x, k) => (k === axis ? [] : [`${X[k]} ${num(x / uf)} to ${num(r.hi[k]! / uf)} ${unit}`])).join(', ')}; ${num(100 * r.a / sum)} % of the side)`).join(', ');
    const where = axis >= 0 ? ` ${X[axis]} = ${num(P.at * Math.sign(P.n[axis]!) / uf + 0)} ${unit}` : ' at an angle';
    out.push(`warning: physics.${ph.id}: condition '${b.id}' (${b.type}) covers only a part of the flat outer side${where}. Without any condition: ${text}${list.length > 4 ? ` and ${list.length - 4} more` : ''}. If the condition is meant for the whole side, add ${list.length > 1 ? 'these names' : 'this name'} to it`);
  }
  // one note per condition, with the largest pieces
  const inside = new Map<number, Array<{ name: string; a: number; doms: string }>>();
  for (const [e, i] of numbered) {
    let a = 0; const doms = new Set<number>();
    for (const f of facetsOf.get(e) ?? []) { const v = corners(f), t = touch.get(key(v)) ?? []; if (t.length === 2) { a += normalOf(m, v, kv).area; for (const q of t) doms.add(q); } }
    if (a > 0) inside.set(i, [...(inside.get(i) ?? []), { name: names[e]!.id, a, doms: [...doms].slice(0, 2).map((q) => m.entities.domains[q]!.id).join(' and ') }]);
  }
  for (const [i, l] of inside) {
    l.sort((a, b) => b.a - a.a);
    const measure = (a: number): string => (d === 2 ? `${num(a / uf)} ${unit}` : `${num(a / uf / uf)} ${unit}^2`);
    out.push(`warning: physics.${ph.id}: condition '${bcs[i]!.id}' (pec) uses side names with a number (#), and these lie between two solved regions, where metal closes the way: ${measure(l.reduce((s, x) => s + x.a, 0))} in total, ${l.slice(0, 3).map((x) => `'${x.name}' (${x.doms}, ${measure(x.a)})`).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}. A numbered piece can cover more than expected; check these faces, or draw the side as a body with a name of its own`);
  }
  return out;
}
