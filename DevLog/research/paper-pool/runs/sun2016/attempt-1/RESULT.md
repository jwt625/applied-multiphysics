# Molding compound on a silicon strip, change of bending on heating

Y. Sun, "Characterization of non-linear polymer properties to predict process induced warpage and residual stress of electronic packages", PhD thesis, University of Maryland (2016)

**1 of 1 graded targets are within the limit.** The simple formula is within it for 1 of 1. Frozen 2026-12-26T15:09:26-08:00; key opened 2026-12-26T15:09:57-08:00.

The bending of a two-layer strip on heating follows from its thicknesses and constants within 4.4 %. The formula of 1925 gives the same number, so this paper checks the inputs, not the solver. The ends move to the silicon side on heating, as the larger expansion of the compound requires; the key holds no measured direction.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Size of the change of the centre-to-end height, 25.5 to 102 degC | um | 73 | measured | 76.195 | +4.38 | 12 % | pass | 76.225 | +4.42 |
| Same, 25.5 to 51 degC | um | 23 | measured | 25.398 | +10.43 | 12 % | reported | 25.408 | +10.47 |
| Same, 25.5 to 76.5 degC | um | 47 | measured | 50.797 | +8.08 | 12 % | reported | 50.817 | +8.12 |
| Height of the end above the centre after heating to 102 degC (negative: ends move to the silicon side) | um |  |  | -76.195 |  |  | reported |  |  |

Simple formula: Timoshenko 1925 for two bonded strips: curvature from the thickness and stiffness ratios, height = curvature (L/2)^2/2.


Uncertainty of the reference: Size of the change of the centre-to-end height, 25.5 to 102 degC: fringe step 25 um; heights printed in Fig. 4.34, 195 and 122 um. The record has 74, from 196 um read in Fig. 4.35 (second reader); Same, 25.5 to 76.5 degC: differences of the heights printed in Fig. 4.34 (second reader).

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| copper on aluminium 6061, thickness 1 to 3, bending in the inner half (Timoshenko 1925) | um | 4.424585 | 4.424585 | +6.2e-7 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| step_102 | um | 76.19668, 76.19543, 76.19512, 76.19503 | -1.1e-4 % | 0.05 % | 1.8 | 76.195 |

## What the result depends on
| Change | step_102, % |
|---|---|
| nu_mold = 0.25 | -1.1e-3 |
| E_si = 130 | -3.26 |
| E_si = 169 | -9.75 |
| E_mold = 24.5 | -2.66 |
| E_mold = 29.3 | +1.14 |
| plane strain | +16.72 |
| temperature step of 75 K | -1.96 |

## Assumed
- No measured value of this thesis is remembered.
- Compound on top, silicon below; the two layers cover each other fully; both faces free.
- Compound modulus constant at 27.7 GPa over the whole range; no viscoelastic relaxation during the heating.
- The simple estimate with these inputs was planned before the first solve and is computed by the command.
- Silicon at 130 and 169 GPa: ends of the usual range for (001) silicon along <100> and <110>; 112 to 169 GPa is the range in the blind file.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- No miss. All three simulated values lie above the measured ones, by 2.4, 3.8 and 3.2 um at 51, 76.5 and 102 degC: small against the fringe step of 25 um, and not growing with temperature, so no cause can be read from it. The largest open input is the silicon modulus (112 GPa in the thesis; 169 GPa would lower the result by 9.8 %). Plane strain (+16.7 %) would miss. Not attempted: relaxation of the compound, temperature-dependent modulus within one solve.

## Gaps
- No paper-specific code.
- None met.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 3 | 4.9 | 483 | 2026-12-26T15:09:31-08:00 |
| converge | 4 | 3.1 | 478 | 2026-12-26T15:09:34-08:00 |
| vary | 8 | 5.5 | 282 | 2026-12-26T15:09:40-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/sun2016/setup.yaml run` with the inputs in `attempt-1/inputs`.
