WARNING: this file contains answers. Do not read it before the run of the paper is finished and frozen.

# Third round: leaks removed, formula verdicts, inputs added

Written 2026-12-26 14:53 PST by the person who prepared the 23 new files. Second reading 2026-12-26 15:06 PST, last section. No simulation was run in either step. Removed items are also in the key files under `withheld_from_blind_copy`. The key also holds the targets as printed in the record (`targets_as_in_the_record`).

## Removed from the blind files

| File | Removed |
|---|---|
| ryu2012 | authors' 61 MPa at mid-span; sign target "below -50"; 50 to 60 MPa outside the last via; copper yield results; 112 MPa remark at the side faces |
| sun2016 heating | all six heights of the warpage curve; effect of the silicon direction |
| stanfield2019 | clamped device 204 MHz; dips near 8 MHz; power law in the overhang; optical and displacement targets |
| sabatier2024 | 1.77 nH at 2.5 GHz for LB; third coil with its formula values; signs and sizes of the ring-rule effect |
| wendel2019 | permittivities 148.4 and 151.7, calculated back from the frequency; fitted penetration depth; mode 17; percent effects of the open inputs |
| malik2014 | context ratios at 210 and 280 um; oxide-removed data; spreading length; authors' COMSOL curves |
| sun2025 | authors' 12 and 24 pm/mW and 26.8 pm/K; power range to 200 mW |
| schall2016 | 22 mW per free spectral range of 7.2 nm; remarks on the direction of errors; power range 0 to 15 mW |
| kim2020 | 2.5 and 2.1 mW; pole at 116 Hz; 37.9 Hz; step times; result with nominal inputs |
| densmore2009 | authors' 6.1 and 31 mW, 0.67 K, 1.82e-4 1/K; the one-sided limit, which names the direction of the error |
| lin2022 | authors' 9.0 and 22 mW; voltages with resistances (they give the powers); 59 percent |
| seo2025 | authors' 48.6 and 69.6 mW; 5 to 7 mW probe loss; "expect the 2D value to be low" |
| zhu2019 | title ("improved"); size and sign of the block effect; authors' simulated powers; speeds |
| sacher2014 | title; authors' -1.0 dB and 82 nm; "simulation expected equal or better"; paper window 1460 to 1580 nm |
| xu2021 | limit text with the slope 2.0; "20 nm per 10 nm"; laser window 1510 to 1600 nm, which ends at the answers; -3.69 dB at 1550.53 nm; W1 trend |
| besse1994 | position of the zero loss (1.52 um, 18.0 um); bound of 1 dB on the imbalance; authors' bandwidths |
| baghban2017 | 4.77 nm; saturation at 27 dB; trend of the centre; band widths for both width definitions; 76 dB/cm |
| boes2019 | authors' onset 1510 nm and 2.2 nm/nm; 690 nm film; laser range from 1.46 um; "no TM step" |
| kitoh1995 | products of best offset and radius; TE rows at 15 mm; difference between TE and TM |
| soldano1994 | arm lengths 1.5 to 2.0 mm; authors' index shift, "TE shift is zero" and losses |
| guha2013 | title and file name with "athermal"; "drift must change sign between 150 and 250 nm"; authors' COMSOL curves |
| renaud2023 | title "Sub-1 Volt"; third target of the record (COMSOL); voltages of the trace extrema; sibling results |
| nelan2022 | authors' 3.3 V cm, 1.88 and 2.14; index with fluid; 50 ohm design aim |

## Judged not to be leaks
- kim2020: lag of 90 deg at 500 Hz is the calibration input. The graded points lie on both sides of it.
- boes2019: 25 nm averaging range. It equals the measured range (1.46 um to onset), but no wavelength is named.
- besse1994: the width scan at 1.52 um and the wavelength scan at 18 um are inputs. A reader may guess that they are the best points.
- sacher2014, xu2021: model scan 1400 to 1700 nm is centred on 1550 nm, 14 nm from the sacher2014 answer. The rule is to extend the scan if the peak is at an end.
- baghban2017: model scan 1350 to 1750 nm is centred on 1550 nm, equal to one of the two centres. The period and index decide the result, not the scan.
- Titles kept: densmore2009 "low power", xu2021 "high-performance", nelan2022 "ultra-high extinction" give no value.
- im2020: the measured band 1530 to 1630 nm is needed for the steering range. The maximum lies near one end of it.

