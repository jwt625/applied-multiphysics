// SPDX-License-Identifier: GPL-3.0-or-later
// Closed forms and model builders for the periodic-solid tests. Material values are test inputs, not material data.
import { prepareRun, runStudy } from '../src/index.ts';
import type { BlochSolution, SolidBands } from '../src/elastic/bloch.ts';

const q = (v: number | number[], unit: string) => ({ value: v, unit });
export type Iso = { E: number; nu: number; rho: number };
export const speeds = ({ E, nu, rho }: Iso) => ({ cL: Math.sqrt((E * (1 - nu)) / ((1 + nu) * (1 - 2 * nu)) / rho), cT: Math.sqrt(E / (2 * (1 + nu)) / rho), cPlate: Math.sqrt(E / (1 - nu * nu) / rho) });

const over = (m: Iso) => ({ E: q(m.E, 'Pa'), nu: m.nu, rho: q(m.rho, 'kg/m^3') });
export const path = (...ks: number[][]) => ({ type: 'bands', settings: { kPath: ks.map((k, i) => ({ label: `P${i}`, k })), interpolate: 0 } });

/** 2D cell of layers side by side along x (one = homogeneous), height b in y. */
export function cell2d(o: { layers: Array<{ d: number; m: Iso | string }>; b: number; h: number; py?: boolean; model?: string; bcs?: unknown[]; study: { type: string; settings: Record<string, unknown> }; n: number; materials?: unknown[]; crystals?: unknown; kx?: number; ky?: number }): Record<string, unknown> {
  const ids = o.layers.map((_, i) => `l${i}`);
  let x = 0;
  const features = o.layers.map((l, i) => { const f = { id: ids[i], type: 'rect', settings: { center: q([x + l.d / 2, o.b / 2], 'm'), size: q([l.d, o.b], 'm') } }; x += l.d; return f; });
  const k = (v?: number) => (v === undefined ? {} : { settings: { k: v } });
  return {
    schema: 'amp-spec/0', id: 'cell', title: 'cell', geometry: { dim: 2, features },
    materials: o.materials ?? o.layers.map((l, i) => ({ id: `m${i}`, override: over(l.m as Iso), select: [`dom:l${i}`] })),
    physics: [{ id: 's', type: 'elastic', select: ids.map((i) => `dom:${i}`), settings: { model: o.model ?? 'plane-strain', ...(o.crystals ? { crystals: o.crystals } : {}) },
      bcs: [{ id: 'px', type: 'periodic', select: ['bnd:l0.left', `bnd:${ids.at(-1)}.right`], ...k(o.kx) }, ...(o.py === false ? [] : [{ id: 'py', type: 'periodic', select: ids.flatMap((i) => [`bnd:${i}.bottom`, `bnd:${i}.top`]), ...k(o.ky) }]), ...(o.bcs ?? [])] }],
    mesh: { size: { hmax: q(o.h, 'm') } },
    studies: [{ id: 'st', physics: ['s'], type: o.study.type, settings: { ...o.study.settings, ...(o.study.type === 'bands' ? { nBands: o.n } : o.study.type === 'eigen' ? { nModes: o.n } : {}) } }],
  };
}

export type Run = BlochSolution & { bands: SolidBands; nodes: Float64Array; notes?: string[] };
export async function run(spec: Record<string, unknown>, hFactor = 1): Promise<Run> {
  const p = await prepareRun(spec, { hFactor }), s = await runStudy(p);
  return Object.assign(s as unknown as BlochSolution, { nodes: p.mesh.nodes, bands: (s as unknown as { wave2d: { bands: SolidBands } }).wave2d.bands });
}

/** Frequencies of plane waves of the given speeds folded into a cell with reciprocal vectors b, at reduced k. */
export function folded(b: number[][], k: number[], c: (K: number[]) => number[], n: number): number[] {
  const R = [-3, -2, -1, 0, 1, 2, 3], out: number[] = [], D = b[0]!.length;
  const go = (i: number, K: number[]): void => { if (i === b.length) { const l = Math.hypot(...K); for (const v of c(K)) out.push((v * l) / (2 * Math.PI)); return; } for (const g of R) go(i + 1, K.map((t, d) => t + (g + k[i]!) * b[i]![d]!)); };
  go(0, new Array<number>(D).fill(0));
  return out.sort((x, y) => x - y).slice(0, n);
}

