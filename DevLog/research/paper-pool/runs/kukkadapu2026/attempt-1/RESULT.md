# Coil position sensor with a magnet core, departure from a straight line

K. A. Kukkadapu, P. Li, H. Van Haevermaet, A. N. Koushik, W. Beaumont, N. van Remortel, JINST 21, P07008 (2026), doi 10.1088/1748-0221/21/07/P07008

**4 of 4 graded targets are within the limit.** The simple formula is within it for 2 of 4. Frozen 2026-12-26T14:35:10-08:00; key opened 2026-12-26T14:37:32-08:00.

All four values pass, but all are too high, by 0.04 to 0.09 percentage points, and the limit of 0.2 is 29 to 47 % of the measured values. The permeability of the magnet is assumed (1.05, range 1.0 to 1.1) and hardly matters here: it moves the result by 0.3 % of its value.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Departure from the line at -5 mm, percent | 1 | 0.66 | measured | 0.75312 | +14.11 | 0.2 | pass | 0.44546 | -32.51 |
| Departure from the line at -4 mm, percent | 1 | 0.43 | measured | 0.46843 | +8.94 | 0.2 | pass | 0.27445 | -36.18 |
| Departure from the line at 4 mm, percent | 1 | 0.43 | measured | 0.46843 | +8.94 | 0.2 | pass | 0.27445 | -36.18 |
| Departure from the line at 5 mm, percent | 1 | 0.69 | measured | 0.75312 | +9.15 | 0.2 | pass | 0.44546 | -35.44 |
| Response per volt of drive, measured | 1/mm | 0.01204 | measured | 0.01285 | +6.73 | 10 % | reported |  |  |
| Response per volt of drive, simulated by the authors | 1/mm | 0.01189 | paper's simulation | 0.01285 | +8.07 | 10 % | reported |  |  |
| Inductance of the inner coil at 0 mm | mH |  |  | 6.2163 |  |  | reported |  |  |
| Mutual inductance difference at -5 mm | uH |  |  | -398.68 |  |  | reported |  |  |
| Mutual inductance difference at -4 mm | uH |  |  | -319.84 |  |  | reported |  |  |
| Mutual inductance difference at -3 mm | uH |  |  | -240.41 |  |  | reported |  |  |
| Mutual inductance difference at -1 mm | uH |  |  | -80.332 |  |  | reported |  |  |
| Mutual inductance difference at -0.5 mm | uH |  |  | -40.175 |  |  | reported |  |  |
| Mutual inductance difference at 0 mm | uH |  |  | 0.0000013921 |  |  | reported |  |  |
| Mutual inductance difference at 0.5 mm | uH |  |  | 40.175 |  |  | reported |  |  |
| Mutual inductance difference at 1 mm | uH |  |  | 80.332 |  |  | reported |  |  |
| Mutual inductance difference at 3 mm | uH |  |  | 240.41 |  |  | reported |  |  |
| Mutual inductance difference at 4 mm | uH |  |  | 319.84 |  |  | reported |  |  |
| Mutual inductance difference at 5 mm | uH |  |  | 398.68 |  |  | reported |  |  |

Simple formula: Inner coil as a point dipole at its centre, each outer coil as one loop at its mean radius a: output proportional to (a^2 + (d/2 - x)^2)^(-3/2) - (a^2 + (d/2 + x)^2)^(-3/2), same line fit.


