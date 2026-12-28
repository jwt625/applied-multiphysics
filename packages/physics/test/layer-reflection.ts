// SPDX-License-Identifier: GPL-3.0-or-later
// Reflection of plane waves from an absorbing layer below a uniform elastic block: periodic sides fix the wavenumber
// along the surface and so the angle; two loads on the upper side give waves down and up, whose amplitudes are fitted.
import { rectTriMesh, nCells } from '../src/common/mesh.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { isotropic } from './piezo-waves-common.ts';

type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]], div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
function solve(A: C[][], b: C[]): C[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) { let p = c; for (let i = c; i < n; i++) if (Math.hypot(...M[i]![c]!) > Math.hypot(...M[p]![c]!)) p = i; [M[c], M[p]] = [M[p]!, M[c]!]; for (let i = 0; i < n; i++) if (i !== c) { const f = div(M[i]![c]!, M[c]![c]!); for (let j = c; j <= n; j++) M[i]![j] = sub(M[i]![j]!, mul(f, M[c]![j]!)); } }
  return M.map((r, i) => div(r[n]!, r[i]!));
}
export const steel = isotropic(2e11, 0.3, 7800);
const mu = 2e11 / 2.6, cT = Math.sqrt(mu / 7800), cL = Math.sqrt((2e11 * 0.7) / (1.3 * 0.4) / 7800);

/**
 * Amplitudes (PP, PS, SP, SS) of the waves that come back, relative to the incident wave of the same energy flow, for a
 * layer of `L` shear wavelengths with `per` second-order cells to the shear wavelength. `angle` (rad) of the shear wave;
 * beyond the critical angle no longitudinal wave travels and PP, PS, SP are NaN.
 */
export async function reflection(o: { angle: number; L: number; per: number; R0?: number; order?: number }): Promise<{ PP: number; PS: number; SP: number; SS: number; P: number; balance: number }> {
  const lam = 1e-3, f = cT / lam, w = 2 * Math.PI * f, kx = (w / cT) * Math.sin(o.angle), h = 1.5 * lam, D = h + o.L * lam, a = lam / 20;
  const ny = Math.round((D / lam) * o.per), mesh = rectTriMesh({ x: [0, a], y: [-D, 0], nx: 1, ny, order: 2 }), nc = nCells(mesh), edge = -h;
  const of = new Int32Array(nc).fill(-1), conn = mesh.cells.conn;
  for (let e = 0; e < nc; e++) { const y = (mesh.nodes[2 * conn[6 * e]! + 1]! + mesh.nodes[2 * conn[6 * e + 1]! + 1]! + mesh.nodes[2 * conn[6 * e + 2]! + 1]!) / 3; if (y < edge) of[e] = 0; }
  const qT = Math.sqrt((w / cT) ** 2 - kx * kx), kL2 = (w / cL) ** 2 - kx * kx, qL = Math.sqrt(Math.abs(kL2)), prop = kL2 > 0;
  // exp(-i (kx x + s q y)): s = -1 runs down (towards -y); an evanescent longitudinal part decays downwards
  const waves = (y: number): C[][] => {
    const e = (q: number, s: number): C => [Math.cos(q * y), -s * Math.sin(q * y)];
    const P = (s: number): C[] => (prop ? [[kx, 0] as C, [s * qL, 0] as C].map((v) => mul(v, e(qL, s))) : [[kx, 0] as C, [0, -s * qL] as C].map((v): C => mul(v, [Math.exp(-s * qL * (y + (s < 0 ? 0 : h))), 0])));
    const S = (s: number): C[] => [[s * qT, 0] as C, [-kx, 0] as C].map((v) => mul(v, e(qT, s)));
    return [P(-1), S(-1), P(1), S(1)];
  };
  const at: number[] = [];
  for (let v = 0; v < mesh.nodes.length / 2; v++) { const y = mesh.nodes[2 * v + 1]!; if (Math.abs(mesh.nodes[2 * v]!) < 1e-12 && y < -4 * a && y > edge + 0.02 * lam) at.push(v); }
  const res: C[][] = []; let balance = 0;
  for (const t of [[0, 1e6], [1e6, 0]]) {
    const s = await solvePiezoDriven({ mesh, model: 'plane-strain', solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc), matOf: new Int32Array(nc), mats: [steel], solidBcs: [{ type: 'fixed', select: ['bnd:rect.bottom'] }, { type: 'traction', select: ['bnd:rect.top'], t }], ground: [], potentials: [], terminals: [], freqs: [f],
      periodic: [{ id: 'px', select: ['bnd:rect.left', 'bnd:rect.right'], k: (kx * a) / (2 * Math.PI) }], layers: { ids: ['pml'], of, R0: o.R0 ?? 1e-6, order: o.order ?? 2 }, who: 'elastic' });
    balance = Math.max(balance, Math.abs(s.scalars.P_pml!.value / s.scalars.P_in!.value - 1));
    const re = s.fields.find((x) => x.name === 'u_re')!.data, im = s.fields.find((x) => x.name === 'u_im')!.data;
    // least squares for the four amplitudes
    const N: C[][] = Array.from({ length: 4 }, () => Array.from({ length: 4 }, (): C => [0, 0])), b: C[] = Array.from({ length: 4 }, (): C => [0, 0]);
    for (const v of at) { const g = waves(mesh.nodes[2 * v + 1]!); for (let i = 0; i < 4; i++) for (let d = 0; d < 2; d++) { const c: C = [g[i]![d]![0], -g[i]![d]![1]]; const y = mul(c, [re[2 * v + d]!, im[2 * v + d]!]); b[i] = [b[i]![0] + y[0], b[i]![1] + y[1]]; for (let j = 0; j < 4; j++) { const z = mul(c, g[j]![d]!); N[i]![j] = [N[i]![j]![0] + z[0], N[i]![j]![1] + z[1]]; } } }
    res.push(solve(N, b));
  }
  // up = R down for both loads: R = U D^-1
  const [x, y] = res as [C[], C[]], det = sub(mul(x[0]!, y[1]!), mul(y[0]!, x[1]!)), R = (i: number, j: number): number => { const n = j === 0 ? sub(mul(x[2 + i]!, y[1]!), mul(y[2 + i]!, x[1]!)) : sub(mul(x[0]!, y[2 + i]!), mul(y[0]!, x[2 + i]!)); return Math.hypot(...div(n, det)); };
  // amplitude for the energy flow along y: potentials have |u| = k, flow = rho w^3 / 2 q |A|^2 for both kinds
  const conv = prop ? Math.sqrt(qT / qL) : NaN, evan = prop ? 1 : NaN;
  return { PP: R(0, 0) * evan, PS: R(1, 0) * conv, SP: R(0, 1) / conv, SS: R(1, 1), P: Math.asin(Math.min(1, (kx * cL) / w)), balance };
}
