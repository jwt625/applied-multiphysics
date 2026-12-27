// SPDX-License-Identifier: GPL-3.0-or-later
// A field of a 3D solution on a plane cross-section, e.g. the temperature of a 3D heater model on the 2D mesh of a
// mode solve (DevLog-075). Values come from the element functions of the 3D mesh, so nothing is lost where the field is
// a polynomial of the element's own order. Point (x, y) of the section lies at origin + x u + y v.

import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { interpolate, locatePoints } from './points.ts';
import { fieldOf, meshOf } from './store.ts';

export interface SectionPlane {
  /** 3D point (m) of the section's point (0, 0) */
  origin: readonly number[];
  /** 3D directions of the section's x and y axis: unit vectors at right angles */
  u: readonly number[]; v: readonly number[];
}
export interface SectionOptions {
  mesh?: Mesh; step?: number; physics?: string;
  /** reference-coordinate tolerance for points just outside curved walls (as `sample`) */
  snap?: number;
  /** value for section points outside the 3D model, one number for every component. Without it such points are an error */
  outside?: number;
}

/** 3D coordinates (3 per point) of section points (2 per point). */
export function sectionPoints(plane: SectionPlane, points: ArrayLike<number>): Float64Array {
  const { origin: o, u, v } = plane, dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  if ([o, u, v].some((a) => a.length !== 3 || a.some((x) => !Number.isFinite(x)))) throw new Error('section: origin, u and v need three numbers each');
  if (Math.abs(dot(u, u) - 1) > 1e-9 || Math.abs(dot(v, v) - 1) > 1e-9 || Math.abs(dot(u, v)) > 1e-9) throw new Error('section: u and v must be unit vectors at right angles, otherwise lengths on the section are not true lengths');
  if (points.length % 2) throw new Error(`section: ${points.length} coordinates is not a multiple of 2`);
  const n = points.length / 2, out = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) out[3 * i + d] = o[d]! + points[2 * i]! * u[d]! + points[2 * i + 1]! * v[d]!;
  return out;
}

/** The field at every node of a 2D mesh, as a field of that mesh: add it to the 2D solution (`fields`) to use it in
 *  expressions and integrals there. Vector fields keep their 3D components. */
export function fieldOnSection(sol: Solution, name: string, plane: SectionPlane, section: Mesh, o: SectionOptions = {}): FieldData {
  const mesh = meshOf(sol, o.mesh);
  if (mesh.dim !== 3) throw new Error('section: the solution to read is not 3D');
  if (section.dim !== 2 || section.axisym) throw new Error('section: the mesh of the section must be planar 2D');
  const f = fieldOf(sol, name, o.step, o.physics), ps = locatePoints(mesh, sectionPoints(plane, section.nodes), o.snap ? { snap: o.snap } : {});
  const { values: data } = interpolate(f, ps), lost: number[] = [];
  for (let i = 0; i < ps.n; i++) if (ps.cell[i]! < 0) lost.push(i);
  if (lost.length) {
    const at = Array.from(ps.x.subarray(3 * lost[0]!, 3 * lost[0]! + 3), (x) => (x * 1e6).toPrecision(5)).join(', ');
    if (o.outside === undefined) throw new Error(`section: ${lost.length} of ${ps.n} nodes lie outside the 3D model, the first at (${at}) um. Move or shrink the section, or give the value that holds there ('outside')`);
    for (const i of lost) for (let j = 0; j < f.components; j++) data[f.components * i + j] = o.outside;
  }
  const bad = data.findIndex((x) => !Number.isFinite(x));
  if (bad >= 0) throw new Error(`section: '${name}' has no value at node ${Math.floor(bad / f.components)} of the section (the physics is not solved in that part of the 3D model)`);
  return { name: f.name, unit: f.unit, space: section.cells.type === 'tri6' ? 'H1P2' : 'H1P1', components: f.components, data, ...(o.physics ?? f.physics ? { physics: (o.physics ?? f.physics)! } : {}) } as FieldData;
}
