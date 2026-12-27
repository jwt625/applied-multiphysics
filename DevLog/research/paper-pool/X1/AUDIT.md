# Audit of the X1 records

Date: 2026-12-26. Second reading of the three records against the page images. No engine run; no record changed. "Estimate" = hand calculation by the auditor. Severity: blocker = cannot support its claim; major = wrong input, or changes a gate or the stated value of the case; minor = wording or completeness.

| Record | Grade now | Proposed | Engine | Verdict |
|---|---|---|---|---|
| ma2026b-sin-stress-silicon-vs-sapphire | C | C | now, confirmed | correct with changes |
| pintus2019-ceyig-mzi-nonreciprocal-shift | B | B | gap, confirmed | correct with changes |
| zheng2018-gst-silicon-ring-loss-shift | C | C | now, confirmed | confirmed |

No blocker, 2 major, 7 minor.

## Errors

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| ma2026b | geometry, film thickness on silicon | 60, 140, 215, 285, 315 nm, +/- 10 | 110, 185, 260, 325, 355 nm, +/- 10. The left edge of the plot is not zero: by the tick marks it is near 50 nm, although "0" is printed there | Fig. 2a, p.3 | major |
| ma2026b | geometry, film thickness on sapphire | 255, 565, 770, 1960 nm, +/- 15 | 300, 600, 800, 1970 nm (text: 1960). Same cause | Fig. 2a, p.3; p.4 | major, same error |
| ma2026b | risks, growth temperature | 1048 K in the text, 1023 K in the figures | the text on p.4 also says 1023 K for cooling, and the Fig. 1 caption gives 1023 to 1123 K | p.2, p.4 | minor |
| pintus2019 | value and sanity_check: does a hand formula pass? | not stated | Yes. The record's own slab split (1.39e-3) and strip-field formula, with the printed tanh and heating laws, give 24.1 nm (20.6 measured), 22.7 (19.1) and 10.0 (9.2): +17, +19 and +9 %, all inside the 20 and 25 % gates (estimate; uses the paper's temperature rise) | targets 1 and 2 | major |
| pintus2019 | materials, Si and SiO2 index | none given | 3.48 and 1.46 in the companion paper | companion p.1430 | minor |
| pintus2019 | missing, Faraday rotation range | -4400 to -4800 deg/cm | the companion also plots -4000 and -3500; -4000 would be -17 % on the shift. Neither paper measures this film | companion p.1430-1431, Fig. 2a | minor |
| pintus2019 | geometry, buried oxide | N/A, no source named | not in this paper (confirmed); an earlier device of the same group, its ref. 36, held locally, uses 1 um | ref. 36, fabrication section | minor |
| zheng2018 | targets, end loss "ignored by the authors" | both states | ignored in the crystalline state only; it is kept in the amorphous fit | p.1557 | minor |
| zheng2018 | targets, crystalline loss uncertainty | +/- 1.0 dB/um | correct for the slope; single resonances in Fig. 4d scatter from about 4 to 13 dB/um (figure_read) and should be listed | Fig. 4d, p.1557 | minor |
| zheng2018 | grade_reason, "the film is therefore not the film described" | stated as a conclusion | the authors offer it as a possible cause | p.1558 | minor |

## Confirmed

- ma2026b: all 34 stress points were compared with the plot, and the values read back agree within the stated error; expansion curves, the difference of 884 MPa and the heating series agree. Thickness does not enter the stress difference, so the thickness error does not move a target. The closed-form biaxial answer passes at room temperature for a chosen modulus and fails on heating, as the record says.
- pintus2019: geometry, arm lengths, permeability, Fig. 6 and Fig. 11 values agree. The effect of the bonding oxide (+13 and -11 % for 5 nm) is confirmed by Fig. 2a of the companion paper (about +13 and -10 %). The rotation is a literature value, so it is independent of the target.
- pintus2019, code: the mode solver takes [xx, xy, yy, zz] only, magnetostatics is axisymmetric only, and permeability is one scalar.
- zheng2018: geometry, indices, slopes and intervals agree. The back-calculated 2.43 reproduces both printed model shifts, so the authors did use the mode index; the group-index correction (factor 1.72) is right. The film indices of p.1558 are fitted to these data and are correctly excluded.

## Proposed changes

- ma2026b: replace the two thickness lists.
- pintus2019: keep B, but say that a hand calculation passes both gates. To test a solver, gate the curve shape below saturation or the authors' index split at 5 %.

## Not checked

Supplements (none held). The first-principles source of the nitride expansion curve. pintus2019: thermal constants (in the supplement of its ref. 27). zheng2018: the printed mode indices were not recomputed. DOIs were not looked up.
