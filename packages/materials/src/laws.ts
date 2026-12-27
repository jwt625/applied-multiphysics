// Ported from eo-modulator-atlas/engine/src/semi/models.mjs at 5ce99b3 (GPL-3.0-or-later). Changes: semiconductor laws only; TypeScript; every coefficient removed (they come from the material file); units set by the file; the reference temperature of n_i is a parameter; creep, relaxation, shift and hardening laws are new.
// SPDX-License-Identifier: GPL-3.0-or-later
// Equations of the `models` block (equations only: every coefficient comes from the material file). A law works in the
// units its file declares in `vars` and `out`; models.ts converts from and to SI. Exact SI constants are allowed.
import { FRESH } from '@amp/spec/fresh';

/** k_B / q in V/K (exact, SI 2019 defining constants). */
const KB_OVER_Q = 1.380649e-23 / 1.602176634e-19;

export type ModelKind = 'intrinsic_density' | 'mobility_low_field' | 'mobility_field' | 'srh' | 'plasma_dispersion' | 'viscoelastic' | 'creep' | 'plasticity';
export type Coeffs1 = Record<string, number>;

export interface Law {
  id: string;
  kind: ModelKind;
  /** Where the coefficients sit: one set, named sets per carrier, or rows at printed wavelengths. */
  layout: 'params' | 'sets' | 'rows';
  /** Inputs and their SI units. `limit`: not an input, only the range of the output of that name. */
  vars: Record<string, { si: string; limit?: true }>;
  out: Record<string, string>;
  /** Outputs that take their unit from the named vars / outs (product) instead of the file's `out`. */
  derivedOut?: Record<string, { si: string; from: readonly string[] }>;
  /** Coefficient names; `any`: may be zero or negative; `optional`: may be left out. */
  params: Record<string, { any?: true; optional?: true }>;
  /** Groups of vars / outs that must be declared in the same unit, because the equation mixes them. */
  sameUnit?: ReadonlyArray<readonly string[]>;
  description: string;
  evaluate(x: Coeffs1, c: Coeffs1): Coeffs1;
}

const g = (r: Coeffs1, k: string): number => {
  const v = r[k];
  if (v === undefined) throw new Error(`value '${k}' missing`);
  return v;
};
const REQ = {}, ANY = { any: true } as const;
const DENSITY = '1/m^3', MOBILITY = 'm^2/(V*s)';

/** Anand: s* = s_hat Z^n with Z = (rate / A) exp((Q/R)/T) (Motalab 2012, eq. (10)). */
const anandSaturation = (c: Coeffs1, Z: number): number => g(c, 's_hat') * Z ** g(c, 'n');

/** Anand flow equation (Motalab 2012, eq. (8)): rate at stress and deformation resistance s. */
export const anandRate = (c: Coeffs1, stress: number, T: number, s: number): number =>
  g(c, 'A') * Math.exp(-g(c, 'Q_over_R') / T) * Math.sinh(g(c, 'xi') * stress / s) ** (1 / g(c, 'm'));

/** Stress at a given rate and deformation resistance s (eq. (7)); with s = s* this is the saturation stress (eq. (17)). */
export function anandStress(c: Coeffs1, rate: number, T: number, s?: number): number {
  const Z = rate / g(c, 'A') * Math.exp(g(c, 'Q_over_R') / T);
  return (s ?? anandSaturation(c, Z)) / g(c, 'xi') * Math.asinh(Z ** g(c, 'm'));
}

/** Steady state (s = s*) at a given stress: solves stress = s_hat Z^n asinh(Z^m) / xi for Z, which is monotonic. */
export function anandSteady(c: Coeffs1, stress: number, T: number): { rate: number; s: number } {
  let lo = -700, hi = 700; // ln Z
  const f = (z: number): number => anandSaturation(c, Math.exp(z)) / g(c, 'xi') * Math.asinh(Math.exp(g(c, 'm') * z)) - stress;
  if (f(lo) > 0 || f(hi) < 0) throw new Error(`Anand steady state: stress ${stress} has no solution`);
  for (let i = 0; i < 200 && hi - lo > 1e-14 * Math.max(1, Math.abs(lo)); i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; }
  const z = (lo + hi) / 2;
  return { ...FRESH, rate: g(c, 'A') * Math.exp(z - g(c, 'Q_over_R') / T), s: anandSaturation(c, Math.exp(z)) };
}

