# P5 audit: records against source papers

Date: 2026-12-26. Fresh-context audit of the 16 records in this folder. Records were not edited. No simulation was run. "Estimate" marks a hand calculation; "figure read" values carry my reading error; everything else is from the paper at the page or figure given.

Severity: blocker = a simulation or a comparison built from the record would be wrong; major = changes the grade, the tolerance or the pass/fail meaning; minor = fix when convenient.

## 1. Verdicts

| Record | Grade in record | Verdict | Grade after audit | Blocker / major / minor |
|---|---|---|---|---|
| yang2022-wet-etched-cpw-mzm | A | downgrade | B | 0 / 1 / 3 |
| lin2025-copper-damascene-tflt | A | downgrade | B | 0 / 2 / 3 |
| li2026aa-eight-wavelength-mzm | A | downgrade | B | 0 / 2 / 1 |
| tan2024-si-ln-racetrack | B | downgrade | C | 0 / 1 / 3 |
| zhang2022-cpw-to-300ghz | B | correct with changes | B, only after the blocker is fixed | 1 / 1 / 3 |
| lee2026-suspended-midir-mzm | B | correct with changes | B, only after the blocker is fixed | 1 / 1 / 2 |
| renaud2023-visible-mzm-gap-sweep | B | correct with changes | B | 0 / 1 / 2 |
| qi2024-silica-rib-loaded-mzm | B | correct with changes | B | 0 / 1 / 3 |
| chen2022-elevated-t-electrode | B | correct with changes | B at 20 % tolerance; C at 12 % | 0 / 1 / 2 |
| chen2023a-high-permittivity-cladding | B | correct with changes | B | 0 / 1 / 3 |
| wang2018-racetrack-and-mzi | B | correct with changes | B | 0 / 1 / 2 |
| didier2026-midir-ln-on-sapphire | B | correct with changes | B | 0 / 1 / 2 |
| nelan2022-sin-loaded-index-fluid | B | correct with changes | B | 0 / 0 / 4 |
| xu2020-thick-film-iq-arm | B | confirmed, small changes | B | 0 / 0 / 2 |
| kharel2021-segmented-electrode-quartz | B | confirmed, small changes | B | 0 / 0 / 1 |
| holzgrafe2023-eo-relaxation | C | confirmed, small changes | C | 0 / 0 / 3 |

No record is rejected. No record stays at grade A. Counts after audit: 0 A, 14 B, 2 C.

## 2. Findings that apply to several records

**X1, major. Every cross-section is a design value.** Film, etch, gap and electrode centring are nominal in all records; only xu2020 prints a wall angle seen in a section. None of the three grade A records lists this as missing. Sensitivities available: gap about 11 % of VpiL for 0.3 um at a 3 um gap (sibling run of renaud2023) and about 21 %/um at a 6 um gap (slope of li2026aa Fig. 2f); etch about 2 % per 10 nm at a 7 um gap (yang2022 Fig. 3d) and about 4 % per 10 nm for renaud2023 (sibling run). Add to `missing` in every record:
`{input: fabricated gap, film, etch depth and rib centring, assumption: design values, range: 'gap +-0.2 um (e-beam) or +-0.5 um (contact lithography), film and etch +-10 nm, offset 0-0.3 um (auditor estimates)', effect_on_target: see AUDIT.md section 3}`

**X2, major. The constant-set item gives no usable rule.** It reads "clamped above the acoustic resonances; unclamped for kHz drive", which leaves 1-5 MHz open and ignores the substrate. It also quotes -4 to -7 %. With the sets in `materials/linbo3-congruent.yaml` the change is about -4.4 % from r33 and about -1 % from permittivity, so about -5 to -6 % (estimate); -7 % needs an r33 near 33 pm/V, which is not in the repository. Replacement text is in section 4.

**X3, minor. Optical r33 dispersion is not listed.** The repository r values are visible-wavelength values, plus one infrared set (clamped, 3390 nm, r33 28 pm/V). At 1310-2000 nm the true clamped r33 may lie between 30.8 and 28, which raises VpiL by 0 to 10 % (estimate). It acts against X2.

