# Single-layer solenoid of 1000 turns, inductance

H. L. Curtis, C. Moon, C. M. Sparks, J. Res. Natl. Bur. Stand. 21, 375-423 (1938), RP1137, doi 10.6028/jres.021.023

**2 of 2 graded targets are within the limit.** The simple formula is within it for 2 of 2. Frozen 2026-12-26T14:34:19-08:00; key opened 2026-12-26T14:35:09-08:00.

The uniform block is 0.04 % below both values. A factor for round wires, computed outside the solver before the key was opened, brings it to 0.002 % and 0.0006 % (reported, not graded). Wheeler's formula also passes at 0.2 %, so the graded limit checks the inputs more than the solver.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Inductance, electrical measurement | mH | 103.36 | measured | 103.31 | -0.04 | 0.2 % | pass | 103.17 | -0.18 |
| Inductance computed by the authors from the dimensions | mH | 103.36 | derived | 103.31 | -0.04 | 0.2 % | pass | 103.17 | -0.18 |
| Electrical measurement, simulated value corrected for round wires | mH | 103.36 | measured | 103.36 | -1.9e-3 | 0.01 % | reported |  |  |
| Value from the dimensions, simulated value corrected for round wires | mH | 103.36 | derived | 103.36 | -5.5e-4 | 0.01 % | reported |  |  |

Simple formula: Wheeler, L = mu0 N^2 pi R^2 / (l + 0.9 R), with R the mean winding radius and l turns times pitch.


Uncertainty of the reference: Electrical measurement, simulated value corrected for round wires: mean deviation of single readings 0.6 to 0.7 uH (about 6 ppm); conversion 30 to 35 ppm; Value from the dimensions, simulated value corrected for round wires: 0.9 ppm stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| coil 200 mm long, 200 mm wide, 2 mm thick, 200 turns (exact integral) | mH | 5.383581 | 5.383571 | -1.8e-4 | 0.005 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| L_bridge | mH | 103.3146, 103.3146, 103.315 | +3.6e-4 | 3.4 | 103.315 |
| L_dimensions | mH | 103.3146, 103.3146, 103.315 | +3.6e-4 | 3.4 | 103.315 |
| L_bridge_round | mH | 103.3556, 103.3556, 103.356 | +3.6e-4 | 3.4 | 103.356 |
| L_dimensions_round | mH | 103.3556, 103.3556, 103.356 | +3.6e-4 | 3.4 | 103.356 |

## What the result depends on
| Change | L_bridge, % |
|---|---|
| Rb = 25*D | -1.9e-3 |
| Rb = 100*D | +2.4e-4 |
| d_w = 0.36 | +0.08 |
| d_w = 0.9 | -0.04 |
| D = 347.33617 | -0.19 |
| D = 348.03153 | +0.19 |
| p = 0.9989924 | +0.09 |
| p = 1.0009924 | -0.09 |

## Assumed
- winding as one block with uniform current, relative permeability 1 everywhere
- the changes of D and p are +-0.1 %, chosen to show the sensitivity, not measurement uncertainties
- exact value of the known coil: Bessel integral of a coil of rectangular section, evaluated with an independent script; the same integral gives 103.31529 mH for the coil of the paper
- no published value remembered

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- No misses. The solver agrees with the exact integral for the same block (103.31529 mH) to 0.0003 %. Not modelled: helix pitch, glass form (permeability 0.99998), leads. The two references are not fully independent: they are two values for one coil.

## Gaps
- No paper-specific code.
- The coil entry takes only a whole number of turns, not a model parameter, so the number is written twice.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 3.8 | 856 | 2026-12-26T14:34:23-08:00 |
| converge | 3 | 5.7 | 856 | 2026-12-26T14:34:26-08:00 |
| vary | 9 | 40.8 | 1466 | 2026-12-26T14:35:05-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/curtis1938/setup.yaml run` with the inputs in `attempt-1/inputs`.
