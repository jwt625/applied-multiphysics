// SPDX-License-Identifier: GPL-3.0-or-later
// Whole solve of a stationary solid: 32 bit on the graphics processor, residual in 64 bit from the cells on the processor,
// corrections until the size of the last one, times the factor by which it shrank, is below the wanted error.
import { addProduct, solidCells, type FreeStrain, type SolidCells } from './solid-cells.ts';
import { cycle64, hierarchy, SolidOnGpu } from './solid-cg.ts';
import { kernels } from './solid-kernels.ts';
import { GpuFault, refuseGpu, type Kit } from './device.ts';

/** wanted error of the displacement (2-norm) and of the largest stress, relative */
export const ERROR_U = 1e-6, ERROR_S = 1e-6;
/**
 * An answer also needs a 64 bit residual that agrees with the small correction: a device that gives back zeros, or not all
 * numbers, makes small corrections too. REST: largest residual, relative to the loads. FALL: a round solves to TOL, so the
 * residual has to fall as well, unless it is at ROUNDING; otherwise one more round. Measured 2027-01-01 in Node on an Apple
 * GPU, 84 models solved there, 882 to 131,371 unknowns: largest residual accepted 6.6e-6 (plate 0.07 of its side thick),
 * largest ratio of two rounds accepted 5.4e-3 (plate 0.02); one more round in 5 (thin plates, needle 1:200), none given up.
 * 28 altered answers: all right within 1e-6 with this rule, 12 wrong and accepted without it.
 */
const REST = 1e-5, FALL = 0.05, ROUNDING = 1e-13;
const TOL = 1e-4, ROUNDS = 7, MOST = 600;

export interface SolidSystem {
  cells: SolidCells;
  /** per component (3 node + d, nodes of `cells`): held by a support, its value, load */
  held: Uint8Array; value: Float64Array; load: Float64Array;
  free: FreeStrain | null;
  /** further demand on |F - K u| / |F - K u_given| */
  rtol?: number;
  /** the forces of the supports are wanted: the forces on the body must balance too */
  balance?: boolean;
  tell?: (rel: number) => void; signal?: AbortSignal;
}
export interface SolidAnswer {
  u: Float64Array;
  /** K u - F; at held components the force of the support */
  rest: Float64Array;
  iterations: number[];
  /** size of each correction: displacement and largest stress, relative */
  sizes: Array<[number, number]>;
  /** expected error after the last one */
  error: [number, number];
  residual: number;
  /** 64 bit residual after each round, relative to the first right side */
  residuals: number[];
  levels: number[]; gpuBytes: number; longest: number; msPerIteration: number;
  ms: { levels: number; setup: number; gpu: number; residual: number };
}

const norm = (v: Float64Array): number => { let m = 0; for (const a of v) { const t = Math.abs(a); if (t > m) m = t; } if (!m) return 0; let s = 0; for (const a of v) s += (a / m) ** 2; return m * Math.sqrt(s); };

