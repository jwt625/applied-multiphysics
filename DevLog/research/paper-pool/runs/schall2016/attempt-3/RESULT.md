# Graphene heater above a silicon ring, tuning and speed

D. Schall, M. Mohsin, A. A. Sagade, M. Otto, B. Chmielak, S. Suckow, A. L. Giesecke, D. Neumaier, H. Kurz, Opt. Express 24(8), 7871 (2016), doi 10.1364/OE.24.007871

**2 of 3 graded targets are within the limit.** The simple formula is within it for 0 of 1. Frozen 2026-12-26T15:57:14-08:00; key opened 2026-12-26T15:59:21-08:00.

**Not blind.** The published result stays the blind attempt 2 (0 of 3). Same thermal model and inputs; only the times are read as in the experiment. The rise time is then 2.96 us (measured 3.0) and the fall time 2.96 us (measured 3.6). **This rests on an assumed filter order:** without the filter the time is 4.58 us, and the rise would miss (+53 %) while the fall would pass (+27 %). The shift is unchanged and misses by 40 %.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Resonance shift per milliwatt of heater power | nm | 0.33 | measured | 0.19717 | -40.25 | 25 % | miss | 0.50897 | +54.23 |
| Rise time, 10 to 90 %, 60 kHz square wave, detector cutoff 10 kHz (first-order filter assumed) | us | 3 | measured | 2.9597 | -1.34 | 40 % | pass |  |  |
| Fall time, same conditions (same value as the rise in a linear model) | us | 3.6 | measured | 2.9597 | -17.78 | 40 % | pass |  |  |
| Rise time, 60 kHz square wave, without the detector filter | us | 3 | measured | 4.5835 | +52.78 | 40 % | reported |  |  |
| Fall time, 60 kHz square wave, without the detector filter | us | 3.6 | measured | 4.5835 | +27.32 | 40 % | reported |  |  |
| Rise time of a single step (definition of attempt 2) | us | 3 | measured | 6.1073 | +103.58 | 40 % | reported | 4.3725 | +45.75 |
| Fall time of a single step (definition of attempt 2) | us | 3.6 | measured | 6.1073 | +69.65 | 40 % | reported | 4.3725 | +21.46 |
| Rise time, 60 kHz square wave, second-order filter (Butterworth) instead | us |  |  | 2.5921 |  |  | reported |  |  |
| Share of the swing lost again before the next edge, first-order filter | 1 |  |  | 0.014284 |  |  | reported |  |  |
| Mean temperature rise of the ring at 1 mW | K |  |  | 3.236 |  |  | reported |  |  |
| Hottest point (heater) at 1 mW | K |  |  | 4.9049 |  |  | reported |  |  |
| Group index of the TE mode at 1350 nm | 1 |  |  | 4.2271 |  |  | reported |  |  |
| Index change per kelvin | 1 |  |  | 0.00019079 |  |  | reported |  |  |
| TE share of the mode | 1 |  |  | 0.97491 |  |  | reported |  |  |

Simple formula: Heat straight down through the 2 um oxide below a heater of width 3.5 um; index slope over index of silicon, 1.8e-4/3.496; time of a single step ln(9) times the slowest time constant 4 t^2/(pi^2 D) of the oxide.


Uncertainty of the reference: Fall time of a single step (definition of attempt 2): not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| rise of one layer heated from above, 2.46 um thick, ring at 2.00 to 2.22 um (Fourier series) | us | 6.461987 | 6.461885 | -1.6e-3 | 0.2 % |
| one time constant of 2.5 us under the square wave, bare | us | 4.806854 | 4.807055 | +4.2e-3 | 0.05 % |
| one time constant of 2.5 us under the square wave, behind the first-order filter | us | 3.498436 | 3.498438 | +4.0e-5 | 0.05 % |
| core_rise of three layers with different conductivity | K | 14.50019 | 14.50019 | -7.5e-9 | 0.0001 % |
| index change when all indices grow by the same share equals the group index | 1 | 1 | 0.99999 | -1.0e-3 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| shift | nm | 0.197173, 0.1971716, 0.1971693 | -1.2e-3 % | 1 % | 0.82 | 0.1971662 |
| rise | us | 2.959686, 2.95974, 2.959751 | +3.5e-4 % | 1 % | 2.4 | 2.959753 |
| rise_bare | us | 4.583422, 4.583487, 4.583481 | -1.1e-4 % | 1 % |  |  |

