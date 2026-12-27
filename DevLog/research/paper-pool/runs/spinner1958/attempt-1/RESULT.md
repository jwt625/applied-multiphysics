# Twelve steel bars from square to flat, first and second torsional resonance

S. Spinner, R. C. Valore Jr., Comparison of theoretical and empirical relations between the shear modulus and torsional resonance frequencies for bars of rectangular cross section, J. Res. Natl. Bur. Stand. 60(5), 459-464 (1958), doi 10.6028/jres.060.047

**23 of 23 graded targets are within the limit.** The simple formula is within it for 6 of 23. Frozen 2026-12-26T16:12:33-08:00; key opened 2026-12-26T16:23:23-08:00.

All 23 graded resonances agree within 0.19 %, with one shear modulus fitted to the square bar. The hand formula is within the limits for 6 of 23 and falls short by up to 3.3 % for the second resonance of the flattest bar, so the paper tests the 3D solver for flat bars, and mostly the inputs for bars near square.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| First torsional resonance, width/depth 1 (used for the fit) | Hz |  |  | 9797.2 |  |  | reported |  |  |
| Second torsional resonance, width/depth 1 | Hz | 19585 | measured | 19587 | +0.01 | 0.2 % | pass | 19594 | +0.05 |
| First torsional resonance, width/depth 1.237 | Hz | 9584 | measured | 9586.6 | +0.03 | 0.15 % | pass | 9587 | +0.03 |
| Second torsional resonance, width/depth 1.237 | Hz | 19160 | measured | 19163 | +0.02 | 0.2 % | pass | 19174 | +0.07 |
| First torsional resonance, width/depth 1.65 | Hz | 8725 | measured | 8726 | +0.01 | 0.15 % | pass | 8722.9 | -0.02 |
| Second torsional resonance, width/depth 1.65 | Hz | 17465 | measured | 17464 | -0.01 | 0.2 % | pass | 17446 | -0.11 |
| First torsional resonance, width/depth 1.98 | Hz | 7958 | measured | 7958 | +2.5e-4 | 0.15 % | pass | 7948.5 | -0.12 |
| Second torsional resonance, width/depth 1.98 | Hz | 15966 | measured | 15966 | -1.3e-3 | 0.2 % | pass | 15897 | -0.43 |
| First torsional resonance, width/depth 2.198 | Hz | 7477 | measured | 7478.4 | +0.02 | 0.15 % | pass | 7464.7 | -0.16 |
| Second torsional resonance, width/depth 2.198 | Hz | 15025 | measured | 15031 | +0.04 | 0.2 % | pass | 14929 | -0.64 |
| First torsional resonance, width/depth 2.473 | Hz | 6920 | measured | 6923.9 | +0.06 | 0.15 % | pass | 6905 | -0.22 |
| Second torsional resonance, width/depth 2.473 | Hz | 13939 | measured | 13949 | +0.07 | 0.2 % | pass | 13810 | -0.93 |
| First torsional resonance, width/depth 2.827 | Hz | 6294 | measured | 6295.2 | +0.02 | 0.15 % | pass | 6272 | -0.35 |
| Second torsional resonance, width/depth 2.827 | Hz | 12709 | measured | 12718 | +0.07 | 0.2 % | pass | 12544 | -1.30 |
| First torsional resonance, width/depth 3.298 | Hz | 5589.1 | measured | 5594.4 | +0.10 | 0.35 % | pass | 5567.9 | -0.38 |
| Second torsional resonance, width/depth 3.298 | Hz | 11333 | measured | 11337 | +0.03 | 0.4 % | pass | 11136 | -1.74 |
| First torsional resonance, width/depth 3.957 | Hz | 4822.2 | measured | 4821.2 | -0.02 | 0.35 % | pass | 4793 | -0.61 |
| Second torsional resonance, width/depth 3.957 | Hz | 9789 | measured | 9801.3 | +0.13 | 0.4 % | pass | 9586 | -2.07 |
| First torsional resonance, width/depth 4.938 | Hz | 3981.4 | measured | 3982.8 | +0.04 | 0.35 % | pass | 3955.1 | -0.66 |
| Second torsional resonance, width/depth 4.938 | Hz | 8115 | measured | 8122.5 | +0.09 | 0.4 % | pass | 7910.3 | -2.52 |
| First torsional resonance, width/depth 6.586 | Hz | 3069.3 | measured | 3070.5 | +0.04 | 0.35 % | pass | 3045.6 | -0.77 |
| Second torsional resonance, width/depth 6.586 | Hz | 6268 | measured | 6279.9 | +0.19 | 0.4 % | pass | 6091.3 | -2.82 |
| First torsional resonance, width/depth 9.908 | Hz | 2091.3 | measured | 2091.5 | +0.01 | 0.35 % | pass | 2073.2 | -0.87 |
| Second torsional resonance, width/depth 9.908 | Hz | 4289.1 | measured | 4287.2 | -0.04 | 0.4 % | pass | 4146.3 | -3.33 |

