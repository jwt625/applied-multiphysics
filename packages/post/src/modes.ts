// SPDX-License-Identifier: GPL-3.0-or-later
// Choosing one mode out of an eigenmode solution by what it looks like, not by its number (DevLog-082). Replaces code
// that several paper runs wrote by hand. Rules:
//   swept-volume   the volume that the listed boundaries sweep, at equal kinetic energy (breathing modes, cavities)
//   pattern        projection on a given displacement pattern, 0 to 1 (width, twisting, bending shapes)
//   energy-share   share of int |E|^2 (or another field) inside the listed domains, 0 to 1 (guided against layer modes)
//   value          highest, lowest or nearest step value (n_eff, frequency), usually with `where` filters
// Degenerate modes: a solver returns an arbitrary mixture of modes with equal frequency, so one mode of a pair can
// score low although the pair contains the wanted shape. Modes whose values agree within `degenerate` are scored
// together: swept-volume and pattern add the squared projections, which does not depend on the mixture (the modes of a
// group are orthogonal under the mass density: give `density` when materials differ); energy-share takes the mean.
// Split pairs: the mesh usually separates an exactly degenerate pair a little, and its members are still mixtures. Modes
// within `near` (relative, default 1e-3) of the best group that hold more than 1 % of its score are returned in `split`,
// and `clear` is false. To score them together, set `degenerate` above the splitting.

import type { Mesh, Solution } from '@amp/spec/types';
import { compileFieldExpr, isPointSet, type ExprOptions } from './expr.ts';
import { boundaryQuad, domainQuad, type LineDataset, type QuadSet } from './datasets.ts';
import { locatePoints, type PointSet } from './points.ts';
import { meshOf } from './store.ts';

export type ModeRule =
  | { kind: 'swept-volume'; boundaries: readonly string[] }
  /** expressions per displacement component: x y (z) in planar and 3D models, r z on axisymmetric meshes */
  | { kind: 'pattern'; pattern: Readonly<Record<string, string>>; /** where the pattern is defined (default: everywhere) */ domains?: readonly string[] }
  | { kind: 'energy-share'; domains: readonly string[] }
  | { kind: 'value'; order: 'highest' | 'lowest' } | { kind: 'value'; order: 'nearest'; target: number };

export interface ModeOptions extends Omit<ExprOptions, 'step'> {
  mesh?: Mesh;
  /** field name, with the physics id in a coupled solution (default 'u'; energy-share: 'normE') */
  field?: string;
  /** keep modes whose scalar `<scalar>_<mode>` lies in [min, max], e.g. {scalar: 'teFraction', min: 0.5} */
  where?: ReadonlyArray<{ scalar: string; min?: number; max?: number }>;
  /** keep modes whose step value lies in [min, max] (default for swept-volume and pattern: above 0, so rigid motions are left out) */
  range?: { min?: number; max?: number };
  /** mass density per domain id (kg/m^3), or one weight per domain for energy-share; default: 1 everywhere */
  density?: Readonly<Record<string, number>>;
  /** relative difference of the step values below which modes count as degenerate (default 1e-6) */
  degenerate?: number;
  /** relative distance from the best group within which another mode may be the other half of a mesh-split pair (default 1e-3) */
  near?: number;
}

export interface ModeGroup {
  /** mode numbers (step indices); more than one for degenerate modes */
  steps: number[];
  /** mean step value (frequency in Hz, or n_eff) */
  value: number;
  score: number;
  /** score of each mode alone; within a degenerate group these depend on the arbitrary mixture */
  each: number[];
}
export interface ModeRanking {
  /** best first */
  groups: ModeGroup[];
  best: ModeGroup;
  /** false when the second group scores more than half of the best one, or when `split` is not empty: the choice is then not safe */
  clear: boolean;
  /** neighbours of the best group (within `near`) that share the wanted shape: probably one degenerate pair split by the mesh */
  split: ModeGroup[];
  /** modes removed by `where` or `range` */
  left_out: number[];
}

function scalarOf(sol: Solution, name: string, k: number, physicsId?: string): number {
  for (const n of [`${name}_${k}`, ...(physicsId ? [`${physicsId}.${name}_${k}`] : [])]) if (Object.hasOwn(sol.scalars, n)) return sol.scalars[n]!.value;
  throw new Error(`mode scalar '${name}_${k}' is not in the solution (have: ${Object.keys(sol.scalars).slice(0, 12).join(', ') || 'none'})`);
}

const compsOf = (m: Mesh): string[] => (m.axisym ? ['r', 'z'] : m.dim === 3 ? ['x', 'y', 'z'] : ['x', 'y']);

