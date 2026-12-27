# Audit of the P1 records

Date: 2026-12-26. Fresh-context audit of the 16 YAML records against the source papers, plus a check of the 24 papers that SCREENING.md lists as having no local text. Nothing was simulated and no existing file was changed. Paper content is paraphrased.

- "Reading" = read by eye from a page image. "Auditor estimate" = closed-form slab, planar multilayer or effective-index calculation by the auditor, not the engine. Use these for relative sensitivity, not as reference values.
- Independence caveat: the record grades were seen in a file listing before the papers were read, so the grade opinions are not fully blind.
- Severity: blocker = the case would be set up wrongly or cannot support its claim; major = changes a gate, a grade or an input that matters; minor = wording or completeness.

## Verdicts

| Record | Grade now | Verdict | Proposed grade | Main reason |
|---|---|---|---|---|
| bauters2013-thin-sin-birefringence-leakage | A | downgrade | B | nitride index and film thickness error move the target by as much as the tolerance; leaky-mode widths are inferred |
| bellegarde2018-si-roughness-loss | C | correct with changes | C | the sanity check disagrees with the paper's own theory curve |
| boes2019-ln-lateral-leakage | B | correct with changes | B | nitride index is a strong input, not a weak one; TM gate conflicts with the figure |
| cai2019-ln-buried-oxide-leakage | B | correct with changes | B | oxide thickness error not listed; anisotropy is barely tested |
| dulkeith2006-si-wire-group-index | A | correct with changes | A for TE only | TE is safe inside 2 %; TM is not |
| fujisawa2017-si-clothoid-bend | A | downgrade | B | tolerance passes a zero-loss answer; paper simulations differ among themselves |
| fukuda2008-offaxis-rotator | C | confirmed, minor changes | C | overcladding unknown |
| hu2009-ln-wire-group-index | B | confirmed, minor changes | B | weak gate, honestly stated |
| kim2014-si-tilted-mmi-crossing | B | correct with changes | B | measured loss is a four-point fit with a large error that is not given |
| kitoh1995-silica-offset-bends | B | correct with changes | B for 40 mm; radiation targets blocked | two lateral shifts in the paper are inconsistent |
| kiyat2004-soi-rib-polarization-coupler | B | correct with changes | B | sanity check uses the wrong length; etch and gap error not listed |
| li2014-flexible-glass-photonics | B | correct with changes | B | strain target is the analytic curve, not the finite element curve; sign gate is fragile |
| sanchis2007-si-angled-crossing | B | confirmed, minor changes | B | |
| soldano1994-inp-metal-clad-splitter | A | downgrade | B | loss is set by the 5 nm titanium layer and the oxide thickness |
| turner2006-si-dispersion-widths | B | correct with changes | B | absolute group index is not a valid gate; default silicon table cannot give dispersion |
| zhu2011-al-si-plasmonic-slot | B | correct with changes | B | the narrowest core should be excluded in all three series |

No record is rejected. One grade A survives (dulkeith2006, TE only).

## Blockers

### kitoh1995: arc angle and lateral shift contradict each other
- Field: geometry (`S-bend lateral shift`, `arc angle at 15 mm`); targets that depend on radiation.
- Paper: the experiment section gives a 100 um lateral shift; the theory section uses 3.31 deg arcs at 15 mm radius. For two equal arcs, cos(theta) = 1 - H/(2R): 3.31 deg corresponds to H = 50 um, and 100 um corresponds to 4.68 deg. The record lists both as facts.
- Effect: arc length and radiation loss per S-bend differ by 41 %. This decides the 10-20 mm targets. The 40 mm offset target is pure junction overlap and is not affected.
- Proposed text: `arc angle: compute from H = 100 um (4.68 deg at 15 mm); the paper's 3.31 deg corresponds to 50 um and is inconsistent with it`. Add to `missing`: `true lateral shift, 100 um, range 50-100 um, effect +/-0 at 40 mm, factor 1.41 on radiation loss at 15 mm`. Make the radiation targets secondary until resolved.

## The four grade A records

