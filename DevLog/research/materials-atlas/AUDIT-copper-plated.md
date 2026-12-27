# Audit: plated copper observation table

2026-12-26, independent check. Scripts in this folder: `audit_copper_plated_figures.py` (re-reads the vector figures of the Vienna thesis), `audit_copper_plated_checks.py` (calculations). Table not edited.

**Result: all 251 rows compared with their source, so no random sample was needed. No wrong number, sign, unit or temperature found.** 214 rows were checked against page images or vector drawings, 37 against the text of the source only (listed at the end). Errors are in labels, definitions and locators: 0 high, 12 rows medium, 53 rows low.

| Re-read from figures | Rows | Largest difference |
|---|---|---|
| Residual stress, thesis Fig. 6.13 (vector) | 43 of 43 | 1.4 MPa; stated 3 to 5 |
| Roughness, thesis Fig. 5.30 (vector) | 22 of 22 | 0.1 nm; stated 0.4 |
| Film conductivity, islam2024 Fig. 3a | 10 of 10, by eye | about 2 W/(m K) |
| Via and film stress, zero crossings, jiang2014 Fig. 9 | 13 of 13, by eye | within the stated 15 MPa and 8 K |
| Resistivity loh2003, pulse-plated stress marro2016 | 15 of 15, by eye | 0.01 uohm cm; 1 MPa |
| Stress-strain curves | 7 curves, about 3 points each, by eye | within the stated error |

xi2024 and marro2016: **verified.** The full article pages (PMC11649699, PMC5321208) and the marro2016 Fig. 10 image agree with all 12 rows.

## Disagreements
**(a) Modulus 29-85 GPa (tensile) against about 140 (indentation). Low values are not the elastic constant of dense copper: likely. Cause for the two image-strain studies: unresolved.**
- 140 is partly a different quantity. The 136.4 GPa of stan2025 is E/(1-nu^2), so E is about 120 GPa. The same group's instrumented indentation gives 116 GPa (stan2026, not in the table), so E about 102.
- Films on silicon are near bulk: gan2005 biaxial 164 GPa gives E about 107; the thesis slopes of 2.0 to 2.5 MPa/K give about 90 to 113 (our conversion, nu 0.35, expansion difference 14.4e-6 /K).
- Freestanding plated films in a bulge test: "No modulus deficit is observed" (Xiang, Tsui, Vlassak 2006, 10.1557/jmr.2006.0195, abstract only).
- Texture cannot explain values below about 67 GPa, the softest crystal direction (constants from memory, not re-sourced).
- tamakawa2007 (29 GPa): rig and porous grain boundaries, likely. Its rolled foil gives 86 GPa in tension but 125 by indentation; the authors blame weak columnar boundaries.
- read2004b (72-82) and ono2014 (64) measured strain by image correlation, so grip compliance is not the main cause. Read's group reports a film "clearly not fully dense" and suggests anelastic grain boundaries; scatter is up to 40 GPa. Ono's plated nickel is also about 40 % low, while its thick plates read correctly, which points to a thin-specimen error or a common plating effect.

**(b) Stress-free temperature 66.5 C against 102-367 C. Different definitions: shown.**
- Origin found: S. McCann, PhD thesis, Georgia Tech 2017, Table 29 (p.157), "determined through birefringence measurements". It is the reference temperature used with elastic copper (E 117 GPa, nu 0.34, 17e-6 /K) on glass. The thesis (p.68, printed there as 66 C) calls it "entirely empirical". Its process tables anneal copper at 180 C for 30 min.
- The 102-367 C values are the zero crossings on cooling from 200, 350 and 400 C on silicon; they follow the last peak temperature.
- The two agree once treated alike: thesis films cycled to 200 C carry 92 to 150 MPa, which an elastic model reproduces with 62 to 100 C.
- Using 300 to 367 C in an elastic film model overstates stress, because the film yields on cooling.

