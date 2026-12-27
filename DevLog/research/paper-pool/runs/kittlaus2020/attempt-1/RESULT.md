# Surface acoustic waves of a transducer on aluminium nitride over silicon-on-insulator

E. A. Kittlaus, W. M. Jones, P. T. Rakich, N. T. Otterstrom, R. E. Muller, M. Rais-Zadeh, Electrically driven acousto-optics and broadband non-reciprocity in silicon photonics, Nature Photonics (2020); read as arXiv 2004.01270 with its supplement, doi 10.1038/s41566-020-00711-9

**15 of 15 graded targets are within the limit.** Frozen 2026-12-26T14:51:40-08:00; key opened 2026-12-26T14:57:46-08:00.

With mode choice, material constants and limits fixed beforehand, the layered model gives all 15 resonances within 2.5 %. It does not give the coupling strength: K2 of the strongest wave at 750 nm pitch is 1.9 times the value the authors derive from their circuit model. The depth of the dips and the losses were not modelled.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Resonance 1 of 2, pitch 1500 nm | GHz | 1.3 | measured | 1.3049 | +0.38 | 4 % | pass |  |  |
| Resonance 2 of 2, pitch 1500 nm | GHz | 1.49 | measured | 1.5116 | +1.45 | 4 % | pass |  |  |
| Resonance 1 of 2, pitch 1250 nm | GHz | 1.61 | measured | 1.6043 | -0.36 | 4 % | pass |  |  |
| Resonance 2 of 2, pitch 1250 nm | GHz | 1.75 | measured | 1.7444 | -0.32 | 4 % | pass |  |  |
| Resonance 1 of 3, pitch 1000 nm | GHz | 2.01 | measured | 2.0407 | +1.53 | 4 % | pass |  |  |
| Resonance 2 of 3, pitch 1000 nm | GHz | 2.19 | measured | 2.1433 | -2.13 | 4 % | pass |  |  |
| Resonance 3 of 3, pitch 1000 nm | GHz | 2.37 | measured | 2.3515 | -0.78 | 4 % | pass |  |  |
| Resonance 1 of 2, pitch 900 nm | GHz | 2.44 | measured | 2.4014 | -1.58 | 4 % | pass |  |  |
| Resonance 2 of 2, pitch 900 nm | GHz | 2.6 | measured | 2.5568 | -1.66 | 4 % | pass |  |  |
| Resonance 1 of 3, pitch 750 nm | GHz | 2.87 | measured | 2.8941 | +0.84 | 4 % | pass |  |  |
| Resonance 2 of 3, pitch 750 nm | GHz | 3.11 | measured | 3.0351 | -2.41 | 4 % | pass |  |  |
| Resonance 3 of 3, pitch 750 nm | GHz | 3.26 | measured | 3.2342 | -0.79 | 4 % | pass |  |  |
| Resonance 1 of 3, pitch 500 nm | GHz | 4.67 | measured | 4.6766 | +0.14 | 4 % | pass |  |  |
| Resonance 2 of 3, pitch 500 nm | GHz | 4.93 | measured | 4.8477 | -1.67 | 4 % | pass |  |  |
| Resonance 3 of 3, pitch 500 nm | GHz | 5.11 | measured | 5.0919 | -0.35 | 4 % | pass |  |  |
| Coupling K2 of the strongest mode, pitch 750 nm | % | 0.22 | derived | 0.42161 | +91.64 | 40 % | reported |  |  |

Simple formula: none asked for by the blind file; no one-line formula gives the set of guided waves of a five-layer stack