### bauters2013: downgrade to B
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | missing | Thickness is only designed and its error is not listed. Auditor estimate (slab): 1 nm moves birefringence by 4.8 % at 40 nm and 1.5 % at 100 nm. | add `film thickness, nominal, +/-1-2 nm (our assumption), 5-10 % at 40 nm, 1.5-3 % at 100 nm` |
| major | missing, nitride index | The record says about 2 %, at most 4 %, for 0.01 of index. Auditor estimate: 4.9 % (40 nm) and 4.5 % (100 nm). The repo itself holds two values 0.019 apart (1.996 and 1.977), which is 8-9 %. | `about 5 % per 0.01; the two library values differ by 8-9 %` |
| major | suggested_tolerance | 8 % and 5 % are inside the combined index and thickness error. | `15 % absolute; gate the 100 nm to 40 nm ratio, 5.8, at 10 %` (index error largely cancels) |
| major | geometry, TM leakage | The width of the thin-clad straight guide is not stated in the paper. 2.8 um is an inference mentioned only inside `conditions`. | move to `missing`; say it is inferred |
| major | target, thin-clad TM | Fig. 6(c) shows the TM field filling the oxide, so this is not one weakly leaky guided mode. A single exponential with length is doubtful. | mark secondary; state that mode identification is part of the case |
| minor | target, S-bend TM | At 1540 nm the image reads about 54 dB, not 52. 1500 nm (38) is correct. | `[1540, 54]` |
| minor | sanity_check | A check exists. The paper's simulated loss per 90 deg (Fig. 2(a), reading about 9 dB at 1500 nm and 14 dB at 1550 nm), times four, gives 36 and 56 dB against about 38 and 56-57 dB measured. This supports the assumed 360 deg total. | add |

### soldano1994: downgrade to B
Auditor estimate with a planar stack and the paper's indices at 1507 nm: loss 1.86 (TE) and 0.78 (TM) dB/cm, TM index shift 4.16e-4. The paper calculates 1.8, 0.8 and 4.3e-4, so the inputs are self-consistent. The same stack then gives:

| Change | TE loss | TM loss | TM index shift |
|---|---|---|---|
| titanium 3 / 7 nm instead of 5 | -33 / +34 % | -37 / +39 % | under 1 % |
| no titanium | -80 % | -87 % | under 1 % |
| oxide 108 / 132 nm instead of 120 | +33 / -25 % | +40 / -28 % | +7 / -5 % |
| gold 0.53 - 10.8j (repo default) instead of 0.18 - 10.2j | +23 % | +11 % | under 1 % |

| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | grade, missing | Loss is a titanium measurement: the approximately 5 nm layer supplies about 80 % of it. A 2 nm error moves TE loss by 0.6 dB/cm, the whole tolerance. "Not evaluated" understates this. | grade B; add the table above |
| major | missing | Oxide thickness error is absent, although the paper itself discusses extinction lost for 5-10 % oxide deviation. | add `oxide, 120 nm, +/-10 %, loss +/-25-40 %, half-wave length +/-7 %` |
| major | targets | The robust gate is the TM index shift (through the 1.76 mm length), not the loss. | loss `factor of 1.5`; length `10 %` stays |
| minor | materials | Indices come from a model at 1550 nm; targets are near 1507 nm. | state it |
| minor | materials, titanium | `in_repo: true` misleads: titanium.yaml has no optical constants. | `in_repo: false (no optical data); use the paper value` |
| minor | targets | 1.8 and 0.8 dB/cm are printed in the text, not read from a figure. The wavelength of the loss measurement is not stated. The length optimum is flat from about 1.6 to 1.85 mm. | correct `uncertainty` and `conditions` |
| minor | sanity_check | Circular: it combines the paper's own simulated index shift with its own design rule. | replace by the planar estimate above |

### fujisawa2017: downgrade to B
Inputs are nearly complete, but no gate as written supports the claim.

| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | target, loss per bend | The chip range widened by 0.004 dB runs from -0.004 to 0.009 dB for A = 2.4. A solver that returns zero passes. | gate the difference between the circular and the A = 2.4 bend: 0.017 dB measured, 0.0195 dB in the paper model, tolerance 0.004 dB |
| major | target, simulated loss | Two sets of paper simulations disagree at nominal width: 0.0243 and 0.0048 dB (Figs. 3, 8) against about 0.021 and 0.0016 dB (Fig. 12, reading). | 15 % on absolute values is not meaningful; `not a gate` or 0.004 dB absolute |
| minor | missing, width | "Not evaluated" is wrong. Fig. 12 shows the effect of +/-10 nm: roughly 0.001 dB (reading). | quote it |
| minor | missing | Oxide thickness, substrate and sidewall angle are not stated. | add |
| minor | sanity_check | The model at 0.0243 dB lies outside the measured chip range for the circular bend (maximum 0.0215). | say outside, 28 % above the mean |

