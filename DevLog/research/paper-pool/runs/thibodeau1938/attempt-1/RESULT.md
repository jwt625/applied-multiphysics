# Rigid disk bonded in a stretched rubber sheet, difference of the principal stresses on two axes

W. E. Thibodeau, L. A. Wood, Photoelastic determination of stresses around a circular inclusion in rubber, J. Res. NBS 20, 393-409 (1938), doi 10.6028/jres.020.027

**19 of 19 graded targets are within the limit.** The simple formula is within it for 19 of 19. Frozen 2026-12-26T16:04:14-08:00; key opened 2026-12-26T16:04:31-08:00.

This is an input check: the textbook formula for an endless sheet passes everywhere too, with a mean absolute difference of 0.041 against 0.051 for the simulation. The simulation is closer to the real sheet (width, clamps) but not closer to the measurement, so the paper does not show an advantage of the solver.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Stress difference over mean stress, across the load, r/a = 2.17 | 1 | 1.037 | measured | 1.0968 | +5.77 | 0.1 | pass | 1.1029 | +6.35 |
| Stress difference over mean stress, across the load, r/a = 1.77 | 1 | 1.055 | measured | 1.0962 | +3.91 | 0.1 | pass | 1.0932 | +3.62 |
| Stress difference over mean stress, across the load, r/a = 1.58 | 1 | 1.028 | measured | 1.0642 | +3.52 | 0.1 | pass | 1.0583 | +2.95 |
| Stress difference over mean stress, across the load, r/a = 1.33 | 1 | 0.889 | measured | 0.92231 | +3.75 | 0.1 | pass | 0.91468 | +2.89 |
| Stress difference over mean stress, across the load, r/a = 1.23 | 1 | 0.821 | measured | 0.79398 | -3.29 | 0.1 | pass | 0.78644 | -4.21 |
| Stress difference over mean stress, across the load, r/a = 1.16 | 1 | 0.619 | measured | 0.65683 | +6.11 | 0.1 | pass | 0.64995 | +5.00 |
| Stress difference over mean stress, across the load, r/a = 1.11 | 1 | 0.495 | measured | 0.52259 | +5.57 | 0.1 | pass | 0.51769 | +4.58 |
| Stress difference over mean stress, across the load, r/a = 1.09 | 1 | 0.415 | measured | 0.45901 | +10.60 | 0.1 | pass | 0.45429 | +9.47 |
| Stress difference over mean stress, across the load, r/a = 1.06 | 1 | 0.317 | measured | 0.34911 | +10.13 | 0.1 | pass | 0.34556 | +9.01 |
| Stress difference over mean stress, along the load, r/a = 3.58 | 1 | 1.051 | measured | 1.1253 | +7.07 | 0.1 | pass | 1.1087 | +5.49 |
| Stress difference over mean stress, along the load, r/a = 3.02 | 1 | 1.115 | measured | 1.1716 | +5.08 | 0.1 | pass | 1.1465 | +2.82 |
| Stress difference over mean stress, along the load, r/a = 2.56 | 1 | 1.171 | measured | 1.2208 | +4.25 | 0.1 | pass | 1.1921 | +1.80 |
| Stress difference over mean stress, along the load, r/a = 2.12 | 1 | 1.213 | measured | 1.2825 | +5.73 | 0.1 | pass | 1.2521 | +3.22 |
| Stress difference over mean stress, along the load, r/a = 1.85 | 1 | 1.251 | measured | 1.3256 | +5.96 | 0.1 | pass | 1.2943 | +3.46 |
| Stress difference over mean stress, along the load, r/a = 1.54 | 1 | 1.286 | measured | 1.3577 | +5.58 | 0.1 | pass | 1.3265 | +3.15 |
| Stress difference over mean stress, along the load, r/a = 1.35 | 1 | 1.23 | measured | 1.3296 | +8.09 | 0.1 | pass | 1.2994 | +5.64 |
| Stress difference over mean stress, along the load, r/a = 1.19 | 1 | 1.169 | measured | 1.2119 | +3.67 | 0.1 | pass | 1.1852 | +1.38 |
| Stress difference over mean stress, along the load, r/a = 1.095 | 1 | 1.072 | measured | 1.0497 | -2.08 | 0.1 | pass | 1.0268 | -4.22 |
| Stress difference over mean stress, along the load, r/a = 1.06 | 1 | 1.032 | measured | 0.95952 | -7.02 | 0.1 | pass | 0.93889 | -9.02 |
| Largest value across the load | 1 |  |  | 1.1028 |  |  | reported |  |  |
| Place of the largest value across the load, r/a | 1 |  |  | 1.9604 |  |  | reported |  |  |
| Largest value along the load | 1 |  |  | 1.3578 |  |  | reported |  |  |
| Place of the largest value along the load, r/a | 1 |  |  | 1.5424 |  |  | reported |  |  |

