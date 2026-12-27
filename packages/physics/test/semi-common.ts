// SPDX-License-Identifier: GPL-3.0-or-later
// Models of the semiconductor tests: thin 2D strips for one-dimensional devices, and helpers.
import { prepareRun, runStudy } from '../src/index.ts';

export type Any = any;
export interface Strip {
  /** pieces along x: length (um), donors and acceptors (1/cm^3) */
  parts: Array<[number, number, number]>;
  h: number; height?: number; V?: number; override?: Any; T?: number; ref?: string; settings?: Any; refine?: Any[];
}
/** Strip of doped pieces; contacts 'a' (left, at V) and 'c' (right, 0 V). Lengths in um. */
export function strip(o: Strip): Any {
  const H = o.height ?? 2 * o.h, doping: Any[] = [], features: Any[] = [];
  let x = 0;
  o.parts.forEach(([L, d, a], k) => {
    features.push({ id: `r${k}`, type: 'rect', settings: { center: { value: [x + L / 2, H / 2], unit: 'um' }, size: { value: [L, H], unit: 'um' } } });
    if (d || !a) doping.push({ select: [`dom:r${k}`], type: 'donor', N: { value: d, unit: '1/cm^3' } });
    if (a) doping.push({ select: [`dom:r${k}`], type: 'acceptor', N: { value: a, unit: '1/cm^3' } });
    x += L;
  });
  const all = o.parts.map((_, k) => `dom:r${k}`);
  return {
    schema: 'amp-spec/0', id: 'strip', title: 'strip', geometry: { dim: 2, features },
    materials: [{ id: 'si', ...(o.ref ? { ref: o.ref } : {}), T: { value: o.T ?? 300, unit: 'K' }, override: o.override ?? { eps_r: 11.7 }, select: all }],
    physics: [{ id: 'sd', type: 'semiconductor', select: all, settings: { doping, ...o.settings }, bcs: [
      { id: 'a', type: 'contact', select: ['bnd:r0.left'], settings: { V: { value: o.V ?? 0, unit: 'V' } } },
      { id: 'c', type: 'contact', select: [`bnd:r${o.parts.length - 1}.right`], settings: { V: '0 V' } }] }],
    mesh: { size: { hmax: { value: o.h, unit: 'um' } }, ...(o.refine ? { refine: o.refine } : {}) },
    studies: [{ id: 'st', type: 'stationary', physics: ['sd'] }],
  };
}
export const solve = async (spec: Any, o: Any = {}): Promise<Any> => runStudy(await prepareRun({ spec, ...o } as Any));
export const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);
/** Richardson value of three nested results (ratio 2) with the observed order; the finest when the order is not between 0.5 and 4. */
export function richardson(v: readonly number[]): number {
  const [a, b, c] = v.slice(-3) as [number, number, number], p = Math.log2((a - b) / (b - c));
  return p > 0.5 && p < 4 ? c + (c - b) / (2 ** p - 1) : c;
}
