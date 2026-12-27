# N1: first test of the hand-picked, filtered selection

Read 2026-12-26, 15:12 to 2026-12-26 15:27, under `BRIEF.md` and `BRIEF-pilot.md`. 23 papers: 21 from `next-set.md`, plus 2 that were downloaded by hand (devoe1997, mohan1999). 21 records, 2 rejections without a record. No engine run was made; checks are hand formulas of ours.

## Result

- Usable (grade A or B): 12 of 23 (52 %). From the filtered selection: 11 of 21 (52 %). From the two downloads: 1 of 2.
- Grades: A 1, B 11, C 9, rejected 2.
- Of the 12 usable, 9 can run in full on the 2026-12-26 engine, 1 in part (wang2017), 2 need an engine addition (messaoud2019, mohan1999).

| Record | Topic | Grade | Readiness | Hand formula passes | Main missing input | Filter stage that would have caught the problem |
|---|---|---|---|---|---|---|
| wood1989-thermal-strains | thermal stress | A | now | steel yes, brass no | none | N/A |
| spinner1958-torsion-bars | elastic modes | B | now | static formula no | Poisson ratio; shear modulus is calibrated on one bar | N/A |
| arreolalucas2016-plate-in-plane | elastic modes, 2D | B | now | only for one calibration mode | independent E and nu | abstract |
| pijolat2009-x-cut-membrane | piezoelectric | C (B until 2026-12-26 15:50) | now | no | film thickness and constants that give the stated result | layered-plate formula at extraction |
| liu2020-aln-cantilever | layered beam | B | now | yes | tolerance of the silicon thickness | N/A |
| wang2017-grafted-tubes | acoustics | B | gap: driven 3D acoustics; one-tube case through modes now | no | losses | full text (2D or 3D) |
| sanchezdehesa2010-cylinder-barrier | acoustics | B | now for hard cylinders | frequency yes, height no | speed of sound | N/A |
| romerogarcia2011-stubbed-guide | acoustics | B | now | first stop band only | temperature, source shape | N/A |
| thibodeau1938-rigid-disk-in-rubber | plane stress | B | now | nearly everywhere | effect of 12 % stretch | N/A |
| miserentino1972-ring-stiffened-cone | shell modes | B | gap: no revolved 3D solid in a model file | none known | small-end support (n >= 3 graded only) | N/A |
| messaoud2019-sic-membrane | prestressed film | B | gap: modes under built-in stress | first mode only | stress known to 25 % | engine table was wrong |
| mohan1999-square-spirals | magnetostatics | B | gap: 3D magnetostatics | yes | return lead | not filtered |
| lewis1997-copper-clad-boards | microwave | C | now | yes, same as the method | raw resonance frequencies with mode numbers | full text |
| anele2015-coaxial-coils | magnetostatics | C | now | no | radial position of the sensor | hand formula at extraction only |
| bourhill2018-silicon-cylinder | microwave | C | now | none | cylinder height, printed inconsistently | scaling the drawing only |
| adams1983-composite-plates | laminate modes | C | gap: orthotropic elasticity | none | plate length, width and thickness | full text |
| azam2020-copper-clad-cantilever | plate modes | C | now | no | true free length; accelerometer mass | hand formula at extraction only |
| mareschal2009-aln-length-mode | piezoelectric | C | now | no | vibrating length and neck layout; table and plot differ by 30 % | table against plot |
| zheleznova2026-labyrinth-in-duct | acoustics | C | gap: driven 3D acoustics, wall loss | none | inner walls and folds of the block | full text |
| oxborrow2006-sapphire-ring | microwave | C | gap: two permittivities in the axisymmetric cavity solver | none | inner diameter of the ring | full text |
| devoe1997-zno-cantilever | piezoelectric | C | now | yes, with the fitted constant | an independent d31 | not filtered |

## Rejected

| Paper | Reason | One missing item | Filter stage |
|---|---|---|---|
| dickson1971-alumina-standard | E and G are calculated from the same two frequencies of each bar (J. Res. NBS 75A, 155, 1971), so any test is circular | a modulus measured in another way | abstract |
| vosteen1957-transient-heating | The effect of interest needs modes under thermal stress. The cold plate (23, 48, 118, 162, 173 Hz; NACA TN 4054, Fig. 3) cannot replace it: with typical aluminium the ideal clamped plate gives about 21, 52, 130, 166, 189 Hz, off by 8 to 9 % in both directions, and the authors say the plate was not flat | alloy and modulus, with the temperature profile across the plate | engine table was wrong; full text |

## What the filter missed

Of the 11 papers that failed (C or rejected), 10 came through the filter:

