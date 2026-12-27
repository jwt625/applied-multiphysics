# Aluminium-faced panel pulled by a pin in a reinforced hole, strain around the hole

S. Levy, F. C. Smith, Stress distribution near reinforced circular hole loaded by pin, J. Res. NBS 42, 397 (1949), RP1979, doi 10.6028/jres.042.034

**8 of 12 graded targets are within the limit.** The simple formula is within it for 0 of 5. Frozen 2026-12-26T23:43:10-08:00; key opened 2026-12-26T23:43:26-08:00.

The strain 12 in below the hole and at 6 and 7.5 in beside it is met; close to the ring and above the hole it is not. The model shares the pin force too evenly between the parts above and below the hole.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Strain along the pull on the axis, y = -6 in | 1 | 0.002143 | measured | 0.0022788 | +6.34 | 8 % | pass |  |  |
| Strain along the pull on the axis, y = -3.8 in | 1 | 0.001046 | measured | 0.0011913 | +13.89 | 8 % | miss |  |  |
| Strain along the pull on the axis, y = -2.25 in (inside the part taken as rigid) | 1 | 0.000458 | measured | 0 | -100.00 | 8 % | reported |  |  |
| Strain along the pull on the axis, y = 2.25 in (inside the part taken as rigid) | 1 | -0.000744 | measured | 0 | +100.00 | 8 % | reported |  |  |
| Strain along the pull on the axis, y = 3.8 in | 1 | -0.000767 | measured | -0.00047347 | +38.27 | 8 % | miss |  |  |
| Strain along the pull on the axis, y = 6 in | 1 | -0.000881 | measured | -0.00069457 | +21.16 | 8 % | miss |  |  |
| Strain along the pull beside the hole, 3.8 in from its centre | 1 | 0.000294 | measured | 0.00021627 | -26.44 | 10 % | miss |  |  |
| Strain along the pull beside the hole, 6 in from its centre | 1 | 0.00045 | measured | 0.00041244 | -8.35 | 10 % | pass |  |  |
| Strain along the pull beside the hole, 7.5 in from its centre | 1 | 0.000539 | measured | 0.00051271 | -4.88 | 10 % | pass |  |  |
| Strain along the pull 12 in below the hole, -7.5 in from the middle | 1 | 0.000981 | measured | 0.0010043 | +2.38 | 8 % | pass | 0.0011497 | +17.20 |
| Strain along the pull 12 in below the hole, -3.95 in from the middle | 1 | 0.001437 | measured | 0.0013664 | -4.91 | 8 % | pass | 0.0011497 | -19.99 |
| Strain along the pull 12 in below the hole, 0 in from the middle | 1 | 0.001628 | measured | 0.0015791 | -3.00 | 8 % | pass | 0.0011497 | -29.38 |
| Strain along the pull 12 in below the hole, 4.07 in from the middle | 1 | 0.001376 | measured | 0.0013548 | -1.54 | 8 % | pass | 0.0011497 | -16.45 |
| Strain along the pull 12 in below the hole, 7.5 in from the middle | 1 | 0.00095 | measured | 0.0010043 | +5.72 | 8 % | pass | 0.0011497 | +21.02 |
| Force through the section 8 in below the hole over that 15 in below | 1 |  |  | 1 |  |  | reported |  |  |

Simple formula: Load over the effective section of the authors, 31.56 in by 0.026 in: 1.15e-3 in every place of the lower section; none for the places near the hole.


