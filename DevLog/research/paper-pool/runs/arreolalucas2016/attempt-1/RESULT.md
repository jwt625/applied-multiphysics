# Free aluminium plate, 1474 x 355 mm, in-plane resonances

A. Arreola-Lucas, J. A. Franco-Villafane, G. Baez, R. A. Mendez-Sanchez, In-plane vibrations of a rectangular plate, plane wave expansion modelling and experiment, J. Sound Vib. (2015); read as arXiv 1602.06224, doi 10.1016/j.jsv.2014.12.043

**7 of 9 graded targets are within the limit.** The simple formula is within it for 3 of 9. Frozen 2026-12-26T16:04:52-08:00; key opened 2026-12-26T16:07:17-08:00.

Seven of nine modes come out within 2 %, mode 95 (reported only) within 1 %. Modes 12 (-2.8 %) and 25 (+2.8 %) miss. The mesh error is below 0.01 % and the plate size changes nothing beyond 0.1 %, so what is tested here is the pair E, nu from the fit and the plane-stress assumption. The beam estimate numbers the modes wrongly above mode 10, so this paper does test the solver.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Third free motion of the plate, must be 0 | Hz |  |  | 0 |  |  | reported |  |  |
| In-plane mode 1 (used for the fit) | Hz |  |  | 731.9 |  |  | reported |  |  |
| In-plane mode 2 (used for the fit) | Hz |  |  | 1635.4 |  |  | reported |  |  |
| In-plane mode 3 (used for the fit) | Hz |  |  | 1740.5 |  |  | reported |  |  |
| In-plane mode 4 (used for the fit) | Hz |  |  | 2637.9 |  |  | reported |  |  |
| In-plane mode 5 (used for the fit) | Hz |  |  | 3426.4 |  |  | reported |  |  |
| In-plane mode 6 (used for the fit) | Hz |  |  | 3581 |  |  | reported |  |  |
| In-plane mode 7 | Hz | 4434 | measured | 4427.7 | -0.14 | 2 % | pass | 4377.9 | -1.27 |
| In-plane mode 8 | Hz | 4598 | measured | 4580.8 | -0.37 | 2 % | pass | 4592.3 | -0.12 |
| In-plane mode 9 | Hz | 5017 | measured | 4931.4 | -1.71 | 2 % | pass | 5243.6 | +4.52 |
| In-plane mode 10 | Hz | 5435 | measured | 5420 | -0.28 | 2 % | pass | 5422.8 | -0.23 |
| In-plane mode 11 | Hz |  |  | 5479.6 |  |  | reported |  |  |
| In-plane mode 12 | Hz | 6167 | measured | 5995 | -2.79 | 2 % | miss | 6438.5 | +4.40 |
| In-plane mode 13 | Hz |  |  | 6336.8 |  |  | reported |  |  |
| In-plane mode 14 | Hz |  |  | 6338.7 |  |  | reported |  |  |
| In-plane mode 15 | Hz | 6435 | measured | 6419.2 | -0.25 | 2 % | pass | 7522 | +16.89 |
| In-plane mode 16 | Hz |  |  | 6632.7 |  |  | reported |  |  |
| In-plane mode 17 | Hz |  |  | 6672.9 |  |  | reported |  |  |
| In-plane mode 18 | Hz | 7352 | measured | 7252.8 | -1.35 | 2 % | pass | 8739.4 | +18.87 |
| In-plane mode 19 | Hz |  |  | 7425.2 |  |  | reported |  |  |
| In-plane mode 20 | Hz |  |  | 7602.9 |  |  | reported |  |  |
| In-plane mode 21 | Hz |  |  | 7673.4 |  |  | reported |  |  |
| In-plane mode 22 | Hz |  |  | 7785.9 |  |  | reported |  |  |
| In-plane mode 23 | Hz |  |  | 7833.2 |  |  | reported |  |  |
| In-plane mode 24 | Hz |  |  | 8133.2 |  |  | reported |  |  |
| In-plane mode 25 | Hz | 8138 | measured | 8368.9 | +2.84 | 2 % | miss | 12183 | +49.70 |
| In-plane mode 26 | Hz |  |  | 8406.5 |  |  | reported |  |  |
| In-plane mode 27 | Hz |  |  | 8578.8 |  |  | reported |  |  |
| In-plane mode 28 | Hz |  |  | 8996.9 |  |  | reported |  |  |
| In-plane mode 29 | Hz |  |  | 9172.6 |  |  | reported |  |  |
| In-plane mode 30 | Hz | 9328 | measured | 9252.3 | -0.81 | 2 % | pass | 13983 | +49.90 |
| In-plane mode 31 | Hz |  |  | 9350.9 |  |  | reported |  |  |
| In-plane mode 94 | Hz |  |  | 17963 |  |  | reported |  |  |
| In-plane mode 95 | Hz | 18171 | measured | 17997 | -0.96 | 2 % | reported | 45746 | +151.75 |
| In-plane mode 96 | Hz |  |  | 18013 |  |  | reported |  |  |

Simple formula: Straight beam (simple.py), lengthwise modes n/(2L) sqrt(E/rho) and bending modes of a Timoshenko beam with shear factor 5/6, merged and numbered. Modes across the width are missing in it.