Simple formula: Rigid disk in an endless sheet under tension (Muskhelishvili), plane stress, k = (3 - nu)/(1 + nu); across the load 1 + (2/k - (k - 1)/2) q - 3 q^2/k, along the load 1 + (2/k + (k - 1)/2) q - 3 q^2/k, with q = (a/r)^2.


Uncertainty of the reference: Stress difference over mean stress, across the load, r/a = 1.06: up to 5 % from the use of one mean thickness; Stress difference over mean stress, along the load, r/a = 1.06: as above.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| rigid disk in an endless sheet (Muskhelishvili), x axis, r/a = 1.06 | 1 | 0.3455612 | 0.3450383 | -0.1513 | 0.003 |
| rigid disk in an endless sheet (Muskhelishvili), x axis, r/a = 1.35 | 1 | 0.9336138 | 0.9334227 | -0.0205 | 0.003 |
| rigid disk in an endless sheet (Muskhelishvili), x axis, r/a = 2.12 | 1 | 1.103722 | 1.103667 | -4.9e-3 | 0.003 |
| rigid disk in an endless sheet (Muskhelishvili), y axis, r/a = 1.06 | 1 | 0.9388938 | 0.9384841 | -0.0436 | 0.003 |
| rigid disk in an endless sheet (Muskhelishvili), y axis, r/a = 1.35 | 1 | 1.299413 | 1.299168 | -0.0189 | 0.003 |
| rigid disk in an endless sheet (Muskhelishvili), y axis, r/a = 2.12 | 1 | 1.252055 | 1.251994 | -4.9e-3 | 0.003 |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| x_2p17 | 1 | 1.09892, 1.097035, 1.096837 | -0.0181 % | 0.5 % | 3.2 | 1.096814 |
| x_1p77 | 1 | 1.093362, 1.097319, 1.09625 | -0.0974 % | 0.5 % |  |  |
| x_1p58 | 1 | 1.06489, 1.06388, 1.064165 | +0.0268 % | 0.5 % |  |  |
| x_1p33 | 1 | 0.9177939, 0.9220403, 0.9223079 | +0.0290 % | 0.5 % | 4 | 0.9223259 |
| x_1p23 | 1 | 0.7997783, 0.7947068, 0.7939831 | -0.0911 % | 0.5 % | 2.8 | 0.7938626 |
| x_1p16 | 1 | 0.6494585, 0.6583798, 0.6568285 | -0.2356 % | 0.5 % |  |  |
| x_1p11 | 1 | 0.5232596, 0.5222818, 0.5225863 | +0.0583 % | 0.5 % |  |  |
| x_1p09 | 1 | 0.4544876, 0.4577423, 0.4590077 | +0.2764 % | 0.5 % | 1.4 | 0.4598126 |
| x_1p06 | 1 | 0.3462994, 0.3482411, 0.3491091 | +0.2493 % | 0.5 % | 1.2 | 0.3498109 |
| y_3p58 | 1 | 1.126658, 1.12549, 1.125343 | -0.0130 % | 0.5 % | 3 | 1.125322 |
| y_3p02 | 1 | 1.172499, 1.171803, 1.171633 | -0.0145 % | 0.5 % | 2 | 1.171579 |
| y_2p56 | 1 | 1.222415, 1.221224, 1.22082 | -0.0331 % | 0.5 % | 1.6 | 1.220613 |
| y_2p12 | 1 | 1.28375, 1.283024, 1.282501 | -0.0408 % | 0.5 % | 0.47 | 1.281144 |
| y_1p85 | 1 | 1.331278, 1.32643, 1.32559 | -0.0634 % | 0.5 % | 2.5 | 1.325414 |
| y_1p54 | 1 | 1.353496, 1.358614, 1.357738 | -0.0645 % | 0.5 % |  |  |
| y_1p35 | 1 | 1.330089, 1.329332, 1.329557 | +0.0169 % | 0.5 % |  |  |
| y_1p19 | 1 | 1.205955, 1.212028, 1.211948 | -0.0066 % | 0.5 % |  |  |
| y_1p095 | 1 | 1.045958, 1.049225, 1.049735 | +0.0486 % | 0.5 % | 2.7 | 1.049829 |
| y_1p06 | 1 | 0.9600823, 0.9592123, 0.9595156 | +0.0316 % | 0.5 % |  |  |
| peak_x | 1 | 1.106516, 1.103196, 1.102777 | -0.0381 % | 0.5 % | 3 | 1.102716 |
| peak_y | 1 | 1.357658, 1.358766, 1.357805 | -0.0707 % | 0.5 % |  |  |

