# Heater on a polymer waveguide, amplitude and lag against frequency

S.-M. Kim et al., Temporal response of polymer waveguide beam scanner with thermo-optic phase-modulator array, Opt. Express 28(3), 3768 (2020), doi 10.1364/OE.383514

**9 of 9 graded targets are within the limit.** The simple formula is within it for 8 of 9. Frozen 2026-12-26T15:23:32-08:00; key opened 2026-12-26T15:24:00-08:00.

With the diffusivity set by one measured point, the model predicts amplitude and lag over a factor of 20 in frequency: 9 of 9 within the limits, the largest difference 0.65 dB and 4.8 degrees.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Phase amplitude per power at 100 Hz, relative to 10 Hz | dB | -2.8 | measured | -3.3248 | -18.74 | 2 dB | pass | -2.1286 | +23.98 |
| Phase amplitude per power at 200 Hz, relative to 10 Hz | dB | -6.1 | measured | -6.7062 | -9.94 | 2 dB | pass | -5.5212 | +9.49 |
| Phase amplitude per power at 500 Hz, relative to 10 Hz | dB | -12.1 | measured | -12.751 | -5.38 | 2 dB | pass | -12.488 | -3.20 |
| Phase amplitude per power at 1000 Hz, relative to 10 Hz | dB | -18.1 | measured | -18.671 | -3.15 | 2 dB | pass | -18.798 | -3.86 |
| Phase amplitude per power at 2000 Hz, relative to 10 Hz | dB | -26.1 | measured | -26.419 | -1.22 | 2 dB | pass | -25.995 | +0.40 |
| Lag of the phase behind the power at 100 Hz | deg | 40 | measured | 44.76 | +11.90 | 15 deg | pass | 41.53 | +3.83 |
| Lag of the phase behind the power at 200 Hz | deg | 62 | measured | 62.78 | +1.26 | 15 deg | pass | 63.728 | +2.79 |
| Lag of the phase behind the power at 1000 Hz | deg | 120 | measured | 117.75 | -1.87 | 15 deg | pass | 109.46 | -8.78 |
| Lag of the phase behind the power at 2000 Hz | deg | 153 | measured | 156.21 | +2.10 | 15 deg | pass | 134.4 | -12.16 |
| Lag at 500 Hz from a sinusoidal run (90 was set) | deg |  |  | 89.993 |  |  | reported |  |  |
| Diffusivity of the polymer that gives 90 degrees at 500 Hz | mm^2/s |  |  | 0.051616 |  |  | reported |  |  |
| Power for a half-wave shift, 1550 nm assumed | mW |  |  | 1.6939 |  |  | reported |  |  |

Simple formula: Layer of 18 um heated on its whole top face (one dimension, closed form) with its own calibration at 500 Hz (diffusivity 0.1032 mm^2/s), mean over the core height.


Uncertainty of the reference: Phase amplitude per power at 2000 Hz, relative to 10 Hz: figure_read, +-1 dB; Lag of the phase behind the power at 2000 Hz: figure_read, +-6 deg.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| layer_dB at 200 Hz, layer heated on its whole face (closed form) | dB | -5.091146 | -5.091279 | +2.6e-3 | 0.02 dB |
| layer_lag at 200 Hz, layer heated on its whole face (closed form) | deg | 61.3828 | 61.38306 | +4.3e-4 | 0.1 deg |
| layer_dB at 1500 Hz, layer heated on its whole face (closed form) | dB | -22.12813 | -22.13526 | +0.0322 | 0.02 dB |
| layer_lag at 1500 Hz, layer heated on its whole face (closed form) | deg | 120.3456 | 120.3607 | +0.0125 | 0.1 deg |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| mag_100 | dB | -3.324965, -3.324824, -3.324818 | -2.0e-4 % | 0.5 % | 4.4 | -3.324818 |
| mag_200 | dB | -6.706594, -6.706268, -6.706249 | -2.8e-4 % | 0.5 % | 4.1 | -6.706248 |
| mag_500 | dB | -12.75176, -12.75107, -12.75104 | -2.3e-4 % | 0.5 % | 4.6 | -12.75104 |
| mag_1000 | dB | -18.67145, -18.67093, -18.67092 | -6.5e-5 % | 0.5 % | 5.4 | -18.67092 |
| mag_2000 | dB | -26.41932, -26.41903, -26.41899 | -1.5e-4 % | 0.5 % | 2.9 | -26.41899 |
| lag_100 | deg | 44.76134, 44.76, 44.75992 | -2.0e-4 % | 0.5 % | 3.9 | 44.75991 |
| lag_200 | deg | 62.78171, 62.77989, 62.77981 | -1.3e-4 % | 0.5 % | 4.5 | 62.77981 |
| lag_1000 | deg | 117.7493, 117.7523, 117.7523 | +3.6e-5 % | 0.5 % | 6.1 | 117.7523 |
| lag_2000 | deg | 156.2178, 156.2129, 156.212 | -5.9e-4 % | 0.5 % | 2.4 | 156.2117 |

