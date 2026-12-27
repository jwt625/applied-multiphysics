# K2 audit: package mechanics (fresh context)

Date: 2026-12-26. Sources read locally: text plus page images of the pages that hold the targets. No simulation, no web. Hand estimates are linear elastic laminates (biaxial, each layer with its own stress-free strain) written for this audit; they are estimates, not results.

## Verdicts

| Record | Was | Verdict | Now | Deciding point |
|---|---|---|---|---|
| godbole2026 | B | correct with changes | B, only at 35 % | Layer thickness spread and copper yield each move the target by about 30 %, above the 20 % claimed |
| lee2026 | B | downgrade | C | The panel's glass is not the glass in the material table; that alone moves the estimate by about 30 %, equal to the tolerance |
| noma2024 | B | downgrade | C | Stress-free temperature moves it 56 % against a 20 % tolerance; the hand check agrees only because the build-up layers were left out |
| (held privately) | B | correct with changes | B | Held privately: source marked restricted |
| (held privately) | B | correct with changes | B | Held privately until the journal paper is read |
| haneda2024 | C | correct with changes | C | Via is strongly tapered, not listed; proposed tolerances already fail the record's own estimate |
| saito2024 | C | correct with changes | C | Values confirmed; hand estimate not reproducible as described |
| okazaki2025 | C | confirmed (minor edits) | C | |
| zou2026 | C | reject | - | Authors name grain growth as the main cause at 300 C; no copper flow data at all |
| lyu2025 | C | reject | - | Record misstates the authors' explanation: they exclude microstructure and point to substrate bending, for which no data are given |

Result: 3 B, 5 C, 2 rejected. Grade A: none, agreed.

## Findings common to all records

| Severity | Field | Finding | Replacement |
|---|---|---|---|
| minor | engine notes on reference temperature | Claim confirmed and slightly understated. `packages/physics/src/couplings/core.ts` requires one `Tref` per thermal-expansion coupling, and `packages/physics/src/elastic/index.ts` throws if more than one such coupling enters an elastic physics. So it is one reference temperature per elastic physics | "One reference temperature per elastic physics (a second thermal-expansion coupling is refused). For a linear elastic end state, several stress-free temperatures are exact with a per-material override alpha_eff = (free strain from that layer's stress-free temperature to T_use) / (T_use - Tref); `sims/hybrid-bond-pad.yaml` already overrides alpha." |
| minor | engine.missing | Elastic physics takes isotropic E and nu only; no plasticity, creep, viscoelasticity, layer activation or large deflection exists. DevLog-068 lists plasticity as not in chunk 4. The `gap` labels are right. The `now` labels hold only for linear elastic end states | State this wherever `now` is used |
| minor | paper.licence | The IEEE Transactions paper zou2026 prints an all-rights-reserved notice that also names text and data mining and AI training; no open licence was seen in any of the IEEE papers | "IEEE copyright, no open licence seen; cite numbers only" instead of `unknown` |

---

## godbole2026: correct with changes (B at 35 %)

