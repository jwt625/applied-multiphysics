# Stiffness of a cracked silicon/epoxy joint in opening and shear

T. Yang, V. Gandhi, R. Huang, K. M. Liechti, Rate dependent fracture along a silicon/epoxy interface under mixed-mode loading conditions, Int. J. Solids Struct. 257, 111129 (2022), doi 10.1016/j.ijsolstr.2021.111129

**2 of 2 graded targets are within the limit.** The simple formula is within it for 1 of 2. Frozen 2026-12-26T14:38:59-08:00; key opened 2026-12-26T14:40:22-08:00.

The elastic model lands about 10 % above both measured stiffnesses. Beam theory is good enough for shear (+13 %) but not for opening (+34 %), where the give of the bonded part ahead of the crack matters. The result says nothing about crack growth.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| D1 for a unit load on beam 1, plane stress | um |  |  | 51.635 |  |  | reported |  |  |
| D2 for a unit load on beam 1, plane stress | um |  |  | 38.368 |  |  | reported |  |  |
| U1 for a unit load on beam 1, plane stress | um |  |  | -0.73987 |  |  | reported |  |  |
| U2 for a unit load on beam 1, plane stress | um |  |  | -0.029749 |  |  | reported |  |  |
| M1 for a unit load on beam 1, plane stress | um |  |  | 0.72256 |  |  | reported |  |  |
| M2 for a unit load on beam 1, plane stress | um |  |  | -0.72238 |  |  | reported |  |  |
| T1 for a unit load on beam 1, plane stress | um |  |  | 2.185 |  |  | reported |  |  |
| T2 for a unit load on beam 1, plane stress | um |  |  | -1.415 |  |  | reported |  |  |
| D1 for a unit load on beam 2, plane stress | um |  |  | 38.368 |  |  | reported |  |  |
| D2 for a unit load on beam 2, plane stress | um |  |  | 51.541 |  |  | reported |  |  |
| U1 for a unit load on beam 2, plane stress | um |  |  | 0.030138 |  |  | reported |  |  |
| U2 for a unit load on beam 2, plane stress | um |  |  | 0.73468 |  |  | reported |  |  |
| M1 for a unit load on beam 2, plane stress | um |  |  | 0.72277 |  |  | reported |  |  |
| M2 for a unit load on beam 2, plane stress | um |  |  | -0.72352 |  |  | reported |  |  |
| T1 for a unit load on beam 2, plane stress | um |  |  | 1.4154 |  |  | reported |  |  |
| T2 for a unit load on beam 2, plane stress | um |  |  | -2.1817 |  |  | reported |  |  |
| D1 for a unit load on beam 1, plane strain | um |  |  | 49.116 |  |  | reported |  |  |
| D2 for a unit load on beam 1, plane strain | um |  |  | 36.574 |  |  | reported |  |  |
| U1 for a unit load on beam 1, plane strain | um |  |  | -0.70356 |  |  | reported |  |  |
| U2 for a unit load on beam 1, plane strain | um |  |  | -0.025512 |  |  | reported |  |  |
| M1 for a unit load on beam 1, plane strain | um |  |  | 0.68719 |  |  | reported |  |  |
| M2 for a unit load on beam 1, plane strain | um |  |  | -0.68697 |  |  | reported |  |  |
| T1 for a unit load on beam 1, plane strain | um |  |  | 2.0779 |  |  | reported |  |  |
| T2 for a unit load on beam 1, plane strain | um |  |  | -1.3484 |  |  | reported |  |  |
| D1 for a unit load on beam 2, plane strain | um |  |  | 36.574 |  |  | reported |  |  |
| D2 for a unit load on beam 2, plane strain | um |  |  | 49.016 |  |  | reported |  |  |
| U1 for a unit load on beam 2, plane strain | um |  |  | 0.025932 |  |  | reported |  |  |
| U2 for a unit load on beam 2, plane strain | um |  |  | 0.69807 |  |  | reported |  |  |
| M1 for a unit load on beam 2, plane strain | um |  |  | 0.6874 |  |  | reported |  |  |
| M2 for a unit load on beam 2, plane strain | um |  |  | -0.68819 |  |  | reported |  |  |
| T1 for a unit load on beam 2, plane strain | um |  |  | 1.3489 |  |  | reported |  |  |
| T2 for a unit load on beam 2, plane strain | um |  |  | -2.0745 |  |  | reported |  |  |
| Shear stiffness: (P1 + P2) over the slide of the inner silicon faces at the loaded end | N/mm | 1330 | measured | 1443 | +8.49 | 30 % | pass | 1504.6 | +13.13 |
| Opening stiffness: (P1 - P2)/(D1 - D2) | N/mm | 70 | measured | 77.463 | +10.66 | 20 % | pass | 94.039 | +34.34 |
| Load on beam 1 at D1 = 0.375 mm, D2 = 0.30 mm | N |  |  | 6.7496 |  |  | reported |  |  |
| Load on beam 2 at D1 = 0.375 mm, D2 = 0.30 mm | N |  |  | 0.9399 |  |  | reported |  |  |
| End rotation of beam 1 (radian), clockwise positive | 1 |  |  | 0.020518 |  |  | reported |  |  |
| End rotation of beam 2 (radian), clockwise positive | 1 |  |  | 0.011807 |  |  | reported |  |  |
| Shear stiffness with the slide taken at mid-thickness of the beams | N/mm |  |  | -709.81 |  |  | reported |  |  |
| Opening stiffness for equal and opposite end displacements | N/mm |  |  | 77.849 |  |  | reported |  |  |
| Slide at D1 = 0.375 mm, D2 = 0.30 mm from the unit loads, plane stress | um |  |  | 5.3213 |  |  | reported |  |  |
| The same slide with the displacements prescribed on the whole end faces, plane stress | um |  |  | 5.3184 |  |  | reported |  |  |

