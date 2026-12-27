# Audit of the P2 records

Date: 2026-12-26. Fresh-context audit of the 17 YAML records against the source papers. No engine run was made and no existing file was changed. Paper content is paraphrased.

- "Reading" = read by eye from a page image. "Auditor estimate" = closed-form slab or effective-index calculation by the auditor, not the engine. Use estimates for relative sensitivity, not as reference values.
- Severity: blocker = the case would be set up wrongly or cannot support its claim; major = changes a gate, a grade or an input that matters; minor = wording or completeness.
- "Missing entry" = a proposed new item for the record's `missing` list.

## Verdicts

| Record | Grade now | Verdict | Proposed grade | Main reason |
|---|---|---|---|---|
| baghban2017-tfln-sidewall-bragg | B | correct with changes | B only if top width is fixed beforehand, else C | width definition changes band width by about a factor 2 |
| besse1994-inp-mmi | B | confirmed, minor changes | B | one tolerance is too tight |
| bucio2017-angled-mmi | B | correct with changes | B | index-shift exclusion is right for the Si-rich film only; Si-rich spacing must go too |
| dwivedi2015-tolerant-mzi | B | correct with changes | B; device 2 is C until the cladding is fixed | cladding also moves the device 1 width sensitivity |
| gatkine2017-sin-awg | B | confirmed, minor changes | B | |
| (held privately) | B | correct with changes | B | thermal tolerance and method |
| gupta2017-soi-rib-couplers | B | correct with changes | B; half fringe of D2 ungraded | near-zero group index difference |
| im2020-sin-grating-antenna | B | correct with changes | B | steering-range gate is tighter than the 2D model error |
| (held privately) | B | correct with changes | B for TM, borderline C for TE | TE ratio is very sensitive to width |
| priyadarshini2024-heated-dbr-cavity | C | confirmed with changes | C | transient target is also unusable |
| romerogarcia2013-visible-grating | B | downgrade | C | uncontrolled top oxide sets the decay length; angular target disagrees with beam theory |
| sacher2014-dual-level-coupler | B | confirmed, one input to add | B | tooth offset is not defined in the record |
| samusenko2016-sion-coupler-850nm | B | correct with changes | B for the point data, 50/50 lengths ungraded | approach bends are about 10 um, not a few |
| sun2011-chip-to-chip-misalignment | B | correct with changes | B, borderline C | mode size is set by the unmeasured silicon tip width |
| takagi1992-silica-directional-couplers | A | downgrade | B symmetric, C asymmetric | authors changed the gap to match their data |
| wessling2022-gan-microlens | B | downgrade | C | error bar cannot separate wave from ray optics |
| xu2021-blazed-vertical-coupler | B | correct with changes | B for the period slope only | the W1 trend stays unexplained |

No record is rejected. No grade A survives.

## Blockers

1. **takagi1992, asymmetric couplers and grade A.** The authors used a 3.5 um gap in the calculation for couplers drawn at 3.0 um (p.740). See the record section.
2. **xu2021, W1 trend as a graded target.** The confirmed geometry does not predict the measured sign by simple estimate. See the record section.
3. **romerogarcia2013, angular acceptance.** The gate is about 0.4 +/-0.15 deg; plain beam overlap gives about 1.0 deg. A correct model would fail. See the record section.

## Priority record 1: xu2021-blazed-vertical-coupler

Atlas folder: `xu2021c`.

**Which feature is W1: a ridge.** Three independent grounds:
- the text defines W as grating ridge width (p.43001);
- the drawing Fig. 1(d), p.43000;
- the cross-section SEM, Fig. 7(b). Scaled to the 588 nm period, reading gives narrow ridge about 57, narrow trench about 72, wide ridge about 226 and wide trench about 233 nm. If W1 and W2 were trenches, the ridges would be 69 and 237 nm. The AFM trace, Fig. 6(c), agrees with a narrow trench.

