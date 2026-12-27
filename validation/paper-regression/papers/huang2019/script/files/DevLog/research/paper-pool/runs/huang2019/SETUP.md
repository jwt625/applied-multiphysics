# Huang 2019 thermorefractive noise: method, written before the first device run (2026-12-26 13:04 PST)

Source: the blind record only. The key file, second-reader notes and the paper were not opened. No measured value from this paper is remembered.

**Noise of the weighted temperature.** The fractional frequency shift is y = df/f0 = - integral of q dT dV, with
q = n (dn/dT) |E|^2 / integral of n^2 |E|^2 dV (first-order perturbation; each material with its own n and dn/dT, air zero; units 1/(K m^3)).
- Temperature covariance at equal times: <dT(r) dT(r')> = kB T^2 / (rho c) delta(r - r'). By regression (Onsager), R_y(t) = kB T^2 g(t), where g(t) is the response of integral(q dT) to a heat pulse at t = 0 with energy density q. g = d/dt of the response to the same source switched on.
- Two-sided density: integral of R_y exp(-i w t) over all t = 2 kB T^2 Re Z(w), Z(w) = integral from 0 to infinity of g(t) exp(-i w t) dt.
- **One-sided density, per Hz (used here): S_y(f) = 4 kB T^2 Re Z(2 pi f).** Checks: S(0) = 4 kB T^2 R_thermal (Nyquist form); integral of S from 0 to infinity = kB T^2 g(0) = kB T^2 integral(q^2 / (rho c)) dV, which is kB T^2 / C for a uniform weight over a heat capacity C.
- Reported: sqrt(S_f) = f0 sqrt(S_y), Hz/sqrt(Hz), f0 = c / 1550 nm.

**Ring as a straight guide.** With q per unit length, Z_ring = Z_2D / (2 pi R), Z_2D for 1 W/m in the cross-section. Heat spreads sqrt(D / (pi f)): at 100 kHz 1.6 um in oxide and 17 um in silicon, against R = 23 um for the smallest ring. The 88 and 99 GHz rings are straight on this scale. For the 23 um ring an axisymmetric heat run and a bent mode are reported as a variation, not as the result.

**Engine steps.** (1) Mode solver on the section, |E|^2 per triangle. (2) Transient heat solver (BDF2) with this source from 0.25 ns steps, step doubled every 64 steps, to 1 ms; the read-out uses the same weight as the source. (3) Outside the engine: slope at step midpoints, linear in between, exact cosine integral.

**Result that counts:** fundamental TE mode, baseline values of model.yaml, mesh level 1, one-sided, each material with its own dn/dT. The record's short conversion (nitride (1/n0) dn/dT times the intensity-averaged temperature in the solid) is printed next to it.

**Assumed:** width 2.0 um for every ring; radii 237.5 um (99 GHz) and 267.5 um (88 GHz), middle of the record's ranges; 3 um oxide under the core; oxide dn/dT 1.0e-5 1/K; bulk oxide properties; 200 um silicon on a fixed-temperature base; no heat into the air; pure thermal-expansion and photothermal noise ignored.

**Exact-case test (exact.csv, run before this file):** Gaussian weight in uniform nitride, Re Z against the closed form g = 1 / (4 pi rho c sqrt((sx^2 + D t)(sy^2 + D t))): density within 0.24 % from 0.1 to 30 MHz on the finer mesh.
