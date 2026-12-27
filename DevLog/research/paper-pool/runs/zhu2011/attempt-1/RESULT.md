# Silicon fin between metal walls, loss of the slot mode

S. Zhu, T. Y. Liow, G. Q. Lo, D. L. Kwong, Silicon-based horizontal nanoplasmonic slot waveguides for on-chip integration, Opt. Express 19(9), 8888-8902 (2011), doi 10.1364/oe.19.008888

**8 of 9 graded targets are within the limit.** The simple formula is within it for 7 of 9. Frozen 2026-12-26T14:44:40-08:00; key opened 2026-12-26T14:58:25-08:00.

This is the blind result and it stands: 8 of 9 graded losses are within 15 %; the 52 nm core with 7 nm oxide misses at +19.1 %. **Two passes are narrow** (+14.2 % and +14.7 %). With oxide every loss is too high; with hafnia all four cases are within 4 %. The run was partly blind: the runner remembered from the abstract the copper range and that aluminium loses about 2.6 times more, and wrote this into the setup before the first solve.

**Order of steps.** The key was opened by mistake before the mesh check and the changes of input were done: the mesh check had stopped with an engine error and the next steps were started without looking. No result changed after that. Mesh check and changes of input are in attempt 2, which is not blind.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Loss, aluminium, 12 nm oxide, 134 nm core | dB/um | 0.95 | measured | 1.0215 | +7.53 | 15 % | pass | 0.8144 | -14.27 |
| Mode index, aluminium, 12 nm oxide, 134 nm core | 1 |  |  | 2.523 |  |  | reported |  |  |
| Loss, aluminium, 12 nm oxide, 80 nm core | dB/um | 1.29 | measured | 1.347 | +4.42 | 15 % | pass | 1.1481 | -11.00 |
| Mode index, aluminium, 12 nm oxide, 80 nm core | 1 |  |  | 2.3778 |  |  | reported |  |  |
| Loss, aluminium, 12 nm oxide, 50 nm core | dB/um | 1.42 | measured | 1.6212 | +14.17 | 15 % | pass | 1.4283 | +0.58 |
| Mode index, aluminium, 12 nm oxide, 50 nm core | 1 |  |  | 2.2599 |  |  | reported |  |  |
| Loss, aluminium, 12 nm oxide, 21 nm core | dB/um | 1.72 | measured | 2.0302 | +18.03 | 15 % | reported | 1.8317 | +6.50 |
| Mode index, aluminium, 12 nm oxide, 21 nm core | 1 |  |  | 2.0963 |  |  | reported |  |  |
| Loss, aluminium, 7 nm oxide, 136 nm core | dB/um | 1.04 | measured | 1.1931 | +14.72 | 15 % | pass | 0.98184 | -5.59 |
| Mode index, aluminium, 7 nm oxide, 136 nm core | 1 |  |  | 2.795 |  |  | reported |  |  |
| Loss, aluminium, 7 nm oxide, 82 nm core | dB/um | 1.53 | measured | 1.6105 | +5.26 | 15 % | pass | 1.4017 | -8.38 |
| Mode index, aluminium, 7 nm oxide, 82 nm core | 1 |  |  | 2.7166 |  |  | reported |  |  |
| Loss, aluminium, 7 nm oxide, 52 nm core | dB/um | 1.68 | measured | 2.0011 | +19.11 | 15 % | miss | 1.7966 | +6.94 |
| Mode index, aluminium, 7 nm oxide, 52 nm core | 1 |  |  | 2.6427 |  |  | reported |  |  |
| Loss, aluminium, 7 nm oxide, 23 nm core | dB/um | 1.9 | measured | 2.6369 | +38.79 | 15 % | reported | 2.4309 | +27.94 |
| Mode index, aluminium, 7 nm oxide, 23 nm core | 1 |  |  | 2.5233 |  |  | reported |  |  |
| Loss, aluminium, 7 nm hafnia, 139 nm core | dB/um | 1.37 | measured | 1.3533 | -1.22 | 15 % | pass | 1.1433 | -16.55 |
| Mode index, aluminium, 7 nm hafnia, 139 nm core | 1 |  |  | 3.0864 |  |  | reported |  |  |
| Loss, aluminium, 7 nm hafnia, 85 nm core | dB/um | 1.9 | measured | 1.8272 | -3.83 | 15 % | pass | 1.6143 | -15.04 |
| Mode index, aluminium, 7 nm hafnia, 85 nm core | 1 |  |  | 3.1117 |  |  | reported |  |  |
| Loss, aluminium, 7 nm hafnia, 55 nm core | dB/um | 2.23 | measured | 2.3059 | +3.40 | 15 % | pass | 2.0931 | -6.14 |
| Mode index, aluminium, 7 nm hafnia, 55 nm core | 1 |  |  | 3.1339 |  |  | reported |  |  |
| Loss, aluminium, 7 nm hafnia, 26 nm core | dB/um | 3.11 | measured | 3.1452 | +1.13 | 15 % | reported | 2.9341 | -5.66 |
| Mode index, aluminium, 7 nm hafnia, 26 nm core | 1 |  |  | 3.1661 |  |  | reported |  |  |
| Loss, copper, 12 nm oxide, 134 nm core | dB/um | 0.37 | measured | 0.70503 | +90.55 | 15 % | reported | 0.56906 | +53.80 |
| Mode index, copper, 12 nm oxide, 134 nm core | 1 |  |  | 2.6636 |  |  | reported |  |  |
| Loss, copper, 12 nm oxide, 80 nm core | dB/um | 0.48 | measured | 0.91141 | +89.88 | 15 % | reported | 0.77594 | +61.66 |
| Mode index, copper, 12 nm oxide, 80 nm core | 1 |  |  | 2.5613 |  |  | reported |  |  |
| Loss, copper, 12 nm oxide, 50 nm core | dB/um | 0.57 | measured | 1.0798 | +89.44 | 15 % | reported | 0.94444 | +65.69 |
| Mode index, copper, 12 nm oxide, 50 nm core | 1 |  |  | 2.4788 |  |  | reported |  |  |
| Loss, copper, 12 nm oxide, 21 nm core | dB/um | 0.63 | measured | 1.3167 | +109.01 | 15 % | reported | 1.1769 | +86.80 |
| Mode index, copper, 12 nm oxide, 21 nm core | 1 |  |  | 2.3663 |  |  | reported |  |  |

