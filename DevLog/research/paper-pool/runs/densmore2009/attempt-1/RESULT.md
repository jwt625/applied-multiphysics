# Folded heater over a spiral of silicon wires, switching power and rise time

A. Densmore, S. Janz, R. Ma, J. H. Schmid, D.-X. Xu, A. Delage, J. Lapointe, M. Vachon, P. Cheben, Opt. Express 17(13), 10457 (2009), doi 10.1364/OE.17.010457

**16 of 16 graded targets are within the limit.** The simple formula is within it for 16 of 16. Frozen 2026-12-26T15:21:34-08:00; key opened 2026-12-26T15:25:05-08:00.

Switching powers of the straight and the folded heater, their ratio and both rise times agree within the limits. The key held one more condition for the folded heater, applied after the freeze: the error must lie between -25 and +10 %. All five lengths meet it (-18 to -6 %).

The simple formula passes everywhere too, so this paper checks the inputs (oxide thickness and conductivity, heated area) more than the solver. Not fully blind: 6.5 mW and 14 us for the folded device were remembered from the abstract and written down before the first solve; the heat model for the powers was fixed by the blind file, the ring model for the rise time was chosen by the runner.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Folded heater, mean rise of the 59 wires at 10 mW, wafer included | K |  |  | 1.1443 |  |  | reported |  |  |
| Folded heater, mean rise of the wire plane out to 65 um at 10 mW, wafer included | K |  |  | 1.1497 |  |  | reported |  |  |
| Folded heater, warmest less coldest of the 59 wires at 10 mW | K |  |  | 0.2693 |  |  | reported |  |  |
| Straight heater, rise of the wire at 10 mW per mm | K |  |  | 1.3847 |  |  | reported |  |  |
| Change of the index of the TM mode for a whole section 1 K warmer | 1 |  |  | 0.00017656 |  |  | reported |  |  |
| Index of the TM mode | 1 |  |  | 2.023 |  |  | reported |  |  |
| Straight wire, 1.5 mm | mW | 38.5 | measured | 31.7 | -17.66 | 20 % | pass | 39.706 | +3.13 |
| Straight wire, 2.0 mm | mW | 37 | measured | 31.7 | -14.32 | 20 % | pass | 39.706 | +7.31 |
| Straight wire, 2.5 mm | mW | 38 | measured | 31.7 | -16.58 | 20 % | pass | 39.706 | +4.49 |
| Straight wire, 3.6 mm | mW | 34 | measured | 31.7 | -6.76 | 20 % | pass | 39.706 | +16.78 |
| Straight wire, 4.6 mm | mW | 34 | measured | 31.7 | -6.76 | 20 % | pass | 39.706 | +16.78 |
| Straight wire, 5.6 mm | mW | 35.5 | measured | 31.7 | -10.70 | 20 % | pass | 39.706 | +11.85 |
| Straight wire, 6.6 mm | mW | 34 | measured | 31.7 | -6.76 | 20 % | pass | 39.706 | +16.78 |
| Straight wire, 7.6 mm | mW | 35.5 | measured | 31.7 | -10.70 | 20 % | pass | 39.706 | +11.85 |
| Folded heater, 2.1 mm of wire | mW | 20.2 | measured | 18.18 | -10.00 | 25 % | pass | 22.18 | +9.80 |
| Folded heater, 3.0 mm of wire | mW | 15.5 | measured | 12.726 | -17.90 | 25 % | pass | 15.526 | +0.17 |
| Folded heater, 4.0 mm of wire | mW | 11.5 | measured | 9.5445 | -17.00 | 25 % | pass | 11.645 | +1.26 |
| Folded heater, 4.9 mm of wire | mW | 8.9 | measured | 7.7914 | -12.46 | 25 % | pass | 9.5059 | +6.81 |
| Folded heater, 6.3 mm of wire | mW | 6.5 | measured | 6.0886 | -6.33 | 25 % | pass | 7.3935 | +13.75 |
| Straight over folded, 6.3 mm of wire | 1 | 5.5 | measured | 5.2065 | -5.34 | 15 % | pass | 5.3704 | -2.36 |
| Rise time, folded heater | us | 14 | measured | 14.783 | +5.59 | 50 % | pass | 8.2663 | -40.96 |
| Rise time, straight heater | us | 12 | measured | 8.4555 | -29.54 | 50 % | pass | 8.2663 | -31.11 |
| Rise time, folded heater, oxide 1.0 W/(m K) | us |  |  | 17.108 |  |  | reported |  |  |
| Rise time, straight heater, oxide 1.0 W/(m K) | us |  |  | 11.096 |  |  | reported |  |  |
| Rise time, folded heater, sink 20 um below the oxide | us |  |  | 9.2557 |  |  | reported |  |  |
| Rise time, folded heater, time step 0.5 us | us |  |  | 14.756 |  |  | reported |  |  |

Simple formula: Heat flows straight down through the oxide: below the folded heater through a disc of 71 um radius, below the straight one through a column as wide as the heater plus the oxide thickness; the mode index changes like that of silicon. Rise time: slowest thermal mode of the oxide slab.


