// SPDX-License-Identifier: GPL-3.0-or-later
// Absorbing layer (PML) for solids and piezoelectric solids driven at one frequency (lane transducer-cells, 2026-12-27).
// Cartesian slabs and corners outside the box of the other cells. Along each axis the coordinate is stretched by
// s(d) = 1 - i f_max (d / L)^order, d = depth in the layer, L = its thickness: every derivative is divided by s and the
// volume multiplied by the product of the s. The weak forms of motion and charge keep their shape and their complex
// symmetry, with the full tensors C, e and eps. f_max = -(order + 1) ln(R0) / (2 k L) with k = omega / c, c = the
// largest longitudinal speed along an axis in the layer: this wave comes back from the rigid or free end of the layer
// with the amplitude R0 at normal incidence; slower waves are absorbed more. The strength follows the frequency, so
// every frequency has the same R0. Waves whose phase and energy run in opposite directions grow in such a layer
// (some plate modes and crystal cuts), and waves close to a cut-off pass it; the driven solve
// finds both (layerSlope, layerFlux) and says so.

import { FRESH } from '@amp/spec/fresh';
import type { Mesh, Spec } from '@amp/spec/types';
import { bcsOf, q } from '../common/ctx.ts';
import { NPC, facetsOn, nCells, selectEntities } from '../common/mesh.ts';
import { cellOrder, restrict, type Csr } from '../common/scalar.ts';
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

/** Unknowns of the cells of one condition, in the order of the system, and their part of its pattern: the layers are a small share of the matrix. */
export interface LayerPattern { map: Int32Array; pat: Csr; /** unknown of the system */ dof: Int32Array; /** entry of the system */ src: Int32Array }
export function layerPatterns(p: Pick<PiezoProblem, 'mesh'>, sys: Pick<PiezoSystem, 'map' | 'pat'>, L: AbsorbingLayers): LayerPattern[] {
  const m = p.mesh, k = NPC[m.cells.type], nComp = m.dim + 1;
  return L.ids.map((_, l) => {
    const on = new Uint8Array(sys.pat.n);
    for (let e = 0; e < L.of.length; e++) if (L.of[e] === l) for (let a = 0; a < k; a++) for (let c = 0; c < nComp; c++) { const g = sys.map[nComp * m.cells.conn[k * e + a]! + c]!; if (g >= 0) on[g] = 1; }
    const R = restrict(sys.pat, new Float64Array(sys.pat.nnz), on);
    return { ...FRESH, map: sys.map.map((g) => (g < 0 ? -1 : R.map[g]!)), pat: R.pat, dof: R.inv, src: R.src };
  });
}

/** Matrices of the cells of one condition on its own pattern: K - omega^2 M is their share of the system; M0 = mass without stretching. */
export interface LayerPart { on: LayerPattern; Kr: Float64Array; Ki: Float64Array; Mr: Float64Array; Mi: Float64Array; M0: Float64Array }

interface Box { lo: number[]; hi: number[] }
const boxOf = (m: Mesh, cells: (c: number) => boolean): Box => {
  const dim = m.dim, k = NPC[m.cells.type], lo = new Array<number>(dim).fill(Infinity), hi = new Array<number>(dim).fill(-Infinity), nc = nCells(m);
  for (let c = 0; c < nc; c++) if (cells(c)) for (let a = 0; a < k; a++) for (let d = 0; d < dim; d++) { const x = m.nodes[dim * m.cells.conn[k * c + a]! + d]!; if (x < lo[d]!) lo[d] = x; if (x > hi[d]!) hi[d] = x; }
  return { lo, hi };
};

/** Electrode as the layer sees it; V: its voltage where it is given. */
export interface LayerElectrode { id: string; select: string[]; V?: number }
export interface LayerFrame { inner: Box; outer: Box; /** reference speed (m/s) */ c: number }
/** Boxes and reference speed; an error when the layer is not made of slabs around the other cells, or electrodes put a static field into it. */
export function layerFrame(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, L: AbsorbingLayers, lattice: readonly number[][], electrodes: readonly LayerElectrode[]): LayerFrame {
  const box = layerBoxes(p, L, lattice), m = p.mesh, dim = m.dim;
  let c2 = 0;
  for (let c = 0; c < p.solid.length; c++) if (p.solid[c] && L.of[c]! >= 0) { const mt = p.mats[p.matOf[c]!]!; for (let d = 0; d < dim; d++) c2 = Math.max(c2, mt.C![d]![d]! / mt.rho); }
  requireNoStaticField(m, L, box, electrodes);
  return { ...FRESH, ...box, c: Math.sqrt(c2) };
}