/** Weights with 2 pi r on axisymmetric meshes and the density per domain. */
function weightsOf(m: Mesh, q: QuadSet, density?: Readonly<Record<string, number>>): Float64Array {
  const w = Float64Array.from(q.w);
  if (m.axisym) for (let i = 0; i < w.length; i++) w[i]! *= 2 * Math.PI * q.points.x[m.dim * i]!;
  if (density) {
    const unknown = Object.keys(density).filter((id) => !m.entities.domains.some((x) => x.id === id));
    if (unknown.length) throw new Error(`density: domain ${unknown.join(', ')} is not in the mesh (have: ${m.entities.domains.map((x) => x.id).join(', ')})`);
    const d = m.entities.domains.map((x) => density[x.id]);
    for (let i = 0; i < w.length; i++) {
      const v = d[m.cells.domain[q.points.cell[i]!]!];
      w[i]! *= v ?? 0;
    }
  }
  return w;
}

/** Signed volume swept by boundaries for one step: int u . n dS, n pointing out of the solid (2 pi r on axisymmetric
 *  meshes; per unit depth in planar 2D). For the wall of a cavity inside the solid the cavity volume changes by minus this. */
export function sweptVolume(sol: Solution, boundaries: readonly string[], o: ExprOptions & { mesh?: Mesh; field?: string } = {}): number {
  const m = meshOf(sol, o.mesh), q = boundaryQuad(m, boundaries), w = weightsOf(m, q);
  const u = o.field ?? 'u', v = compileFieldExpr(sol, compsOf(m).map((c) => `${u}.${c}*n${c}`).join(' + '), { ...o, mesh: m }).evaluate(q.points);
  let s = 0; for (let i = 0; i < w.length; i++) s += w[i]! * v[i]!;
  return s;
}

/** Number of sign changes of an expression along a line (or ordered points). Values below `floor` (default 0.05) times
 *  the largest magnitude are skipped, so that noise near a zero does not count. */
export function signChanges(sol: Solution, expr: string, at: LineDataset | PointSet | readonly (readonly number[])[], o: ExprOptions & { mesh?: Mesh; floor?: number } = {}): number {
  const m = meshOf(sol, o.mesh);
  const ps = isPointSet(at) ? at : 'points' in at ? (at as LineDataset).points : locatePoints(m, at as readonly (readonly number[])[]);
  const v = compileFieldExpr(sol, expr, { ...o, mesh: m }).evaluate(ps);
  let mx = 0; for (const x of v) if (Number.isFinite(x)) mx = Math.max(mx, Math.abs(x));
  let last = 0, n = 0;
  for (const x of v) {
    if (!Number.isFinite(x) || Math.abs(x) <= (o.floor ?? 0.05) * mx) continue;
    const s = Math.sign(x); if (last && s !== last) n++; last = s;
  }
  return n;
}

