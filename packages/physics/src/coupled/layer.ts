// SPDX-License-Identifier: GPL-3.0-or-later
// Absorbing layer (PML) for solids and piezoelectric solids driven at one frequency (lane transducer-cells, 2026-12-27).
// Cartesian slabs and corners outside the box of the other cells. Along each axis the coordinate is stretched by
// s(d) = 1 - i f_max (d / L)^order, d = depth in the layer, L = its thickness: every derivative is divided by s and the
// volume multiplied by the product of the s. The weak forms of motion and charge keep their shape and their complex
// symmetry, with the full tensors C, e and eps. f_max = -(order + 1) ln(R0) / (2 k L) with k = omega / c, c = the
// largest longitudinal speed along an axis in the layer: this wave comes back from the rigid or free end of the layer
// with the amplitude R0 at normal incidence; slower waves are absorbed more. The strength follows the frequency, so
// every frequency has the same R0. Waves whose phase and energy run in opposite directions grow in such a layer
// (some plate modes and crystal cuts), and waves close to a cut-off pass it; layerFaults finds both in the solution.

import { FRESH } from '@amp/spec/fresh';
import type { Mesh, Spec } from '@amp/spec/types';
import { bcsOf, q } from '../common/ctx.ts';
import { NPC, facetsOn, nCells, selectEntities } from '../common/mesh.ts';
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
 * outer side of a layer, and no two of different voltage may run on into the same one.
 */