/** The boxes alone, without materials. */
export function layerBoxes(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric'>, L: AbsorbingLayers, lattice: readonly number[][]): { inner: Box; outer: Box } {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), active = (c: number): boolean => !!p.solid[c] || !!p.dielectric[c];
  const inner = boxOf(m, (c) => active(c) && L.of[c]! < 0), outer = boxOf(m, active);
  if (!(inner.lo[0]! <= inner.hi[0]!)) throw new Error('absorbing layer: it covers the whole solid; it must surround an inner region');
  const tol = 1e-9 * Math.max(...outer.hi.map((v, d) => v - outer.lo[d]!));
  let some = false;
  for (let c = 0; c < nc; c++) {
    if (!active(c) || L.of[c]! < 0) continue;
    if (p.solid[c]) some = true;
    let inside = true;
    for (let d = 0; d < dim && inside; d++) { let s = 0; for (let a = 0; a <= dim; a++) s += m.nodes[dim * m.cells.conn[k * c + a]! + d]! / (dim + 1); inside = s > inner.lo[d]! + tol && s < inner.hi[d]! - tol; }
    if (inside) throw new Error(`absorbing layer '${L.ids[L.of[c]!]}': the domain ${m.entities.domains[m.cells.domain[c]!]?.id ?? c} lies beside or between the other domains; the layer must consist of slabs and corners outside the box around them`);
  }
  if (!some) throw new Error('absorbing layer: it holds no solid');
  for (const a of lattice) for (let d = 0; d < dim; d++) if (Math.abs(a[d]!) > tol && (inner.lo[d]! - outer.lo[d]! > tol || outer.hi[d]! - inner.hi[d]! > tol)) throw new Error('absorbing layer: it lies on a periodic side of the cell; a wave that leaves there comes back on the other side. Remove the layer or the periodic condition');
  return { inner, outer };
}

/**
 * The stretched coordinate is made for waves. A static field that runs through the layer sees a complex thickness, so
 * the charge gets a part in quadrature: a conductance that the body does not have. No electrode may therefore lie on the
 * outer side of a layer, and no two of different voltage may run on into the same one. What is
 * left (a field that spreads into the layer from strips close to it) shows in the power (layerSlope).
 */
export function requireNoStaticField(m: Mesh, L: AbsorbingLayers, { inner, outer }: { inner: Box; outer: Box }, electrodes: readonly LayerElectrode[]): void {
  if (electrodes.every((e) => e.V !== undefined && e.V === electrodes[0]!.V)) return;   // one potential on all of them: no static field
  const dim = m.dim, kf = NPC[m.facets.type], tol = 1e-9 * Math.max(...outer.hi.map((v, d) => v - outer.lo[d]!)), name = L.ids.length > 1 ? 'an absorbing layer' : `the absorbing layer '${L.ids[0]}'`, seen = new Map<number, { key: string; id: string }>(), why = 'The static field between electrodes would pass through the layer, which is made for waves and changes it';
  for (const e of electrodes) for (const f of facetsOn(m, e.select)) for (let d = 0; d < dim; d++) for (const side of [0, 1]) {
    const from = side ? inner.hi[d]! : -inner.lo[d]!, end = side ? outer.hi[d]! : -outer.lo[d]!;
    if (!(end - from > tol)) continue;
    let deep = -Infinity, near = Infinity;
    for (let a = 0; a < dim; a++) { const x = m.nodes[dim * m.facets.conn[kf * f + a]! + d]! * (side ? 1 : -1); deep = Math.max(deep, x); near = Math.min(near, x); }
    if (!(deep > from + tol)) continue;
    if (near > end - tol) throw new Error(`the electrode '${e.id}' lies on the outer side of ${name}. ${why}. Put the electrode on the body, or leave the outer side without one`);
    const key = e.V !== undefined ? `${e.V} V` : `'${e.id}'`, slot = 2 * d + side, s = seen.get(slot);
    if (s && s.key !== key) throw new Error(`the electrodes '${s.id}' and '${e.id}' both run on into ${name}. ${why}. End all but one of them before the layer`);
    seen.set(slot, { key, id: e.id });
  }
}