**(c) Conductivity 367-370 (films) against 70-90 W/(m K) (redistribution wires). Not intrinsic copper: likely. Mechanism: unresolved.**
- 70 to 90 would need 8 to 10 uohm cm (Wiedemann-Franz). Aged 1 um plated films in this table have 1.92 to 1.96, which gives 371 to 379.
- The wires are about 1 um thick and the spot about 1.7 um. At 1 to 10 MHz (our assumption; frequency not found in the source) heat reaches 2 to 6 um in copper, so interfaces and dielectric below or beside the wire probably enter. Nothing read says that this dielectric is a polymer. No wire resistivity is given.
- The via value (72) has the same weakness: 2.2 um via, 1.7 um spot.

## The model input 172.38 MPa / 1034.2 MPa
**Rounded US-unit handbook input: supported by two open theses and the arithmetic. Original measurement: not found.**
- 25 ksi x 6.895 = 172.375 and 150 ksi x 6.895 = 1034.25.
- P. Gupta, MS thesis, Georgia Tech 2004, Table 3.5 (p.32): same pair, credited to "CINDAS Database, 1995", with E 103.42 GPa, which is 15 000 ksi. Its nickel table uses the same 1034.2 MPa, so the tangent modulus looks like a generic placeholder.
- K. Tunga, PhD thesis, Georgia Tech 2008, Table 6.11 (p.83): same pair for copper pads, credited to Iannuzzelli, Proc. 41st ECTC, 410-421 (1991), a plated-through-hole paper (not read). Lee et al. 2025 (10.1109/tcpmt.2025.3614186) lists Tunga among its table sources; Godbole 2026 lists Lee.
- Measured rows instead: annealed foil and glass via 107 to 131 MPa, the foil with a tangent of about 1200 to 1700 MPa between 2 and 10 % strain; unannealed 2.6 um film 234 MPa at 25 C and 184 at 150 C, almost no hardening. 172 MPa lies between the two states and describes neither.

## Defaults
| Form and state | Fit | Range, condition |
|---|---|---|
| Dense copper, all forms: E, nu | bulk 123.5 GPa, 0.35 (`copper.yaml`): collector's proposal supported | E 102 to 124; for a film on a wafer prefer the biaxial fit of gan2005; nu measured once, 0.31 +- 0.09 |
| Expansion | 17.1e-6 /K, 21 to 399 C | one bath without low-expansion additive |
| Film 2.6 um, no anneal stated, yield | 234 MPa at 25 C, 201 at 100 C, 184 at 150 C | +-13 to 22; offset not stated; nearly perfectly plastic; not above 150 C |
| Foil 20 um, 250 C anneal, yield | 107 to 131 MPa (0.2 % offset) | ordinary bath only, not nanotwinned |
| Through-glass via, 420 C anneal, yield | 123 MPa (0.2 %) | 113 to 135; through-silicon via 75 to 167, no single default |
| Resistivity, 1 um, aged at room temperature | 1.92e-8 to 1.96e-8 ohm m | freshly plated 2.29 to 2.42; use bulk for thick annealed copper |
| Conductivity, film 0.6 um and thicker | 367 to 370 W/(m K) | +-28; thinner films by thickness row |
| Stress-free temperature, trace on glass | 66.5 C | only as the reference of an elastic model with E 117 GPa and 17e-6 /K |
| Residual stress on silicon | thesis rows by thickness and peak temperature | 33 to 269 MPa, no single value |

**Must not be used as defaults:** tensile moduli 29-85 GPa; 172.38 / 1034.2 MPa (keep only to reproduce those papers); indentation yield 640 and 830 MPa; the xi2024 pair 74.6 MPa / 0.514 outside its own power law; stress-free 102-367 C without the thermal history; k 70-90, 72 and 127; Rogers foil resistivity 1.62-1.66 (below pure copper); as-plated or nanotwinned foil yield 412-748 for ordinary wiring; alpha 8.8e-6 (contains permanent shrinkage); the stress-strain curves without removing the elastic part.

