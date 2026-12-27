# Graphene heater above a silicon ring, tuning and speed

D. Schall, M. Mohsin, A. A. Sagade, M. Otto, B. Chmielak, S. Suckow, A. L. Giesecke, D. Neumaier, H. Kurz, Opt. Express 24(8), 7871 (2016), doi 10.1364/OE.24.007871

**0 of 3 graded targets are within the limit.** The simple formula is within it for 1 of 3. Frozen 2026-12-26T15:13:20-08:00; key opened 2026-12-26T15:15:03-08:00.

The model warms the ring too little and too slowly: 0.20 instead of 0.33 nm/mW, 6.1 us instead of 3.0 us (rise) and 3.6 us (fall). None of the input ranges named in the blind file, alone or in the two combinations run, brings a value within its limit.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Resonance shift per milliwatt of heater power | nm | 0.33 | measured | 0.19717 | -40.25 | 25 % | miss | 0.50897 | +54.23 |
| Rise time, 10 to 90 % | us | 3 | measured | 6.1073 | +103.58 | 40 % | miss | 4.3725 | +45.75 |
| Fall time, 90 to 10 % (same value as the rise in a linear model) | us | 3.6 | measured | 6.1073 | +69.65 | 40 % | miss | 4.3725 | +21.46 |
| Mean temperature rise of the ring at 1 mW | K |  |  | 3.236 |  |  | reported |  |  |
| Hottest point (heater) at 1 mW | K |  |  | 4.9049 |  |  | reported |  |  |
| Group index of the TE mode at 1350 nm | 1 |  |  | 4.2271 |  |  | reported |  |  |
| Index change per kelvin | 1 |  |  | 0.00019079 |  |  | reported |  |  |
| TE share of the mode | 1 |  |  | 0.97491 |  |  | reported |  |  |

Simple formula: Heat straight down through the 2 um oxide below a heater of width 3.5 um; index slope over index of silicon, 1.8e-4/3.496; rise time ln(9) times the slowest time constant 4 t^2/(pi^2 D) of the oxide.


Uncertainty of the reference: Fall time, 90 to 10 % (same value as the rise in a linear model): not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| rise of one layer heated from above, 2.46 um thick, ring at 2.00 to 2.22 um (Fourier series) | us | 6.461987 | 6.461885 | -1.6e-3 | 0.2 % |
| core_rise of three layers with different conductivity | K | 14.50019 | 14.50019 | -7.5e-9 | 0.0001 % |
| index change when all indices grow by the same share equals the group index | 1 | 1 | 0.99999 | -1.0e-3 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| shift | nm | 0.197173, 0.1971716, 0.1971693 | -1.2e-3 % | 1 % | 0.82 | 0.1971662 |
| rise | us | 6.106732, 6.107261, 6.10735 | +1.5e-3 % | 1 % | 2.6 | 6.107368 |

## What the result depends on
| Change | shift, % | rise, % |
|---|---|---|
| k_hsq = 0.3 | +0.15 | +5.53 |
| k_hsq = 0.5 | +0.21 | +1.92 |
| k_hsq = 1.4 | -0.59 | -1.29 |
| k_al = 1.5 | +0.21 | +0.03 |
| k_al = 2 | -0.31 | -0.03 |
| f_lost = 0.1 | -10.00 | -1.9e-9 |
| f_lost = 0.2 | -20.00 | -1.1e-9 |
| c_film = 0.8 | +0.00 | -8.58 |
| c_film = 1.2 | +0.00 | +8.65 |
| 18 um is the outer diameter | +2.06 | -0.05 |
| alumina index 1.75 (sapphire) | -0.61 | +0.00 |
| sink at the top of the silicon | -3.56 | -12.25 |
| HSQ level with the rib and films that follow it | +0.75 | -3.16 |
| lowest shift | -22.51 | -6.67 |
| highest shift | +1.16 | -1.38 |
| films out to 90 um | +5.2e-4 | -1.0e-3 |
| silicon 900 um in radius | -4.2e-3 | -0.03 |
| time step 5 ns | +0.00 | +4.5e-4 |
| time step 20 ns | +0.00 | -4.1e-3 |

## Assumed
- HSQ 0.8 W/(m K) and alumina 1.7 W/(m K) are assumed; the ranges 0.3 to 1.4 and 1.5 to 2 were run
- heater closed all round, no thickness, even heat flow, no heat loss to the contacts; surfaces insulated
- HSQ with a flat top 40 nm above the rib; the variant that follows the rib was run
- Remembered before the first solve: a rise time of a few microseconds from the abstract, not certain and not used

