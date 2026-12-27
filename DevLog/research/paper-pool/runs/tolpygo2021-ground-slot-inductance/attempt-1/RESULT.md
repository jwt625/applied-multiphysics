# Niobium stripline at slots in both ground planes, inductance over that without slots

S. K. Tolpygo, E. B. Golden, T. J. Weir, V. Bolkhovsky, "Inductance of superconductor integrated circuit features with sizes down to 120 nm", Supercond. Sci. Technol. (2021), doi 10.1088/1361-6668/ac04b9

**3 of 3 graded targets are within the limit.** The simple formula is within it for 2 of 3. Frozen 2026-12-27T02:55:10-08:00; key opened 2026-12-27T03:06:48-08:00.

The three stripline ratios are 1.1 to 1.9 % above the measured ones. The simple formula stays within the limit for the slots of 1 and 2 um and misses the slot of 4 um (-5.0 %), so the widest slot is the only place where the field solution decides pass or miss. The test does not cover the slot ends, and it holds for ratios, not for the inductance itself. The microstrip ratio is report only and does not count.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| stripline, no slot | uH/m |  |  | 0.57359 |  |  | reported |  |  |
| stripline, slot 1 um | uH/m |  |  | 0.6751 |  |  | reported |  |  |
| stripline, slot 2 um | uH/m |  |  | 0.77537 |  |  | reported |  |  |
| stripline, slot 4 um | uH/m |  |  | 0.90731 |  |  | reported |  |  |
| microstrip, no slot | uH/m |  |  | 0.75439 |  |  | reported |  |  |
| microstrip, slot 1 um | uH/m |  |  | 0.79338 |  |  | reported |  |  |
| stripline, slot 1 um over no slot | 1 | 1.155 | measured | 1.177 | +1.90 | 4 % | pass | 1.1333 | -1.88 |
| stripline, slot 2 um over no slot | 1 | 1.33 | measured | 1.3518 | +1.64 | 4 % | pass | 1.2846 | -3.41 |
| stripline, slot 4 um over no slot | 1 | 1.565 | measured | 1.5818 | +1.07 | 4 % | pass | 1.4869 | -4.99 |
| microstrip, slot 1 um over no slot | 1 | 1.035 | measured | 1.0517 | +1.61 | 4 % | reported | 1.0428 | +0.75 |

Simple formula: Round wire of radius 0.2235 (w + t) with uniform current between thin perfect planes moved back by lambda coth(t/lambda); a slot of half width a moves a plane at distance y to sqrt(y^2 + a^2). This is exact for a thin wire over one thin perfect plane with a slot; for two planes it is an estimate.


Uncertainty of the reference: stripline, slot 4 um over no slot: value at 2 um printed on p.12, the others figure_read +/-0.01; three places on the wafer, one place only for the widest slot; microstrip, slot 1 um over no slot: figure_read +/-0.01.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| line between two flat planes at different distances | uH/m | 0.3395612 | 0.3395609 | -8.3e-5 | 0.01 % |
| round coaxial line with penetration depth 100 nm | uH/m | 0.1694788 | 0.1694785 | -1.6e-4 | 0.05 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| L_0 | uH/m | 0.5735448, 0.5735867, 0.5735904 | +6.3e-4 % | 0.1 % | 3.5 | 0.5735907 |
| L_1 | uH/m | 0.6750214, 0.6750914, 0.6750967 | +7.9e-4 % | 0.1 % | 3.7 | 0.6750971 |
| L_2 | uH/m | 0.7752536, 0.7753621, 0.7753706 | +1.1e-3 % | 0.1 % | 3.7 | 0.7753713 |
| L_4 | uH/m | 0.9071448, 0.9072983, 0.9073107 | +1.4e-3 % | 0.1 % | 3.6 | 0.9073118 |
| M_0 | uH/m | 0.7543331, 0.7543807, 0.7543854 | +6.3e-4 % | 0.1 % | 3.3 | 0.754386 |
| M_1 | uH/m | 0.7932967, 0.7933703, 0.7933763 | +7.6e-4 % | 0.1 % | 3.6 | 0.7933768 |
| ratio_1 | 1 | 1.176929, 1.176965, 1.176967 | +1.6e-4 % | 0.1 % | 4.3 | 1.176967 |
| ratio_2 | 1 | 1.351688, 1.351778, 1.351785 | +4.6e-4 % | 0.1 % | 3.9 | 1.351785 |
| ratio_4 | 1 | 1.581646, 1.581798, 1.58181 | +7.3e-4 % | 0.1 % | 3.7 | 1.581811 |
| micro_1 | 1 | 1.051653, 1.051684, 1.051686 | +1.2e-4 % | 0.1 % | 4.6 | 1.051686 |

