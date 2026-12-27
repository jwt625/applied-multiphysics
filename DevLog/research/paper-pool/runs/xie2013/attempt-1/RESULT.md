# Folded-channel acoustic cell, refractive index from reflection and transmission

Y. Xie, B.-I. Popa, L. Zigoneanu, S. A. Cummer, Phys. Rev. Lett. 110, 175501 (2013), doi 10.1103/PhysRevLett.110.175501

**4 of 4 graded targets are within the limit.** The simple formula is within it for 3 of 4. Frozen 2026-12-26T14:33:23-08:00; key opened 2026-12-26T14:35:04-08:00.

A lossless model with rigid walls gives the measured zero of the index and its values at 2000 and 2100 Hz. It does not give the shape of the measured curve in the middle of the band: 2200 Hz passes with an error of 0.29 against a limit of 0.35, and 2300 and 2400 Hz, which are not graded, are off by 0.48 and 0.50. The one-line path-length formula passes three of the four targets, so the paper checks the channel length more than the solver.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Frequency where the real index crosses zero | Hz | 2815 | measured | 2801.4 | -0.48 | 5 % | pass | 2678.9 | -4.84 |
| Real part of the index, 2000 Hz | 1 | -1.87 | measured | -1.8877 | -0.95 | 0.35 | pass | -1.6715 | +10.61 |
| Real part of the index, 2100 Hz | 1 | -1.62 | measured | -1.5734 | +2.88 | 0.35 | pass | -1.3574 | +16.21 |
| Real part of the index, 2200 Hz | 1 | -1.58 | measured | -1.2876 | +18.50 | 0.35 | pass | -1.0719 | +32.16 |
| Real part of the index, 2300 Hz | 1 |  |  | -1.0266 |  |  | reported | -0.81117 |  |
| Real part of the index, 2400 Hz | 1 |  |  | -0.78728 |  |  | reported | -0.57218 |  |
| Real part of the index, 2500 Hz | 1 |  |  | -0.56688 |  |  | reported | -0.35231 |  |
| Real part of the index, 2600 Hz | 1 |  |  | -0.36299 |  |  | reported | -0.14935 |  |
| Real part of the index, 2700 Hz | 1 |  |  | -0.17245 |  |  | reported | 0.038575 |  |
| Real part of the index, 2800 Hz | 1 |  |  | 0.000030416 |  |  | reported | 0.21308 |  |
| Real part of the index, 2900 Hz | 1 |  |  | 0.1553 |  |  | reported | 0.37554 |  |
| Real part of the index, 3000 Hz | 1 |  |  | 0.30953 |  |  | reported | 0.52718 |  |
| Imaginary part of the index, 2000 Hz | 1 |  |  | 1.9468e-8 |  |  | reported |  |  |
| Imaginary part of the index, 2100 Hz | 1 |  |  | -1.3643e-9 |  |  | reported |  |  |
| Imaginary part of the index, 2200 Hz | 1 |  |  | 2.2303e-7 |  |  | reported |  |  |
| Imaginary part of the index, 2300 Hz | 1 |  |  | 7.3316e-7 |  |  | reported |  |  |
| Imaginary part of the index, 2400 Hz | 1 |  |  | 0.0000017208 |  |  | reported |  |  |
| Imaginary part of the index, 2500 Hz | 1 |  |  | 0.0000037548 |  |  | reported |  |  |
| Imaginary part of the index, 2600 Hz | 1 |  |  | 0.0000087897 |  |  | reported |  |  |
| Imaginary part of the index, 2700 Hz | 1 |  |  | 0.000027874 |  |  | reported |  |  |
| Imaginary part of the index, 2800 Hz | 1 |  |  | -0.038787 |  |  | reported |  |  |
| Imaginary part of the index, 2900 Hz | 1 |  |  | 0.00001922 |  |  | reported |  |  |
| Imaginary part of the index, 3000 Hz | 1 |  |  | 0.0000088548 |  |  | reported |  |  |
| Largest error of reflected plus transmitted power, 2000 to 3000 Hz | 1 |  |  | 3.5416e-12 |  |  | reported |  |  |