## To note
- This is attempt 2. Reason given: a report-only value (heater temperature) lacked its unit; no result had been seen, key closed. The earlier attempts are kept beside it.
- The assumed conductivities do not decide the result. HSQ from 0.3 to 1.4 W/(m K) moves the shift by less than 1 % and the rise time by -1 to +6 %, alumina less. Over all changes the shift stays between 0.153 and 0.201 nm/mW (a pass needs 0.248) and the rise time between 5.4 and 6.6 us (a pass needs at most 4.2 us for the rise and 5.0 us for the fall).
- Tried after the key was opened, not part of the result (trial values, no source): silicon ring and slab with 50 instead of 148 W/(m K) give 0.257 nm/mW (-22 %, inside the limit) and 6.0 us; with 20 W/(m K), 0.296 nm/mW and 6.0 us. The blind file sets the bulk value for the 40 nm slab and gives no range. A thin film can conduct less than bulk, so this input may matter most for the shift. It does not help the times.
- Also tried after the key: a narrower heater helps both but not enough (1 um: 0.231 nm/mW, 5.6 us). Oxide with 2.5 W/(m K) shortens the rise to 3.8 us but lowers the shift to 0.133 nm/mW.
- Cause of the shift miss: open, slab conductivity is a candidate. Cause of the time miss: open.
- The rise time was measured through the optical transmission of a resonance. That output is not proportional to the temperature and can look faster than the temperature. Not modelled.
- The measured rise and fall differ (3.0 and 3.6 us). A linear model gives one value.
- The simple formula is within the limit for the fall time only (+21 %) and misses the shift by +54 %.
- Not attempted: a ring with a gap in the heater, a bent mode, temperature-dependent index slope, heat loss to the air.

## Gaps
- Paper-specific code `hook.ts` (edit, extract shift, extract rise, extract fall, extract core_rise): The mode solver takes no axisymmetric mesh, so the ring temperature and the mode are joined in a script; time steps cannot grow, and a rise time cannot be read from a solution.
- Gaps are listed in the run report for the coordinator; ENGINE-FEEDBACK.md was not edited.
- Engine note: materials.Si (materials/silicon): library values at T = 293 K (material temperature); override values as given
- Engine note: materials.Si (materials/silicon).rho: the library value does not depend on temperature and is stated for T = 25 degC; used as-is at the material temperature 293 K
- Engine note: materials.Si.dn_dlambda: -119872.68634178 1/m from materials/silicon n alternative li1980_eq22 at lambda = 0.00000135 m, central difference h = 1.35e-10 m (smooth); source: H. H. Li, Refractive index of silicon and germanium and its wavelength and temperature derivatives, J. Phys. Chem. Ref. Data 9(3), 561-658 (1980), doi:10.1063/1
- Engine note: materials.Si: n 3.496300143715651 (override) differs from the library n 3.4962595627363693 whose slope gives dn_dlambda
- Engine note: materials.SiO2 (materials/sio2-thermal-oxide).rho: sio2-thermal-oxide.rho is N/A: thermal-oxide film density not read from a source
- Engine note: materials.SiO2 (materials/sio2-thermal-oxide).cp: sio2-thermal-oxide.cp is N/A: thermal-oxide film heat capacity not read from a source (bulk value in fused-silica)
- Engine note: materials.SiO2.dn_dlambda: -11374.68179070435 1/m from materials/sio2-thermal-oxide n at lambda = 0.00000135 m, central difference h = 1.35e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: em-modes dispersion: n_g with eps_g = n (n - lambda dn/dlambda) at lambda = 0.00000135 m for Si (n 3.496300143715651, dn/dlambda -119872.68634178 1/m, material n_g 3.658128270277054); SiO2 (n 1.4467501773893658, dn/dlambda -11374.68179070435 1/m, material n_g 1.4621059978068167); Al2O3 (n 1.446, dn/dlambda -11374.7 1/m, material n_g 1.461355845); Air (n 1, dn/dlambda 0 1/m, material n_g 1)
- Engine note: thermo-optic: no heater power per length given (coupling settings.power): Ppi not reported
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 5.8 | 550 | 2026-12-26T15:13:26-08:00 |
| converge | 3 | 25.6 | 1093 | 2026-12-26T15:13:48-08:00 |
| vary | 20 | 67.2 | 560 | 2026-12-26T15:14:55-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/schall2016/setup.yaml run` with the inputs in `attempt-2/inputs`.