Uncertainty of the reference: Resonance 3 of 3, pitch 500 nm: +/- 0.02 GHz (figure_read); 3.11 is from the text; Coupling K2 of the strongest mode, pitch 750 nm: not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| Rayleigh wave on a uniform isotropic half-space (all layers oxide, no fingers) | GHz | 2.279212 | 2.279227 | +6.4e-4 | 0.05 % |
| thickness vibration of the aluminium nitride alone, full electrodes, upper one floating | GHz | 9.462011 | 9.462045 | +3.5e-4 | 0.05 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| p1500_1 | GHz | 1.304961, 1.304892, 1.304873 | -1.4e-3 % | 0.1 % | 1.9 | 1.304866 |
| p1500_2 | GHz | 1.51172, 1.511603, 1.511593 | -7.1e-4 % | 0.1 % | 3.4 | 1.511592 |
| p1250_1 | GHz | 1.604378, 1.604276, 1.604251 | -1.5e-3 % | 0.1 % | 2 | 1.604243 |
| p1250_2 | GHz | 1.744523, 1.744433, 1.744421 | -7.2e-4 % | 0.1 % | 2.8 | 1.744419 |
| p1000_1 | GHz | 2.040827, 2.040698, 2.040682 | -7.9e-4 % | 0.1 % | 3 | 2.04068 |
| p1000_2 | GHz | 2.143525, 2.14327, 2.143225 | -2.1e-3 % | 0.1 % | 2.5 | 2.143215 |
| p1000_3 | GHz | 2.351841, 2.351473, 2.351442 | -1.3e-3 % | 0.1 % | 3.5 | 2.351439 |
| p900_1 | GHz | 2.40175, 2.401384, 2.401313 | -2.9e-3 % | 0.1 % | 2.4 | 2.401296 |
| p900_2 | GHz | 2.557168, 2.556779, 2.556735 | -1.7e-3 % | 0.1 % | 3.2 | 2.55673 |
| p750_1 | GHz | 2.894601, 2.894063, 2.894007 | -1.9e-3 % | 0.1 % | 3.3 | 2.894 |
| p750_2 | GHz | 3.035867, 3.035106, 3.034965 | -4.6e-3 % | 0.1 % | 2.4 | 3.034933 |
| p750_3 | GHz | 3.23542, 3.234248, 3.234153 | -2.9e-3 % | 0.1 % | 3.6 | 3.234145 |
| p500_1 | GHz | 4.680612, 4.676638, 4.676317 | -0.0069 % | 0.1 % | 3.6 | 4.676289 |
| p500_2 | GHz | 4.851887, 4.847719, 4.847266 | -0.0093 % | 0.1 % | 3.2 | 4.847211 |
| p500_3 | GHz | 5.09846, 5.09186, 5.091275 | -0.0115 % | 0.1 % | 3.5 | 5.091219 |
| k2 | % | 0.4220353, 0.4216084, 0.4213064 | -0.0716 % | 0.1 % | 0.5 | 0.4205755 |

## What the result depends on
| Change | p1500_1, % | p1500_2, % | p1250_1, % | p1250_2, % | p1000_1, % | p1000_2, % | p1000_3, % | p900_1, % | p900_2, % | p750_1, % | p750_2, % | p750_3, % | p500_1, % | p500_2, % | p500_3, % | k2, % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| silicon <100> along the wave | -0.12 | -0.78 | -0.07 | -0.59 | -0.12 | -0.31 | -0.34 | -0.19 | -0.29 | -0.17 | -0.23 | -0.43 | -0.48 | -0.20 | -0.59 | +0.14 |
| aluminium nitride 5 % softer | -0.80 | -0.12 | -0.86 | -0.24 | -0.36 | -0.89 | -0.16 | -6.15 | -7.11 | -0.41 | -1.12 | -0.10 | -0.41 | -0.94 | -0.39 | -14.97 |
| aluminium nitride 5 % stiffer | +0.77 | +0.13 | +0.79 | +0.28 | +0.24 | +0.94 | +0.18 | +0.99 | +0.38 | +0.24 | +1.19 | +0.14 | +0.22 | +0.87 | +0.47 | +3.98 |
| E_ox = 69.35 | -1.59 | -1.90 | -1.57 | -1.90 | -2.11 | -1.38 | -2.02 | -1.35 | -1.89 | -2.05 | -1.15 | -2.00 | -2.02 | -1.45 | -1.63 | +9.96 |
| E_ox = 76.65 | +1.52 | +1.83 | +1.48 | +1.88 | +1.95 | +1.40 | +1.96 | -4.00 | -4.92 | +1.86 | +1.20 | +1.92 | +1.82 | +1.34 | +1.62 | -16.36 |
| n_deep = 7 | -4.8e-4 | -2.3e-4 | +2.3e-6 | +1.0e-4 | -7.7e-6 | +8.0e-5 | +5.2e-5 | -5.7e-5 | -3.0e-5 | -8.1e-6 | +9.2e-5 | +2.8e-4 | -4.5e-6 | -2.8e-5 | -3.2e-4 | -5.6e-4 |