/** Rank the modes of an eigen or mode solution by a rule (see the file header). Throws when no mode is left. */
export function rankModes(sol: Solution, rule: ModeRule, o: ModeOptions = {}): ModeRanking {
  if (sol.steps?.kind !== 'eigen') throw new Error('modes by pattern: the solution has no eigenmodes');
  const m = meshOf(sol, o.mesh), values = Array.from(sol.steps.values);
  const solid = rule.kind === 'swept-volume' || rule.kind === 'pattern';
  const range = o.range ?? (solid ? { min: Number.MIN_VALUE } : {});
  const ok = (k: number) => values[k]! >= (range.min ?? -Infinity) && values[k]! <= (range.max ?? Infinity)
    && (o.where ?? []).every((f) => { const v = scalarOf(sol, f.scalar, k, o.physicsId); return v >= (f.min ?? -Infinity) && v <= (f.max ?? Infinity); });
  const kept = values.map((_, k) => k).filter(ok).sort((a, b) => values[a]! - values[b]!);
  const left_out = values.map((_, k) => k).filter((k) => !kept.includes(k));
  if (!kept.length) throw new Error(`modes by pattern: none of the ${values.length} modes meets the conditions; ask the solver for more modes or widen the conditions`);
  const field = o.field ?? (rule.kind === 'energy-share' ? 'normE' : 'u'), base = { ...o, mesh: m };

  // score of one mode; swept-volume and pattern return squared projections, which add up inside a degenerate group
  let one: (k: number) => number;
  if (rule.kind === 'value') {
    const target = rule.order === 'nearest' ? rule.target : 0;
    one = rule.order === 'highest' ? (k) => values[k]! : rule.order === 'lowest' ? (k) => -values[k]! : (k) => -Math.abs(values[k]! - target);
  } else if (rule.kind === 'energy-share') {
    const q = domainQuad(m), w = weightsOf(m, q, o.density), inside = domainFlags(m, rule.domains);
    one = (k) => {
      const v = compileFieldExpr(sol, field, { ...base, step: k }).evaluate(q.points);
      let a = 0, b = 0;
      for (let i = 0; i < w.length; i++) { const x = v[i]! ** 2 * w[i]!; if (!Number.isFinite(x)) continue; b += x; if (inside[m.cells.domain[q.points.cell[i]!]!]) a += x; }
      return b > 0 ? a / b : 0;
    };
  } else {
    const q = domainQuad(m), w = weightsOf(m, q, o.density), comps = compsOf(m);
    const disp = (k: number) => comps.map((c) => compileFieldExpr(sol, `${field}.${c}`, { ...base, step: k }).evaluate(q.points));
    const mass = (u: Float64Array[]) => { let s = 0; for (let i = 0; i < w.length; i++) for (const c of u) if (Number.isFinite(c[i]!)) s += w[i]! * c[i]! ** 2; return s; };
    if (rule.kind === 'swept-volume') {
      one = (k) => sweptVolume(sol, rule.boundaries, { ...base, field, step: k }) ** 2 / mass(disp(k));
    } else {
      const bad = Object.keys(rule.pattern).filter((c) => !comps.includes(c));
      if (bad.length || !Object.keys(rule.pattern).length) throw new Error(`modes by pattern: pattern components are ${comps.join(', ')}${bad.length ? ` (got ${bad.join(', ')})` : ''}`);
      const inside = domainFlags(m, rule.domains);
      const p = comps.map((c) => (rule.pattern[c] === undefined ? null : compileFieldExpr(sol, rule.pattern[c]!, { ...base, step: kept[0]! }).evaluate(q.points)));
      const on = (i: number) => inside[m.cells.domain[q.points.cell[i]!]!]!;
      let pp = 0; for (const c of p) if (c) for (let i = 0; i < w.length; i++) if (on(i)) pp += w[i]! * c[i]! ** 2;
      if (!(pp > 0)) throw new Error('modes by pattern: the pattern is zero (or not a number) on the selected domains');
      one = (k) => {
        const u = disp(k); let a = 0;
        p.forEach((c, j) => { if (c) for (let i = 0; i < w.length; i++) if (on(i)) a += w[i]! * c[i]! * u[j]![i]!; });
        return a ** 2 / (mass(u) * pp);
      };
    }
  }

  const tol = o.degenerate ?? 1e-6, groups: ModeGroup[] = [];
  for (const k of kept) {
    const g = groups.at(-1), s = one(k);
    if (Number.isNaN(s)) throw new Error(`modes by pattern: the score of mode ${k} is not a number`);
    if (g && rule.kind !== 'value' && Math.abs(values[k]! - values[g.steps.at(-1)!]!) <= tol * Math.abs(values[k]!)) { g.steps.push(k); g.each.push(s); }
    else groups.push({ steps: [k], value: 0, score: 0, each: [s] });
  }
  for (const g of groups) {
    const sum = g.each.reduce((a, b) => a + b, 0);
    g.value = g.steps.reduce((a, k) => a + values[k]!, 0) / g.steps.length;
    g.score = rule.kind === 'swept-volume' ? Math.sqrt(sum) : rule.kind === 'pattern' ? sum : sum / g.steps.length;
    if (rule.kind === 'swept-volume') g.each = g.each.map(Math.sqrt);
  }
  groups.sort((a, b) => b.score - a.score);
  const best = groups[0]!, next = groups[1];
  // share of the wanted shape: squared for swept-volume, whose score is a square root
  const share = (g: ModeGroup) => (rule.kind === 'swept-volume' ? g.score ** 2 : g.score), near = o.near ?? 1e-3;
  const dist = (g: ModeGroup) => Math.min(...g.steps.flatMap((k) => best.steps.map((j) => Math.abs(values[k]! - values[j]!) / Math.max(Math.abs(values[k]!), Math.abs(values[j]!), Number.MIN_VALUE))));
  const split = rule.kind === 'value' ? [] : groups.slice(1).filter((g) => share(g) > 0.01 * share(best) && dist(g) <= near);
  const clear = rule.kind === 'value' ? !next || next.score < best.score : best.score > 0 && !split.length && (!next || next.score <= best.score / 2);
  return { groups, best, clear, split, left_out };
}

function domainFlags(m: Mesh, ids?: readonly string[]): boolean[] {
  if (!ids) return m.entities.domains.map(() => true);
  const missing = ids.filter((id) => !m.entities.domains.some((d) => d.id === id || d.id.startsWith(`${id}#`)));
  if (missing.length) throw new Error(`domain ${missing.join(', ')} is not in the mesh (have: ${m.entities.domains.map((d) => d.id).join(', ')})`);
  return m.entities.domains.map((d) => ids.some((id) => d.id === id || d.id.startsWith(`${id}#`)));
}
