# Audit of the M5 records

Date: 2026-12-26. Second reading of five B records (no A), four C records, 85 table rows and 5 curves against the page images. No engine run; no record or table changed. "Estimate" = auditor calculation. Severity as in X1/AUDIT.md. Pages are PDF pages unless a table or figure is named.

| Record | Grade now | Proposed | Verdict |
|---|---|---|---|
| wei2023-hot-spot-chip-conduction | B | B | fair test; a better one is in chapter 7, not read |
| yang2021-silicon-epoxy-dcb-stiffness | B | B | fair after the shear definition is fixed |
| fernandes2019-dcb-bondline-compliance | B | B, shown and not gated | the formula is inside the tolerance for all five: weak test |
| sun2016-emc-silicon-strip-heating | B | B, below 100 C only | independent inputs, but tests the inputs and not the solver |
| sun2016-emc-silicon-strip-cooling-rate | B | B, gap | not runnable (viscoelasticity) |
| bigl2017, lundh2019, huntley2019, wyatt2015 | C | C | reasons confirmed |

No blocker, 9 major, 15 minor. All stored numbers in the 85 rows match the printed values; the errors are in definition, basis and omission.

## Errors

| Record or row | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| wei2023 | pages_read, boundary_conditions | h 6.8e4 derived by us; chapter 7 not read | two more hot-spot maps on the same chip, 8 by 8 jet cooler, 600 mL/min: 4.1 W and 5.5 W, with h = 5.7e4 W/(m2 K) stated from the uniform-power reference and measured diagonal profiles | p.184-196; Table 7.1; Figs 7.4, 7.9 | major |
| yang2021 | targets, shear stiffness | "relative axial end displacement" | the place on the beam decides the value. The formula gives the motion of the two inner faces; at mid-thickness it is about 2.3 times larger with opposite sign (estimate). The paper measures on the loading tabs and does not explain the conversion | p.4, Fig. 2 | major |
| yang2021 | targets, uncertainty | not stated | stated: displacement 0.0016 mm, length 0.001 mm, force 0.0001 N. That is 27 % of the 0.006 mm read, so 10 % is not supported at one point | Table C1, p.17 | major |
| fernandes2019 | missing, crack length per specimen | 37 to 43 mm, our estimate | Fig. 5 plots it: first readings about 42, 40, 40.5, 41, 43 mm (figure_read, +/- 1) | Fig. 5 | major |
| sun2016, both | materials, relaxation data | no reference temperature | Table 2 is at 25 C but the plotted shift factor is zero at 115 C: 6.1 decades must be added. Without them the strip results are wrong by about 2 (estimate) | p.91 | major |
| litao3, all r13 rows | value | 7.55, 6.89, 6.48, 6.84 pm/V | as printed, but the printed deflections give 8.4 x 2.34/2.55 = 7.71 at 632.8 nm and the other rows scale from 7.55. At 1558 nm this gives 6.98 (estimate). The note is on the 632.8 nm row only | Table I, p.5 | major |
| litao3, all rows | uncertainty | 2 %, stated | the authors' estimated precision of the technique, not accuracy; literature index and prism geometry are not included | p.5 | major |
| copper--copper, 6 contact rows | property | R_th_contact | the intercept holds both faces; FORMAT.md defines one face. Used as stored it counts twice. Basis: fitted | Table 2, p.9 | major |
| underfill-x2821 and epoxy, E in compression | conditions | 3.85 and 4.0 GPa, no remark | the same report has about 6 and 5.4 GPa by dynamic test near 30 C; not collected, conflict not noted | p.15; Fig. 10 | major |
| wei2023 | spot positions | centred, pitch 2 mm | centres 1.2, 2.9, 4.85, 6.8 mm (figure_read), 33-cell grid with a dead cross | Fig. 5.18a | minor |
| wei2023 | uncertainty | 1.5 % only | also h 2.61 %; 2 to 5 % of power leaves through the package | Table 2.7; p.187 | minor |
| yang2021 | risks | machine compliance | not an issue, say the authors | p.7 | minor |
| yang2021 | materials | no shear modulus | epoxy G = 0.9 GPa, measured | p.4 | minor |
| fernandes2019 | risks | scatter between specimens | at least four per thickness, similar initial stiffness | p.8 | minor |
| sun2016-heating | targets | 75 and 100 C | near 76.5 and 102 C; +3.5 % in the formula | Fig. 4.35 | minor |
| sun2016, both | missing | not listed | K(T); Poisson ratio 0.21 and 0.43; cure shrinkage 0.20 % | p.69-71, 89-90 | minor |
| emc-sun2016 | process, method | N/A; both tests | 175 C, 7 MPa, 5 min, then 2 h; compressive creep only | p.67-68 | minor |
| emc-lee2021 | basis | measured | derived from fitted creep | Fig. 5.9, p.86 | minor |
| litao3 | composition; year | N/A; 2004 | congruent likely (coercive field near 21 kV/mm, inference); report of 2001 | p.2-3 | minor |
| sic-6h | curves | none | Figs 3 and 4 not collected; conductance 128 in Table 1, 145 in Fig. 4 | Figs 3, 4 | minor |
| sac305 | rows | 13 | 318, 393, 453 K left out for two grain sizes, not said | Table III, p.9 | minor |
| underfill, epoxy | process | cure only | compression samples: 15 min more at 120 / 100 C | wyatt2015 | minor |
| underfill-x2821 | expansion | 30 to 40 ppm/K | Fig. 14 shows about 38 to 45 | Fig. 14 | minor |
| wyatt2015 (C) | missing | expansion, moduli | partly given as model parameters | p.57 | minor |

