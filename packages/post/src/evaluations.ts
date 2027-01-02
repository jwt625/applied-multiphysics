// SPDX-License-Identifier: GPL-3.0-or-later
// Evaluations (DevLog-026, DevLog-023 s.3.3): point, global, integral, average, max, min and measure over domains,
// boundaries (2D edges, 3D faces), 2D edge datasets and cut lines. On axisymmetric meshes integrals and measures carry
// the 2 pi r weight by default (`revolve`; r = the first mesh coordinate). Every result states its unit (SI, from the
// expression dimension times the region measure) and, for max / min, its method:
//   nodal    the expression at every node of every selected cell (or boundary facet), in that cell
//   lattice  at the points of a refined barycentric lattice of level `resolution` per triangle (refine.mjs pattern)
//   quad     at the quadrature points of the region
//   points   at the dataset's sample points (cut line, edge, cut points)
// Derived fields with element values (`elementNodal`, e.g. stresses; points.ts `DerivedMode`, DevLog-059): every
// evaluation reads the per-material recovery (one value per material group at interfaces, DevLog-066; the producer's nodal values
// elsewhere, so fields without interfaces are read as before, bitwise). `derived: 'element'` reads each cell's own
// element values instead (integrals: method suffix `_element_values`).

import type { Mesh, Solution } from '@amp/spec/types';
import { NPC } from '@amp/physics/common/mesh';
import { compileExpression } from '@amp/core/expr';
import { formatUnit, parseUnit, dimMul, type Dim } from '@amp/core/units';
import { meshOf } from './store.ts';
import { compileFieldExpr, isPointSet, paramLookup, refused, type ExprOptions, type FieldExpr } from './expr.ts';
import { locatePoints, mapToPhysical, NODE_REF, type PointSet } from './points.ts';
import { boundaryQuad, cellsOfDomains, domainQuad, facetsOfBoundaries, type CutPointsDataset, type EdgeDataset, type LineDataset, type QuadSet } from './datasets.ts';
import { locatorFor } from './evaluate.ts';
import { refinePattern } from './refine.mjs';
import { facetSides, notDefinedText } from './defined.ts';
import type { PlaneDataset } from './plane.ts';
import { azimuthalOrder } from './mapped.ts';
import { scalarPair, scalarPartner, wantsBoth } from './pairs.ts';
import { imageOf, sweepRule, type Space } from './space.ts';
import { FRESH } from '@amp/spec/fresh';

export type Region =
  | { kind: 'domain'; ids?: readonly string[] }
  | { kind: 'boundary'; ids: readonly string[] }
  | LineDataset | EdgeDataset | CutPointsDataset
  /** a whole chained dataset (all copies, the revolved body), or a cut plane through one */
  | SpaceRegion | PlaneDataset;
export interface SpaceRegion { kind: 'space'; space: Space }

export interface EvalOptions extends ExprOptions {
  mesh?: Mesh;
  /** 2 pi r weight (default: true on axisymmetric meshes; an error on other meshes) */
  revolve?: boolean;
  /** polynomial degree of the domain / boundary quadrature (default 5 on P2 cells, 3 otherwise) */
  degree?: number;
}

export interface EvalResult {
  value: number;
  /** SI unit */
  unit: string;
  dim: number[];
  method: string;
  /** number of evaluation points used */
  n: number;
  /** false when the expression jumps across elements (d(), DG0) */
  continuous: boolean;
  /** location of the max / min */
  at?: number[];
  /** region measure for integrals and averages */
  measure?: { value: number; unit: string };
  /** quadrature or sample points outside the mesh (skipped) */
  nOutside?: number;
  /** points inside the mesh where the expression is NaN (skipped by max / min; they make an integral NaN) */
  nNaN?: number;
  /** cut lines: the length inside the mesh and the full length (the integral covers the inside part only) */
  coverage?: { covered: number; length: number };
}

const mPow = (k: number): Dim => [k, 0, 0, 0, 0];

function regionMesh(sol: Solution | null, region: Region, o: { mesh?: Mesh }): Mesh {
  if (region.kind === 'domain' || region.kind === 'boundary') {
    if (sol) return meshOf(sol, o.mesh);
    if (!o.mesh) throw new Error('a mesh is needed');
    return o.mesh;
  }
  const mesh = region.kind === 'space' ? region.space.mesh : region.mesh;
  if (sol && mesh.hash !== sol.meshHash) throw new Error(`the ${region.kind} dataset is on mesh ${mesh.hash.slice(0, 12)}, the solution on ${sol.meshHash.slice(0, 12)} (a dataset is evaluated on its own mesh only)`);
  return mesh;
}