Confirmed: Table I values, Table II properties, Table III, Table IV row for 10 um depth, stress-free temperatures 180 C and 66.5 C (p.3), 1.1 mm warpage vehicle, maximum minus minimum definition (printed under each map in Fig. 1), citation. Hand estimate reproduced exactly: 117, 307, 483, 646, 796 um; plane strain 143 um for layer 1. Warpage is concave towards the build-up (Fig. 1, Fig. 3). No fit to the target.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | missing (layer thickness) | Not listed as missing. The authors model 5 um copper with 9 um dielectric as the lower extreme for plating and lamination variation (p.4). In the laminate this gives 70, 195, 314, 426, 533 um, that is -40 % to -33 % | Add: {input: actual layer thickness, assumption: 15 um dielectric and 7 um copper, range: 9 to 15 um and 5 to 7 um (paper, p.4), effect_on_target: -40 % at layer 1, -33 % at layer 5} |
| major | engine, missing (copper yield) | Reheating to 180 C puts elastic copper at about 260 MPa against the stated 172 MPa yield. With buried copper left at yield after cooling, the estimate is 117, 372, 608, 827, 1028 um: up to +29 %. "Linear superposition is an adequate stand-in" is not shown | Add: {input: copper stress after reheating, assumption: elastic (96 MPa at 25 C), range: 96 to 172 MPa, effect_on_target: 0 to +29 % at layer 5}. Readiness: "now for the elastic bound; copper plasticity is a gap" |
| major | targets[0].suggested_tolerance | 20 % on layers 4 and 5 is below three separate unknowns (thickness -33 %, copper +29 %, dielectric stress-free temperature 150 C -26 %) | "35 % at every layer; growth with every layer. Report the 9 um / 5 um and copper-at-yield bounds. Layer 3 is shown but not gated (air bubbles)" |
| major | targets[2] (5 um / 9 um model) | Elastic plane strain gives 86, 239, 385, 524, 656 um against the values in Table III: 18 to 26 % low from layer 2. A 10 % code check with elastic copper cannot pass. For 7 um / 15 um the same estimate is 143, 376, 593, 796, 983, within 7 % | "Layer 1 only at 10 %; layers 2 to 5 need elastic-plastic copper and the authors' activation order" |
| minor | missing (initial shape) | No map of the bare glass is given | Add: {input: bare-glass flatness, assumption: flat, range: N/A, effect_on_target: adds an unknown offset, most important at 88 um} |
| minor | missing (third unknown) | "Roughly 40 % lower dielectric contribution" is right for layer 1 only | "-40 % at layer 1, -26 % at layer 5 (total)" |
| minor | geometry | Table III layer thickness row has no locator to p.4; layer count text is loose in the paper (six pairs, 90 um dielectric and 42 um copper in total) | Add the totals; state that layer n sits on n-1 copper layers |

## lee2026: downgrade to C

Confirmed: 0.393 mm measured, 0.398 mm modelled, Table II rows used, cure 150 C / 60 min, stress-free 160 and 220 C, 0.0106 strain, 2000 cycles, 140 mm span, citation.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | grade; materials (core) | The panel is from Corning with 3.4 ppm/K (stated twice, p.2). Table II has 3.8 ppm/K, 77 GPa, 0.22: the same three numbers the same group gives for an AGC glass in godbole2026. So E and nu of the real glass are missing, and the record's assumption (3.8) contradicts the specimen | core: "Corning glass, grade not named; CTE 3.4 ppm/K (p.2); E and nu N/A. Table II values describe the authors' model, not this panel." missing: "assumption 3.4 ppm/K, model run at 3.8 as the code-to-code case" |
| major | targets[0].suggested_tolerance | Full-coverage laminate with a 50 um bond line: 0.43 mm (3.4) and 0.56 mm (3.8), a 30 % step for one input at a 30 % tolerance. The brief asks for C | grade: C. Missing input: glass grade with E, nu, CTE |
| major | sanity_check | The estimate assumes silicon everywhere. Dies and stacks cover 56 % of the package (14 x 18.5^2 + 8 x 10^2 mm2), and glass with equal film on both faces does not bend in the gaps. At 3.4 ppm/K a coverage-weighted value is about 0.24 to 0.35 mm, below the measurement; the apparent agreement at 0.38 mm is not evidence | Add that sentence; omitted bond line adds about 8 % at 50 um |
| major | targets[0].uncertainty | Fig. 10: at the left end the two diagonals read about -1.13 and -1.49 mm, a difference of 0.36 mm, almost the target itself | "Two diagonals differ by up to 0.36 mm at one end (figure_read); treat the fitted range as +-0.1 mm at best" |
| major | missing (adhesive) | The bonded parts use a named NAMICS epoxy; its modulus and CTE are not printed. The model uses copper pillars with a separate bump underfill row (9.4 GPa, 31 ppm/K below 83 C) as well as the die-attach row. The record lists only thickness as missing | Add: {input: adhesive modulus and CTE, assumption: die-attach row, range: 1.8 to 9.4 GPa, effect_on_target: not estimated} |
| minor | missing (thermal history) | The sketch in Fig. 10 shows balls on the measured package; ball attach is at 255 C, after the 150 C cure. Whether the part had seen reflow is not stated | Add as an unknown stress-free state. 150 instead of 160 C lowers the estimate by 9 % |
| minor | targets[0] sign | Not given | "Edges bend away from the die side (Fig. 9); the substrate shrinks more than the dies" |

