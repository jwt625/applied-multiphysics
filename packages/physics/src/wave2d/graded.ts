// SPDX-License-Identifier: GPL-3.0-or-later
// Media that follow a formula of the position in the driven 2D wave solver: setting `graded` of emw-2d (n) and of
// acoustics (rho, c). The formulas are evaluated at the integration points, not once per cell, so that the medium is as
// smooth as the formula. Also here: what the other solvers of the same physics types say when they meet the settings
// that only the driven 2D solver reads.

import type { Mesh, RunContext, Spec } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { bcsOf, physicsNode } from '../common/ctx.ts';
import { compileField, evalField, type FieldValue } from '../common/field.ts';
import { NPC, nCells, selectEntities } from '../common/mesh.ts';
import type { Kind, Media } from './media.ts';

interface Entry { select: string[]; n?: unknown; rho?: unknown; c?: unknown }
export const gradedOf = (spec: Spec, physicsId: string): Entry[] => ((physicsNode(spec, physicsId).settings as { graded?: Entry[] } | undefined)?.graded ?? []);

/** Values at a point; n, or rho and c. */
export interface GradedPoint { n: number; rho: number; c: number }
export interface Graded { cell: Uint8Array; at(cell: number, x: number, y: number): GradedPoint }

const LABEL = { n: 'refractive index n', rho: 'density rho', c: 'speed of sound c' } as const;

/** The formulas of the model on this mesh; null when it has none. Writes the values at the cell centres into `md`. */
export function graded(ctx: RunContext, kind: Kind, md: Media): Graded | null {
  const list = gradedOf(ctx.spec, ctx.physicsId);
  if (!list.length) return null;
  const { mesh } = ctx, nc = nCells(mesh), cell = new Uint8Array(nc), props = kind === 'emw' ? (['n'] as const) : (['rho', 'c'] as const);
  const laws = list.map((e, i) => Object.fromEntries(props.filter((p) => e[p] !== undefined).map((p) => [p, compileField(ctx.spec, e[p], '2d', `${ctx.physicsId}: graded[${i}].${p}`, 'space')])) as Partial<Record<'n' | 'rho' | 'c', FieldValue>>);
  const owner = new Int32Array(mesh.entities.domains.length).fill(-1);
  list.forEach((e, i) => { for (const d of selectEntities(mesh.entities, 'domains', e.select)) {
    if (owner[d]! >= 0) throw new Error(`${ctx.physicsId}: domain '${mesh.entities.domains[d]!.id}' stands in two entries of graded`);
    owner[d] = i;
  } });
  const own = new Int32Array(nc).fill(-1), X = [0, 0];
  for (let c = 0; c < nc; c++) if (md.mask[c] && owner[mesh.cells.domain[c]!]! >= 0) { own[c] = owner[mesh.cells.domain[c]!]!; cell[c] = 1; }
  const read = (c: number, p: 'n' | 'rho' | 'c', given: number): number => {
    const law = laws[own[c]!]![p];
    if (law === undefined) return given;
    const v = evalField(law, X);
    if (!(v > 0 && Number.isFinite(v))) throw new Error(`${ctx.physicsId}: the ${LABEL[p]} from its formula is ${v} at (${X[0]!.toPrecision(4)}, ${X[1]!.toPrecision(4)}) m in '${mesh.entities.domains[mesh.cells.domain[c]!]!.id}'; it must be a positive number everywhere in the domain`);
    return v;
  };
  // a property without a formula keeps the value of the material
  const rho0 = Float64Array.from(md.rho), c0 = Float64Array.from(md.c), out: GradedPoint = { ...FRESH, n: NaN, rho: NaN, c: NaN };
  const at = (c: number, x: number, y: number): GradedPoint => {
    X[0] = x; X[1] = y;
    if (kind === 'emw') out.n = read(c, 'n', NaN); else { out.rho = read(c, 'rho', rho0[c]!); out.c = read(c, 'c', c0[c]!); }
    return out;
  };
  const k = NPC[mesh.cells.type];
  for (let c = 0; c < nc; c++) {
    if (!cell[c]) continue;
    const [x, y] = centre(mesh, k, c), v = at(c, x, y);
    if (kind === 'emw') { md.epsRe[c] = v.n * v.n; md.epsIm[c] = 0; } else { md.rho[c] = v.rho; md.c[c] = v.c; }
  }
  return { cell, at };
}

export function centre(mesh: Mesh, k: number, c: number): [number, number] {
  let x = 0, y = 0;
  for (let a = 0; a < 3; a++) { const n = mesh.cells.conn[k * c + a]!; x += mesh.nodes[2 * n]! / 3; y += mesh.nodes[2 * n + 1]! / 3; }
  return [x, y];
}

/** Settings that only the driven 2D wave solver reads; the other solvers of these physics types refuse them. */
export function drivenOnly(spec: Spec, physicsId: string): string[] {
  const out: string[] = [], where = 'is solved for waves driven at a frequency in a plane model, without a solid beside them';
  if (gradedOf(spec, physicsId).length) out.push(`${physicsId}: a medium that follows a formula (graded) ${where}`);
  for (const b of bcsOf(spec, physicsId)) {
    const s = (b.settings ?? {}) as { center?: unknown; incoming?: unknown };
    if (b.type === 'pml' && s.center !== undefined) out.push(`pml '${b.id}': a ring around a center ${where}; leave center out for layers on the sides of a box`);
    if (b.type === 'scattering' && s.incoming !== undefined) out.push(`scattering '${b.id}': an incoming beam ${where}`);
  }
  return out;
}