**Is the trend then explained: no.**

| | d(centre)/dW1, nm/nm |
|---|---|
| Measured, Fig. 9(c) reading | -0.96 |
| Authors' 2D model, reading | -0.85 |
| Mean-index estimate, W1 = ridge | +0.26 |
| Mean-index estimate, W1 = trench | -0.26 |

Allowing for the second-order stop band, the band edges give about 0 to +0.5 for a ridge and at best -0.5 for a trench. Neither reaches -0.96. The trench reading would fix the sign only, and it contradicts the paper.

- **Blocker** `targets[centre wavelength against W1]`. Proposed `suggested_tolerance`: `not graded until a run with W1 as ridge reproduces the negative sign`. `tolerance_reason`: `mean-index estimate gives +0.26 nm/nm for a ridge; authors' own model has the measured sign, so strong scattering is a possible cause, not a proven one`. Do not switch W1 to a trench to obtain agreement.
- **Major** `missing[identity of W1 and W2]`. Proposed: `W1 and W2 are ridge widths (p.43001, Fig. 1(d), Fig. 7(b)); not open`. Missing entry: `which trench absorbs the change when W1 is swept; not stated; hold the sub-period fixed, range either trench; effect on W1 trend N/A`.
- **Major** `targets[peak coupling]`, `[3 dB bandwidth]`. The spectrum is measured fibre to chip to fibre through two couplers (Fig. 8(a), p.43007-43008). The paper does not say whether it was halved, although Table 2 calls it coupling efficiency. If it is the full path, one coupler is about -1.85 dB and its bandwidth differs. Missing entry: `normalisation of the transmission, assumed per coupler, range -3.69 or about -1.85 dB per coupler`. Do not grade either target until this is settled.
- **Minor** `targets[centre wavelength against period]`. Centre is not defined consistently: 1550.5 nm is the peak, 1548.5 nm the band middle, and Fig. 9(c) and 9(d) read about 1554 and 1551 nm for the nominal device. The 15 nm absolute gate covers this.
- **Minor** `engine`. See "Engine readiness".
- Sensitivity (auditor estimate): 5 nm of etch depth moves the centre about 5 nm. The period slope is robust.
- Dimensions are designed; only the etch depth (about 77 nm) is measured. The narrow trenches are under-etched.
- `sanity_check` reproduced: 2.835 and 2.464, mean 2.642 against 2.636; slope 1.88.

## Priority record 2: bucio2017-angled-mmi

**Is excluding the index-shift data justified: partly.**

| Film change | Band | Imaging rule, fixed outputs (auditor estimate) | Measured |
|---|---|---|---|
| Si-rich against stoichiometric | C | +331 nm | about +62 to +64 nm |
| Si-rich against stoichiometric | O | +291 nm | about +62 to +64 nm |
| N-rich against stoichiometric | C | -26.5 nm | -24 (Table 3), -20 (Fig. 8(b)) |
| N-rich against stoichiometric | O | -35 nm | -26 (Table 3), -14 (Fig. 8(a)) |

- The Si-rich point cannot come from the same output positions. The paper says several lengths were made for calibration (p.27313) and that a higher index needs a longer device (p.27316). Excluding this point and the fitted slope is justified.
- The N-rich point is consistent with unchanged positions, at least in the C band.
- **Major** `targets[channel spacing]`. The same argument removes the Si-rich spacings (15 and 10 nm), because their output positions are unknown. With Table 1 positions the rule gives 16.1 and 12.0 nm. Proposed: delete `Si_rich` from both spacing targets, or mark it `not graded, output positions unknown`.
- **Major** `targets[width sensitivity]`, O band. The printed labels in Fig. 7(a) do not match the points. Reading gives about 112 pm/nm for stoichiometric (label 90) and 87 for N-rich (label 120), so the labels look swapped. The rule gives 83 and 88. Proposed O-band value: `about 100 +/-20 for both films; printed labels disagree with the plotted points`.
- **Minor** optional target: `N-rich against stoichiometric shift, C band, about -20 to -24 nm, information only; 0.01 of index is about 5 nm`.
- **Minor** `sanity_check` uses group index 1.871 without film dispersion. With the dispersion in Table 2 (2.00 to 1.96) it is about 2.05, and spacing becomes 16.7 (C) and 12.0 nm (O), still inside 2.5 nm.
- **Minor** Table 5 and Fig. 8 disagree for the Si-rich C-band thermal shift (44 and 46 pm/K).
- All dimensions are designed.