## noma2024: downgrade to C

Confirmed: Tables I to III, all Fig. 4, 6 and 7 readings within the stated reading error, no simulation in the paper, no fit. Hand estimate reproduced (1086, 639, 528, 376 um).

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | grade, stress-free temperature | Neither a stress-free temperature nor the underfill cure temperature is in the paper. The record's own +56 % at 220 C exceeds its 20 % tolerance | grade: C. "150 C is an assumed cure temperature; no temperature is given for the cure" |
| major | sanity_check; missing (build-up) | The estimate gives the whole 1.8 mm the core's properties. Table I has eight full copper layers and 0.4 mm of build-up. With 15 um copper and 13 GPa / 20 ppm/K film at 150 C the laminate gives 1381, 1057, 982, 899 um for A to D: D is twice the measured 435. The A to D ratio is 1.5 against 2.3 measured (1.9 even with 3 um copper). So the agreement comes from leaving out the build-up, and "10 to 20 %" is too small | "Core-only laminate agrees, but adding the stated build-up doubles the result for core D and flattens the ratio between cores to about 1.5 against 2.3. Build-up film data and copper thickness effect: up to +140 % for D, +30 % for A" |
| major | targets (245 C) | At 245 C the profile is still high in the centre, flat under the chip (Fig. 5c), with the same sign as at 30 C. The thin 1.0 mm stiffener gives about 380 um there, more than the 2.5 mm ones. A chip on a higher-CTE substrate stress-free at 150 C bends the other way at 245 C. The record gives no sign | Add: "Same sign at both temperatures: centre high, chip side up. Do not gate 245 C until the bare package shape at 245 C is known" |
| minor | targets (unstiffened) definition | The word moire does not occur in the text; the instrument is not named | "Package warpage, method not stated" |
| minor | targets (adhesive) | Stiffener size for Fig. 4 is not stated; cores B and D are also plotted, including the only rising trend (D, about 330 to 455 um). "Weak dependence" holds for A and B only | Add B: 480, 500, 475, 515 and D: 330, 375, 370, 455 um at 70, 100, 150, 300 um (figure_read, 10 um); note core A has no 150 um point |
| minor | targets (Fig. 7) | Copper ratio is not stated for Fig. 7. After stiffener attach, B to D scatter between about +200 and -250 um, so the sign changes between samples | Add to risks: stiffened low-CTE cores are not repeatable in sign |

## Two records held privately

Their sources are slide decks; values and findings are not given here.

## haneda2024: correct with changes (C)

Confirmed: all Fig. 10 readings, tangential current direction, 3 um silicon, 0.25 um isolation, 1/r^2 guide curves, sign. Estimate reproduced (-3.8, -5.6, -7.9, -12.7 %).

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | geometry (taper) | Fig. 12 shows a clearly tapered via with a flared top. The vias are etched from the back and the resistors lie on the front face, where the via is narrow. Which level the quoted diameter refers to is not stated | Add: {input: via taper and reference level of the diameter, assumption: straight wall, range: figure_read from Fig. 12, effect_on_target: stress near the resistor scales with diameter squared} |
| major | targets tolerances | The elastic estimate gives a 3.3 to 1.8 um ratio of 3.4 against 2.2 measured (+50 %), against a 25 % tolerance; 1/r^2 gives 0.44 at 4.5 um against 0.65 measured, outside 0.15 | "Sign and order only, until a 3D run with taper and finite silicon shows whether the ratios are reachable" |
| minor | tolerance_reason | Ratios are independent of the temperature step only if every diameter has the same stress-free state; small vias can yield differently | Add that condition |
| minor | targets[2] | Points match the 2.6 um series of Fig. 10 | "Diameter not stated; values coincide with the 2.6 um series" |

