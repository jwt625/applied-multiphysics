# Audit of the L1 records

Date: 2026-12-26. Second reading of all six records against the page images, plus companion papers held locally. No engine run; no record changed. "Estimate" = auditor calculation. Severity as in X1/AUDIT.md.

| Record | Grade now | Proposed | Verdict |
|---|---|---|---|
| xiang2021a-sin-post-grating-laser | B | B, at the limit | correct with changes; keep it out of any laser count |
| chen2009-ge-msm-detector-impulse | C | C | confirmed |
| yuan2021-ge-si-apd-loop-reflector | C | C | two missing inputs are partly held |
| fan2025a-sin-vernier-external-cavity-laser | rejected | rejected | rejection confirmed |
| verdier2017-c-l-band-external-cavity-laser | rejected | rejected | rejection confirmed |
| zhen2026-lateral-ge-si-apd-inductive-peaking | rejected | rejected | rejection confirmed |

No blocker, 4 major, 9 minor. Engine readiness is right in all six.

## Errors

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| xiang2021a | boundary_conditions, sanity_check | walls at least 4 um from the core; 1547.5 nm by effective index | air starts about 1.5 um above the nitride (0.6 + 0.9 um oxide) and must be in the model. A 2D semi-vector solution gives 1545.6 nm in oxide and 1544.5 nm with the air (estimate), so the 0.5 nm agreement of the formula is partly luck | p.6; Fig. 1a, p.3 | major |
| xiang2021a | missing, nitride index range | +/- 0.015 | the materials library holds 1.977 for LPCVD nitride, 0.019 below the default: 1541.8 nm. With 3 nm less thickness the result is about 8 nm low, equal to the tolerance | si3n4-lpcvd.yaml | major |
| yuan2021 | missing, instruments and parasitics | N/A | its ref. 26 (held) gives 10 ohm, 9.5 fF, 20.9 ohm and 40 pH for this design, and about 25 GHz for the measuring system of that work: the same as the 25 GHz target | ref. 26, p.3230-3231 | major |
| yuan2021 | missing, charge dose; "30 % low" | 4e17 to 2e18 cm^-3 | its ref. 20 (held) measured about 0.8 fF/um^2 at -10 V on this design. That is 130 nm of depletion and about 2e18, range 1.5e18 to 2.9e18 for the rounding (estimate). The 30 % then points to the assumed 0.7 MV/cm as much as to the dose. The 3 V shoulder and ref. 19 still disagree, so C stays | ref. 20, p.4859 | major |
| xiang2021a | targets, threshold | 68 and 58 mA, figure_read +/- 3 | printed densities 680, 580 and 700 A/cm^2 give 68, 58 and 42 mA with one 4 um wide channel | p.3 | minor |
| xiang2021a | missing, gain section layers | N/A | its ref. 44 (held) has a full layer table with doping; whether this laser uses it is not stated. Threshold stays unusable without gain data | ref. 44, Table I | minor |
| chen2009 | filter width, locator | p.7905; Fig. 3c | Fig. 3c is on p.7906 | p.7906 | minor |
| chen2009 | geometry, Ge and Si widths | no definition | both are drawn with sloped sides; the paper does not say top or base | Fig. 1a, p.7902 | minor |
| chen2009 | missing, metal and oxide thickness | "read from Fig. 1a", no value | metal about 250 nm above the Ge, oxide about 150 nm (figure_read, +/- 30 nm) | Fig. 1a, p.7902 | minor |
| chen2009 | targets | not listed | photocurrent saturates at 0.6 V; efficiency above 90 % below 1540 nm (estimated by the authors); authors' mean transit time 7 ps | p.7903 | minor |
| fan2025a | sanity_check, printed quality factor | 8.48e4 | 8.47e4 is printed; 8.48e4 is the quotient | p.4 | minor |
| verdier2017 | geometry, targets | not listed | ring coupling 0.4; silica filter period 62 nm and width 13 pm; silicon ring period above 22 nm; 2 dB measured coupling loss to the silica chip | p.38-39 | minor |
| zhen2026 | notes | no companion named | refs. 9 and 11 (held) describe a vertical diode of another maker and cannot supply the doping | p.4 | minor |

## Rejections: is the input truly absent?

- **fan2025a**: yes. Text, captions and figures give no ring length, bend radius or cladding, and no image has a usable scale. A length from the measured mode spacing (about 480 um, estimate) would be fitted to the target. No measurement of the coupler or the loop mirror alone is shown.
- **verdier2017**: yes. No layer stack, ring length or silica index. Its ref. 23 (held) gives ring periods, not lengths, and describes a different gain chip.
- **zhen2026**: yes. Six doped regions are drawn, none with a value. Ge width, capacitance and series resistance are absent.
- **chen2009 (C)**: yes. Only rise times and a minimum bandwidth are given; ref. 15 is not held.

## One-line formulas

Confirmed as recorded: xiang2021a passes, chen2009 within 25 %, yuan2021 ratio 1.34 against 1.49, fan2025a repeats design values.

Lead: ref. 22 of xiang2021a (held) has the same waveguide and period and a measured 10.46 pm/K shift from 10 to 55 degC. It would test the thermo-optic mode shift on present physics.

## Not checked

Supplements and the Zenodo data (not held); the random draw and its counts; the coupling-coefficient and mode-area estimates of xiang2021a beyond a 4.5 um^2 cross-check. L1 is not yet listed in RIGHTS.md.
