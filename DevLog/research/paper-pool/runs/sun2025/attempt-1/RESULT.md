# Heater above a silicon carbide ring, tuning and speed

W. Sun, R. Wang, J. Li, H. Zhang, Z. Jia, Q. Li, Integrated microheater on the 4H-silicon-carbide-on-insulator platform and its applications (2025), arXiv:2506.15035

**2 of 3 graded targets are within the limit.** The simple formula is within it for 0 of 3. Frozen 2026-12-26T15:17:06-08:00; key opened 2026-12-26T15:20:04-08:00.

Both tuning rates agree (-6 % and +1 %), where the straight-down formula is six to seven times too high: the heat spreads in the 100 nm carbide slab. The time constant is 41 % too short, just outside the 35 % limit.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Tuning rate, 36 um ring | pm | 11.7 | measured | 10.971 | -6.23 | 20 % | pass | 78.13 | +567.78 |
| Tuning rate, 18 um ring | pm | 21.6 | measured | 21.834 | +1.08 | 20 % | pass | 156.26 | +623.42 |
| Thermal time constant, 36 um ring | us | 7 | measured | 4.1488 | -40.73 | 35 % | miss | 1.99 | -71.57 |
| Mean temperature rise of the ring at 1 mW, 36 um | K |  |  | 0.41794 |  |  | reported |  |  |
| Mean temperature rise of the ring at 1 mW, 18 um | K |  |  | 0.82348 |  |  | reported |  |  |
| Group index from the mode solver, 1.5 um wide (line spacing gives 2.790) | 1 |  |  | 2.861 |  |  | reported |  |  |
| Group index from the mode solver, 2 um wide (line spacing gives 2.753) | 1 |  |  | 2.8479 |  |  | reported |  |  |
| Index change per kelvin, 1.5 um wide | 1 |  |  | 0.000047256 |  |  | reported |  |  |
| Index change per kelvin, 2 um wide | 1 |  |  | 0.000047086 |  |  | reported |  |  |
| TE share of the mode, 1.5 um wide | 1 |  |  | 0.0034924 |  |  | reported |  |  |
| TE share of the mode, 2 um wide | 1 |  |  | 0.0024653 |  |  | reported |  |  |

Simple formula: Heat straight down through the 2 um oxide below a heater of width 2.2 um; index slope over index of the carbide, 4.5e-5/2.6; slowest time constant 4 t^2/(pi^2 D) of the oxide.


Uncertainty of the reference: Tuning rate, 18 um ring: not stated; Thermal time constant, 36 um ring: not stated (the paper says around).

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| tau of one layer heated from above, 2.46 um thick, ring at 2.00 to 2.22 um (Fourier series) | us | 2.77843 | 2.778528 | +3.5e-3 | 0.2 % |
| core_rise of three layers with different conductivity | K | 14.49573 | 14.49573 | -1.8e-8 | 0.0001 % |
| index change when all indices grow by the same share equals the group index | 1 | 1 | 0.9999903 | -9.7e-4 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| rate_36 | pm | 10.96801, 10.97114, 10.97457 | +0.0312 % | 1 % | 0.13 | 11.01041 |
| rate_18 | pm | 21.82113, 21.83428, 21.84066 | +0.0292 % | 1 % | 1 | 21.84669 |
| tau_36 | us | 4.1446, 4.148781, 4.149643 | +0.0208 % | 1 % | 2.3 | 4.149866 |

