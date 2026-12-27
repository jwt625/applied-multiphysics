// One-dimensional thickness modes of a layered free-free plate, no engine import (the "simple formula" of this run).
// In a layer u = A cos(phi), T = -Z w A sin(phi), dphi = w t / v, Z = rho v. At an interface u and T are continuous:
// tan(phi') = (Z / Z') tan(phi), same quadrant. The phase at the far face grows monotonically with frequency and equals
// n pi at the n-th mode, so mode n is a root of a monotonic function and none can be missed.
export interface Layer { t: number; rho: number; c: number; piezo?: { e: number; eps: number } }   // c: stiffened for the piezo layer (D = 0)
const cont = (phi: number, r: number) => { const q = Math.round(phi / Math.PI); const d = phi - q * Math.PI; return q * Math.PI + Math.atan2(r * Math.sin(d), Math.cos(d)); };
export function phase(L: Layer[], f: number): number {
  let phi = 0, Zp = 0;
  for (const l of L) { const v = Math.sqrt(l.c / l.rho), Z = l.rho * v; if (Zp) phi = cont(phi, Zp / Z); phi += (2 * Math.PI * f * l.t) / v; Zp = Z; }
  return phi;
}
const bisect = (g: (x: number) => number, a: number, b: number) => { const s = Math.sign(g(a)); for (let i = 0; i < 100; i++) { const m = 0.5 * (a + b); if (m === a || m === b) break; if (Math.sign(g(m)) === s) a = m; else b = m; } return 0.5 * (a + b); };
/** open circuit (D = 0): modes n with frequency in [lo, hi] */
export function openModes(L: Layer[], lo: number, hi: number): Array<{ n: number; f: number }> {
  const out = [];
  for (let n = Math.ceil(phase(L, lo) / Math.PI); n <= Math.floor(phase(L, hi) / Math.PI); n++) out.push({ n, f: bisect((f) => phase(L, f) - n * Math.PI, lo * 0.99, hi * 1.01) });
  return out;
}
/** short circuit determinant: unknowns u0 and D; conditions T(end) = 0 and V = int (D / eps - (e / eps) du/dy) dy = 0 */
function shortDet(L: Layer[], f: number): number {
  const w = 2 * Math.PI * f;
  const run = (u0: number, D: number) => {
    let u = u0, T = 0, V = 0;
    for (const l of L) {
      const v = Math.sqrt(l.c / l.rho), Z = l.rho * v, h = l.piezo ? l.piezo.e / l.piezo.eps : 0, a = (w * l.t) / v, uin = u;
      let F = T + h * D;                      // F = c^D du/dy = T + h D
      const u1 = u * Math.cos(a) + (F / (Z * w)) * Math.sin(a); F = F * Math.cos(a) - Z * w * u * Math.sin(a);
      u = u1; T = F - h * D;
      if (l.piezo) V += (D / l.piezo.eps) * l.t - h * (u - uin);
    }
    return [T, V] as const;
  };
  const a = run(1, 0), b = run(0, 1e10 * 1e-12);
  return a[0] * b[1] - b[0] * a[1];
}
/** short circuit: scan with `steps` points per open-circuit spacing, for the check and the labelled variant */
export function shortModes(L: Layer[], lo: number, hi: number, steps = 400): number[] {
  const nOpen = Math.max(1, (phase(L, hi) - phase(L, lo)) / Math.PI), N = Math.ceil(nOpen * steps), out: number[] = [];
  let a = lo, ga = shortDet(L, a);
  for (let i = 1; i <= N; i++) { const b = lo + ((hi - lo) * i) / N, gb = shortDet(L, b); if (ga * gb < 0) out.push(bisect((f) => shortDet(L, f), a, b)); a = b; ga = gb; }
  return out;
}