### dulkeith2006: grade A holds for TE
Auditor estimate (effective index, TE at 1550 nm): +10 nm width moves n_g by -0.4 %, +5 nm height by less than 0.1 %, +0.01 silicon index by 0.3 %. The sum is well inside 2 %, and width and height were imaged. The TE gate is justified and discriminating.

| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | target, n_g TM | n_g falls steeply near 1500 nm. For +5 nm height the auditor estimates 2 % (effective index, unreliable near cutoff) to 5 % (from the measured slope). The unresolved 0-50 nm mask residue adds to that. | label TM `secondary, B quality`; gate only 1250-1350 nm |
| minor | target, n_g TM | Scatter at 1250-1350 nm reads about 0.2, not 0.15. | `0.2` |
| minor | locator | The TM long-wavelength limit is discussed on pp. 3858-3859. | correct |

## Other records

### turner2006: correct with changes
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | target, n_g | The authors allow a constant offset up to 4 % from length and focus. A 1 % gate on three samples, with the fourth dropped because it misses, selects samples by agreement. | `not a gate` for all four widths; use n_g differences with wavelength only |
| major | engine, materials | The default silicon index is a four-decimal table with linear interpolation, so its second derivative is meaningless. | `use the li1980_eq22 fit`; the other fit in the file starts at 1.357 um and misses the 1.345 um points |
| major | missing | Height error is not listed. | add `300 nm, +/-5 nm (our assumption), not evaluated` |
| minor | target, zero dispersion | 0.02 um tolerance against about 0.011 um for each 10 nm of width (from the 600 and 650 nm samples). | 0.03 um |

Table readings, the 1030 ps/nm/km arithmetic and the DOI are correct.

### hu2009: confirmed
Group-index readings, the 27 deg wall and the bulk values (2.264, 2.182; recomputed) are correct.
- minor: 730 and 460 nm are stated without a measurement method; use `kind: designed or stated`.
- minor: the 1.3 against 1.2 um oxide discrepancy belongs in `missing`.

### cai2019: correct with changes
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | missing | Oxide thickness error is absent. Auditor estimate (slab): 50 nm changes leakage at 1 um oxide by a factor of 1.7. The slope of the paper's contours gives 1.6. That alone equals the tolerance. Film thickness +/-20 nm adds about 1.2-1.4. | add; tolerance `factor of 2.5` on differences |
| major | value, summary | Along Z in a Y-cut film both transverse axes see n_o, so the anisotropic tensor is hardly exercised. | `leakage into a high-index substrate`; drop the anisotropy claim |
| minor | geometry | The 500 nm film is given in Sec. 2.1 and Fig. 2(a), not the fabrication section. | correct locator |
| minor | engine | No sim or test in the repo combines an anisotropic index with absorbing layers. The code path exists. | `now, untested combination` |

Table 1 values and both differences are correct.

### boes2019: correct with changes
Auditor estimate (effective index): onset 1511 nm with the paper's nitride index model (1.996 at 1550 nm) against 1510 nm in the paper, and 22 nm per 10 nm of film, equal to the paper.

| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | missing, SiN index | The record calls it weaker than thickness. Auditor estimate: about 8 nm of onset for 0.01 of index, so 1.90-2.00 spans about 80 nm, far beyond the 30 nm tolerance. The paper's Fig. 5 shows insensitivity to nitride thickness, not to index. | `1.98 (sputtered film of the same group, chang2016, 10.1364/optica.3.000531), +/-0.02 (our assumption), +/-16 nm` |
| major | target, onset | Combined with +/-10 nm of film thickness the error is about 30 nm before index-model error. | tolerance `40 nm` |
| major | target, TM | Fig. 6 is not flat: TM falls about 1 dB below 1485 nm (reading), about 2 dB/cm over 5 mm. | drop the 0.5 dB/cm bound; gate `no sharp TM step at the TE onset` |
| major | missing | Lithium niobate index error is absent; the paper names it as a cause. Auditor estimate: +0.001 on n_o or n_e moves the onset by +9 or -8 nm. | add |
| minor | materials | The simulated target uses Luke 2015 for nitride and Zelmon 1997 for the film (paper refs. 18, 19). | state; both sets are needed to reproduce 1510 nm |
| minor | sanity_check | Circular: it repeats the authors' after-the-fact 690 nm explanation. | use the auditor estimate |
| minor | engine | Anisotropic index with lateral absorbing layers is not covered by any repo sim. | `now, untested combination` |

### bellegarde2018: correct with changes, stays C
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | sanity_check | It puts theory a factor 2-3 below the data. In the paper the theory curve lies above the baseline data for widths over 380 nm (Fig. 4(a); reading about 10.5, 7.5, 5.8, 3.8 dB/cm at 380, 480, 580, 780 nm, 1310 nm). The auditor's own evaluation (core 3.5, 1.3 nm, 27 nm) gives 3.3, 2.0, 1.3, 0.6: near the scout's, 3-6 times below the paper curve. Neither reproduces the published curve. | state the conflict; `do not use this formula as a reference until the paper curve is reproduced` |
| major | grade reason | The unknown floor explains the annealed series. For the baseline series the paper blames wall scattering at large widths and other losses at small widths. | `C: scattering prefactor unresolved by a factor of 3-6, and unknown floor for annealed guides` |
| minor | targets | The 1550 nm baseline series (reading 4.69, 3.2, 3.25, 1.9, 1.89 dB/cm at 380-780 nm) is omitted. | add |

### fukuda2008: confirmed, C
- minor: an overcladding is drawn in Figs. 1(b) and 2(b) without a material. Running air as an alternative is therefore unlikely; say so.
- minor: the measured offset series, Fig. 9(b), is omitted.
- Figure readings and 45.7 um are correct.

### kim2014: correct with changes
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | target, insertion loss | Uncertainty is given as N/A. Fig. 6 has four points (1, 6, 11, 16 crossings; reading -16.2, -17.0, -17.4, -21.0 dB). An auditor refit gives 0.30 dB with a standard error of about 0.10 dB. | `uncertainty 0.10 dB`; tolerance `0.2 dB` |
| major | missing | The cladding index of the paper's 2D model is not stated. | add `1.444, range 1.44-1.45` |
| minor | targets | The TM crossing is omitted (105 deg, 1.5 um wide, 6.3 um long, measured crosstalk about -48 dB). | add |
| minor | pages_read | Text only; targets come from figures. | view Figs. 3, 6, 7 |

### kitoh1995: other findings
- major, sanity_check: circular. The 5.66 um spot is derived from A = 8.78, a fit to the same data. Independent check: the Marcuse spot for 8 um and 0.3 % is about 5.6 um, giving 0.52 dB for the 40 mm, 1 um offset point against 0.48-0.51 dB measured. The conclusion stands.
- minor, target A for TM: the authors calculate 10.7 against 8.78 measured, so a correct engine should miss the TM value by about 20 %. Gate TE (8.26 against 8.35).
- Figs. 10 and 11 and Table I readings are correct.

### kiyat2004: correct with changes
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | sanity_check | It uses 240 um (110 + 130) but compares with the 120 um device. At 120 + 130 = 250 um it gives 0.94, and at 100 + 130 = 230 um 0.78; measured 0.86 and 0.63. | replace; agreement is 0.08-0.15, not 0.01 |
| major | missing | Etch depth and gap errors appear only in a tolerance reason. | add with a sensitivity run |
| major | sanity_check, missing | The same 130 um S-bend length is applied to TE and TM. Coupling decays differently with gap for the two. | require a gap sweep for each polarisation |
| minor | target, supermodes | The TM splitting of 0.0032 gives a TM to TE ratio of 1.78; the paper's ratio curve at 0.7 um reads about 1.96, so the splitting is nearer 0.0029. The ratio reaches 2 at about 0.72 um in the figure, 0.8 um in the text. | correct; widen the gap tolerance |
| minor | target, 1.4 um gap | At 2450 um the printed 9.7 dB extinction corresponds to 0.097, not 0.12. | correct |
| minor | geometry | +/-20 nm on silicon is a wafer specification. | `kind: designed` |