Simple formula: Beam theory with the bonded part rigid in shear and the arms clamped at the crack tip. Opening E b h^3/(4 a^3), shear E b h^2/(3 a^2).


Uncertainty of the reference: Shear stiffness: (P1 + P2) over the slide of the inner silicon faces at the loaded end: 0.0016 mm in displacement (Table C1, p.17), 27 % of the 0.006 mm read; force 0.0001 N, length 0.001 mm; about 5 % from reading; Opening stiffness: (P1 - P2)/(D1 - D2): 0.0016 mm in displacement (Table C1, p.17), 2 % of the 0.08 mm read; about 5 % from reading.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| solid silicon cantilever without crack, plane stress (beam formula with shear) | um | 79.7147 | 79.675 | -0.0498 | 0.5 % |
| solid silicon cantilever without crack, plane strain (beam formula with shear) | um | 75.86395 | 75.80342 | -0.0798 | 0.5 % |
| upper beam alone, cracked up to the clamp, plane stress (beam formula with shear) | um | 337.8424 | 337.7596 | -0.0245 | 0.5 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| shear_stiffness | N/mm | 1443.316, 1443.071, 1442.976 | -0.0066 | 1.4 | 1442.916 |
| opening_stiffness | N/mm | 77.47901, 77.46684, 77.46305 | -4.9e-3 | 1.7 | 77.46133 |
| load1 | N | 6.75047, 6.749839, 6.749632 | -3.1e-3 | 1.6 | 6.749531 |
| load2 | N | 0.939544, 0.9398253, 0.939903 | +0.0083 | 1.9 | 0.9399326 |

## What the result depends on
| Change | shear_stiffness, % | opening_stiffness, % | load1, % | load2, % |
|---|---|---|---|---|
| a = 11.5 | +8.97 | +12.65 | +6.16 | -33.95 |
| a = 12.5 | -7.89 | -10.82 | -5.41 | +28.03 |
| E_si = 169 | +27.38 | +28.89 | +29.22 | +31.24 |
| slot = 0.002 | -0.03 | +2.5e-3 | -1.7e-3 | -0.03 |

## Assumed
- Mean of plane stress and plane strain, crack 12.0 mm, silicon 130 GPa and 0.22, epoxy 2.4 GPa and 0.33, no contact, no loading tabs, ideal clamp
- Loads and rotations of the worked point are shown only; no key place is given for them
- No measured value of this paper was remembered

## To note
- Nothing was flagged.
- No miss. Both stiffnesses are high by a similar amount. A longer crack (12.5 mm) lowers them by 8 and 11 %, so the crack length alone could explain the difference; this is not shown. Silicon at 169 GPa would raise both by 27 to 29 % and miss both limits.
- The shear value depends on where the slide is read. The blind file chose the inner silicon faces; at mid-thickness the slide has the opposite sign and about twice the size. The pass therefore holds only for that choice.
- Load on beam 2 at the worked point is a small difference of large terms: half a millimetre of crack length changes it by about 30 %.
- Loads and end rotations of the worked point were computed but not compared: the setup names no key place for them.
- Not attempted: loading tabs, compliance of the clamp, contact, crack growth.

## Gaps
- No paper-specific code.
- The engine reports no reaction forces. Two unit loads were solved instead and combined; a direct solve with the displacements prescribed on the end faces gives the same slide within 0.06 %.
- The geometry has no zero-width crack. A slot of 1 um stands for it; 2 um changes the results by 0.03 % or less.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh warning: minimum angle 4.47 deg < 5 deg in 1 triangles: a feature (thin sliver, tangency, small hole) is below the resolvable size; refine it or simplify the geometry
- Engine note: mesh warning: bnd:cut.right: length 0.00000100 m is below the resolvable size 2 hmin = 0.00000640 m
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 5 | 24.9 | 1165 | 2026-12-26T14:39:25-08:00 |
| converge | 12 | 28.6 | 1165 | 2026-12-26T14:39:36-08:00 |
| vary | 20 | 43 | 950 | 2026-12-26T14:40:17-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/yang2021/setup.yaml run` with the inputs in `attempt-1/inputs`.
