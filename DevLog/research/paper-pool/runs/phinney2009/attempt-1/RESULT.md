# Legs of a thermal microactuator, heat loss through gas at 630 Torr

L. M. Phinney, D. S. Epp, M. S. Baker, J. R. Serrano, A. D. Gorby, Thermomechanical Measurements on Thermal Microactuators, Sandia report SAND2009-0521 (2009), doi 10.2172/976937

**3 of 3 graded targets are within the limit.** The simple formula is within it for 0 of 3. Frozen 2026-12-26T14:43:41-08:00; key opened 2026-12-26T14:44:25-08:00.

All three graded values are within the limit: heat ratio 6.64 against 5.97 (+11 %), peak 227 against 231 C, peak 198 against 210 um from the anchor. The simple fin (gas only straight below the leg, no heat into the shuttle) gives 2.65, 252 C and 300 um; it fails for the ratio and the position and misses the peak by 21 K. So the heat that spreads sideways in the gas and the heat lost by the shuttle decide the result.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Mean rise of the leg without gas (186 C over 300 K, set by the calibration) | K |  |  | 159.15 |  |  | reported |  |  |
| Mean rise of the leg in gas, at the heat of the vacuum case | K |  |  | 23.965 |  |  | reported |  |  |
| Highest rise along the leg in gas, at the heat of the vacuum case | K |  |  | 30.213 |  |  | reported |  |  |
| Substrate temperature | K |  |  | 300 |  |  | reported |  |  |
| Heat at 630 Torr over heat at 0.05 Torr, same mean leg temperature | 1 | 5.97 | derived | 6.6411 | +11.24 | 20 % | pass | 2.6549 | -55.53 |
| Peak temperature of the leg at 630 Torr | degC | 231 | measured | 227.49 | -1.52 | 20 degC | pass | 251.87 | +9.03 |
| Distance from the anchor to the peak at 630 Torr | um | 210 | measured | 197.83 | -5.79 | 25 um | pass | 300 | +42.86 |
| Peak temperature of the leg without gas | degC |  |  | 265.57 |  |  | reported |  |  |
| Rise in gas over mean rise, 30 um from the anchor | 1 |  |  | 0.45725 |  |  | reported |  |  |
| Rise without gas over mean rise, 30 um from the anchor | 1 |  |  | 0.285 |  |  | reported |  |  |
| Rise in gas over mean rise, 60 um from the anchor | 1 |  |  | 0.77192 |  |  | reported |  |  |
| Rise without gas over mean rise, 60 um from the anchor | 1 |  |  | 0.53999 |  |  | reported |  |  |
| Rise in gas over mean rise, 90 um from the anchor | 1 |  |  | 0.98562 |  |  | reported |  |  |
| Rise without gas over mean rise, 90 um from the anchor | 1 |  |  | 0.76499 |  |  | reported |  |  |
| Rise in gas over mean rise, 120 um from the anchor | 1 |  |  | 1.1263 |  |  | reported |  |  |
| Rise without gas over mean rise, 120 um from the anchor | 1 |  |  | 0.95999 |  |  | reported |  |  |
| Rise in gas over mean rise, 150 um from the anchor | 1 |  |  | 1.2121 |  |  | reported |  |  |
| Rise without gas over mean rise, 150 um from the anchor | 1 |  |  | 1.125 |  |  | reported |  |  |
| Rise in gas over mean rise, 180 um from the anchor | 1 |  |  | 1.2541 |  |  | reported |  |  |
| Rise without gas over mean rise, 180 um from the anchor | 1 |  |  | 1.26 |  |  | reported |  |  |
| Rise in gas over mean rise, 210 um from the anchor | 1 |  |  | 1.2577 |  |  | reported |  |  |
| Rise without gas over mean rise, 210 um from the anchor | 1 |  |  | 1.365 |  |  | reported |  |  |
| Rise in gas over mean rise, 240 um from the anchor | 1 |  |  | 1.2232 |  |  | reported |  |  |
| Rise without gas over mean rise, 240 um from the anchor | 1 |  |  | 1.44 |  |  | reported |  |  |
| Rise in gas over mean rise, 270 um from the anchor | 1 |  |  | 1.1456 |  |  | reported |  |  |
| Rise without gas over mean rise, 270 um from the anchor | 1 |  |  | 1.485 |  |  | reported |  |  |
| Rise in gas over mean rise, 300 um from the anchor | 1 |  |  | 1.0127 |  |  | reported |  |  |
| Rise without gas over mean rise, 300 um from the anchor | 1 |  |  | 1.5 |  |  | reported |  |  |

Simple formula: Fin with even heating; the gas conducts only straight down below the 3.8 um leg, no heat into the shuttle; mean rise P L/(3 k A) without gas.


Uncertainty of the reference: Heat at 630 Torr over heat at 0.05 Torr, same mean leg temperature: 0.1 percent between the two 630 Torr runs; gap and width tolerances dominate; Peak temperature of the leg at 630 Torr: 11; Distance from the anchor to the peak at 630 Torr: 300 um at the shuttle in vacuum; step of the scan not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| straight leg without gas, mean rise | K | 159.15 | 159.152 | +1.2e-3 | 0.1 % |
| whole block with the conductivity of the gas, even heat flux from the top | K | 18.43151 | 18.43151 | +8.2e-10 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| heat_ratio | 1 | 6.690328, 6.705553, 6.641098 | -0.9612 |  |  |
| peak | degC | 226.5298, 227.428, 227.4918 | +0.0280 | 3.8 | 227.4966 |
| position | um | 193.5856, 193.8836, 197.8341 | +2.0375 | 3.7 | 198.1564 |

