// SPDX-License-Identifier: GPL-3.0-or-later
// Gaussian beam of the plane (a sheet beam, uniform along z), time convention exp(+j omega t), waist w0 at the focus:
//   u = U0 Q^(-1/2) exp(-j k s - t^2 / (w0^2 Q)),  Q = 1 - j s / s0,  s0 = k w0^2 / 2,
// s along the beam and t across it, from the focus. Solution of the paraxial equation; its error against the wave
// equation is of the order (2 / (k w0))^2.

import type { Spec } from '@amp/spec/types';
import { dimOf } from '@amp/spec';
import { q } from '../common/ctx.ts';
import { csqrtOut, type Cx } from './kernel.ts';

export interface Beam { amp: number; w0: number; x: number; y: number; dir: number }

export function beamOf(spec: Spec, id: string, s: Record<string, unknown>, unit: string): Beam {
  const a = s.amplitude, u = typeof a === 'object' && a !== null && 'unit' in a ? String((a as { unit: string }).unit) : null, f = s.focus as [unknown, unknown];
  if (u && dimOf(u).join() !== dimOf(unit).join()) throw new Error(`${id}.incoming.amplitude: unit '${u}' is not ${unit}`);
  return { amp: q(spec, a, `${id}.incoming.amplitude`), w0: q(spec, s.waist, `${id}.incoming.waist`), x: q(spec, f[0], `${id}.incoming.focus[0]`), y: q(spec, f[1], `${id}.incoming.focus[1]`), dir: s.direction !== undefined ? q(spec, s.direction, `${id}.incoming.direction`) : 0 };
}

export function beamReasons(id: string, s: { center?: unknown }, planeWave: boolean): string[] {
  const out: string[] = [];
  if (s.center !== undefined) out.push(`scattering '${id}': an incoming beam belongs to a straight side; leave center out`);
  if (planeWave) out.push(`scattering '${id}': an incoming beam together with a plane wave is not solved; use two studies`);
  return out;
}

const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];

/** Field and gradient of the beam at (x, y) for the wavenumber k. */
export function beamAt(b: Beam, k: number, x: number, y: number): { u: Cx; gx: Cx; gy: Cx } {
  const c = Math.cos(b.dir), sn = Math.sin(b.dir), s = (x - b.x) * c + (y - b.y) * sn, t = -(x - b.x) * sn + (y - b.y) * c;
  const z = (2 * s) / (k * b.w0 * b.w0), d = 1 + z * z, inv: Cx = [1 / d, z / d];   // 1 / Q
  const g = (t * t) / (b.w0 * b.w0), e = b.amp * Math.exp(-g * inv[0]), ph = -k * s - g * inv[1];
  // Q^(-1/2) with a positive real part: conjugate of the root with Im <= 0 of conj(1 / Q)
  const r = csqrtOut([inv[0], -inv[1]]), root: Cx = r[0] < 0 ? [-r[0], r[1]] : [r[0], -r[1]];
  const u = mul([e * Math.cos(ph), e * Math.sin(ph)], root);
  // d/ds: -j k + (j / s0) (1 / (2 Q) - t^2 / (w0^2 Q^2)); d/dt: -2 t / (w0^2 Q)
  const inv2 = mul(inv, inv), js0 = 2 / (k * b.w0 * b.w0), v: Cx = [inv[0] / 2 - g * inv2[0], inv[1] / 2 - g * inv2[1]];
  const ds = mul(u, [-js0 * v[1], -k + js0 * v[0]]), f = (-2 * t) / (b.w0 * b.w0), dt = mul(u, [f * inv[0], f * inv[1]]);
  return { u, gx: [ds[0] * c - dt[0] * sn, ds[1] * c - dt[1] * sn], gy: [ds[0] * sn + dt[0] * c, ds[1] * sn + dt[1] * c] };
}