## What the result depends on
| Change | mag_100, % | mag_200, % | mag_500, % | mag_1000, % | mag_2000, % | lag_100, % | lag_200, % | lag_1000, % | lag_2000, % |
|---|---|---|---|---|---|---|---|---|---|
| core centre 0.7 um lower | -18.50 | -12.36 | -6.80 | -4.31 | -3.12 | -6.26 | -2.60 | +0.45 | +0.55 |
| core centre 0.7 um higher | +22.76 | +13.71 | +7.00 | +4.71 | +3.65 | +6.10 | +2.05 | -0.13 | -0.41 |
| heat conductivity 0.25 W/(m K) | -0.01 | -0.01 | +0.01 | +0.03 | +0.15 | -0.01 | -4.4e-3 | +0.02 | +0.08 |
| film 300 um to each side | +2.2e-5 | -4.0e-5 | -7.4e-5 | +1.8e-6 | +3.6e-5 | -4.0e-5 | -8.0e-5 | +5.3e-6 | -1.4e-5 |
| time step 2 us | +0.02 | +0.01 | -0.01 | -0.05 | -0.19 | +0.01 | +0.01 | -0.02 | -0.11 |
| time step 8 us | -0.08 | -0.04 | +0.02 | +0.18 | +0.78 | -0.04 | -0.03 | +0.08 | +0.37 |

## Assumed
- silicon as a perfect sink, one polymer for core and cladding, no heat loss to the air, heater without thickness
- optical phase proportional to the mean core temperature; no slow relaxation of the polymer
- wavelength 1550 nm for the reported half-wave power (not given in the blind file)
- No published value of this paper was remembered

## To note
- This is attempt 2. Reason given: the sinusoidal check at 500 Hz (report only) drove a constant zero heat flow because the drive was not marked as time dependent; graded values are computed as before; key closed. The earlier attempts are kept beside it.
- The one-dimensional layer with its own calibration also passes 8 of 9; it fails only on the lag at 2000 Hz (134 against 153 degrees). Most targets therefore test the calibration and the general law of heat diffusion more than the 2D solver. The lags at 1000 and 2000 Hz are where the 2D model is clearly better.
- The core depth (+-0.7 um) moves the amplitude by up to 0.96 dB and the lag by up to 2.8 degrees. No verdict changes.
- The calibrated diffusivity is 0.052 mm^2/s, half of what the one-dimensional layer needs (0.103 mm^2/s). With 0.2 W/(m K) it means a heat capacity of 3.9e6 J/(m^3 K). That is high for a polymer, so the fitted value may also absorb errors in depth, conductivity or the ideal sink. Not checked against a source.
- Attempt 1 gave the same graded values. Only its sinusoidal check was wrong, because the drive was not marked as changing with time. In attempt 2 the check gives 89.99 degrees against the 90 that was set.
- Not attempted: silicon with finite conductivity, heat loss to the air, slow relaxation of the polymer.

## Gaps
- Paper-specific code `hook.ts` (edit, extract mag_100, extract mag_200, extract mag_500, extract mag_1000, extract mag_2000, extract lag_100, extract lag_200, extract lag_1000, extract lag_2000, extract lag_500_sine, extract D, extract Ppi): No study with a sinusoidal drive, no growing time steps, and no way to find a model input from a calibration value before predicting a target.
- Gaps are listed in the run report for the coordinator; ENGINE-FEEDBACK.md was not edited.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 7.4 | 511 | 2026-12-26T15:23:39-08:00 |
| converge | 3 | 12.5 | 511 | 2026-12-26T15:23:45-08:00 |
| vary | 7 | 13 | 360 | 2026-12-26T15:23:57-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/kim2020/setup.yaml run` with the inputs in `attempt-2/inputs`.