function quadOf(mesh: Mesh, region: Region, o: EvalOptions): QuadSet {
  switch (region.kind) {
    case 'domain': return domainQuad(mesh, region.ids, o.degree !== undefined ? { degree: o.degree } : {});
    case 'boundary': return boundaryQuad(mesh, region.ids, o.degree !== undefined ? { degree: o.degree } : {});
    case 'line': case 'edge': return region.quad;
    case 'space': case 'plane': throw new Error('internal: a body is integrated part by part');
    case 'points': throw new Error('integrals, averages and measures need a domain, boundary, edge or cut line (not cut points)');
  }
}

/** The body a region belongs to (null: the solution itself). */
export function spaceOf(region: Region): Space | null {
  if (region.kind === 'domain' || region.kind === 'boundary') return null;
  return region.kind === 'space' ? region.space : region.points.map?.space ?? null;
}

/** Highest azimuthal order of a revolved solution at a step (sets the rule of the angle). */
const orderAt = (sp: Space | null, sol: Solution | null, step: number | undefined): number => (sp?.revolve && sol ? azimuthalOrder(sol, sol.fields.find((f) => f.name === 'E_rphiz') ?? null, step ?? 0) : 0);

/**
 * Quadrature of a region, part by part: one part, or one per copy and azimuth of a body. `same` (the expression has one
 * value in all copies): the parts of one copy only, with the number of copies as their weight.
 */
function* partsOf(mesh: Mesh, region: Region, o: EvalOptions, same: boolean, m: number): Generator<{ q: QuadSet; times: number; copy: boolean }> {
  if (region.kind === 'plane') { for (const q of region.quads(m)) yield { ...FRESH, q, times: 1, copy: true }; return; }
  if (region.kind !== 'space') { yield { ...FRESH, q: quadOf(mesh, region, o), times: 1, copy: false }; return; }
  const sp = region.space, q = domainQuad(mesh, undefined, o.degree !== undefined ? { ...FRESH, degree: o.degree } : {}), nO = sp.revolve ? sp.outer.length : 1;
  // the volume of a revolved body: r dr dz dphi, the angle summed here
  const w = sp.revolve ? q.w.map((x, i) => x * q.points.x[2 * i]!) : q.w;
  if (same) { yield { ...FRESH, q: { ...q, points: imageOf(sp, q.points, 0, 0, sp.revolve?.start ?? 0), w }, times: nO * sp.inner.length * (sp.revolve?.sweep ?? 1), copy: true }; return; }
  for (let a = 0; a < nO; a++) for (let i = 0; i < sp.inner.length; i++) for (const [phi, t] of sweepRule(sp, m)) yield { q: { ...q, points: imageOf(sp, q.points, a, i, phi), w }, times: t, copy: true };
}

function revolveOf(mesh: Mesh, o: EvalOptions, region?: Region): boolean {
  // a revolved body and everything cut from it carry their true lengths, areas and volumes
  const sp = region ? spaceOf(region) : null;
  if (sp && !sp.axisym) return false;
  if (o.revolve && !mesh.axisym) throw new Error('revolve (2 pi r weight) needs an axisymmetric mesh');
  return o.revolve ?? !!mesh.axisym;
}

/** Weights with the 2 pi r factor applied where revolving. */
function weights(q: QuadSet, revolve: boolean): Float64Array {
  if (!revolve) return q.w;
  const dim = q.points.mesh.dim, w = new Float64Array(q.w.length);
  for (let i = 0; i < w.length; i++) w[i] = q.w[i]! * 2 * Math.PI * q.points.x[dim * i]!;
  return w;
}

/** Measure of a region: length, area or volume (with 2 pi r on axisymmetric meshes: surface or volume of revolution). */
export function evalMeasure(mesh: Mesh, region: Region, o: EvalOptions = {}): { value: number; unit: string; dim: number[]; rdim: number; revolved: boolean; n: number } {
  const m = regionMesh(null, region, { mesh }), rev = revolveOf(m, o, region);
  let s = 0, n = 0, rdim = 0;
  for (const { q, times } of partsOf(m, region, o, true, 0)) {
    const w = weights(q, rev);
    rdim = q.rdim;
    for (let i = 0; i < w.length; i++) if (q.points.cell[i]! >= 0) { s += times * w[i]!; n++; }
  }
  if (region.kind === 'space') rdim = region.space.dim; else if (region.kind === 'plane') rdim = 2;
  const d = mPow(rdim + (rev ? 1 : 0));
  return { ...FRESH, value: s, unit: formatUnit(d), dim: [...d], rdim, revolved: rev, n };
}