Simple formula: Saint-Venant torsion, f_n = n/(2L) sqrt(G/rho) sqrt(K/Ip) with the series for a rectangle (simple.py), and its own fit of G to the square bar; no warping inertia and no end effect.


Uncertainty of the reference: Second torsional resonance, width/depth 9.908: as above; First torsional resonance, width/depth 9.908: 1 part in 10000 (square) to 1 in 2000 (flattest); air against vacuum 1 in 6000.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| square bar, shear vibration of the section with free faces (Lame), two half waves per edge | Hz | 145627.7 | 145634.4 | +4.6e-3 | 0.01 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.3333333333333333 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| t1_1 | Hz | 9813.902, 9798.357, 9797.22 | -0.0116 % | 0.03 % | 3.5 | 9796.859 |
| t2_1 | Hz | 19635.59, 19590.62, 19587.4 | -0.0165 % | 0.03 % | 3.5 | 19586.39 |
| t1_1p237 | Hz | 9594.947, 9587.142, 9586.619 | -0.0055 % | 0.03 % | 3.6 | 9586.464 |
| t2_1p237 | Hz | 19187.2, 19164.81, 19163.34 | -0.0077 % | 0.03 % | 3.7 | 19162.91 |
| t1_1p65 | Hz | 8730.814, 8726.28, 8725.993 | -3.3e-3 % | 0.03 % | 3.7 | 8725.912 |
| t2_1p65 | Hz | 17476.96, 17464.86, 17464.11 | -4.3e-3 % | 0.03 % | 3.8 | 17463.89 |
| t1_1p98 | Hz | 7966.058, 7958.518, 7958.02 | -0.0063 % | 0.03 % | 3.7 | 7957.875 |
| t2_1p98 | Hz | 15985.92, 15967.02, 15965.79 | -0.0077 % | 0.03 % | 3.7 | 15965.44 |
| t1_2p198 | Hz | 7482.843, 7478.639, 7478.423 | -2.9e-3 % | 0.03 % | 4.1 | 7478.371 |
| t2_2p198 | Hz | 15042.89, 15031.97, 15031.4 | -3.8e-3 % | 0.03 % | 4 | 15031.26 |
| t1_2p473 | Hz | 6947.415, 6925.48, 6923.877 | -0.0231 % | 0.03 % | 3.5 | 6923.368 |
| t2_2p473 | Hz | 14008.34, 13953.36, 13949.36 | -0.0287 % | 0.03 % | 3.5 | 13948.1 |
| t1_2p827 | Hz | 6317.216, 6296.797, 6295.181 | -0.0257 % | 0.03 % | 3.4 | 6294.631 |
| t2_2p827 | Hz | 12770.3, 12721.39, 12717.57 | -0.0300 % | 0.03 % | 3.4 | 12716.28 |
| t1_3p298 | Hz | 5607.678, 5595.277, 5594.415 | -0.0154 % | 0.03 % | 3.6 | 5594.153 |
| t2_3p298 | Hz | 11368.59, 11338.59, 11336.52 | -0.0183 % | 0.03 % | 3.6 | 11335.89 |
| t1_3p957 | Hz | 4833.352, 4822.107, 4821.211 | -0.0186 % | 0.03 % | 3.4 | 4820.905 |
| t2_3p957 | Hz | 9829.017, 9803.28, 9801.263 | -0.0206 % | 0.03 % | 3.4 | 9800.584 |
| t1_4p938 | Hz | 3994.151, 3983.693, 3982.817 | -0.0220 % | 0.03 % | 3.3 | 3982.505 |
| t2_4p938 | Hz | 8147.902, 8124.414, 8122.477 | -0.0238 % | 0.03 % | 3.3 | 8121.794 |
| t1_6p586 | Hz | 3081.121, 3071.011, 3070.492 | -0.0169 % | 0.03 % | 4.1 | 3070.368 |
| t2_6p586 | Hz | 6304.647, 6281.192, 6279.936 | -0.0200 % | 0.03 % | 4 | 6279.626 |
| t1_9p908 | Hz | 2098.263, 2092.05, 2091.495 | -0.0265 % | 0.03 % | 3.2 | 2091.286 |
| t2_9p908 | Hz | 4301.861, 4288.389, 4287.207 | -0.0275 % | 0.03 % | 3.2 | 4286.768 |

