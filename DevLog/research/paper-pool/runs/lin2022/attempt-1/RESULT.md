# Three waveguide passes under one heater, power for a half-wave phase shift

D. Lin, W. Cheng, S. Shi, P. Liu, M. Lu, T. Lin, G. Hu, B. Yun, Y. Cui, IEEE Photonics J. 14(3), 6623607 (2022), doi 10.1109/JPHOT.2022.3166167

**1 of 3 graded targets are within the limit.** The simple formula is within it for 0 of 3. Frozen 2026-12-26T15:11:54-08:00; key opened 2026-12-26T15:12:54-08:00.

The single guide under a narrow heater agrees. The three passes under a wide heater need 35 % more power in the calculation than was measured, so the saving by the spiral is underestimated. The simple formula fails for all three values.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Sum of temperature rise times length over the three passes, 10 mW | K*um |  |  | 3263.6 |  |  | reported |  |  |
| Temperature rise of the middle pass per mW | K |  |  | 0.75774 |  |  | reported |  |  |
| Temperature rise of an outer pass per mW | K |  |  | 0.54914 |  |  | reported |  |  |
| Temperature rise times length of the single guide, 10 mW | K*um |  |  | 1896.9 |  |  | reported |  |  |
| Temperature rise of the single guide per mW | K |  |  | 0.94844 |  |  | reported |  |  |
| Change of the mode index for a whole section 1 K warmer | 1 |  |  | 0.00020112 |  |  | reported |  |  |
| Mode index | 1 |  |  | 2.3535 |  |  | reported |  |  |
| Switching power, three passes | mW | 8.73 | measured | 11.807 | +35.25 | 25 % | miss | 12.669 | +45.12 |
| Switching power, single guide | mW | 21.5 | measured | 20.314 | -5.52 | 20 % | pass | 15.007 | -30.20 |
| Power of the three passes over power of the single guide | 1 | 0.41 | measured | 0.58122 | +41.76 | 20 % | miss | 0.84419 | +105.90 |
| Single guide, optical mode solved in the computed temperature field | mW |  |  | 20.312 |  |  | reported |  |  |

Simple formula: Heat flows straight down through a column of oxide, as wide as the heater plus the oxide thickness between heater and wafer; the mode index changes like that of silicon.


Uncertainty of the reference: Switching power, three passes: about 11 percent from rounding of the voltages; Switching power, single guide: about 6 percent from rounding of the voltages; Power of the three passes over power of the single guide: about 17 percent at worst from voltage rounding.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| temperature below a strip in one uniform material (Fourier series) | K | 1.222247 | 1.222246 | -6.5e-5 | 0.2 % |
| index change of a silicon guide with metal walls, 1 K warmer | 1 | 0.000200345 | 0.000200345 | +1.2e-7 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| P_spiral | mW | 11.82131, 11.81317, 11.80701 | -0.0521 % | 0.5 % | 0.4 | 11.78789 |
| P_straight | mW | 20.33259, 20.31826, 20.31415 | -0.0203 % | 0.5 % | 1.8 | 20.31249 |
| ratio | 1 | 0.581397, 0.5814063, 0.5812209 | -0.0319 % | 0.5 % |  |  |

## What the result depends on
| Change | P_spiral, % | P_straight, % | ratio, % |
|---|---|---|---|
| k_ox = 1.1 | -18.51 | -18.48 | -0.04 |
| k_ox = 1.2 | -11.82 | -11.81 | -0.01 |
| k_ox = 1.4 | +1.29 | +1.30 | -2.5e-3 |
| temperature fixed at the top of the wafer | +9.56 | +5.16 | +4.19 |
| no silicon film beside the guides | -5.42 | -15.54 | +11.99 |
| dndT_si = 0.00018 | +3.29 | +3.29 | +0.00 |
| optical window smaller (3 um wide and 0.8 um above and below) | -4.9e-3 | +0.04 | -0.05 |
| wafer 2000 um wide | +0.05 | +0.03 | +0.02 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 3 of 3 choices are clear.

## Assumed
- Straight 2D section; the inner pass is on one side, the outer pass on the other, which gives the same temperature by symmetry.
- Wafer 300 um thick, 1000 um wide, fixed temperature below, insulated sides and top; heater without thickness; all heat is made in the heater, none in the leads.
- Silicon film beside the guides from 2.2 um off the outer guide axis; left out of the optical mode.
- Index and slope of silicon as printed; oxide 1.4444 and 8.16e-6 1/K from the material library; oxide 1.38 W/(m K), silicon 148 W/(m K).
- Power lost in leads (0 to 10 percent) would raise the measured power by up to 11 percent.
- Remembered before the first solve: no value of this paper.

## To note
- Nothing was flagged.
- Three passes and ratio: miss, cause open. No input that was varied closes the gap: oxide conductivity scales both devices alike and leaves the ratio unchanged; without the silicon film the three passes come down by only 5 % and the ratio gets worse.
- The outer passes are 28 % cooler than the middle one. If all three were as hot as the middle one, the ratio would be 0.47 (hand calculation from the temperatures above, after the key was opened); that is still above the measured 0.41.
- The measured ratio carries up to 17 % from voltage rounding, so part of the difference can lie there. Curvature of the spiral, heater ends and heater leads were not modelled.

## Gaps
- No paper-specific code.
- The combination of targets cannot use other combinations, so the ratio is written with the temperatures. Known limit of the command, no engine gap.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: thermo-optic: Ppi = lambda P' / (2 |dneff|) with heat input P' = 5.686988171064605e-9 W/m (couplings.to.settings.power, as given: not checked against the heat solution); assumes T - Tref proportional to P' (linear heat problem, ambient at Tref), a uniform heater along the length and no thermal crosstalk into the other MZM arm
- Engine note: thermo-optic: Ppi = lambda P' / (2 |dneff|) with heat input P' = 50.00000000000001 W/m (couplings.to.settings.power, as given: not checked against the heat solution); assumes T - Tref proportional to P' (linear heat problem, ambient at Tref), a uniform heater along the length and no thermal crosstalk into the other MZM arm
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 4 | 16.4 | 957 | 2026-12-26T15:12:11-08:00 |
| converge | 9 | 17 | 957 | 2026-12-26T15:12:18-08:00 |
| vary | 27 | 30.5 | 517 | 2026-12-26T15:12:51-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/lin2022/setup.yaml run` with the inputs in `attempt-1/inputs`.

Later finding, not blind (2026-12-26; the result above is unchanged): the drawn heater covers about 3/4 of a turn while the printed lengths are full turns; no effect on the result. See `../../GEOMETRY-RECHECK.md`, section 4.
