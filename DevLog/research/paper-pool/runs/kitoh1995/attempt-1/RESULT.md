# Silica S-bends with offset junctions, excess loss against offset and radius

T. Kitoh, N. Takato, M. Yasu, M. Kawachi, J. Lightwave Technol. 13(4), 555-562 (1995), doi 10.1109/50.372465

**7 of 8 graded targets are within the limit.** The simple formula is within it for 8 of 8. Frozen 2026-12-26T15:24:24-08:00; key opened 2026-12-26T15:50:31-08:00.

Radiation and three junction overlaps reproduce the measured loss against the junction offset within the limits at 40 mm, and within 11 % at 15 mm (reported only). The one miss is the TE loss at 30 mm: the paper measures less for TE than for TM, the model gives the same for both. The Gaussian estimate also passes every graded target, so the graded part checks inputs more than the solver; at 10 and 15 mm, where the mode shape and radiation count, the estimate is 40 % to nearly 100 % low and the model stays within 34 %.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Excess loss per S-bend, 40 mm, offset 0 um, TM | dB | 0.05 | measured | 0.049538 | -0.92 | 0.03 dB | pass | 0.036966 | -26.07 |
| Excess loss per S-bend, 40 mm, offset 0.2 um, TM | dB | 0.015 | measured | 0.0096531 | -35.65 | 0.03 dB | pass | 0.00010024 | -99.33 |
| Excess loss per S-bend, 40 mm, offset 0.4 um, TM | dB | 0.04 | measured | 0.037693 | -5.77 | 0.03 dB | pass | 0.029667 | -25.83 |
| Excess loss per S-bend, 40 mm, offset 0.6 um, TM | dB | 0.135 | measured | 0.13311 | -1.40 | 15 % | pass | 0.12567 | -6.91 |
| Excess loss per S-bend, 40 mm, offset 0.8 um, TM | dB | 0.295 | measured | 0.29517 | +0.06 | 15 % | pass | 0.2881 | -2.34 |
| Excess loss per S-bend, 40 mm, offset 1.0 um, TM | dB | 0.51 | measured | 0.52299 | +2.55 | 15 % | pass | 0.51696 | +1.36 |
| Excess loss per S-bend, 30 mm, no offset, TM | dB | 0.08 | measured | 0.089654 | +12.07 | 30 % | pass | 0.065717 | -17.85 |
| Excess loss per S-bend, 30 mm, no offset, TE | dB | 0.06 | measured | 0.089432 | +49.05 | 30 % | miss | 0.065717 | +9.53 |
| Excess loss per S-bend, 10 mm, no offset, TM | dB | 1.33 | measured | 1.7816 | +33.95 | 30 % | reported | 0.59145 | -55.53 |
| Excess loss per S-bend, 15 mm, no offset, TM | dB | 0.44 | measured | 0.48081 | +9.28 | 30 % | reported | 0.26287 | -40.26 |
| Excess loss per S-bend, 20 mm, no offset, TM | dB | 0.22 | measured | 0.21996 | -0.02 | 30 % | reported | 0.14786 | -32.79 |
| Excess loss per S-bend, 15 mm, offset 0 um, TM (second table) | dB | 0.435 | measured | 0.48081 | +10.53 | 15 % | reported | 0.26287 | -39.57 |
| Excess loss per S-bend, 15 mm, offset 0.2 um, TM | dB | 0.285 | measured | 0.3124 | +9.61 | 15 % | reported | 0.1092 | -61.68 |
| Excess loss per S-bend, 15 mm, offset 0.4 um, TM | dB | 0.195 | measured | 0.21069 | +8.05 | 15 % | reported | 0.021963 | -88.74 |
| Excess loss per S-bend, 15 mm, offset 0.6 um, TM | dB | 0.178 | measured | 0.1749 | -1.74 | 15 % | reported | 0.0011596 | -99.35 |
| Excess loss per S-bend, 15 mm, offset 0.8 um, TM | dB | 0.22 | measured | 0.20404 | -7.25 | 15 % | reported | 0.046788 | -78.73 |
| Excess loss per S-bend, 15 mm, offset 1.0 um, TM | dB | 0.32 | measured | 0.29699 | -7.19 | 15 % | reported | 0.15885 | -50.36 |
| Radiation loss of both arcs, 10 mm, TM | dB |  |  | 0.51889 |  |  | reported |  |  |
| Outward shift of the mode centre, 10 mm, TM | um |  |  | 1.4136 |  |  | reported |  |  |
| Offset with the least junction loss, 10 mm, TM | um |  |  | 0.96864 |  |  | reported |  |  |
| Share of the electric energy in the core, 10 mm, TM | 1 |  |  | 0.65601 |  |  | reported |  |  |
| Radiation loss of both arcs, 15 mm, TM | dB |  |  | 0.050665 |  |  | reported |  |  |
| Outward shift of the mode centre, 15 mm, TM | um |  |  | 0.75308 |  |  | reported |  |  |
| Offset with the least junction loss, 15 mm, TM | um |  |  | 0.60999 |  |  | reported |  |  |
| Share of the electric energy in the core, 15 mm, TM | 1 |  |  | 0.71803 |  |  | reported |  |  |
| Radiation loss of both arcs, 20 mm, TM | dB |  |  | 0.0047193 |  |  | reported |  |  |
| Outward shift of the mode centre, 20 mm, TM | um |  |  | 0.52125 |  |  | reported |  |  |
| Offset with the least junction loss, 20 mm, TM | um |  |  | 0.4445 |  |  | reported |  |  |
| Share of the electric energy in the core, 20 mm, TM | 1 |  |  | 0.73121 |  |  | reported |  |  |
| Radiation loss of both arcs, 30 mm, TM | dB |  |  | 0.000039296 |  |  | reported |  |  |
| Outward shift of the mode centre, 30 mm, TM | um |  |  | 0.33317 |  |  | reported |  |  |
| Offset with the least junction loss, 30 mm, TM | um |  |  | 0.29113 |  |  | reported |  |  |
| Share of the electric energy in the core, 30 mm, TM | 1 |  |  | 0.73738 |  |  | reported |  |  |
| Radiation loss of both arcs, 40 mm, TM | dB |  |  | 3.1502e-7 |  |  | reported |  |  |
| Outward shift of the mode centre, 40 mm, TM | um |  |  | 0.24704 |  |  | reported |  |  |
| Offset with the least junction loss, 40 mm, TM | um |  |  | 0.21733 |  |  | reported |  |  |
| Share of the electric energy in the core, 40 mm, TM | 1 |  |  | 0.73919 |  |  | reported |  |  |
| Radiation loss of both arcs, 30 mm, TE | dB |  |  | 0.000024624 |  |  | reported |  |  |
| Outward shift of the mode centre, 30 mm, TE | um |  |  | 0.3332 |  |  | reported |  |  |
| Offset with the least junction loss, 30 mm, TE | um |  |  | 0.29113 |  |  | reported |  |  |
| Share of the electric energy in the core, 30 mm, TE | 1 |  |  | 0.73741 |  |  | reported |  |  |

