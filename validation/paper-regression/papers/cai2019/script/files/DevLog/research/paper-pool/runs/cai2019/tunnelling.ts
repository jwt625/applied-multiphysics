// First-order leakage from the bound mode of the rib on endless oxide: the evanescent field in the oxide is split into
// plane waves along x; each is matched exactly (both polarisations) to the uniaxial substrate, optic axis along z.
// No absorbing layer and no leaky eigenvalue enter. Error of order exp(-2 gamma t) of the field.
import { add, sub, mul, div, sc, abs, sqrt, type C } from './exact.ts';
type Any = any;
type V = [C, C, C];
const Z: C = [0, 0], r = (x: number): C => [x, 0];
const cross = (a: V, b: V): V => [sub(mul(a[1], b[2]), mul(a[2], b[1])), sub(mul(a[2], b[0]), mul(a[0], b[2])), sub(mul(a[0], b[1]), mul(a[1], b[0]))];
const conj = (a: C): C => [a[0], -a[1]];
function solveLin(A: C[][], b: C[]): C[] {
  const n = b.length, M = A.map((q, i) => [...q, b[i]!]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (abs(M[k]![i]!) > abs(M[p]![i]!)) p = k;
    [M[i], M[p]] = [M[p]!, M[i]!];
    for (let k = 0; k < n; k++) { if (k === i) continue; const f = div(M[k]![i]!, M[i]![i]!); for (let j = i; j <= n; j++) M[k]![j] = sub(M[k]![j]!, mul(f, M[i]![j]!)); }
  }
  return M.map((q, i) => div(q[n]!, q[i]!));
}
/** Quadratic least-squares value at (x, y) from the nearest centroid samples. */
function fit(P: Array<[number, number, number, number]>, x: number, y: number, comp: 2 | 3): number {
  const near = P.map((p) => [(p[0] - x) ** 2 + (p[1] - y) ** 2, p] as const).filter((q) => q[0] < 0.04).sort((a, b) => a[0] - b[0]).slice(0, 24);
  const A = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => Z)), b = Array.from({ length: 6 }, () => Z);
  const h = Math.sqrt(near.at(-1)![0]);
  for (const [, p] of near) { const u = (p[0] - x) / h, v = (p[1] - y) / h, f = [1, u, v, u * u, u * v, v * v]; for (let i = 0; i < 6; i++) { b[i] = add(b[i]!, r(f[i]! * p[comp])); for (let j = 0; j < 6; j++) A[i]![j] = add(A[i]![j]!, r(f[i]! * f[j]!)); } }
  return solveLin(A, b)[0]![0];
}
export function tunnel(b: Any, tBox: number, depth: number, lambda: number): { loss_dB_per_cm: number; share_s_to_y: number } {
  const ETA = 376.730313668, k0 = 2 * Math.PI / lambda, beta = b.neff * k0, m = b.ctx.mesh, X = m.nodes;
  const f = (n: string) => b.sol.fields.find((q: Any) => q.name === n && q.step === b.k).data;
  const Ey = f('Ey'), Hy = f('Hy'), npc = m.cells.conn.length / m.cells.domain.length;
  const P: Array<[number, number, number, number]> = [];
  let xMax = 0;
  for (let c = 0; c < m.cells.domain.length; c++) {
    let x = 0, y = 0; for (let a = 0; a < 3; a++) { const n = m.cells.conn[npc * c + a]; x += X[2 * n] * 1e6 / 3; y += X[2 * n + 1] * 1e6 / 3; }
    if (y < -0.02 && y > -depth - 0.25) { P.push([x, y, Ey[c], Hy[c] * ETA], [-x, y, -Ey[c], Hy[c] * ETA]); xMax = Math.max(xMax, x); }
  }
  const dx = 0.05, N = Math.floor((xMax - 0.1) / dx), ey: number[] = [], hy: number[] = [];
  for (let i = 0; i <= N; i++) { const near = P.filter((p) => Math.abs(p[0] - i * dx) < 0.2); ey.push(fit(near, i * dx, -depth, 2)); hy.push(fit(near, i * dx, -depth, 3)); }
  const { no, ne, nox } = b, dk = 0.05;
  let sum = 0, sumS = 0;
  const flux = (kx: number, aS: C, aP: C): number => {
    const kt2 = kx * kx + beta * beta, g = Math.sqrt(kt2 - (k0 * nox) ** 2);
    const wave = (pol: number, ky: C): [V, V] => {
      const k: V = [r(kx), ky, r(beta)], u: V = [r(beta), Z, r(-kx)], w = cross(k, u);
      return pol === 0 ? [u, w.map((q) => sc(q, 1 / k0)) as V] : [w.map((q) => sc(q, -1 / (k0 * nox * nox))) as V, u];
    };
    const down = (q: number): C => (q > 0 ? r(-Math.sqrt(q)) : [0, Math.sqrt(-q)]);
    const kyo = down((k0 * no) ** 2 - kt2), kye = down(ne * ne * (k0 * k0 - (beta / no) ** 2) - kx * kx);
    const o = (ky: C): [V, V] => { const k: V = [r(kx), ky, r(beta)], E: V = [ky, r(-kx), Z]; return [E, cross(k, E).map((q) => sc(q, 1 / k0)) as V]; };
    const e = (ky: C): [V, V] => { const k: V = [r(kx), ky, r(beta)], h: V = [ky, r(-kx), Z], w = cross(k, h); return [[sc(w[0], -1 / (k0 * no * no)), sc(w[1], -1 / (k0 * no * no)), sc(w[2], -1 / (k0 * ne * ne))], h]; };
    const tan = (q: [V, V]) => [q[0][0], q[0][2], q[1][0], q[1][2]];
    const i1 = tan(wave(0, [0, g])), i2 = tan(wave(1, [0, g])), R1 = tan(wave(0, [0, -g])), R2 = tan(wave(1, [0, -g])), T1 = tan(o(kyo)), T2 = tan(e(kye));
    const d = Math.exp(-g * (tBox - depth));
    const rhs = i1.map((_, i) => sc(add(mul(aS, i1[i]!), mul(aP, i2[i]!)), d));
    const s = solveLin(rhs.map((_, i) => [T1[i]!, T2[i]!, sc(R1[i]!, -1), sc(R2[i]!, -1)]), rhs);
    const F = T1.map((_, i) => add(mul(s[0]!, T1[i]!), mul(s[1]!, T2[i]!)));  // Ex Ez hx hz
    return -0.5 * sub(mul(F[1]!, conj(F[2]!)), mul(F[0]!, conj(F[3]!)))[0] / ETA; // -(Ez hx* - Ex hz*)
  };
  for (let kx = dk / 2; kx < k0 * no; kx += dk) {
    let H = 0, E = 0; // Hy even: 2 int cos; Ey odd: 2 j int sin
    for (let i = 0; i <= N; i++) { const w = (i === 0 || i === N ? 0.5 : 1) * dx * 2; H += w * hy[i]! * Math.cos(kx * i * dx); E += w * ey[i]! * Math.sin(kx * i * dx); }
    const kt2 = kx * kx + beta * beta, aS: C = [H * k0 / kt2, 0], aP: C = [0, -E * k0 * nox * nox / kt2];
    sum += 2 * dk / (2 * Math.PI) * flux(kx, aS, aP);
    sumS += 2 * dk / (2 * Math.PI) * flux(kx, aS, Z);
  }
  const Pmode = 2 * b.sol.scalars[`powerW_${b.k}`].value;  // W for the half window -> full
  // sum has V^2 um / ohm per length; 1e-6 m
  const alpha = sum * 1e-6 / Pmode;  // 1/m, power
  return { loss_dB_per_cm: alpha * 10 / Math.LN10 / 100, share_s_to_y: sumS / sum };
}