**X4, minor. Check which constants a run really uses.** `sims/tfln-mzm-pushpull.yaml`, named as the closest sim, overrides the library with r33 30.9, r51 32.6, r13 9.6, r22 6.8 pm/V and eps 44/28. That is neither the clamped nor the unclamped library set. Remove the override when a record is built from it.

**X5, minor. Travelling-wave response.** I found no EO-response step in DevLog-068. EO bandwidth and roll-off targets (yang2022, qi2024, li2026aa, lin2025, zhang2022, xu2020) are `gap`, not `chunk4`; line loss alone is `chunk4`.

**X6, minor. Paper ids collide between the two atlases.** chen2022, lin2025, qi2024, wang2018 and zhang2022 name a different paper in photonics-atlas than in eo-modulator-atlas. The records mean the eo-modulator-atlas ones (DOIs match). Add the source repository to `paper` in each record.

## 3. Findings per record

### yang2022-wet-etched-cpw-mzm (A to B)
Printed: x-cut (p.1), field along z with r33 and push-pull (p.2), 5 MHz triangle (p.4), 5 mm arm, Vpi 4.74 V. Inferred: propagation along y, one-arm length convention.
- **Major, `grade`, `missing`, `suggested_tolerance`.** Dimensions are nominal. Estimates for VpiL: gap +-0.5 um, about +-6 %; etch +-10 nm, about +-2 %; constant set, about -5 %; r33 dispersion, 0 to +10 %. Quadrature sum about 8-10 %, equal to the whole 10 % tolerance. Replace: `grade: B`, tolerance 12 %, plus the X1 item.
- Minor, `targets[0].conditions`. The 1549.93 nm source belongs to the transmission test. The wavelength of the Vpi trace is not printed. Replace with "1550 nm assumed for the Vpi trace" and add to `missing`.
- Minor, `sanity_check`. The +9 % sibling result is the scalar one; the vector result was 2.634 V cm (+11 %). It used r33 30.9, r51 32.6 and an approximate n_e of 2.14, not the library set.
- Minor, `targets`. 2.37 V cm is also the simulated design value (p.2, Fig. 3d). State that the measured and designed values are identical as printed.

### lin2025-copper-damascene-tflt (A to B)
Printed: x-cut (p.5), push-pull (p.6), 100 Hz, 16 mm. The target is lithium tantalate.
- **Major, `materials`, `grade`.** `materials/litao3.yaml` has no r_eo and no eps_r. VpiL is proportional to r33, and the 30.5 pm/V in the record has no source. Permittivity also sets index and impedance. Replace: `in_repo: partial (n, k only)`; assumption `N/A until sourced`.
- **Major, `missing` (dielectric loss) and tolerance.** An effective tan d of 0.001 adds about 0.134 dB/cm at 67 GHz (estimate), so the listed range 0.002-0.01 adds 0.27-1.34 dB/cm, or 5-25 % of 5.3 dB/cm. That exceeds the 7 % tolerance, and "the target curve bounds it" would be a fit. Replace: "gate at 10-30 GHz, tolerance 10 %; above 30 GHz fix tan d from an independent source first, otherwise informative".
- Minor, `convention`. It says the cut is not printed; p.5 states X-cut.
- Minor, `targets[2]`. Text gives 1.7 V, the marks in Fig. 3a span about 1.76 V and Fig. 3b shows 1.72 V: use 2.7-2.8 V cm.
- Minor, `targets[4]`. Page 11 matches the microwave group index to an optical 2.22 within 0.03; it is not a measured optical index. The resistivity was measured on a separate 1170 nm film, not the 1.8 um line.