/** Integral of an expression over a region (Gauss quadrature; Gauss 3 per element piece on cut lines). */
export function evalIntegral(sol: Solution, expr: string, region: Region, o: EvalOptions = {}): EvalResult {
  return integral(sol, expr, region, o).r;
}

function integral(sol: Solution, expr: string, region: Region, o: EvalOptions): { r: EvalResult; c: FieldExpr } {
  const mesh = regionMesh(sol, region, o);
  const sp = spaceOf(region), c = compileFieldExpr(sol, expr, { ...o, mesh, space: sp }), rev = revolveOf(mesh, o, region);
  let s = 0, meas = 0, out = 0, nan = 0, off = 0, n = 0, un = false, rdim = region.kind === 'space' ? region.space.dim : region.kind === 'plane' ? 2 : 0;
  for (const { q, times } of partsOf(mesh, region, o, c.same, orderAt(sp, sol, o.step))) {
    const w = weights(q, rev), v = c.evaluate(q.points), at = c.unsolvedAt(q.points);
    rdim ||= q.rdim; n += w.length;
    if (at) un = true;
    for (let i = 0; i < w.length; i++) {
      if (q.points.cell[i]! < 0) { out++; continue; }
      if (Number.isNaN(v[i]!)) nan++;
      if (at?.[i]) off += Math.abs(times * w[i]!);
      s += times === 1 ? v[i]! * w[i]! : times * v[i]! * w[i]!; meas += times * w[i]!;
    }
  }
  // over places where a field is not solved there is no integral and no mean: said, never the sum of the rest
  if (un) {
    const all = off >= (1 - 1e-9) * Math.abs(meas), pct = (100 * off) / Math.abs(meas);
    throw new Error(`${expr}: the region is ${all ? 'outside' : `partly (${pct < 0.1 ? 'less than 0.1' : pct >= 99.5 ? 'more than 99' : pct.toPrecision(2)} %) outside`} the domains with values: ${notDefinedText(c.partial)}. Choose a region inside them`);
  }
  const md = mPow(rdim + (rev ? 1 : 0)), d = dimMul(c.dim, md);
  const rule = region.kind === 'line' ? 'gauss3_per_element_piece' : region.kind === 'plane' ? `gauss_on_cut_elements${region.curved ? '_curved_cells_divided' : ''}` : `quad_degree_${o.degree ?? (mesh.cells.type === 'tri6' || mesh.cells.type === 'tet10' ? 5 : 3)}`;
  return {
    c,
    r: {
      ...FRESH, value: s, unit: formatUnit(d), dim: d, method: `${rule}${rev ? '_2pi_r' : ''}${region.kind === 'space' ? '_over_copies' : ''}${c.elementValued ? '_element_values' : ''}`,
      n: n - out, continuous: c.continuous, measure: { ...FRESH, value: meas, unit: formatUnit(md) }, ...(out ? { nOutside: out } : {}), ...(nan ? { nNaN: nan } : {}),
      ...(region.kind === 'line' ? { coverage: { ...FRESH, covered: region.covered, length: region.length } } : {}),
    },
  };
}

/** Average = integral / measure (same weights). */
export function evalAverage(sol: Solution, expr: string, region: Region, o: EvalOptions = {}): EvalResult {
  const { r, c } = integral(sol, expr, region, o);
  return { ...r, value: r.value / r.measure!.value, unit: c.unit, dim: c.dim, method: `average_${r.method}` };
}

export type ExtremeMethod = 'nodal' | 'lattice' | 'quad' | 'points';

