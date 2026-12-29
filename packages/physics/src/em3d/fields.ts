// SPDX-License-Identifier: GPL-3.0-or-later
// Magnetic field, stored energy and permittivity of 3D waves, per cell. Shared by the driven study, closed cavities and
// periodic cells. Time convention exp(+j omega t), peak amplitudes: H = j curl E / (omega mu0 mu_r).
// We and Wm are time means of the energy density in J/m^3, one value per cell: the mean over the cell, from the element
// matrices of the solver. An integral over whole domains is therefore as exact as the solution, also in thin layers, where
// E at the nodes mixes both sides of the interface. A lossy or dispersive material counts with Re(eps_r) at the frequency.

import type { FieldData, Mesh } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { EPS0, MU0 } from '../electrostatics/index.ts';
import { inCellOrder, type HcurlMesh } from './base.ts';
import type { CellEval } from './elements.ts';

/** Coefficients of all edge functions; im absent: a real mode. */
export interface Coefficients { re: Float64Array; im?: Float64Array | null }
interface Cells { mesh: Mesh; hm: HcurlMesh; tetDofs: Int32Array; ndt: number; mask?: Uint8Array | null; mu: Float64Array }

/** Values at the nodes of a cell (nk x nq) of the linear function that fits values at points with vertex functions L best. */
function nodeFit(L: Float64Array, nq: number, nk: number): Float64Array {
  const A: number[][] = [0, 1, 2, 3].map((i) => [0, 1, 2, 3, 4, 5, 6, 7].map((j) => { if (j > 3) return +(i === j - 4); let v = 0; for (let g = 0; g < nq; g++) v += L[4 * g + i]! * L[4 * g + j]!; return v; }));
  for (let i = 0; i < 4; i++) { const p = A[i]![i]!; A[i] = A[i]!.map((v) => v / p); for (let r = 0; r < 4; r++) if (r !== i) { const f = A[r]![i]!; A[r] = A[r]!.map((v, j) => v - f * A[i]![j]!); } }
  const corner = (i: number, g: number): number => { let v = 0; for (let j = 0; j < 4; j++) v += A[i]![4 + j]! * L[4 * g + j]!; return v; }, ends = [[0, 0], [1, 1], [2, 2], [3, 3], [0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]];
  return Float64Array.from({ length: nk * nq }, (_, z) => { const [a, b] = ends[Math.floor(z / nq)]!, g = z % nq; return 0.5 * (corner(a!, g) + corner(b!, g)); });
}

export const norm3 = (a: Float64Array, b: Float64Array | null, n: number): Float64Array => Float64Array.from({ length: n }, (_, i) => Math.hypot(a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!, b?.[3 * i] ?? 0, b?.[3 * i + 1] ?? 0, b?.[3 * i + 2] ?? 0));

/** What is added to curl E of the unknown at a point of a cell (a plane wave that the unknown lacks): writes re, im. */
export type CurlPart = (t: number, L: ArrayLike<number>, x: ArrayLike<number>, G: ArrayLike<number>, add: Float64Array) => void;

/**
 * H at the nodes of each cell and its mean at the nodes. The curl is linear in a cell, fitted to the points of `E`
 * (2 Gauss points per axis). omega 0 (static field): H = 0. A real mode gives `im` only: H lags E by a quarter period.
 */
export function magnetic(c: Cells, E: CellEval, x: Coefficients, omega: number, part?: CurlPart): { re: { node: Float64Array; cell: Float64Array } | null; im: { node: Float64Array; cell: Float64Array } } {
  const { hm, mask, ndt, tetDofs } = c, nn = c.mesh.nodes.length / 3, nT = hm.nTets, conn = hm.geo10 ?? hm.tets, nk = hm.geo10 ? 10 : 4, two = !!x.im;
  const F = nodeFit(E.L, E.nq, nk), make = () => ({ ...FRESH, node: new Float64Array(3 * nn), cell: new Float64Array(3 * nk * nT).fill(NaN) }), re = two ? make() : null, im = make();
  const count = new Uint32Array(nn), v = new Float64Array(6 * E.nq), more = new Float64Array(6);
  for (let t = 0; t < nT; t++) {
    if (mask && !mask[t]) continue;
    E.at(t); v.fill(0); const k = omega > 0 ? 1 / (c.mu[t]! * omega * MU0) : 0;
    for (let g = 0; g < E.nq; g++) {
      for (let i = 0; i < ndt; i++) { const id = tetDofs[ndt * t + i]!, a = x.re[id]!, b = x.im ? x.im[id]! : 0, o = 3 * (g * ndt + i); for (let d = 0; d < 3; d++) { v[6 * g + d]! -= k * b * E.C[o + d]!; v[6 * g + 3 + d]! += k * a * E.C[o + d]!; } }
      if (part) { more.fill(0); part(t, E.L.subarray(4 * g, 4 * g + 4), E.x.subarray(3 * g, 3 * g + 3), E.G.subarray(12 * g, 12 * g + 12), more); for (let d = 0; d < 3; d++) { v[6 * g + d]! -= k * more[3 + d]!; v[6 * g + 3 + d]! += k * more[d]!; } }
    }
    for (let q = 0; q < nk; q++) {
      const n = conn[nk * t + q]!, e = 3 * (nk * t + q); count[n]!++;
      for (let d = 0; d < 3; d++) { let a = 0, b = 0; for (let g = 0; g < E.nq; g++) { const f = F[E.nq * q + g]!; a += f * v[6 * g + d]!; b += f * v[6 * g + 3 + d]!; } if (re) { re.cell[e + d] = a; re.node[3 * n + d]! += a; } im.cell[e + d] = b; im.node[3 * n + d]! += b; }
    }
  }
  for (const h of [re, im]) if (h) { for (let n = 0; n < nn; n++) if (count[n]) for (let d = 0; d < 3; d++) h.node[3 * n + d]! /= count[n]!; inCellOrder(c.mesh, hm, h.cell); }
  return { ...FRESH, re, im };
}