Uncertainty of the reference: Departure from the line at 5 mm, percent: +/-0.03 reading; amplifier gain cancels; Response per volt of drive, measured: +0.4 / -0.5 %; Response per volt of drive, simulated by the authors: +0.7 / -0.4 %.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| mutual inductance of two coils at 5 mm, no magnetic material (exact integral) | uH | 1234.116 | 1234.113 | -2.2e-4 | 0.01 % |
| difference of the two mutual inductances at 5 mm, no magnetic material (exact integral) | uH | 394.9952 | 394.9952 | -2.6e-7 | 0.01 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| dep_m5 | 1 | 0.7529305, 0.7531097, 0.7531212 | +1.5e-3 | 4 | 0.753122 |
| dep_m4 | 1 | 0.4682085, 0.4684195, 0.468433 | +2.9e-3 | 4 | 0.4684339 |
| dep_p4 | 1 | 0.4681995, 0.4684193, 0.468433 | +2.9e-3 | 4 | 0.4684339 |
| dep_p5 | 1 | 0.7528687, 0.7531059, 0.7531209 | +2.0e-3 | 4 | 0.7531219 |
| resp_1 | 1/mm | 0.01285025, 0.01285007, 0.01285005 | -1.2e-4 | 3.6 | 0.01285005 |
| resp_2 | 1/mm | 0.01285025, 0.01285007, 0.01285005 | -1.2e-4 | 3.6 | 0.01285005 |
| L_p | mH | 6.216188, 6.216278, 6.216285 | +1.2e-4 | 3.6 | 6.216286 |
| dM_m5 | uH | -398.6745, -398.6755, -398.6756 | +1.7e-5 | 4 | -398.6756 |
| dM_m4 | uH | -319.8434, -319.8442, -319.8442 | +1.5e-5 | 4 | -319.8442 |
| dM_m3 | uH | -240.4049, -240.4051, -240.4051 | +6.0e-6 | 3.9 | -240.4051 |
| dM_m1 | uH | -80.33169, -80.33193, -80.33195 | +2.0e-5 | 4 | -80.33195 |
| dM_m0_5 | uH | -40.17501, -40.17514, -40.17515 | +2.2e-5 | 3.9 | -40.17515 |
| dM_p0 | uH | 0.0003820166, 0.00002304505, 0.000001392085 | -93.9593 | 4.1 | 2.150446e-9 |
| dM_p0_5 | uH | 40.17495, 40.17514, 40.17515 | +2.8e-5 | 4.1 | 40.17515 |
| dM_p1 | uH | 80.33144, 80.33192, 80.33195 | +3.8e-5 | 4 | 80.33195 |
| dM_p3 | uH | 240.4045, 240.4051, 240.4051 | +1.6e-5 | 4 | 240.4051 |
| dM_p4 | uH | 319.8435, 319.8442, 319.8442 | +1.4e-5 | 3.9 | 319.8442 |
| dM_p5 | uH | 398.6747, 398.6755, 398.6756 | +1.3e-5 | 3.9 | 398.6756 |

## What the result depends on
| Change | dep_m5, % | dep_m4, % | dep_p4, % | dep_p5, % |
|---|---|---|---|---|
| magnet permeability 1.0, same as no magnet | -0.27 | -0.27 | -0.27 | -0.27 |
| magnet permeability 1.1 | +0.26 | +0.27 | +0.27 | +0.26 |
| wire spacing 0.24 mm, 600 and 394 turns | +0.98 | +1.00 | +1.00 | +0.98 |
| outer boundary 150 mm | +0.12 | +0.12 | +0.12 | +0.12 |
| outer boundary 600 mm | -3.1e-3 | -1.2e-3 | -2.8e-3 | -2.7e-3 |
| outer coils 0.5 mm further apart | -4.37 | -4.41 | -4.41 | -4.37 |
| outer coils inner radius 0.5 mm larger | +2.56 | +2.62 | +2.62 | +2.56 |

## Assumed
- magnet permeability 1.05 is assumed; the paper names only the grade N40; range 1.0 to 1.1
- turns 713 and 468 are derived from height, layers and bare wire diameter, not printed
- no eddy currents in the magnet at 10 kHz; magnet present and moving with the inner coil; remanence left out
- positions are the commanded ones: no offset of the zero, no tilt, perfect alignment
- the limit of 0.2 percentage points in the blind file hints that the measured departure is of the order of one percent
- an integral without magnetic material gave 0.467 % at 4 mm and 0.751 % at 5 mm before the freeze
- the 0.5 mm changes of coil spacing and radius are chosen to show the sensitivity, not tolerances from the paper
- no published value remembered

## To note
- Mesh: the 94 % change of dM_p0 is a change of a value that is zero by symmetry (1e-6 uH against 399 uH at 5 mm); it is not a mesh error of the graded values.
- The coils alone, without any magnetic material, give 0.467 and 0.751 % from an exact integral outside the solver, so that integral would pass as well. The point-dipole formula passes at 4 mm and misses at 5 mm.
- The response is 6.7 % above the measured and 8.1 % above the authors' simulated value. Turn counts are derived, not printed; cause open.
- Not attempted: eddy currents in the magnet, tilt or offset of the coils, loading of the output.
- No misses. The excess at 5 mm (0.06 and 0.09 points) is two to three times the stated reading error of 0.03; cause open. The coil spacing is the most sensitive input tried: 0.5 mm more lowers the result by 0.03 points at 5 mm.

## Gaps
- No paper-specific code.
- The coil entry takes only a whole number of turns, not a model parameter, so the number is written twice. The mesh check uses relative changes only, which fails for a value that is zero. The unit % is not accepted, so percentages are written with unit 1.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 11 | 28.3 | 626 | 2026-12-26T14:35:41-08:00 |
| converge | 33 | 45.7 | 626 | 2026-12-26T14:36:03-08:00 |
| vary | 72 | 74.9 | 328 | 2026-12-26T14:37:31-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/kukkadapu2026/setup.yaml run` with the inputs in `attempt-1/inputs`.
