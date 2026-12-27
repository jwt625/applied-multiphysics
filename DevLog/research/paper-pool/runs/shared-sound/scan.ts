// SPDX-License-Identifier: GPL-3.0-or-later
// Sound pressure at chosen points against frequency, on one mesh. Exact series for a cylinder and a line source.
// Gap: a study cannot hold a dense frequency list (every field of every frequency stays in memory), nor search for peaks.

import { evaluateExpression, resolveParams } from '../../../../../packages/spec/src/index.ts';
import type { Mesh, Spec } from '@amp/spec/types';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { sample } from '../../../../../packages/post/src/index.ts';

export type Json = Record<string, any>;
export type Cx = [number, number];
/** Value of an expression in the model parameters, SI. */
export const value = (model: Json, e: string): number => evaluateExpression(e, resolveParams(model.params).scope).si;

/** Pressure at `points` (m) for every frequency (Hz): out[frequency][point]. */
export async function pressures(model: Json, mesh: Mesh, freqs: number[], points: number[][], batch = 6): Promise<Cx[][]> {
  const ctx = await prepareRun({ spec: structuredClone(model), studyId: 's', hFactor: 4 });   // its coarse mesh is replaced by the given one
  const out: Cx[][] = [];
  for (let i = 0; i < freqs.length; i += batch) {
    const f = freqs.slice(i, i + batch), study = { ...ctx.study, settings: { ...(ctx.study as Json).settings, values: f.map((x) => ({ value: x, unit: 'Hz' })) } };
    const sol = await runStudy({ ...ctx, mesh, study, spec: ctx.spec as Spec } as Parameters<typeof runStudy>[0]);
    f.forEach((_, s) => {
      const [re, im] = ['p_re', 'p_im'].map((n) => sample(sol, n, points, { mesh, step: s })) as [Float64Array, Float64Array];
      if (re.some((x) => !Number.isFinite(x))) throw new Error('a point lies outside the model');
      out.push(points.map((_p, k) => [re[k]!, im[k]!]));
    });
  }
  return out;
}

export const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const div = (a: Cx, b: Cx): Cx => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
export const abs = (a: Cx): number => Math.hypot(a[0], a[1]);
/** Frequencies from `lo` to `hi`, both included. */
export const range = (lo: number, hi: number, step: number): number[] => Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);

// Bessel functions of whole order by the integral over one period (exact to rounding for these arguments).
export function bessel(n: number, x: number): Cx {
  // J_n by the periodic trapezoid rule; Y_n from the standard integral, split at s = t/(1-t)
  const N = 400;
  let J = 0;
  for (let i = 0; i < N; i++) { const t = (2 * Math.PI * i) / N; J += Math.cos(n * t - x * Math.sin(t)); }
  J /= N;
  let a = 0, b = 0;
  const M = 4000;
  for (let i = 0; i < M; i++) { const t = (Math.PI * (i + 0.5)) / M; a += Math.sin(x * Math.sin(t) - n * t); }
  for (let i = 0; i < M; i++) { const s = (12 * (i + 0.5)) / M; b += (Math.exp(n * s) + (n % 2 ? -1 : 1) * Math.exp(-n * s)) * Math.exp(-x * Math.sinh(s)); }
  return [J, a / M - (b * 12) / M / Math.PI];
}

/** Total pressure of a plane wave exp(-j k x) on a hard cylinder of radius R at the origin, at (x, y). Exact series. */
export function hardCylinder(k: number, R: number, x: number, y: number): Cx {
  const r = Math.hypot(x, y), th = Math.atan2(y, x), out: Cx = [Math.cos(k * x), -Math.sin(k * x)], N = Math.ceil(k * R + 12);
  const H = (n: number, z: number): Cx => { const b = bessel(n, z); return [b[0], -b[1]]; };   // outgoing for exp(+j omega t)
  for (let n = 0; n <= N; n++) {
    const h = H(n, k * R), m: Cx = n ? H(n - 1, k * R) : [0, 0], h1 = n ? h : H(1, k * R);
    const d: Cx = n ? [m[0] - (n / (k * R)) * h[0], m[1] - (n / (k * R)) * h[1]] : [-h1[0], -h1[1]];
    const w = (n ? 2 : 1) * Math.cos(n * th), i: Cx = ([[1, 0], [0, -1], [-1, 0], [0, 1]] as Cx[])[n % 4]!;
    const t = mul(mul(i, div([-d[0], 0], d)), H(n, k * r));
    out[0] += w * t[0]; out[1] += w * t[1];
  }
  return out;
}
/** Pressure at distance r of a circle of radius r0 that moves with normal velocity v in open air, exp(+j omega t). */
export function lineSource(k: number, r0: number, r: number, rho: number, c: number, v = 1): Cx {
  const a = bessel(1, k * r0), b = bessel(0, k * r);
  return mul(div([0, rho * c * v], [a[0], -a[1]]), [b[0], -b[1]]);
}
/** Reflected power from the pressures at the farther and the nearer front microphone, s apart, exp(+j omega t). */
export function reflected(far: Cx, near: Cx, k: number, s: number): number {
  const H = div(far, near), a = mul(H, [Math.cos(k * s), -Math.sin(k * s)]), b = mul(H, [Math.cos(k * s), Math.sin(k * s)]);
  return (abs([a[0] - 1, a[1]]) / abs([1 - b[0], -b[1]])) ** 2;
}
/** Mean of y over x between lo and hi, trapezoid rule, ends interpolated. */
export function bandMean(x: number[], y: number[], lo: number, hi: number): number {
  const at = (q: number): number => { const i = Math.min(x.length - 2, Math.max(0, x.findIndex((v) => v >= q - 1e-9) - 1)); return y[i]! + ((y[i + 1]! - y[i]!) * (q - x[i]!)) / (x[i + 1]! - x[i]!); };
  const p: Array<[number, number]> = [[lo, at(lo)], ...x.flatMap((v, i): Array<[number, number]> => (v > lo + 1e-9 && v < hi - 1e-9 ? [[v, y[i]!]] : [])), [hi, at(hi)]];
  return p.slice(1).reduce((s, q, i) => s + 0.5 * (q[1] + p[i]![1]) * (q[0] - p[i]![0]), 0) / (hi - lo);
}
