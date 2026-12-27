# Niobium striplines and microstrips, inductance per length

S. K. Tolpygo, E. B. Golden, T. J. Weir, V. Bolkhovsky, "Inductance of superconductor integrated circuit features with sizes down to 120 nm", Supercond. Sci. Technol. (2021), doi 10.1088/1361-6668/ac04b9

**5 of 6 graded targets are within the limit.** The simple formula is within it for 5 of 6. Frozen 2026-12-27T02:59:37-08:00; key opened 2026-12-27T03:06:49-08:00.

Five of six graded values are within the limit; **the microstrip 2215 nm above its plane is a miss (+7.4 %, limit 6 %)**. For the 0.35 um stripline and all four microstrips a simple formula gives the same values as the solver within 0.7 %, and it fails at the same microstrip. These targets therefore test the inputs (width, penetration depth, height) more than the solver. The two asymmetric striplines are report only and do not count.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| symmetric stripline, width 0.35 um | uH/m | 0.41 | measured | 0.42345 | +3.28 | 10 % | pass | 0.42573 | +3.84 |
| symmetric stripline, width 1 um | uH/m | 0.189 | measured | 0.20157 | +6.65 | 10 % | pass | 0.18862 | -0.20 |
| asymmetric stripline, line on layer 5 | uH/m | 0.305 | measured | 0.28254 | -7.36 | 10 % | reported | 0.26692 | -12.49 |
| asymmetric stripline, line on layer 6 | uH/m | 0.258 | measured | 0.23881 | -7.44 | 10 % | reported | 0.22343 | -13.40 |
| microstrip, height 280 nm | uH/m | 0.71 | measured | 0.72423 | +2.00 | 6 % | pass | 0.72899 | +2.68 |
| microstrip, height 615 nm | uH/m | 0.83 | measured | 0.82934 | -0.08 | 6 % | pass | 0.83317 | +0.38 |
| microstrip, height 1015 nm | uH/m | 0.915 | measured | 0.90985 | -0.56 | 6 % | pass | 0.91368 | -0.14 |
| microstrip, height 2215 nm | uH/m | 0.975 | measured | 1.0473 | +7.41 | 6 % | miss | 1.0517 | +7.87 |
| microstrip, height 2330 nm from one section | uH/m |  |  | 1.0565 |  |  | reported |  |  |

Simple formula: Narrow lines: round wire of radius 0.2235 (w + t) with uniform current between or over perfect planes moved back by lambda coth(t/lambda), plus mu0 lambda^2/(w t). Symmetric stripline of 1 um width: flat plates with the fringing width 0.441 b added. The two asymmetric lines of 1 um width use the wire formula outside its range.


Uncertainty of the reference: symmetric stripline, width 1 um: standard deviation 4.3 and 4.5 %, the centre die is about 12 % above the mean; asymmetric stripline, line on layer 6: wafer difference 2.9 and 1.0 %; method about 1.4 %; microstrip, height 2215 nm: figure_read +/-0.015.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| line between two flat planes at different distances | uH/m | 0.3395612 | 0.3395609 | -8.3e-5 | 0.01 % |
| round coaxial line with penetration depth 100 nm | uH/m | 0.1694788 | 0.1694785 | -1.6e-4 | 0.05 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| strip_035 | uH/m | 0.4234244, 0.4234499, 0.4234518 | +4.7e-4 % | 0.1 % | 3.7 | 0.423452 |
| strip_100 | uH/m | 0.2015572, 0.2015648, 0.2015653 | +2.6e-4 % | 0.1 % | 3.8 | 0.2015653 |
| layer_5 | uH/m | 0.2825305, 0.2825403, 0.2825411 | +3.0e-4 % | 0.1 % | 3.5 | 0.2825412 |
| layer_6 | uH/m | 0.238805, 0.2388142, 0.2388148 | +2.8e-4 % | 0.1 % | 3.8 | 0.2388149 |
| micro_280 | uH/m | 0.7241696, 0.724225, 0.7242298 | +6.6e-4 % | 0.1 % | 3.5 | 0.7242302 |
| micro_615 | uH/m | 0.8292661, 0.8293387, 0.8293447 | +7.3e-4 % | 0.1 % | 3.6 | 0.8293453 |
| micro_1015 | uH/m | 0.9097624, 0.9098384, 0.9098464 | +8.7e-4 % | 0.1 % | 3.3 | 0.9098473 |
| micro_2215 | uH/m | 1.047166, 1.047264, 1.047277 | +1.2e-3 % | 0.1 % | 3 | 1.047278 |
| micro_2330 | uH/m | 1.056412, 1.056515, 1.056527 | +1.2e-3 % | 0.1 % | 3 | 1.056529 |

