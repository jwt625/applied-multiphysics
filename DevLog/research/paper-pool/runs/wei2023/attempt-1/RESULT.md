# Chip with sixteen hot spots, cooled by water jets

T. Wei, High efficiency polymer based direct multi-jet impingement cooling solution for high power devices, PhD thesis, KU Leuven (2020), arXiv:2310.11663 (2023), doi 10.48550/arXiv.2310.11663

**0 of 0 graded targets are within the limit.** Frozen 2026-12-26T14:35:20-08:00; key opened 2026-12-26T14:37:05-08:00.

The graded quantity is the mean of the four spots: simulated 2.243 K, measured 2.043 K (mean of 2.12, 2.20, 1.90 and 1.95 K), +9.8 %, within the limit of 15 %: **pass**. This one number was worked out by hand after the key was opened, because the command cannot average rows of the key; the counts above therefore say 0 of 0. The simple formula gives 1.663 K, -18.6 %, outside the limit. The model gives four nearly equal spots (2.20 to 2.28 K); the measured ones spread more (1.90 to 2.20 K), so the third spot alone is 18 % high. One uniform heat transfer coefficient cannot show such differences.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Hot spot at x = 1.2 mm, highest sensor | K | 2.12 | measured | 2.2466 | +5.97 | 15 % | reported | 1.6631 | -21.55 |
| Hot spot at x = 2.9 mm, highest sensor | K | 2.2 | measured | 2.2816 | +3.71 | 15 % | reported | 1.6631 | -24.41 |
| Hot spot at x = 4.85 mm, highest sensor | K | 1.9 | measured | 2.2411 | +17.95 | 15 % | reported | 1.6631 | -12.47 |
| Hot spot at x = 6.8 mm, highest sensor | K | 1.95 | measured | 2.2017 | +12.91 | 15 % | reported | 1.6631 | -14.71 |
| Mean of the four hot spots | K |  |  | 2.2427 |  |  | reported |  |  |
| Lowest sensor between spots 1 and 2 of the row | K |  |  | 0.88611 |  |  | reported |  |  |
| Lowest sensor between spots 2 and 3 of the row | K |  |  | 0.75973 |  |  | reported |  |  |
| Lowest sensor between spots 3 and 4 of the row | K |  |  | 0.73846 |  |  | reported |  |  |

Simple formula: Thin plate with a disc source of the same area, one spot alone, P/(2 pi k t) (ln(2/(a sqrt(h/(k t)))) + 1/2 - 0.5772); no temperature drop through the thickness and no neighbours.


Uncertainty of the reference: Hot spot at x = 6.8 mm, highest sensor: 1.5 % stated for the sensor sensitivity (Table 2.6); 2.61 % for the heat transfer coefficient (Table 2.7); 2 to 5 % of the power leaves through the package (p.187); about 0.04 K from reading.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| heat flux with a cosine pattern of 2 mm period on the whole front face | K | 1.804085 | 1.804153 | +3.7e-3 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| spot1 | K | 2.232209, 2.247559, 2.246636 | -0.0410 |  |  |
| spot2 | K | 2.257281, 2.285707, 2.281563 | -0.1813 |  |  |
| spot3 | K | 2.216191, 2.244976, 2.241088 | -0.1732 |  |  |
| spot4 | K | 2.189837, 2.196435, 2.201693 | +0.2394 | 0.33 | 2.222297 |
| spot_mean | K | 2.223879, 2.243669, 2.242745 | -0.0412 |  |  |
| gap1 | K | 0.8873432, 0.8857828, 0.8861095 | +0.0369 |  |  |
| gap2 | K | 0.7588379, 0.7595317, 0.7597271 | +0.0257 | 1.8 | 0.7598037 |
| gap3 | K | 0.735517, 0.7384921, 0.7384609 | -4.2e-3 |  |  |

## What the result depends on
| Change | spot1, % | spot2, % | spot3, % | spot4, % | gap1, % | gap2, % | gap3, % |
|---|---|---|---|---|---|---|---|
| h_cool = 5.0e4[W/(m^2*K)] | +14.64 | +15.19 | +14.84 | +14.06 | +36.33 | +40.45 | +39.48 |
| h_cool = 8.0e4[W/(m^2*K)] | -6.39 | -6.62 | -6.45 | -6.15 | -15.41 | -16.82 | -16.51 |
| k_si = 150[W/(m*K)] | -0.39 | -0.38 | -0.38 | -0.40 | +0.01 | +0.08 | +0.07 |
| heat only in two strips of 0.2 by 0.1 mm per cell | -1.77 | -1.89 | -1.11 | -0.38 | -2.68 | -2.74 | -1.86 |

## Assumed
- Uniform heat transfer coefficient, 6.8e4 W/(m2 K), derived in the blind file from a test with uniform power; the jets and the flow are not solved
- Heat uniform over each 0.48 mm square, 3.3 W / 16 each
- Spots sit on whole cells (5-6, 12-13, 20-21, 28-29 on each axis), within the reading error of 0.12 mm
- Insulated edges and front face; no heat through the board
- A sensor reads the temperature at the centre of its cell on the front face; the highest of the four cells of a spot is taken
- Whole chip solved, since the spot positions are not mirror images of each other
- No measured value was known to the runner before the run

## To note
- Places in the key given after it was opened (values unchanged): spot1, spot2, spot3, spot4.
- Between the spots the model gives 0.89, 0.76 and 0.74 K; measured 0.8 to 1.0 K (a range, not graded). The model is a little high in the spots and at or below the lower end between them. That fits a coefficient that is higher under the jets than between them, but this was not tested: cause open.
- The heat transfer coefficient matters most: its range of 5.0e4 to 8.0e4 moves the spots by +15 % to -6 %. Two heater strips per cell instead of an even square change them by at most 2 %; that run does not follow the strips with the mesh, so its heat is approximate.
- Limit and simple formula were fixed before the key was opened. The places in the key were corrected afterwards (key-map.yaml): the key lists the four values without positions.

## Gaps
- No paper-specific code.
- The command cannot compare with the mean of several key rows (`packages/eval/src/repro/compare.ts:28`).
- Engine note: mesh: layer stack 'chip' (1 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.20e+5 flop/DOF < 3e+5): direct (Cholesky), 114375 DOF
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.46e+3 flop/DOF < 3e+5): direct (Cholesky), 5727 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.36e+4 flop/DOF < 3e+5): direct (Cholesky), 17376 DOF

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 4.5 | 780 | 2026-12-26T14:35:25-08:00 |
| converge | 3 | 6 | 780 | 2026-12-26T14:35:28-08:00 |
| vary | 5 | 23 | 780 | 2026-12-26T14:35:47-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/wei2023/setup.yaml run` with the inputs in `attempt-1/inputs`.
