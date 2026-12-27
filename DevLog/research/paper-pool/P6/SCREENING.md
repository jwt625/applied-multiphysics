# P6 screening: carrier-based photonic devices

Date: 2026-12-26. Records are the YAML files in this folder. Paper ids are the photonics atlas reference ids.

## Funnel

| Step | Count |
|---|---|
| Component rows in topic (laser and SOA / photodetector / modulator / EAM) | 1337 / 785 / 293 / 70 |
| Papers behind them | 730 / 329 / 174 / 44 |
| With at least 3 metrics | 587 / 264 / 164 / 41 |
| No local text | 39 / 21 / 0 / 0 |
| Doping or geometry passages checked | about 155 papers |
| Read in part or at length | about 65 papers |
| Recorded | 36: 30 grade B, 6 grade C, 0 grade A |

Selection was by text search for stated doping, layer stacks and electrical data, so papers that give doping only in figures can have been missed. No simulation was run; every record has a hand estimate or a stated reason for not having one.

## Accepted, grade B, chunk 4 (13)

| File | Main target | Main limit |
|---|---|---|
| yoo2022-pn-junction-capacitance-resistance, yoo2022-pn-junction-phase-loss (one record until 2026-12-27) | efficiency, C, R, loss at 0 to 3 V | lateral straggle |
| (held privately) | phase to 5 V, line impedance and bandwidth | needs the graded profile |
| feng2010-offset-pn-phase-shifter | phase and loss of an offset junction | doping transition |
| cao2018-pn-two-wavelengths | one PN section at two wavelengths | doping transition |
| thomson2011-self-aligned-pn | phase to 7 V | junction position tolerance |
| littlejohns2020-self-aligned-pn-foundry | phase at nine biases to 9 V | rib width assumed |
| sia2022-pin-mzm-wafer-median | wafer-median efficiency, two layouts | doping to one digit; dip shift conflicts with the table |
| pantouvaki2016-ring-doping-pair | ring shift at two doping levels | see file |
| dong2010-ring-pn-with-heater | ring PN shift | see file |
| yang2014-cu-travelling-wave-mzm | line and junction | see file |
| oehme2014-gesn-pin-rc-bandwidth | RC-limited bandwidth against size | see file |
| fatema2026-ingaas-inp-sacm-cv | C-V plateaus | punch-through voltage not reproduced by the stated doping |
| timurdogan2017-si-dc-kerr-efishg | DC Kerr index, second-harmonic wavelengths | intrinsic width is the authors' simulated law |

The phase matching part of timurdogan2017 needs only the existing mode solver.

## Accepted, grade B, engine gap (17)

Transit or RC bandwidth: alasio2024, chen2019, hu2023-sidewall-doped-ge-pin, huang2006, lischke2021, piels2014, virot2017, wang2025, wun2017.
Avalanche: gundlapalli2022, shahin2025, xue2026, yanikgonul2022.
MOS accumulation: hsu2024.

## Grade C (6)

baehrjones2012 and watts2010 (hand estimate disagrees, junction detail missing), fard2017 (intrinsic region detail), chaisakul2014 (quantum wells), chakraborty2020 (implant profile moves the result by a factor of 2, stated by the authors), zaoui2009 (charge doping moves breakdown by 6 V; own model off by a factor of 2 in gain).

## Reserves, best first

| Paper id | Why not recorded |
|---|---|
| arabhavi2020 (10.1109/jlt.2020.3043537) | full layer stack and area sweep, but transit time depends on mobility of GaInAsSb and GaAsSb; three similar UTC cases exist |
| hu2023 (10.1364/oe.486947) | capacitance about twice a parallel-plate estimate; peaking inductor layout not given |
| jia2025b | junction position not stated |
| wang2025i | junction position and coverage not stated |
| khilo2012 | bias range not stated |
| dong2012a | doping only estimated |
| duan2012 | charge given as dose only |
| campbell1988 (10.1109/3.151) | layer table only in a poor scan |
| gehl2017a (10.1364/optica.4.000374) | peak doping stated, disk junction layout only as a colour map; 4.8 K data need incomplete ionisation |
| lischke2015 (10.1364/oe.23.027213) | intrinsic width after diffusion not stated |
| srinivasan2020a | same family as shahin2025 |
| martinez2016 | breakdown for eight widths (7.8 to 30.6 V), charge layer dose only as a range |
| jia2026a | slow-light grating with stated doping, junction position not stated |
| alexander2026 | breakdown for several profiles; see yanikgonul2021 below |
| koninck2025, gassenq2012 | series resistance with contact pitch; full GaInAsSb stack, no complete electrical target |

