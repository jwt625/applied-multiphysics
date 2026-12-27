# Metal heater over a rib guide in a thick silicon film, power for a half-wave phase shift

J. Seo, J. Lee, M. Kim, M.-S. Kwon, Opt. Express 33(19), 39947 (2025), doi 10.1364/OE.574838

**5 of 9 graded targets are within the limit.** The simple formula is within it for 3 of 9. Frozen 2026-12-26T15:14:22-08:00; key opened 2026-12-26T15:15:27-08:00.

All six powers come out 12 to 24 % low; five of six are within 20 %. The gain of the narrow slab over the joined slab has the right direction and is 6 to 8 % too large, just outside its 6 % limit. The straight-column formula passes for the narrow slab but cannot see the slab at all.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Narrow slab, heater 210 um long | mW | 58.2 | measured | 44.437 | -23.65 | 20 % | miss | 52.941 | -9.04 |
| Narrow slab, heater 240 um long | mW | 54.7 | measured | 44.437 | -18.76 | 20 % | pass | 52.941 | -3.22 |
| Narrow slab, heater 270 um long | mW | 54.6 | measured | 44.437 | -18.61 | 20 % | pass | 52.941 | -3.04 |
| Slab joined to the film, heater 210 um long | mW | 82.5 | measured | 67.99 | -17.59 | 20 % | pass | 52.941 | -35.83 |
| Slab joined to the film, heater 240 um long | mW | 78.6 | measured | 67.99 | -13.50 | 20 % | pass | 52.941 | -32.64 |
| Slab joined to the film, heater 270 um long | mW | 77.5 | measured | 67.99 | -12.27 | 20 % | pass | 52.941 | -31.69 |
| Joined slab over narrow slab, 210 um | 1 | 1.42 | measured | 1.53 | +7.75 | 6 % | miss | 1 | -29.58 |
| Joined slab over narrow slab, 240 um | 1 | 1.44 | measured | 1.53 | +6.25 | 6 % | miss | 1 | -30.56 |
| Joined slab over narrow slab, 270 um | 1 | 1.42 | measured | 1.53 | +7.75 | 6 % | miss | 1 | -29.58 |
| Rib, temperature rise for 1 W/m, narrow slab | K |  |  | 0.091882 |  |  | reported |  |  |
| Rib, temperature rise for 1 W/m, joined slab | K |  |  | 0.060087 |  |  | reported |  |  |
| Heater, temperature rise for 1 W/m, narrow slab | K |  |  | 0.19636 |  |  | reported |  |  |
| Heater, temperature rise for 1 W/m, joined slab | K |  |  | 0.16579 |  |  | reported |  |  |
| Mode index of the narrow slab | 1 |  |  | 3.1744 |  |  | reported |  |  |

Simple formula: Heat flows straight down through a column of oxide, as wide as the heater plus the oxide thickness between heater and wafer; the mode index changes like that of silicon; the slab has no effect.


Uncertainty of the reference: Narrow slab, heater 270 um long: 2.49, 2.68, 2.15 mW, standard spread; Slab joined to the film, heater 270 um long: 4.64, 2.24, 1.09 mW, standard spread; Joined slab over narrow slab, 270 um: about 5 % from the two spreads.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| temperature below a heated strip in one uniform material (Fourier series) | K | 1.157391 | 1.15739 | -7.3e-5 | 0.2 % |
| index change of a silicon guide with metal walls, 1 K warmer | 1 | 0.000200345 | 0.000200345 | +1.2e-7 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| narrow_210 | mW | 44.47557, 44.44557, 44.43745 | -0.0183 % | 0.5 % | 1.9 | 44.43443 |
| wide_210 | mW | 68.01105, 67.99398, 67.98989 | -0.0060 % | 0.5 % | 2.1 | 67.9886 |
| ratio_210 | 1 | 1.529178, 1.529826, 1.530013 | +0.0123 % | 0.5 % | 1.8 | 1.53009 |

## What the result depends on
| Change | narrow_210, % | wide_210, % | ratio_210, % |
|---|---|---|---|
| k_ox = 1 | -24.18 | -16.53 | +10.09 |
| k_ox = 1.2 | -11.21 | -7.55 | +4.12 |
| k_ox = 1.4 | +1.22 | +0.81 | -0.40 |
| dndT_si = 0.00018 | +1.01 | +1.01 | -1.4e-5 |
| dndT_si = 0.00019 | -4.30 | -4.30 | +5.8e-5 |
| t_slab = 0.27 | +0.04 | +1.89 | +1.85 |
| gap of 10 um counted from the rib | +0.02 | +0.00 | -0.02 |
| k_film = 90 | -0.25 | -5.17 | -4.93 |
| k_film = 148 | +0.30 | +8.84 | +8.51 |
| h_air = 0 | -1.6e-3 | -1.6e-3 | +4.3e-5 |
| optical window smaller | +2.8e-4 | -5.1e-4 | -7.8e-4 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 7 of 7 choices are clear.

## Assumed
- Heater 1 um above the top of the rib, flat oxide; slab 253 nm (500 nm less the measured etch of 247 nm).
- Narrow slab: 4 um wide in total, then 10 um of oxide, then unetched film. Joined slab: 20.8 um wide in total, then unetched film.
- Silicon index 3.4767 and slope 1.818e-4 1/K, oxide index 1.4444 and slope 8.16e-6 1/K from the material library; conductivities of the paper.
- In a 2D section the power does not depend on the heater length: one result is compared with all three lengths.
- No heat lost into the probes.
- Remembered before the first solve: no value of this paper.

## To note
- Nothing was flagged.
- Powers low on all devices, cause open. The largest oxide conductivity in the stated range (1.4) adds 1 %, the smallest slope of the index 1 %; lower oxide conductivity makes it worse.
- The measured power falls with heater length (narrow slab: 58.2, 54.7, 54.6 mW), while a 2D section gives one value. A loss at the heater ends or in the probes would act this way; it was not modelled, and the spread between devices (2 to 3 mW) is about as large as the fall.
- Ratio: 6.25 to 7.75 % high against a limit of 6 %. A film conductivity of 90 instead of 110 W/(m K) lowers it by 4.9 %; the paper states 110. The spread of the measured ratio is about 5 %.
- Three lengths are compared with one calculated value per layout, so the nine rows hold three independent calculated numbers.

## Gaps
- No paper-specific code.
- No engine gap.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: thermo-optic: Ppi = lambda P' / (2 |dneff|) with heat input P' = 41.66666666666667 W/m (couplings.to.settings.power, as given: not checked against the heat solution); assumes T - Tref proportional to P' (linear heat problem, ambient at Tref), a uniform heater along the length and no thermal crosstalk into the other MZM arm
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 10.8 | 839 | 2026-12-26T15:14:33-08:00 |
| converge | 6 | 16.3 | 839 | 2026-12-26T15:14:40-08:00 |
| vary | 24 | 41.4 | 390 | 2026-12-26T15:15:23-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/seo2025/setup.yaml run` with the inputs in `attempt-1/inputs`.