## What the result depends on
| Change | t1_1, % | t2_1, % | t1_1p237, % | t2_1p237, % | t1_1p65, % | t2_1p65, % | t1_1p98, % | t2_1p98, % | t1_2p198, % | t2_2p198, % | t1_2p473, % | t2_2p473, % | t1_2p827, % | t2_2p827, % | t1_3p298, % | t2_3p298, % | t1_3p957, % | t2_3p957, % | t1_4p938, % | t2_4p938, % | t1_6p586, % | t2_6p586, % | t1_9p908, % | t2_9p908, % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Poisson ratio 0.27 with its own fit | -2.1e-5 | -6.9e-4 | -6.0e-4 | -3.2e-3 | -2.8e-3 | -0.01 | -4.5e-3 | -0.02 | -0.01 | -0.02 | -0.01 | -0.03 | -0.01 | -0.03 | -0.01 | -0.03 | -0.01 | -0.04 | -0.01 | -0.05 | -0.01 | -0.05 | -0.02 | -0.06 |
| Poisson ratio 0.29 with its own fit | +1.7e-5 | +2.4e-4 | +2.1e-4 | +1.1e-3 | +9.3e-4 | +3.9e-3 | +1.5e-3 | +0.01 | +1.8e-3 | +0.01 | +2.2e-3 | +0.01 | +2.6e-3 | +0.01 | +3.0e-3 | +0.01 | +3.5e-3 | +0.01 | +4.0e-3 | +0.02 | +4.6e-3 | +0.02 | +0.01 | +0.02 |

## Mode choice
Rule: `"per target, see the setup"`. Best score 0.989 to 1; 24 of 24 choices are clear.

## Assumed
- shear modulus 82.215 GPa from the first resonance of the square bar (9797 Hz), one value for all bars; Poisson ratio 0.285
- depth is 3.143 cm divided by the listed ratio; the rounding of the ratio and the 0.001 cm uncertainty enter flat bars directly, since their frequency goes nearly with the depth
- uniform isotropic steel, sharp edges, no air or supports
- no published value of this paper was remembered by the runner

## To note
- Mesh: t2_2p827 still changes by -0.0300 % in the last refinement (accepted: 0.03 %).
- No misses. The fit gave G = 82.215 GPa for Poisson ratio 0.285 (82.216 at 0.27, 82.215 at 0.29); Poisson ratio changes no resonance by more than 0.06 %.
- The mesh line above is t2_2p827, 0.03003 % against 0.03 %, seven times below its grading limit; not repeated.
- Depth was not varied. For flat bars the frequency goes nearly with the depth: 0.01 mm on the flattest bar (3.17 mm) is about 0.3 %, as much as the limit. The depths come from rounded ratios (4 digits), which is below 0.05 %.
- The solver did not run its check for missed modes on the larger meshes. The mode is chosen by its twisting shape (overlap 0.989 or more, no second candidate), and the same mode was found on all three meshes.
- The fit itself: CALIBRATION-RULE.md, calibration-frozen.txt (hashes, before the first solve), calibration.json.
- The bars are from the same laboratory as the earlier run steel-bars; its results were not opened. Its setup, which lists G = 82.21 GPa for one steel, was seen before the fit; the fit rule uses only the 9797 Hz of the blind file, so this did not enter.