const LIST: Law[] = [
  {
    id: 'ni-power-exp', kind: 'intrinsic_density', layout: 'params',
    vars: { T: { si: 'K' } }, out: { n_i: DENSITY }, params: { A: REQ, B: ANY, Tb: REQ, T0: REQ },
    // Form of Sproul and Green, J. Appl. Phys. 70, 846 (1991), eq. (14), p. 852, with T0 = 300 K there
    description: 'n_i = A (T/T0)^B exp(-Tb/T); A in the n_i unit, Tb and T0 in K',
    evaluate: (x, c) => { const T = g(x, 'T'); return { n_i: g(c, 'A') * (T / g(c, 'T0')) ** g(c, 'B') * Math.exp(-g(c, 'Tb') / T) }; },
  },
  {
    id: 'masetti', kind: 'mobility_low_field', layout: 'sets',
    vars: { N: { si: DENSITY }, T: { si: 'K' } }, out: { mu: MOBILITY },
    params: { mu0: REQ, mumax: REQ, mu1: REQ, Cr: REQ, Cs: REQ, alpha: REQ, beta: REQ, pc: { optional: true } },
    // Masetti, Severi and Solmi, IEEE Trans. Electron Devices 30, 764 (1983): eq. (1), and eq. (4) when pc is given
    description: 'N = N_D + N_A. mu = mu0 + (mumax - mu0) / (1 + (N/Cr)^alpha) - mu1 / (1 + (Cs/N)^beta); with pc: mu = mu0 exp(-pc/N) + mumax / (1 + (N/Cr)^alpha) - mu1 / (1 + (Cs/N)^beta). T only gates the fit range',
    evaluate: (x, c) => {
      const N = g(x, 'N'), pc = c.pc;
      if (N <= 0) return { mu: g(c, 'mumax') };
      const tail = g(c, 'mu1') / (1 + (g(c, 'Cs') / N) ** g(c, 'beta')), den = 1 + (N / g(c, 'Cr')) ** g(c, 'alpha');
      return { mu: pc === undefined ? g(c, 'mu0') + (g(c, 'mumax') - g(c, 'mu0')) / den - tail : g(c, 'mu0') * Math.exp(-pc / N) + g(c, 'mumax') / den - tail };
    },
  },
  {
    id: 'caughey-thomas-doping', kind: 'mobility_low_field', layout: 'sets',
    vars: { N: { si: DENSITY }, T: { si: 'K' } }, out: { mu: MOBILITY }, params: { mumax: REQ, mumin: REQ, Nref: REQ, alpha: REQ },
    // Caughey and Thomas, Proc. IEEE 55, 2192 (1967), eq. (1), p. 2192
    description: 'N = N_D + N_A. mu = (mumax - mumin) / (1 + (N/Nref)^alpha) + mumin. T only gates the fit range',
    evaluate: (x, c) => ({ mu: (g(c, 'mumax') - g(c, 'mumin')) / (1 + (Math.max(g(x, 'N'), 0) / g(c, 'Nref')) ** g(c, 'alpha')) + g(c, 'mumin') }),
  },
  {
    id: 'caughey-thomas-field', kind: 'mobility_field', layout: 'sets',
    vars: { mu0: { si: MOBILITY }, F: { si: 'V/m' }, T: { si: 'K' } }, out: { mu: MOBILITY }, params: { vsat: REQ, beta: REQ }, sameUnit: [['mu0', 'mu']],
    // Caughey and Thomas, Proc. IEEE 55, 2192 (1967), eq. (3), p. 2193 (chord mobility)
    description: 'mu = mu0 / (1 + (mu0 |F| / vsat)^beta)^(1/beta); vsat in (mobility unit x field unit). T only gates the fit range',
    evaluate: (x, c) => { const m = g(x, 'mu0'), b = g(c, 'beta'); return { mu: m / (1 + (m * Math.abs(g(x, 'F')) / g(c, 'vsat')) ** b) ** (1 / b) }; },
  },
  {
    id: 'srh-lifetimes', kind: 'srh', layout: 'params',
    vars: { n: { si: DENSITY }, p: { si: DENSITY }, n_i: { si: DENSITY }, T: { si: 'K' } }, out: { U: '1/(m^3*s)' },
    params: { tau_n: REQ, tau_p: REQ, Et_minus_Ei: ANY }, sameUnit: [['n', 'p', 'n_i', 'U']],
    // Shockley and Read, Phys. Rev. 87, 835 (1952), eq. (4.4) with (4.5); Hall, Phys. Rev. 87, 387 (1952)
    description: 'U = (n p - n_i^2) / (tau_p (n + n1) + tau_n (p + p1)), n1 = n_i exp(Et/kT), p1 = n_i exp(-Et/kT); tau in s, Et_minus_Ei (trap level from the intrinsic level) in eV',
    evaluate: (x, c) => {
      const n = g(x, 'n'), p = g(x, 'p'), ni = g(x, 'n_i'), e = Math.exp(g(c, 'Et_minus_Ei') / (KB_OVER_Q * g(x, 'T')));
      return { U: (n * p - ni * ni) / (g(c, 'tau_p') * (n + ni * e) + g(c, 'tau_n') * (p + ni / e)) };
    },
  },
  {
    id: 'power-law-rows', kind: 'plasma_dispersion', layout: 'rows',
    vars: { Ne: { si: DENSITY }, Nh: { si: DENSITY }, lambda: { si: 'm' } }, out: { d_alpha: '1/m', d_n: '1' },
    params: { a: REQ, b: REQ, c: REQ, d: REQ, p: REQ, q: REQ, r: REQ, s: REQ },
    // Nedeljkovic, Soref and Mashanovich, IEEE Photonics J. 3, 1171 (2011), eqs. (4) and (5), p. 1175
    description: 'd_alpha = a Ne^b + c Nh^d; d_n = -(p Ne^q + r Nh^s); one coefficient row per printed wavelength, never interpolated',
    evaluate: (x, c) => {
      const e = Math.max(g(x, 'Ne'), 0), h = Math.max(g(x, 'Nh'), 0);
      return { d_alpha: g(c, 'a') * e ** g(c, 'b') + g(c, 'c') * h ** g(c, 'd'), d_n: -(g(c, 'p') * e ** g(c, 'q') + g(c, 'r') * h ** g(c, 's')) };
    },
  },
  {
    id: 'norton', kind: 'creep', layout: 'params',
    vars: { stress: { si: 'Pa' }, T: { si: 'K' }, rate: { si: '1/s', limit: true } }, out: { rate: '1/s' }, params: { A: REQ, n: REQ, Q_over_R: REQ },
    // Norton power law with an Arrhenius factor; the low-stress limit of the Garofalo law below
    description: 'rate = A stress^n exp(-Q_over_R/T); A in rate unit / stress unit^n, Q_over_R in K',
    evaluate: (x, c) => ({ rate: g(c, 'A') * g(x, 'stress') ** g(c, 'n') * Math.exp(-g(c, 'Q_over_R') / g(x, 'T')) }),
  },
  {
    id: 'garofalo', kind: 'creep', layout: 'params',
    vars: { stress: { si: 'Pa' }, T: { si: 'K' }, rate: { si: '1/s', limit: true } }, out: { rate: '1/s' }, params: { A: REQ, alpha: REQ, n: REQ, Q_over_R: REQ },
    // Garofalo hyperbolic sine law; form read in Solhjoo, arXiv:1403.5929, appendix C, eq. (1-C) (secondary source)
    description: 'rate = A [sinh(alpha stress)]^n exp(-Q_over_R/T); alpha in 1 / stress unit, Q_over_R in K',
    evaluate: (x, c) => ({ rate: g(c, 'A') * Math.sinh(g(c, 'alpha') * g(x, 'stress')) ** g(c, 'n') * Math.exp(-g(c, 'Q_over_R') / g(x, 'T')) }),
  },
  {
    id: 'anand', kind: 'creep', layout: 'params',
    vars: { stress: { si: 'Pa' }, T: { si: 'K' }, rate: { si: '1/s', limit: true } }, out: { rate: '1/s' },
    derivedOut: { s: { si: 'Pa', from: ['stress'] }, s_rate: { si: 'Pa/s', from: ['stress', 'rate'] } },
    params: { s0: REQ, Q_over_R: REQ, A: REQ, xi: REQ, m: REQ, h0: REQ, s_hat: REQ, n: REQ, a: REQ },
    // Motalab, Cai, Suhling and Lall, ITherm 2012, 10.1109/ITHERM.2012.6231522, eqs. (7) to (11)
    description: 'rate = A exp(-Q_over_R/T) [sinh(xi stress / s)]^(1/m); ds/dt = h0 |1 - s/s*|^a sign(1 - s/s*) rate; s* = s_hat [(rate/A) exp(Q_over_R/T)]^n; s starts at s0. Without the input s the steady state s = s* is returned',
    evaluate: (x, c) => {
      const stress = g(x, 'stress'), T = g(x, 'T');
      if (stress === 0) return { rate: 0, s: x.s ?? g(c, 's0'), s_rate: 0 };
      if (x.s === undefined) return { ...anandSteady(c, stress, T), s_rate: 0 };
      const rate = anandRate(c, stress, T, x.s), r = 1 - x.s / anandSaturation(c, rate / g(c, 'A') * Math.exp(g(c, 'Q_over_R') / T));
      return { rate, s: x.s, s_rate: g(c, 'h0') * Math.abs(r) ** g(c, 'a') * Math.sign(r) * rate };
    },
  },
];
export const LAWS: Readonly<Record<string, Law>> = Object.fromEntries(LIST.map((l) => [l.id, l]));

