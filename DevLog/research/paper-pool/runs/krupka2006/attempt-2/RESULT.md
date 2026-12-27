# Silicon disk resonator in a metal cavity, lowest hybrid mode

J. Krupka et al., IEEE Trans. Microw. Theory Tech. 54(11), 3995-4001 (2006), doi 10.1109/TMTT.2006.883655

**1 of 1 graded targets are within the limit.** The simple formula is within it for 0 of 1. Frozen 2026-12-26T14:38:22-08:00; key opened 2026-12-26T14:39:12-08:00.

With a permittivity the authors obtained from the order-0 mode of the same disk, the model predicts the frequency of the lowest order-1 mode to 0.21 %, inside a limit of 0.87 % set by the unknown support. The isolated-disk formula is 21 % low, so the closed cavity has to be solved. The order-0 mode (0.08 %) only shows that two solvers agree.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Lowest mode of azimuthal order 1 (HE111) | GHz | 6.797 | measured | 6.7829 | -0.21 | 0.8746 % | pass | 5.3914 | -20.68 |
| Lowest mode of azimuthal order 0 without axial electric field (TE011) | GHz | 6.685 | measured | 6.6901 | +0.08 | 0.3 % | reported | 5.0841 | -23.95 |
| Mode 1 of azimuthal order 1, by frequency | GHz |  |  | 6.7829 |  |  | reported |  |  |
| Mode 2 of azimuthal order 1, by frequency | GHz |  |  | 8.5312 |  |  | reported |  |  |
| Mode 3 of azimuthal order 1, by frequency | GHz |  |  | 9.2124 |  |  | reported |  |  |
| Mode 1 of azimuthal order 0, by frequency | GHz |  |  | 6.63 |  |  | reported |  |  |
| Mode 2 of azimuthal order 0, by frequency | GHz |  |  | 6.6901 |  |  | reported |  |  |
| Mode 3 of azimuthal order 0, by frequency | GHz |  |  | 10.395 |  |  | reported |  |  |
| Axial electric energy share, mode 1 of azimuthal order 0 | 1 |  |  | 0.86683 |  |  | reported |  |  |
| Axial electric energy share, mode 2 of azimuthal order 0 | 1 |  |  | 5.3236e-21 |  |  | reported |  |  |
| Axial electric energy share, mode 3 of azimuthal order 0 | 1 |  |  | 0.60505 |  |  | reported |  |  |
| Total over silicon electric energy, HE111 | 1 |  |  | 2.3766 |  |  | reported |  |  |
| Total over silicon electric energy, TE011 | 1 |  |  | 1.0404 |  |  | reported |  |  |
| Electric energy share of the silicon, TE011 | 1 | 0.9605 | paper's simulation | 0.96119 | +0.07 | 1 % | reported |  |  |
| Electric energy share of the silicon, HE111 | 1 | 0.4346 | paper's simulation | 0.42077 | -3.18 | 1 % | reported |  |  |
| Silicon core in a ceramic ring, TE011 | GHz |  |  | 4.3527 |  |  | reported |  |  |

Simple formula: Isolated dielectric disk, fits of the kind given by Mongia and Bhartia (1994) for the lowest hybrid and transverse electric modes; coefficients written from memory, not checked against the source; no cavity, no support.


Uncertainty of the reference: Lowest mode of azimuthal order 1 (HE111): 0.1 % in permittivity terms, from disk dimensions; Lowest mode of azimuthal order 0 without axial electric field (TE011): same; Electric energy share of the silicon, HE111: N/A.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| empty cavity, TE111 | GHz | 11.83473 | 11.83473 | +4.9e-7 | 0.01 % |
| empty cavity, TE011 | GHz | 17.84888 | 17.84888 | +3.2e-6 | 0.01 % |
| silicon layer across the whole cavity, lowest mode of order 1 (root of the layered TE11 equation) | GHz | 4.073923 | 4.073923 | +6.5e-7 | 0.01 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| HE111 | GHz | 6.780644, 6.782307, 6.78292 | +0.0090 | 1.4 | 6.783278 |
| TE011 | GHz | 6.690204, 6.690093, 6.690085 | -1.1e-4 | 3.9 | 6.690085 |

## What the result depends on
| Change | HE111, % | TE011, % |
|---|---|---|
| D_s = 3 | +0.11 | +0.04 |
| D_s = 8 | -0.76 | -0.24 |
| eps_q = 4.7 | -0.01 | -3.6e-3 |
| eps_Si = 11.64 | +0.02 | +0.04 |
| eps_Si = 11.66 | -0.02 | -0.04 |
| rod of 0.9 mm between disk and lid, permittivity as the support | -4.0e-3 | -8.0e-5 |

## Mode choice
Rule: `{"kind":"value","order":"lowest"}`. 5 of 5 choices are clear.

## Assumed
- Quartz permittivity 4.435 in all directions (sourced across the crystal axis only), support diameter 4.8 mm from a sketch; coupling holes, spring and upper rod left out; perfectly conducting walls.
- Rule for the limit, from the blind file: spread = (largest minus smallest HE111 frequency for support diameters 3, 4.8 and 8 mm)/(value at 4.8 mm). It replaces 2 %; above 2 % the target is context, not graded. Attempt 1, frozen with 2 %, found 6.790059, 6.782307 and 6.730744 GHz: spread 0.8746 %. That is the limit of attempt 2, set before the key was opened; nothing else changed.
- No measured value was remembered.
- The energy share of the silicon is one over Q with loss tangent 1 in the silicon and 0 elsewhere (first order, does not change the mode).

## To note
- This is attempt 2. Reason given: limit of the hybrid mode replaced by the spread over support diameters found in attempt 1 (0.8746 %), as the blind file prescribes; key not opened. The earlier attempts are kept beside it.
- Electric energy share of the silicon in the order-1 mode: 0.4208 against 0.4346 in the paper, 3.2 % low and outside the 1 % that was asked for (not graded). The order-0 share agrees to 0.07 %. Cause open; the paper's support diameter and permittivity are not stated.
- Silicon core in a ceramic ring, not graded, read from the key after `compare`: 4.353 GHz against 4.824 GHz in the table and about 4.98 GHz in the text of the paper, 10 % and 13 % low. The paper contradicts itself here; cause open.
- The engine's check that no mode was missed did not run for any solve at the 1 GHz search frequency. Repeated after `compare` with search frequencies 3, 5 and 7.5 GHz: the same six lowest modes of both orders to all digits kept (the check did not run there either).
- Field pictures of the three lowest modes of each order: `mode-fields.png` (element size factor 0.5; the ragged edge along the disk is the averaging of nodal values across the material boundary).
- Not attempted: Q (the blind file rules it out), coupling holes, quartz with different permittivity along its axis, the 3D solver.

## Gaps
- No paper-specific code.
- The gaps are in the batch report for the coordinator; `ENGINE-FEEDBACK.md` was not edited in this run.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: eigen: the check that no mode was missed did not run: the factorization at the search frequency was numerically unreliable. A mode may be absent from the list; compare with a coarser mesh or another search frequency
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 6 | 21.7 | 708 | 2026-12-26T14:38:46-08:00 |
| converge | 6 | 11.3 | 658 | 2026-12-26T14:38:51-08:00 |
| vary | 14 | 17.9 | 332 | 2026-12-26T14:39:09-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/krupka2006/setup.yaml run` with the inputs in `attempt-2/inputs`.
