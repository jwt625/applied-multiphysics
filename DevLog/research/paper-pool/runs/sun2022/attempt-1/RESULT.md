# Aluminium nitride plate resonator with six fingers and three bare margins, series resonance

H. Sun, S. Lv, A. Zhang, C. Song, X. Sun, F. Tan, L. Liang, Y. Zhu, J. Zhao, High quality-factor and spectrum-clean AlN Lamb-wave resonators with optimized lateral reflection boundary conditions and transducer design, Micromachines 13, 779 (2022), doi 10.3390/mi13050779

**3 of 5 graded targets are within the limit.** The simple formula is within it for 1 of 5. Frozen 2026-12-26T23:31:15-08:00; key opened 2026-12-26T23:36:53-08:00.

All three frequencies come out 4 to 5.5 % low, by nearly the same factor, so two of them miss the 5 % limit while the frequency ratios between the margins (up to 13 %) are met within 1.5 %. The ratios test the solver and the mode rule: the simple formula has no margin effect and fails both; the absolute values test the film constants.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Series resonance, margin 3 um | MHz | 374.8 | measured | 354.57 | -5.40 | 5 % | miss | 368.37 | -1.72 |
| Series resonance, margin 6 um | MHz | 349.5 | measured | 330.24 | -5.51 | 5 % | miss | 368.37 | +5.40 |
| Series resonance, margin 12 um | MHz | 401.2 | measured | 385.02 | -4.03 | 5 % | pass | 368.37 | -8.18 |
| Series resonance, margin 3 um over 12 um | 1 | 0.934 | measured | 0.92094 | -1.40 | 2 % | pass | 1 | +7.07 |
| Series resonance, margin 6 um over 12 um | 1 | 0.871 | measured | 0.85773 | -1.52 | 2 % | pass | 1 | +14.81 |
| Series resonance, margin 12 um, fingers 7.5 um | MHz |  |  | 386.75 |  |  | reported | 369.31 |  |
| Series resonance, fingers 7.5 um over 8.5 um | 1 | 1.003 | measured | 1.0045 | +0.15 | 2 % | reported | 1.0026 | -0.04 |
| Series resonance, margin 12 um, fingers 10 um | MHz |  |  | 381.92 |  |  | reported | 366.98 |  |
| Series resonance, fingers 10 um over 8.5 um | 1 | 0.991 | measured | 0.99197 | +0.10 | 2 % | reported | 0.99623 | +0.53 |
| Mode with the second largest sum, margin 3 um | MHz | 427.7 | measured | 616.23 | +44.08 | 5 % | reported |  |  |
| Second largest sum over the largest, margin 3 um | 1 |  |  | 0.36407 |  |  | reported |  |  |
| Mode with the second largest sum, margin 6 um | MHz | 449.3 | measured | 430.69 | -4.14 | 5 % | reported |  |  |
| Second largest sum over the largest, margin 6 um | 1 |  |  | 0.89802 |  |  | reported |  |  |
| Mode with the second largest sum, margin 12 um | MHz |  |  | 282.8 |  |  | reported |  |  |
| Second largest sum over the largest, margin 12 um | 1 |  |  | 0.27558 |  |  | reported |  |  |

Simple formula: Plate wave with half a wavelength per finger pitch: sqrt(sum of plane-strain stiffness times thickness over mass per area)/(2 pitch), aluminium weighted by the covered share; no margins, no dispersion, no piezoelectric stiffening.


Uncertainty of the reference: Series resonance, margin 12 um: text to 0.1 MHz; Fig. 7 shows the first two about 1.5 MHz lower; Series resonance, margin 6 um over 12 um: 0.004 from the difference between text and figure; Series resonance, fingers 10 um over 8.5 um: scatter between equal devices is not stated; Mode with the second largest sum, margin 6 um: the first is a small peak in Fig. 7.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| plate of nitride alone between smooth rigid faces, six half waves along 72 um (rule must find it among all modes) | MHz | 456.9019 | 456.9019 | +6.0e-7 | 0.01 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.7 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| f_m3 | MHz | 354.5817, 354.575, 354.5734 | -4.3e-4 % | 0.2 % | 1.5 | 354.5712 |
| f_m6 | MHz | 330.2665, 330.2415, 330.2394 | -6.2e-4 % | 0.2 % | 3.2 | 330.2385 |
| f_m12 | MHz | 385.0282, 385.0159, 385.0147 | -3.2e-4 % | 0.2 % | 2.9 | 385.014 |