/** Per cell the law of the generalised strain (strain, gradient of V): [[C (1 + i eta), e^T], [e, -eps (1 - i tanD)]]. */
function lawsOf(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>): (e: number) => { re: Float64Array; im: Float64Array } {
  const dim = p.mesh.dim, vi = dim === 3 ? [0, 1, 2, 3, 4, 5] : [0, 1, 5], nv = vi.length, nr = nv + dim;
  const laws = new Map<string, { re: Float64Array; im: Float64Array }>();
  return (e) => {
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
}

/** f(x) of the stretch s = 1 - i f along the axis d at the coordinate x; `by`: factor on it. */
export function strengthOf(L: AbsorbingLayers, { inner, outer, c }: LayerFrame, w: number, by = 1): (d: number, x: number) => number {
  const top = (-by * (L.order + 1) * Math.log(L.R0) * c) / (2 * w);
  return (d, x) => {
    const a = inner.lo[d]! - x, b = x - inner.hi[d]!, depth = Math.max(a, b);
    if (!(depth > 0)) return 0;
    const len = a > b ? inner.lo[d]! - outer.lo[d]! : outer.hi[d]! - inner.hi[d]!;
    return len > 0 ? (top / len) * Math.min(1, depth / len) ** L.order : 0;
  };
}

/** Matrices of every layer condition at the angular frequency w. */
export function assembleLayers(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, turn: PiezoSystem['turn'], on: readonly LayerPattern[], L: AbsorbingLayers, frame: LayerFrame, w: number): LayerPart[] {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nComp = dim + 1;
  const row = dim === 3 ? [[0, 5, 4], [5, 1, 3], [4, 3, 2]] : [[0, 2], [2, 1]], vi = dim === 3 ? [0, 1, 2, 3, 4, 5] : [0, 1, 5], nv = vi.length, nr = nv + dim;
  const ndU = k * dim, nd = ndU + k, r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const out = on.map((o): LayerPart => { const z = (): Float64Array => new Float64Array(o.pat.nnz); return { ...FRESH, on: o, Kr: z(), Ki: z(), Mr: z(), Mi: z(), M0: z() }; });
  const lawOf = lawsOf(p), f = strengthOf(L, frame, w);
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), Hr = new Float64Array(k * dim), Hi = new Float64Array(k * dim);
  // sparse columns of the generalised strain: dim entries for every unknown
  const at = new Int32Array(nd * dim), Br = new Float64Array(nd * dim), Bi = new Float64Array(nd * dim), Lr = new Float64Array(nr * nd), Li = new Float64Array(nr * nd);
  const Ar = new Float64Array(nd * nd), Ai = new Float64Array(nd * nd), Nr = new Float64Array(nd * nd), Ni = new Float64Array(nd * nd), N0 = new Float64Array(nd * nd), dofs = new Int32Array(nd);
  for (let a = 0; a < k; a++) for (let i = 0; i < dim; i++) { for (let d = 0; d < dim; d++) at[dim * (dim * a + d) + i] = row[d]![i]!; at[dim * (ndU + a) + i] = nv + i; }
  const spin = turn ? new ElementTurn(nd) : null;
  for (let e = 0; e < nc; e++) {
    const S = !!p.solid[e], D = !!p.dielectric[e];
    if (L.of[e]! < 0 || (!S && !D)) continue;
    const o = out[L.of[e]!]!, { map, pat } = o.on, law = lawOf(e), rho = S ? p.mats[p.matOf[e]!]!.rho : 0;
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
    for (let a = 0; a < k; a++) { const v = m.cells.conn[k * e + a]!; for (let d = 0; d < dim; d++) dofs[dim * a + d] = S ? map[nComp * v + d]! : -1; dofs[ndU + a] = D ? map[nComp * v + dim]! : -1; }
    if (spin?.read(turn!, m.cells.conn, k, e, dim)) {
      const A = spin.apply(Ar, Ai); scatterPair(pat, o.Kr, o.Ki, dofs, A.re, A.im, nd);
      const B = spin.apply(Nr, Ni); scatterPair(pat, o.Mr, o.Mi, dofs, B.re, B.im, nd);
    } else { scatterPair(pat, o.Kr, o.Ki, dofs, Ar, Ai, nd); scatterPair(pat, o.Mr, o.Mi, dofs, Nr, Ni, nd); }
    scatterPair(pat, o.M0, null, dofs, N0, null, nd);
  }
  return out;
}

