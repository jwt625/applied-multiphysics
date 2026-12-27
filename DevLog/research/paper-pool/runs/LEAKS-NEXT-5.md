WARNING: this file contains answers. Do not read it before the run of the paper is finished and frozen.

# Fifth round: leak check

Written 2026-12-26 16:43 PST by a reader who prepared none of the files. No simulation was run. Order of work: blind files read and guesses written down, then keys, records in N2 and papers, with set-up and result figures looked at as images. Limits, graded values, main_run and mode rules are unchanged.

Result: no leak of a graded value. Nine corrections of inputs and wording in five blind files, none of them a leak (burgess1923 matters most). All seven may be used. `make_blind.py --check` passes for the seven pairs before and after.

## Guesses from the blind files alone

| File | Guess | Key | Came true |
|---|---|---|---|
| stang1943 | peak between 0 and 2 in past the tangent point, from the sign rule; C near -1; A positive | 0.53 to 0.75 in (report only); -1.23 to -1.47; 0.55 to 1.2 | sign and rough place only; no graded number |
| levy1949 | flat strain 1.15e-3 across the 12 in section, from the effective width and "plain tension" | 0.95e-3 to 1.63e-3 | no |
| burgess1923 | "sign only at 7.75" means a small stress; 9.75 and 8.75 report only means odd values; movement several times 0.02 in | 67,200 psi; both above the proportional limit; 0.10 and 0.04 in | first no, second yes (says only "high"), third for one wheel |
| hersh1979 | ratios above 1.05 | 1.11 to 1.37 | yes, but plain physics |
| brooke2020 | nothing beyond "friction matters at 1 mm" | - | - |
| hickmann2002 | centres 11.0 and 10.5 GHz from the averaging bands; width at least 1.0 and 0.5 GHz | 11.0, 10.5; 1.5, 1.0 | centres yes (report only); graded layers 5.2 and 8.1 not guessed |
| sun2022 | middle of the search range, 475 MHz; ratios near 1 | 349.5 to 401.2 MHz; 0.871 and 0.934 | no |

## The four known points
- hickmann2002, averaging bands: they do give the band centres. The bands are part of the definition of the graded value, so they must stay. Centre and width are report only and must never be counted as passed. The slope is not hinted at.
- burgess1923, one temperature curve: acceptable. The curve is "a typical test on a rolled wheel" (Fig. 38), wheel not named. Thermocouple 1 minus 7 is 289 C in the blind file, equal to the mean of all tests in the text (p.374). Both wheels are of one maker and size, but the plates differ by a factor of two in thickness, so the real curves differ by an unknown amount.
- hersh1979, square grid: acceptable for 16, 36 and 64 holes, which are square numbers; the paper shows no drawing. All grids fit in the 50.8 mm cavity (largest corner radius: 16 holes at 6 diameters, 23.5 of 25.4 mm). Ratios at the widest spacing depend most on it.
- Allowed by hand: "0.5 to 1.0" in stang1943 is the place of the upright leg, right by Fig. 1; its middle equals one report-only value by chance. "10 GHz" in hickmann2002 is the frequency of the printed permittivity (p.3). Both are fine.

## Wrong inputs corrected in the blind files
Old wording is in each key under `withheld_from_blind_copy`, marked `changed_by: leak check, wrong input, not a leak`. **The records in N2 still have the old values.**

| File | Was | Now | Where |
|---|---|---|---|
| burgess1923, thin plate, hub radius at the apex | 5.125 in, less than the 5.25 in at the end, although the apex stands out | 5.875 in | Fig. 6 (p.383) prints 5 7/8; the drawing gives 5.86 |
| burgess1923, straight plate, hub radius at the apex | 5.3125 in | 5.9375 in | Fig. 7 (p.384) prints 5 5/16, but the drawing gives 5.96; bore, hub end and rim agree with the same scale within 0.03 in. Probably a missing 1 in the drawing: **our reading, not printed** |
| burgess1923, both wheels, rim inner radius at the faces | 14.125 and 14.3125 in | 14.0 in | Figs. 6 and 7: the depth is measured from the lower corner of the tapered tread; the drawings give 13.96 and 14.02 |
| hersh1979, air temperature of 64 holes at 3.5 | "not legible, 66 assumed" | 64 F | p.101, legible; 0.2 % on the frequency |
| hersh1979, conditions | 62 to 83 F | 61 to 69 F | Appendix D; 83 F belongs to a single hole |
| hickmann2002, decay per layer | mean slope over the band | average the power over the band for every stack, then fit | text p.4; the paper does not say if the average is of power or of dB |
| stang1943, mean areas of plate B and C | 7.65 / 4.25 and 7.6; Table 5 | 7.68 / 4.27 and 7.61; Table 2 | p.18; these were the values of the middle plate; not used by the model |
| sun2022, voltages | neighbouring fingers opposite | every second finger signal, the others ground | p.2 and Fig. 1a |
| sun2022, nitride seed layer under the molybdenum | not mentioned | listed under missing, thickness not given, left out | p.6 and Fig. 5c |

