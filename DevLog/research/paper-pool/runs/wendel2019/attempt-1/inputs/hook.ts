// SPDX-License-Identifier: GPL-3.0-or-later
// Resonances of a line whose capacitance per length changes along its path. The engine gives the capacitance of the
// sections (line along a: C_a_a, at 45 degrees: C_m_m, along c: C_c_c, without crystal: C_v_v; half of the line each).
// Voltage and current are followed exactly through short uniform pieces, from the shorted end to the open end.

import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

const EPS0 = 8.8541878128e-12, MU0 = 1.25663706212e-6, STEPS = 64;
interface Piece { len: number; C: number; L: number }

/** nth frequency (Hz) with zero voltage at the first piece and zero current after the last: total phase (2n - 1) pi/2. */
export function resonance(path: Piece[], n: number): number {
  const total = path.reduce((s, p) => s + p.len * Math.sqrt(p.L * p.C), 0), z0 = Math.sqrt(path[0]!.L / path[0]!.C);
  const phase = (f: number): number => {
    let V = 0, J = 1, sum = 0;
    for (const p of path) {
      const t = 2 * Math.PI * f * p.len * Math.sqrt(p.L * p.C), Z = Math.sqrt(p.L / p.C) / z0, c = Math.cos(t), s = Math.sin(t);
      const V2 = V * c + Z * J * s, J2 = J * c - (V / Z) * s;
      sum += Math.atan2(V2 * J - J2 * V, J2 * J + V2 * V);   // angle turned in this piece
      V = V2; J = J2;
    }
    return sum;
  };
  let lo = 0, hi = (2 * n) / (4 * total) * 2;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (phase(m) < ((2 * n - 1) * Math.PI) / 2) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

export const extract: Hook['extract'] = (sol, c) => {
  const get = (k: string): number => sol.scalars[`C_${k}_${k}`]!.value * 2;
  const q = (k: string): number => { const v = Number(c.params[k]); if (!Number.isFinite(v)) throw new Error(`the setup gives no number for '${k}'`); return v; };
  const Ca = get('a'), Cm = get('m'), Cc = get('c'), L = (EPS0 * MU0) / get('v');
  // parabola in x = cos^2(t) through x = 1 (along a), 1/2 and 0 (along c)
  const C = (x: number): number => Ca * x * (2 * x - 1) + 4 * Cm * x * (1 - x) + Cc * (1 - x) * (1 - 2 * x);
  const path: Piece[] = [];
  const straight = (len: number, x: number): void => { for (let i = 0; i < STEPS && len > 0; i++) path.push({ len: len / STEPS, C: C(x), L }); };
  const bend = (angle: number): void => { for (let i = 0; i < STEPS && q('rb') > 0; i++) path.push({ len: (q('rb') * angle) / STEPS, C: C(Math.cos((angle * (i + 0.5)) / STEPS) ** 2), L }); };
  straight(q('s1'), 1); bend(Math.PI); straight(q('s2'), 1); bend(Math.PI); straight(q('s3'), 1);
  bend(Math.PI / 2); straight(q('s4'), 0); bend(Math.PI / 2); straight(q('s5'), 1);
  const scale = (q('l') * 1e-3) / path.reduce((s, p) => s + p.len, 0);
  for (const p of path) p.len *= scale;
  if (sol.scalars.C_p_p) {   // metal plate above the last part of the line: ratio of the sections with and without it
    let left = q('l_plate') * 1e-3;
    const rC = get('p') / Ca, rL = get('v') / get('q');
    for (let i = path.length - 1; i >= 0 && left > 0; i--) {
      const p = path[i]!, under = Math.min(left, p.len);
      left -= p.len;
      const cover = { len: under, C: p.C * rC, L: p.L * rL };
      if (under < p.len) path.splice(i, 1, { ...p, len: p.len - under }, cover); else path[i] = cover;
    }
  }
  if (q('end') < 0) path.reverse();
  const f1 = resonance(path, 1);
  if (c.id === 'C_a') return Ca * 1e12;
  if (c.id === 'C_45') return Cm * 1e12;
  if (c.id === 'C_c') return Cc * 1e12;
  if (c.id === 'L') return L * 1e9;
  if (c.id === 'quarters') return 4 * f1 * path.reduce((s, p) => s + p.len * Math.sqrt(p.L * p.C), 0);
  return (c.id === 'f17' ? resonance(path, 9) : f1) / 1e9;
};