## Republishing
- **Rogers 92-243 (20 rows): settle before a push.** The website terms grant personal use only and forbid copying or distributing the materials. The electrodeposited half of Table 2 is copied except elongation, plus 13 values of Table 1.
- Vienna thesis: no licence found; two complete figures (65 points) are the largest extract.
- gan2006: the whole fitted column of Table I (10 values), publisher copyright.
- chen2026foil: Tables 1 and 2 nearly whole, but CC BY 4.0: fine with citation. guo2026: arXiv non-exclusive licence, no reuse right; 3 values.
- Terms of the other sources were not read one by one.

## Exact corrections
| Severity | obs_id (prefix `copper-plated--`) | Correction |
|---|---|---|
| medium | `T_stress_free--007` | `basis` fitted, not measured; `fitted_to`: glass birefringence, elastic copper with E 117 GPa, nu 0.34, 17e-6 /K; note the origin, McCann thesis 2017 p.157 |
| medium | `sigma_y--034`, `E_tangent--001` | note: 25 ksi and 150 ksi; the same pair is credited to CINDAS 1995 (Gupta 2004) and Iannuzzelli 1991 (Tunga 2008); not a measurement of redistribution copper |
| medium | `sigma_y--012`, `--013`, `--014` | the 0.2 % offset is stated only for the (110) foil; these three equal the curve peak within 10 MPa. Method: "yield definition not stated for this foil" |
| medium | `k--003` | note: effective value; spot, interfaces and dielectric may enter; implies 8 to 10 uohm cm |
| medium | `stress_strain--002`, `--003` | the first point after zero is at 0.6 % strain, past yield, so the elastic rise is lost (chord 24 and 18 GPa). Add points below 0.6 % or start the curve there |
| medium | `sigma_y--031`, `--032` | the source defines its 0.2 % offset as the stress at 0.2 % strain, and its curves have a slack start; note the unclear definition |
| medium | `M_indentation--001` | note: E/(1-nu^2), so E is about 120 GPa; the same group's instrumented indentation gives 116 GPa (stan2026): add that row |
| low | `Rq_surface--025` to `--037` | locator p.4 Table 1, not p.3 |
| low | `Rq_surface--025`, `--026`, `--027` | "PTFE and TMM laminates" is too broad: other PTFE groups in the table have 1.5 to 3.0 um; name the RO3000 / RT/duroid / TMM group |
| low | `Rq_surface--001` to `--022` | method: digital holography microscope, 0.5 x 0.5 mm, mean of 15 readings (p.76) |
| low | `k--001`, `--002`, `--003` | locator p.2 |
| low | `k--013`, `rho_e--005`; `k--009`, `rho_e--003` | plotted error bars are about 14 (3.8 %) and 10 (3 %), not 6 (2 %) |
| low | `sigma_residual--055` to `--063` | `uncertainty_origin` reading: the bars were read from the plot; no statement of their meaning found |
| low | `sigma_y--028` | 7.85 is the population form; the sample form is 8.6 |
| low | `E--008` | note: Poisson ratio used in the conversion not stated |
| low | source `huang2013wien` | thesis is dated November 2012; the year column is right, the id is misleading |
| low | source `guo2026` | licence: arXiv non-exclusive distribution |

## Not checked
- Source text read, page image not viewed (37 rows): zhang2010, hu2014 (abstract), bigl2017, stan2025, stan2026, guo2026, li2020b, xi2024, tamakawa2007, godbole2026, thesis initial stresses and slopes, `rho_e--008`, `sigma_y--033`.
- Primaries behind the secondary rows (Gu 2013, Gebrael 2022, refs. 23-24 of jiang2014); McCann's journal paper; Iannuzzelli 1991; the CINDAS entry; two older Georgia Tech theses (access refused); full text of Xiang 2006 (a third-party copy was refused and not pursued).
