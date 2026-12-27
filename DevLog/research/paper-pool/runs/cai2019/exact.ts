// Exact leaky modes of a layered stack: substrate (half space) / oxide / film / air (half space), light along z.
// Fields exp(j(omega t - beta z)); s = stacking axis. TE: E along the uniform axis (eps_u). TM: H along it (eps_s, eps_z).
export type C = [number, number];
export const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
export const sc = (a: C, k: number): C => [a[0] * k, a[1] * k];
export const abs = (a: C): number => Math.hypot(a[0], a[1]);
export const sqrt = (a: C): C => { const r = abs(a), t = Math.atan2(a[1], a[0]) / 2; return [Math.sqrt(r) * Math.cos(t), Math.sqrt(r) * Math.sin(t)]; };
const exp = (a: C): C => { const e = Math.exp(a[0]); return [e * Math.cos(a[1]), e * Math.sin(a[1])]; };

/** Layer permittivities {u: uniform axis, s: stacking axis, z}. */
export interface Eps { u: number; s: number; z: number }
export interface Stack { pol: 'TE' | 'TM'; ln: Eps; ox: number; air: number; tFilm: number; tBox: number; lambda: number }

/** Dispersion function of n = n' - j kappa. leaky = false: oxide half space instead of the substrate (bound mode). */
function disp(n: C, p: Stack, leaky: boolean): C {
  const k0 = 2 * Math.PI / p.lambda, n2 = mul(n, n);
  const q2 = (e: Eps): C => (p.pol === 'TE' ? sub([e.u, 0], n2) : sc(sub([1, 0], sc(n2, 1 / e.s)), e.z)); // (k_s / k0)^2
  const w = (e: Eps) => (p.pol === 'TE' ? 1 : 1 / e.z);
  const iso = (e: number): Eps => ({ u: e, s: e, z: e });
  const I: C = [0, 1];
  // F and G = w dF/ds, starting below; decaying in oxide: exp(+g s); outgoing in the substrate: exp(+j k_s s), s -> -inf
  let F: C = [1, 0], G: C;
  const g = (e: Eps) => sqrt(sc(q2(e), -1)); // Re > 0
  if (leaky) { let k = sqrt(q2(p.ln)); if (k[0] < 0) k = sc(k, -1); G = sc(mul(I, k), k0 * w(p.ln)); }
  else G = sc(g(iso(p.ox)), k0 * w(iso(p.ox)));
  const step = (e: Eps, t: number) => {
    const k = sc(sqrt(q2(e)), k0), a = exp(mul(I, sc(k, t))), b = exp(mul(I, sc(k, -t)));
    const c = sc(add(a, b), 0.5), s = div(sub(a, b), [0, 2]), W = w(e);
    const F1 = add(mul(c, F), sc(mul(div(s, k), G), 1 / W)), G1 = sub(mul(c, G), sc(mul(mul(k, s), F), W));
    F = F1; G = G1;
  };
  if (leaky) step(iso(p.ox), p.tBox);
  step(p.ln, p.tFilm);
  const top = sc(g(iso(p.air)), k0 * w(iso(p.air)));
  return add(G, mul(top, F));   // G = -top F
}
function secant(f: (n: C) => C, a: C, b: C): C {
  let fa = f(a), fb = f(b);
  for (let i = 0; i < 60; i++) {
    const d = sub(fb, fa);
    if (abs(d) === 0) break;
    const c = sub(b, div(mul(fb, sub(b, a)), d));
    a = b; fa = fb; b = c; fb = f(b);
    if (abs(sub(a, b)) < 1e-16) break;
  }
  return b;
}
/** Fundamental mode: bound index by scan and bisection, then the leaky index (n, kappa) by the secant method. */
export function slabMode(p: Stack): { bound: number; n: number; kappa: number; lossDbPerCm: number } {
  const lo = Math.sqrt(p.ox) + 1e-6, hi = Math.sqrt(p.pol === 'TE' ? p.ln.u : p.ln.s) - 1e-6, N = 4000;
  const f = (x: number) => disp([x, 0], p, false)[0];
  let a = NaN, b = NaN;
  for (let i = N; i > 0 && Number.isNaN(a); i--) { const u = lo + (hi - lo) * (i - 1) / N, v = lo + (hi - lo) * i / N; if (f(u) * f(v) <= 0) { a = u; b = v; } }
  if (Number.isNaN(a)) throw new Error('no bound mode');
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (f(a) * f(m) <= 0) b = m; else a = m; }
  const n = secant((x) => disp(x, p, true), [a, 0], [a, -1e-5]);
  return { bound: a, n: n[0], kappa: -n[1], lossDbPerCm: -n[1] * 2 * Math.PI / p.lambda * 1e4 * 20 / Math.LN10 };
}
