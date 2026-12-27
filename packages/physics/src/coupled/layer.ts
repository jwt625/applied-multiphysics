// SPDX-License-Identifier: GPL-3.0-or-later
// Absorbing layer (PML) for solids and piezoelectric solids driven at one frequency (lane transducer-cells, 2026-12-27).
// Cartesian slabs and corners outside the box of the other cells. Along each axis the coordinate is stretched by
// s(d) = 1 - i f_max (d / L)^order, d = depth in the layer, L = its thickness: every derivative is divided by s and the
// volume multiplied by the product of the s. The weak forms of motion and charge keep their shape and their complex
// symmetry, with the full tensors C, e and eps. f_max = -(order + 1) ln(R0) / (2 k L) with k = omega / c, c = the
// largest longitudinal speed along an axis in the layer: this wave comes back from the rigid or free end of the layer
// with the amplitude R0 at normal incidence; slower waves are absorbed more. The strength follows the frequency, so
// every frequency has the same R0. Waves whose phase and energy run in opposite directions grow in such a layer
// (some plate modes and crystal cuts); the power into the layer is then negative.

import { FRESH } from '@amp/spec/fresh';
import type { Mesh, Spec } from '@amp/spec/types';
import { bcsOf, q } from '../common/ctx.ts';
import { NPC, nCells, selectEntities } from '../common/mesh.ts';
import { cellOrder } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, physPoint, shapeTable } from '../common/lagrange.ts';
import { scatterPair } from './assemble.ts';
import { ElementTurn, type PiezoProblem, type PiezoSystem } from './piezo.ts';

export interface AbsorbingLayers {
  /** names of the conditions, and the one of each cell (-1: not in a layer) */
  ids: string[]; of: Int32Array;
  R0: number; order: number;
}
export const LAYER_R0 = 1e-6, LAYER_ORDER = 2;

/** Absorbing layers of a solid: its conditions of type pml. */
export function layersOf(spec: Spec, physicsId: string, m: Mesh): AbsorbingLayers | undefined {
  const list = bcsOf(spec, physicsId).filter((b) => b.type === 'pml');
  if (!list.length) return undefined;
  const of = new Int32Array(nCells(m)).fill(-1), at = new Int32Array(m.entities.domains.length).fill(-1);
  const all = list.map((b, i) => {
    for (const d of selectEntities(m.entities, 'domains', b.select)) { if (at[d]! >= 0) throw new Error(`absorbing layer: the domain ${m.entities.domains[d]!.id} is in '${list[at[d]!]!.id}' and in '${b.id}'`); at[d] = i; }
    const s = (b.settings ?? {}) as { R0?: unknown; order?: number };
    return { ...FRESH, R0: s.R0 !== undefined ? q(spec, s.R0, `${b.id}.R0`) : LAYER_R0, order: s.order ?? LAYER_ORDER };
  });
  if (all.some((x) => x.R0 !== all[0]!.R0 || x.order !== all[0]!.order)) throw new Error('absorbing layers of one solid need the same R0 and order: they share their corners');
  for (let e = 0; e < of.length; e++) of[e] = at[m.cells.domain[e]!]!;
  return { ids: list.map((b) => b.id), of, ...all[0]! };
}

/** Matrices of the cells of one condition: K - omega^2 M is their share of the system; M0 = mass without stretching. */
export interface LayerPart { Kr: Float64Array; Ki: Float64Array; Mr: Float64Array; Mi: Float64Array; M0: Float64Array }

interface Box { lo: number[]; hi: number[] }
const boxOf = (m: Mesh, cells: (c: number) => boolean): Box => {
  const dim = m.dim, k = NPC[m.cells.type], lo = new Array<number>(dim).fill(Infinity), hi = new Array<number>(dim).fill(-Infinity), nc = nCells(m);
  for (let c = 0; c < nc; c++) if (cells(c)) for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) { const x = m.nodes[dim * m.cells.conn[k * c + a]! + d]!; if (x < lo[d]!) lo[d] = x; if (x > hi[d]!) hi[d] = x; }
  return { lo, hi };
};

