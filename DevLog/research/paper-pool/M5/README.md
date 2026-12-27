# M5: package mechanics, thermal and material-data papers

Read 2026-12-26. Thirteen papers, ten records (one added 2026-12-26 after the check), `observations/` with material and interface tables. No engine run was made; the checks named in the records are formulas or short scripts of ours.

## Result

Papers were read interleaved, so only the total was timed: 15 minutes (13:24 to 13:39 PST), 1.1 per paper on average; minutes per paper are N/A.

| Paper | Record | Grade | Readiness | Main missing input |
|---|---|---|---|---|
| yang2021 | yang2021-silicon-epoxy-dcb-stiffness | B | now (elastic slopes), gap (fracture) | exact crack length, silicon direction |
| fernandes2019 | fernandes2019-dcb-bondline-compliance | B | now (elastic slopes), gap (fracture) | crack length on the elastic part (40 to 43 mm read near the peak load); shown, not graded |
| sun2016 | sun2016-emc-silicon-strip-heating | B | now below 100 C, gap for the full curve | silicon direction (112 GPa stated) |
| sun2016 | sun2016-emc-silicon-strip-cooling-rate | B | gap (viscoelasticity) | the same |
| wei2023 | wei2023-hot-spot-chip-conduction | B | now | local heat transfer coefficient |
| wei2023 | wei2023-hot-spot-maps-array-cooler | B | now | heater map of the second case (104 cells drawn, 127 stated) |
| lundh2019 | lundh2019-gan-hemt-transient-heating | C | now for conduction, source assumed | transition layer resistance, heated length |
| huntley2019 | huntley2019-glass-steel-seal-stress | C | gap | all material properties, shell size |
| bigl2017 | bigl2017-copper-on-silicon-curvature | C | now | none; the measurement contradicts linear elasticity by 1.26 and 1.8 |
| wyatt2015 | wyatt2015-aluminum-epoxy-strip | C | now | coating thickness per run, exact length |
| casson2004 | data only | usable | - | composition, drive frequency; no r22, r51 or permittivity |
| qian2017 | data only | usable | - | none for 4H; 6H conductance is inconsistent |
| gu2021 | data only | usable, rates only | - | one stress, so no stress exponent |
| narumanchi2008 | data only | usable | - | none |
| lee2021 | data only | few points usable | - | compound name; Table 1 contradicts Fig. 5.9 |

Count of the record files after the corrections of 2026-12-26: 10 records; grade B 6, C 4; readiness now 8, gap 2. Each changed record ends with a dated line under `changes`.

## What a formula already passes
- Input tests: sun2016 heating between 25 and 100 C (74.9 against 74 um).
- Solver tests: yang2021 (rigid-bond beam formula +41 and +19 %), wei2023 (one-dimensional formula wrong by a factor of 7; a Fourier series passes the peak, +6 %).
- Weak: fernandes2019 (simple beam +13 to +41 %, foundation beam -20 to +2 %, shown, not graded).
- wei2023 maps of chapter 7: a Fourier series passes the largest peak of the first map; the one-dimensional formula is wrong by a factor above 4.

## LiTaO3 modulator record (lin2025-copper-damascene-tflt)
Partly unblocked. Casson gives r33 = 27.1 and r13 = 6.84 pm/V at 1558 nm. They are free (constant stress), quasi-static values: not for the RF line. The stated 2 % is precision, not accuracy, and r13 carries a 2 % inconsistency. `materials/litao3.yaml` has neither these nor a permittivity. Still missing: permittivity (unclamped for the low-frequency voltage, clamped for the RF line) and conductor loss.

## Correction to the brief
The Wyatt report is not collected in `materials/observations/underfill-fp4526`: that table is Henkel FP4526 from other sources. Wyatt measured Zymet X2821 and an EPON 828 / D-230 epoxy with alumina. A few rows are now in `observations/`.

