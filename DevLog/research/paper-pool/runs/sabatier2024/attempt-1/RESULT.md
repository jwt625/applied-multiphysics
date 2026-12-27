# Low-frequency inductance of two octagonal four-turn spiral inductors, turns as rings

Sabatier, Topological optimization of integrated inductors in FD-SOI technology for RF and qubit control applications, PhD thesis, Univ. Grenoble Alpes and Univ. de Sherbrooke (2024), doi 10.70675/dd496556za397z40f3z9866zcb5b7da001dd

**1 of 2 graded targets are within the limit.** The simple formula is within it for 2 of 2. Frozen 2026-12-26T15:10:34-08:00; key opened 2026-12-26T15:11:15-08:00.

The solver error is below 0.001 %, so both rows test the inputs and the ring model, not the solver. The coil with the larger opening agrees within 2.2 %. The coil with the small opening is 16.5 % too high and misses its limit of 15 %.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Inductance of LA (515-1) | nH | 4.85 | measured | 4.9559 | +2.18 | 10 % | pass | 5.1637 | +6.47 |
| Inductance of LB (718-1) | nH | 1.94 | measured | 2.2606 | +16.52 | 15 % | miss | 2.1958 | +13.19 |
| LA, self inductance of turn 1 (innermost) | nH |  |  | 0.39992 |  |  | reported |  |  |
| LA, self inductance of turn 2 | nH |  |  | 0.50315 |  |  | reported |  |  |
| LA, self inductance of turn 3 | nH |  |  | 0.61003 |  |  | reported |  |  |
| LA, self inductance of turn 4 (outermost) | nH |  |  | 0.72004 |  |  | reported |  |  |
| LB, self inductance of turn 1 (innermost) | nH |  |  | 0.12232 |  |  | reported |  |  |
| LB, self inductance of turn 2 | nH |  |  | 0.23951 |  |  | reported |  |  |
| LB, self inductance of turn 3 | nH |  |  | 0.36918 |  |  | reported |  |  |
| LB, self inductance of turn 4 (outermost) | nH |  |  | 0.50768 |  |  | reported |  |  |

Simple formula: Modified Wheeler formula for an octagonal planar spiral, 2.25 mu0 n^2 d_avg/(1 + 3.55 rho), n = 4, d_avg and rho from the inner and outer diameter (Mohan et al., IEEE J. Solid-State Circuits 34, 1419 (1999)). It has no metal thickness.


Uncertainty of the reference: Inductance of LA (515-1): figure_read +/-0.05; authors give none; Inductance of LB (718-1): figure_read +/-0.02; authors give none.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| one thin ring, square section 1 um, radius 100 um, textbook formula | nH | 0.6898559 | 0.6898581 | +3.3e-4 | 0.2 % |
| four rings of another size in series, filament formula of Maxwell averaged over the sections | nH | 2.94004 | 2.940034 | -2.0e-4 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| L_LA | nH | 4.95584, 4.955882, 4.955885 | +5.6e-5 % | 0.1 % | 3.9 | 4.955885 |
| L_LB | nH | 2.260551, 2.260567, 2.260568 | +4.8e-5 % | 0.1 % | 3.9 | 2.260568 |

## What the result depends on
| Change | L_LA, % | L_LB, % |
|---|---|---|
| tm = 2.7 | +0.32 | +0.35 |
| tm = 5 | -1.95 | -2.15 |
| kring = 1 | -2.91 | -3.03 |
| kring = 1.055 | +3.02 | +3.15 |
| Rb = 2.5 | -0.01 | -3.3e-3 |
| Rb = 10 | +8.0e-4 | +4.1e-4 |

## Assumed
- Metal 3 um thick in total; the thesis gives no thickness.
- Each octagonal turn is a ring of equal area; the track width is not scaled.
- Uniform current density, no feed line, underpass, metal fill or plate, nothing magnetic.
- The exact value of the second known answer was computed with an independent script (elliptic integrals averaged over the sections, one coil size that is not in the thesis).
- No published value of this thesis was remembered before the first solve.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- LB misses; cause open. It is not the mesh, the far wall or the matrix sum: a separate calculation with Maxwell's filament formula gives 4.95593 and 2.26058 nH. A metal thickness of 5 um alone (+14.0 %) or rings of equal width alone (+13.0 %) would bring LB within 15 %. LA stays within its limit in both cases. Neither replaces the main run.
- The two coils differ by 14 percentage points, and every change tried moves both by nearly the same percentage. So thickness and ring rule cannot explain the difference between them.
- Strength of the limits: weak. The range of the unknown inputs is about 3 % each way for the ring rule and -2.2 to +0.3 % for the thickness; the simple formula passes both rows.
- Not attempted: feed line, underpass, metal fill, plate, a true octagonal spiral in 3D, frequency dependence.

## Gaps
- No paper-specific code.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 4.9 | 681 | 2026-12-26T15:10:39-08:00 |
| converge | 6 | 7.5 | 681 | 2026-12-26T15:10:43-08:00 |
| vary | 14 | 11.9 | 341 | 2026-12-26T15:10:55-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/sabatier2024/setup.yaml run` with the inputs in `attempt-1/inputs`.