## What the result depends on
| Change | x_2p17, % | x_1p77, % | x_1p58, % | x_1p33, % | x_1p23, % | x_1p16, % | x_1p11, % | x_1p09, % | x_1p06, % | y_3p58, % | y_3p02, % | y_2p56, % | y_2p12, % | y_1p85, % | y_1p54, % | y_1p35, % | y_1p19, % | y_1p095, % | y_1p06, % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| size before stretching (29.8 cm wide, 41.2 cm between clamps) | +0.90 | +0.87 | +1.02 | +1.06 | +1.08 | +0.70 | +1.02 | +0.89 | +0.92 | -3.60 | -2.10 | -1.11 | -0.45 | -0.12 | +0.30 | +0.56 | +0.66 | +0.78 | +0.91 |
| nu = 0.45 | -1.83 | -2.49 | -2.90 | -3.66 | -4.15 | -4.67 | -5.32 | -5.71 | -6.67 | -0.41 | -0.44 | -0.42 | -0.31 | -0.14 | +0.35 | +1.10 | +2.58 | +4.64 | +5.98 |
| nu = 0.49 | -0.36 | -0.49 | -0.57 | -0.72 | -0.81 | -0.91 | -1.02 | -1.09 | -1.26 | -0.09 | -0.09 | -0.09 | -0.07 | -0.04 | +0.06 | +0.21 | +0.50 | +0.91 | +1.18 |
| stiff = 100 | -0.05 | -0.02 | +0.04 | +0.28 | +0.56 | +0.98 | +1.60 | +2.02 | +3.10 | -0.13 | -0.17 | -0.22 | -0.27 | -0.32 | -0.35 | -0.35 | -0.28 | -0.14 | -0.03 |
| stiff = 1000 | -4.4e-3 | -2.0e-3 | +3.3e-3 | +0.03 | +0.05 | +0.09 | +0.15 | +0.18 | +0.28 | -0.01 | -0.02 | -0.02 | -0.03 | -0.03 | -0.03 | -0.03 | -0.03 | -0.01 | -3.1e-3 |
| clamps free to slide sideways | -3.38 | -4.22 | -4.60 | -5.18 | -5.54 | -5.97 | -6.56 | -6.94 | -7.90 | -2.47 | -3.63 | -4.24 | -4.59 | -4.71 | -4.76 | -4.72 | -4.59 | -4.38 | -4.24 |
| disk radius 1 percent larger, same points | -0.07 | -0.26 | -0.47 | -1.54 | -2.79 | -4.69 | -6.25 | -8.21 | -12.02 | +0.15 | +0.19 | +0.20 | +0.19 | +0.20 | -0.10 | -0.41 | -1.13 | -2.38 | -3.20 |

## Assumed
- Input check rather than a test of the solver, because the simple formula of an endless sheet was expected to pass before any run.
- Small strain on the stretched shape; the real sheet was stretched by 12 percent. Large strain is not solved.
- Poisson ratio 0.5 with free faces, entered as 0.499999 because the model checker refuses 0.5 also for plane stress; the disk has the thickness of the sheet and is 10^4 times stiffer.
- T is the mean stress along the load on a cross-section 16 cm above the centre (200 points); by balance of forces it equals the clamp force over width and thickness.
- Drawn geometry checked against the blind file before the first solve (quarter sheet 14.15 x 23.05 cm, disk radius 2.61 cm).
- The known answer was first tried on a sheet only 2 widths long; the clamps then raised all six values by 0.02 to 0.04 and the test failed. The test sheet is now 5 widths long; model, mesh and limits are unchanged.
- No measured value of this paper was remembered. The theory of a rigid disk in an endless sheet is textbook knowledge.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- No miss, but little margin: along the load at r/a = 1.35 the difference is 0.0996 with a limit of 0.1. The simulation is above the measurement at 16 of 19 points (largest +0.100, lowest -0.072). Cause open. The clamps matter: letting them slide sideways lowers the values by 2 to 8 percent. The blind file fixes them as not sliding, so this was not changed.
- Close to the rim the place matters most: a disk 1 percent larger changes the value at r/a = 1.06 by -12 percent across the load.
- Not attempted: large strain (the sheet was stretched by 12 percent), change of thickness close to the disk, the slightly thicker disk.

## Gaps
- Paper-specific code `hook.ts` (edit, extract peak_x, extract place_x, extract peak_y, extract place_y): no extraction of the largest value, or its place, of a sum of fields along a line
- The engine has no large-strain elasticity. The model checker refuses a Poisson ratio of 0.5 also for plane stress, where it is a valid value. Both are given in the report of this batch; ENGINE-FEEDBACK.md was not edited.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 1.2 | 415 | 2026-12-26T16:04:15-08:00 |
| converge | 3 | 2.3 | 415 | 2026-12-26T16:04:17-08:00 |
| vary | 8 | 4.8 | 287 | 2026-12-26T16:04:23-08:00 |

Engine @amp/physics 0.0.1, commit 415ce3b, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/thibodeau1938/setup.yaml run` with the inputs in `attempt-1/inputs`.