### li2014: correct with changes
| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | target, surface strain | 1.1 % is the authors' analytic curve. Their finite element curve reads 0.85-0.9 % (Fig. 2(c)). A 5 % gate at 1.1 % would fail a correct solver. | `0.87 % finite element, 1.1 % analytic; tolerance 15 % on the former` |
| major | target, 11.4/7.5 sample | The sign gate rests on 0.13 um between device (11.40 um) and neutral plane (11.27 um from Eq. 1). Small thickness or modulus errors flip it. | keep `magnitude below 10 % of the 2.8/19.9 slope`; drop the sign |
| major | engine | Slope ratios and the null need only bending strain at the device plane. | split: `now` for normalised slopes, `gap` for absolute shift |
| minor | geometry | The 0.9 x 0.4 um guide belongs to the interlayer coupler. Disk thickness is not given for the bent device. | correct; add to `missing` |

Eq. 1 recomputed: 11.27 um, 1.13 %. The shift readings in Fig. 3(a) are correct within about 0.03 nm.

### sanchis2007: confirmed
Figure readings are correct.
- minor, missing: fabricated width and height error and the silicon index are not listed. Loss changes by about 0.33 dB/deg near 40 deg, so angle error matters there.

### zhu2011: correct with changes
The planar estimate was reproduced: 0.82, 1.15, 1.43, 1.84 dB/um at 134, 80, 50, 21 nm.

| Severity | Field | Finding | Proposed replacement |
|---|---|---|---|
| major | targets | Only the 23 nm oxide point is excluded, but the reason given (narrow core loses its rectangular profile) holds equally for 21 and 26 nm. The 26 nm hafnia point stays in although the profile is the same; it happens to agree. | exclude all three |
| major | tolerance_reason | The authors' own 3D theory misses by 15 % at 21 nm (1.98 against 1.72) and about 10 % at 134 nm (1.04 against 0.95), so 15 % has little margin. | 20 % |
| minor | geometry | Widths of the aluminium samples are partly inferred: micrographs are shown for the 82 and 85 nm cores, and others follow from the copper sample or oxidation consumption. | `kind: derived` except 82 and 85 |
| minor | geometry | The 10 nm top insulator applies to the 12 nm oxide samples only. | per series |

Material choice is not a problem: the auditor's planar loss moves by 1-4 % between the paper value and the two aluminium data sets in the repo.

## Engine readiness

Read in the code, not run.
- Leakage, bend modes and metal loss: present in the mode solver, and leakage and bend loss have sims (leaky-si-wire, si-wire-bend). `now` is right for bauters, soldano, zhu, dulkeith, turner, hu.
- Absorbing layers cannot be combined with the thermo- or electro-optic couplings. No P1 record needs that.
- Tilted ports (kim2014, sanchis2007): the 2D wave solver accepts a straight port at any angle, but absorbing layers must be axis-aligned slabs outside the bounding box of the interior, and a port may not sit in a layer that stretches along its normal. A tilted port must therefore lie on a cut corner. This is a real constraint, and `gap` is fair until one run shows it works.
- "Hand post-process": no overlap integral between two separately computed modes was found in the physics or post packages (the overlap code there is electro-optic and optomechanical).
  - kitoh1995 needs field interpolation between a straight-guide and a bent-guide solution with a lateral shift, normalised with the bent metric.
  - fukuda2008 needs the field direction of two hybrid modes averaged over the core.
  - kiyat2004 needs splittings at about 6-10 gaps for each polarisation and an integral along an assumed S-bend.
  - bellegarde2018 needs a wall-field line integral combined with a roughness spectrum, which is a new feature.
  - One shared mode-overlap function would serve kitoh1995 and the 2D part of fujisawa2017.

## Citations
All 16 DOIs match the papers held. The kiyat2004 id carries the year of the DOI, while the paper appeared in the January 2005 issue; harmless.

## Part 2: the 24 papers without local text