## What the result depends on
| Change | heat_ratio, % | peak, % | position, % |
|---|---|---|---|
| gas conductivity at 300 K | -13.99 | +0.51 | +3.36 |
| gas conductivity at 560 K (287 C) | +27.81 | -0.69 | -4.39 |
| edge = 0 | +1.28 | -0.07 | -0.03 |
| edge = 0.15 | -0.53 | +0.07 | +0.04 |
| T_sub = 310 | -4.14 | -1.02 | +0.85 |
| g_out = 100 | +0.64 | +0.08 | -0.13 |
| legs 86 um apart | -0.05 | -0.09 | -0.02 |

## Assumed
- Air stands in for nitrogen, for which the library has no conductivity (materials/air.yaml, 0.10 MPa, 31.9 mW/(m K) at 379.6 K)
- One gas conductivity, at the mean of 186 C and 300 K; gas conducts like a solid, no temperature jump at the walls, no flow, no radiation
- One constant conductivity of the polysilicon, from the heat and mean temperature at 0.05 Torr (59.8 W/(m K) in this model)
- Leg edges 0.1 um inside the drawing on each side, the lower end of the 0.10 to 0.15 um used by the authors
- Heat even in the legs, none in the shuttle; anchors and substrate surface at 300 K; films on the substrate left out
- Straight legs, 80 um apart; the 3.5 um offset at the shuttle is left out, which leaves one quarter of the device
- Gas 50 um above and beside, insulated outside; the test held the resistance constant, here the mean temperature is held
- No measured value was known to the runner before the run

## To note
- Mesh: heat_ratio still changes by 0.96 % in the last refinement (accepted: 0.5 %).
- Mesh: position still changes by 2 % in the last refinement (accepted: 0.5 %).
- **Air stands in for nitrogen.** The library has no nitrogen data. The gas conductivity is the input that matters most: its value at 300 K gives a ratio of 5.7, at 287 C one of 8.5. How far nitrogen differs from air was not looked up.
- Not converged to the accepted 0.5 %: the ratio changed by 1.0 % and the peak position by 2 % (4 um) in the last refinement. Both are small against the limits (20 %, 25 um). A finer level was not run.
- Without gas the model peaks at 265.6 C, measured 287 C (check only). A conductivity of polysilicon that falls with temperature would raise the peak; the model has one constant value.
- The heat ratio is held at the same mean temperature; the test held the same resistance.
- The lowest temperature of the solution, used as the substrate temperature, is 0.004 K below 300 K (overshoot of the mesh); this has no effect on the digits shown.
- Left out and not tested: films on the substrate, side plates on the shuttle, radiation, temperature jump at the walls.
- The model shows the gas case at the heat of the vacuum test, so its curve is lower than the measured one; rises scale with the heat.

## Gaps
- Paper-specific code `hook.ts` (extract position): The command can read the highest value along a line, but not its position.
- Conductivity that depends on temperature, for solid and gas: known, row 21 of ENGINE-FEEDBACK.md.
- Engine note: mesh: layer stack 'device' (2 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: materials.gas_air (materials/air): library values at T = 379.575 K (material temperature)
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.18e+5 flop/DOF < 3e+5): direct (Cholesky), 20564 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 2173 MiB > 1024 MiB): amg-pcg, rtol 1e-10, 1 solve(s), iterations 321-321, max relative residual 9.73e-11, 183275 DOF
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh warning: flat tetrahedra in layer 'span': min dihedral angle 2.05 deg (below 5 deg) in a cell 2.24 um wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 2.33e+3 flop/DOF < 3e+5): direct (Cholesky), 1308 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.21e+5 flop/DOF < 3e+5): direct (Cholesky), 8547 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'span': min dihedral angle 1.18 deg (below 5 deg) in a cell 1.75 um wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.33e+4 flop/DOF < 3e+5): direct (Cholesky), 3014 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.18e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 183-183, max relative residual 8.45e-11, 23237 DOF
- Engine note: materials.gas_air (materials/air): library values at T = 300 K (material temperature)
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.18e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 191-191, max relative residual 9.45e-11, 23237 DOF
- Engine note: materials.gas_air (materials/air): library values at T = 560.15 K (material temperature)
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.18e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 181-181, max relative residual 7.67e-11, 23237 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'span': min dihedral angle 1.16 deg (below 5 deg) in a cell 1.39 um wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.40e+4 flop/DOF < 3e+5): direct (Cholesky), 3187 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 4.72e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 213-213, max relative residual 7.13e-11, 23446 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'mid': min dihedral angle 4.68 deg (below 5 deg) in a cell 1.57 um wide and 5 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'span': min dihedral angle 0.94 deg (below 5 deg) in a cell 1.57 um wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.19e+4 flop/DOF < 3e+5): direct (Cholesky), 3118 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 4.67e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 220-220, max relative residual 7.44e-11, 23152 DOF
- Engine note: materials.gas_air (materials/air): library values at T = 384.575 K (material temperature)
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.18e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 183-183, max relative residual 8.32e-11, 23237 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'mid': min dihedral angle 4.69 deg (below 5 deg) in a cell 1.57 um wide and 5 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.04e+4 flop/DOF < 3e+5): direct (Cholesky), 3005 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 6.15e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 205-205, max relative residual 9.51e-11, 37007 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.10e+4 flop/DOF < 3e+5): direct (Cholesky), 2966 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 4.92e+5 flop/DOF >= 3e+5): amg-pcg, rtol 1e-10, 1 solve(s), iterations 200-200, max relative residual 8.31e-11, 22724 DOF

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 17.2 | 1071 | 2026-12-26T14:43:59-08:00 |
| converge | 6 | 20.9 | 1071 | 2026-12-26T14:44:04-08:00 |
| vary | 16 | 20.7 | 351 | 2026-12-26T14:44:25-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/phinney2009/setup.yaml run` with the inputs in `attempt-1/inputs`.