/** Points at which max / min are taken, for a region and method. */
function extremePoints(mesh: Mesh, region: Region, method: ExtremeMethod, o: EvalOptions & { resolution?: number }, sets: readonly Uint8Array[] = []): PointSet {
  if (region.kind === 'space') return extremePoints(mesh, { kind: 'domain' }, method, o, sets);
  if (region.kind === 'plane') { if (method !== 'points') throw new Error(`max / min over a cut plane: method 'points' (not '${method}')`); return region.points; }
  if (method === 'quad') return quadOf(mesh, region, o).points;
  if (region.kind === 'line' || region.kind === 'edge' || region.kind === 'points') {
    if (method !== 'points') throw new Error(`max / min over a ${region.kind} dataset: method 'points' or 'quad' (not '${method}')`);
    return region.points;
  }
  if (method === 'points') throw new Error(`method 'points' needs a cut line, edge or cut points dataset`);
  const type = mesh.cells.type, k = NPC[type], dim = mesh.dim, X = mesh.nodes, C = mesh.cells.conn;
  if (region.kind === 'domain') {
    const mask = cellsOfDomains(mesh, region.ids);
    let ref0: readonly number[];
    let np: number;
    if (method === 'lattice') {
      if (type !== 'tri3' && type !== 'tri6') throw new Error(`method 'lattice' is for triangle meshes (have ${type})`);
      const pat = refinePattern(o.resolution ?? 3);
      const r: number[] = [];
      for (let i = 0; i < pat.np; i++) r.push(pat.L[3 * i + 1]!, pat.L[3 * i + 2]!);
      ref0 = r; np = pat.np;
    } else {
      const nr = NODE_REF[type];
      if (!nr) throw new Error(`method 'nodal' not available for ${type}`);
      ref0 = nr; np = k;
    }
    const rd = ref0.length / np;
    let nc = 0; for (const m of mask) nc += m;
    const n = nc * np, x = new Float64Array(dim * n), cell = new Int32Array(n), ref = new Float64Array(3 * n);
    const xp = new Float64Array(dim);
    let i = 0;
    for (let c = 0; c < mask.length; c++) {
      if (!mask[c]) continue;
      for (let a = 0; a < np; a++, i++) {
        cell[i] = c;
        for (let s = 0; s < rd; s++) ref[3 * i + s] = ref0[rd * a + s]!;
        if (method === 'nodal') for (let q = 0; q < dim; q++) x[dim * i + q] = X[dim * C[k * c + a]! + q]!;
        else { mapToPhysical(mesh, c, ref.subarray(3 * i, 3 * i + 3), xp); for (let q = 0; q < dim; q++) x[dim * i + q] = xp[q]!; }
      }
    }
    return { mesh, n, x, cell, ref };
  }
  // boundary: facet nodes in the adjacent cell
  if (method !== 'nodal') throw new Error(`max / min over a boundary: method 'nodal' or 'quad' (not '${method}')`);
  const all = facetsOfBoundaries(mesh, region.ids), side = facetSides(mesh, all, sets), fs = all.filter((_, i) => side[i]! >= 0), cs = side.filter((c) => c >= 0), kf = NPC[mesh.facets.type], L = locatorFor(mesh);
  const n = fs.length * kf, x = new Float64Array(dim * n), cell = new Int32Array(n).fill(-1), ref = new Float64Array(3 * n), facets = new Int32Array(2 * n).fill(-1);
  const p = new Float64Array(dim), r = new Float64Array(3);
  let i = 0;
  for (const [j, f] of fs.entries()) {
    const c = cs[j]!;
    for (let a = 0; a < kf; a++, i++) {
      const nd = mesh.facets.conn[kf * f + a]!; facets[2 * i] = f;
      for (let q = 0; q < dim; q++) { p[q] = X[dim * nd + q]!; x[dim * i + q] = p[q]!; }
      if (L.inCell(c, p, r, 1e-7)) { cell[i] = c; ref.set(r, 3 * i); }
    }
  }
  return { mesh, n, x, cell, ref, facets };
}

/** Points of solved cells: over domains the value that a neighbour has on the shared border does not count. */
function ownPoints(ps: PointSet, sets: readonly Uint8Array[]): PointSet {
  const dim = ps.mesh.dim, keep: number[] = [];
  for (let i = 0; i < ps.n; i++) if (ps.cell[i]! < 0 || sets.every((on) => on[ps.cell[i]!])) keep.push(i);
  const n = keep.length, out: PointSet = { ...FRESH, mesh: ps.mesh, n, x: new Float64Array(dim * n), cell: new Int32Array(n), ref: new Float64Array(3 * n) };
  keep.forEach((i, j) => { out.cell[j] = ps.cell[i]!; for (let d = 0; d < dim; d++) out.x[dim * j + d] = ps.x[dim * i + d]!; for (let d = 0; d < 3; d++) out.ref[3 * j + d] = ps.ref[3 * i + d]!; });
  return out;
}