### li2026aa-eight-wavelength-mzm (A to B)
Printed: x-cut, push-pull (p.3), 100 kHz, 9 mm. Electrodes sit on the slab (Fig. 1a inset, viewed). All eight Vpi values and all dimensions agree.
- **Major, `suggested_tolerance` 8 %.** Fig. 2f gives about 0.55 V cm per um at 2.58 V cm. Gap +-0.2-0.3 um is 4-6 %; film and etch a few %; constant set -5 %; infrared r33 up to +5-9 % (estimates). Replace with `grade: B`, 12 %.
- **Major, ratio target 2000/1310 nm.** VpiL/lambda is 1.47 at 1310 nm but 1.65, 1.67, 1.68, 1.72, 1.75, 1.98 and 1.97 (V cm/um) at the other points. The 1310 nm point is about 6 % below trend, which consumes the 5 % tolerance. Replace with 2000/1550 nm = 1.51, 6 %, and report 1310 nm separately. Add author model values at a 6 um gap as `paper_sim`: about 2.0, 2.58 and 4.0 V cm at 1310, 1550 and 2000 nm (figure read).
- Minor, `value`. Delete "nothing is left to tune".

### tan2024-si-ln-racetrack (B to C)
Printed: x-cut (p.3), equal field direction on both straights, static -10 to 10 V. The 7 V cm value is single-arm; confirmed with Eq. 2.
- **Major, `geometry` silicon width, `grade`.** The record calls 440 nm a label beside the pictured device. Page 5 says that picture (Fig. 5b) shows the measured device. The section in Fig. 5e, scaled by its own bar, gives a silicon width of about 0.41-0.47 um (figure read, blurred edges), closer to 440 than to 370 nm. Fig. 2a gives about twice the VpiL at 440 nm, so the predicted tuning would be about 1.9 pm/V against 3.89 measured, while 370 nm agrees. One unresolved input moves the target by a factor of two: grade C under the BRIEF rule. Resolve from the journal version, supplement or authors. The simulated targets at 370 nm remain usable as a code-to-code check.
- Minor, add to `geometry` as `figure_read`, Fig. 5e: trench about 2.9 um each side (supports the 3 um assumption); electrode gap about 3.5 um at the film surface.
- Minor, group index. It is measured: 37 resonance spacings from 1541.6 to 1567.4 nm (Fig. 6a) with an 894 um perimeter give 3.88 +-0.05. Replace the 4.0 assumption and the 3.8-4.3 range, and add it as a target. The sanity value becomes 3.97 pm/V.
- Minor, `missing`. The drive is static with oxide over the film: charge screening (holzgrafe2023) is not listed.

### zhang2022-cpw-to-300ghz (B)
Printed: x-cut, TE, r33 (p.3). Push-pull is not printed for this device; it is inferred from the GSG interferometer.
- **Blocker, `targets[2]` line loss.** The record drops the 2.6 dB intercept as mismatch. The two line lengths in Fig. 3a contradict this. Their S21 difference over 5 mm, which cancels any length-independent term, is:

| f (GHz) | two-length difference, figure read (dB/cm) | record: fit without intercept | fit with 2.6 added per cm |
|---|---|---|---|
| 50 | 7.2 | 4.2 | 6.8 |
| 110 | 10.1 | 7.2 | 9.8 |
| 200 | 14.6 | 10.9 | 13.5 |
| 250 | 17.3 | 12.9 | 15.5 |

  Mismatch of a 41.5 ohm line in 50 ohm gives only about 0.04 dB per interface (estimate), so it cannot supply 2.6 dB. Fig. 3b also plots the fit with the 2.6 included, on a dB/cm axis. The text value of 1.3 dB/mm at 250 GHz follows from dropping it. Replace the values with "two-length difference: 50 GHz 7.2; 110: 10.1; 200: 14.6 dB/cm; +-0.6 (figure read); text fit is lower, see AUDIT.md", basis `derived`, tolerance 15 %, not gated above 220 GHz. The sibling run marked as failing at 16.6 against 13 dB/cm is then inside the measured range.
- **Major, RF index target.** The authors inferred the cladding permittivity 5.5 from this same measurement, so the index at 5.5 is a consistency check, not a prediction. Set basis note "circular if eps 5.5 is used"; gate impedance and loss instead, and report index at 3.9 and 5.5.
- Minor, impedance. Text gives 41.5 ohm at 250 GHz; Fig. 2b shows about 43.4 ohm there and 41-42 ohm below 90 GHz. Gate below 90 GHz.
- Minor, omitted targets: 10.8 mm device 100 GHz (3 dB) and 175 GHz (6 dB); RF Vpi at 250 GHz of 7.3 V (10.8 mm) and 8.3 V (5.8 mm), p.6.
- Minor, VpiL. Use clamped constants for 1 GHz (2.67) and do not gate DC (2.3).

