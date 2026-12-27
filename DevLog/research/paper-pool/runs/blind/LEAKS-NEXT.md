WARNING: this file contains answers. Do not read it before the run of the paper is finished and frozen.

# Leaks removed from the 17 blind files prepared on 2026-12-26

Each removed item is also kept in the key file under `withheld_from_blind_copy`, except where marked (dropped): there it stays only in the original record. The table below is the first reading, by the person who wrote the copies. The second reading follows at the end.

| Blind file | Removed |
|---|---|
| curtis1938-solenoid-inductance | measured inductance and unit conversion in the target definition; the authors' ohm ratio |
| phinney2009-thermal-actuator-pressure | heat at 630 Torr and its ratio in the target conditions; remark on the peak position; a hand value of the polysilicon conductivity |
| loi2018-transfer-printed-laser-thermal | target with the authors' COMSOL values; differences named in the tolerance reason (dropped) |
| mueller2019-pdms-cavity-shrinkage | expansion and Poisson ratio fitted with all depths; required expansion range; strain range 1 to 2.35 percent. Dips at 0.5 and 1.5 mm stay: they are the calibration input |
| yang2021-silicon-epoxy-dcb-stiffness | force and displacement pairs in two locators (their ratio is the measured stiffness); size and sign of the shear value at mid-thickness; fitted interface stiffness |
| krupka2006-silicon-dielectric-resonator | loss tangents and parasitic Q (they give the Q). `materials/silicon.yaml` and `materials/observations/silicon.csv` hold the measured frequencies as conditions of the loss rows: the runner is told not to open them |
| simons1993-slotline-ring | ring radius and definition formula (with the frequencies they give the values); decay length of 6 mm at 5 GHz in the engine note (gives the permittivity at the lowest points) |
| xie2013-labyrinth-cell-index | title naming the sign of the index; tolerance hints (dropped) |
| xu2008a-si-ring-1p5um | group index 4.2 computed from the measured spacing; dip spacing of five cascaded rings; growth of Q with radius |
| koyaz2026-ln-backward-phase-matching | idler wavelength (gives the signal); measured harmonic wavelength in a tolerance text; authors' offset; half wavelength of 990 nm in the mode rule; the 0.6 % form of the absolute limit |
| kittlaus2020-aln-soi-saw-transducer | 3.11 GHz in the conditions of the coupling target |
| wei2023-hot-spot-chip-conduction | mean of the four spots in the tolerance text (dropped) |
| kukkadapu2026, heldenfels1952, zhu2011, liu2026m, wei2023 maps | no measured value found; evaluation points and rules were missing and were added |

## Judged not to be leaks
- Limits in absolute units (loi 8.5 to 19 K/W, xie 0.35, heldenfels 0.7 ksi): they come from stated errors, not from a share of the value.
- xu2008a: "nearest 1540 nm" says where to look, not the spacing.
- kittlaus2020: the number of measured dips per pitch is needed for the comparison rule.
- mueller2019: a straight line between the two calibration depths comes close to the graded dips. This is a weakness of the test, not a leak; hence the second condition on Poisson ratio.
- koyaz2026: the material range "775 to 2000 nm" and the poling period are inputs.

# Second reading, 2026-12-26, by a reader who did not prepare the files

No simulation was run. Inputs were compared with the text of the papers and with the figures or tables that hold the geometry. Measured values in the key files are unchanged. No limit value was changed; four limit texts were made clearer (krupka2006 spread, simons1993 mean, koyaz2026 "change", xie2013 ungraded points).

## Further leaks removed

| File | Removed |
|---|---|
| mueller2019 | Poisson ratios 0.495 to 0.497 in the engine note (the fitted values); strain "of the order of a percent"; remark that a straight line is the formula to compare with |
| xie2013 | ungraded points that stopped at 2700 Hz, just below the zero |
| koyaz2026 | material range ending at 2000 nm, close above the answer; "rise" with width; remark that the authors have an offset; remark on the crossing with a TM mode |
| kukkadapu2026 | ratio of two measured slopes (amplifier gain); remark that the signal is below the mesh scatter |
| krupka2006 | search start at 4 GHz |
| simons1993 | box of 20 mm at 4.6 GHz, about three times the decay length that follows from the measured value; now one wavelength in air |
| wei2023 chip | share of heat through the board, worked out with the chip temperature |
| NEXT.md | the whole column on which formulas meet the limits: it told the runner how to get the answer without a run (list below); "strong dispersion", "small departure" |

## Which simple formulas already meet the limits (moved here from NEXT.md)

A "yes" means the run tests the setup more than the solver.

| Paper | Formula |
|---|---|
| heldenfels1952 | long-plate formula no; the authors' series solution yes |
| kittlaus2020 | none |
| xie2013 | a path-length estimate meets most graded points |
| wei2023 | 1D no; Fourier series yes for the peak |
| krupka2006 | isolated-disk formula no |
| simons1993 | quasi-static no; published dispersion fit is close to the limit |
| curtis1938 | yes (textbook) |
| kukkadapu2026 | yes (sum over filaments) |
| phinney2009 | 1D fin estimate yes |
| loi2018 | half-plane formula gives the order only |
| koyaz2026 | none |
| liu2026m | thin-disk formula yes for the ratios |
| xu2008a | straight-guide index no |
| zhu2011 | planar formula near the limit |
| mueller2019 | straight line meets the dips but not the second condition |
| yang2021 | rigid-bond beam no for opening; beam on elastic foundation yes |

## Inputs added or corrected

- krupka2006: permittivity of crystal quartz across its axis, 4.435 +/-0.012 at 36 GHz (Naftaly and Gregory, Appl. Sci. 11, 6733 (2021), doi 10.3390/app11156733). Along the axis: no source found with the one lookup allowed. HE111 has axial field, so this stays a gap. The mode rule agrees with Fig. 6 of the paper, where the first hybrid mode of order 1 lies near 6.8 GHz.
- kukkadapu2026: the paper gives no permeability for the magnet; 1.05 is assumed, range 1.0 to 1.1.
- loi2018: coupon profile beside the ridge read from Fig. 4. Without it the runner had to choose the InP thickness, which matters on the poorly conducting attach layers.
- liu2026m: the paper does say that the undercut width is similar at the larger radii.
- phinney2009: order of the leg parts, side plates of the shuttle and substrate layers stated.
- xu2008a: radius range of the study matched to the listed points. curtis1938: who converted the units.

## Left in, on purpose

- loi2018: the limits of the differences come from the stated errors, so the largest limit hints at the largest value. Limits stay as in the record.
- mueller2019: two calibration depths are needed and allow interpolation; a pass on the dips alone means little.
- kukkadapu2026: a limit of 0.2 percentage points says that the departure is of the order of a percent.
- Paper titles and DOI stay (except xie2013). Runners are told not to open the papers; nothing enforces it.