/** Power that crosses a layer towards its outer end, at BANDS depths (mean over a slice of the thickness each), in W or W/m. */
export interface LayerFlux { id: string; axis: number; side: 1 | -1; flux: Float64Array }
export const BANDS = 8;
/**
 * In the stretched coordinate every wave of the layer keeps the traction of the unstretched one, so the power through a
 * plane is the sum over its waves of |amplitude|^2 times their own power: positive and falling with depth when all of
 * them carry energy outwards, negative or rising where one runs against its phase.
 */
export function layerFlux(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, L: AbsorbingLayers, frame: LayerFrame, w: number, ur: Float64Array, ui: Float64Array, Vr: Float64Array, Vi: Float64Array): LayerFlux[] {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), { inner, outer } = frame, nv = dim === 3 ? 6 : 3, nr = nv + dim;
  const row = dim === 3 ? [[0, 5, 4], [5, 1, 3], [4, 3, 2]] : [[0, 2], [2, 1]], lawOf = lawsOf(p), f = strengthOf(L, frame, w);
  const r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const out: Array<LayerFlux | null> = Array.from({ length: 2 * dim }, () => null);
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), er = new Float64Array(nr), ei = new Float64Array(nr), ir = new Float64Array(dim), ii = new Float64Array(dim), fr = new Float64Array(dim), fi = new Float64Array(dim), sr = new Float64Array(nr), si = new Float64Array(nr);
  for (let e = 0; e < nc; e++) {
    const S = !!p.solid[e], D = !!p.dielectric[e];
    if (L.of[e]! < 0 || (!S && !D)) continue;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    const law = lawOf(e);
    for (let q = 0; q < r.n; q++) {
      const w0 = physGrad(t, q, X, dim, G) * r.wts[q]!;
      physPoint(t, q, X, dim, P);
      let wr = w0, wi = 0;
      // 1 / s = (1 + i g) / (1 + g^2)
      for (let d = 0; d < dim; d++) { const g = f(d, P[d]!); ir[d] = 1 / (1 + g * g); ii[d] = g / (1 + g * g); const u = wr + g * wi; wi -= g * wr; wr = u; }
      er.fill(0); ei.fill(0); fr.fill(0); fi.fill(0);
      let vr = 0, vi = 0;
      for (let a = 0; a < k; a++) {
        const v = m.cells.conn[k * e + a]!, N = t.N[q * k + a]!;
        for (let d = 0; d < dim; d++) {
          const g = G[dim * a + d]!, x = g * ir[d]!, y = g * ii[d]!;
          if (S) for (let c = 0; c < dim; c++) { const l = row[c]![d]!, A = ur[dim * v + c]!, B = ui[dim * v + c]!; er[l]! += x * A - y * B; ei[l]! += x * B + y * A; }
          if (D) { const A = Vr[v]!, B = Vi[v]!; er[nv + d]! += x * A - y * B; ei[nv + d]! += x * B + y * A; }
          if (S) { fr[d]! += N * ur[dim * v + d]!; fi[d]! += N * ui[dim * v + d]!; }
        }
        if (D) { vr += N * Vr[v]!; vi += N * Vi[v]!; }
      }
      for (let i = 0; i < nr; i++) { let x = 0, y = 0; for (let j = 0; j < nr; j++) { const a = law.re[nr * i + j]!, b = law.im[nr * i + j]!; x += a * er[j]! - b * ei[j]!; y += a * ei[j]! + b * er[j]!; } sr[i] = x; si[i] = y; }
      for (let d = 0; d < dim; d++) {
        const lo = inner.lo[d]! - P[d]!, hi = P[d]! - inner.hi[d]!;
        if (!(Math.max(lo, hi) > 0)) continue;
        const side = hi > lo ? 1 : -1, len = side > 0 ? outer.hi[d]! - inner.hi[d]! : inner.lo[d]! - outer.lo[d]!, slot = 2 * d + (side > 0 ? 1 : 0);
        const o = (out[slot] ??= { ...FRESH, id: '', axis: d, side, flux: new Float64Array(BANDS) }), at = Math.min(BANDS - 1, Math.floor((BANDS * Math.max(lo, hi)) / len));
        // a cell beside the body names the side, not one of a corner
        if (!o.id || P.every((x, c) => c === d || (x > inner.lo[c]! && x < inner.hi[c]!))) o.id = L.ids[L.of[e]!]!;
        const cr = wr * ir[d]! - wi * ii[d]!, ci = wr * ii[d]! + wi * ir[d]!;   // volume / s_d
        // conj(u) . traction + conj(V) D
        let x = 0, y = 0;
        for (let c = 0; c < dim; c++) { const l = row[c]![d]!; x += fr[c]! * sr[l]! + fi[c]! * si[l]!; y += fr[c]! * si[l]! - fi[c]! * sr[l]!; }
        x += vr * sr[nv + d]! + vi * si[nv + d]!; y += vr * si[nv + d]! - vi * sr[nv + d]!;
        o.flux[at]! -= (0.5 * w * side * BANDS * (x * ci + y * cr)) / len;
      }
    }
  }
  return out.filter((o) => o !== null);
}