## Limits
- densmore2009 spiral: record -25 to +10 percent. The blind file says 25 percent either way and names one more condition. After the freeze, an error above +10 percent is a fail.
- xu2021: same numbers as the record, 0.15 nm/nm and 15 nm, without the value of the slope.
- kitoh1995: the record says 0.03 dB below and 15 % above 0.6 um. At 0.6 um itself the stricter 15 % is used.
- zhu2019: the sign of the block effect is a graded target in the record; here it is reported only, because naming it would tell the answer.
- besse1994: the bound on the imbalance is in the key only.
- Ratios and corrected values of measured data are marked `measured` in the keys, because the compare step shows any other word as computed.

## Which simple formulas already meet the limits
From the sanity checks of the records, not recalculated here. "Yes" means the run tests the setup more than the solver.

| Paper | Formula |
|---|---|
| ryu2012 | array estimate 56 MPa against 70 and 63: yes, narrowly for the first span |
| sun2016 | two-layer beam: yes |
| stanfield2019 | cantilever 9 against 7.26 MHz: no |
| sabatier2024 | octagon formula: yes for both. Own ring sum at 3 um: LA +2 %, LB +17 % (limit 15 %) |
| wendel2019 | conformal line formula 0.711 against 0.754 GHz: yes. An isotropic 130 also passes, so the test of anisotropy is weak |
| malik2014 | fin clamped at its ends 2.63 and 1.46 against 2.42 and 1.42: yes |
| sun2025 | slab spreading estimate 9.9 and 20 against 11.7 and 21.6 pm/mW: yes, both low |
| schall2016 | strip estimate up to 0.30 against 0.33 nm/mW: yes at its upper end |
| kim2020 | strip estimate with nominal inputs: no |
| densmore2009 | disc estimate: close to the limit, low |
| lin2022 | straight: yes; spiral about 20 percent low: yes |
| seo2025 | 49 against 54.7 mW: yes for type 1; not estimated for type 2 |
| zhu2019 | line source 15.5 against 15.1 mW: yes for the plain device; not estimated for the others |
| sacher2014 | phase match gives only a plausible index: no estimate of the targets |
| xu2021 | average index 1551 nm at the middle period; slope 1.88 against 2.0: yes |
| im2020 | all four targets: yes |
| besse1994 | beat length 1067 against 1060 um: lengths agree; losses follow from the authors' formula |
| baghban2017 | centres need plausible indices: no estimate of the widths |
| boes2019 | effective-index estimate gives the authors' 1510 nm: yes against 1485 nm at 40 nm |
| kitoh1995 | Gaussian overlap at 40 mm: yes at 1 um offset |
| soldano1994 | planar stack 1.81 against 1.76 mm: yes; TE loss 1.86 against 2.1 dB/cm: yes |
| guha2013 | full confinement 0.07 to 0.08 against 0.088 nm/K at 450 nm: yes; narrow guides: not estimated |
| renaud2023 | needs the overlap factor 0.63: no closed formula |
| nelan2022 | needs the overlap factor 0.31: no closed formula |

## Inputs added or changed against the records
- ryu2012: averaging range 30 um in the middle of the 40 um span; via positions confirmed on the page image of Fig. 6.
- stanfield2019: AlN as an isotropic layer, E 283 GPa and nu 0.287, from the constants of tsubouchi1985 with free normal stress; upper oxide only on the ring mesa (Fig. 2b).
- soldano1994: the reference arm is the bare ridge (Fig. 2).
- lin2022: 4 um is the pitch of the passes, not the gap (radii 24, 28, 32 um in Fig. 1c; heated lengths are 2 x 3.14 x radius). Heater length 175.84 um on the middle radius, 200 um for the straight device.
- malik2014: trench width 5 um and 100 um of substrate were choices; replaced in the second reading.
- xu2021: air above the grating is stated in the paper; order of ridges and trenches from Fig. 1(d).
- sacher2014: each gap lies on the waveguide side of its tooth; direction of the fibre tilt (Fig. 2c).
- kitoh1995: offsets are taken toward the centre of curvature; the doubling at the middle junction is inferred.
- Wafers without a stated thickness: 300 um of silicon, half width 500 um.
- Stand-ins without a source at the first reading (see the last section): heat capacity of the carbide film (sun2025, silicon value), HSQ conductivity (schall2016), permittivity of the nitride film (nelan2022, oxide value).

## Faults found in the records (not changed)
- renaud2023: the third target, an RF phase index, was computed with COMSOL and must not be a target.
- lin2022: "gap between spiral passes 4 um" is a pitch.
- malik2014, guha2013: the figures with the measured points also hold COMSOL curves; the records do not warn about it.
- xu2021, guha2013, densmore2009, seo2025, sacher2014: the limit text states the answer or the direction of the error.
- seo2025, stanfield2019, zhu2019, wendel2019, lin2022, schall2016, densmore2009, renaud2023, nelan2022: several numbers in one text field; the compare step cannot read them. The keys have them split.
- xu2021, sacher2014, boes2019: the study line gives the wavelength window of the paper, which narrows down the answer.
- Record ids differ from the source folders: sun2025 (sun2025a), dong2010 (dong2010a), lin2022 (lin2022c), xu2021 (xu2021c), sacher2014 (sacher2014b).
- guha2013: blind file and key have a neutral name, so a search by record name will not find them.