## What the result depends on
| Change | ratio_1, % | ratio_2, % | ratio_4, % | micro_1, % | L_0, % |
|---|---|---|---|---|---|
| off = 0.1 | -0.37 | -0.15 | -0.05 | +2.7e-5 | -4.5e-5 |
| w = 0.225 | -0.78 | -1.41 | -2.02 | -0.21 | +5.94 |
| w = 0.275 | +0.73 | +1.33 | +1.93 | +0.19 | -5.11 |
| hb = 0.585 | +0.12 | +0.27 | +0.36 | +0.37 | -0.34 |
| hb = 0.645 | -0.11 | -0.24 | -0.33 | -0.33 | +0.31 |
| ht = 0.17 | +1.75 | +2.12 | +2.20 | -3.9e-6 | -2.11 |
| ht = 0.23 | -1.46 | -1.81 | -1.90 | +3.9e-5 | +1.90 |
| tl = 0.19 | -0.15 | -0.35 | -0.60 | -0.05 | +2.32 |
| tl = 0.21 | +0.13 | +0.32 | +0.56 | +0.04 | -2.13 |
| both planes 190 nm | +0.11 | +0.10 | +0.06 | +0.05 | +0.03 |
| both planes 210 nm | -0.10 | -0.10 | -0.07 | -0.04 | -0.03 |
| lam = 0.081 | +1.27 | +2.33 | +3.33 | +0.21 | -7.65 |
| lam = 0.099 | -1.18 | -2.14 | -3.06 | -0.21 | +8.33 |
| planes twice as wide | -1.0e-3 | -0.01 | -0.03 | -0.01 | -2.4e-5 |
| window twice as large | +2.3e-4 | +1.0e-3 | +4.8e-3 | +2.9e-4 | -2.9e-5 |

## Assumed
- printed sizes and 90 nm penetration depth in all metals; section only, no share of the slot ends
- upper and lower slot have the same width and are centred on the line
- plane width is not given, 20 um on each side of the slot; all plane parts at one voltage per length and no trapped flux
- no measured value of this paper is remembered by the runner

## To note
- No graded miss. Blind: the key was not in the clone until the results were frozen in `results-frozen.json`; nothing was changed afterwards.
- The printed limit of 4 % on the microstrip line of the table was entered because the command asks for one; the blind file makes this value report only.
- Thoughts after the comparison, not tested: all four ratios are high, by 1.1 to 1.9 %. The reading error of the figure (+/-0.01, 0.6 to 1.0 % of the ratios) covers part of it; the 2 um value is printed in the text, so reading does not explain that one. A penetration depth 10 % larger lowers the three stripline ratios by 1.2, 2.1 and 3.1 %, an upper oxide 30 nm thicker by 1.5, 1.8 and 1.9 %: each is of the size of the difference. Which input it is, is open.
- Not attempted: slot ends in 3D, a second independent solver.

## Gaps
- No paper-specific code.
- For the coordinator to add to ENGINE-FEEDBACK.md (closed to runners). No solver fault was found; these are missing notes and inconveniences:
  - No note when flux passes thin superconducting planes and closes outside. Seen in a first version of the flat-plate test, before the freeze: planes 150 and 200 nm thick, `magnetic-insulation` on both outer walls 0.5 um behind them, result 0.1 % below the exact value. With the potential given on one wall only it agrees to 0.0001 %. The engine solved what was asked; the model of the test was wrong.
  - `params` of the setup are also applied to a `known` case that brings its own model, and stop there with "no such param". Way around: leave them out and use the defaults of the model.
  - Mesh level 2 is meshed anew, not nested with levels 1 and 0.5; only the step from 1 to 0.5 is a nested refinement.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: memory: about 1.2 GB (estimate made before the solve) for the direct solver with 279301 unknowns
- Engine note: memory: about 1.2 GB (estimate made before the solve) for the direct solver with 292385 unknowns
- Engine note: memory: about 1.2 GB (estimate made before the solve) for the direct solver with 295603 unknowns
- Engine note: memory: about 1.2 GB (estimate made before the solve) for the direct solver with 298999 unknowns
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 6 | 61.2 | 1538 | 2026-12-27T02:56:12-08:00 |
| converge | 18 | 77.1 | 1538 | 2026-12-27T02:56:35-08:00 |
| vary | 96 | 179.1 | 651 | 2026-12-27T02:59:36-08:00 |

Engine @amp/physics 0.0.1, commit 7550537, source 3f57b9bc9396, Node v24.24.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/tolpygo2021-ground-slot-inductance/setup.yaml run` with the inputs in `attempt-1/inputs`.
