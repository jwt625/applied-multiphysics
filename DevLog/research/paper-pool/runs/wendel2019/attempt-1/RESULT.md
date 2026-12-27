# First resonance of a niobium coplanar resonator on a rutile crystal

L. Wendel, V. T. Engl, G. Untereiner, N. G. Ebensperger, M. Dressel, A. Farag, M. Ubl, H. Giessen, M. Scheffler, Microwave probing of bulk dielectrics using superconducting coplanar resonators in distant-flip-chip geometry (2019), arXiv:1911.10518, doi 10.1063/1.5139986

**1 of 1 graded targets are within the limit.** The simple formula is within it for 1 of 1. Frozen 2026-12-26T15:13:26-08:00; key opened 2026-12-26T15:13:53-08:00.

The first resonance is 5.7 % below the measured one, inside the limit of 10 %. Mode 17 is low by nearly the same share (6.1 %), so the ratio of the two, which depends on the path and its ends, agrees within 0.5 %; a common factor of 6 % remains. The sections are right to 0.03 % on three known answers, so the row tests the inputs, not the solver.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| First resonance, perfect conductor | GHz | 0.754 | measured | 0.71119 | -5.68 | 10 % | pass | 0.68259 | -9.47 |
| First resonance against the uncorrected measurement | GHz | 0.747 | measured | 0.71119 | -4.79 | 10 % | reported |  |  |
| Mode 17 (ninth resonance), perfect conductor | GHz | 12.68 | measured | 11.911 | -6.07 | 10 % | reported | 11.604 | -8.49 |
| Quarter waves along the path at the first resonance | 1 |  |  | 1.0119 |  |  | reported |  |  |
| Capacitance per length, line along a | pF/m |  |  | 2629.9 |  |  | reported |  |  |
| Capacitance per length, line at 45 degrees | pF/m |  |  | 2289.3 |  |  | reported |  |  |
| Capacitance per length, line along c | pF/m |  |  | 1888.2 |  |  | reported |  |  |
| Inductance per length | nH/m |  |  | 381.11 |  |  | reported |  |  |
| First resonance, permittivity 130 in all directions | GHz |  |  | 0.80807 |  |  | reported |  |  |
| First resonance, permittivity 250 in all directions | GHz |  |  | 0.58381 |  |  | reported |  |  |

Simple formula: Quarter wave on a uniform line with half of its field in the crystal: f = c/(4 l sqrt((1 + sqrt(250 x 130))/2)); crystal infinitely thick, whole line along a. Mode 17: 17 times that.


Uncertainty of the reference: First resonance, perfect conductor: reading about 0.0005 GHz; the correction is 1 %, by a fitted model; First resonance against the uncorrected measurement: reading about 0.0005 GHz; Mode 17 (ninth resonance), perfect conductor: reading about 0.01 GHz.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| isotropic crystal 400 um thick, conformal formula | GHz | 0.8083047 | 0.8080657 | -0.0296 | 0.5 % |
| uniform line on a half space, 250 across and 130 down, exact | GHz | 0.6825923 | 0.6824998 | -0.0136 | 0.2 % |
| half of the line along a and half along c on a half space, exact root | GHz | 0.7756681 | 0.7756616 | -8.4e-4 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| f1 | GHz | 0.7107603, 0.7111107, 0.711189 | +0.0110 % | 0.1 % | 2.2 | 0.7112116 |
| f17 | GHz | 11.90291, 11.9092, 11.91065 | +0.0122 % | 0.1 % | 2.1 | 11.91108 |

## What the result depends on
| Change | f1, % | f17, % |
|---|---|---|
| surface normal c | -2.81 | -1.35 |
| permittivity 120 and 240 | +3.23 | +3.15 |
| end = -1 | -2.59 | +0.55 |
| h = 300 | +0.31 | +0.29 |
| h = 500 | -0.14 | -0.13 |
| metal plate over the last 0.8 mm | -0.04 | +1.32 |
| metal plate over the last 1.4 mm | -0.03 | +2.92 |
| straights 1 to 3 longer by 0.05 mm | -0.18 | -0.09 |
| straights 1 to 3 shorter by 0.05 mm | +0.18 | +0.09 |
| R = 6 | +0.02 | +0.02 |

## Assumed
- Permittivities 130 and 250 quoted in the paper from the literature, taken to hold at 1.4 K.
- Surface normal of the crystal is a (inferred), crystal 400 um thick.
- Path as read from the photograph, scaled to 11.533 mm; far end shorted, coupling end open.
- Thin perfect conductors, wide grounds, no feed line chip, no coupling between neighbouring straights.
- With the plate, the ratio of capacitance with and without it is taken from the line along a for every direction.
- No published resonance of this device was remembered before the first solve.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- Cause of the 6 % open. Permittivities at the low end of the range (120 and 240) halve it (-2.6 % left); surface normal c or exchanged ends make the first resonance lower still.
- Strength of the limit: weak. Ignoring the anisotropy and using 130 in all directions gives +7.2 %, also inside 10 %; only 250 in all directions (-22.6 %) is excluded. The simple formula passes narrowly (-9.5 %).
- The table of the model file weights the capacitance with the shape of a quarter wave and gives 0.71124 GHz, 0.007 % from the line equations.
- Not attempted: penetration of the field into the niobium, coupling between neighbouring straights, finite grounds, the shape of the feed line chip.

## Gaps
- Paper-specific code `hook.ts` (extract f1, extract f1_raw, extract f17, extract quarters, extract C_a, extract C_45, extract C_c, extract L, extract f_iso130, extract f_iso250): The engine has no transmission line whose section changes along its path; the resonances of the path are solved here from the capacitances of the sections.
- Crystal directions of the electrostatic solver follow the crystal axes only, so the line at 45 degrees uses the permittivity across the line, computed by hand; exact for a section that does not change along the line.
- The variant with the metal plate (`with-plate.yaml`) is hashed in `freeze.json`, but the command does not copy it to `inputs/`.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 3 | 4.1 | 368 | 2026-12-26T15:13:30-08:00 |
| converge | 3 | 2.4 | 339 | 2026-12-26T15:13:32-08:00 |
| vary | 11 | 7 | 282 | 2026-12-26T15:13:41-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/wendel2019/setup.yaml run` with the inputs in `attempt-1/inputs`.