## Second reading, 2026-12-26 15:06 PST

All 24 blind files, keys and records were read, and the inputs were compared with page images of every paper. Limits and grades are unchanged. The 23 new files pass `make_blind.py --check`, and so does im2020.

### Hints found that the first reading left
| File | Hint | Change |
|---|---|---|
| kitoh1995 | the 15 mm scan had one extra point at 0.5 um, a finer step just at the minimum | point removed from blind file and key target, kept under `withheld_from_blind_copy` |
| sacher2014 | definition "for a flat top, the middle ..." tells the shape of the spectrum | same rule without the words on the shape |
| besse1994 | "the key gives a bound" on the imbalance | removed |
| densmore2009 | "signed error of every spiral point" cannot be known to a runner and points to a one-sided error | replaced by the power at every length |
| im2020 | scan 1530 to 1630 nm ends 5 nm from the measured maximum (1535 nm) | scan 1480 to 1680 nm with a written rule for the extremes |

### Inputs corrected
| File | Before | After |
|---|---|---|
| lin2022 | silicon film beside the guides missing | 220 nm film from about 2.2 um off the outer guide axis (Fig. 1e, 1f); sensitivity without it |
| densmore2009 | 59 wires evenly spread; reference plane of the oxide not stated | centre wire and 29 per side from 8 to 64 um (Fig. 3b); total oxide 3.5 um counted from the wire axis (Fig. 3a) |
| renaud2023 | 1 um oxide above, plane not stated, metal could be read as covered | oxide between the electrodes, top 1 um above the slab, bare metal (Fig. 1c) |
| sun2025 | flat oxide could be assumed; heater range 1.9 to 2.5 um | conformal oxide (Fig. 1a); range 1.5 to 2.5 um; heater ring open at the bus |
| malik2014 | trench 5 um, substrate 100 um | trench 2.4 um (Fig. 10a); substrate 200 um high and 400 um wide (p.28480) |
| nelan2022 | nitride permittivity 3.9 | 7.0, range 3.9 to 7.5 |
| schall2016 | HSQ only with a flat top | second shape as sensitivity (Fig. 1c) |
| zhu2019 | block 0.89 um high only | second geometry with the printed 1.0 um as sensitivity |
| xu2021 | incomplete etch of the narrow trenches not mentioned | listed under `missing`, no depth given in the paper |
| guha2013 | all widths at 1550 nm | sensitivity at 1540 and 1610 nm |
| sun2016 | one temperature step | 75 K as sensitivity |
| besse1994 | section not described | ridge down to the top of the core (Fig. 3) |

Key changed: sun2016 uses the heights printed in Fig. 4.34 (195 and 122 um, change 73 um). The record has 74 um from a reading of Fig. 4.35. The two points between change from 24 and 48 to 23 and 47 um.

### Geometry compared, no difference
ryu2012, stanfield2019, seo2025, sabatier2024, wendel2019, kim2020, boes2019, soldano1994, kitoh1995, baghban2017, guha2013, im2020, nelan2022.

### Sources
- Silicon carbide conductivity: Qian, Jiang, Yang 2017, Table 1, doi 10.1016/j.mtphys.2017.12.005. Bulk 4H, in-plane 471 and 444 W/(m K). No value for a bonded film found; 370 stays an assumption. The record puts the effect of the range within 13 %, below the limit of 20 %.
- Silicon carbide heat capacity: NIST-JANAF table C-100, alpha-SiC, 26.93 J/(mol K) at 300 K. Density 3170 kg/m3 is a handbook value without polytype.
- HSQ conductivity: Costescu et al. 2002, doi 10.1103/PhysRevB.65.094205. The paper was not read and no number is taken from it. 0.8 W/(m K) is assumed, range 0.3 to 1.4. The record puts the effect at about 5 %, below the limit of 25 %; that figure was for a narrower range.
- Nitride permittivity: Bergmann et al. 2025, doi 10.1109/TMTT.2025.3558477, 7.0 +-0.1, another film.

### renaud2023
The value computed with COMSOL is in neither file; only the key mentions, without a number, that it was left out. The remaining targets are measured.

### Left in on purpose
- besse1994: the scans run through the best point of the paper. They are the measured points.
- boes2019: averaging range 25 nm, as judged above.