/**
 * Relaxation modulus (generalized Maxwell / Prony series) at reduced time t; form as in the pyvisco theory page
 * (pyvisco.readthedocs.io, citing Springer and Bosco 2020 and Brinson and Brinson 2015).
 * Relative: M0 [1 - sum g_i (1 - exp(-t/tau_i))]. Absolute: M_inf + sum M_i exp(-t/tau_i).
 */
export const pronyRelative = (M0: number, terms: ReadonlyArray<{ tau: number; g: number }>, t: number): number =>
  M0 * (1 + terms.reduce((s, q) => s + q.g * Math.expm1(-t / q.tau), 0));
export const pronyAbsolute = (Minf: number, terms: ReadonlyArray<{ tau: number; M: number }>, t: number): number =>
  Minf + terms.reduce((s, q) => s + q.M * Math.exp(-t / q.tau), 0);

/** ln a_T of Williams, Landel and Ferry, J. Am. Chem. Soc. 77, 3701 (1955): log a_T = -C1 (T - T_ref) / (C2 + T - T_ref); reduced time = t / a_T. */
export const wlfLnShift = (T: number, s: { T_ref: number; C1: number; C2: number; log_base: number | 'e' }): number =>
  -s.C1 * (T - s.T_ref) / (s.C2 + T - s.T_ref) * (s.log_base === 'e' ? 1 : Math.log(s.log_base));
/** ln a_T = Q_over_R (1/T - 1/T_ref) (natural logarithm; PMC6918382 prints the same with log10 and 2.303 R). */
export const arrheniusLnShift = (T: number, s: { T_ref: number; Q_over_R: number }): number => s.Q_over_R * (1 / T - 1 / s.T_ref);

/** Flow stress against equivalent plastic strain. Voce form: Coer et al., arXiv:1703.10126, eq. (1) with exponent 1 (secondary source for Voce 1948). */
export const bilinearFlow = (e: number, s: { sigma_y: number; H: number }): number => s.sigma_y + s.H * e;
export const voceFlow = (e: number, s: { sigma_y: number; Q: number; b: number }): number => s.sigma_y - s.Q * Math.expm1(-s.b * e);
/**
 * True stress and true plastic strain from engineering stress s and engineering plastic strain ep = e - s/E:
 * stress = s (1 + e), strain = ln(1 + e) - stress/E. Holds up to necking only.
 */
export function trueFromEngineering(ep: number, s: number, E: number): { strain: number; stress: number } {
  const e = ep + s / E, stress = s * (1 + e);
  return { strain: Math.log1p(e) - stress / E, stress };
}