### lee2026-suspended-midir-mzm (B)
Printed: x-cut, push-pull, 2 cm, 100 kHz sawtooth. All Vpi points agree.
- **Blocker, `geometry` "segment gap s; t; r".** In Fig. 1f, s is the width of the tip rail (0.5 um), t the lateral offset between rail and main electrode (6.5 um), r the stem width (0.5 um) and l the segment length (45 um). The gap between segments is not given. Replace with those four entries. The 2D section needs 0.5 um rails at the 6.5 um tip gap with the main metal set back by 6.5 um. Replace the "fill 45/45.5" item with `{input: gap between segments, assumption: N/A, effect_on_target: unknown until sourced}`.
- **Major, r33 range.** It omits the library set nearest in wavelength (clamped, 3390 nm, r33 28 pm/V), about +10 % on VpiL. "r33 cancels" in the 3.6/2.4 um ratio holds only without dispersion between them.
- Minor, delete the index-range item: the library index is valid to 5 um.
- Minor, `summary`: eleven wavelengths, not ten.

### renaud2023-visible-mzm-gap-sweep (B)
Printed: x-cut and push-pull (p.2), 1 MHz (p.5, Fig. 2). Inferred: propagation along y.
- **Major, uncertainty.** The trace in Fig. 1b is labelled 0.55 V but its marked extrema are at 0.245 and 0.743 V, a span of 0.50 V. Replace with "0.50-0.55 V at 738 nm and 3 um". The spread equals the 10 % tolerance: use 12 %.
- Minor, `missing`: add X1. Sibling runs give -7.4/+8.8 % for etch 0.16/0.20 um and -11 % for a 2.7 um gap.
- Minor, 638 and 738 nm points read about 0.47 and 0.56 V in Fig. 2a.

### qi2024-silica-rib-loaded-mzm (B)
Printed: x-cut and TE (p.5), 5 kHz (p.6). Push-pull is inferred, as the record says.
- **Major, drive frequency.** 5 kHz lies inside the 1-20 kHz band where holzgrafe2023 (p.4, Fig. 2a) measured a response up to 2.5 dB above the high-frequency level in another clad device. The same effect here would lower Vpi by up to 25 % (estimate). Not listed. Add to `missing`; keep 15 % and mark a miss on the high side as inconclusive.
- Minor, Fig. 4E: the arrow labelled 1.96 V spans 1.47 to 3.48 V, or 2.01 V (2.60 V cm). Uncertainty: -0/+3 %.
- Minor, extinction in that trace is about 8.4 dB, not about 10.
- Minor, `paper`. The text read is arXiv 2308.03073v4; the DOI in the record is a CLEO 2024 abstract. Cite the arXiv version as the source and the DOI as related.

### chen2022-elevated-t-electrode (B)
Printed: x-cut, 100 kHz. Push-pull is not printed (the record says so).
- **Major, tolerance 12 %.** The record itself estimates 10-20 % from the unknown oxide permittivity. Raise to 20 %, or bound the permittivity first; otherwise grade C.
- Minor, locators are one page low: device geometry 026103-4, fabrication -5, Vpi text -6.
- Minor, `missing`: flat cladding top is the author model only; a 900 nm PECVD layer may follow the rib.

### chen2023a-high-permittivity-cladding (B)
Printed: x-cut (p.3), 4 mm. Push-pull and propagation along y are inferred.
- **Major, glycerol/air ratio 0.865 +-5 points.** The author model gives 1.56/1.95 = 0.80, so a correct simulation would probably fail. Gate the sign of the trend, or use +-10 points.
- Minor, rib width. 4 um cannot fit a 3.2 um strip. The SEM (Fig. 5b) shows about 1.3 um, in line with 1.4 um from P. Drop "run both".
- Minor, readiness: glycerol and evaporated Si3N4 entries are absent.
- Minor, the trace in Fig. 6c has a 500 ns period (2 MHz); the text says 1 MHz.