## Other records

### takagi1992-silica-directional-couplers
- **Blocker** `grade`, `targets[asymmetric couplers]`. Drawn gap 3.0 um, calculated with 3.5 um and blamed on fabrication (p.740). Auditor estimate for 3.0 to 3.5 um: the symmetric ratio moves from 0.98 to 0.41 at 1.30 um and from 0.02 to 0.62 at 1.55 um. A 0.1 um gap error moves slopes by up to 0.14, more than the 0.08 gate. Proposed: `grade: B`; asymmetric target `information only, gap not known`. The record already lists this gap change in `fitted_by_authors`, but the grade and the gate ignore it.
- **Major** `targets[symmetric]`. Its own null and maximum agree with the drawn 3.0 um, so it can stay. Proposed tolerance: `null and maximum within 0.03 um; slopes within 0.15`.
- `sanity_check` reproduced: 0.554, 0.819, 1.080 per mm; 0.968, 1.453, 1.950 pi. "No fitted number" is true for the symmetric device only.

### romerogarcia2013-visible-grating
- **Blocker** `targets[angular acceptance]`. Fig. 7(b) does read about +/-0.4 deg. A Gaussian of 11.5 um intensity FWHM overlapped with an exponential field gives a 3 dB half width of 0.98 deg for a 17.4 um decay length and 0.91 to 1.05 deg from 25 to 14 um (auditor estimate). The same formula gives 1.21 deg where the paper's Table 1 lists 0.64 deg, so the paper's angle convention also differs by about 2. The beam was steered with a mirror stage (p.14043), so the axis could be mirror angle, which would give 0.8 deg; this is speculation. Proposed: `not graded; angle convention unresolved`.
- **Major** `grade`, `targets[decay length]`. At nominal oxides, Fig. 3(a) reads about 23 to 24 um against 17.4 measured. The upper oxide is uncontrolled and spans 17 to 25 um by itself (p.14041). The gate of 14 to 25 um equals the input uncertainty and accepts nearly any correct setup. Proposed: `grade: C`, with `upper oxide thickness on the measured die` as the missing input.
- **Major** Missing entry: `nitride index +/-0.04 and thickness +/-10 nm (the paper's own deviation range, Table 2, p.14043)`, `effect: decay length by tens of per cent (scaling estimate), emission angle by about 0.6 deg each`.
- **Minor** `targets[loop transmission]` tests directionality only: overlap stays at 0.78 to 0.80 for any decay length of 14 to 25 um. The nominal design gives about 0.34 against 0.26 measured. Taper and guide loss are included in the measurement.
- `sanity_check` reproduced: 1.555, 1.502, -4.0 deg.

