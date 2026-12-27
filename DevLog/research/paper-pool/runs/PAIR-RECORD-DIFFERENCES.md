WARNING: this file names measured values and results of finished runs. An agent that runs a paper blind must not read it.

# Differences between blind pairs and their records

Written 2026-12-26T16:52:52-0800. No simulation was run, and no blind file, key, result value or case was changed.

**Result: 14 finished papers used an input or a graded value that their record now corrects or comments on. For 13 of them the evaluation case already says so. The last, one density of spinner1960 (MEAS-013), moves the result by 0.003 %. Seven inputs were stale in the records; six are now corrected; one stays as it is because it is an assumption without a source. One difference had no logged reason; it touches no graded value and is corrected too.**

## Method
- Source: `make_blind.py --compare` over all 73 pairs, before the two record changes below: 9 equal, 64 differ. The differing pairs are 57 of finished papers (1004 field paths, and 3 pairs for which no fresh copy can be built) and 7 of papers not yet run.
- A script compared every number of blind file and key with every number of the record, in both directions, then the values of geometry, materials and boundary conditions field by field, then the graded values and limits. Common unit factors (powers of ten, 2, 0.5) count as equal, so an error of exactly such a factor would be missed here.
- Read by eye: what remained and is a number, a material, a boundary condition or a graded value.
- The 7 pairs not yet run: only the blind file was compared with the record, targets left out of the reading, keys not opened by this check. The earlier `--compare` run opens them inside the program and prints field names only.
- One paper can have fields in more than one class. The counts for b, c and d are inputs or papers, not field paths, because one renamed row gives several paths.

| Class | Count |
|---|---|
| a, expected | all other field paths; all 7 pairs not yet run |
| b, record stale | 7 inputs in 6 papers |
| c, record corrected or commented after the run | 14 papers |
| d, unexplained | 1 field in 1 paper |

What class a consists of: reworded names and locators; assumptions, rows and run instructions added by the preparer or second reader; results, titles and result ranges left out; targets split, dropped or made report only. Twenty keys hold a copy of the record's targets as they were. Before the changes below it equalled the record in 19; the one other row, in renaud2023, is explained in its key. Targets added to a record later and never graded: guo1990 disc mode 12 (named as not graded in MEAS-017), huang2019 20 GHz ring, tian2020 height of the deviation curve, moldover1988 number of resonances near the strongest one.

## b. Record stale
| Paper | Input | Record | Blind file or key | Logged in the key with source | Done |
|---|---|---|---|---|---|
| sun2016, strip heating | graded warpage change, and the 25 C point | 74 um; 196 um | 73 um; 195 um | yes: heights printed in Fig. 4.34. Checked again on the page image (PDF p.103) | **record corrected** |
| arreolalucas2016 | search range of the Poisson ratio | 0.25 to 0.40 | 0.25 to 0.49 | yes: widened before the run | **record corrected** |
| lin2022 | "gap between spiral passes", 4 um | gap | centre-to-centre spacing (radii 24, 28, 32 um, Fig. 1c) | no, only in the blind file; checked on the page image | **record corrected** |
| lin2022 | oxide conductivity | 1.35 W/(m K) | 1.38, material library | no; checked in the Corning data sheet, p.3 | **record corrected** |
| krupka2006 | permittivity of the quartz support | 4.5, "unsourced" | 4.435 across the axis, Naftaly and Gregory 2021 | no, only in the blind file | source confirmed online by the coordinator (sec. 3.1: 4.435 +-0.007, 36 GHz, Z cut); **record corrected**. The value along the axis stays unknown; 4.7 instead of 4.435 moves the graded frequency by 0.01 % |
| sun2025 | upper end of the film conductivity range | 450 W/(m K), assumed | 471, Qian, Jiang and Yang 2017 | no, only in the blind file; checked in Table 1 | **record corrected** |
| schall2016 | range of the HSQ conductivity | 0.6 to 1.0 W/(m K) | 0.3 to 1.4, assumed | no | **not corrected**: both are assumptions. The 0.8 of the run lies in both; 0.3 to 1.4 moves the shift by less than 1 % |

No result is affected. For all but schall2016 the run used the value now in the record.

## c. Record corrected or commented after the run
"Case" is the evaluation case. Sizes come from GEOMETRY-RECHECK.md (reruns, not blind) unless marked "hand estimate".