Uncertainty of the reference: In-plane mode 95: not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| free square plate, shear mode with zero average rotation (Lame), first | Hz | 6111.843 | 6111.844 | +6.8e-6 | 0.01 % |
| free square plate, the same mode with three half waves per side | Hz | 18335.53 | 18335.64 | +5.7e-4 | 0.02 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| m7 | Hz | 4427.895, 4427.752, 4427.742 | -2.2e-4 % | 0.1 % | 3.8 | 4427.741 |
| m8 | Hz | 4580.891, 4580.81, 4580.805 | -1.2e-4 % | 0.1 % | 3.8 | 4580.804 |
| m9 | Hz | 4931.367, 4931.354, 4931.353 | -1.9e-5 % | 0.1 % | 3.9 | 4931.353 |
| m10 | Hz | 5420.301, 5420.049, 5420.031 | -3.3e-4 % | 0.1 % | 3.8 | 5420.03 |
| m12 | Hz | 5995.051, 5994.972, 5994.966 | -9.2e-5 % | 0.1 % | 3.8 | 5994.966 |
| m15 | Hz | 6419.798, 6419.21, 6419.169 | -6.5e-4 % | 0.1 % | 3.8 | 6419.165 |
| m18 | Hz | 7253.322, 7252.825, 7252.79 | -4.8e-4 % | 0.1 % | 3.8 | 7252.787 |
| m25 | Hz | 8369.244, 8368.962, 8368.942 | -2.3e-4 % | 0.1 % | 3.8 | 8368.94 |
| m30 | Hz | 9254.539, 9252.473, 9252.326 | -1.6e-3 % | 0.1 % | 3.8 | 9252.315 |
| m95 | Hz | 18032.13, 17998.66, 17997.3 | -0.0076 % | 0.1 % | 4.6 | 17997.24 |

## What the result depends on
| Change | m7, % | m8, % | m9, % | m10, % | m12, % | m15, % | m18, % | m25, % | m30, % | m95, % |
|---|---|---|---|---|---|---|---|---|---|---|
| L = 1473.5 | +0.03 | +0.01 | +0.03 | +0.03 | +0.02 | +0.03 | +0.02 | +0.02 | +0.02 | +0.02 |
| L = 1474.5 | -0.03 | -0.01 | -0.03 | -0.03 | -0.02 | -0.03 | -0.02 | -0.02 | -0.02 | -0.02 |
| W = 354.5 | +0.02 | +0.09 | +0.03 | +0.04 | +0.07 | +0.02 | +0.08 | +0.07 | +0.07 | +0.07 |
| W = 355.5 | -0.02 | -0.09 | -0.03 | -0.04 | -0.07 | -0.02 | -0.08 | -0.07 | -0.07 | -0.07 |
| nu = 0.33 with its own fitted E | +1.19 | +1.86 | +1.09 | +1.45 | +2.17 | +1.36 | +0.70 | -3.16 | +1.16 | +1.11 |

## Assumed
- E 71.9 GPa and nu 0.41 from the fit to the six lowest measured modes; relative misfit 0.25 % (root mean square)
- plane stress, uniform isotropic metal, exact rectangle, no air, damping or supports
- no published value of this paper was remembered by the runner

## To note
- Nothing was flagged.
- Misses: modes 12 and 25. The fit gave nu = 0.41, inside the allowed range but high for aluminium (first guess 0.33); the six low modes fix nu only weakly (misfit 0.25 % at 0.41, 0.55 % at 0.33). The variation with nu = 0.33 and its own fitted E, frozen before the key was opened, moves every graded mode to within 1.5 % of the measured values, modes 12 and 25 to -0.7 % and -0.4 %. This points to the fitted nu as the cause. It is a variation and does not replace the main result. Why the low modes prefer a higher nu is open; mode 5 stays at least 0.53 % low over the whole searched range.
- Pairs closer than 0.5 %: modes 13 and 14 (0.03 %), 25 and 26 (0.45 %), 94 and 95 (0.19 %), 95 and 96 (0.09 %). Mode 25 is graded; exchanging it with 26 would not help. The other modes from 1 to 31 are further apart.
- Mode numbers: three free motions at 0 Hz, no missed eigenvalue reported by the solver, same order on all three meshes.
- The fit itself: CALIBRATION-RULE.md, calibration-frozen.txt (hashes, before the first solve), calibration.json.
- Not checked: a 3D model of the 6.35 mm thickness; anisotropy of rolled plate.

## Gaps
- No paper-specific code.
- The command has no step for fitting inputs to calibration values; calibrate.ts does it with the solve function of the command.
- The command has no rule "n-th mode above 0 Hz"; the scalar f_(n+2) was used, after checking that exactly three modes lie at 0 Hz.
- Not added to ENGINE-FEEDBACK.md: outside the files of this run.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.6e-7
- Engine note: eigen: the reported residual 9.9e-1 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 7.7e-9
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.2e-8
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 8.6e-9
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.9e-7
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.2e-7
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 9.4e-9
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 3 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.1e-8

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 24.9 | 1125 | 2026-12-26T16:05:17-08:00 |
| converge | 3 | 52.8 | 1125 | 2026-12-26T16:05:46-08:00 |
| vary | 6 | 92 | 715 | 2026-12-26T16:07:04-08:00 |

Engine @amp/physics 0.0.1, commit 415ce3b, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/arreolalucas2016/setup.yaml run` with the inputs in `attempt-1/inputs`.