/**
 * Change of the forces and charges of the layers with their strength: d(A x) / d ln f on the nodes, displacement
 * components and potential in turn, A = the matrix of the layers at this frequency (difference of two strengths).
 */
export function layerSlope(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, L: AbsorbingLayers, frame: LayerFrame, w: number, ur: Float64Array, ui: Float64Array, Vr: Float64Array, Vi: Float64Array, only = -1): { re: Float64Array; im: Float64Array } {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nComp = dim + 1, nv = dim === 3 ? 6 : 3, nr = nv + dim, nn = m.nodes.length / dim, h = 1e-3;
  const row = dim === 3 ? [[0, 5, 4], [5, 1, 3], [4, 3, 2]] : [[0, 2], [2, 1]], lawOf = lawsOf(p), sides = [1, -1].map((s) => ({ ...FRESH, c: s / (2 * h), f: strengthOf(L, frame, w, 1 + s * h) }));
  const r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r), re = new Float64Array(nComp * nn), im = new Float64Array(nComp * nn);
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), er = new Float64Array(nr), ei = new Float64Array(nr), sr = new Float64Array(nr), si = new Float64Array(nr), ir = new Float64Array(dim), ii = new Float64Array(dim), Ur = new Float64Array(dim), Ui = new Float64Array(dim);
  for (let e = 0; e < nc; e++) {
    const S = !!p.solid[e], D = !!p.dielectric[e];
    if (L.of[e]! < 0 || (only >= 0 && L.of[e] !== only) || (!S && !D)) continue;
    const law = lawOf(e), rho = S ? p.mats[p.matOf[e]!]!.rho : 0;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    for (let q = 0; q < r.n; q++) {
      const w0 = physGrad(t, q, X, dim, G) * r.wts[q]!;
      physPoint(t, q, X, dim, P);
      Ur.fill(0); Ui.fill(0);
      if (S) for (let a = 0; a < k; a++) { const v = m.cells.conn[k * e + a]!, N = t.N[q * k + a]!; for (let d = 0; d < dim; d++) { Ur[d]! += N * ur[dim * v + d]!; Ui[d]! += N * ui[dim * v + d]!; } }
      for (const { c, f } of sides) {
        let wr = w0 * c, wi = 0;
        for (let d = 0; d < dim; d++) { const g = f(d, P[d]!); ir[d] = 1 / (1 + g * g); ii[d] = g / (1 + g * g); const u = wr + g * wi; wi -= g * wr; wr = u; }
        er.fill(0); ei.fill(0);
        for (let a = 0; a < k; a++) {
          const v = m.cells.conn[k * e + a]!;
          for (let d = 0; d < dim; d++) {
            const g = G[dim * a + d]!, x = g * ir[d]!, y = g * ii[d]!;
            if (S) for (let j = 0; j < dim; j++) { const l = row[j]![d]!, A = ur[dim * v + j]!, B = ui[dim * v + j]!; er[l]! += x * A - y * B; ei[l]! += x * B + y * A; }
            if (D) { const A = Vr[v]!, B = Vi[v]!; er[nv + d]! += x * A - y * B; ei[nv + d]! += x * B + y * A; }
          }
        }
        for (let i = 0; i < nr; i++) { let x = 0, y = 0; for (let j = 0; j < nr; j++) { const a = law.re[nr * i + j]!, b = law.im[nr * i + j]!; x += a * er[j]! - b * ei[j]!; y += a * ei[j]! + b * er[j]!; } sr[i] = wr * x - wi * y; si[i] = wr * y + wi * x; }
        for (let a = 0; a < k; a++) {
          const v = nComp * m.cells.conn[k * e + a]!, N = t.N[q * k + a]! * rho * w * w;
          for (let d = 0; d < dim; d++) {
            const g = G[dim * a + d]!, x = g * ir[d]!, y = g * ii[d]!;
            if (S) for (let j = 0; j < dim; j++) { const l = row[j]![d]!; re[v + j]! += x * sr[l]! - y * si[l]!; im[v + j]! += x * si[l]! + y * sr[l]!; }
            if (D) { re[v + dim]! += x * sr[nv + d]! - y * si[nv + d]!; im[v + dim]! += x * si[nv + d]! + y * sr[nv + d]!; }
            if (S) { re[v + d]! -= N * (wr * Ur[d]! - wi * Ui[d]!); im[v + d]! -= N * (wr * Ui[d]! + wi * Ur[d]!); }
          }
        }
      }
    }
  }
  return { re, im };
}

