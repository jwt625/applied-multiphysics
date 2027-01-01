// SPDX-License-Identifier: GPL-3.0-or-later
// When a stationary solid is solved on the graphics processor (gpu/solid-solve.ts), and what is said about it. The
// processor path of solveElastic stays the reference; every reason against the device leads there.

import type { Mesh } from '@amp/spec/types';
import { getPrecision, noteSingle, precisionRecord } from '@amp/core/la/precision';
import { askedSolver, recordSolve } from '../common/scalar.ts';
import { RESIDUAL, track } from '../common/convergence.ts';
import { freeStrainAt } from './strain.ts';
import { crystalLaw } from './crystal.ts';
import type { ElasticProblem } from './index.ts';
import { addCellLoads, solidCells, type FreeStrain, type Law } from '../gpu/solid-cells.ts';
import { checkKit, solveSolid, type SolidAnswer } from '../gpu/solid-solve.ts';
import { GpuFault, gpuKit, gpuPossible, toLog } from '../gpu/device.ts';

/**
 * From this many unknowns on a solid goes to the device. Measured 2027-01-01 in Node on an Apple GPU, whole solve: equal at
 * about 3,000 (compact) and 5,000 (thin plate); with the start of the device 272 against 127 ms at 9,594.
 */
export const GPU_FROM = 10_000;
/** Poisson ratio up to which the multigrid levels keep their rate. */
export const GPU_NU = 0.45;
let from: number = GPU_FROM, off = false;
/** For tests and benchmarks: smallest number of unknowns, or `off`. */
export function setGpuSolids(o: { from?: number; off?: boolean }): void { from = o.from ?? GPU_FROM; off = o.off ?? false; }

export interface OnGpu { u: Float64Array; /** K u - F per node of the mesh */ r: Float64Array; F: Float64Array; dof: number; answer: SolidAnswer; note: string }
/** no answer: `note` says why when that is of interest to the user */
export interface NotOnGpu { u: null; note?: string }

/** Shape of the problem: null when the device can solve it, '' when it is no case for it, else why not. */
function against(p: ElasticProblem, mask: Uint8Array, frames: number, N: number): string | null {
  if (off || p.model !== '3d' || p.mesh.cells.type !== 'tet10' || N < from || !gpuPossible()) return '';
  // the device computes in 32 bit: not for a study that asks for 64 bit only
  if (p.solver || askedSolver().setting === 'direct' || getPrecision() === 'double') return '';
  if (frames) return 'a roller holds a slanted side';
  for (let e = 0; e < mask.length; e++) if (mask[e] && !(p.crystal && p.crystal.of[e]! >= 0) && !(p.nu[e]! <= GPU_NU && p.nu[e]! > -0.9)) return `a material is nearly incompressible (Poisson ratio above ${GPU_NU})`;
  return null;
}
const plain = (why: string): string => `elastic: solved on the processor, not on the graphics processor: ${why}`;

export async function solveOnGpu(p: ElasticProblem, mask: Uint8Array, held: Uint8Array, value: Float64Array, frames: number, faceLoads: (F: Float64Array) => void): Promise<OnGpu | NotOnGpu> {
  const m: Mesh = p.mesh; let N = 0; for (const h of held) if (!h) N++;
  const no = against(p, mask, frames, N);
  if (no !== null) return no ? { u: null, note: plain(no) } : { u: null };
  const bits = precisionRecord(); // taken before the first wait: another run may begin meanwhile
  const kit = await gpuKit(p.signal); if (typeof kit === 'string') return { u: null, note: plain(kit) };
  const tr = track('linear', 'Conjugate gradients', RESIDUAL);
  try {
    const laws: Law[] | undefined = p.crystal?.C.map((C, k) => crystalLaw('3d', C, p.crystal!.names?.[k]));
    if (!(await checkKit(kit, !!laws, p.signal))) return { u: null, note: plain('it computed a test wrongly') };
    const t0 = performance.now(), M = solidCells({ mesh: m, mask, E: p.E, nu: p.nu, ...(laws ? { of: p.crystal!.of, laws } : {}) });
    const at = (x: ArrayLike<number>, y: { [i: number]: number }): void => { for (let v = 0; v < M.nn; v++) for (let d = 0; d < 3; d++) y[3 * v + d] = x[3 * M.node[v]! + d]!; };
    const conn = m.cells.conn, N1 = new Float64Array(10), th = p.thermal;
    const free: FreeStrain | null = th || p.strains ? (e, out) => {
      for (let a = 0; a < 10; a++) { let s = th ? th.alpha[e]! * (th.T[conn[10 * e + a]!]! - th.Tref) : 0; if (p.strains) { N1[a] = 1; s += freeStrainAt(p.strains, conn, 10, e, N1); N1[a] = 0; } out[a] = s; }
      return true;
    } : null;
    const h = new Uint8Array(3 * M.nn), uc = new Float64Array(3 * M.nn), load = new Float64Array(3 * M.nn), F = new Float64Array(held.length);
    faceLoads(F); at(F, load); addCellLoads(M, load, free, p.body); at(held, h); at(value, uc);
    const ready = performance.now() - t0; tr?.begin(p.solver ? undefined : 1e-4);
    const { rtol } = askedSolver(), a = await solveSolid(kit, { cells: M, held: h, value: uc, load, free, ...(rtol !== undefined ? { rtol } : {}), ...(p.reactions ? { balance: true } : {}), tell: (q) => tr?.push(q), ...(p.signal ? { signal: p.signal } : {}) });
    a.ms.residual += ready; tr?.end(true);
    const back = (x: Float64Array): Float64Array => { const y = new Float64Array(held.length); for (let v = 0; v < M.nn; v++) for (let d = 0; d < 3; d++) y[3 * M.node[v]! + d] = x[3 * v + d]!; return y; };
    const its = a.iterations.reduce((x, y) => x + y, 0), k = a.sizes.length - 1, e1 = (x: number): string => x.toExponential(1);
    if (k >= 0) noteSingle(k, a.sizes[k]![0], bits);
    recordSolve({ dof: N, iterations: its, residual: a.residual, ...(rtol !== undefined ? { rtol } : {}) });
    return { u: back(a.u), r: back(a.rest), F: back(load), dof: N, answer: a, note: k < 0 ? 'elastic: no load and no moved support acts on the free part of the solid, so there was nothing to solve' : `elastic: solved on the graphics processor: ${its} steps of conjugate gradients, ${k} correction${k === 1 ? '' : 's'} in 64 bit; expected relative error ${e1(a.error[0])} of the displacement, ${e1(a.error[1])} of the largest stress; residual ${e1(a.residual)}` };
  } catch (e) {
    tr?.end(false); p.signal?.throwIfAborted();
    const msg = (e as Error).message, own = e instanceof GpuFault; toLog(own ? e.raw : msg);
    // a model without a solution fails on the processor too, with the message of that path
    return { u: null, note: plain(!own ? (/memory|allocat/i.test(msg) ? 'there was not enough memory for it' : 'the solve there stopped with an error') : e.raw === undefined ? `it did not finish (${msg})` : msg) };
  }
}
