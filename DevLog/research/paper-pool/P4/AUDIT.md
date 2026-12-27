# P4 audit: records against source papers

Date: 2026-12-26. Fresh-context audit of the 11 records in this folder. Records were not edited. No simulation was run. "Estimate" marks my own hand calculation; everything else is from the paper at the page or figure given. "Figure read" values carry my reading error.

Severity: blocker = a simulation built from the record would be wrong; major = changes the grade, the tolerance or the pass/fail meaning; minor = fix when convenient.

## 1. Verdicts

| Record | Grade in record | Verdict | Grade after audit | Blocker / major / minor |
|---|---|---|---|---|
| (held privately) | B | correct with changes | B | 0 / 1 / 5 |
| hosseini2015-pzt-stress-optic | B | correct with changes | B | 0 / 0 / 5 |
| jacques2019-tin-and-doped-si-heaters | B | correct with changes | B, only after the blocker is fixed | 1 / 2 / 5 |
| pruessner2016-microbridge-index-tuner | B | downgrade; merge with the P3 record | C | 0 / 4 / 4 |
| raghunathan2010-athermal-polymer-clad | B | correct with changes | B | 0 / 1 / 2 |
| rios2022-sb2se3-phase-shifter | B | correct with changes | B with 25 % tolerance; C at 15 % | 0 / 2 / 4 |
| seo2025-soi500-heater-slab | A | downgrade | B | 0 / 5 / 1 |
| stanfield2019-aln-ring-modulator | B | downgrade; split | C for GHz/V, B for mechanical frequency | 0 / 1 / 6 |
| sysak2011-hybrid-laser-thermal-impedance | C | confirmed | C | 0 / 0 / 4 |
| yong2021-suspended-sin-visible-heater | B | correct with changes | B | 0 / 2 / 4 |
| zhu2019-aln-block-heater | B | correct with changes | B | 0 / 2 / 5 |

No record is rejected. No record remains at grade A.

## 2. Findings that apply to several records

**X1, major. Transient targets are optical transmission, not temperature.** Records: jacques, seo, yong, zhu. The times are taken from the output of an interferometer. Over a full pi swing, transmission is a nonlinear function of phase. For a single-exponential temperature, the 10-90 % time is 1.36 tau in transmission and 2.20 tau in temperature, and the 63 % point falls at 0.88 tau (estimate; swing between the two transmission extrema). Comparing a temperature time directly with the measured time can therefore be wrong by about 38 %, more than the 20 to 25 % tolerances.
Swing: jacques between the first two extrema (p.10466); seo 0 to V_pi; yong about 0.24 pi (estimate from the drive on p.10), so nearly linear; zhu not stated.
Add to every transient target, field `definition`: "extracted from interferometer transmission; compute T(t), convert to phase, then to transmission over the stated drive swing, and take the time from that curve".
Engine: transient heat runs now, but the thermo-optic coupling uses only the last heat step (`packages/physics/src/couplings/photonic.ts`), so this conversion is a post-processing step outside the engine.

**X2, minor. `in_repo` is used inconsistently.** AlN is false in stanfield and true in zhu; the library entry has n only, so neither k nor stiffness is available. InP is false in sysak although an n-only entry exists. TiN and LPCVD nitride have k = N/A in the library. Replace the flag with the available properties, for example "in_repo: n only".

**X3, minor. Paper-simulated values are often left out.** They are useful as code-to-code targets with `basis: paper_sim`:
- jacques: P_pi 32.2 mW (TiN), 25.5 mW (N++).
- zhu: P_pi 18.0 / 14.5 / 16.9 / 24.2 mW and rise + fall 11.7 / 11.1 / 11.6 / 13.1 us, for no block and for blocks 1, 2 and 5 um wide (p.2). None of these has a trench.
- yong: average heating 8.9 K at 1.19 mW; P_pi 0.91 / 1.03 / 1.17 / 1.27 mW.
- seo: P_pi 48.6 and 69.6 mW; crosstalk 0.029 and 0.041 pi; times 7.81 and 7.11 us.
- raghunathan: the fit lines in section 3.5.

