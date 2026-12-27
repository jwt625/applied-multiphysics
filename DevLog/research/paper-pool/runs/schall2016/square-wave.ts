// SPDX-License-Identifier: GPL-3.0-or-later
// Rise time of a linear system driven by an endless square wave, read behind a high-pass filter. Sum over the odd
// harmonics of the wave; the answer of the system comes from its step response.
import { transfer, type Curve } from '../shared-heat/step-response.ts';

const HARMONICS = 1200, POINTS = 6000;
export interface Trace { time: number; sag: number }   // 10 to 90 % time in s; share of the swing lost again before the next edge
/** `order`: 0 no filter, 1 one RC stage, 2 Butterworth. `fc`: lower cutoff (3 dB) in Hz. */
export function squareWave(c: Curve, f: number, fc: number, order: 0 | 1 | 2): Trace {
  const y = new Float64Array(POINTS);                  // one half period after the edge upward; the other half is its negative
  for (let j = 0; j < HARMONICS; j++) {
    const n = 2 * j + 1, w = 2 * Math.PI * f * n, [a, b] = transfer(c, w), s = (n * f) / fc;
    // filter: i s/(1 + i s) or (i s)^2/(1 + i s sqrt2 + (i s)^2)
    const [hr, hi] = order === 0 ? [1, 0] : order === 1 ? [s * s / (1 + s * s), s / (1 + s * s)]
      : (() => { const d = 1 - s * s, e = Math.SQRT2 * s, q = d * d + e * e; return [-s * s * d / q, s * s * e / q]; })();
    const re = a * hr! - b * hi!, im = a * hi! + b * hr!, g = 4 / (Math.PI * n);
    for (let i = 0; i < POINTS; i++) { const p = (Math.PI * n * i) / (POINTS - 1); y[i]! += g * (re * Math.sin(p) + im * Math.cos(p)); }
  }
  const top = Math.max(...y), h = 1 / (2 * f * (POINTS - 1));
  if (!(y[0]! < -0.8 * top)) throw new Error('the signal is past 10 % before the edge');
  const at = (v: number): number => { const i = y.findIndex((x) => x >= v); return (i - 1 + (v - y[i - 1]!) / (y[i]! - y[i - 1]!)) * h; };
  return { time: at(0.8 * top) - at(-0.8 * top), sag: (top - y[POINTS - 1]!) / (2 * top) };
}
/** Step response 1 - exp(-t/tau) in short straight pieces, for the known answers. */
export const onePole = (tau: number): Curve => { const t = Array.from({ length: 4001 }, (_, i) => (i * 20 * tau) / 4000); return { t, y: t.map((x) => 1 - Math.exp(-x / tau)), final: 1 }; };
