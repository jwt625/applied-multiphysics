# Heater over a silicon guide with an aluminum nitride block and air trenches, power for a half-wave phase shift

S. Zhu, T. Hu, Z. Xu, Y. Dong, Q. Zhong, Y. Li, N. Singh, OFC 2019, paper M1C.5, doi 10.1364/OFC.2019.M1C.5

**3 of 4 graded targets are within the limit.** The simple formula is within it for 4 of 4. Frozen 2026-12-26T15:16:39-08:00; key opened 2026-12-26T15:20:20-08:00.

Three of four powers agree within 20 %; the plain device misses by 1.3 percentage points. All four are 8 to 21 % high, and the order of the devices is right. The benefit of the block is overestimated: 18 % less power without trenches (measured 9 %) and 14 % with trenches (measured 10 %).

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| No block, no trench | mW | 15.1 | measured | 18.317 | +21.30 | 20 % | miss | 12.264 | -18.78 |
| Block, no trench | mW | 13.7 | measured | 15.022 | +9.65 | 20 % | pass | 12.264 | -10.48 |
| Trenches, no block | mW | 12.8 | measured | 14.409 | +12.57 | 20 % | pass | 12.264 | -4.18 |
| Block and trenches | mW | 11.5 | measured | 12.431 | +8.10 | 20 % | pass | 12.264 | +6.65 |
| Power with block over power without, no trench | 1 |  |  | 0.82011 |  |  | reported |  |  |
| Power with block over power without, with trenches | 1 |  |  | 0.86274 |  |  | reported |  |  |

Simple formula: Heat flows straight down through a column of oxide, as wide as the heater plus the oxide thickness between heater and wafer; the mode index changes like that of silicon; block and trenches have no effect.


Uncertainty of the reference: Block and trenches: spread not given.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| temperature below a heated strip in one uniform material (Fourier series) | K | 0.1742008 | 0.1742007 | -3.7e-5 | 0.2 % |
| index change of a silicon guide with metal walls, 1 K warmer | 1 | 0.000200345 | 0.000200345 | +1.2e-7 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| plain | mW | 18.32444, 18.31818, 18.3167 | -0.0081 % | 0.5 % | 2.1 | 18.31624 |
| block | mW | 15.02996, 15.02337, 15.02169 | -0.0112 % | 0.5 % | 2 | 15.02112 |
| trench | mW | 14.41545, 14.41054, 14.40928 | -0.0088 % | 0.5 % | 2 | 14.40884 |
| both | mW | 12.43855, 12.43295, 12.43143 | -0.0122 % | 0.5 % | 1.9 | 12.43087 |

## What the result depends on
| Change | plain, % | block, % | trench, % | both, % | gain_plain, % | gain_trench, % |
|---|---|---|---|---|---|---|
| k_aln = 20 | +0.00 | +2.29 | +0.00 | +1.74 | +2.29 | +1.74 |
| k_aln = 50 | +0.00 | +0.83 | +0.00 | +0.63 | +0.83 | +0.63 |
| k_aln = 100 | +0.00 | +0.33 | +0.00 | +0.25 | +0.33 | +0.25 |
| k_aln = 200 | +0.00 | +0.08 | +0.00 | +0.06 | +0.08 | +0.06 |
| g_b = 0 | -5.0e-4 | -2.70 | -8.6e-4 | -1.84 | -2.69 | -1.84 |
| g_b = 0.15 | -1.7e-3 | +0.98 | -1.7e-3 | +0.70 | +0.99 | +0.70 |
| block 1.0 um high, heater 1.11 um above the core | +3.82 | +1.63 | +1.92 | +0.61 | -2.10 | -1.28 |
| W = 50 | -0.01 | -0.01 | -0.01 | -0.01 | +1.1e-3 | +2.5e-3 |
| W = 200 | +9.0e-4 | +2.2e-4 | +9.2e-4 | +2.3e-4 | -6.8e-4 | -6.9e-4 |
| k_ox = 1.2 | -12.94 | -13.01 | -12.78 | -12.87 | -0.08 | -0.10 |
| air layer 40 um thick | +0.01 | +3.4e-3 | +0.01 | +0.01 | -3.1e-3 | -4.7e-3 |
| optical window smaller | -1.1e-3 | -0.01 | -1.1e-3 | -0.01 | -0.01 | -0.01 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 4 of 4 choices are clear.

## Assumed
- Wafer at 300 K at its top face; sides 50 um from the centre, insulated; 20 um of still air above the oxide, insulated on top.
- Block 1 um wide with vertical walls from 0.11 um above the core up to the heater; heater 1.0 um above the core.
- Trenches filled with air down to the wafer; the oxide surface is flat.
- All conductivities, indices and slopes as printed; aluminum nitride 285 W/(m K), the value of a single crystal; no interface resistance.
- The optical window ends below the heater, so the metal is not in the mode calculation.
- Remembered before the first solve: no value of this paper.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- Plain device: miss, cause open. All four powers are high; an oxide conductivity of 1.2 instead of the printed 1.38 W/(m K) would lower all four by 13 %, but nothing in the paper supports it.
- The conductivity of the nitride film is not the reason for the overestimated benefit: 20 instead of 285 W/(m K) changes the power by only 2.3 %.
- Taking the block 1.0 um high (heater 1.11 um above the core) raises the four powers by 0.6 to 3.8 %.
- Interface resistance at the block, sloped block walls, the dished heater and the aluminum wiring were not modelled.

## Gaps
- No paper-specific code.
- No engine gap.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: thermo-optic: Ppi = lambda P' / (2 |dneff|) with heat input P' = 100.00000000000001 W/m (couplings.to.settings.power, as given: not checked against the heat solution); assumes T - Tref proportional to P' (linear heat problem, ambient at Tref), a uniform heater along the length and no thermal crosstalk into the other MZM arm
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 4 | 22.8 | 1050 | 2026-12-26T15:17:03-08:00 |
| converge | 12 | 33.3 | 1050 | 2026-12-26T15:17:15-08:00 |
| vary | 52 | 98.9 | 445 | 2026-12-26T15:18:57-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/zhu2019/setup.yaml run` with the inputs in `attempt-1/inputs`.

Later finding, not blind (2026-12-26; the result above is unchanged): the micrograph shows the heater closer to the core and the block narrower at its top than the design used here. See `../../GEOMETRY-RECHECK.md`, section 4.