### wessling2022-gan-microlens
- **Major** `grade`, `targets[focal distance]`. The +/-1.0 um gate accepts plain ray optics for lenses 2 and 3 (2.7 and 1.9 against 2.0 and 1.5 um). Only lens 1 (5.8 against 4.5) separates the methods, by 0.3 um beyond the gate. The authors also say lens 3 has no clear focal signature (p.8). Proposed: `grade: C`; grade lens 1 only; the missing input is a sharper focus measurement.
- **Major** `targets[].definition`. The measurement uses the brightest spot above the lens, but the simulation uses the apparent symmetry point of the focal spot (p.6-7). The computed fields in Fig. 6(a) show several maxima along the axis. Proposed: `report both the maximum and the centre of the axial profile, averaged over 475-575 nm`.
- **Minor** `missing[mesa index and layer split]`. The split is in the paper: 0.25 um AlN and 1.7 um AlGaN graded from 75 to 25 % Al (p.4). The authors' model uses a uniform 38 %. Replace the assumption.
- **Minor** `geometry`. Diameter, height and radius are over-determined: diameter and height give radii of 8.56, 4.17 and 2.82 um against fitted 8.3, 3.8 and 2.7. State which two define the model. A parabola fits the measured profile slightly better (p.6).
- **Minor** `citation`. Title in the arXiv version read says "transfer print based". Volume and page are absent from the record and from that preprint; look them up.
- `sanity_check` reproduced: 5.8, 2.7, 1.9 um.

### sun2011-chip-to-chip-misalignment
- **Major** `missing`. The mode of the oxide beam alone is too large. Auditor estimate, separable beam mode without silicon: 4.5 dB (X), 1.8 dB (Y) and 3.1 dB (5 um gap) against measured TE 6.5, 3.3 and 5.1. The silicon tip must therefore confine the light, and its width is only a design value. Estimated TE field decay length in oxide: 1.90, 1.25 and 0.92 um for tips of 40, 60 and 80 nm. Missing entry: `fabricated tip width, assumed 60 nm, range 40 to 80 nm, effect: strong on all three targets, may exceed the gates`. Run this sweep first; if it exceeds the gates, grade C.
- **Major** `missing[last 1 um without silicon]`. Same reason: this is not a small correction, because the tip sets the mode size. Compute the expansion; do not use the tip mode or the beam mode alone.
- **Minor** facet reflections are absent at butt contact and present with a gap, so they do not cancel in the 5 um target.
- **Minor** annealing thins the oxide by roughly 25 to 30 nm (Fig. 3(a) reading), a negligible change.
- Fig. 6 readings support all six values: TE X 6.4 and 6.1, TE Y 3.2 and 2.7, TM X 5.2 and 5.5, TM Y 2.8 and 2.6, gap 4.9 dB.
- `sanity_check` arithmetic is right (6.0 and 2.4 dB), but its radii were assumed; the 3.8 dB gap value was not recomputed.

### priyadarshini2024-heated-dbr-cavity
- **Major** `targets[rise and fall time]`. Q of about 17,000 means a 91 pm line. The drive is about 6 mW at 1 kohm, which shifts the line several widths. The photodiode then records the line crossing the laser, not the temperature. Laser detuning, drive offset (0 to 2.5 V or +/-1.25 V) and the time definition are not given. Proposed `suggested_tolerance`: `not usable`; missing entry: `laser detuning and drive offset`.
- **Major** `targets[resonance shift]`. The paper calls the shift linear, but Fig. 14(a) readings give about 67, 70, 82, 89 and 92 pm/mW at 3.74, 8.5, 20.26, 36.67 and 46.75 mW. Add the series as `figure_read`, and add to `risks`: `shift per mW rises with power; a constant-property model cannot reproduce this`.
- **Minor** `geometry[rib etch]`. The record is right. The paper calls h = 150 nm the rib height, but Fig. 2(c) draws it as the slab, and the process section gives a 70 nm etch. A 150 nm slab gives an index of 2.663 (auditor estimate) against 2.663 needed. Add this note.
- **Minor** add input width W0, 437 nm measured and 450 designed (p.27423), and cavity length 146 nm designed. The chip sat on a temperature-controlled stage (p.27426).
- `sanity_check` reproduced: 21 ohm, 58 K, ratio 0.80, 92 pm/mW.

