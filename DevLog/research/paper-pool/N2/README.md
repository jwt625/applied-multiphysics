# N2: second filtered set, with a first check before each record

Read 2026-12-26, 15:54 to 16:12, under `BRIEF.md` and the lessons of N1. 48 cached papers looked at; 29 stopped at the first check (one line each in `use.csv`); 19 papers became 20 records. No engine run was made; checks are hand formulas of ours.

## Result

Counts below are those of the first reading. After the second reading: 21 records from 20 papers, B 16, C 5; see the last section.

- Usable (grade A or B): 16 of the 19 recorded papers (17 records), 16 of all 48 looked at (33 %). In N1 it was 12 of 23.
- Grades of the records: A 0, B 17, C 3.
- Of the 17 usable records, 15 can run on the 2026-12-26 engine (moleron2015 for the frequency only); davis1954 and richoux2014 wait for driven or periodic acoustics.
- A hand formula misses at least one graded target in 9: stang1943, levy1949, burgess1923, hersh1979 clusters, brooke2020, mortada2017, dai2008, hickmann2002, oria2013.

| Record | Topic | Grade | Readiness | Hand formula passes | Main missing input | Filter stage |
|---|---|---|---|---|---|---|
| stang1943-perforated-plate-column | plane stress, interacting holes | B | now | no | how bolted angles act | passes |
| levy1949-pin-loaded-hole | plane stress, reinforced hole | B | now | peak yes, map no | fitting treated as rigid | passes |
| burgess1923-heated-rim-wheels | thermal stress without contact | B | now | no for the stress pattern | temperature curve is a typical one | passes |
| hersh1979-clustered-hole-resonators | acoustics, 3D | B | now | no | hole pattern | passes |
| hersh1979-single-hole-resonators | acoustics | B | now | about 7 % high, at the limit | air friction in the hole | hand formula |
| brooke2020-pancake-absorber | acoustics | B | now | three of eight | order of layers | passes |
| mortada2017-zno-plate-wave | piezoelectric layered plate | C (was B) | now | no, 14 to 22 % high | finger width; ZnO and Mo data | full text |
| dai2008-crystal-channel-steps | microwave crystal channel | C (was B) | now | metal yes, crystal no | how the channel width is counted | passes |
| hickmann2002-acrylic-pipe-gap | microwave crystal | B | now | centre yes, depth no | stacking direction; plots absent from the arXiv copy, read later in the journal version | passes |
| oria2013-quartz-fork | natural frequency | B, not blind | now | no, 22 % high | density | passes |
| goepfert2023-plate-in-oil | layered plate in fluid | B | now | yes | stiffness of the rim | passes |
| moleron2015-slit-block | acoustics with wall friction | B | now for the frequency | frequency yes, height no | none | engine check |
| hill1993-microstrip-crosstalk | coupled microwave lines | B | now | yes | strip thickness | passes |
| takigawa2019-bonded-niobate-film | thermal stress | B | now | yes | none | hand formula |
| hund1925-single-layer-coils | magnetostatics | B | now | yes | exact turns | hand formula |
| davis1954-expansion-chambers | acoustics | B | gap: driven axisymmetric acoustics | yes, except the widest chamber | none | engine check |
| richoux2014-duct-with-resonators | acoustics, periodic | B | gap: periodic or driven 3D acoustics | yes | none | engine check |
| othman2016-elliptic-ring-guide | microwave resonator, 3D | C | now | none exists | distance of the first ring from the end plate | full text |
| coffy2021-anchored-cantilever | natural frequency | C | now | no | direction of the beam in the wafer | full text |
| sun2022-aln-plate-resonator (added at the second reading) | piezoelectric plate | B | now | one of five | film constants | passes |
| kakou2026-thz-diode-heating | conduction | C | now | one method of two | anode length and width | full text |

## Stopped at the first check: 29

- Size, layer, material constant or cooling condition not given (10): chen2010, harrington1956, jenkins1979, ondo2021, prabhakaran1980, riddle1996, shi1989, sun2022 (read in part), timankova2025, yazdi2021.
- Result used to find an input (8): barthelemy2005, cousineau2015, ebensperger2019, jacob2012, leclaire2006, mazierska2012 (two papers), velosamoncada2022.
- No usable measured value (9): grover1954, jimenez1973, jones1998, keulegan1931, mcallister2020, rouget2017, silveira1958, snow1965, yazdi2023.
- Not possible with the engine (2): inomata2009, leclaire2016.