**X4, engine readiness.** Checked in source: the heat solver takes one scalar k per cell; there is no thermal contact resistance; there is no elastic to em-modes stress-optic coupling (photoelastic terms exist only in the eigen-only optomechanics path); piezo supports 3D and plane strain, not axisymmetric. All `readiness` values are right except stanfield, which should be split (3.8).

## 3. Records

### 3.1 Record held privately: correct with changes, B

Values and findings are in the private set and are not published here.

### 3.2 hosseini2015: correct with changes, B

Confirmed: all four slopes and V L values in Fig. 6, e31f about 20.4 above 6 V/um (Fig. 4), moduli, layer dimensions, simulated slopes. V L arithmetic reproduces (12.38 V cm). Fig. 5 shows the fitted transfer curve has a phase offset, so the slope is a local slope as the record says. The authors did not fit e31f to the modulator. Combined input uncertainty is about 17 to 20 % (estimate), inside the 25 % tolerance.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| minor | targets, V L, `basis` | Same data as the slope | "derived" |
| minor | missing | Index of nitride and oxide at 640 nm not given | add "n at 640 nm: literature values" |
| minor | missing | E and nu of Pt and Au not given; the top electrode is 600 nm on 2 um PZT, so it is not negligible | add "electrode E and nu: handbook values, sweep +/- 20 %" |
| minor | missing | e31f is an effective clamped-film coefficient; a piezo solver needs a full tensor | add "mapping from e31f to the tensor (e31, e33, c13, c33): state it, or apply the equivalent in-plane film stress e31f x E" |
| minor | targets, `conditions` | One device per width; fit range is about 2.5 to 9.2 V/um (Fig. 5) | "640 nm, TM, one device per width, fit over about 2.5 to 9.2 V/um" |

### 3.3 jacques2019: correct with changes, B after the blocker is fixed

Confirmed: 29.2 / 22.8 mW, all Fig. 9 readings, time constants, Table 3, buried oxide, DOI. Sanity arithmetic reproduces (24.7 mW), but see the last row.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| **blocker** (N++ device) | geometry, "slab width between rib and N++" = 2.1 um | 2.1 um is the total intrinsic slab between the two N++ strips, including the 0.5 um rib (Fig. 4). The buffer is 0.8 um on each side (pp.10459, 10462; Fig. 3 sweeps it up to 0.8 um) | "intrinsic slab between the N++ strips, total: 2.1 um = 0.5 rib + 2 x 0.8 buffer; Fig. 4, p.10459" |
| major | targets, victim phase, `definition` | The victim is an unbalanced interferometer, so the reading is the phase difference between its two arms, both heated by the aggressor | "differential phase between the two victim arms at 50 mW; not the phase of a single guide" |
| major | missing | The spacing of the victim arms is not given; it matters most at 45 and 135 um | add "victim arm spacing: N/A; effect: strong at 45 and 135 um; those points report only" |
| minor | geometry, victim gap | Called both a gap and a pitch in the paper | add "edge-to-edge or centre-to-centre not settled; matters at 5 um" |
| minor | targets, P_pi increase | N++ difference is 0.5 mW from the text values and 0.6 in the caption | "N++ 0.5 to 0.6" |
| minor | missing | Metal levels above the heater and beside it are not described in the record | add "metal routing near the heater: neglected" |
| minor | targets | Trench case quoted at about 23 mW: 0.31 / 0.11 / 0.08 / 0.02 rad reductions | add as a separate measured row |
| minor | sanity_check vs missing | Sanity check uses 0.5 um oxide above the heater, `missing` assumes 1 um; with 1 um the estimate is about 27 mW | use one value in both |

### 3.4 pruessner2016: downgrade to C, merge with `P3/pruessner2016-mems-index-tuning.yaml`