### samusenko2016-sion-coupler-850nm
- **Major** `missing[coupling in the approach bends]`. Bends of 100 um radius (Fig. 3, p.971) add about 10 um of equivalent length (auditor estimate), about 20 % of 48 um and more than the 12 % gate. Proposed range: `about 10 um equivalent`; `integrate the coupling along the bends`.
- **Major** `targets[50/50 coupling length]`. The authors force the fit through zero length. A free fit of the point data gives offsets of 16 to 28 um and slope-based lengths of 68 and 80 um for BS3, against 48 and 65. Proposed: `information only`; grade the point data with bends included.
- **Minor** `sanity_check`. 50.7 and 66.6 um reproduced. For 305 nm film and 900 nm width the auditor gets 43.8 um, not 36. The agreement at 350 nm ignores the bends, so it is partly coincidence.
- **Minor** `properties_needed` should list film dispersion for the ring target. An index error of 0.003 changes the length by about 3 %.

### Record held privately
- Values and findings are in the private set and are not published here.

### baghban2017-tfln-sidewall-bragg
- **Major** `missing[top or mid-height width]`. The effect on band width is about a factor 2, not "moderate". Auditor estimate for 50 nm corrugation: about 26 nm for a 700 nm mean width and 12 nm for 970 nm, against 10.8 measured; for 125 nm, 67 and 31 against 23.
- **Major** same field: selecting the width from the centre wavelength turns that target into a fit. The estimated centres (1498 and 1531 nm for mean widths 0.70 and 0.76 um; 1610 and 1625 nm for 0.97 and 1.03) also favour the opposite choice from the band width. Proposed: `take the stated width as the top width, because the chromium mask defines the top (Fig. 1(e,f), p.32325); do not select from the results`.
- **Minor** the plotted spectra are already corrected for propagation loss (p.32328); reword the 76 dB/cm entry.
- **Minor** a 2D effective-index solve is poor for 45 deg walls. Use local modes and a transfer matrix.

### dwivedi2015-tolerant-mzi
- Atlas folder: `dwivedi2015a`.
- **Major** `missing[upper cladding]`. It matters for device 1 too: 92 pm/nm in air and 132 in oxide (auditor estimate; compare the difference, not the absolute values against 48), a 40 pm/nm change against a 20 gate. Proposed rule, made before looking at targets: `solve the 450 x 220 nm mode and choose the cladding that matches the paper's own index (about 2.365 at 30 degC) and 73.6 pm/K in Fig. 1(e)`.
- **Minor** `targets[free spectral range]`: seven fringes in Fig. 4 give about 4.80 nm, better than "around 5".
- **Minor** the 15 pm/K long-wave gate for device 2 is taken from the authors' model error; say so.
- `sanity_check` reproduced: 4.70 nm.

### im2020-sin-grating-antenna
- **Major** `targets[steering range]`. The recommended 2D slab (index 1.94) gives 14.35 deg at 1530 nm and 7.80 at 1630, a range of 6.55 deg against 7.4. The miss is twice the 0.4 deg gate. The antenna guide width, not given, controls the group index. Proposed tolerance: `1.0 deg in 2D`; add steering to the effect of `missing[antenna waveguide width]`.
- **Major** `targets[wavelength of the efficiency maximum]`. The gate of 10 nm is below the record's own 15 nm per 1 % of cavity thickness. Proposed: `20 nm`.
- **Minor** the text does not name the device for 12.5 deg (Fig. 4(c)).
- `sanity_check` reproduced: 1.761, 1.790, 13.0 deg; 69.6 and 27.05 nm.

### gupta2017-soi-rib-couplers
- **Major** `targets[half fringe of D2]`. The group index difference is near zero. Auditor estimate: -0.013 nominal, +0.009 and -0.035 for +5 and -5 nm slab height, -0.025 for +10 nm width. The fringe can change by factors, so 59 +/-12 nm is not defensible. Proposed: `not graded; report that the magnitude of the group index difference is below about 0.06`.
- **Minor** D1 fringe and D2 beat period gates hold: about 1.6 nm and 0.5 um per 5 nm of slab height.
- **Minor** use the SEM width of 360 nm for D2, noting that the paper does not say which device was imaged.
- `sanity_check` reproduced: 0.0775, 0.141, 0.041; the printed 0.036 is inconsistent.