Simple formula: Infinitely high slot metal / insulator / silicon / insulator / metal, exact dispersion equation (index and loss, field across the layers).


Uncertainty of the reference: Loss, aluminium, 12 nm oxide, 21 nm core: 0.01, 0.02, 0.05, 0.07; Loss, aluminium, 7 nm oxide, 23 nm core: 0.03, 0.03, 0.04, 0.08; Loss, aluminium, 7 nm hafnia, 26 nm core: 0.04, 0.05, 0.02, 0.06; Loss, copper, 12 nm oxide, 21 nm core: 0.02, 0.02, 0.03, 0.01.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| loss of a very high slot, 12 nm oxide | dB/um | 1.428296 | 1.428296 | -1.2e-6 | 0.1 % |
| index of a very high slot, 12 nm oxide | 1 | 2.607605 | 2.607605 | -2.3e-6 | 0.01 % |
| loss of a very high slot, 7 nm hafnia | dB/um | 2.093064 | 2.093065 | +3.9e-5 | 0.1 % |

## Mesh
Not run.

## What the result depends on
Not run.

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 32 of 32 choices are clear.

## Assumed
- Rectangular core with the width at mid-height; top insulator 10 nm for the 12 nm oxide samples and 7 nm for the others; permittivities as listed in the blind file; silicon from the library; buried oxide 1.44.
- Mode: highest index with a TE share of at least 0.5 on the half with a mirror plane at the middle of the fin; the other symmetry is solved as a change.
- The narrowest core of each series and the copper samples are reported, not graded (blind file).
- The simulation of the authors (50 nm core) is compared by hand from the key: index and loss within 5 %, not graded.
- Remembered from the abstract before the first solve, not used: copper guides with 12 nm oxide lose about 0.37 to 0.63 dB/um for cores of 134 to 21 nm, about 2.6 times less than aluminium. This run is therefore only partly blind for the copper series and for the size of the aluminium loss.

## To note
- Step 'converge' was not run.
- Step 'vary' was not run.
- The engine source changed between freeze and the last solve.
- The miss: cause open. For both oxide series the excess is largest in the narrow cores, up to +39 % for the 23 nm core; the widths of these samples are derived, not imaged (blind file).
- Copper, not graded: simulated losses are 1.9 to 2.1 times the measured ones, with the permittivity the paper lists. The constants of the deposited copper are not known.
- Against the authors' own simulation (50 nm core, 12 nm oxide; compared by hand, 5 %, not graded): aluminium index 2.260 against 2.24 (+0.9 %), loss 1.621 against 1.53 dB/um (+6.0 %, outside); copper index 2.479 against 2.46 (+0.8 %), loss 1.080 against 0.99 dB/um (+9.1 %, outside).
- The infinitely high slot, a formula, is within the limit for 7 of 9; it misses two hafnia cases.
- The engine source changed at 14:48 local time (another session, `prepare.ts` and the axisymmetric solver) between freeze and the first solve of this run.

## Gaps
- No paper-specific code.
- The mesh check stopped at the 139 nm hafnia case on the coarsest mesh: `vector-dense: QR iteration did not converge` (`packages/core/src/la/vector-dense.mjs:112`). The same case solves with 4 modes instead of 5, and with 5 on the next mesh.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: materials.Si (materials/silicon): library values at T = 293 K (material temperature)
- Engine note: em-modes loss: complex permittivity eps = (n - j kappa)^2 for Metal (n 1.535074311068572, kappa 15.308705142516223: eps = -232 - j 46.99999999999999); n_g is the real part of the complex group index with eps_g = eps (no material dispersion)
- Engine note: em-modes loss: complex permittivity eps = (n - j kappa)^2 for Metal (n 0.468862315703384, kappa 10.45082924322691: eps = -109 - j 9.800000000000026); n_g is the real part of the complex group index with eps_g = eps (no material dispersion)

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 16 | 191.3 | 1036 | 2026-12-26T14:58:13-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/zhu2011/setup.yaml run` with the inputs in `attempt-1/inputs`.