Confirmed: Fig. 4a, 4b and 2c readings, layer dimensions, DOI.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | whole record | Same paper and same target as the P3 record | keep one record; carry over the points below |
| major | targets, index change, `uncertainty` | Fig. 4c: other bridges do not follow the 120 um curve. A 90 um bridge gives about 0.02 to 0.025 at 150 to 180 nm, a 100 um bridge about 0.02 near 185 nm, where the plotted model gives about 0.003 (figure read) | "120 um bridge only; other bridges in Fig. 4c lie several times above the same curve" |
| major | missing, "gap averaged along the bridge" | The paper does define it: g is the average along the bridge and gmin is mid-span, with a cosine profile (appendix Table 1, eq. A3, Fig. 8b). The record says it is not explicit | delete this entry; add to `definition`: "gap = average along the bridge (appendix)" |
| major | grade | Zero-bias gap of 170 to 230 nm moves the index change by up to about 1.5 times and the bridge index by about 20 % (estimates), against a 40 % tolerance. The paper model itself misses points by 30 to 60 %, and by 47 % and 130 % at 157 nm | "grade: C; index change report only, trend and order of magnitude" |
| minor | tolerance_reason | "up to about 60 %" understates the misfit | "30 to 60 %, and up to 130 % at 157 nm" |
| minor | sanity_check | Circular: the index change was derived from the same phase, so agreement (440 deg) is not a check | "unit consistency only, not an independent check" |
| minor | targets, pull-in | Raw readings give an exponent of -1.1 to -1.35 | "-1.2 +/- 0.2" |
| minor | targets | Not recorded: points 179 nm / 0.0018 and 183.5 nm / 0.0012; 4.3 V / 440 deg; 2.3 MHz resonance of the 75 um bridge at 4.5 V | add |

### 3.5 raghunathan2010: correct with changes, B

Confirmed: all Fig. 2 readings, Table 1, core sizes, DOI. Sanity arithmetic reproduces (1.63e-4 1/K, 71 % of the core value). The warning about possible tuning of Table 1 is right.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | missing; tolerance of both polymer rows | Uncertainty of the polymer and amorphous-silicon coefficients and of the core height is not listed. 5 % on each coefficient moves the compensated slopes by about 2.4 and 3.2 pm/K, and height error adds about 1.2 pm/K per nm; together about 5 to 6 pm/K, more than the 4 pm/K tolerance (estimates) | add the three inputs; "suggested_tolerance: 6 pm/K absolute"; gate on the wavelength trend and the 216 to 206 nm difference |
| minor | targets | Fit lines are printed: oxide -0.1859 L + 349.77; polymer 216 nm -0.2393 L + 378.04; polymer 206 nm -0.218 L + 332.75 (L in nm, result in pm/K) | add to the matching rows, replacing figure readings |
| minor | targets | TM effective index 1.78 and confinement 0.58 at the athermal point (p.17638) | add, basis paper_sim |

### 3.6 rios2022: correct with changes, B only with a wider tolerance

Confirmed: 0.28 pi and 0.47 pi, 0.077 to 0.093 pi/um, mode indices 2.692 / 2.763, crystalline index about 4.03 to 4.05, CC BY 4.0. Sanity arithmetic reproduces (0.272 and 0.544 pi).

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | missing, sidewall coverage; mode-index target | The mode inset in Fig. 1d draws the film over the rib sidewalls; the record assumes top and slab only | "code-to-code target: conformal film, as drawn in Fig. 1d. Device: coverage unknown, run conformal and top-only" |
| major | targets, phase, `suggested_tolerance` | The record's own sidewall effect (up to 20 %) and thickness effect (10 %) exceed 15 % | "25 % on both lengths" |
| minor | materials, film | Amorphous index can be read from Fig. 1d | "n amorphous: about 3.27 (figure read)" |
| minor | missing | Buried oxide thickness and the index shift from 4e18 cm-3 doping | add both; effect on the difference expected small |
| minor | citation | Volume and article number absent | complete from the journal page (not checked, no web) |
| minor | geometry | Ring radius is 120 um in the caption and 100 um in the Fig. 3d drawing | note only; it does not enter the phase per length |

### 3.7 seo2025: downgrade A to B