export async function solveSolid(kit: Kit, s: SolidSystem): Promise<SolidAnswer> {
  const { cells: M, held, free } = s, N = 3 * M.nn, ms = { levels: 0, setup: 0, gpu: 0, residual: 0 };
  let t = performance.now(); const lap = (k: keyof typeof ms): void => { const n = performance.now(); ms[k] += n - t; t = n; };
  const u = s.value.slice(); for (let i = 0; i < N; i++) if (!held[i]) u[i] = 0;
  // r = F - K u, also at the held components
  const r = s.load.slice(); if (s.value.some((v, i) => v !== 0 && held[i])) addProduct(M, u, r, -1);
  const masked = (): Float64Array => { const m = r.slice(); for (let i = 0; i < N; i++) if (held[i]) m[i] = 0; return m; };
  let m = masked(); const r0 = norm(m), start = m.reduce((x, v) => x + Math.abs(v), 0); lap('residual');
  const H = hierarchy(M, held), levels = H.levels.map((l) => l.A.n); lap('levels');
  const zero = r0 === 0, G = zero ? null : new SolidOnGpu(kit, M, held, H, s.signal), iterations: number[] = [], sizes: Array<[number, number]> = [], residuals: number[] = [];
  let error: [number, number] = [0, 0], rel = 0;
  try {
    if (G) {
      await G.setup(); H.levels.length = 0; lap('setup');   // the levels are on the device now
      // largest stress of the displacement as last known; of each round: size of its displacement and its largest stress
      let top = 0; const du: number[] = [], ds: number[] = [];
      const fall = (x: readonly number[], k: number): number => (x[k - 1]! > 0 ? x[k]! / x[k - 1]! : x[k]! > 0 ? 1 : 0);
      // a body that expands freely has next to no stress: then the stress of its strain counts, a little
      const stress = (t: number): number => (free ? Math.max(t, 1e-3 * addProduct(M, u, new Float64Array(N))) : t);
      /** displacement and stress of round k against the whole, and what is expected to be left after it */
      const judge = (k: number): void => {
        const size: [number, number] = [du[k]! / (norm(u) || 1), ds[k]! / (top || 1)], shrink = Math.min(1, Math.max(fall(du, k), fall(ds, k)));
        sizes[k] = size; error = [size[0] * shrink, size[1] * shrink];
      };
      const small = (): boolean => error[0] <= ERROR_U && error[1] <= ERROR_S;
      const fits = (k: number): boolean => rel <= REST && (rel < ROUNDING || rel <= FALL * residuals[k - 1]!);
      for (let k = 0; ; k++) {
        s.signal?.throwIfAborted(); if (k === ROUNDS) throw new GpuFault(rel > REST ? `its answer does not satisfy the equations (residual ${rel.toExponential(1)})` : 'the corrections did not become small');
        const first = k === 0 ? 1 : norm(m) / r0, a = await G.inner(m, TOL, MOST, s.tell && ((_, q) => s.tell!(q * first))); lap('gpu');
        iterations.push(a.iterations); if (a.iterations >= MOST) throw new GpuFault(`no convergence in ${MOST} steps`);
        const d = new Float64Array(N); let sum = 0; for (let i = 0; i < N; i++) { d[i] = a.x[i]! * a.scale; u[i]! += d[i]!; sum += d[i]!; }
        if (!Number.isFinite(sum)) throw new GpuFault('it gave back numbers that are not finite');
        if (k === 0) { r.set(s.load); ds.push(addProduct(M, u, r, -1, free)); top = stress(ds[0]!); sizes.push([1, 1]); }
        else { ds.push(addProduct(M, d, r, -1)); top = Math.max(top, ds[k]!); }
        du.push(norm(d)); m = masked(); rel = norm(m) / r0; residuals.push(rel); lap('residual');
        if (k === 0) continue;
        // one bad round can be made good by the next, two cannot. In a slender body rounds differ in turn: after one that left a
        // rough error the next one works on a smooth error, whose residual 32 bit cannot make much smaller, and only the one
        // after that falls far again (beam 1:400: 2400, 0.25, 0.13, 2e-5). So a single round without a fall is no reason to stop
        if (k > 1 && rel > ROUNDING && rel > 0.5 * residuals[k - 1]! && residuals[k - 1]! > 0.5 * residuals[k - 2]!) throw new GpuFault(`its answer does not satisfy the equations (residual ${rel.toExponential(1)})`);
        judge(k); if (!small() || !fits(k)) continue;
        // once more from the displacement itself, without the sums of the rounds; and with its own largest stress: after the
        // first round the stress can be far too large, when a support moves far and the loads are small
        r.set(s.load); top = stress(addProduct(M, u, r, -1, free)); m = masked(); rel = norm(m) / r0; judge(k); lap('residual');
        // no fall asked of this one: two residuals at round-off do not fall
        const good = rel <= REST && small(); residuals[k] = rel; if (!good) continue;
        if (s.rtol !== undefined && rel > s.rtol && rel > 1e-13) continue;
        if (s.balance && !balanced(r, held, s.load, start)) continue;
        // what is told of the error is never better than the residual shows
        // nor, for the stress after a support moved, than 64 bit can hold: the stress of the last digit of the displacement
        const digit = s.value.some((v, i) => v !== 0 && held[i]) ? addProduct(M, u.map((v, i) => (i * 7919 % 13 < 6 ? 1 : -1) * 2 ** -53 * v), new Float64Array(N)) / (top || 1) : 0; lap('residual');
        error = [Math.max(error[0], rel), Math.max(error[1], rel, digit)];
        break;
      }
    }
    const rest = r; for (let i = 0; i < N; i++) rest[i] = -rest[i]!;
    return { u, rest, iterations, sizes, error, residual: rel, residuals, levels, gpuBytes: G?.store.bytes ?? 0, longest: G?.longest ?? 0, msPerIteration: G?.ms ?? 0, ms };
  } finally { G?.free(); }
}

/**
 * What is left of the forces on the free components adds up to less than 1e-6 of the forces of the supports and the loads
 * (supports of a body that expands freely carry nothing), or to the round-off of `start`, the sum of the first right side
 * (a body moved along with its support has neither).
 */
function balanced(r: Float64Array, held: Uint8Array, load: Float64Array, start: number): boolean {
  const left = [0, 0, 0], big = [0, 0, 0]; for (let i = 0; i < r.length; i++) { big[i % 3]! += Math.abs(load[i]!); if (held[i]) big[i % 3]! += Math.abs(r[i]!); else left[i % 3]! += r[i]!; }
  const most = 1e-6 * Math.max(...big) + ROUNDING * start; return left.every((v) => Math.abs(v) <= most);
}