/** Weight of each node in a mean over the body, the solid outside the layers. */
export function bodyWeight(p: Pick<PiezoProblem, 'mesh' | 'solid'>, L: Pick<AbsorbingLayers, 'of'>): Float64Array {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], out = new Float64Array(m.nodes.length / dim), r = defaultRule(m.cells.type, 2), t = shapeTable(m.cells.type, r), X = new Float64Array(k * dim), G = new Float64Array(k * dim);
  for (let e = 0; e < L.of.length; e++) if (p.solid[e] && L.of[e]! < 0) { gatherX(m.nodes, dim, m.cells.conn, e, k, X); let v = 0; for (let q = 0; q < r.n; q++) v += physGrad(t, q, X, dim, G) * r.wts[q]!; for (let a = 0; a < k; a++) out[m.cells.conn[k * e + a]!]! += v / k; }
  return out;
}

/**
 * Limits of the check. The field of an open body does not depend on the strength f of a layer that stands for the
 * outside. LAYER_SLOPE: largest relative change of the displacement in the body, or of the power taken in, per relative
 * change of f. A wave that comes back from the outer end, one that grows in the layer and a static field that reaches it
 * all show there; against long layers of graded losses the error of the displacement stayed below the slope or near it.
 * One case does not show: a wave with its energy against its phase that is absorbed all the same, from the wrong side.
 * It brings power into the body. LAYER_BACK: largest share of the power that does so.
 */
export const LAYER_BACK = 1e-3, LAYER_SLOPE = 0.02;
/** Layers through which power runs inwards; `power` = power into the body. */
export function layersBack(sides: readonly LayerFlux[], power: number): string[] {
  const P = Math.max(Math.abs(power), sides.reduce((a, o) => a + Math.abs(o.flux[0]!), 0));
  return [...new Set(sides.filter((o) => o.flux.some((x) => x < -LAYER_BACK * P)).map((o) => o.id))];
}