## What the result depends on
| Change | shift, % | rise, % | rise_bare, % |
|---|---|---|---|
| k_hsq = 0.3 | +0.15 | +7.84 | +3.42 |
| k_hsq = 0.5 | +0.21 | +2.78 | +1.21 |
| k_hsq = 1.4 | -0.59 | -1.94 | -0.81 |
| k_al = 1.5 | +0.21 | +0.11 | +0.01 |
| k_al = 2 | -0.31 | -0.13 | -0.01 |
| f_lost = 0.1 | -10.00 | -1.4e-7 | +1.5e-7 |
| f_lost = 0.2 | -20.00 | -2.0e-7 | -7.3e-8 |
| c_film = 0.8 | +0.00 | -6.72 | -4.66 |
| c_film = 1.2 | +0.00 | +6.35 | +4.02 |
| 18 um is the outer diameter | +2.06 | +0.16 | +0.11 |
| alumina index 1.75 (sapphire) | -0.61 | +0.00 | +0.00 |
| sink at the top of the silicon | -3.56 | -2.81 | -3.08 |
| HSQ level with the rib and films that follow it | +0.75 | -2.72 | -1.67 |
| lowest shift | -22.51 | +5.22 | +0.74 |
| highest shift | +1.16 | -1.88 | -0.71 |
| films out to 90 um | +5.2e-4 | -2.7e-4 | -5.5e-5 |
| silicon 900 um in radius | -4.2e-3 | -2.8e-4 | -6.1e-5 |
| time step 5 ns | +0.00 | -2.0e-4 | +0.01 |
| time step 20 ns | +0.00 | -0.02 | -3.7e-3 |

## Assumed
- Detector: high-pass of first order at 10 kHz (3 dB). The paper gives the cutoff, not the order; without the filter and with second order are listed beside it
- Lowest and highest value of the periodic signal count as 0 and 100 %; heat follows the drive at once; output proportional to temperature (small signal, 2 uW)
- HSQ 0.8 W/(m K) and alumina 1.7 W/(m K) are assumed; the ranges 0.3 to 1.4 and 1.5 to 2 were run
- heater closed all round, no thickness, even heat flow, no heat loss to the contacts; surfaces insulated
- HSQ with a flat top 40 nm above the rib; the variant that follows the rib was run
- Not blind: the measured 3.0 and 3.6 us were known

## To note
- Not blind: the key was first opened 2026-12-26T15:15:03-08:00, before this attempt was frozen.
- This is attempt 3. Reason given: not blind: the measured values were known. Times read as in the experiment (60 kHz square wave, 10 to 90 %, detector cutoff 10 kHz) instead of a single step; model, inputs, shift target and limits unchanged. The earlier attempts are kept beside it.
- Step 'run' was run after the key was opened.
- Step 'converge' was run after the key was opened.
- Step 'vary' was run after the key was opened.
- The paper gives the lower cutoff of the detector (10 kHz) but not its order. First order is assumed; second order gives 2.59 us.
- Cross-check with the figure: a first-order filter makes the simulated signal lose 1.4 % of its swing before the next edge. Fig. 4 shows no visible sag, with noise of a few percent, so it does not decide for or against the filter.
- Over all input changes the filtered rise time stays between 2.76 and 3.19 us.
- The measured rise and fall differ (3.0 and 3.6 us). A linear model gives one value.
- Shift miss: cause open, as in attempt 2. The paper's second measurement (0.27 nm/mW) is not used here.
- Not attempted: upper cutoff of the detector, shape of the drive edge, noise in the reading of the 10 and 90 % levels.

## Gaps
- Paper-specific code `hook.ts` (edit, extract shift, extract rise, extract fall, extract rise_bare, extract fall_bare, extract rise_step, extract fall_step, extract rise_second, extract sag, extract core_rise): The mode solver takes no axisymmetric mesh, so the ring temperature and the mode are joined in a script; time steps cannot grow, and a rise time cannot be read from a solution.
- In ENGINE-FEEDBACK.md: rows 40 (time steps and rise times) and 42 (temperature to optics).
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
| run | 2 | 6.5 | 565 | 2026-12-26T15:57:21-08:00 |
| converge | 3 | 29.8 | 1038 | 2026-12-26T15:57:46-08:00 |
| vary | 20 | 96.3 | 587 | 2026-12-26T15:59:21-08:00 |

Engine @amp/physics 0.0.1, commit 0c67f41, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/schall2016/setup.yaml run` with the inputs in `attempt-3/inputs`.
