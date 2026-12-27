# Slot line on silicon, effective permittivity from 4.6 to 38.5 GHz

R. N. Simons, S. R. Taub, R. Q. Lee, P. G. Young, Microwave characterization of slotline on high resistivity silicon for antenna feed network, NASA TM-106058 (1993)

**5 of 5 graded targets are within the limit.** The simple formula is within it for 4 of 5. Frozen 2026-12-26T14:42:17-08:00; key opened 2026-12-26T14:43:44-08:00.

All five points lie within 8 %, and the mean of the five simulated values (4.815) is 3.4 % below the mean of the measured ones (4.982; limit 4 %, graded by hand because the command cannot take a mean from the key). The margin is thin: with the real 2.5 um metal thickness, a planned change and not the main run, 38.5 GHz would be 8.2 % low and the mean 4.4 % low, both outside. The closed-form fit passes four of five points and the mean (3.8 % low), so the paper checks inputs and measurement scatter more than the solver.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Phase index of the slot mode, 4.6 GHz | 1 |  |  | 1.9636 |  |  | reported |  |  |
| Effective permittivity, 4.6 GHz | 1 | 4.07 | measured | 3.8556 | -5.27 | 8 % | pass | 3.7107 | -8.83 |
| Phase index of the slot mode, 9.0 GHz | 1 |  |  | 2.0659 |  |  | reported |  |  |
| Effective permittivity, 9.0 GHz | 1 | 4.55 | measured | 4.268 | -6.20 | 8 % | pass | 4.2084 | -7.51 |
| Phase index of the slot mode, 19.6 GHz | 1 |  |  | 2.2142 |  |  | reported |  |  |
| Effective permittivity, 19.6 GHz | 1 | 4.86 | measured | 4.9028 | +0.88 | 8 % | pass | 4.9219 | +1.27 |
| Phase index of the slot mode, 30.8 GHz | 1 |  |  | 2.3201 |  |  | reported |  |  |
| Effective permittivity, 30.8 GHz | 1 | 5.34 | measured | 5.3827 | +0.80 | 8 % | pass | 5.4228 | +1.55 |
| Phase index of the slot mode, 38.5 GHz | 1 |  |  | 2.3802 |  |  | reported |  |  |
| Effective permittivity, 38.5 GHz | 1 | 6.09 | measured | 5.6652 | -6.98 | 8 % | pass | 5.6988 | -6.42 |
| Phase index of the slot mode, 5 GHz | 1 |  |  | 1.9752 |  |  | reported |  |  |
| Effective permittivity, 5 GHz | 1 | 3.75 | paper's simulation | 3.9014 | +4.04 | 3 % | reported | 3.7676 | +0.47 |
| Phase index of the slot mode, 10 GHz | 1 |  |  | 2.0839 |  |  | reported |  |  |
| Effective permittivity, 10 GHz | 1 | 4.39 | paper's simulation | 4.3428 | -1.07 | 3 % | reported | 4.2955 | -2.15 |
| Phase index of the slot mode, 20 GHz | 1 |  |  | 2.2186 |  |  | reported |  |  |
| Effective permittivity, 20 GHz | 1 | 4.9 | paper's simulation | 4.9222 | +0.45 | 3 % | reported | 4.9428 | +0.87 |
| Phase index of the slot mode, 30 GHz | 1 |  |  | 2.3134 |  |  | reported |  |  |
| Effective permittivity, 30 GHz | 1 | 5.38 | paper's simulation | 5.3517 | -0.53 | 3 % | reported | 5.3916 | +0.22 |
| Phase index of the slot mode, 40 GHz | 1 |  |  | 2.3911 |  |  | reported |  |  |
| Effective permittivity, 40 GHz | 1 | 5.68 | paper's simulation | 5.7175 | +0.66 | 3 % | reported | 5.7482 | +1.20 |
| Mean effective permittivity of the five measured frequencies | 1 |  |  | 4.8149 |  |  | reported |  |  |
| Index of mode 2 in the list, 4.6 GHz | 1 |  |  | 0.86909 |  |  | reported |  |  |
| Index of mode 3 in the list, 4.6 GHz | 1 |  |  | 0.86745 |  |  | reported |  |  |
| Index of mode 2 in the list, 9.0 GHz | 1 |  |  | 0.87273 |  |  | reported |  |  |
| Index of mode 3 in the list, 9.0 GHz | 1 |  |  | 0.86903 |  |  | reported |  |  |
| Index of mode 2 in the list, 19.6 GHz | 1 |  |  | 0.88562 |  |  | reported |  |  |
| Index of mode 3 in the list, 19.6 GHz | 1 |  |  | 0.8732 |  |  | reported |  |  |
| Index of mode 2 in the list, 30.8 GHz | 1 |  |  | 0.91499 |  |  | reported |  |  |
| Index of mode 3 in the list, 30.8 GHz | 1 |  |  | 0.87894 |  |  | reported |  |  |
| Index of mode 2 in the list, 38.5 GHz | 1 |  |  | 0.96434 |  |  | reported |  |  |
| Index of mode 3 in the list, 38.5 GHz | 1 |  |  | 0.88483 |  |  | reported |  |  |