Confirmed: Tables 1, 2, 3, Fig. 8 readings, geometry, ratios 1.42 / 1.44 / 1.42 (paper model 1.43), DOI. Sanity arithmetic reproduces (49.0 mW).

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | grade | Unstated thermo-optic coefficients, oxide k (up to 15 %) and probe loss (5 to 7 mW of about 55) all move P_pi; the brief reserves A for cases where no assumption matters | "grade: B". The type 2 / type 1 ratio remains the strongest single target in this folder |
| major | boundary_conditions, sides | p.39950 describes the domain boundaries (plural) as held at 300 K, with convection on top. The record has insulated sides, marked assumed | "sides and bottom: temperature 300 K; source: paper; p.39950". This controls far-field crosstalk |
| major | targets, crosstalk, `suggested_tolerance` | The paper model at 200 um gives 0.029 and 0.041 pi against 0.012 and 0.022 measured: 2.4 and 1.9 times. The victim is an interferometer, so the reading is differential | "report only, or factor 2.5; definition: differential phase of the victim interferometer" |
| major | fitted_by_authors | The 70 x 100 um transient domain was adopted after the 700 x 350 um domain gave times the authors call inaccurate (too long, slow saturation; p.39956) | "transient domain size was reduced after larger domains gave long times; the transient is not an independent test" |
| major | targets, rise and fall, `definition` | I did not find "10-90 %" in the text. The paper compares measured voltage times directly with simulated temperature times (Fig. 9), which is the X1 problem | "rise and fall time, definition not stated; 10-90 % assumed" and "suggested_tolerance: report only" |
| minor | risks | Following the two rows above, the transient and crosstalk rows should not gate a pass | add |

### 3.8 stanfield2019: downgrade to C for GHz/V, keep B for the mechanical frequency

Confirmed: 204 and 7.26 MHz, 0.20 and 0.48 GHz/V, Table 1 layers, Fig. 4a readings, disk radius 20.4 um, DOI. Sanity arithmetic reproduces (8.8 MHz, 0.417 GHz/V); the factor 0.75 is the ratio of effective to group index and should be labelled.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | grade; targets, GHz/V | The nitride photoelastic constant is unknown and was set so that the total matches. Zero to twice the assumed value moves the shift from about double to near zero, far beyond 30 % | "GHz/V: grade C, report only" |
| minor | engine.readiness | Isotropic axisymmetric elastic eigenmodes exist now | "mechanical eigenfrequency: now; voltage tuning: gap"; consider two records |
| minor | targets, ratio 2.4 | d31 cancels, but the photoelastic term does not; the paper model gives about 2.7 (0.18 and 0.485) | "tolerance_reason: d31 cancels, photoelastic term does not"; "suggested_tolerance: 25 %" |
| minor | targets, clamped 204 MHz | Broad peak, with a larger one near 278 MHz (Fig. 8). The layers below the release layer are not in the table | "report only: peak assignment uncertain, substrate stack not given" |
| minor | targets, undercut 7.26 MHz | The feature is a dip with neighbours near 8 MHz (Fig. 9) | add to `uncertainty` |
| minor | geometry | Central pillar 8 um diameter and via 2 um are given (p.7) | add; the released anchor radius 20.4 - 12.4 = 8.0 um is right |
| minor | targets | 0.26 GHz/V at 7 K not recorded | add as measured, report only |

### 3.9 sysak2011: confirmed, C

Confirmed: Table I, Fig. 5 resistances, Figs. 10 and 12 readings, 41.2 / 41.5 / 33.5 / 43.5 degC/W, 0.0655 nm/degC. Sanity arithmetic reproduces (52.5 degC/W); substrate spreading of about 10 degC/W also reproduces. The record rightly treats the polysilicon k as fitted.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| minor | missing | Lateral extent of the n-contacts and of the domain is not given | add |
| minor | missing | k of the proton-implanted InP and the channel fill are not given | add "implanted InP: same k as InP; channels: air (both assumed)" |
| minor | geometry, row 10 | Table I calls it a rib width; the record's reading from Fig. 6 is right | add "named rib width in Table I; reinterpreted from Fig. 6" |
| minor | targets | More Fig. 10 points: offset 7 um 36.5 / 35.9 / 34.9; offset 10 um 38.1 / 37.3 | add, report only |

### 3.10 yong2021: correct with changes, B