### wang2018-racetrack-and-mzi (B)
Printed: x-cut and TE (p.3), opposite phase in the two arms, 2 mm, DC. Fig. 3c reads about 9.1 V and Fig. 3b about 7.1 pm/V, consistent with the text.
- **Major, ratio target 12.6 pm cm at 15 %.** This ratio depends only on coverage, wavelength and group index. The record's own check predicts 8.7 pm/V x 1.8 = 15.7 pm cm, 24 % high, so a correct simulation fails by construction. Agreement needs a group index near 2.85 or a coverage near 0.47. Set 35 %, "factor-of-two check only", and do not gate tuning and Vpi together at 15 and 10 %.
- Minor, Fig. 2 drawing (scale bar) gives metal about 0.4 um thick and walls about 60 deg: add as `figure_read`. The drawn gap is about 3.2 um against 3.5 um in text.
- Minor, the interferometers pictured in Fig. 2b carry a 1 mm label; the measured one is 2 mm.

### didier2026-midir-ln-on-sapphire (B)
Printed: x-cut, opposite fields in a GSG line (p.2), 100 kHz (p.3).
- **Major, readiness.** `materials/sapphire.yaml` has no refractive index, so the optical mode cannot run. Set `readiness: now, blocked by sapphire n at 4 um`.
- Minor, `missing`: page 7 gives an etch of 1 um, the design 0.92 um. Add range 0.92-1.0.
- Minor, wall angle is printed as approximate.

### nelan2022-sin-loaded-index-fluid (B)
Printed: x-cut, y propagation, z field, r33 31 pm/V (p.3), 150 kHz. Index, impedance, S21 and electrode height were re-read from Figs. 2a, 5 and 7f and agree.
- Minor, add `paper_sim` targets: VpiL about 3.3 V cm (p.5); air-cover index about 1.88 at 40 GHz (Fig. 5c).
- Minor, the ramp in Fig. 7f repeats about every 10 us (100 kHz), not 150 kHz.
- Minor, fluid state during the Vpi trace is unknown: run both and quote the spread.
- Minor, readiness: no PECVD nitride entry; only the LPCVD one exists.

### xu2020-thick-film-iq-arm (B)
Printed: single-drive push-pull (p.2), x-cut wafer (p.7), 100 kHz (p.5). Values, 64 deg wall and the 7 um gap agree.
- Minor, film thickness kind. The numbers in Fig. 1d repeat the nominal values. Use `designed, annotated on section`.
- Minor, the arrow in Fig. 3a does not start at the curve maximum; the curve gives about 1.9-1.95 V.

### kharel2021-segmented-electrode-quartz (B)
All numbers confirmed. Readiness `gap` is right.
- Minor, signal width can be read from Fig. 1b as about 105 um: add as `figure_read`.

### holzgrafe2023-eo-relaxation (C)
Axes in Fig. 1b show x-cut. Amplitude, phase and model values re-read and agree. C is right: both conductivities were fitted to the target curve.
- Minor, buried oxide. The record assumes the cladding conductivity. Page 10 expects a near-ideal dielectric. Use 0, with the cladding value as the other bound.
- Minor, rib width 1.5 um: top or foot is not stated.
- Minor, `value`. The 2.5 dB excess applies to about 1-20 kHz; the response is flat from 100 kHz to 1 MHz (p.4). Of this pool it bears on qi2024 only, while the low-frequency loss bears on DC data (wang2018, tan2024, zhang2022 DC).

## 4. Clamped or unclamped constants, and the 9-16 % overshoot

**Drive frequencies (printed).** renaud2023 1 MHz; yang2022 5 MHz; qi2024 5 kHz. None is an RF measurement.

**Physics.** A chip a few mm wide and 0.5 mm thick has its first acoustic resonances from below 1 MHz to several MHz (estimate). qi2024 is below them; renaud2023 and yang2022 are among them. On the scale of the film and gap all three are quasi-static, but the film is bonded to a thick substrate that holds the in-plane strain. The true value therefore lies between the two sets. The strain-resolved answer needs photoelastic constants, which the library does not have.

**Which set to use**