Eight of these were not read in full; `use.csv` says which.

## Most common missing item

A length, layer thickness or other size that sets the answer: 8 of the 29 stopped papers and 2 of the 3 graded C.

## New for the pool

By keyword and by memory of the pool, not by a full comparison: a plate loaded by a liquid, interacting holes in a stiffened plate, a loaded hole with a reinforced ring, thermal bending of a wheel, clustered openings of one resonator, stacked flat cavities, stepped transmission of a channel, crosstalk between lines.

## Run first

stang1943, hersh1979 clusters, brooke2020, burgess1923, oria2013. All have sizes in print and a simple formula fails. mortada2017 follows once zinc oxide and molybdenum have sourced data.

## Errors and conflicts found in the papers

- hersh1978: first resonator 500 Hz in Table I, 600 Hz in Appendix A; fourth has two plate thicknesses. Both left out.
- brooke2020: tube inner radius printed as 100 mm; only a diameter of 100 mm fits.
- othman2016: 4 mm between rings in the text, even spacing in the drawing.
- kakou2026: two measurements of the same quantity differ by 24 %.
- inomata2009: the drawn line does not give the stated velocity.

## Blind copies

All 17 usable records go through the function in `../runs/make_blind.py` without a leftover answer (tested in memory, nothing written). That script drops the field `coordinate_origin`, so the origin is repeated in `definition`. The records of N1 with several columns still lack `input_columns`.

## Time

15:54 to 16:12 for everything, papers read in overlapping batches; no time per paper was measured.

## Rights

brooke2020, goepfert2023, kakou2026 are CC BY 4.0, oria2013 CC BY 3.0, takigawa2019 CC BY. The NBS, NIST and NACA reports are government work; hersh1978 is a NASA contractor report. The others are free to read without an open licence: facts and citation only. No value computed with COMSOL is recorded.

## Not checked

- No simulation; readiness comes from reading the engine code.
- Limits are our judgement where the paper gives no scatter; many targets are read by eye from plots (marked).
- Fillets and part of the sizes of the straight wheel in burgess1923 are read from the drawing.
- Later mufflers of davis1954. Journal versions of papers read as preprints.
- Before the second reading: no other reader had gone through these records.

## Second reading, 2026-12-26

An independent reader went back to the papers, the figures as images, and made hand estimates. No simulation was run. Corrections and open calls are in the `second_reading` field of each record.

| Record | Verdict | Main correction |
|---|---|---|
| stang1943 | usable, round 5 | column stiffness to report only: gauge length not stated |
| levy1949 | usable, round 5 | edge gauges at 7.5 in, not 8 in; share of the edge angles fixed |
| burgess1923 | usable, round 5 | section of the straight-plate wheel was wrong; the stress of the paper is a one-axis value |
| hersh1979 clusters | usable, round 5 | the four holes stand in one row, not in a square |
| brooke2020 | usable, round 5 | layer rule and split limits |
| hickmann2002 | usable but weak, round 5 | centre of the band no longer graded |
| sun2022 | usable, new record, round 5 | was stopped at the first check; every size is in the paper |
| hersh1979 single, goepfert2023, moleron2015, hill1993, takigawa2019, hund1925 | input checks | a formula gives every graded value |
| oria2013 | open check, not blind | the answer is the nominal value of every watch crystal |
| mortada2017, dai2008 | grade C, were B | finger width missing; channel width not defined |
| othman2016, coffy2021, kakou2026 | grade C confirmed | othman2016: ring gap settled, end distance missing |
| davis1954, richoux2014 | wait for the engine | richoux2014: band edges corrected, to be read again on the measured line |

The section "Run first" is replaced by `../runs/NEXT-5.md`.

After the leak check of round 5 (2026-12-26) the corrected inputs of stang1943, burgess1923, hersh1979 clusters, hickmann2002 and sun2022 were checked again on the page images and taken into the records; see `after_leak_check` in each. A copy built from the records equals the blind files.