## What the result depends on
| Change | strip_035, % | strip_100, % | layer_5, % | layer_6, % | micro_280, % | micro_615, % | micro_1015, % | micro_2215, % |
|---|---|---|---|---|---|---|---|---|
| width 25 nm smaller | +4.73 | +2.03 | +1.90 | +1.86 | +6.84 | +5.98 | +5.45 | +4.74 |
| width 25 nm larger | -4.26 | -1.95 | -1.83 | -1.79 | -5.61 | -4.91 | -4.48 | -3.89 |
| lam = 0.081 | -7.88 | -6.93 | -6.45 | -5.94 | -7.48 | -6.22 | -5.58 | -4.76 |
| lam = 0.099 | +8.52 | +7.43 | +6.95 | +6.32 | +8.18 | +6.82 | +6.12 | +5.24 |
| planes twice as wide | +7.3e-6 | +1.2e-5 | +2.8e-6 | -1.7e-5 | -2.8e-3 | -0.01 | -0.01 | -0.04 |
| window twice as large | +4.9e-5 | +1.2e-5 | +3.6e-5 | +1.0e-5 | +0.01 | +0.01 | +0.03 | +0.09 |

## Assumed
- printed sizes and 90 nm penetration depth in all metals, rectangular section
- plane width is not given, 47 um on each side of the line, at least 20 times every height
- both planes at one voltage per length, joined by vias far away
- removed metal between line and plane is replaced by oxide; removed upper plane is kept in the drawing as oxide
- no measured value of this paper is remembered by the runner

## To note
- Miss: microstrip, height 2215 nm, simulated 1.047, measured 0.975 pH/um. Blind: the key was not in the clone until the results were frozen in `results-frozen.json`; nothing was changed afterwards.
- Thoughts after the comparison on the miss, not tested; **cause open**:
  - Not the mesh (last step 0.001 %), the plane width (0.04 %) or the window (0.09 %). The simple formula gives +7.9 %.
  - Reading the figure (+/-0.015 pH/um, 1.5 %) does not cover the difference.
  - The height of 2330 nm from the section makes it worse: 1.057 pH/um, +8.4 %.
  - A line 25 nm wider (-3.9 %) or a penetration depth 10 % smaller (-4.8 %) would each bring this value inside the limit, but they act on all heights, and the values at 615 and 1015 nm already agree within 0.6 %.
  - From 1015 to 2215 nm the measured inductance grows by 0.060 pH/um, the simulated one by 0.137, which is what the logarithm for one wide plane gives. A slower growth would fit other metal near the line that takes part of the return current. The blind file names no such metal.
- Report only, asymmetric striplines: -7.4 % on both layers. Thought: a penetration depth 10 % larger would raise them by 7.0 and 6.3 %, but the symmetric stripline of the same 1 um width is already 6.7 % high and would then miss, so one common penetration depth does not explain both. The thicknesses were measured on another process run type than the lines. Cause open.
- Symmetric stripline, 1 um: the solver is 6.7 % high, inside the limit; the flat-plate formula with fringing is closer (-0.2 %). It is 6.4 % below the solver, whose mesh error is far smaller, so that agreement does not speak for the formula.
- The printed limit of 10 % on the asymmetric lines was entered because the command asks for one; the blind file makes them report only.
- Not attempted: variation of oxide and metal thickness (no range in the blind file), sloped side walls, a second independent solver.

## Gaps
- No paper-specific code.
- For the coordinator to add to ENGINE-FEEDBACK.md (closed to runners). No solver fault was found; these are missing notes and inconveniences:
  - No note when flux passes thin superconducting planes and closes outside. Seen in a first version of the flat-plate test, before the freeze: planes 150 and 200 nm thick, `magnetic-insulation` on both outer walls 0.5 um behind them, result 0.1 % below the exact value. With the potential given on one wall only it agrees to 0.0001 %. The engine solved what was asked; the model of the test was wrong.
  - `params` of the setup are also applied to a `known` case that brings its own model, and stop there with "no such param". Way around: leave them out and use the defaults of the model.
  - Mesh level 2 is meshed anew, not nested with levels 1 and 0.5; only the step from 1 to 0.5 is a nested refinement.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: memory: about 1.4 GB (estimate made before the solve) for the direct solver with 343261 unknowns
- Engine note: memory: about 1.5 GB (estimate made before the solve) for the direct solver with 349283 unknowns
- Engine note: memory: about 1.5 GB (estimate made before the solve) for the direct solver with 365115 unknowns
- Engine note: memory: about 1.5 GB (estimate made before the solve) for the direct solver with 367745 unknowns
- Engine note: memory: about 1.4 GB (estimate made before the solve) for the direct solver with 336833 unknowns
- Engine note: memory: about 1.4 GB (estimate made before the solve) for the direct solver with 353253 unknowns
- Engine note: memory: about 1.5 GB (estimate made before the solve) for the direct solver with 363635 unknowns
- Engine note: memory: about 1.6 GB (estimate made before the solve) for the direct solver with 382781 unknowns
- Engine note: memory: about 1.6 GB (estimate made before the solve) for the direct solver with 384077 unknowns
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 9 | 148.2 | 1926 | 2026-12-27T03:02:07-08:00 |
| converge | 27 | 188.5 | 1926 | 2026-12-27T03:02:50-08:00 |
| vary | 56 | 176.1 | 929 | 2026-12-27T03:05:31-08:00 |

Engine @amp/physics 0.0.1, commit 7550537, source 3f57b9bc9396, Node v24.24.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/tolpygo2021-nb-line-inductance/setup.yaml run` with the inputs in `attempt-1/inputs`.
