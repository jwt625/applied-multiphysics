# M1: mechanics papers of the literature pilot

Date: 2026-12-26. Eleven papers read (eight assigned, three seeds that were in the manifest). Eight records, one interface table. No simulation was run; the formula checks are hand formulas recomputed in Python.

## Result

| Paper | Block | Grade | Readiness | Main missing input | Minutes |
|---|---|---|---|---|---|
| heldenfels1952-plate-thermal-stress | A | A | now | none (Poisson ratio not given, not needed) | |
| tefft1961-square-bar-torsion | A | A | now | Poisson ratio (small effect) | |
| spinner1960-resonance-modulus, bending | A | A | now | one Poisson ratio out of three (0.269 to 0.292) | |
| spinner1960-resonance-modulus, longitudinal | A | B | now | modulus and Poisson ratio from the same kind of test; first frequency of I-20 is an input | |
| ryu2012-tsv-raman (S2-08) with jiang2012-tsv-stress (S2-03) | A | B | now, isotropic silicon | via layout beyond the scanned row; copper yield (100 to 250 MPa); cubic silicon constants | |
| cheng2021-flipchip-warpage | A | C | gap | mold thickness: the printed thicknesses do not add up | |
| chuang2022-strip-warpage (S2-11) | A | C | gap; molding step could run now | strip length | |
| fan2012-drop-impact | A | C | gap; eigenfrequencies could run now | board modulus and density, component mass, gauge positions | |
| walter2021-iiin-adhesion | A | no simulation record | N/A | sample width, stiffener modulus, glue; data kept as interface rows | |
| singh2024-polyimide-bow | A | rejected | gap | every layer thickness, copper density and material property | |
| martin2024-thin-bondline | A | rejected | N/A | diode size and layers below it; numbers inconsistent | |

Count of the record files after the corrections of 2026-12-26: 8 records; grade A 3, B 2, C 3; readiness now 5, gap 3. Each changed record ends with a dated line under `changes`.

Time: started 13:15, finished 13:27, 13 minutes for 11 papers, 1.2 minutes per paper. Papers were read in overlapping batches, so there is no separate time per paper.

## Does a formula already pass?

| Record | Formula | Result at the suggested limit |
|---|---|---|
| heldenfels1952 | authors' closed-form energy solution | passes 35 of 36 values; misses sigma_y near the end (4.39 against 3.5 ksi) |
| heldenfels1952 | one-line long-plate formula | fails near the ends |
| tefft1961 | correction of Davies (eq. 5) | passes 15 of 21; fails A n=6, A12 n=4 to 7 and the cube, up to 0.53 % against 0.1 % |
| tefft1961 | static torsion factor | passes low overtones of slender bars; fails short bars and high overtones, up to 0.95 % against 0.1 % |
| spinner1960, bending | Pickett equation (footnote 3) | passes all rectangular bars; fails four short round bars, up to 1.15 % against 0.5 % |
| spinner1960, bending | Timoshenko beam with a shear factor per section shape (numerical, not one line) | rectangular within 0.2 %, round within 0.53 % |
| spinner1960, longitudinal | Rayleigh correction | passes all but the third overtone of the thick bar (0.41 %, or 0.52 % at nu 0.285) and, narrowly, the shortest bar (0.17 %), against 0.15 % |
| ryu2012 | constrained-array average | 56 against 70 MPa: passes narrowly at 15 MPa; says nothing about the shape near the via |

## Rejections

- **singh2024**: wafer bow is measured for three cure temperatures with and without the first polyimide layer (72, 54, 33 um and 156, 116, 121 um), but no layer thickness, copper density, modulus, expansion or cure shrinkage is printed. A related paper may hold them: 10.1109/EuroSimE56861.2023.10100826 (not read).
- **martin2024**: the resistances cannot be reproduced by conduction from what is printed. Spreading from the 0.2 mm heater strip through silicon alone is estimated at 1.5 K/W or more, against 0.87 K/W measured for the thinnest silver joint. 22 um more silver at the stated 115 W/(m K) adds about 0.05 K/W, against 0.83 measured. The conductivities are derived from the same data with an assumed active area, so they are not used as material rows either.
- **walter2021** as a simulation: fracture energy is computed from the load by a closed formula, so a simulation would repeat that formula. The values are in `observations/interfaces/aln--silicon.csv` (six rows).
- **jiang2012**: its Raman data are the same specimens as ryu2012, counted once. Its curvature curves need the number of vias and the block size, which are not given.

## Engine additions, by what they unlock here

1. Orthotropic and cubic elasticity: ryu2012 with real silicon; needed for cheng2021.
2. Layer activation with viscoelastic mold and cure shrinkage: cheng2021, the later steps of chuang2022, singh2024.
3. Driven structural dynamics (base acceleration, damping): fan2012 strain histories.
4. Mode labels (torsion, bending, longitudinal) in elastic eigenmode output: convenience for tefft1961 and spinner1960.
5. Energy release rate output: walter2021, low value.

For cheng2021, chuang2022, singh2024 and fan2012 an engine addition alone is not enough: the missing inputs above come first.

## Rights

- US government work: heldenfels1952 (public use permitted), tefft1961, spinner1960 (no licence line in the files).
- CC BY 4.0: cheng2021, chuang2022, martin2024 (its repository cover page also carries a personal-use notice).
- CC BY-NC-ND 4.0: walter2021, six numbers with citation.
- Publisher copyright, author-hosted: ryu2012, jiang2012, fan2012; a few numbers each. singh2024: licence N/A.
- Reservations against text and data mining were not checked.
- The simulated values of chuang2022 come from COMSOL and are not recorded.

## Not checked

- No case was run and no mesh study was made; readiness was judged by reading the engine code.
- Figure values were read once, by eye, from page images. No second reading.
- The effect of the Poisson ratio on the square-bar torsion, of cubic silicon and of copper plasticity on the Raman case was not calculated.
- Density, modulus and shear modulus of the three steels, and the indentation moduli of walter2021, are not entered as observation rows.
- The asterisk on two values of Table 3 in walter2021 is unexplained in the pages read.
- Duplicates against the other extraction folders were not searched.