Confirmed: Fig. 1 dimensions, P_pi averages, PS2 values, ratios, times, and the exclusion of PS3 (silicon posts were fitted). `chunk4` is right. Sanity arithmetic: I get 0.222 K m/W where the record has 0.21, so 15.3 mW instead of 16; still consistent with 15.9.

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | boundary_conditions | The paper model includes 2 mm of air above the device (p.5); absent from the record. Air above carries about 5 % and air across the trenches about 15 % of the heat for the suspended device (estimates) | add "above the device: air, 2 mm, conduction; source: paper; p.5" |
| major | targets, rise and fall, `conditions` | Drive is -0.239 V to about 0.50 V (p.10), about 0.054 to 0.24 mW, or about 0.24 pi | "square-wave drive -0.239 to about 0.50 V, about 0.24 pi swing" |
| minor | materials, heater | Measured resistance 1050 ohm against 1190 ohm modelled | add; does not enter P_pi in power |
| minor | targets | 8.9 K average at 1.19 mW | add, basis paper_sim; runs now as 3D heat only |
| minor | paper.licence | The source entry lists CC BY-NC-ND 4.0 for the arXiv version | "CC BY-NC-ND 4.0 (arXiv version)" |
| minor | citation | Volume and pages absent | complete from the journal page (not checked, no web) |

### 3.11 zhu2019: correct with changes, B

Confirmed: Table 1 measured values, the Fig. 1c property table, designed geometry, -9.3 % and -10 %, paper model 18.0 and 14.5 mW, DOI. Sanity arithmetic reproduces (0.271 K m/W, 15.5 mW).

| Sev. | Field | Paper | Replacement |
|---|---|---|---|
| major | geometry; missing | The cross-section in Fig. 3a shows an oxide gap of about 0.11 um between the block base and the core. The designed 1 um block in a 1 um spacing has none. The process text agrees: oxide is deposited over the patterned core and planarized before the AlN. The image labels an amorphous-silicon core, so the exact gap in the crystalline devices is not known | add to `missing`: "oxide between block and core: about 0.11 um in Fig. 3a (figure read, amorphous-silicon device); range 0 to 0.15 um; effect: lowers the block benefit" |
| major | targets, relative change | 5 to 20 % around a 9 to 10 % effect tests little more than the sign; paper model gives -19 % | "sign only; report the magnitude against block k, gap and shape" |
| minor | geometry, block shape | Readable from Fig. 3a: base about 1.3 um, top about 0.8 um; heater is dished | "trapezoid, base about 1.3 um, top about 0.8 um (figure_read, 0.5 um scale bar)" |
| minor | geometry, trench | Two trenches, one on each side | "two trenches, each 5 wide, 3 from the waveguide, down to silicon" |
| minor | materials, AlN | Film is columnar, so k is direction dependent; the solver takes a scalar | add to `risks`; small effect because the block is far more conductive than the oxide |
| minor | targets, speed | Drive swing not stated; see X1 | add to `conditions` |
| minor | missing | Aluminium wiring not described | add "neglected" |

## 4. Use order after correction

1. seo2025, P_pi and the type 2 / type 1 ratio.
2. zhu2019, P_pi without block, with and without trench.
3. A record held privately.
4. yong2021, flat device now, suspended device after the 3D averaging step.
5. jacques2019, P_pi of both heaters once the slab width is fixed.
6. raghunathan2010 and rios2022, mode-only cases.
7. stanfield2019, mechanical frequency only.

hosseini2015 waits for the stress-optic coupling. pruessner2016 and sysak2011 are report-only.

## 5. Coverage

Checked against the paper: every target value and unit, geometry, material and boundary-condition numbers, and locators in the 11 records; DOI against the source entries or paper pages; all sanity-check arithmetic; engine claims against the heat, couplings, coupled, elastic and modes sources and the materials library.

Viewed as page images: hosseini 4-7; jacques 3, 4, 5, 9 and parts of 2 and 8; pruessner 2, 4; raghunathan 2; rios 1, 3; seo 1, 8; stanfield 2, 4, 8, 9; sysak 4-6, 10-12 and Table I; yong 1, 5; zhu 1-3.

Not checked:
- Hosseini Fig. 2, so the 525 um substrate thickness is unconfirmed.
- Images of jacques Figs. 1, 6, 7, 10, 11 and the top of Fig. 8; seo Figs. 2-7, 9, 10; stanfield Fig. 3. Their values were checked from the text only where the text gives them.
- Sysak after about p.1496 and stanfield after about arXiv p.15.
- Supplements, cited references and DOI resolution on the web.
- Licences other than yong and rios.
- The paper counts in SCREENING.md.
- Sensitivities are hand estimates; none was confirmed by simulation.