function extreme(sol: Solution, expr: string, region: Region, o: EvalOptions & { method?: ExtremeMethod; resolution?: number }, max: boolean): EvalResult {
  const mesh = regionMesh(sol, region, o);
  const method: ExtremeMethod = o.method ?? (region.kind === 'domain' || region.kind === 'boundary' || region.kind === 'space' ? 'nodal' : 'points'), sp = spaceOf(region);
  const c = compileFieldExpr(sol, expr, { ...o, mesh, space: sp });
  const sets = c.partial.map((x) => x.cells);
  let ps = extremePoints(mesh, region, method, o, sets);
  if (sets.length && (region.kind === 'domain' || region.kind === 'boundary' || region.kind === 'space')) {
    if (region.kind !== 'boundary') ps = ownPoints(ps, sets);
    if (!ps.n) throw new Error(`${expr}: no point of the region has a value: ${notDefinedText(c.partial)}. Choose a region inside these domains`);
  }
  // a body: the same points in every copy, and at the angles of its layers where the value changes around the axis
  const poses: PointSet[] = [];
  let angles = 0;
  if (region.kind === 'space') {
    const { space } = region, rv = space.revolve, phis = !rv ? [0] : c.same ? [rv.start] : Array.from({ length: (angles = Math.max(8, rv.layers)) + 1 }, (_, k) => rv.start + (rv.sweep * k) / angles);
    const nO = c.same || !rv ? 1 : space.outer.length, nI = c.same ? 1 : space.inner.length;
    for (let a = 0; a < nO; a++) for (let i = 0; i < nI; i++) for (const phi of phis) poses.push(imageOf(space, ps, a, i, phi));
  } else poses.push(ps);
  let best = max ? -Infinity : Infinity, arg = -1, out = 0, nan = 0, n = 0, from: PointSet = ps;
  for (const p of poses) {
    const v = c.evaluate(p);
    n += p.n;
    for (let i = 0; i < p.n; i++) {
      if (p.cell[i]! < 0) { out++; continue; }
      if (Number.isNaN(v[i]!)) { nan++; continue; }
      if (max ? v[i]! > best : v[i]! < best) { best = v[i]!; arg = i; from = p; }
    }
  }
  if (arg < 0 && nan && c.unsolvedAt(poses[0]!)) throw new Error(`${expr}: no point of the region has a value: ${notDefinedText(c.partial)}. Choose a region inside these domains`);
  const dim = sp?.dim ?? mesh.dim, X = from.map?.X ?? from.x;
  return {
    ...FRESH, value: arg >= 0 ? best : NaN, unit: c.unit, dim: c.dim, method: `${method === 'lattice' ? `lattice_r${o.resolution ?? 3}` : method}${angles ? `_at_${angles}_angles` : ''}`, n: n - out - nan, continuous: c.continuous,
    ...(arg >= 0 ? { at: Array.from(X.subarray(dim * arg, dim * arg + dim)) } : {}), ...(out ? { nOutside: out } : {}), ...(nan ? { nNaN: nan } : {}),
  };
}

export function evalMax(sol: Solution, expr: string, region: Region, o: EvalOptions & { method?: ExtremeMethod; resolution?: number } = {}): EvalResult { return extreme(sol, expr, region, o, true); }
export function evalMin(sol: Solution, expr: string, region: Region, o: EvalOptions & { method?: ExtremeMethod; resolution?: number } = {}): EvalResult { return extreme(sol, expr, region, o, false); }

/** Values of an expression at the points of a dataset (cut points, cut line, edge: its `points`), a point set, or
 *  coordinates. NaN outside the mesh. */