- Abstract stage, 1: "is the target used to find an input?" (dickson1971).
- Full-text stage, 5: ask for every length of the vibrating or resonating part, and for a table or plot of the raw measured quantity (lewis1997, adams1983, zheleznova2026, oxborrow2006, vosteen1957).
- Only when extracting, 4: a one-line formula against the first data point, a ruler on the drawing, and table against plot (anele2015, azam2020, bourhill2018, mareschal2009). Each is a short check that can stop a failed run like that of mueller2019.

The engine column of `next-set.md` calls modes under stress and driven 3D acoustics runnable. They are not.

## Most common missing item

A length that sets the answer, or the place where it is measured: 6 of 11 (anele2015, bourhill2018, adams1983, azam2020, mareschal2009, oxborrow2006); a seventh, zheleznova2026, lacks the inner layout. Next: an input fitted to the target (dickson1971, devoe1997).

## New for the pool in this set

By a keyword search of the summaries, physics and titles in folders K, L, M, P and X (no full comparison): a rigid inclusion bonded in a sheet, sound through arrays of hard cylinders with a channel and a pocket, side pipes on a duct, a free plate vibrating in its plane, and a cone with an offset stiffening ring. Bars in torsion are already there (tefft1961, square bars); spinner1958 adds flat sections and overtones. A steel shell is there (moldover1988), without a ring. Spirals are there (sabatier2024, avula2025, lin2022).

## Run first

wood1989, spinner1958, arreolalucas2016, romerogarcia2011, miserentino1972.

## Errors found in the papers

- dickson1971: shear modulus of bar B1 printed 2.568; its neighbours are 1.56 to 1.57.
- bourhill2018: permittivity 14.488 in the body, 11.488 elsewhere; height 14.90 mm does not fit the drawing or the source crystal.
- azam2020: 1.6 mm board in the methods, 1.5 mm in the conclusions; beam constants in inconsistent units; frequencies do not fit the drawn free length.
- mareschal2009: 350 um device at 14.35 MHz in the table, 11 MHz in the plot.
- romerogarcia2011: filling 0.717 does not follow from 9 cm and 19 cm (0.705).
- pijolat2009: stated coupling 43 %; the two frequencies read from the plot give 47 to 48 %.
- mohan1999: the text counts 15 own coils, the source column marks 17.

## Time

Papers were read in overlapping batches, so no time per paper was measured. The whole set took from 15:12 to the end time above, about 0.7 minutes per paper of clock time.

## Rights

Each record states the licence as printed. liu2020, azam2020 and messaoud2019 are CC BY 4.0. The NIST, NASA and OSTI reports are government work. The others are free to read without an open licence. devoe1997 and mohan1999 are local copies only: the records hold a few numbers and the citation. No value computed with COMSOL is recorded.

## Not checked

- No simulation; readiness comes from reading the engine code.
- Many targets are read by eye from figures (marked in each record).
- Porous fluid in 2D acoustics (rubber samples of sanchezdehesa2010).
- Cited sources, including the papers behind rows 18 to 61 of the coil table, were not opened.
- Journal versions of papers read as preprints. Supplement of zheleznova2026.
- Not read from the next set: goepfert2023, leclaire2006, geyer1993, and all later entries.

## Decisions for round 4, 2026-12-26

Each record holds them under `decisions_round_4`. pijolat2009 is now grade C, so the counts are A 1, B 10, C 10, rejected 2. Ready for blind runs: wood1989, thibodeau1938, spinner1958, arreolalucas2016, liu2020, sanchezdehesa2010 (hard cylinders only), romerogarcia2011; see `../runs/NEXT-4.md`. Not in round 4: miserentino1972 (the engine cannot build a cone from a model file), messaoud2019, mohan1999, wang2017. This replaces the order and the open decisions below.

## Second reading, 2026-12-26

An independent reader checked the 12 usable records against the papers, re-read the plots and made hand estimates. No simulation was run and no grade was changed. Corrections and open judgement calls are in the `second_reading` field of each record.

- Usable as written, apart from locators: wood1989, thibodeau1938, mohan1999 (coil sizes moved to the geometry, so that a blind copy keeps them).
- Usable after the corrections made: spinner1958, liu2020 (bare plate at the free end was missing), sanchezdehesa2010 (two values re-read), romerogarcia2011 (origin of x), miserentino1972 (cap and ring position), wang2017 (minimum of the short tube).
- A decision is needed first: arreolalucas2016 (calibration rule), messaoud2019 (which stress to give).
- Hold, grade C proposed: pijolat2009. The stated stack gives frequencies 4 to 6 % above the measured ones.

Order for blind runs: wood1989, romerogarcia2011, miserentino1972, sanchezdehesa2010, spinner1958, arreolalucas2016, thibodeau1938, liu2020. This replaces the list under "Run first".