Simple formula: Gaussian mode of the size given by the Marcuse formula, moved outward by k^2 n^2 w^4/(4R); junction losses only, no radiation.


Uncertainty of the reference: Excess loss per S-bend, 15 mm, offset 1.0 um, TM: 0.01 dB (figure_read); Excess loss per S-bend, 20 mm, no offset, TM: 0.02 dB (figure_read).

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| gauss_TM_40 | 1 | 1 | 1.077133 | +7.7133 | 10 % |
| wall_overlap | dB | 0.6284125 | 0.6281167 | -0.0471 | 0.1 % |
| radiation loss of a bent slab, radius 10 mm | dB/m | 5.163723 | 5.16312 | -0.0117 | 2 % |
| index of the bent slab | 1 | 1.447509 | 1.447509 | +1.5e-6 | 1e-7 |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| loss_TM_40_0 | dB | 0.05063719, 0.04974314, 0.04953766 | -0.4131 % | 1 % | 2.1 | 0.04947634 |
| loss_TM_40_400 | dB | 0.03998146, 0.03786678, 0.03769289 | -0.4592 % | 1 % | 3.6 | 0.03767731 |
| loss_TM_40_1000 | dB | 0.5254891, 0.5229524, 0.5229905 | +0.0073 % | 1 % |  |  |
| loss_TM_30_0 | dB | 0.09114233, 0.08996852, 0.08965408 | -0.3495 % | 1 % | 1.9 | 0.08953904 |
| loss_TE_30_0 | dB | 0.09079769, 0.08973728, 0.08943202 | -0.3402 % | 1 % | 1.8 | 0.08930863 |
| loss_TM_15_0 | dB | 205.9878, 0.4822268, 0.4808135 | -0.2931 % | 1 % | 17 | 0.4808134 |
| loss_TM_10_0 | dB | 109.1275, 1.791179, 1.781555 | -0.5373 % | 1 % | 13 | 1.781555 |