## Gaps
- No paper-specific code.
- The command has no step for fitting inputs to calibration values; calibrate.ts does it with the solve function of the command.
- 3D eigenmodes need about 1.5 GB at 65000 to 72000 unknowns, which sets the finest mesh here.
- Not added to ENGINE-FEEDBACK.md: outside the files of this run.
- Engine note: mesh: hFactor 0.3333333333333333 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: tet10 Kuhn box (packages/physics common/mesh.ts boxMesh), nested levels by doubling the grid
- Engine note: eigen: the check that no mode was missed did not run: the model is too large for it. A mode may be absent from the list; compare with a coarser mesh or another search frequency
- Engine note: eigen: the reported residual 9.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.0e-10
- Engine note: eigen: the reported residual 9.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.4e-10
- Engine note: eigen: the reported residual 8.5e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.3e-10
- Engine note: eigen: the reported residual 8.2e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.7e-10
- Engine note: eigen: the reported residual 9.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.2e-10
- Engine note: eigen: the reported residual 8.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.5e-10
- Engine note: eigen: the reported residual 9.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 8.9e-10
- Engine note: eigen: the reported residual 9.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.8e-10
- Engine note: eigen: the reported residual 8.3e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 9.4e-10
- Engine note: eigen: the reported residual 7.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.5e-10
- Engine note: eigen: the reported residual 8.8e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.1e-10
- Engine note: eigen: the reported residual 6.5e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.1e-10
- Engine note: eigen: the reported residual 6.8e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.3e-10
- Engine note: eigen: the reported residual 8.3e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.7e-10
- Engine note: eigen: the reported residual 7.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.1e-9
- Engine note: eigen: the reported residual 4.8e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.0e-10
- Engine note: eigen: the reported residual 4.2e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.1e-10
- Engine note: eigen: the reported residual 9.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.8e-10
- Engine note: eigen: the reported residual 9.4e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.6e-10
- Engine note: eigen: the reported residual 8.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 7.1e-10
- Engine note: eigen: the reported residual 9.3e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.8e-10
- Engine note: eigen: the reported residual 9.7e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.4e-10
- Engine note: eigen: the reported residual 4.2e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.1e-10
- Engine note: eigen: the reported residual 5.2e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.5e-10
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: eigen: the reported residual 7.7e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.4e-10
- Engine note: eigen: the reported residual 8.3e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.6e-10
- Engine note: eigen: the reported residual 8.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.9e-10
- Engine note: eigen: the reported residual 7.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.6e-10
- Engine note: eigen: the reported residual 5.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 6.7e-10
- Engine note: eigen: the reported residual 9.3e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.8e-10
- Engine note: eigen: the reported residual 9.4e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.0e-10
- Engine note: eigen: the reported residual 9.3e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.8e-10
- Engine note: eigen: the reported residual 8.4e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.2e-10
- Engine note: eigen: the reported residual 9.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.0e-10
- Engine note: eigen: the reported residual 4.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.3e-10
- Engine note: eigen: the reported residual 5.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 8.8e-11
- Engine note: eigen: the reported residual 8.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.4e-10
- Engine note: eigen: the reported residual 8.8e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.4e-10
- Engine note: eigen: the reported residual 7.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 6.2e-10
- Engine note: eigen: the reported residual 9.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.7e-10
- Engine note: eigen: the reported residual 8.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.2e-10
- Engine note: eigen: the reported residual 9.5e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 2.2e-10
- Engine note: eigen: the reported residual 9.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.5e-10
- Engine note: eigen: the reported residual 7.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.5e-9
- Engine note: eigen: the reported residual 9.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.7e-10
- Engine note: eigen: the reported residual 1.0e+0 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.9e-10
- Engine note: eigen: the reported residual 6.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.5e-10
- Engine note: eigen: the reported residual 7.8e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 9.0e-11
- Engine note: eigen: the reported residual 8.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.4e-10
- Engine note: eigen: the reported residual 7.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 3.8e-10
- Engine note: eigen: the reported residual 8.4e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.5e-10
- Engine note: eigen: the reported residual 6.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 6.3e-10
- Engine note: eigen: the reported residual 8.1e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.3e-10
- Engine note: eigen: the reported residual 8.0e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 1.9e-10
- Engine note: eigen: the reported residual 5.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.6e-10
- Engine note: eigen: the reported residual 9.8e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.0e-10
- Engine note: eigen: the reported residual 4.4e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 4.1e-10
- Engine note: eigen: the reported residual 5.6e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 5.3e-10
- Engine note: eigen: the reported residual 6.9e-1 belongs to the 1 rigid-body mode(s) at 0 Hz, where a relative residual has no meaning; the largest residual of the other modes is 8.9e-11

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 24 | 383 | 1486 | 2026-12-26T16:19:02-08:00 |
| converge | 72 | 543.2 | 1486 | 2026-12-26T16:19:27-08:00 |
| vary | 72 | 380.2 | 656 | 2026-12-26T16:23:22-08:00 |

Engine @amp/physics 0.0.1, commit 415ce3b, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/spinner1958/setup.yaml run` with the inputs in `attempt-1/inputs`.