## sun2022, second reading
- Right: nitride 1 um, both metals 200 nm, pitch 12, finger 8.5, six fingers, bottom sheet 72, length 192 um (Table 1), plate 96 um with the 12 um margin (so 72 plus two margins holds), margins 3, 6, 12 um, fingers 7.5 and 10 um.
- Graded values right: text p.7, Figs. 7 and 9, Table 3. The ratios follow from them. The simulated values of the authors (363.1, 337.9, 394.8 MHz) are not in the record.
- Material values agree with materials/observations (Carlotti stiffness, Kurz piezoelectric constants, both quoted in urban2021; tsubouchi1985; gong2024). The paper gives none, so all are ours.
- Fig. 7, 6 um margin: a second peak, about 12 dB weaker, sits 1 to 2 MHz below the main one. Two close modes of similar strength in the model are therefore to be expected; both are inside the limit.
- The mode rule adds all six fingers with alternating sign. The real drive reaches three fingers only, which also excites modes that this sum gives as zero. Not changed; it can matter for the second resonance (report only).

## Graded values and inputs checked against the other papers
- stang1943: Table 5 all rows; Figs. 2 to 4 at A and C within the stated 0.05; Fig. 1 plate, holes, spacings, bolt line, angles. The coupon range is that of the plate; the angles go to 30,000 ksi and 0.290 (Table 3). The strips add up to 5.75 in2 per angle.
- levy1949: every gauge pair in Fig. 5, Fig. 3 sizes, 31.56 in. Strip thickness 0.296 in is right. 31.56 in comes from areas, not from strains, so it is an input.
- burgess1923: Table 5 (p.376), movement (p.374), expansion law (p.372), Fig. 38. Thermocouple 7 reads about 86 C at 90 min, 89 in the file, within the stated 5 C; not changed.
- hersh1979: all 18 rows of Table IV (p.109), temperatures in Appendix D, row of four in Figs. 29a and c (p.162, 164).
- brooke2020: Table 2 (p.8), 4 and 50 mm radii. Fig. 1 seems to end with a plate at the back; the file covers that as a sensitivity run. The plates resonate from 496 Hz up (p.13), above all targets.
- hickmann2002: 0.5 and 0.375 in, 2.59, 5.2 and 8.1 layers. Rings on this grid leave 0.60 air, as printed.

## Enough to build, and limits
- All seven can be built. burgess1923 could not be built sensibly before the correction: the apex lay below the hub end.
- The reasons for the limits in the keys are reading error, scatter, tolerances of size and our own estimates of friction or material spread. None refers to a run of our solver.
- Not consistent, not changed: burgess1923 leaves out points for being above 48,000 psi, but grades 58,400 (thin, 8.75 in) and 57,400 and 50,800 (straight, 10.75 and 7.75 in). The printed reason, permanent strain, does separate them.

## Uncertain
1. burgess1923: apex of the straight wheel (above), and the temperature of each wheel. Place E at 7.75 in is close to the hub fillet, so it feels the apex most.
2. hickmann2002: wave direction is not in the paper and the plots are missing from the copy read. Two graded numbers only.
3. sun2022: seed layer and all film constants. The absolute limit of 5 % is about as wide as the spread of the constants; the ratios are the better test.
4. hersh1979: grid.

## make_blind.py, weaknesses seen (not changed)
- The first column of rows is not scanned. The bands in hickmann2002, whose middles are two answers, passed for that reason.
- A limit that leaves out single points ("sign only", "report only at") tells that these points are unusual. Not looked at.
- It checks for answers, not for inputs that contradict each other or the paper. An apex below the end of its own slope passed.
- `--check` reports no difference between a blind file and its record, so corrections made here will be lost if a file is built again from N2.

## Papers and lists
- Copied from `.look` to normal folders, with text, checked byte by byte: stang1943-perforated-cover, levy1949-stress-distribution, burgess1923-thermal-stresses, brooke2020-acoustic-metamaterial, sun2022-high-quality. hersh1978 and hickmann2002 already had folders. `.look` still has its 71 files.
- manifest.jsonl: 165 rows before, 170 after; the first 165 are byte for byte the same.
- use.csv: not changed here (all seven papers were listed). Against the starting copy of the previous reader: 165 lines and 165, no paper lost or added, same order, same line endings (117 lines with CRLF, 48 with LF). 18 rows have new text, all for papers of N2.