## saito2024: correct with changes (C)

Confirmed: all Fig. 11 readings, Tables III, V, VI, Fig. 12 glass value, compound B, viscoelastic mold in the authors' model, 19 % for 130 to 150 C. Readiness gap agreed.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| minor | sanity_check | Mixing rule and silicon data are not stated and I could not reproduce it. A stiffness-weighted mixture gives -1535, -998, -733 um after cure and -1172, -675, -435 after grinding, closer to the data | State the rule and inputs, or use these values: high by 1.1 to 1.3 after cure, within 20 % after grinding |
| minor | geometry | Die gaps are printed dimensions, not readings. Area fractions from the counts are 37, 54 and 68 %; the paper's 33, 49, 61 % are volume fractions before grinding | kind: designed; add the area fractions for use after grinding |
| minor | targets sign | Not explained | "Negative: edges bend towards the mold side (Fig. 12)" |
| minor | names | Paper calls the layouts Structure-A, B, C | Use the paper's names |
| minor | missing | Die-attach cure temperature and film stiffness are not listed as inputs | Add both, effect not estimated |

## okazaki2025: confirmed (C)

Confirmed: geometry, Table I, all curves within 8 um, sign convention, estimate (195 to 287 and 143 to 212 um). Core laminate data decide the grade; agreed.

| Severity | Field | Source | Replacement |
|---|---|---|---|
| minor | boundary_conditions locator | The 165 C cure is on p.3, not p.2 | "p.3" |
| minor | materials (GCP) | Table I prints 12 ppm/K for 150-240 C clearly | Drop "confirmation needed"; it is a glass-cloth film |
| minor | missing | Moire reference, and cooling or heating direction of the sweep, are not stated; bare substrate warpage is called minimal (Fig. 3) | Add both; the second supports a symmetric-substrate assumption |
| minor | paper.citation | Pages missing | "pp. 847-851" |

## zou2026: reject

Confirmed: every protrusion value in Fig. 4, geometry, anneal cycle, 1.25 um free expansion.

| Severity | Field | Source | Replacement |
|---|---|---|---|
| blocker | grade, sanity_check | The authors state that grain growth is the main cause of protrusion, and at 300 C the driving force is grain-boundary energy (abstract, p.4-6). The claim that "the target tests plasticity alone" contradicts them. Yield, hardening, creep and grain growth are all missing; any yield curve chosen to match would be a fit | Reject as a validation case. Keep as a lead: "calibration data for a copper anneal model" |
| major | boundary_conditions (stress-free 23 C) | The paper gives 23 C as the bath temperature only; it does not call it stress-free | source: assumed |
| minor | targets uncertainty | One via per condition, at the same wafer position (p.3); solid vias already bulge before the anneal (Fig. 3) | Add both |
| minor | geometry (seed) | 2 um is the nominal thickness on the wafer surface, not on the wall | Add |

## lyu2025: reject

Confirmed: geometry, 400 C for 1 h, conversion factor, Fig. 6 mean values within 5 MPa.

| Severity | Field | Source | Replacement |
|---|---|---|---|
| blocker | risks, missing | The record says the authors link the trend to microstructure. They say the opposite: grain size after the anneal is the same for all depths, and the difference is put down to substrate bending (p.3-5). No die size, wafer thickness, array extent or bow is given, so the bending part cannot be computed | "The authors exclude microstructure and attribute the trend to global bending; the inputs for that are not given" |
| major | grade | Two decisive inputs missing (stress-free state of the copper, bending of the sample). Every proposed tolerance is a trend, and the record itself expects the model to miss the trend | Reject. Would become C with sample size, thickness and bow from the authors |
| minor | targets uncertainty | At aspect ratio 7 the single scans at the centre spread from about -20 to +85 MPa around a mean of 33 | "Scan spread up to +-50 MPa; means of ten scans" |