## Assumed
- Remembered before any solve: no measured value of this paper is remembered, only that it works in the low GHz range.
- Mode rule, applied before the key is open: grounded fingers; phase speed 2 x pitch x f below sqrt(C44/density) of silicon, 5843 m/s; at least half of the kinetic energy above the wafer; rank by K2 = (fo^2 - fs^2)/fo^2; keep as many as there are measured dips; sort by frequency. A missing mode is entered as 0 GHz and fails.
- The open mode that belongs to a grounded one is the one of most similar shape (largest mass-weighted overlap). The value from pairing by number is written to details/ as a check.
- No mode may be missed: the forty lowest modes are asked for, the highest must lie 5 % above the speed limit, and the eigenvalue count of the solver must confirm the list, else the run stops. The solver skips this count on the finest mesh of the large pitches; that mesh is used for the convergence check only, not for results.
- Floating fingers: one finger is the zero of the potential, the other carries no net charge. With no other electrode both are then free of charge.
- Aluminium nitride constants of Tsubouchi 1985, a film of another laboratory, with e15 negative as printed. Silicon <110> along the wave. Oxide 73 GPa, 0.16, 2200 kg/m3 for the deposited and the buried layer. No electric field in the air.
- Key layout assumed: one row per pitch with the pitch first and the dips in ascending order after it.

## To note
- Places in the key given after the freeze (values unchanged): p1500_1, p1500_2, p1250_1, p1250_2, p1000_1, p1000_2, p1000_3, p900_1, p900_2, p750_1, p750_2, p750_3, p500_1, p500_2, p500_3.
- How selective the test is: neighbouring guided waves lie about 5 to 10 % apart and the limit is 4 %, so the frequencies test the choice of waves as well as the solver, but only just. At 900 nm the ranking is close: the second and third strongest waves are at 2.557 GHz (K2 0.075 %) and 2.256 GHz (0.045 %). Aluminium nitride 5 % softer or oxide 5 % stiffer swaps them; the pair is then 2.25 and 2.38 GHz (softer nitride) or 2.31 and 2.43 GHz (stiffer oxide), and its lower member would fail against 2.44 and 2.60 GHz. That is the jump of -4 to -7 % in the table above. This was seen before the key was open.
- The error of the strongest wave is -1.6 to -2.4 % at 500, 750, 900 and 1000 nm and within 0.4 % at 1250 and 1500 nm. The film constants and the oxide stiffness each move it by 0.8 to 1.6 % per 5 %. Cause open.
- Coupling K2: 0.42 % against 0.22 %. The 5 % changes of the stiffness move it by up to 16 %, so they do not explain it. The piezoelectric constants of the film were not varied. The reference is itself derived from a fitted circuit, and its definition of K2 is not in the blind file. Cause open.
- The three modes per pitch are the strongest ones by the written rule; all modes with their K2 are in `details/`. Pairing by shape and by number gave the same K2 for every one of them on the mesh used for the results.
- Light part (context only): `light-attempt-1/RESULT.md`.

- Order of events for the places in the key: the rule (waves sorted by frequency, dips in ascending order) is in the setup frozen at 14:51:40. The file `key-map.yaml`, which only writes this rule as row numbers from the lowest frequency, was written after 14:57:41, when the separate light setup had opened the same key file. That step printed the five light wavelengths and no acoustic value; the first `compare` of this setup had stopped with the key closed.

## Gaps
- Paper-specific code `hook.ts` (edit, extract p1500_1, extract p1500_2, extract p1250_1, extract p1250_2, extract p1000_1, extract p1000_2, extract p1000_3, extract p900_1, extract p900_2, extract p750_1, extract p750_2, extract p750_3, extract k2, extract p500_1, extract p500_2, extract p500_3): The command cannot solve a model with grounded and with floating electrodes, pair the modes of the two solves, and rank them by coupling; its mode rules return one mode, not the N best sorted by frequency.
- Not yet in ENGINE-FEEDBACK.md: passed to the coordinator with the batch report.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: eigen: the check that no mode was missed did not run: the model is too large for it. A mode may be absent from the list; compare with a coarser mesh or another search frequency (finest mesh only; the count was confirmed on the mesh used for the results)

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 6 | 25.7 | 535 | 2026-12-26T14:52:07-08:00 |
| converge | 18 | 116.1 | 1201 | 2026-12-26T14:53:47-08:00 |
| vary | 42 | 190 | 567 | 2026-12-26T14:56:39-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/kittlaus2020/setup.yaml run` with the inputs in `attempt-1/inputs`.