/** H as fields of a solution: H_re (complex fields only), H_im, normH and the same with a suffix. */
export function magneticFields(hm: HcurlMesh, H: ReturnType<typeof magnetic>, step: number, sfx = ''): FieldData[] {
  const nn = hm.nodes.length / 3, nk = hm.geo10 ? 10 : 4, space = hm.geo10 ? 'H1P2' as const : 'H1P1' as const;
  // every cell is a group of its own: H along a metal sheet differs on its two sides
  const cellGroup = Int32Array.from({ length: hm.nTets }, (_, t) => t), one = (name: string, components: 1 | 3, data: Float64Array, elementNodal: Float64Array): FieldData => ({ ...FRESH, name, unit: 'A/m', space, components, data, step, elementNodal, cellGroup });
  return [
    ...(H.re ? [one(`H${sfx}_re`, 3, H.re.node, H.re.cell)] : []), one(`H${sfx}_im`, 3, H.im.node, H.im.cell),
    one(`normH${sfx}`, 1, norm3(H.im.node, H.re?.node ?? null, nn), norm3(H.im.cell, H.re?.cell ?? null, nk * hm.nTets)),
  ];
}

/** Volume of each cell; `fine`: the rule for curved cells. */
export function volumes(hm: HcurlMesh, E: CellEval, fine: CellEval, mask?: Uint8Array | null): Float64Array {
  const nT = hm.nTets, V = new Float64Array(nT);
  for (let t = 0; t < nT; t++) if (!mask || mask[t]) { const w = (hm.geo10 && hm.curved[t] ? fine : E).at(t).w; let s = 0; for (let g = 0; g < w.length; g++) s += w[g]!; V[t] = s; }
  return V;
}

/** Quadratic form of a symmetric element matrix with the coefficients of a cell. */
export function cellForm(A: Float64Array, tetDofs: Int32Array, ndt: number, t: number, x: Coefficients): number {
  let s = 0;
  for (const v of [x.re, x.im]) if (v) for (let i = 0; i < ndt; i++) { const a = v[tetDofs[ndt * t + i]!]!; if (a === 0) continue; let b = 0; for (let j = 0; j < ndt; j++) b += A[ndt * i + j]! * v[tetDofs[ndt * t + j]!]!; s += a * b; }
  return s;
}

/** Energy densities from the two integrals over a cell: int eps_r |E|^2 and int |curl E|^2 / mu_r. */
export const energyOf = (mass: number, curl: number, omega: number, V: number): [number, number] => [(0.25 * EPS0 * mass) / V, omega > 0 ? (0.25 * curl) / (omega * omega * MU0) / V : 0];

/** We and Wm (J/m^3). */
export const energyFields = (we: Float64Array, wm: Float64Array, step: number): FieldData[] => [
  { ...FRESH, name: 'We', unit: 'J/m^3', space: 'DG0', components: 1, data: we, step }, { ...FRESH, name: 'Wm', unit: 'J/m^3', space: 'DG0', components: 1, data: wm, step }];

/** Relative permittivity per cell as the solver used it: eps_r, and eps_r_im where a material has loss. NaN outside the physics. */
export function permittivityFields(re: ArrayLike<number>, im: ArrayLike<number> | null, mask: ArrayLike<number> | null, step?: number): FieldData[] {
  const of = (name: string, v: ArrayLike<number>): FieldData => ({ ...FRESH, name, unit: '1', space: 'DG0', components: 1, data: Float64Array.from({ length: v.length }, (_, t) => (!mask || mask[t] ? v[t]! : NaN)), ...(step !== undefined ? { step } : {}) });
  let lossy = false; if (im) for (let t = 0; t < im.length; t++) if ((!mask || mask[t]) && im[t]! !== 0) { lossy = true; break; }
  return [of('eps_r', re), ...(lossy ? [of('eps_r_im', im!)] : [])];
}