| Paper | What the run used | What we now know | Effect on the result | Said in RESULT.md | Said in the case |
|---|---|---|---|---|---|
| mueller2019 | silicone in the wells only | 0.5 mm silicone layer over wells and metal | large: 2 of 23 becomes 23 of 23 | DIAGNOSIS.md and attempt 2 | MEAS-033, yes |
| wei2023, heater maps | 5.7e4 W/(m2 K) on the whole back face | refers to 48 of 64 mm2, so 4.28e4 | large: outer cells +5.7 to +27 %, inner +15.8 to +36 % | no | MEAS-034, yes |
| baghban2017 | named width taken as top width | made guide 245 nm at the top, 881 nm at the foot | large: centres from 60 to 70 nm too long to 35 to 50 nm too short, bands about double | lists the assumption, not the fault | MEAS-048, yes |
| malik2014 | trenches as long as the heater | they end 12 to 20 um before it in Fig. 8b (other device) | large: ratio at 70 um 1.40 to between 1.91 and 2.41 | lists the assumption, not the finding | MEAS-044, yes |
| schall2016 | rise and fall of a single step | 60 kHz square wave, detector cutoff 10 kHz | large: 6.11 to 2.97 us, filter assumed | attempt 3 | MEAS-045, yes |
| xu2020 | design gap 7 um | opening 5.5 to 6.2 um in the micrograph | large: voltage falls by 15 to 29 % | no | MEAS-009, yes |
| loi2018 | bare InP coupon | dielectric and gold over it, thickness not in the paper | rows fall by 5 to 16 % for 0.15 to 0.4 um of gold | lists the assumption, not the finding | MEAS-035, yes |
| goppl2008, fingers | short bar, then a step | taper of about 100 um, seen for 4 pairs | coupling +3 to +9 %, Q -6 to -15 % | lists the assumption, not the finding | MEAS-016, yes |
| zhu2019 | heater 1.0 um above the core | 0.87 um in the micrograph, block a trapezoid | plain +21 to +16 %, trenches +12.6 to +9.8 %, the two others by at most 1.3 points | no | MEAS-042, yes |
| sun2025 | graded time constant 7 us | the paper's own curve gives 5.3 to 5.6 us | -41 to -26 % against 5.6 us, inside the limit | no | MEAS-046, yes |
| laer2015 | straight 15 nm pillar, vertical walls | curved pillar, walls lean by 5 degrees | about 1.3 % at the 364 nm wire; no verdict changes | states the model shape, not the finding | MEAS-004, yes |
| cai2019 | graded calculated leakage, 1 um rib: 2 to 3 dB/cm, 2.5 used | read again as 3 +-0.5 | our 2.711 is -10 % instead of +8 % (hand calculation); limit 30 %, pass holds | says "2 to 3", a contour reading; not the new reading | MEAS-006, yes, in the note of the value |
| lin2022 | printed heated lengths, full turns | drawn heater covers 3/4 of a turn | none on our result | no | MEAS-040, yes |
| spinner1960, bar I-4 | 7.8495 g/cm3, middle of the range (key: 7.849) | 7.850 | 0.003 % on the frequency (hand estimate), limit 0.5 % | yes in general: densities change no error by more than 0.023 % | MEAS-013, same sentence |

For baghban2017, malik2014, schall2016 and sun2025 the correction is only a dated note in the record; the fields themselves still hold the old value, so `--compare` cannot show it. Real faults of ours are mueller2019 and wei2023, and a wrong assumption in baghban2017. The others are design against made device, a simplification, or doubt in the paper.

## d. Unexplained
| Paper | Input | Record | Blind file | Effect |
|---|---|---|---|---|
| xu2008a | radius range of the study | 1.1 to 1.5 um | 1.0 to 1.6 um | none on graded values, which are at 1.5 um |

The paper supports the blind file: Fig. 1 (p.4311) has seven points from 1.0 to 1.6 um. **Record corrected.**

## Records changed
- `M5/sun2016-emc-silicon-strip-heating.yaml`: 74 to 73 um, 196 to 195 um, locator, dated note.
- `N1/arreolalucas2016-plate-in-plane.yaml`: search range to 0.49, with date and reason in the line.
- `K4/lin2022-spiral-and-straight-switch.yaml`: 4 um named as centre-to-centre spacing; oxide conductivity 1.38 W/(m K); dated note.
- `K4/sun2025-sic-ring-heater.yaml`: upper end of the film conductivity range 471 W/(m K) with its source; dated note.
- `P3/xu2008a-si-ring-1p5um.yaml`: radius range of the study 1.0 to 1.6 um (Fig. 1, p.4311); dated note.
- `K3/krupka2006-silicon-dielectric-resonator.yaml`: quartz permittivity 4.435 with source, frequency and axis; dated note.

One dated line "Later finding, not blind" was appended to the RESULT.md of cai2019, xu2020, wei2023 (heater maps), zhu2019, sun2025 and lin2022; nothing above it changed. The regression manifest does not hold hashes of RESULT.md. The column "Said in RESULT.md" above shows the state before these lines.

## Open
Nothing.