export interface LayerFrame { inner: Box; outer: Box; /** reference speed (m/s) */ c: number }
/** Boxes and reference speed; an error when the layer is not made of slabs around the other cells. */
export function layerFrame(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats' | 'periodic'>, L: AbsorbingLayers, lattice: readonly number[][] = []): LayerFrame {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), active = (c: number): boolean => !!p.solid[c] || !!p.dielectric[c];
  const inner = boxOf(m, (c) => active(c) && L.of[c]! < 0), outer = boxOf(m, active);
  if (!(inner.lo[0]! <= inner.hi[0]!)) throw new Error('absorbing layer: it covers the whole solid; it must surround an inner region');
  const tol = 1e-9 * Math.max(...outer.hi.map((v, d) => v - outer.lo[d]!));
  let c2 = 0;
  for (let c = 0; c < nc; c++) {
    if (!active(c) || L.of[c]! < 0) continue;
    if (p.solid[c]) { const mt = p.mats[p.matOf[c]!]!; for (let d = 0; d < dim; d++) c2 = Math.max(c2, mt.C![d]![d]! / mt.rho); }
    let inside = true;
    for (let d = 0; d < dim && inside; d++) { let s = 0; for (let a = 0; a <= dim; a++) s += m.nodes[dim * m.cells.conn[k * c + a]! + d]! / (dim + 1); inside = s > inner.lo[d]! + tol && s < inner.hi[d]! - tol; }
    if (inside) throw new Error(`absorbing layer '${L.ids[L.of[c]!]}': the domain ${m.entities.domains[m.cells.domain[c]!]?.id ?? c} lies beside or between the other domains; the layer must consist of slabs and corners outside the box around them`);
  }
  if (!(c2 > 0)) throw new Error('absorbing layer: it holds no solid');
  for (const a of lattice) for (let d = 0; d < dim; d++) if (Math.abs(a[d]!) > tol && (inner.lo[d]! - outer.lo[d]! > tol || outer.hi[d]! - inner.hi[d]! > tol)) throw new Error('absorbing layer: it lies on a periodic side of the cell; a wave that leaves there comes back on the other side. Remove the layer or the periodic condition');
  return { ...FRESH, inner, outer, c: Math.sqrt(c2) };
}