export function evalPoint(sol: Solution, expr: string, at: CutPointsDataset | LineDataset | EdgeDataset | PointSet | ArrayLike<number> | readonly (readonly number[])[], o: EvalOptions & { snap?: number } = {}): { values: Float64Array; unit: string; dim: number[]; continuous: boolean; outside: number[]; /** why points inside the mesh have no value ('' = none) */ notDefined: string; undefinedAt: number[]; /** the values are the real part of a complex result (`real`) */ complex: boolean } {
  const mesh = meshOf(sol, o.mesh);
  const isDataset = (x: unknown): x is CutPointsDataset | LineDataset | EdgeDataset => !!x && typeof x === 'object' && 'kind' in x && 'points' in x && isPointSet((x as { points: unknown }).points);
  const ps = isPointSet(at) ? at : isDataset(at) ? at.points : locatePoints(mesh, at as ArrayLike<number>, o.snap ? { snap: o.snap } : {});
  if (ps.mesh.hash !== sol.meshHash) throw new Error('point evaluation: the points are located on another mesh than the solution');
  const c = compileFieldExpr(sol, expr, { ...o, mesh, space: ps.map?.space ?? null });
  const values = c.evaluate(ps), un = c.unsolvedAt(ps), outside: number[] = [], undefinedAt: number[] = [];
  for (let i = 0; i < ps.n; i++) if (ps.cell[i]! < 0) outside.push(i); else if (un?.[i]) undefinedAt.push(i);
  return { values, unit: c.unit, dim: c.dim, continuous: c.continuous, outside, notDefined: undefinedAt.length ? notDefinedText(c.partial) : '', undefinedAt, complex: c.complex };
}

/** Scalars named `<name>_<step>`: one per frequency, or per direction of the incident wave. The unit 1 marks the terminals of a capacitance matrix, whose scalars carry their own numbers. */
export const scalarPerStep = (sol: Solution): boolean => (sol.steps?.values.length ?? 0) > 1 && (sol.steps!.kind === 'freq' || (sol.steps!.kind === 'param' && sol.steps!.unit !== '1'));

/**
 * Global evaluation: an expression of params, `pi` and solution scalars (`<physicsId>.<scalar>` or `<scalar>`) only;
 * a field, coordinate or d() reference is an error. `sol` may be null (params only). `step` (DevLog-061 R1): on a
 * frequency study with several frequencies or directions of the incident wave, whose scalars are named `<name>_<step>` (wave2d), a name resolves to its
 * `<name>_<step>` form first, then to the bare name.
 */
export function evalGlobal(sol: Solution | null, expr: string, o: Pick<ExprOptions, 'params' | 'physicsId'> & { step?: number } = {}): { value: number; unit: string; dim: number[] } {
  const scalars = sol?.scalars ?? {};
  const pv = (name: string) => paramLookup(o.params, name);
  const stepped = o.step !== undefined && !!sol && scalarPerStep(sol);
  const both = wantsBoth(expr);
  const c = compileExpression(expr, {
    resolve: (name: string, part = false) => {
      // the partner that holds the imaginary part of a plain name counts inside real(), imag(), abs(), arg() and conj()
      const im = (k: string, factor: number) => { const q = part || both ? scalarPartner(scalars, k) : null; return q === null ? {} : { im: q * factor }; };
      const segs = name.split('.');
      for (const k of [name, ...(segs.length > 1 && (!o.physicsId || segs[0] === o.physicsId) ? [segs.slice(1).join('.')] : [])]) {
        const ks = stepped ? `${k}_${o.step}` : null;
        if (ks && Object.hasOwn(scalars, ks)) { const s = scalars[ks]!, u = parseUnit(s.unit || '1'); return { ...FRESH, kind: 'const', re: s.value * u.factor, ...im(ks, u.factor), dim: u.dim, global: true }; }
        if (Object.hasOwn(scalars, k)) { const s = scalars[k]!, u = parseUnit(s.unit || '1'); return { ...FRESH, kind: 'const', re: s.value * u.factor, ...im(k, u.factor), dim: u.dim, global: true }; }
      }
      const p = pv(name);
      // a value stored in two parts; a parameter of that bare name keeps it
      if (!p) for (const k of [name, ...(segs.length > 1 && (!o.physicsId || segs[0] === o.physicsId) ? [segs.slice(1).join('.')] : [])]) {
        const q = scalarPair(scalars, k, stepped ? o.step : undefined);
        if (q) { const u = parseUnit(q.re.unit || '1'); return { ...FRESH, kind: 'const', re: q.re.value * u.factor, im: q.im.value * u.factor, dim: u.dim, global: true }; }
      }
      return p ? { ...FRESH, kind: 'const', re: p.si, dim: p.dim, global: true } : null;
    },
    describe: () => ` (global evaluations take params and solution scalars: ${Object.keys(scalars).join(', ') || 'none'})`,
  });
  if (!c.constant) throw new Error(`global expression "${expr}" is not constant`);
  if (c.complex || c.constant.im !== 0) throw new Error(refused(expr));
  return { value: c.constant.re, unit: c.unit, dim: c.dim };
}