### Record held privately
- Values and findings are in the private set and are not published here.

### sacher2014-dual-level-coupler
- Atlas folder: `sacher2014b`.
- **Major** `geometry[offsets]`, `[extra teeth]`. The reference edges are missing, and a wrong choice shifts teeth by hundreds of nm. Reading of Fig. 2(c) to scale: `offset L = distance by which the waveguide-side edge of a silicon tooth lies beyond the waveguide-side edge of its nitride tooth, toward the waveguide. Extra teeth, edge to edge: 775 nm from the start of the unbroken nitride to the 425 nm tooth, then 875 nm to the 200 nm tooth`. The paper confirms that the silicon teeth lead toward the waveguide (p.10943).
- **Minor** `missing[two of the eleven periods]` is consistent: 2 silicon-only, 9 listed and 5 repeated make 16.
- **Minor** the single-coupler value is the square root of a two-coupler measurement (p.10945).
- `sanity_check` reproduced: 1.614.

### besse1994-inp-mmi
- **Minor** `targets[cross coupler against width]`. At 17.75 um the measured 1.85 dB is about 1.2 dB above the analytic curve, not 1. Proposed tolerance: `1.3 dB`, or leave that point out. A 0.1 um width error is about 0.8 dB here.
- **Minor** `engine.missing`: 18 x 1060 um at index 3.3 is about 2300 wavelengths long; use modal propagation. The closest existing case is 2 x 4.6 um.
- `sanity_check` reproduced: 1067 um.

### gatkine2017-sin-awg
- **Minor** 9.0 and 1.6 nm are printed labels, not `figure_read`; the peaks read 8.8 nm apart.
- **Minor** the 0.4 nm gate is loose: 10 % of film thickness moves the range by about 0.13 nm (auditor estimate). 0.25 nm is enough.
- **Minor** optional `paper_sim` target: TE index 1.4659 and TM 1.4473 (Fig. 1, p.17923).
- `sanity_check` agrees: 9.10 and 1.57 nm.

## Engine readiness

- **Minor** xu2021, sacher2014 and romerogarcia2013 are marked `now`. Driven 2D waves, ports, absorbing layers and line integrals exist, but there is no built-in overlap with a tilted Gaussian. The existing grating case only integrates power flux. The expression language has exp and complex functions, so a custom line integral looks possible, but none was run. Proposed `missing`: `fibre-mode overlap must be written as a custom line integral`. Period slope and decay length do not need it.
- wessling2022 `gap` is right: the axisymmetric Maxwell module solves eigenmodes only.
- sun2011 `gap` is right: no displaced-mode overlap was found.
- priyadarshini2024 `gap` is right: driven 3D waves are not in the chunk 4 plan.

## DOI, citation and dimensions

- All 17 DOIs match the front matter of the papers read. They were not resolved on the web.
- **Minor** xu2021, dwivedi2015 and sacher2014 need the atlas folder id stated. The plain names point to other papers.
- Device dimensions are design values except where a record or this file says measured.

## Checked and not checked

Checked for every record: target values, units, conditions and locators; geometry; DOI; authors' fits; sanity arithmetic. Pages holding figure-read targets were viewed.

Not checked:
- engine results of any kind; every sensitivity here is an estimate;
- a working Gaussian overlap in post-processing;
- supplements, companion papers and references cited by the papers;
- licence terms beyond the front matter;
- bucio2017: the 17 pm/K thermal estimate;
- baghban2017: the effect of +/-10 nm of film thickness;
- sun2011: a full mode solve with the silicon tip, and the 3.8 dB Gaussian gap value;
- romerogarcia2013: the paper's spatial tolerances in Table 1.

Independence caveat: SCREENING.md was read during the audit, so grade opinions are not fully blind.