Uncertainty of the reference: Strain along the pull on the axis: back and front differ by 1 to 4 % at 3.8 and 6 in, by 17 to 31 % at 2.25 in; Strain along the pull beside the hole, 7.5 in from its centre: the four gauges spread by 5 to 7 % about the mean; Strain along the pull 12 in below the hole, 7.5 in from the middle: back and front differ by up to 8 %.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| plain pull of the composite strip (whole edge moved, no hole), strain at 10000 lb | 1 | 0.001149082 | 0.001149082 | -2.3e-12 | 0.05 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| axis_m6 | 1 | 0.002279027, 0.002279089, 0.002278839 | -0.0110 % | 0.5 % |  |  |
| axis_m3p8 | 1 | 0.001191254, 0.001191314, 0.001191315 | +1.4e-4 % | 0.5 % | 5.2 | 0.001191315 |
| axis_3p8 | 1 | -0.000473409, -0.0004734553, -0.0004734668 | +2.4e-3 % | 0.5 % | 2 | -0.0004734706 |
| axis_6 | 1 | -0.0006946082, -0.0006945317, -0.0006945662 | +5.0e-3 % | 0.5 % |  |  |
| across_3p8 | 1 | 0.0002164922, 0.000216247, 0.0002162666 | +0.0091 % | 0.5 % |  |  |
| across_6 | 1 | 0.0004103528, 0.000411837, 0.000412437 | +0.1457 % | 0.5 % | 1.3 | 0.000412844 |
| across_7p5 | 1 | 0.0005119805, 0.0005126249, 0.0005127054 | +0.0157 % | 0.5 % | 3 | 0.0005127169 |
| below_m7p5 | 1 | 0.001004269, 0.001004342, 0.001004341 | -1.6e-4 % | 0.5 % |  |  |
| below_m3p95 | 1 | 0.001366134, 0.001366189, 0.001366384 | +0.0142 % | 0.5 % | 1.8 | 0.00136646 |
| below_0 | 1 | 0.001579134, 0.001579077, 0.001579092 | +9.5e-4 % | 0.5 % |  |  |
| below_4p07 | 1 | 0.001354226, 0.001354764, 0.001354786 | +1.7e-3 % | 0.5 % | 4.6 | 0.001354787 |
| below_7p5 | 1 | 0.001004269, 0.001004342, 0.001004341 | -1.6e-4 % | 0.5 % |  |  |

## What the result depends on
| Change | axis_m6, % | axis_m3p8, % | axis_3p8, % | axis_6, % | across_3p8, % | across_6, % | across_7p5, % | below_m7p5, % | below_m3p95, % | below_0, % | below_4p07, % | below_7p5, % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| angles with their nominal area 0.50 in2 | -4.49 | -3.57 | +5.00 | +6.23 | -9.27 | -9.40 | -9.57 | -10.32 | -7.43 | -6.52 | -7.49 | -10.32 |
| held 20 in below the hole | +0.50 | +0.36 | -0.23 | -0.24 | +0.33 | -0.05 | -0.29 | -0.52 | +0.40 | +0.18 | +0.40 | -0.52 |
| nu = 0.33 | +0.41 | +0.69 | +2.16 | +1.85 | +1.26 | +0.62 | +0.33 | -0.44 | +0.73 | +1.08 | +0.71 | -0.44 |

## Assumed
- Rigid part, share of the edge angles, held line and moduli as fixed in the blind file.
- Strain is the difference of the displacement along the pull over 2 mm around the place; the length of the gauges is not given.
- Places left and right of the middle line have the same value by symmetry.
- No published value of this paper was remembered.

## To note
- Nothing was flagged.
- Misses: on the axis 3.8 in below (0.00119 against 0.00105, +13.9 %), 3.8 in above (-0.00047 against -0.00077, 38 % too small in size), 6 in above (-0.00069 against -0.00088, 21 % too small), and 3.8 in beside the hole (0.00022 against 0.00029, -26 %).
- The pattern: above the hole, where the pin pushes, the measured strain is larger than computed; below, where it pulls, smaller. In the model the centre is a rigid disc joined to the ring all round, so it pushes and pulls alike. A fitting that pushes harder than it pulls would shift the load that way; this was not tested, so the cause stays open.
- None of the planned variations explains it: the nominal angle area changes these four places by 3.6 to 9.3 %, the held line and the Poisson ratio by up to 2.2 %.
- With the nominal angle area the values 12 in below the hole fall by 6.5 to 10 %, away from the measured ones in the middle of the panel.
- 2.25 in from the centre lies inside the rigid part: the zeros there are an assumption, not a result.

## Gaps
- No paper-specific code.
- For ENGINE-FEEDBACK.md (row left to the coordinator): strain is not an output; no section force; one thickness per physics in 2D elasticity; an expression of the readings cannot use a model parameter.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: memory: about 1.1 GB (estimate made before the solve) for the direct solver with 336175 unknowns. solver: amg-pcg in the study settings usually needs less
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 3.9 | 1011 | 2026-12-26T23:43:14-08:00 |
| converge | 3 | 6.3 | 1011 | 2026-12-26T23:43:17-08:00 |
| vary | 4 | 5.7 | 420 | 2026-12-26T23:43:23-08:00 |

Engine @amp/physics 0.0.1, commit 5b59c0b, source 2110abd9f0e2, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/levy1949/setup.yaml run` with the inputs in `attempt-1/inputs`.