## What the result depends on
| Change | loss_TM_40_0, % | loss_TM_40_400, % | loss_TM_40_1000, % | loss_TM_30_0, % | loss_TE_30_0, % | loss_TM_15_0, % | loss_TM_10_0, % |
|---|---|---|---|---|---|---|---|
| delta = 0.0028 | +27.82 | -13.96 | -12.25 | +29.68 | +29.34 | +58.14 | +56.34 |
| delta = 0.0032 | -19.07 | +18.86 | +11.55 | -19.61 | -19.57 | -29.63 | -34.98 |
| core 7.7 um | +4.08 | +7.27 | +1.49 | +4.75 | +4.66 | +16.08 | +17.87 |
| core 8.3 um | -1.66 | -7.77 | -2.24 | -2.06 | -2.06 | -9.52 | -13.29 |
| lateral shift of the S-bend 50 um | -1.9e-4 | -2.4e-4 | -1.8e-5 | -0.01 | -0.01 | -3.08 | -8.55 |
| 30 um of cladding above and below | -0.04 | -0.14 | -0.02 | -0.08 | +0.02 | -0.48 | -0.54 |
| absorbing layer 20 um farther out | +0.17 | -0.05 | -0.03 | +0.13 | +0.12 | +0.04 | -0.41 |
| absorbing layer twice as strong | +2.2e-7 | +3.2e-7 | +2.9e-8 | -2.9e-5 | +2.1e-5 | +0.01 | -0.05 |

## Assumed
- Remembered before the first solve: no loss value of this paper; only that an offset lowers the loss.
- Core index 1.003 times the cladding index; fused silica at 1.55 um, 1.4444.
- Mirror plane at mid-height of the core, 20 um of cladding above and below; the silicon wafer and the air above are left out.
- Mode: largest share of the electric energy in the core, separately for each polarisation, which the mirror plane separates.
- Loss per S-bend: radiation over both arcs plus three junctions (offset, twice the offset, offset), powers added without phase. Overlap of the transverse electric fields within 20 um of the axis.

## To note
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- Miss at 30 mm, TE: cause open. The model has no difference between TE and TM (0.2 %). An index difference of 0.32 % instead of 0.30 % lowers the loss by 20 % for both, which would still leave TE above and bring TM below the measurement. The paper's films may have different indices for TE and TM through stress; no stress is given and none was modelled. The measured difference is 0.02 dB, the size of the reading uncertainty stated for the same figure.
- The 0.2 um point (36 % low, 0.005 dB) passes only through the absolute limit of 0.03 dB.
- At element size 2 the fundamental mode was not among the 8 modes found at 10 and 15 mm, hence the values of 100 dB and more. Sizes 1 and 0.5 have a core share of 0.66 to 0.74 and agree within 0.6 %.
- The test `gauss_TM_40` solved the straight guide of the real case before the freeze, as the blind file asks. Its result (1.08) was not used.
- Not attempted: phase between the junctions, silicon wafer and air above the films, film stress.