export function requireNoStaticField(m: Mesh, L: AbsorbingLayers, { inner, outer }: { inner: Box; outer: Box }, electrodes: readonly LayerElectrode[]): void {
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

/** f(x) of the stretch s = 1 - i f along the axis d at the coordinate x. */
function strengthOf(L: AbsorbingLayers, { inner, outer, c }: LayerFrame, w: number): (d: number, x: number) => number {
  const top = (-(L.order + 1) * Math.log(L.R0) * c) / (2 * w);
  return (d, x) => {
    const a = inner.lo[d]! - x, b = x - inner.hi[d]!, depth = Math.max(a, b);
    if (!(depth > 0)) return 0;
    const len = a > b ? inner.lo[d]! - outer.lo[d]! : outer.hi[d]! - inner.hi[d]!;
    return len > 0 ? (top / len) * Math.min(1, depth / len) ** L.order : 0;
  };
}

/** Matrices of every layer condition at the angular frequency w, on the pattern of the system. */
export function assembleLayers(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, sys: Pick<PiezoSystem, 'map' | 'pat' | 'turn'>, L: AbsorbingLayers, frame: LayerFrame, w: number): LayerPart[] {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), nComp = dim + 1;
  const row = dim === 3 ? [[0, 5, 4], [5, 1, 3], [4, 3, 2]] : [[0, 2], [2, 1]], vi = dim === 3 ? [0, 1, 2, 3, 4, 5] : [0, 1, 5], nv = vi.length, nr = nv + dim;
  const ndU = k * dim, nd = ndU + k, r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const out = L.ids.map((): LayerPart => ({ ...FRESH, Kr: new Float64Array(sys.pat.nnz), Ki: new Float64Array(sys.pat.nnz), Mr: new Float64Array(sys.pat.nnz), Mi: new Float64Array(sys.pat.nnz), M0: new Float64Array(sys.pat.nnz) }));
  const lawOf = lawsOf(p), f = strengthOf(L, frame, w);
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

/** Power that crosses a layer towards its outer end, at BANDS depths (mean over a slice of the thickness each), in W or W/m. */
export interface LayerFlux { id: string; axis: number; side: 1 | -1; flux: Float64Array; /** mean |u|^2 of each slice (m^2; NaN without a point) */ u2: Float64Array }
export const BANDS = 8;
/**
 * In the stretched coordinate every wave of the layer keeps the traction of the unstretched one, so the power through a
 * plane is the sum over its waves of |amplitude|^2 times their own power: positive and falling with depth when all of
 * them carry energy outwards, negative or rising where one runs against its phase.
 */
export function layerFlux(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats'>, L: AbsorbingLayers, frame: LayerFrame, w: number, ur: Float64Array, ui: Float64Array, Vr: Float64Array, Vi: Float64Array): { sides: LayerFlux[]; /** mean |u|^2 of the body (m^2) */ body: number } {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nc = nCells(m), { inner, outer } = frame, nv = dim === 3 ? 6 : 3, nr = nv + dim;
  const row = dim === 3 ? [[0, 5, 4], [5, 1, 3], [4, 3, 2]] : [[0, 2], [2, 1]], lawOf = lawsOf(p), f = strengthOf(L, frame, w);
  const r = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), t = shapeTable(m.cells.type, r);
  const out: Array<LayerFlux | null> = Array.from({ length: 2 * dim }, () => null), size = Array.from({ length: 2 * dim }, () => new Float64Array(BANDS));
  let body = 0, all = 0;
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), P = new Float64Array(dim), er = new Float64Array(nr), ei = new Float64Array(nr), ir = new Float64Array(dim), ii = new Float64Array(dim), fr = new Float64Array(dim), fi = new Float64Array(dim), sr = new Float64Array(nr), si = new Float64Array(nr);
  for (let e = 0; e < nc; e++) {
    const S = !!p.solid[e], D = !!p.dielectric[e];
    if (!S && !D) continue;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    if (L.of[e]! < 0) {
      if (S) for (let q = 0; q < r.n; q++) {
        const w0 = physGrad(t, q, X, dim, G) * r.wts[q]!;
        all += w0;
        for (let d = 0; d < dim; d++) { let x = 0, y = 0; for (let a = 0; a < k; a++) { const i = dim * m.cells.conn[k * e + a]! + d, N = t.N[q * k + a]!; x += N * ur[i]!; y += N * ui[i]!; } body += w0 * (x * x + y * y); }
      }
      continue;
    }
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
        const o = (out[slot] ??= { ...FRESH, id: '', axis: d, side, flux: new Float64Array(BANDS), u2: new Float64Array(BANDS) }), at = Math.min(BANDS - 1, Math.floor((BANDS * Math.max(lo, hi)) / len));
        // a cell beside the body names the side, not one of a corner
        if (!o.id || P.every((x, c) => c === d || (x > inner.lo[c]! && x < inner.hi[c]!))) o.id = L.ids[L.of[e]!]!;
        const cr = wr * ir[d]! - wi * ii[d]!, ci = wr * ii[d]! + wi * ir[d]!;   // volume / s_d
        // conj(u) . traction + conj(V) D
        let x = 0, y = 0;
        for (let c = 0; c < dim; c++) { const l = row[c]![d]!; x += fr[c]! * sr[l]! + fi[c]! * si[l]!; y += fr[c]! * si[l]! - fi[c]! * sr[l]!; }
        x += vr * sr[nv + d]! + vi * si[nv + d]!; y += vr * si[nv + d]! - vi * sr[nv + d]!;
        if (S) { size[slot]![at]! += w0; for (let c = 0; c < dim; c++) o.u2[at]! += w0 * (fr[c]! ** 2 + fi[c]! ** 2); }
        o.flux[at]! -= (0.5 * w * side * BANDS * (x * ci + y * cr)) / len;
      }
    }
  }
  out.forEach((o, i) => { if (o) for (let j = 0; j < BANDS; j++) o.u2[j]! /= size[i]![j]!; });
  return { ...FRESH, sides: out.filter((o) => o !== null), body: all > 0 ? body / all : 0 };
}

/** Limits of the check: share of the power that runs back, amplitude left at the outer end over that at the inner edge. */
export const LAYER_BACK = 1e-3, LAYER_END = 0.2;
/**
 * Layers that do not act like an open body: part of the power runs inwards (a wave with its energy against its phase
 * grows in the layer), or the displacement has not died out at the outer end (a wave too slow along the normal, or one
 * that grows). An amplitude ratio r at the end comes back with about r^2. `power` = power into the body. A side that the
 * waves do not reach (less than 1 % of the displacement of the body at its inner edge) says nothing and is left out.
 */
export function layerFaults(c: ReturnType<typeof layerFlux>, power: number): string[] {
  const P = Math.max(Math.abs(power), c.sides.reduce((a, o) => a + Math.abs(o.flux[0]!), 0)), bad = new Set<string>();
  for (const o of c.sides) {
    const first = o.u2.find((x) => x === x) ?? 0, last = o.u2.findLast((x) => x === x) ?? 0;
    if (o.flux.some((x) => x < -LAYER_BACK * P) || (first > 1e-4 * c.body && last > LAYER_END ** 2 * first)) bad.add(o.id);
  }
  return [...bad];
}