Simple formula: One straight path along the channel centre line, 64.02 mm from a corner opening to the cell centre, twice: n = (128.04 mm - wavelength)/26 mm, zero at c/128.04 mm; no reflection at bends.


Uncertainty of the reference: Frequency where the real index crosses zero: figure_read, +-20; pulses of about 5 periods, points at 50 Hz steps; Real part of the index, 2200 Hz: figure_read, +-0.04.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| n_2100 empty duct (index 1) | 1 | 1 | 1 | -2.4e-7 | 0.001 |
| n_2100 slab of a fluid with half the speed of sound and three times the density (index 2) | 1 | 2 | 2 | -5.7e-7 | 0.001 |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| f_zero | Hz | 2800, 2800, 2801.433 | +0.0512 |  |  |
| n_2000 | 1 | -1.89366, -1.889401, -1.887709 | -0.0896 | 1.3 | -1.886594 |
| n_2100 | 1 | -1.579375, -1.575107, -1.573411 | -0.1077 | 1.3 | -1.572293 |
| n_2200 | 1 | -1.293611, -1.289333, -1.287634 | -0.1318 | 1.3 | -1.286513 |

## What the result depends on
| Change | f_zero, % | n_2000, % | n_2100, % | n_2200, % |
|---|---|---|---|---|
| air at 15 degC | -0.89 | -2.65 | -3.03 | -3.53 |
| air at 25 degC | +0.89 | +3.36 | +3.84 | +4.48 |
| tw = 0.9 | +0.89 | +1.17 | +1.41 | +1.72 |
| tw = 1.1 | -0.89 | -1.19 | -1.44 | -1.76 |
| ports twice as far | +0.00 | -0.01 | -0.01 | -0.01 |

## Assumed
- Remembered before the run: the title of the paper names a negative index; its sign was therefore known, no measured number was remembered.
- Rigid walls, air 343 m/s, no viscous or thermal loss, 2D; wall positions read from Fig. 1a on a 2.5 mm grid.
- Wall thickness changes move both faces of a wall about its centre line; the channels change by the opposite amount and the outer faces stay at the cell edge.
- Zero crossing: first sign change without a jump, parabola through three points of the 25 Hz sweep on each side.

## To note
- Nothing was flagged.
- Not graded, read from the key after `compare`: measured index -1.51, -1.29, -0.89, -0.35, -0.17 at 2300, 2400, 2500, 2600, 2700 Hz; simulated -1.03, -0.79, -0.57, -0.36, -0.17. The measured curve is flatter from 2100 to 2300 Hz and then steeper. Air temperature and wall size move the simulated curve by a few percent and do not explain it. Cause open.
- The imaginary part at 2800 Hz is not reliable: the sample falls next to the zero of the index, where the retrieval is ill-conditioned (its value and sign change with the mesh).
- The size of the zero-crossing shift in the table of changes is one step of the 25 Hz sweep: the rule returns the sample itself when the index there is below 0.001.
- Not attempted: viscous and thermal loss in the channels, 3D, the finite pulse length of the measurement.

## Gaps
- Paper-specific code `hook.ts` (extract f_zero, extract n_2000, extract n_2100, extract n_2200, extract n_2300, extract n_2400, extract n_2500, extract n_2600, extract n_2700, extract n_2800, extract n_2900, extract n_3000, extract k_2000, extract k_2100, extract k_2200, extract k_2300, extract k_2400, extract k_2500, extract k_2600, extract k_2700, extract k_2800, extract k_2900, extract k_3000, extract power): no refractive index retrieval from S-parameters, no moving of the port reference planes, and no search for a zero over a frequency sweep
- The gaps are in the batch report for the coordinator; `ENGINE-FEEDBACK.md` was not edited in this run.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 44.3 | 1121 | 2026-12-26T14:34:08-08:00 |
| converge | 3 | 53.8 | 1121 | 2026-12-26T14:34:18-08:00 |
| vary | 6 | 49.1 | 671 | 2026-12-26T14:35:00-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/xie2013/setup.yaml run` with the inputs in `attempt-1/inputs`.