## What the result depends on
| Change | f_m3, % | f_m6, % | f_m12, % | ratio_m3, % | ratio_m6, % |
|---|---|---|---|---|---|
| nitride constants of Tsubouchi 1985 | -6.25 | -6.37 | -6.41 | +0.18 | +0.04 |
| nitride constants of the bulk crystal | +1.50 | +1.52 | +1.54 | -0.04 | -0.02 |
| soft sputtered molybdenum | -2.47 | -2.28 | -1.90 | -0.58 | -0.39 |
| bottom sheet floating | +3.1e-9 | +2.5e-12 | +4.0e-11 | +3.1e-9 | -3.8e-11 |

## Assumed
- Film constants, upright edges and no seed layer as fixed in the blind file under main_run and missing.
- Mode rule of the blind file, frozen before the first solve of a real device.
- No published value of this device was remembered.
- Departure: before this setup was written the runner opened the setup and hook of the finished run kittlaus2020 (another aluminium nitride device) as an example of the format; no result was in the part read and no value was taken from it.

## To note
- Nothing was flagged.
- Misses: margin 3 um (-5.40 %) and 6 um (-5.51 %). The common offset fits a stiffness or density of the film stack that differs from the constants taken: the three sets of nitride constants alone move the result by -6.4 to +1.5 %, the mesh by less than 0.001 %. No set tried closes the whole gap, so the cause stays open.
- Margin 3 um, report only: the second largest sum lies at 616.2 MHz (0.36 of the main one), not near the measured 427.7 MHz; the third is at 464.3 MHz (0.31). For margin 6 um the two sums are close (1 and 0.90), as the blind file warned.
- Not attempted: admittance curve, anchors, seed layer, sloped edges, field in air.

## Gaps
- Paper-specific code `hook.ts` (extract f_m3, extract second_m3, extract second_sum_m3, extract f_m6, extract second_m6, extract second_sum_m6, extract f_m12, extract second_m12, extract second_sum_m12, extract f_w75, extract f_w100): No mode rule for the sum of displacement differences between pairs of points with signs, and no rule that returns the second best mode.
- For ENGINE-FEEDBACK.md (row left to the coordinator): mode rule from signed point differences, and a second best mode.
- Engine note: eigen: 3 rigid-body mode(s) at 0 Hz are left out of the reported residual: at 0 Hz a relative residual (here 9.8e-1) has no meaning
- Engine note: eigen: 3 rigid-body mode(s) at 0 Hz are left out of the reported residual: at 0 Hz a relative residual (here 9.7e-1) has no meaning
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: eigen: 3 rigid-body mode(s) at 0 Hz are left out of the reported residual: at 0 Hz a relative residual (here 9.9e-1) has no meaning
- Engine note: mesh: hFactor 0.7 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: eigen: the check that no mode was missed did not run: the model is too large for it. A mode may be absent from the list; compare with a coarser mesh or another search frequency
- Engine note: eigen: 3 rigid-body mode(s) at 0 Hz are left out of the reported residual: at 0 Hz a relative residual (here 9.6e-1) has no meaning

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 5 | 65.6 | 1448 | 2026-12-26T23:32:22-08:00 |
| converge | 9 | 125.2 | 1958 | 2026-12-26T23:33:50-08:00 |
| vary | 15 | 200.4 | 1359 | 2026-12-26T23:36:33-08:00 |

Engine @amp/physics 0.0.1, commit 5b59c0b, source 2110abd9f0e2, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/sun2022/setup.yaml run` with the inputs in `attempt-1/inputs`.