/** Matrices of every layer condition at the angular frequency w, on the pattern of the system. */
export function assembleLayers(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, sys: Pick<PiezoSystem, 'map' | 'pat' | 'turn'>, L: AbsorbingLayers, frame: LayerFrame, w: number): LayerPart[] {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nComp = dim + 1, { inner, outer } = frame;
  const row = dim === 3 ? [[0, 5, 4], [5, 1, 3], [4, 3, 2]] : [[0, 2], [2, 1]], vi = dim === 3 ? [0, 1, 2, 3, 4, 5] : [0, 1, 5], nv = vi.length, nr = nv + dim;
  const ndU = k * dim, nd = ndU + k, r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const out = L.ids.map((): LayerPart => ({ ...FRESH, Kr: new Float64Array(sys.pat.nnz), Ki: new Float64Array(sys.pat.nnz), Mr: new Float64Array(sys.pat.nnz), Mi: new Float64Array(sys.pat.nnz), M0: new Float64Array(sys.pat.nnz) }));
  // law of the generalised strain (strain, gradient of V): [[C (1 + i eta), e^T], [e, -eps (1 - i tanD)]]
  const laws = new Map<string, { re: Float64Array; im: Float64Array }>();
  const lawOf = (e: number): { re: Float64Array; im: Float64Array } => {
    const S = !!p.solid[e], D = !!p.dielectric[e], key = `${p.matOf[e]},${S},${D}`;
    let l = laws.get(key);
    if (l) return l;
    const mt = p.mats[p.matOf[e]!]!, re = new Float64Array(nr * nr), im = new Float64Array(nr * nr);
    if (S) for (let i = 0; i < nv; i++) for (let j = 0; j < nv; j++) { const v = mt.C![vi[i]!]![vi[j]!]!; re[nr * i + j] = v; im[nr * i + j] = (mt.eta ?? 0) * v; }
    if (D) for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) { const v = mt.eps![i]![j]!; re[nr * (nv + i) + nv + j] = -v; im[nr * (nv + i) + nv + j] = (mt.tanD ?? 0) * v; }
    if (S && D && mt.e) for (let i = 0; i < dim; i++) for (let j = 0; j < nv; j++) { const v = mt.e[i]![vi[j]!]!; re[nr * (nv + i) + j] = v; re[nr * j + nv + i] = v; }
    laws.set(key, (l = { re, im }));
    return l;
  };
  const top = (-(L.order + 1) * Math.log(L.R0) * frame.c) / (2 * w);
  const f = (d: number, x: number): number => {
    const a = inner.lo[d]! - x, b = x - inner.hi[d]!, depth = Math.max(a, b);
    if (!(depth > 0)) return 0;
    const len = a > b ? inner.lo[d]! - outer.lo[d]! : outer.hi[d]! - inner.hi[d]!;
    return len > 0 ? (top / len) * Math.min(1, depth / len) ** L.order : 0;
  };
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), Hr = new Float64Array(k * dim), Hi = new Float64Array(k * dim);
  // sparse columns of the generalised strain: dim entries for every unknown
  const at = new Int32Array(nd * dim), Br = new Float64Array(nd * dim), Bi = new Float64Array(nd * dim), Lr = new Float64Array(nr * nd), Li = new Float64Array(nr * nd);
  const Ar = new Float64Array(nd * nd), Ai = new Float64Array(nd * nd), Nr = new Float64Array(nd * nd), Ni = new Float64Array(nd * nd), N0 = new Float64Array(nd * nd), dofs = new Int32Array(nd);
  for (let a = 0; a < k; a++) for (let i = 0; i < dim; i++) { for (let d = 0; d < dim; d++) at[dim * (dim * a + d) + i] = row[d]![i]!; at[dim * (ndU + a) + i] = nv + i; }
  const spin = sys.turn ? new ElementTurn(nd) : null;
  for (let e = 0; e < nc; e++) {
    const S = !!p.solid[e], D = !!p.dielectric[e];
    if (L.of[e]! < 0 || (!S && !D)) continue;
    const o = out[L.of[e]!]!, law = lawOf(e), rho = S ? p.mats[p.matOf[e]!]!.rho : 0;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    Ar.fill(0); Ai.fill(0); Nr.fill(0); Ni.fill(0); N0.fill(0);
    for (let q = 0; q < r.n; q++) {
      const w0 = physGrad(t, q, X, dim, G) * r.wts[q]!;
      physPoint(t, q, X, dim, P);
      let wr = w0, wi = 0;
      for (let d = 0; d < dim; d++) {
        const g = f(d, P[d]!), z = 1 + g * g;   // 1 / (1 - i g) = (1 + i g) / (1 + g^2)
        for (let a = 0; a < k; a++) { Hr[dim * a + d] = G[dim * a + d]! / z; Hi[dim * a + d] = (g * G[dim * a + d]!) / z; }
        const u = wr + g * wi; wi -= g * wr; wr = u;
      }
      for (let a = 0; a < k; a++) for (let i = 0; i < dim; i++) {
        const x = Hr[dim * a + i]!, y = Hi[dim * a + i]!;
        for (let d = 0; d < dim; d++) { const l = dim * (dim * a + d) + i; Br[l] = x; Bi[l] = y; }
        const l = dim * (ndU + a) + i; Br[l] = x; Bi[l] = y;
      }
      const from = S ? 0 : ndU, to = D ? nd : ndU;
      for (let b = from; b < to; b++) for (let i = 0; i < nr; i++) {
        let x = 0, y = 0;
        for (let j = 0; j < dim; j++) { const l = dim * b + j, c = nr * i + at[l]!, u = law.re[c]!, v = law.im[c]!; x += u * Br[l]! - v * Bi[l]!; y += u * Bi[l]! + v * Br[l]!; }
        Lr[i * nd + b] = wr * x - wi * y; Li[i * nd + b] = wr * y + wi * x;
      }
      for (let a = from; a < to; a++) for (let b = a; b < to; b++) {
        let x = 0, y = 0;
        for (let j = 0; j < dim; j++) { const l = dim * a + j, c = at[l]! * nd + b; x += Br[l]! * Lr[c]! - Bi[l]! * Li[c]!; y += Br[l]! * Li[c]! + Bi[l]! * Lr[c]!; }
        Ar[a * nd + b]! += x; Ai[a * nd + b]! += y;
      }
      if (S) for (let a = 0; a < k; a++) for (let b = a; b < k; b++) { const v = rho * t.N[q * k + a]! * t.N[q * k + b]!; for (let d = 0; d < dim; d++) { const i = (dim * a + d) * nd + dim * b + d; Nr[i]! += v * wr; Ni[i]! += v * wi; N0[i]! += v * w0; } }
    }
    for (const A of [Ar, Ai, Nr, Ni, N0]) for (let a = 0; a < nd; a++) for (let b = 0; b < a; b++) A[a * nd + b] = A[b * nd + a]!;
    for (let a = 0; a < k; a++) { const v = m.cells.conn[k * e + a]!; for (let d = 0; d < dim; d++) dofs[dim * a + d] = S ? sys.map[nComp * v + d]! : -1; dofs[ndU + a] = D ? sys.map[nComp * v + dim]! : -1; }
    if (spin?.read(sys.turn!, m.cells.conn, k, e, dim)) {
      const A = spin.apply(Ar, Ai); scatterPair(sys.pat, o.Kr, o.Ki, dofs, A.re, A.im, nd);
      const B = spin.apply(Nr, Ni); scatterPair(sys.pat, o.Mr, o.Mi, dofs, B.re, B.im, nd);
    } else { scatterPair(sys.pat, o.Kr, o.Ki, dofs, Ar, Ai, nd); scatterPair(sys.pat, o.Mr, o.Mi, dofs, Nr, Ni, nd); }
    scatterPair(sys.pat, o.M0, null, dofs, N0, null, nd);
  }
  return out;
}
