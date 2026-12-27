# Metal-clad InP ridge guide, loss and length for a phase difference of pi between two arms

L. B. Soldano, A. H. de Vreede, M. K. Smit, B. H. Verbeek, E. G. Metaal, F. H. Groen, IEEE Photon. Technol. Lett. 6(3), 402-405 (1994), doi 10.1109/68.275500

**1 of 2 graded targets are within the limit.** The simple formula is within it for 2 of 2. Frozen 2026-12-26T15:24:25-08:00; key opened 2026-12-26T15:40:38-08:00.

The computed TE loss is a third below the measured one, inside the factor of 1.5; the length for the TM phase difference is 21 % too long, a miss. The layers taken as infinitely wide, without any ridge, come closer to all three measured values, so the two-dimensional model does not improve the prediction here.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Mode index, TE, metal-clad guide | 1 |  |  | 3.2951 |  |  | reported |  |  |
| Mode index, TE, reference guide | 1 |  |  | 3.2951 |  |  | reported |  |  |
| Mode index, TM, metal-clad guide | 1 |  |  | 3.2853 |  |  | reported |  |  |
| Mode index, TM, reference guide | 1 |  |  | 3.285 |  |  | reported |  |  |
| TE share of the TE mode, metal-clad guide | 1 |  |  | 0.99957 |  |  | reported |  |  |
| TE share of the TM mode, metal-clad guide | 1 |  |  | 0.003774 |  |  | reported |  |  |
| Excess loss of the metal-clad guide, TE | dB/cm | 2.1 | measured | 1.4123 | -32.75 | factor 1.5 | pass | 1.8604 | -11.41 |
| Excess loss of the metal-clad guide, TM | dB/cm | 0.9 | measured | 0.66741 | -25.84 | factor 1.5 | reported | 0.7804 | -13.29 |
| Length for a phase difference of pi between the arms, TM | mm | 1.76 | measured | 2.1276 | +20.89 | 10 % | miss | 1.8105 | +2.87 |
| Index of the metal-clad guide minus the reference guide, TE | 1 |  |  | 0.0000096584 |  |  | reported |  |  |
| Index of the metal-clad guide minus the reference guide, TM | 1 |  |  | 0.00035416 |  |  | reported |  |  |

Simple formula: The same layers infinitely wide (no ridge walls), solved exactly by matching the fields of the layers; runs/shared-optics/stack.ts.


Uncertainty of the reference: Excess loss of the metal-clad guide, TE: 0.4 (0.3 on each of 3.3 and 1.2); Excess loss of the metal-clad guide, TM: 0.4 (0.3 on each of 3.7 and 2.8); Length for a phase difference of pi between the arms, TM: 0.15; the optimum is flat from about 1.6 to 1.85 mm (figure_read).

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| flat layers, loss TE | dB/cm | 1.860409 | 1.860408 | -9.8e-5 | 0.5 % |
| flat layers, loss TM | dB/cm | 0.7803935 | 0.7803955 | +2.6e-4 | 0.5 % |
| flat layers, index TM with metal | 1 | 3.296001 | 3.296001 | -8.8e-8 | 0.000002 |
| flat layers, index TM without metal | 1 | 3.295585 | 3.295585 | -1.0e-7 | 0.000002 |

## Mesh
| Target | Unit | Values at element size 1.5, 1, 0.7 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| loss_te | dB/cm | 1.414319, 1.412522, 1.412289 | -0.0165 % | 2 % | 4.9 | 1.41224 |
| loss_tm | dB/cm | 0.6676927, 0.6674717, 0.6674106 | -0.0092 % | 2 % | 3 | 0.6673787 |
| length_tm | mm | 2.126983, 2.127524, 2.127592 | +3.2e-3 % | 2 % | 5 | 2.127605 |
| dn_te | 1 | 0.000009673387, 0.000009660486, 0.000009658394 | -0.0217 % | 2 % | 4.4 | 0.000009657834 |
| dn_tm | 1 | 0.0003542576, 0.0003541675, 0.0003541563 | -3.2e-3 % | 2 % | 5 | 0.000354154 |

## What the result depends on
| Change | loss_te, % | loss_tm, % | length_tm, % |
|---|---|---|---|
| t_ti = 3 | -32.90 | -36.69 | +0.19 |
| t_ti = 7 | +33.97 | +38.98 | -0.17 |
| t_ox = 108 | +33.64 | +39.98 | -6.49 |
| t_ox = 132 | -25.33 | -27.80 | +5.25 |
| gold of the library at 1507 nm (Johnson and Christy, 0.498 - j 10.41) | +26.78 | +17.35 | +0.11 |
| window 3 um narrower | +9.4e-4 | -2.5e-3 | +2.1e-3 |
| window 1 um deeper and higher | +3.9e-3 | -1.4e-3 | -4.3e-5 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 8 of 8 choices are clear.

## Assumed
- Remembered before the first solve: no loss, length or index value of this paper.
- Mode: highest index with more than half (TE) or less than half (TM) of the transverse electric field in the horizontal component, on the half section with the mirror plane of the fundamental mode.
- Stack on the ridge top only, vertical ridge walls, titanium exactly 5 nm, indices printed for 1550 nm used at 1507 nm.
- Both arms at 1507 nm. The reference guide has no absorption in the model, so the excess loss is the loss of the metal-clad guide.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- Miss in the length: cause open. Mesh, window and mode choice are excluded (all below 0.03 %). Titanium thickness and gold index move the length by 0.2 % or less. Oxide 10 % thinner shortens it by 6.5 %, and the reading of the measured optimum is uncertain by 0.15 mm (9 %); neither alone covers 21 %.
- A thinner oxide would also raise both losses toward the measured values (+34 % and +40 % for 10 % less oxide). This is a direction, not a proof; the real thickness is not known.
- The loss depends on inputs known only roughly: 2 nm of titanium changes it by a third, gold from the library by a quarter.
- Not attempted: side walls that are not vertical, metal on the side walls, indices at 1507 nm (not given).

- After the comparison the YAML anchors in the model file were written out, because the model tests do not accept them. The data are identical; the file as solved is in `inputs/`.

## Gaps
- No paper-specific code.
- No missing feature.
- Engine note: mesh: hFactor 0.7 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: em-modes loss: complex permittivity eps = (n - j kappa)^2 for Ti (n 3.7, kappa 4.5: eps = -6.559999999999999 - j 33.300000000000004); Au (n 0.17999999999999994, kappa 10.2: eps = -104.0076 - j 3.6719999999999984); n_g is the real part of the complex group index with eps_g = eps (no material dispersion)
- Engine note: em-modes loss: complex permittivity eps = (n - j kappa)^2 for Ti (n 1, kappa 0: eps = 1 - j 0); Au (n 1, kappa 0: eps = 1 - j 0); n_g is the real part of the complex group index with eps_g = eps (no material dispersion)
- Engine note: mesh: hFactor 1.5 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: em-modes loss: complex permittivity eps = (n - j kappa)^2 for Ti (n 3.7, kappa 4.5: eps = -6.559999999999999 - j 33.300000000000004); Au (n 0.498, kappa 10.41: eps = -108.120096 - j 10.368360000000001); n_g is the real part of the complex group index with eps_g = eps (no material dispersion)

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 4 | 71 | 1736 | 2026-12-26T15:36:00-08:00 |
| converge | 12 | 125.1 | 1736 | 2026-12-26T15:36:56-08:00 |
| vary | 24 | 243.6 | 1580 | 2026-12-26T15:40:29-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/soldano1994/setup.yaml run` with the inputs in `attempt-1/inputs`.