/** A small body of straight and curved cells, two isotropic materials and, if asked, one with a stiffness tensor. The numbers have no meaning beyond the check. */
export function testBody(tensor: boolean, nx = 4, ny = 3, nz = 3): { cells: SolidCells; held: Uint8Array } {
  const mx = 2 * nx + 1, my = 2 * ny + 1, mz = 2 * nz + 1, id = (i: number, j: number, k: number): number => i + mx * (j + my * k), nodes = new Float64Array(3 * mx * my * mz), conn: number[] = [];
  for (let k = 0; k < mz; k++) for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) nodes.set([0.5 * i, 0.4 * j + 0.03 * i, 0.3 * k], 3 * id(i, j, k));
  const six = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]], ends = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const t of six) {
    const c = t.map((b) => [2 * (i + (b & 1)), 2 * (j + ((b >> 1) & 1)), 2 * (k + (b >> 2))]);
    conn.push(...c.map((x) => id(x[0]!, x[1]!, x[2]!)), ...ends.map(([a, b]) => id((c[a!]![0]! + c[b!]![0]!) / 2, (c[a!]![1]! + c[b!]![1]!) / 2, (c[a!]![2]! + c[b!]![2]!) / 2)));
  }
  for (let j = 1; j < my; j += 2) nodes[3 * id(mx - 1, j, 1)]! += 0.06;   // curved sides at one end
  const nc = conn.length / 10, E = new Float64Array(nc), nu = new Float64Array(nc), of = new Int32Array(nc).fill(-1);
  for (let e = 0; e < nc; e++) { E[e] = e % 5 ? 2 : 7; nu[e] = e % 3 ? 0.3 : 0.2; if (tensor && e % 4 === 1) of[e] = 0; }
  const D = new Float64Array(36), c = [3, 1.2, 0.9, 2.6, 2.2, 0.8, 0.9, 1.1]; D.set([c[0]!, c[1]!, 1, 0.1, 0, 0], 0); D.set([c[1]!, c[3]!, 0.7, 0, 0.1, 0], 6); D.set([1, 0.7, c[4]!, 0, 0, 0.1], 12); D.set([0.1, 0, 0, c[5]!, 0.05, 0], 18); D.set([0, 0.1, 0, 0.05, c[6]!, 0], 24); D.set([0, 0, 0.1, 0, 0, c[7]!], 30);
  const cells = solidCells({ mesh: { nodes, cells: { type: 'tet10', conn: Int32Array.from(conn), domain: new Int32Array(nc) } } as never, mask: new Uint8Array(nc).fill(1), E, nu, ...(tensor ? { of, laws: [{ D, beta: Float64Array.of(1, 1, 1, 0, 0, 0) }] } : {}) });
  const held = new Uint8Array(3 * cells.nn); for (let v = 0; v < cells.nn; v++) { if (cells.X[3 * v] === 0) held.fill(1, 3 * v, 3 * v + 3); else if (cells.X[3 * v + 2] === 0) held[3 * v + 2] = 1; }
  return { cells, held };
}

/** one cycle of the device against the same in 64 bit, relative difference */
export async function cycleError(kit: Kit, cells: SolidCells, held: Uint8Array, last?: number, signal?: AbortSignal | null): Promise<number> {
  const H = hierarchy(cells, held, last), G = new SolidOnGpu(kit, cells, held, H, signal);
  try {
    await G.setup(); const r = Float64Array.from(held, (h, i) => (h ? 0 : Math.sin(1 + 0.37 * i))), z = await G.cycle(r), y = cycle64(cells, H, G.tops, r);
    let d = 0, s = 0; for (let i = 0; i < z.length; i++) { d += (z[i]! - y[i]!) ** 2; s += y[i]! ** 2; } return Math.sqrt(d / s);
  } finally { G.free(); }
}

const passed = new WeakMap<Kit, Set<boolean>>();
/** Once per device and kind of model: false and no further use when the device computes a cycle differently. */
export async function checkKit(kit: Kit, tensor: boolean, signal?: AbortSignal | null): Promise<boolean> {
  let p = passed.get(kit); if (!p) passed.set(kit, (p = new Set())); if (p.has(tensor)) return true;
  await kit.prepare(kernels(tensor), signal);
  const { cells, held } = testBody(tensor), e = await cycleError(kit, cells, held, 24, signal);
  if (e < 1e-4) { p.add(tensor); return true; }
  refuseGpu('the graphics processor computed a test wrongly'); return false;
}