## Other experiments, no record
- yang2021: critical energy release rate against rate and mode mix (needs fracture).
- fernandes2019: peak loads and fracture energy for five bond lines (needs fracture and plasticity).
- wei2023: lidded against bare package (0.45 cm2 K/W). The conductivity of the interface material is called calibrated and 80 um / 1.9 W/(m K) gives 0.42 by one division: input test. Chapter 9 gives 90 um for the same layer. Chip without coolant: the board coefficient was fitted to that test. Jet cooling itself needs flow.
- wei2023, 23 mm die: temperature against flow, needs flow.
- lundh2019: second transistor pair, normalised curves only.
- huntley2019: single-pin header, disagrees with the model of the authors.
- sun2016: moisture swelling and chemical shrinkage, property tests. lee2021 chapter 6 and narumanchi2008 inverter: simulation only.
- wyatt2015: the X2821 strip, coating thickness not stated.

## Errors found in the papers
- sun2016 Table 2: the column headed G sums to 29.0 GPa, the Young modulus. Eq. 4.9 does not reproduce the plotted shift factors.
- lee2021 Table 1: the column headed G sums to 27.2 GPa, against 8.7 GPa for G and 22 GPa for E in Fig. 5.9; its main relaxation times are near 1e5 to 1e6 s, against about 1 to 100 s in the figure. The table is not collected.
- gu2021 Table II: activation energies for the fine and medium samples are not reproduced from Table III (all temperatures: 20 and 14 kJ/mol against 44 and 47 printed). Low range 32 and 32 against 34 and 41. Use the rates.
- qian2017: 6H conductance 128 in Table 1, about 145 MW/(m2 K) at 300 K in Fig. 4; the text says 40 % anisotropy, the table gives 31 %.
- casson2004: r13 at 632 nm is 2 % below what its own scaling gives.
- narumanchi2008: 23.5 um in Table 2, 25 um in text and figures.
- wei2023 chapter 7: the second map draws 104 heated cells, the text states 127.
- wyatt2015: rubbery shear modulus in Appendix A printed in GPa, must be MPa.

## Material rows
| Table | Rows | Source |
|---|---|---|
| litao3 (r33, r13 at four wavelengths) | 8 | casson2004 |
| sic-4h (k at room temperature, four curves 250 to 450 K) | 8 | qian2017 |
| sic-6h (two rows are curves 250 to 450 K) | 4 | qian2017 |
| sac305 (secondary creep rate at 30 MPa) | 19 | gu2021 |
| emc-sun2016 | 4 | sun2016 |
| emc-lee2021 | 7 | lee2021 |
| underfill-x2821 | 8 | wyatt2015 |
| epoxy-epon828-d230-al2o3 | 8 | wyatt2015 |
| interfaces copper--copper (six greases; the six intercepts are now `R_th_joint` at zero thickness, both faces) | 24 | narumanchi2008 |
| interfaces aluminum--sic-4h, aluminum--sic-6h | 4 | qian2017 |

New property names: `creep_rate_secondary`, `E_relaxation`, `G_relaxation`, `K_relaxation`. New ids: sic-6h, emc-sun2016, emc-lee2021, underfill-x2821, epoxy-epon828-d230-al2o3.

## Engine additions by gain
1. Linear viscoelasticity with time-temperature shift: both sun2016 records; also needed by huntley2019 and wyatt2015.
2. Energy release rate and a cohesive zone: yang2021 and fernandes2019 fracture data.
3. Thermal boundary resistance and temperature-dependent or directional conductivity: lundh2019, use of the qian2017 and narumanchi2008 rows. The heat module takes one scalar conductivity per cell.
4. Creep: use of the gu2021 rates.

## Not checked
- wei2023: only the contents and the pages listed in the record were read; no search for errata. Chapter 7 was read in full on 2026-12-26; chapters 3, 6 and 10 were not read.
- sun2016: moisture part (PDF 115 to 128) read in part; other chapters by search only. lee2021: PDF 62 to 96 read, the rest by search.
- Journal version of casson2004; supplement of yang2021; the data archive of fernandes2019 (empty locally).
- Curve values were read by eye except the fernandes2019 slopes, which were traced. No second reader.
- A word search of all thirteen texts found no notice about text and data mining; no licence was looked up online.
- No record was run in the engine.
