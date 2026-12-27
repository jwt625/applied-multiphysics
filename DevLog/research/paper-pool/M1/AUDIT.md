# Audit of the M1 records graded A or B

Date: 2026-12-26. Second reading of five records against the page images; every graded table value was checked. No record changed. "Engine" = auditor's minimal run of the engine; "estimate" = auditor's hand calculation. Ranking and blind-copy lists for both folders are in `../M3/AUDIT.md`.

| Record | Grade now | Proposed | Verdict |
|---|---|---|---|
| spinner1960-bar-flexure | A, now | A, now | best case of the pilot; tighten the limit to 0.25 % |
| tefft1961-square-bar-torsion | A, now | A, now | only 6 of 21 frequencies test more than the paper's own formula |
| spinner1960-cylinder-longitudinal | B, now | B, now | one target is an input; keep II-1r and I-1 |
| ryu2012-tsv-raman | B, now | B, now, after correction | scan direction wrong, copper yield understated |
| heldenfels1952-plate-thermal-stress | A, now | A, now | inputs complete, but a formula does as well as the solver |

No blocker, 5 major, 6 minor.

## Errors

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| ryu2012 | geometry and targets, scan direction | span between vias along [110], pitch 40 um | in Fig. 6 the via edges are at 20/30, 70/80 and 120/130 um: pitch 50 um, open span 40 um. The annealed scan follows the 50 um pitch, although the text says [110] has 40. No effect in isotropic silicon (engine: 70 and 71 MPa at mid-span); it matters with cubic constants | Fig. 6, 063513-6; text 063513-2 | major |
| ryu2012 | missing, copper plasticity | yield 200 to 300 MPa, local effect | this paper cites 100 to 250 MPa (300 is from the companion). Its Fig. 9 at 300 K cooling and r = 20 um gives about 96 MPa elastic, 77 at 200 MPa yield and 30 at 100 MPa (figure_read): more than the 15 MPa limit | 063513-6, Fig. 9 on -7 | major |
| spinner1960-cylinder | targets, I-20 f1 = 8525 Hz | prediction | input: I-19 to I-22 define the 5152 m/s from which E is taken | p.150 | major |
| tefft1961 | sanity_check | static factor only | the paper prints Davies' formula, R/R0 = 1 + 0.00851 (n t/l)^2. It passes 0.1 % for 15 of 21 values and fails A (n = 6, 0.103 %), A12 (n = 4 to 7, 0.12 to 0.22 %) and the cube (0.53 %); A2 n = 3 is at the limit (0.0995 %) | eq. 5, p.170 | major |
| heldenfels1952 | risks, "a solver settles" sigma_y at the end | open | engine: 4.33 ksi at x = 16.2, y = 1.5, against 3.5 measured and 4.39 by the formula. The exact solution misses the same single point; the other 35 pass. The gap is not the authors' approximation | Fig. 9a, p.33 | major |
| heldenfels1952 | missing, E against temperature | not quantified | Fig. 2 gives E/E0, about 0.93 at 250 F; Fig. 6 gives the real 95 to 245 F | p.24, 28 | minor |
| spinner1960-bar | targets, density of I-4 | 7.849 | 7.850 (0.006 % in frequency) | Table 1, p.148 | minor |
| spinner1960-bar | sanity_check | I-5 not listed | -0.59 % at 0.292, -0.53 % at 0.285: it fails too | p.153 | minor |
| spinner1960-cylinder | sanity_check, II-1r f3 | 0.37 % | 0.41 % with eq. 3 as printed; 0.52 % at the recommended 0.285 | p.150 | minor |
| tefft1961 | missing, Poisson effect | not calculated | engine: 0.01 % or less from 0.27 to 0.29 | | minor |
| ryu2012 | materials | no locators | single CTE values are only in the companion, p.56; Ryu prints the difference, 14.7 ppm/K | 063513-3 | minor |

## Independence

- **Spinner, bending**: fair. E comes from longitudinal resonance of long bars and G from torsion; no bending value enters. Hide the T factors and the bending-derived E (p.153).
- **Spinner, longitudinal**: set II is fair (E from II-4r1 and II-4r2, nu 0.285 from E and G). nu 0.292 is fitted to this dispersion. Set I with its own nu 0.269 misses I-1 by 0.24 % (engine), probably texture.
- **Tefft**: fair; G/rho comes from round bars only. **Ryu**: fair; the temperature comes from wafer curvature, the zero from silicon far from the array.
- **Heldenfels**: stress is measured strain times the same E, so E cancels. The test is of expansion and geometry.

## The four short round bars of Spinner

I-1, I-4, I-5 and II-2ar fail the Pickett formula at 0.5 % (-1.15, -0.93, -0.59, -0.65 % at nu 0.292; the same four at 0.285). The paper's theory does not cover them: it gives one correction for round and square bars. The authors conclude that it is too high for cylinders and would need nu near 1/6, and that Hudson's exact wave solution cannot be compared. Engine at 0.285: -0.12, -0.03, +0.02, -0.04 %. All nine bars tried (seven round, two rectangular) stay within 0.22 % for any of the three Poisson ratios. The odd curve is the formula, not the steel.

## Ryu 2012 and Jiang 2012

One data set, counted once: Jiang Fig. 7 and 8 repeat Ryu Fig. 5 and 6. One record, one README row.

## Not checked

The C records and the interface table; cubic silicon and copper plasticity (not in the engine); the array edge; mesh convergence beyond two sizes; references 1 and 10 of Spinner.