## Gaps
- Paper-specific code `hook.ts` (edit, extract loss_TM_40_0, extract loss_TM_40_200, extract loss_TM_40_400, extract loss_TM_40_600, extract loss_TM_40_800, extract loss_TM_40_1000, extract radiation_TM_40, extract centre_TM_40, extract best_TM_40, extract core_TM_40, extract loss_TM_30_0, extract radiation_TM_30, extract centre_TM_30, extract best_TM_30, extract core_TM_30, extract loss_TE_30_0, extract radiation_TE_30, extract centre_TE_30, extract best_TE_30, extract core_TE_30, extract loss_TM_10_0, extract radiation_TM_10, extract centre_TM_10, extract best_TM_10, extract core_TM_10, extract loss_TM_15_0, extract loss_TM_15_00, extract loss_TM_15_200, extract loss_TM_15_400, extract loss_TM_15_600, extract loss_TM_15_800, extract loss_TM_15_1000, extract radiation_TM_15, extract centre_TM_15, extract best_TM_15, extract core_TM_15, extract loss_TM_20_0, extract radiation_TM_20, extract centre_TM_20, extract best_TM_20, extract core_TM_20): the overlap of the modes of two solves at a lateral shift (junction loss) is not available, and the solution keeps only the real part of a complex mode field
- Missing: overlap of the modes of two solves at a lateral shift; the solution keeps only the real part of a complex mode field (`packages/physics/src/modes/index.ts`, function solveModes, fields Ex to Hz).
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: em-modes bend: metric model, radius 0.04 m, centre of curvature at x = -0.04 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes pml: dom:p_out x 0.00007 -> 0.00008999999999999999 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: mode(s) 0 (n_eff 1.447004, PML fraction 0.994), 1 (n_eff 1.446962, PML fraction 0.944), 2 (n_eff 1.446597, PML fraction 0.942), 3 (n_eff 1.446403, PML fraction 0.824), 4 (n_eff 1.446322, PML fraction 0.939), 6 (n_eff 1.446071, PML fraction 0.846), 7 (n_eff 1.445918, PML fraction 0.708) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.03 m, centre of curvature at x = -0.03 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472005955353964); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447201, PML fraction 0.858), 1 (n_eff 1.446871, PML fraction 0.905), 2 (n_eff 1.446854, PML fraction 0.870), 3 (n_eff 1.446659, PML fraction 0.746), 4 (n_eff 1.446388, PML fraction 0.782), 5 (n_eff 1.446264, PML fraction 0.651), 6 (n_eff 1.446257, PML fraction 0.730) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4471160467470594); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447116, PML fraction 0.864), 1 (n_eff 1.447084, PML fraction 0.894), 2 (n_eff 1.446627, PML fraction 0.779), 3 (n_eff 1.446554, PML fraction 0.760), 4 (n_eff 1.446444, PML fraction 0.802), 6 (n_eff 1.446205, PML fraction 0.664), 7 (n_eff 1.446123, PML fraction 0.675) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.01 m, centre of curvature at x = -0.01 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.44739506790682); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes bend: metric model, radius 0.015 m, centre of curvature at x = -0.015 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447510226318047); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447510, PML fraction 0.505), 1 (n_eff 1.447213, PML fraction 0.525), 2 (n_eff 1.447107, PML fraction 0.524), 3 (n_eff 1.446958, PML fraction 0.564) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.02 m, centre of curvature at x = -0.02 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472939307951675); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447294, PML fraction 0.715), 1 (n_eff 1.447126, PML fraction 0.637), 2 (n_eff 1.446986, PML fraction 0.566), 3 (n_eff 1.446956, PML fraction 0.701), 4 (n_eff 1.446685, PML fraction 0.608), 5 (n_eff 1.446650, PML fraction 0.574) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4471088458976773); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447109, PML fraction 0.997), 1 (n_eff 1.446965, PML fraction 0.924), 2 (n_eff 1.446657, PML fraction 0.960), 3 (n_eff 1.446544, PML fraction 0.926), 4 (n_eff 1.446385, PML fraction 0.656), 6 (n_eff 1.446056, PML fraction 0.670), 7 (n_eff 1.445959, PML fraction 0.706) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474475441263948); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447448, PML fraction 0.943), 1 (n_eff 1.447151, PML fraction 0.687), 2 (n_eff 1.446815, PML fraction 0.689), 3 (n_eff 1.446705, PML fraction 0.743), 4 (n_eff 1.446563, PML fraction 0.502), 5 (n_eff 1.446269, PML fraction 0.791) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4470713603109244); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447071, PML fraction 0.741), 1 (n_eff 1.447001, PML fraction 0.685), 2 (n_eff 1.446960, PML fraction 0.934), 3 (n_eff 1.446485, PML fraction 0.533), 4 (n_eff 1.446441, PML fraction 0.508), 5 (n_eff 1.446363, PML fraction 0.707), 6 (n_eff 1.446295, PML fraction 0.718) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447417650038209); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 4 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474104741968996); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4470192926270498); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447019, PML fraction 0.994), 1 (n_eff 1.446977, PML fraction 0.943), 2 (n_eff 1.446613, PML fraction 0.946), 3 (n_eff 1.446439, PML fraction 0.797), 4 (n_eff 1.446390, PML fraction 0.934), 6 (n_eff 1.446119, PML fraction 0.827), 7 (n_eff 1.445957, PML fraction 0.687) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447253014162079); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447253, PML fraction 0.833), 1 (n_eff 1.446919, PML fraction 0.878), 2 (n_eff 1.446908, PML fraction 0.849), 3 (n_eff 1.446708, PML fraction 0.715), 4 (n_eff 1.446430, PML fraction 0.704), 5 (n_eff 1.446302, PML fraction 0.597), 6 (n_eff 1.446275, PML fraction 0.698) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4471604191961596); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447160, PML fraction 0.850), 1 (n_eff 1.447147, PML fraction 0.858), 2 (n_eff 1.446683, PML fraction 0.735), 3 (n_eff 1.446584, PML fraction 0.713), 4 (n_eff 1.446567, PML fraction 0.805), 5 (n_eff 1.446389, PML fraction 0.758), 6 (n_eff 1.446263, PML fraction 0.612) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 4 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474503157568899); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472739080766923); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 1 (n_eff 1.447149, PML fraction 0.526), 3 (n_eff 1.446971, PML fraction 0.511) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.446844822576 (max 1.4470192926270482); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447019, PML fraction 0.994), 1 (n_eff 1.446977, PML fraction 0.943), 2 (n_eff 1.446613, PML fraction 0.946), 3 (n_eff 1.446439, PML fraction 0.797), 4 (n_eff 1.446390, PML fraction 0.934), 5 (n_eff 1.446119, PML fraction 0.827), 7 (n_eff 1.445957, PML fraction 0.687) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.446844822576 (max 1.4472530141619968); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.446844822576 (max 1.4471604191961798); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.446844822576 (max 1.447105201111181); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.446844822576 (max 1.4470835163890996); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 1 (n_eff 1.446971, PML fraction 0.511) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 1.447019, PML fraction 0.994), 1 (n_eff 1.446977, PML fraction 0.943), 2 (n_eff 1.446613, PML fraction 0.946), 4 (n_eff 1.446439, PML fraction 0.797), 5 (n_eff 1.446390, PML fraction 0.934), 6 (n_eff 1.446119, PML fraction 0.827), 7 (n_eff 1.445957, PML fraction 0.687) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.447191482944 (max 1.4475368178055712); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447537, PML fraction 0.963), 1 (n_eff 1.447253, PML fraction 0.833), 2 (n_eff 1.446919, PML fraction 0.878), 3 (n_eff 1.446908, PML fraction 0.849), 4 (n_eff 1.446708, PML fraction 0.715), 6 (n_eff 1.446430, PML fraction 0.704), 7 (n_eff 1.446302, PML fraction 0.597) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 1.447168, PML fraction 0.931), 1 (n_eff 1.447160, PML fraction 0.850), 2 (n_eff 1.447147, PML fraction 0.858), 3 (n_eff 1.446683, PML fraction 0.735), 4 (n_eff 1.446584, PML fraction 0.713), 5 (n_eff 1.446567, PML fraction 0.805), 7 (n_eff 1.446389, PML fraction 0.758) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.447191482944 (max 1.447450316013232); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.447191482944 (max 1.4475619920915044); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 2 (n_eff 1.447149, PML fraction 0.526), 4 (n_eff 1.446971, PML fraction 0.511) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 1.447015, PML fraction 0.995), 1 (n_eff 1.446923, PML fraction 0.951), 2 (n_eff 1.446834, PML fraction 0.923), 3 (n_eff 1.446541, PML fraction 0.913), 4 (n_eff 1.446385, PML fraction 0.921), 5 (n_eff 1.446314, PML fraction 0.737), 7 (n_eff 1.446042, PML fraction 0.766) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472273718122333); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447227, PML fraction 0.937), 1 (n_eff 1.447069, PML fraction 0.776), 2 (n_eff 1.446812, PML fraction 0.778), 3 (n_eff 1.446627, PML fraction 0.780), 4 (n_eff 1.446495, PML fraction 0.607), 5 (n_eff 1.446254, PML fraction 0.643), 7 (n_eff 1.446079, PML fraction 0.621) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4470234096979964); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447023, PML fraction 0.819), 1 (n_eff 1.446958, PML fraction 0.843), 2 (n_eff 1.446925, PML fraction 0.781), 3 (n_eff 1.446745, PML fraction 0.907), 4 (n_eff 1.446499, PML fraction 0.693), 5 (n_eff 1.446359, PML fraction 0.609), 6 (n_eff 1.446321, PML fraction 0.621) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 4 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447435277182983); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472653060227367); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4470237636913026); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447024, PML fraction 0.995), 1 (n_eff 1.446983, PML fraction 0.954), 2 (n_eff 1.446763, PML fraction 0.908), 3 (n_eff 1.446580, PML fraction 0.939), 4 (n_eff 1.446451, PML fraction 0.921), 5 (n_eff 1.446370, PML fraction 0.914), 7 (n_eff 1.446277, PML fraction 0.723) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447276309573073); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447276, PML fraction 0.932), 1 (n_eff 1.447208, PML fraction 0.929), 2 (n_eff 1.447019, PML fraction 0.755), 3 (n_eff 1.446738, PML fraction 0.774), 4 (n_eff 1.446598, PML fraction 0.757), 5 (n_eff 1.446490, PML fraction 0.599), 7 (n_eff 1.446182, PML fraction 0.583) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474984032835576); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447498, PML fraction 0.941), 1 (n_eff 1.446957, PML fraction 0.780), 2 (n_eff 1.446890, PML fraction 0.770), 3 (n_eff 1.446746, PML fraction 0.891), 4 (n_eff 1.446459, PML fraction 0.634), 6 (n_eff 1.446325, PML fraction 0.763), 7 (n_eff 1.446319, PML fraction 0.605) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472790528410153); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 4 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474496109449768); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 3 (n_eff 1.447074, PML fraction 0.510) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447189557669884); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447190, PML fraction 0.995), 1 (n_eff 1.446994, PML fraction 0.950), 2 (n_eff 1.446790, PML fraction 0.928), 3 (n_eff 1.446654, PML fraction 0.965), 4 (n_eff 1.446539, PML fraction 0.884), 5 (n_eff 1.446449, PML fraction 0.928), 6 (n_eff 1.446304, PML fraction 0.744) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4470575263547196); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447058, PML fraction 0.769), 1 (n_eff 1.446921, PML fraction 0.874), 2 (n_eff 1.446848, PML fraction 0.754), 3 (n_eff 1.446742, PML fraction 0.819), 4 (n_eff 1.446535, PML fraction 0.775), 5 (n_eff 1.446479, PML fraction 0.603), 6 (n_eff 1.446323, PML fraction 0.594) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4470834822562841); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447083, PML fraction 0.862), 1 (n_eff 1.447009, PML fraction 0.848), 2 (n_eff 1.446952, PML fraction 0.784), 3 (n_eff 1.446743, PML fraction 0.796), 4 (n_eff 1.446506, PML fraction 0.681), 5 (n_eff 1.446469, PML fraction 0.713), 6 (n_eff 1.446424, PML fraction 0.634) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4471649409407155); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 4 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4473023918745314); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 2 (n_eff 1.447180, PML fraction 0.504), 5 (n_eff 1.446903, PML fraction 0.504) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_out x 0.00008999999999999999 -> 0.00010999999999999999 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4473429666854); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447343, PML fraction 0.898), 1 (n_eff 1.447058, PML fraction 0.914), 2 (n_eff 1.447011, PML fraction 0.755), 3 (n_eff 1.446801, PML fraction 0.793), 4 (n_eff 1.446575, PML fraction 0.726), 5 (n_eff 1.446555, PML fraction 0.586), 6 (n_eff 1.446259, PML fraction 0.614) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474480622039991); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447448, PML fraction 0.612), 1 (n_eff 1.447136, PML fraction 0.645), 2 (n_eff 1.447016, PML fraction 0.614), 4 (n_eff 1.446619, PML fraction 0.522), 5 (n_eff 1.446581, PML fraction 0.530) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.447386811041357); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447387, PML fraction 0.632), 1 (n_eff 1.447301, PML fraction 0.644), 2 (n_eff 1.447040, PML fraction 0.738), 3 (n_eff 1.446896, PML fraction 0.507), 4 (n_eff 1.446837, PML fraction 0.525), 5 (n_eff 1.446678, PML fraction 0.603) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472734589965095); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 4 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4473847662117802); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4471284907035074); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447128, PML fraction 0.937), 1 (n_eff 1.446798, PML fraction 0.949), 2 (n_eff 1.446743, PML fraction 0.968), 3 (n_eff 1.446675, PML fraction 0.818), 4 (n_eff 1.446307, PML fraction 0.877), 5 (n_eff 1.446291, PML fraction 0.837), 7 (n_eff 1.446225, PML fraction 0.606) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4474911402262234); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447491, PML fraction 0.840), 1 (n_eff 1.447130, PML fraction 0.889), 2 (n_eff 1.447102, PML fraction 0.858), 3 (n_eff 1.446940, PML fraction 0.633), 4 (n_eff 1.446658, PML fraction 0.696), 5 (n_eff 1.446491, PML fraction 0.628) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4473718513388378); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.447372, PML fraction 0.876), 1 (n_eff 1.446891, PML fraction 0.674), 2 (n_eff 1.446791, PML fraction 0.670), 3 (n_eff 1.446655, PML fraction 0.798), 5 (n_eff 1.446316, PML fraction 0.739), 7 (n_eff 1.446250, PML fraction 0.508) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472111633536922); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 1.4470181527600001 (max 1.4472644917684316); modes above the shift compete by |mu| and the list may not be the highest-n_eff set

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 6 | 144.7 | 681 | 2026-12-26T15:42:56-08:00 |
| converge | 15 | 202.1 | 681 | 2026-12-26T15:44:19-08:00 |
| vary | 45 | 401.9 | 515 | 2026-12-26T15:50:21-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/kitoh1995/setup.yaml run` with the inputs in `attempt-1/inputs`.
