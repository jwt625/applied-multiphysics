// SPDX-License-Identifier: GPL-3.0-or-later
// Absorbing solid by a damped density (condition damped-density, lane wave8-a, 2026-12-28): density rho (1 - i s(x)) in
// the inertia alone, s >= 0. With the time factor exp(+i omega t) the inertia -omega^2 rho (1 - i s) u holds the drag
// + i omega (omega rho s) u, which takes energy out of every wave, whatever the directions of its phase and its energy.
// No reference frequency, linear in omega^2, domains of any shape. Unlike the stretched coordinate of layer.ts it
// sends a part of the wave back, the less the more gently s grows from 0 (over one wavelength or more).

import { FRESH } from '@amp/spec/fresh';
import type { Mesh, Spec } from '@amp/spec/types';
import { bcsOf } from '../common/ctx.ts';
import { compileField, evalField, spaceOf, type FieldValue } from '../common/field.ts';
import { defaultRule, gatherX, physGrad, physPoint, shapeTable } from '../common/lagrange.ts';
import { NPC, nCells, selectEntities } from '../common/mesh.ts';
import { cellOrder, type Csr } from '../common/scalar.ts';
import { scatterPair } from './assemble.ts';
import { ElementTurn, type PiezoProblem } from './piezo.ts';

export interface DampedDensity { ids: string[]; /** condition of each cell, -1: none */ of: Int32Array; /** s of each condition */ s: FieldValue[] }

/** Conditions of type damped-density of a solid. */
export function dampedOf(spec: Spec, physicsId: string, m: Mesh): DampedDensity | undefined {
  const list = bcsOf(spec, physicsId).filter((b) => b.type === 'damped-density');
  if (!list.length) return undefined;
  const at = new Int32Array(m.entities.domains.length).fill(-1), of = new Int32Array(nCells(m));
  list.forEach((b, i) => { for (const d of selectEntities(m.entities, 'domains', b.select)) { if (at[d]! >= 0) throw new Error(`damped density: the domain ${m.entities.domains[d]!.id} is in '${list[at[d]!]!.id}' and in '${b.id}'`); at[d] = i; } });
  for (let e = 0; e < of.length; e++) of[e] = at[m.cells.domain[e]!]!;
  return { ids: list.map((b) => b.id), of, s: list.map((b) => compileField(spec, (b.settings ?? {}).strength, spaceOf(m), `${b.id}.strength`, 'space')) };
}

/** What the damping adds to the mass matrix. */
export interface DampedPart { re: Float64Array; im: Float64Array }
export function assembleDamped(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'matOf' | 'mats'>, D: DampedDensity, map: Int32Array, pat: Csr, turn: { re: Float64Array; im: Float64Array } | null): DampedPart {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nComp = dim + 1, nd = k * nComp, r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const z = (): Float64Array => new Float64Array(pat.nnz), out: DampedPart = { ...FRESH, re: z(), im: z() }, spin = turn ? new ElementTurn(nd) : null;
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), Me = new Float64Array(nd * nd), none = new Float64Array(nd * nd), dofs = new Int32Array(nd).fill(-1);
  for (let e = 0; e < nc; e++) {
    if (!p.solid[e] || D.of[e]! < 0) continue;
    const s = D.s[D.of[e]!]!, rho = p.mats[p.matOf[e]!]!.rho;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X); Me.fill(0);
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      physPoint(t, q, X, dim, P);
      const f = evalField(s, P);
      if (!(f >= 0)) throw new Error(`damped density '${D.ids[D.of[e]!]}': its strength is ${f} at (${Array.from(P, (x) => x.toPrecision(5)).join(', ')}) m. A strength below 0 would feed the waves; limit it with max(0, ...)`);
      if (f === 0) continue;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const v = rho * t.N[q * k + a]! * t.N[q * k + b]! * w * f; for (let d = 0; d < dim; d++) { Me[(dim * a + d) * nd + dim * b + d]! -= v; } }
    }
    for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) dofs[dim * a + d] = map[nComp * m.cells.conn[k * e + a]! + d]!;
    if (spin?.read(turn!, m.cells.conn, k, e, dim)) { const A = spin.apply(none, Me); scatterPair(pat, out.re, out.im, dofs, A.re, A.im, nd); }
    else scatterPair(pat, out.im, null, dofs, Me, null, nd);
  }
  return out;
}

/** int rho |u|^2 (undamped density) over the cells of absorbing layers, and over the places where a damped density has s > 0. */
export function absorberShare(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'matOf' | 'mats' | 'layers' | 'damped'>, ur: Float64Array, ui: Float64Array): { layers: number; damped: number } {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), r = defaultRule(m.cells.type, 2 * cellOrder(m)), t = shapeTable(m.cells.type, r), X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), out = { layers: 0, damped: 0 };
  for (let e = 0; e < nc; e++) {
    const L = (p.layers?.of[e] ?? -1) >= 0, D = p.damped?.of[e] ?? -1;
    if (!p.solid[e] || (!L && D < 0)) continue;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    let a = 0;
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      if (!L) { physPoint(t, q, X, dim, P); if (!(evalField(p.damped!.s[D]!, P) > 0)) continue; }
      for (let d = 0; d < dim; d++) { let x = 0, y = 0; for (let b = 0; b < k; b++) { const v = dim * m.cells.conn[k * e + b]! + d, N = t.N[q * k + b]!; x += N * ur[v]!; y += N * ui[v]!; } a += w * (x * x + y * y); }
    }
    a *= p.mats[p.matOf[e]!]!.rho;
    if (L) out.layers += a; else out.damped += a;
  }
  return out;
}