| Record | Drive | VpiL set | Line index, impedance, loss |
|---|---|---|---|
| qi2024, nelan2022, xu2020, chen2022, li2026aa | 5-150 kHz | unclamped as lead, clamped as bound | clamped |
| renaud2023, chen2023a, kharel2021 (1 MHz) | 1-2 MHz | bracket, no lead | clamped |
| yang2022 | 5 MHz | bracket, no lead | clamped |
| zhang2022, kharel2021 at 1 GHz | 1 GHz | clamped | clamped |
| wang2018, tan2024 | DC | unclamped, charge screening unknown | - |
| lee2026 | 100 kHz, released film | unclamped, nearest to a free film; also the 3390 nm clamped set | - |
| didier2026 | 100 kHz | 3390 nm clamped set and unclamped as bracket | - |
| holzgrafe2023 | 0.2 Hz-200 kHz | unclamped; largely cancels in the ratio | - |
| lin2025 | 100 Hz | lithium tantalate: no set in the library | none in the library |

Replacement for the common `missing` item: `{input: LN constant set, assumption: 'run both library sets, always r and eps together', range: 'clamped r33 30.8, eps 44.3/27.9; unclamped r33 32.2, eps 85.2/28.7', effect_on_target: 'unclamped lowers VpiL by about 5-6 % (estimate); report the bracket, do not choose by fit'}`

**How much of the gap it explains (hand estimates).** r33 from 30.8 to 32.2 gives -4.4 %. eps parallel changes by only 3 %. eps perpendicular nearly doubles, but in a thin film the lateral field depends mainly on the parallel value, so its effect is about -1 %; sibling runs gave -0.7 % (renaud2023) and -1.4 % (yang2022) for the permittivity change alone.

| Record | Overshoot, clamped | r33 | eps | Overshoot, unclamped | Share explained |
|---|---|---|---|---|---|
| renaud2023 | +14 to +16 % | -4.4 % | -0.7 % | about +8 to +10 % | about 40 % |
| yang2022 | +9 to +11 % | -4.0 % (run used 30.9) | -1.1 % | about +4 to +5.5 % | 50-60 % |
| qi2024 | +13 % | -4.4 % | -0.5 to -1.5 % (not run) | about +6 to +7 % | about half |

So the choice explains about 5-6 points, roughly half, and only as an upper bound because of the substrate. It does not close the gap.
The "+2 to +4 % with unclamped constants and 60 deg walls" quoted for renaud2023 is not reproduced by the library sets; I estimate about +5 %.

**What else could contribute.** Wall angle (-3.5 % at 60 deg, renaud2023); gap and etch errors (X1); charge relaxation for qi2024. Reading the traces moves renaud2023 the wrong way (0.50 V, gap grows by 9 %) and qi2024 the right way (2.01 V, gap shrinks by 3 %). Infrared r33 dispersion would increase the overshoot for yang2022 and qi2024.

**Evidence between low frequency and RF is mixed.** zhang2022: 2.3 V cm at DC, 2.67 at 1 GHz (+16 %, far more than the sets allow). kharel2021: 1.35 V at 1 MHz, 1.30 V at 1 GHz (opposite sign). lin2025, lithium tantalate: flat within about 6 % from 1 Hz to 1 MHz. No record isolates the clamped/unclamped step.

## 5. Checked and not checked

Checked for all 16: printed targets, geometry, convention, frequency, locators, sanity arithmetic (all reproduce except where stated), material entries. Figures that carry a target or a dimension were viewed for every record, on the pages named above.

DOIs: all 16 match the local metadata; for qi2024 the DOI is not that of the text read.

Not checked:
- Supplements (li2026aa, didier2026, xu2020, tan2024) and the lin2025 data deposit: not held locally.
- Journal versions where a preprint was read: tan2024, wang2018, xu2020, nelan2022, qi2024. Online DOI resolution and licence statements.
- Sibling-run numbers were taken from its DevLogs, not rerun. Engine readiness was judged from the catalogue, sims and source files, not by execution.
- SCREENING.md: its rejected papers were not audited. Its grade counts, the zhang2022 loss row and the "choose from the drive frequency" pattern need updating.