## What the result depends on
| Change | rate_36, % | rate_18, % | tau_36, % |
|---|---|---|---|
| k_sic = 250 | +16.50 | +15.65 | -0.26 |
| k_sic = 300 | +8.59 | +8.17 | -0.24 |
| k_sic = 444 | -7.01 | -6.71 | +0.40 |
| k_sic = 471 | -9.19 | -8.81 | +0.57 |
| dndT_sic = 0.00004 | -10.96 | -10.96 | +0.00 |
| dndT_sic = 0.00005 | +10.96 | +10.96 | +0.00 |
| f_lost = 0.15 | -15.00 | -15.00 | -1.2e-6 |
| c_sic = 1917000 | +0.00 | +0.00 | -0.98 |
| c_sic = 2343000 | +0.00 | +0.00 | +0.98 |
| w_h = 1.5 | +0.33 | +0.31 | -0.67 |
| w_h = 2.5 | -0.13 | -0.15 | +0.28 |
| sink at the top of the silicon | -7.85 | -6.58 | -19.98 |
| flat oxide 1 um above the ring | -3.02 | -2.23 | +21.30 |
| lowest rate | -37.10 | -35.83 | -20.78 |
| highest rate | +29.78 | +28.80 | -0.96 |
| slab and upper oxide 150 um outside the ring | -1.3e-3 | -3.5e-3 | -2.0e-3 |
| silicon 900 um in radius | -0.04 | -0.03 | -0.14 |
| time step 10 ns | +0.00 | +0.00 | -1.4e-3 |
| time step 40 ns | +0.00 | +0.00 | +4.7e-3 |

## Assumed
- carbide film 370 W/(m K) is assumed; the full range 250 to 471 was run
- heater closed all round (it is open at the bus guide), no thickness, even heat flow; no heat lost in the wires; surfaces insulated
- line spacing of 2 um wide rings also used for the 1.5 um wide ring, as the blind file says
- Remembered before the first solve: a tuning figure of about 11.7 pm/mW linked to this paper, not certain which ring, and not used

## To note
- The assumed film conductivity cannot change a verdict. Over 250 to 471 W/(m K) the rates stay at 10.0 to 12.8 pm/mW (pass band 9.4 to 14.0) and 19.9 to 25.3 pm/mW (pass band 17.3 to 25.9), and the time constant at 4.14 to 4.17 us (a pass needs 4.55 us).
- All unfavourable inputs together do change the rate verdicts: 6.9 and 14.0 pm/mW at the low end, 14.2 and 28.1 pm/mW at the high end.
- The shape of the upper oxide does change the time-constant verdict: a flat oxide top gives 5.03 us (-28 %, within the limit). The paper's drawing shows a conformal film, so the main run stays a miss.
- Cause open. The model leaves out the heat capacity of the metal, the opening of the heater at the bus guide, and any delay of the drive or the detection. The paper says "around" for the time constant and gives no uncertainty.
- The value 11.7 pm/mW was remembered before the solve and turned out to be the measured rate of the 36 um ring. It was written down in the setup and not used; all inputs come from the blind file. That one target is therefore not fully blind.
- The mode solver gives a group index of 2.861 (1.5 um) and 2.848 (2 um) against 2.790 and 2.753 from the line spacing. Using the solver values would lower the rates by 2.5 and 3.3 %.

## Gaps
- Paper-specific code `hook.ts` (edit, extract rate_36, extract tau_36, extract core_rise_36, extract ng_36, extract slope_36, extract te_36, extract rate_18, extract core_rise_18, extract ng_18, extract slope_18, extract te_18): The mode solver takes no axisymmetric mesh, so the ring temperature and the mode are joined in a script; time steps cannot grow, and a time constant cannot be read from a solution.
- Gaps are listed in the run report for the coordinator; ENGINE-FEEDBACK.md was not edited.
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 10.6 | 525 | 2026-12-26T15:17:17-08:00 |
| converge | 6 | 59.7 | 1036 | 2026-12-26T15:18:08-08:00 |
| vary | 40 | 114.2 | 596 | 2026-12-26T15:19:59-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/sun2025/setup.yaml run` with the inputs in `attempt-1/inputs`.

Later finding, not blind (2026-12-26; the result above is unchanged): the stated 7 us does not fit the curve in the same paper, which gives 5.3 to 5.6 us. See `../../GEOMETRY-RECHECK.md`, section 5.