## Rejected

- Capacitance or breakdown several times the estimate from the stated structure: liao2011, zhang2014b, yanikgonul2021, baumgartner2020.
- Doping missing, dose only, order of magnitude only or in a colour map only: chen2016a, xiang2022, su2022, liow2009, kim2025a, fang2026, zeng2019, benedikovic2020a, fard2016, lin2022a, govdeli2025, nguyen2012, nguyen2013, szelag2019.
- Junction position unknown: wu2017a, you2008.
- Target dominated by parasitics, or bandwidth above the instrument limit: xu2019c, dong2017, gao2011, shen2016, ye2015.
- Controlled by defects, injection or lifetime: ozdemir2021, geis2009, preston2009, chen2009b, djordjevic2013, masini2001, su2011, pham2016, bao2026e.
- Avalanche profile unknown or breakdown fitted: zhu2017, li2015, vines2019, kramnik2024.
- Fitted by the authors: virot2014, babichev2025, juodawlkis2011.
- Structure outside the BRIEF rules: going2015, liu2009, watts2011, campenhout2007, lu1996, jiang2018, cheung2022, liang2022 (oxide thickness mismatch), mauthe2020, wen2022, nozaki2016, wang2015, matsuo2014, li2025p, zhang2017f, anthony2019.

## Not read (start here for a second pass)

- No local text: steckler2025, shen2021, taghavi2026, and the 60 papers counted above.
- Seen only by keyword search: chrostowski2019, ozdemir2020, ryckeboer2013, wang2025o, hamaguchi2018, he2024, stojanovic2018, absil2017, giewont2019, alloatti2016, de2020, assefa2010a, rogers2021, tol2017, chen2014b, chen2015f, wang2026h, soares2011, mohsin2014, yagi2017, clark2003, yasuoka2005, lischke2020, li2015b.
- Lasers and SOAs, keyword only: spott2016, luo2015a, lihachev2021, spiga2016, hazan2022, rombouts2024, wirths2015, zhang2017b, zhang2014e. The remaining laser papers were filtered by rank and not opened.

## Topics with no usable paper

- Laser threshold, L-I and SOA gain: none of the papers opened gives a complete stack with gain parameters that were not fitted.
- Single-photon detectors: dark counts and detection efficiency depend on traps.
- III-V quantum-confined Stark shift with a full stack; SISCAP with full doping; forward-bias injection modulators (lifetime unknown).

## Engine gaps, by records unlocked

1. Optical generation with small-signal or transient carriers: the bandwidth cases.
2. Heterojunction band offsets: Ge/Si and III-V cases.
3. Impact ionisation: gundlapalli2022 first, then yanikgonul2022, shahin2025, xue2026.
4. Bias-loaded transmission line: yoo2022, yang2014.
5. Quadratic field-to-index coupling: timurdogan2017, chakraborty2020.
6. Incomplete ionisation, Fermi statistics, quantum wells.

## Leads for other scouts

- P4 (heaters): dong2010e, pantouvaki2016, campenhout2007, jayatilleka2019 (doped rib heater), littlejohns2020 (8.4 and 19.4 mW per pi for strip and rib with a 200 um x 600 nm x 50 nm TiN heater; 54 and 69 kHz).
- P5 or RF: yang2014b (unloaded line), hu2023 (spiral inductor).

## Requests

- Supplement of 10.1364/optica.572859 (wang2025).
- Process parameters cited but not local: khilo2012 reference 45, pantouvaki2016 references 21 and 22, alasio2024 reference 32, huang2006 reference 6.
- Inductor layout for 10.1364/oe.486947.