## Relaxation tables

- **sun2016 Table 2 (p.93): mislabelled, proven from the thesis.** The "G" column sums to 29.03 GPa and K to 17.04. Read as G this means Poisson ratio -0.04, against 0.21 in the text (p.89). Read as E it gives 0.216 and follows the plotted E of Fig. 4.23 over the whole curve (15.7 against 15.9 GPa at 1e8 s, 7.0 against 7.0 at 1e10 s, 1.43 against 1.4 at long time).
- **lee2021 Table 1 (p.87): mislabelled, correct reading not provable.** The column sums to 27.25 GPa against G = 8.7 in Fig. 5.9, so it is not G. As E it is 27.2 against 22.2 GPa plotted, and no single time shift fits E and K. Rightly not collected.

## LiTaO3 at 1558 nm (casson2004)

- **Free (constant stress), quasi-static.** Discrete voltages up to 4.3 kV, held while a stage recentres the camera (p.4). No frequency is stated; the GHz in the abstract is a claim about the material. Not for RF (clamped) use.
- **Composition, temperature: not stated. Sign: not measured** (only deflection magnitudes; both printed positive).
- **Values** r33 = 27.1 and r13 = 6.84 pm/V as printed. "Derived" is right (measured angle times a simulation with literature index). Library: r33 can enter as free; r13 only with the 2 % inconsistency noted; neither with 2 % as accuracy.

## Independence and formulas (estimates)

- **wei2023**: h comes from the 50 W uniform test, not from the hot-spot data. Fourier series at 6.8e4: mean of four 2.20 K against 2.04 (+8 %); one-dimensional 14.4 K. Chapter 7, 4.1 W map at the stated 5.7e4: largest peak 3.94 K against 4.0, second-block peak +15 %. The 5.5 W map gave 5.57 against 5.55, provisional: my digitised map has 104 cells, the thesis states 127.
- **yang2021**: opening 98.8 (rigid) and 82.2 N/mm (bulk epoxy) against 70; shear 1581 and 1368 against 1330. Record confirmed. The fitted interface stiffness (5e12, 16e12 N/m3) is correctly barred as input.
- **fernandes2019**: 212, 197, 183, 174, 157 N/mm against 208, 246, 211, 208, 196. My own trace: 199, 252, 212, 209, 198.
- **sun2016-heating**: 74.6 um against 74 with E = 112 GPa for silicon, 67.3 with 169. The 112 is not explained in the thesis; hidden tuning cannot be excluded.

## Readiness (read in code)

"Now" holds for four: 3D heat with flux and convection, plane elasticity with traction, displacement and thermal strain exist. Coincident edges are merged, so the yang2021 crack must be drawn as a thin slot. No viscoelasticity: "gap" is right.

## Ranking, solver before inputs

1. wei2023: lateral spreading changes the answer by 7. Add the chapter 7 maps as a new record.
2. yang2021: opening is likely to come out about 17 % stiff; state this before the run.
3. fernandes2019: weak.
4. sun2016-heating: input test.

**Blind copy, wei2023.** Hold: chip 8 x 8 x 0.2 mm, k 149 W/(m K), spot size and positions on the cell grid, 3.3 W, h 6.8e4 on the back face with its source, other faces insulated, output at diode cells on the active face as rise over coolant. Hide: Figs 5.18, 7.8 and 7.9, peaks and valleys, sanity_check, the authors' flow results and their 10 % agreement, tolerance_reason, and `missing.effect_on_target`, which prints 2.47 to 2.04 K.

## Not checked

Supplements and the empty fernandes2019 archive; cell-by-cell map of the 5.5 W case; huntley2019 beyond text search and two page images; origin of the 112 GPa; index values behind the LiTaO3 simulation; licences.