/** Root of f between two points where it changes sign. */
export function root(f: (x: number) => number, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 200; i++) { const m = (a + b) / 2, fm = f(m); if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else b = m; }
  return (a + b) / 2;
}
/** Sign changes of f on a grid, refined; a jump through infinity is left out. */
export function roots(f: (x: number) => number, a: number, b: number, n: number, max: number): number[] {
  const out: number[] = [];
  let x0 = a, f0 = f(a);
  for (let i = 1; i <= n && out.length < max; i++) { const x1 = a + ((b - a) * i) / n, f1 = f(x1); if (Number.isFinite(f0) && Number.isFinite(f1) && (f0 < 0) !== (f1 < 0)) { const r = root(f, x0, x1); if (Math.abs(f(r)) < 1e-3 * (Math.abs(f0) + Math.abs(f1))) out.push(r); } x0 = x1; f0 = f1; }
  return out;
}
/** Speed of the Rayleigh wave of an isotropic half space: (2 - x)^2 = 4 sqrt(1 - x) sqrt(1 - x cT^2 / cL^2), x = (c / cT)^2. */
export const rayleigh = (m: Iso) => { const { cL, cT } = speeds(m), r = (cT / cL) ** 2; return cT * Math.sqrt(root((x) => (2 - x) ** 2 - 4 * Math.sqrt(1 - x) * Math.sqrt(1 - x * r), 0.3, 0.999999)); };
/** Rytov: cos(q d) = cos a1 cos a2 - (Z1 / Z2 + Z2 / Z1) / 2 sin a1 sin a2, a_i = w d_i / c_i, for one polarisation. */
export const rytov = (l: Array<{ d: number; c: number; rho: number }>, k: number, fMax: number, n: number): number[] => {
  const [a, b] = l as [typeof l[0], typeof l[0]], z = (a.rho * a.c) / (b.rho * b.c);
  return roots((f) => { const w = 2 * Math.PI * f, p = (w * a.d) / a.c, r = (w * b.d) / b.c; return Math.cos(p) * Math.cos(r) - 0.5 * (z + 1 / z) * Math.sin(p) * Math.sin(r) - Math.cos(2 * Math.PI * k); }, 1e-6 * fMax, fMax, 4000, n);
};
/** Rayleigh-Lamb: symmetric and antisymmetric modes of a free plate of thickness h at wavenumber k (rad/m), Hz. */
export const lamb = (m: Iso, h: number, k: number, fMax: number): number[] => {
  const { cL, cT } = speeds(m);
  // products free of poles; sin(x) / x and cos(x) of a real or imaginary x as functions of x^2
  const C = (s: number) => (s >= 0 ? Math.cos(Math.sqrt(s)) : Math.cosh(Math.sqrt(-s))), S = (s: number) => (s > 0 ? Math.sin(Math.sqrt(s)) / Math.sqrt(s) : s < 0 ? Math.sinh(Math.sqrt(-s)) / Math.sqrt(-s) : 1);
  const g = (sym: boolean) => (f: number): number => {
    const w = 2 * Math.PI * f, p2 = (w / cL) ** 2 - k * k, q2 = (w / cT) ** 2 - k * k, a = h / 2, P = p2 * a * a, Q = q2 * a * a, A = (q2 - k * k) ** 2;
    return sym ? A * C(P) * S(Q) + 4 * k * k * p2 * S(P) * C(Q) : A * S(P) * C(Q) + 4 * k * k * q2 * C(P) * S(Q);
  };
  // at w = cT k (q = 0) the forms above have no spurious root
  return [...roots(g(true), 1e-4 * fMax, fMax, 4000, 20), ...roots(g(false), 1e-4 * fMax, fMax, 4000, 20)].sort((x, y) => x - y);
};
export const worst = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let e = 0; for (let i = 0; i < b.length; i++) e = Math.max(e, Math.abs(a[i]! / b[i]! - 1)); return e; };
