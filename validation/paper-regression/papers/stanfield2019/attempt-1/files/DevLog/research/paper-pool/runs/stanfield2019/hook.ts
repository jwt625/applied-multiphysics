// SPDX-License-Identifier: GPL-3.0-or-later
// stanfield2019: (1) the written mode rule, "lowest mode of order 0 with more than half of its kinetic energy in the vertical
// motion", which the command does not have; (2) the simple estimate, a layered thin plate held at the inner radius (Ritz).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileFieldExpr, domainQuad } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

const OF: Record<string, string> = { ox_in: 'Ox', ox_out: 'Ox', clad: 'Ox', al_low: 'Al', al_top: 'Al', aln: 'AlN', core: 'SiN', pillar: 'Si' };

export const extract: Hook['extract'] = (sol, c) => {
  const m = c.mesh, f = Array.from(sol.steps!.values), only = c.id.startsWith('radial') ? ['dom:aln'] : c.id.startsWith('plate') ? ['dom:al_low'] : m.entities.domains.map((d) => d.id).filter((d) => d !== 'dom:pillar' || !!c.change?.startsWith('silicon'));
  const q = domainQuad(m, only), rho = m.entities.domains.map((d) => c.materials[OF[d.id.slice(4)]!]!.rho!);
  const list = f.map((hz, step) => {
    const [ur, uz] = ['u.r', 'u.z'].map((e) => compileFieldExpr(sol, e, { mesh: m, step }).evaluate(q.points)) as [Float64Array, Float64Array];
    let a = 0, b = 0;
    for (let i = 0; i < q.w.length; i++) { const w = q.w[i]! * q.points.x[2 * i]! * rho[m.cells.domain[q.points.cell[i]!]!]!; a += w * ur[i]! ** 2; b += w * uz[i]! ** 2; }
    return { MHz: hz / 1e6, vertical_share: b / (a + b), energy_check: a + b };
  });
  const hit = list.findIndex((x) => x.MHz > 0 && (c.id.startsWith('radial') ? x.vertical_share < 0.5 : x.vertical_share > 0.5));
  if (hit < 0) throw new Error(`no mode fits the rule: ${JSON.stringify(list)}`);
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'details'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `modes-${`${c.id}-${c.change ?? 'main'}-level${c.level}`.replace(/[^\w.=-]+/g, '_')}.json`), JSON.stringify({ chosen: hit, list }, null, 1) + '\n');
  const at = hit + (c.id === 'f_next' ? 1 : c.id === 'f_third' ? 2 : 0);
  if (at >= f.length) throw new Error('not enough modes');
  return list[at]!.MHz;
};

/** bending stiffness of a layered plate about its neutral plane, with D12, and mass per area */
function plate(layers: Array<[t: number, E: number, nu: number, rho: number]>): { D: number; Dn: number; m: number } {
  let z = 0, A = 0, S = 0, m = 0; const l = layers.map(([t, E, nu, rho]) => { const Q = E / (1 - nu * nu), z0 = z; z += t; A += Q * t; S += (Q * (z * z - z0 * z0)) / 2; m += rho * t; return { Q, nu, z0, z1: z }; });
  const c = S / A; let D = 0, Dn = 0;
  for (const x of l) { const v = (x.Q * ((x.z1 - c) ** 3 - (x.z0 - c) ** 3)) / 3; D += v; Dn += x.nu * v; }
  return { D, Dn, m };
}
export const simple: Hook['simple'] = (id, p) => {
  if (id !== 'f_first') return null;
  const g = (k: string): number => p[k]!, R = g('R'), b = R - g('u_cut'), rm = R - g('e_in') - g('w_core') - g('e_out');
  const ox = (t: number): [number, number, number, number] => [t, g('E_ox'), g('nu_ox'), g('rho_ox')];
  const base: Array<[number, number, number, number]> = [ox(g('t_ox')), [g('t_al1'), g('E_al'), g('nu_al'), g('rho_al')], [g('t_aln'), g('E_aln'), g('nu_aln'), g('rho_aln')], [g('t_al2'), g('E_al'), g('nu_al'), g('rho_al')]];
  const P = plate(base), s = g('w_core') / (R - rm), rc = s * g('rho_sin') + (1 - s) * g('rho_ox'), Ec = s * g('E_sin') + (1 - s) * g('E_ox');
  const M = plate([...base, ox(g('t_low')), [g('t_core'), Ec, g('nu_ox'), rc], ox(g('t_up'))]);
  // w = sum a_n s^(n+2), s = (r - b)/(R - b): zero height and slope at the held radius; free rim
  const n = 6, K = Array.from({ length: n }, () => new Array<number>(n).fill(0)), G = Array.from({ length: n }, () => new Array<number>(n).fill(0)), L = R - b, N = 4000;
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N, r = b + x * L, q = r > rm ? M : P, w = (r * L) / N;
    const u = Array.from({ length: n }, (_, k) => [x ** (k + 2), ((k + 2) * x ** (k + 1)) / L, ((k + 2) * (k + 1) * x ** k) / (L * L)] as const);
    for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) {
      K[a]![c]! += w * (q.D * (u[a]![2] * u[c]![2] + (u[a]![1] * u[c]![1]) / (r * r)) + (q.Dn * (u[a]![2] * u[c]![1] + u[a]![1] * u[c]![2])) / r);
      G[a]![c]! += w * q.m * u[a]![0] * u[c]![0];
    }
  }
  const solve = (rhs: number[]): number[] => { const A = K.map((x, i) => [...x, rhs[i]!]); for (let i = 0; i < n; i++) { let k = i; for (let j = i; j < n; j++) if (Math.abs(A[j]![i]!) > Math.abs(A[k]![i]!)) k = j; [A[i], A[k]] = [A[k]!, A[i]!]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j]![i]! / A[i]![i]!; for (let c = i; c <= n; c++) A[j]![c]! -= f * A[i]![c]!; } } return A.map((x, i) => x[n]! / x[i]!); };
  let v = [1, 0, 0, 0, 0, 0], lam = 0;
  const mul = (A: number[][], x: number[]): number[] => A.map((row) => row.reduce((t, y, i) => t + y * x[i]!, 0)), dot = (x: number[], y: number[]): number => x.reduce((t, z, i) => t + z * y[i]!, 0);
  for (let i = 0; i < 40; i++) { v = solve(mul(G, v)); const s1 = Math.sqrt(dot(v, mul(G, v))); v = v.map((x) => x / s1); lam = dot(v, mul(K, v)); }
  return Math.sqrt(lam) / (2 * Math.PI) / 1e6;
};
