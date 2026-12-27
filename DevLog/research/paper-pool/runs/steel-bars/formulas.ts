// Textbook formulas (SI units) and exact solutions for the known-answer tests. No fitted correction factor is used.
const PI = Math.PI;
const bisect = (g: (x: number) => number, a: number, b: number) => { let ga = g(a); for (let i = 0; i < 200; i++) { const c = (a + b) / 2, gc = g(c); if (gc === 0) return c; if (ga * gc < 0) b = c; else { a = c; ga = gc; } } return (a + b) / 2; };
/** first root of g above x0, scanning with step dx */
export const firstRoot = (g: (x: number) => number, x0: number, dx: number) => { let a = x0, ga = g(a); for (;;) { const b = a + dx, gb = g(b); if (ga * gb < 0) return bisect(g, a, b); a = b; ga = gb; if (a > 1e4 * dx + x0) throw new Error('no root'); } };

export const eulerBernoulli = (E: number, rho: number, L: number, r2: number) => (4.730040744862704 ** 2 / (2 * PI * L * L)) * Math.sqrt((E * r2) / rho);
export const cowper = (kind: 'round' | 'rect', nu: number) => (kind === 'round' ? (6 * (1 + nu)) / (7 + 6 * nu) : (10 * (1 + nu)) / (12 + 11 * nu));
/** First free-free Timoshenko frequency (mode symmetric about mid-length). r2 = I / A, ks = shear factor. */
export function timoshenko(E: number, G: number, rho: number, L: number, r2: number, ks: number) {
  const h = L / 2, a = rho / E, b = rho / (ks * G), f0 = eulerBernoulli(E, rho, L, r2);
  const det = (f: number) => {
    const w2 = (2 * PI * f) ** 2, p = w2 * (a + b), c = w2 * w2 * a * b - (w2 * a) / r2, s = Math.sqrt(p * p - 4 * c);
    const k = Math.sqrt((p + s) / 2), m = Math.sqrt(-(p - s) / 2);         // k^2 > 0, second root -m^2 (below the cutoff, c < 0)
    const B = (b * w2 - k * k) / k, C = (b * w2 + m * m) / m;
    // columns w = cos kx, psi = B sin kx and w = cosh mx, psi = C sinh mx; rows moment psi' = 0, shear w' - psi = 0 at x = h
    return B * k * Math.cos(k * h) * (m - C) * Math.tanh(m * h) - C * m * (-k - B) * Math.sin(k * h);
  };
  return firstRoot(det, f0 * 0.05, f0 * 0.005);
}
/** K / Ip of a square (Saint-Venant series, edge 2a: K = a^4 [16/3 - (1024/pi^5) sum tanh(n pi/2)/n^5]; Ip = 8 a^4 / 3) */
export const squareTorsionRatio = () => { let s = 0; for (let n = 1; n < 200; n += 2) s += Math.tanh((n * PI) / 2) / n ** 5; return (16 / 3 - (1024 / PI ** 5) * s) / (8 / 3); };
export const rayleigh = (E: number, rho: number, nu: number, L: number, D: number, n: number) => (n / (2 * L)) * Math.sqrt(E / rho) * (1 - (n * PI * nu * D / L) ** 2 / 16);
export const plainBar = (E: number, rho: number, L: number, n: number) => (n / (2 * L)) * Math.sqrt(E / rho);

/** Free elastic sphere, spheroidal modes l = 0 and l = 2: zero-traction determinant with spherical Bessel functions. Returns x = omega R / c_s. */
export function sphereRoots(nu: number) {
  const q = Math.sqrt((1 - 2 * nu) / (2 - 2 * nu));                      // c_s / c_l
  const j = (l: number, x: number) => { const s = Math.sin(x), c = Math.cos(x); const j0 = s / x, j1 = s / x ** 2 - c / x; if (l === 0) return j0; if (l === 1) return j1; const j2 = (3 / x) * j1 - j0; return l === 2 ? j2 : (5 / x) * j2 - j1; };
  // l = 0: (lambda + 2 mu) u' + 2 lambda u / r = 0 with u = j1(a r)  =>  4 q^2 j1(a) = a j0(a)
  const g0 = (b: number) => { const a = q * b; return a * j(0, a) - 4 * q * q * j(1, a); };
  const g2 = (b: number) => {
    const l = 2, a = q * b;
    const T11 = (l * l - l - (b * b) / 2) * j(l, a) + 2 * a * j(l + 1, a), T13 = l * (l + 1) * ((l - 1) * j(l, b) - b * j(l + 1, b));
    const T41 = (l - 1) * j(l, a) - a * j(l + 1, a), T43 = (l * l - 1 - (b * b) / 2) * j(l, b) + b * j(l + 1, b);
    return T11 * T43 - T13 * T41;
  };
  const b1 = firstRoot(g2, 1, 0.01);
  return { l0: firstRoot(g0, 1, 0.01), l2: [b1, firstRoot(g2, b1 + 0.01, 0.01)] };
}