Uncertainty of the reference: Straight wire, 7.6 mm: figure_read, +-0.4 mW; scatter about +-2 mW; Folded heater, 6.3 mm of wire: figure_read, +-0.3 mW; last value in text; Straight over folded, 6.3 mm of wire: about 7 percent; 36 over 6.5 mW; Rise time, straight heater: not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| temperature below a strip on one uniform material (Fourier series) | K | 1.140235 | 1.140235 | -2.7e-5 | 0.2 % |
| index change of a silicon guide with metal walls, 1 K warmer | 1 | 0.000200345 | 0.000200345 | +1.2e-7 | 0.1 % |
| rise time of an oxide slab on a sink (Fourier series) | us | 8.29357 | 8.286535 | -0.0848 | 1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| spiral_6p3 | mW | 6.095571, 6.088934, 6.088621 | -0.0051 % | 0.5 % | 4.4 | 6.088605 |
| straight_1p5 | mW | 31.73517, 31.70163, 31.70012 | -4.8e-3 % | 0.5 % | 4.5 | 31.70005 |
| ratio | 1 | 5.206267, 5.206434, 5.206453 | +3.7e-4 % | 0.5 % | 3.1 | 5.206456 |
| time_spiral | us | 14.77848, 14.77896, 14.78329 | +0.0293 % | 0.5 % | 3.2 | 14.78384 |
| time_straight | us | 8.447147, 8.452642, 8.455534 | +0.0342 % | 0.5 % | 0.93 | 8.45875 |

## What the result depends on
| Change | spiral_6p3, % | spiral_2p1, % | straight_1p5, % | ratio, % |
|---|---|---|---|---|
| k_ox = 1 | -22.70 | -22.73 | -25.98 | -4.24 |
| k_ox = 1.2 | -10.39 | -10.40 | -12.17 | -1.99 |
| k_ox = 1.4 | +1.12 | +1.12 | +1.34 | +0.22 |
| sink 20 um below the oxide (straight heater) | +1.1e-4 | +1.3e-4 | +4.40 | +4.40 |
| wires conduct heat like silicon (folded heater) | +1.86 | +1.73 | -4.0e-8 | -1.83 |
| oxide thicknesses count from the faces of the wire, 3.76 um in all | -4.82 | -4.78 | -3.57 | +1.31 |
| dndT_si = 0.00019 | -4.16 | -4.16 | -4.16 | +0.00 |
| optical window smaller | +0.01 | +0.01 | +0.01 | -2.6e-4 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 2 of 2 choices are clear.

## Assumed
- Section with 12 stripes and 59 wires; oxide 2 um below and 1.5 um above the wire axis on a sink; rise of the wafer power/(4 k a) with a = 65 um added.
- Shorter spirals (2.1 to 4.9 mm): mean temperature of the wire plane from -65 to 65 um instead of the 59 wires.
- Straight device: wafer 300 um thick, 1000 um wide, fixed temperature below, insulated sides; the power does not depend on the length in a 2D section.
- Rise time: folded heater as six rings (total length 1.357 mm) on oxide and a 300 um wafer, wires weighted by the length of each turn; straight heater in a plane section; pulse long enough to reach the final state.
- Silicon index 3.4767 and slope 1.818e-4 1/K, oxide index 1.4444 and slope 8.16e-6 1/K from the material library.
- No power lost at the probe contacts (0 to 15 percent would raise the measured power by up to 18 percent).
- Remembered before the first solve and not used: the abstract gives a switching power of 6.5 mW and a rise time of 14 us for the folded device (from memory, not checked). No other value.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- The key also names the authors' own calculation: 6.1 mW folded and 31 mW straight. This run gives 6.09 and 31.7 mW.
- No miss. All thirteen powers are 6 to 18 % low. The blind file allows for 0 to 15 % of the power being lost at the probe contacts, which would act in this direction; not tested.
- The eight straight lengths are compared with one calculated value, the four shorter spirals share one mean temperature: thirteen rows, three independent temperatures.
- The rise time of the folded heater depends on the wafer: 14.8 us with 300 um of silicon, 9.3 us with a sink 20 um below the oxide. The wafer thickness is not in the paper. The straight heater is 30 % too fast (8.5 against 12 us); with an oxide of 1.0 W/(m K) it would take 11.1 us. Cause open.
- The one-sided condition is not in the limits of record.json, which hold 25 % either way.

## Gaps
- Paper-specific code `hook.ts` (extract time_spiral, extract time_straight, extract time_spiral_k1p0, extract time_straight_k1p0, extract time_spiral_thin, extract time_spiral_dt): no extraction of the time at which a quantity passes a level, so a rise time needs code
- No extraction of the time at which a quantity passes a level (packages/eval/src/repro/setup.ts, entry `Extraction`), so the rise time is read in hook.ts. No one-sided limits either (`Limit` in the same file).
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: thermo-optic: Ppi = lambda P' / (2 |dneff|) with heat input P' = 7.380073800738008e-10 W/m (couplings.to.settings.power, as given: not checked against the heat solution); assumes T - Tref proportional to P' (linear heat problem, ambient at Tref), a uniform heater along the length and no thermal crosstalk into the other MZM arm
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 9 | 123.7 | 1035 | 2026-12-26T15:23:40-08:00 |
| converge | 15 | 81 | 1035 | 2026-12-26T15:24:12-08:00 |
| vary | 27 | 33.5 | 475 | 2026-12-26T15:24:45-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/densmore2009/setup.yaml run` with the inputs in `attempt-1/inputs`.
