// SPDX-License-Identifier: GPL-3.0-or-later
// Sampling for plots and for the eval harness: values at points, along a line, on a grid; CSV export.

import type { Mesh, Solution } from '@amp/spec/types';
import { evaluateField } from './evaluate.ts';
import { fieldOf, meshOf } from './store.ts';
import { onSolvedSide } from './defined.ts';
import type { SolvedOf } from './solved.ts';
import { interpolate, locatePoints, type DerivedMode, type PointSet } from './points.ts';

export interface SampleOptions {
  mesh?: Mesh; component?: number | 'norm'; step?: number; /** reference-coordinate tolerance for points on curved walls (e.g. 1e-3) */ snap?: number;
  /** physics id of the field in a merged multiphysics solution (C11); `field` may also be written `<physics id>.<name>` */
  physics?: string;
  /** DG0 (per cell) fields: values from the corner recovery of the 2D view (`recoverDG0`, linear on the cell corners,
   * jumps kept at domain interfaces) instead of the cell constant; for plots (cut lines, grids). Other spaces unaffected. */
  smooth?: boolean;
  /** fields with element values (`elementNodal`, e.g. stresses): 'recovered' (default, per-material recovery: the value
   * of the material group of the cell that holds the point), 'element' or 'averaged' (points.ts `DerivedMode`) */
  derived?: DerivedMode;
  /** cells each field is solved in (`solvedCells`): NaN outside them. Without it the solver's fill is read there */
  solved?: SolvedOf;
}

/**
 * L8 hook (CONTRACTS-v0 changelog; DevLog-009 request 4): values of `field` at points ([[x, y(, z)], ...] or flat),
 * one value per point (component `component`, default 0; |v| when component is 'norm'). NaN outside the mesh.
 */
export function sample(sol: Solution, field: string, points: ArrayLike<number> | number[][], o: SampleOptions = {}): Float64Array {
  const mesh = meshOf(sol, o.mesh);
  let name = field, physics = o.physics;
  const dot = field.indexOf('.');
  if (physics === undefined && dot > 0 && sol.fields.some((x) => x.physics === field.slice(0, dot))) { physics = field.slice(0, dot); name = field.slice(dot + 1); }
  const f = fieldOf(sol, name, o.step, physics);
  const flat = Array.isArray(points) && Array.isArray(points[0]) ? Float64Array.from((points as number[][]).flat()) : (points as ArrayLike<number>);
  if (flat.length % mesh.dim) throw new Error(`sample: ${flat.length} coordinates is not a multiple of dim ${mesh.dim}`);
  const on = o.solved?.(f)?.cells ?? null;
  const at = (ps: PointSet) => (on ? onSolvedSide(ps, on) : ps);
  const { values } = o.smooth && f.space === 'DG0'
    ? interpolate(f, at(locatePoints(mesh, flat, o.snap ? { snap: o.snap } : {})), { smooth: true })
    : evaluateField(mesh, f, flat, { ...(o.snap ? { snap: o.snap } : {}), ...(o.derived ? { derived: o.derived } : {}), on });
  const nc = f.components, np = flat.length / mesh.dim, out = new Float64Array(np);
  for (let i = 0; i < np; i++) {
    if (o.component === 'norm') { let s = 0; for (let j = 0; j < nc; j++) s += values[i * nc + j]! ** 2; out[i] = Math.sqrt(s); }
    else out[i] = values[i * nc + ((o.component as number | undefined) ?? 0)]!;
  }
  return out;
}

/** n points from a to b (inclusive) and the arc length s of each. */
export function linePoints(a: number[], b: number[], n: number): { points: Float64Array; s: Float64Array } {
  const dim = a.length, points = new Float64Array(dim * n), s = new Float64Array(n);
  const L = Math.hypot(...a.map((v, d) => b[d]! - v));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    for (let d = 0; d < dim; d++) points[dim * i + d] = a[d]! + t * (b[d]! - a[d]!);
    s[i] = t * L;
  }
  return { points, s };
}

/** Regular 2D grid (nx x ny points over the box), row-major in x; for heat maps. */
export function gridPoints(x: [number, number], y: [number, number], nx: number, ny: number): Float64Array {
  const p = new Float64Array(2 * nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    p[2 * (j * nx + i)] = x[0] + ((x[1] - x[0]) * i) / Math.max(1, nx - 1);
    p[2 * (j * nx + i) + 1] = y[0] + ((y[1] - y[0]) * j) / Math.max(1, ny - 1);
  }
  return p;
}

/** CSV text from named columns (equal length); header carries units as `name [unit]`. NaN is written empty. */
export function toCsv(columns: Array<{ name: string; unit?: string; values: ArrayLike<number> }>): string {
  const n = columns[0]?.values.length ?? 0;
  if (columns.some((c) => c.values.length !== n)) throw new Error('toCsv: columns differ in length');
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [columns.map((c) => esc(c.unit ? `${c.name} [${c.unit}]` : c.name)).join(',')];
  for (let i = 0; i < n; i++) lines.push(columns.map((c) => { const v = c.values[i]!; return Number.isFinite(v) ? String(v) : ''; }).join(','));
  return lines.join('\n') + '\n';
}