Simple formula: Closed-form fit of slot-line wavelength by Garg and Gupta for permittivity 9.7 to 20 and slot width 0.2 to 1 of the thickness; coefficients written from memory, not checked against the source. Its stated range starts near h/wavelength = 0.01, so 4.6 to 5 GHz lie outside.


Uncertainty of the reference: Effective permittivity, 38.5 GHz: figure_read +/-0.05, after correcting a tilt of the printed frequency axis; point-to-point scatter about 5 to 8 %; Effective permittivity, 40 GHz: figure_read +/-0.05.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| slot closed, grounded silicon slab in the box, 38.5 GHz (root of the slab equation) | 1 | 0.9679467 | 0.9679465 | -2.3e-5 | 0.01 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| eps_m_4p6 | 1 | 3.858592, 3.856467, 3.855624 | -0.0219 | 1.3 | 3.85507 |
| eps_m_9p0 | 1 | 4.270782, 4.268781, 4.267972 | -0.0189 | 1.3 | 4.267423 |
| eps_m_19p6 | 1 | 4.905249, 4.903495, 4.902821 | -0.0138 | 1.4 | 4.902399 |
| eps_m_30p8 | 1 | 5.384515, 5.383227, 5.382721 | -0.0094 | 1.3 | 5.382393 |
| eps_m_38p5 | 1 | 5.666423, 5.665535, 5.665152 | -0.0068 | 1.2 | 5.664861 |

## What the result depends on
| Change | eps_m_4p6, % | eps_m_9p0, % | eps_m_19p6, % | eps_m_30p8, % | eps_m_38p5, % |
|---|---|---|---|---|---|
| box half as large | -6.2e-4 | -3.1e-4 | -4.8e-5 | -7.4e-5 | -1.0e-4 |
| magnetic box walls | +1.5e-8 | +5.5e-9 | +9.3e-10 | +3.7e-10 | +3.4e-10 |
| metal 2.5 um thick within three slot widths of the slot | -0.75 | -0.90 | -1.12 | -1.26 | -1.32 |

## Mode choice
Rule: `{"kind":"energy-share","domains":["dom:up_slot","dom:up_edge","dom:dn_slot","dom:dn_edge"]}`. Best score 0.505 to 0.543; 10 of 10 choices are clear.

## Assumed
- Straight, infinitely long slot; the ring of the measurement and its feed line are not modelled.
- Perfectly conducting sheets of zero thickness, lossless silicon 11.7, oxide and chromium left out.
- Slot mode: index above 1 and the largest share of electric energy (permittivity times field squared) inside a square of one slot width around the slot. The share is the score of the mode in run.json.
- The limit on the mean is 4 %: mean of the five simulated values against the mean of the five measured values, graded by hand after compare.
- No measured value was remembered. Attenuation is not computed: the engine has no conductor or radiation loss for this mode.

## To note
- Places in the key given after it was opened (values unchanged): eps_m_4p6, eps_m_9p0, eps_m_19p6, eps_m_30p8, eps_m_38p5, eps_a_5, eps_a_10, eps_a_20, eps_a_30, eps_a_40.
- The measured points scatter by 5 to 8 % about a smooth curve (key), which is as large as the errors found. Three points are 5 to 7 % above the simulation, two agree within 1 %; no smooth curve fits all five much better. Cause open; the ring of the measurement is not modelled.
- The authors' own calculation agrees within 1.1 % from 10 to 40 GHz and is 4.0 % lower at 5 GHz, outside the 3 % for that comparison (not graded). Cause open.
- The key holds plain lists without the frequency, so the setup's row names did not match; `key-map.yaml` gives the positions, in the order of the blind file. No value, limit or setup changed.
- The slot mode was the only mode with an index above 1 at every frequency; 50 to 54 % of its electric energy lies within one slot width of the slot. The other listed modes (index below 1) belong to the box.
- Not attempted: attenuation, ring curvature.

## Gaps
- No paper-specific code.
- The gaps are in the batch report for the coordinator; `ENGINE-FEEDBACK.md` was not edited in this run.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 10 | 44.9 | 1465 | 2026-12-26T14:43:04-08:00 |
| converge | 15 | 33 | 1465 | 2026-12-26T14:43:17-08:00 |
| vary | 20 | 27 | 529 | 2026-12-26T14:43:40-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/simons1993/setup.yaml run` with the inputs in `attempt-1/inputs`.