---

## Part 2: second-pass rejects read again

Text sections on the result, and the page images that hold it, were read for 14 sources. All 14 stay rejected; no new record was written.

| Source | Verdict | Reason after reading |
|---|---|---|
| 10.4071/001c.74775 | reject | Dimensions are better than stated (chiplets 9.96 x 7.06 x 0.72 mm, bridge 20 um, module 10.60 x 14.94 mm, mold at 140 C), but the resin has no name or properties, and 4 to 7 um is a small signal |
| 10.1109/IEDM45741.2023.10413759 | reject | Fig. 16 gives film stress before and after, with pattern and process changed together. Lead for the thermal scout: Fig. 14 has measured heater temperature against power density with chiller temperature, flow rate and heater area |
| 10.1109/ECTC51906.2022.00179 | reject | Bow of about 300 um after 3 um oxide, back to 100-150 um after polishing; no film stress, no stack |
| 10.1109/ECTC51909.2023.00307 | reject | Better than stated: 8 x 12 x 0.045 mm chip, 10.5 um copper lines 15 um wide, 0.6 um oxide, BCB cure 180 C, profile in Fig. 7. Line spacing, front wiring stack and BCB thickness missing; copper stress would be fitted |
| 10.1109/ECTC51529.2024.00021 | reject | Heated AFM profiles without scales or pad dimensions |
| 10.1109/ECTC51846.2026.00130 | reject | 0.5 to 1.5 nm residual height after 400 C with coded anneal profiles; residual height is inelastic |
| 10.1109/ECTC51846.2026.00176 | reject | Module warpage at six temperatures (17.8 to 58.9 um, Fig. 5); module size, thicknesses and mold data missing |
| 10.1109/ECTC51909.2023.00154 | reject | Full warpage loop of a large molded module (Fig. 8); thicknesses and all material data missing |
| 10.1109/EPTC67330.2025.11392108 | reject | 8.0 x 5.5 x 1.78 mm module, -11 to -18.6 um over a 25-260-25 C loop; laminate data missing, 3 um shift between first and last 25 C value |
| 10.4071/001c.147214 | reject | 500 um mold sheet with and without a 21 um wiring stack; the bare sheet already warps by about 0.6 mm from cure gradients |
| 10.1109/ECTC51846.2026.00356 | reject | Nine measured die shifts of 2 to 6 um with one common direction, which symmetric shrinkage cannot produce |
| 10.1109/ECTC51906.2022.00140 | reject | Warpage against die share (Fig. 1) without unit size, stack or materials |
| Talk, Chivukula (REPP 2026) | reject, closest reserve | Channels fully dimensioned (75 um wide, 150 um pitch, 350 um deep, two directions) with warpage at three temperatures and a 3-point bend table; substrate and stiffener stack missing, and the control part moves from 85 to 94 um over one loop, as much as the smaller channel effect |
| Talk, Martinez (REPP 2025) | reject | SCREENING.md is wrong that the pulse is missing: slide 3 plots it. Board size, thickness, parts and support positions are missing |

SCREENING.md corrections: the funnel line should read B 3, C 5, rejected on audit 2; the drop-talk reason needs the change given above.

## Not checked

- The remaining second-pass rejects (about 24), first-pass rejects and the Lau tutorial: not opened, or searched by keyword only.
- Funnel counts, and whether the listed DOIs match the atlas for every rejected paper.
- References the papers cite for their inputs (for example the origin of the 66.5 C copper value).
- NAMICS, laminate and glass data sheets, the journal papers behind the two slide decks, author contact: not held.
- Three-dimensional effects (die gaps, finite silicon, edge zones): estimated by hand only.
- Large deflection and gravity: not quantified, apart from the remarks in the records.
- Two sources are slide decks, only partly viewed as images; a mark present only as an image would have been missed.