They are 15 OFC 2026 papers and 9 ECTC papers. Recreating the filter gives 3283 components and 1330 papers (SCREENING.md says 3285 and 1331), with the same 24 missing.
- None is in the photonics atlas or electro-optic atlas reference folders, and none is in the NAS photonics-atlas folder.
- The 9 ECTC papers are held locally, PDF and text, in the packaging atlas reference folder under the ids below.
- The 15 OFC papers exist as extracted text in a local side-project folder. No PDF was found there or in the listing of its NAS archive, so their figures could not be checked.
- Likely accepts: none. Closest are two ECTC papers and OFC M2D.1.

| Paper | Held as | Likely accept | Reason |
|---|---|---|---|
| ECTC 51529.2024.00023 | PDF, text | no (C lead) | glass ion exchange: measured loss and coupling, but the index profile is only a peak value; diffusion life is modelled only |
| ECTC 51529.2024.00229 | PDF, text | no | mirror and polymer guide measured only as a 14 dB total |
| ECTC 51687.2025.00284 | PDF, text | no | transition losses of 0.009 and 0.013 dB without taper or gap dimensions |
| ECTC 51846.2026.00106 | PDF, text | no (C lead) | measured 90 deg bend loss against radius and mask width, but index profile not tabulated; may be in the authors' 2025 journal paper |
| ECTC 51909.2023.00009 | PDF, text | no | process paper; only roughness-limited propagation loss |
| ECTC 51909.2023.00048 | PDF, damaged text | no | propagation loss only; page images not viewed |
| ECTC 51909.2023.00108 | PDF, text | no | losses quoted without a cross-section |
| ECTC 51909.2023.00230 | PDF, text | no for P1 (lead for packaging scouts) | four 10 um x 100 um copper vias in series, measured to 67 GHz (reflection below -20 dB, loss below 2 dB); pad pitch and silicon resistivity not in the text |
| ECTC 51909.2023.00324 | PDF, text | no | 8.6 x 8.2 um polymer guide, 0.45 dB per facet; core and cladding indices not given |
| OFC M1C.4 | text only | no | three-mode fibre with calculated mode indices; radial profile only in a figure |
| OFC M1D.4 | text only | no | laser system; taper dimensions absent |
| OFC M1G.3 | text only | no | laser with memristor; guide sized, but the target depends on unknown carrier or oxide change |
| OFC M2D.1 | text only | no (C lead) | folded heater at 2.52 mW per pi, guide widths and spacing given; heater and oxide thicknesses not in the text |
| OFC M4D.5 | text only | no | 0.8 x 0.8 um nitride at 0.2 dB/cm, roughness limited; alignment curve is simulated |
| OFC Th1D.3 | text only | no | ion-exchanged fan-out, 0.0123 dB/cm at 6 mm radius; index profile not given |
| OFC Th1D.4 | text only | no | laser-written guide, 18-20 um and 0.005 index step stated, but the only target is total insertion loss |
| OFC Th3C.1 | text only | no | system demonstration; guide index not given |
| OFC Th3C.5 | text only | no | circuit demonstration; no layer stack for the heaters |
| OFC Th3F.7 | text only | no | graphene detector; no measured passive guide target |
| OFC Tu2D.3 | text only | no | foundry overview; losses only |
| OFC Tu2D.4 | text only | no | foundry overview; losses only |
| OFC W2A.15 | text only | no | U-turn loss is simulated only |
| OFC W3E.4 | text only | no | inverse-designed shape is not published in dimensions |
| OFC W4K.3 | text only | no | laser-written receiver; no index or cross-section |

## Not checked
- No case was run, so all sensitivities are closed-form estimates. The cai2019 and dulkeith2006 TM estimates are the least reliable.
- Sidewall-angle, height and cladding-dispersion effects for turner2006, and the trench shape for hu2009, were not estimated.
- Read only in part: the li2014 supplement, the coupling and bending sections of zhu2011, and the conclusions of kim2014 and sanchis2007.
- The combination of anisotropic index and absorbing layers was judged from source code only.
- Part 2: ECTC papers were judged from selected parts of the text layer, OFC papers from keyword passages plus partial reading. Figures were not viewed, so a dimension printed only in a figure would have been missed.
- Papers rejected or held in reserve in SCREENING.md were not re-judged.
