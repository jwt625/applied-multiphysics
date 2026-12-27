# P6 audit: records against source papers

Date: 2026-12-26. Fresh-context audit of the 36 records in this folder. My grades were fixed before SCREENING.md was opened. Records were not edited. No solver was run. "Estimate" marks a hand calculation; "figure read" values carry my reading error; everything else is from the paper at the page or figure given.

Severity: blocker = a gate built from the record would be wrong or could not be passed by a correct model; major = changes the grade, the tolerance or the meaning of pass and fail; minor = fix when convenient.

Hand estimates for modulators use an abrupt junction, no fringe field, a lateral effective-index mode, an assumed vertical factor 1.05 and the Nedeljkovic 2011 index law. They omit profile grading, 2D fringing and contact resistance. Avalanche estimates are one-dimensional ionisation integrals with the silicon coefficients printed in zaoui2009, without dead space, surface or corner fields.

## 1. Verdicts

| Record | Grade in record | Verdict | Grade after audit | Readiness after audit | Blocker / major / minor |
|---|---|---|---|---|---|
| yoo2022 | B | correct with changes | B | chunk4 | 0 / 1 / 1 |
| (held privately) | B | correct with changes | B, phase only | chunk4; RF is gap | 0 / 2 / 1 |
| feng2010 | B | confirmed, small changes | B | chunk4 | 0 / 0 / 1 |
| cao2018 | B | correct with changes | B, 1950 nm and ring only | chunk4 | 0 / 3 / 1 |
| thomson2011 | B | confirmed, small changes | B | chunk4 | 0 / 0 / 2 |
| littlejohns2020 | B | downgrade | C | chunk4 | 1 / 1 / 1 |
| sia2022 | B | correct with changes | B | chunk4 | 0 / 2 / 1 |
| pantouvaki2016 | B | downgrade | C | chunk4 | 0 / 2 / 0 |
| dong2010 | B | correct with changes | B, junction only | chunk4 | 0 / 2 / 0 |
| yang2014 | B | downgrade | C | chunk4; RF is gap | 1 / 2 / 0 |
| oehme2014 | B | downgrade | C | gap | 0 / 2 / 0 |
| fatema2026 | B | downgrade | C | gap | 1 / 1 / 0 |
| timurdogan2017 | B | correct with changes | B, second-harmonic wavelengths only | now; Kerr phase is gap | 0 / 2 / 0 |
| alasio2024 | B | correct with changes | B | gap | 0 / 1 / 1 |
| chen2019 | B | downgrade | C | gap | 0 / 2 / 0 |
| (held privately) | B | confirmed, small changes | B, narrow and short devices | gap | 0 / 0 / 1 |
| gundlapalli2022 | B | confirmed | B | gap | 0 / 0 / 1 |
| hsu2024 | B | downgrade | C | gap | 0 / 2 / 0 |
| hu2023 | B | downgrade | C | gap | 0 / 1 / 0 |
| huang2006 | B | correct with changes | B at about 25 % | gap | 0 / 1 / 1 |
| (held privately) | B | correct with changes | B | gap | 0 / 1 / 1 |
| lischke2021 | B | correct with changes | B at -2 V only | gap | 0 / 2 / 0 |
| piels2014 | B | correct with changes | B, capacitance and RC only | gap | 0 / 3 / 1 |
| shahin2025 | B | correct with changes | B | gap | 0 / 2 / 1 |
| virot2017 | B | downgrade | C | gap | 1 / 1 / 1 |
| wang2025 | B | downgrade | C until the supplement is read | gap | 1 / 2 / 0 |
| wun2017 | B | downgrade | C | gap | 0 / 2 / 1 |
| xue2026 | B | correct with changes | B, breakdown | gap | 0 / 1 / 1 |
| yanikgonul2022 | B | confirmed | B, breakdown level | gap | 0 / 0 / 1 |
| (held privately) | B | confirmed, small changes | B at 25 % | gap | 0 / 1 / 1 |
| baehrjones2012 | C | confirmed | C | chunk4 | 0 / 0 / 0 |
| chaisakul2014 | C | confirmed | C | gap | 0 / 0 / 0 |
| chakraborty2020 | C | confirmed, readiness wrong | C | gap | 0 / 1 / 0 |
| fard2017 | C | confirmed | C | gap | 0 / 0 / 0 |
| watts2010 | C | confirmed | C | chunk4 | 0 / 0 / 0 |
| zaoui2009 | C | confirmed | C | gap | 0 / 0 / 0 |

No record is rejected and none reaches grade A. Counts after audit: 19 B (8 in the group first labelled `chunk4`, 11 `gap`), 17 C.

## 2. Findings that apply to several records

**X1, major. Materials are claimed as held and are not.** Checked against `materials/`:
- `silicon.yaml` has permittivity and infrared index, but no intrinsic density, mobility, lifetime, plasma-dispersion law, ionisation coefficients or visible absorption.
- `germanium.yaml` has an index only from 1.9 um up. It has no permittivity, transport data or absorption at 1310 or 1550 nm.
- `inp.yaml` has an index only, no static permittivity.
- No file exists for InGaAs, GaAsSb, GeSn, SiGe, HfO2 or ITiO.
- So `in_repo: true` must read partial (silicon) or false (Ge transport, InP permittivity) in almost every record. Every `gap` record with Ge needs a germanium data task first.

**X2, major. Doping is a design or target value in nearly every record.** Exceptions: shahin2025 (SIMS), huang2006 (C-V), oehme2014 (extracted from the device's own S-parameters, circular), yang2014 (estimated from implant conditions). Records should say which. An abrupt junction overestimates phase at low bias and underestimates it at high bias (cao2018, littlejohns2020), so a phase gate below about 20 % is not justified by the stated inputs.

**X3, major. Circular inputs.** pantouvaki2016 (coverage from its own capacitance), oehme2014, fatema2026 (charge fitted to punch-through), hsu2024 (permittivity from the same capacitor), chen2019 (transit limit from the same bandwidths), piels2014 (depleted n-well thickness from the same capacitance), wun2017 (whole circuit). These numbers may be inputs or targets, not both.

**X4, major. Bandwidth gates that are RC arithmetic.** In piels2014, wun2017, chen2019 and lischke2021 the resistance comes from the same devices. Only the transit part tests a carrier solver.

**X5, minor. Two index laws.** Run each plasma-dispersion case with the Nedeljkovic and the Soref law and report both; the choice is not in `missing`.

**X6, minor. Readiness.** I found no semiconductor code in `packages/physics/src` or `packages/spec`; `chunk4` means planned. DevLog-068 excludes heterojunction offsets, small-signal AC, optical generation, impact ionisation, oxide surface charge, quadratic coupling, bias-loaded lines, incomplete ionisation and Fermi statistics. Per-domain doping expressions are planned, so analytic 2D profiles are possible and imported process maps are not promised.

## 3. Findings per record

### 3.1 Grade B records labelled `chunk4`

**yoo2022: correct with changes, B.** Printed VpiL, capacitance, loss and geometry match p.41987-41989 and Fig. 6b. Doping is a stated target ("approximately"), not a profile.
- Major: the VpiL convention (secant from 0 V, or tangent) is not stated in the paper and is not in `missing`. The secant reading is supported: phase divided by the integral of the paper's own C(V) is constant within 7 %.
- Minor: gate the loss change from 0 to 3 V (1.58 dB/cm), not the absolute level. R and C are fitted to S-parameters; the record says so.
- Hand estimate: VpiL 1.29, 1.48, 1.65 V cm at 1, 2, 3 V (measured 1.63, 1.74, 1.77); C 0.345, 0.239, 0.194, 0.167 fF/um at 0 to 3 V (measured 0.37, 0.29, 0.26, 0.23); loss 7.9 dB/cm (measured 8.1). Abrupt VpiL is 21 % low at 1 V, so a 20 % gate can fail.

**Record held privately: correct with changes, B for the phase curve only.** Values and findings are in the private set and are not published here.

**feng2010: confirmed with small changes, B.** All values match p.7996-7998. Doping is design.
- Minor: the 0.5 um distance to the heavy doping is stated on p.7997, so it is not an assumption. Two device lengths differ by about 10 % per length; use that as the uncertainty. Run both index laws.
- Hand estimate: 0.149, 0.252, 0.334, 0.404 pi/mm at 2, 4, 6, 8 V against 0.16, 0.28, 0.42, 0.51; loss 15.7 against 19 dB/cm.

**cao2018: correct with changes, B for 1950 nm and the ring.** Geometry, target doping and Figs. 9 and 12 readings match.
- Major: the printed VpiL at 4 V (2.02 V cm at 1550 nm, 2.68 at 1950 nm) disagrees by about 13 % with Fig. 9, which gives 1.76 and about 2.39. Not flagged.
- Major: the measured phase ratio 1950/1550 is 0.74 at every bias; the authors' model gives about 0.98 for the same charge. The claim that the pair "separates the carrier model from the optical model" does not hold.
- Major: with the stated inputs the 1550 nm curve is missed by about 21 % at 4 V and 27 to 28 % at 6 V, by the authors and by me. Do not gate 1550 nm on the measurement. Gate 1950 nm and the ring at 15 %, and compare 1550 nm with the authors' curve at 10 %.
- Minor: the 550 nm rib is multimode at 1550 nm; Fig. 3 shows a curved junction; ring FSR 16.7 nm implies a group index near 3.58 against 3.669 simulated.
- The data set exists: DOI 10.5258/SOTON/D0467 (DataCite, open). The record does not mention it. Use it in place of figure readings.
- Hand estimate, 1550 nm, 1.5 mm: 0.51, 0.84, 1.10 rad at 2, 4, 6 V against 0.59, 1.07, 1.52.

**thomson2011: confirmed with small changes, B.** Values match. The junction is in the slab at the rib edge and is truly two-dimensional. The authors' model matches phase within 8 % and loss change within 25 %.
- Minor: conductance 160 S/m measured against 154 theoretical without contacts (my estimate 175). The authors read this as heavy doping closer than intended, so it is not a clean mobility test: report only, or 25 %.
- Minor: add the authors' capacitance, 200 pF/m, as `paper_sim`.

**littlejohns2020: downgrade to C.**
- Blocker: the modulator rib width is not given; 450 nm is the platform waveguide. The 110 nm mark carries an unexplained asterisk, Fig. 5a is "typical", the implant is tilted (45 then -7 degrees), and the origin of the doping values is not stated.
- Major: the two targets are one data set, not two.
- Hand estimate with a 450 nm rib: 0.39, 1.36, 1.95 rad at 1, 5, 9 V against 0.41, 1.60, 2.69, so 28 % low at 9 V. Back to B if the authors, or their ref. 65, give the rib width and profile.
- Title and licence need correction (section 5).

**sia2022: correct with changes, B.** Question (a): **the table is right.**
- The printed FSR is 5.69 nm (p.4) and the scout omitted it. The dip moves 1.33 nm at 4 V (1549.02 to 1550.35 nm), so VpiL = 4 V x 0.2 cm x 5.69 / (2 x 1.33) = 1.71 V cm. The table median is 1.60, mean 1.59, standard deviation 0.06, and the wafer map spans 1.5 to 1.7.
- What does not fit is the printed 45 um arm difference: with a group index near 3.9 it gives FSR about 13.7 nm, while 5.69 nm needs about 108 um. The plotted spectrum also excludes 13.7 nm. Correct the `risks` text and convert with the printed FSR.
- Major: the arm rib width is 0.41 um in the text (p.4) and 0.45 um in Fig. 1c; the record cites p.6, which describes the ring. The p+ start is 0.505 or 0.525 um. Effect on my estimate 4 % (1.74 or 1.81 V cm at 4 V).
- Minor: access doping is not stated; the core, about 5e17 cm^-3, is a stated level. Normalised shifts 0.30, 0.53, 0.73 and ring FSR 9.69 nm confirmed. Ring estimate 1.81 against 1.85 V cm.

**pantouvaki2016: downgrade to C.**
- Major: the doped arc is unknown (0.6 to 1.0), and the value 0.75 comes from the paper's own capacitance, so the capacitance target is circular. Separate p and n levels are not given.
- Major: use the wafer-mean tuning ratio 43/30.6 = 1.41, not the centre-die 1.50. A 50 nm grading moves the capacitance ratio from about 1.58 to 1.36 (-14 %), more than the 12 % tolerance.
- Hand estimate: C 0.64 and 0.985 fF/um, tuning ratio 1.41. A ratio alone is a weak scaling test.
- Omitted: the Mach-Zehnder shifter values, VpiL 1.39 V cm, 14.7 dB/cm, C 0.378 and 0.275 fF/um, with doping given only as 0.5 to 5e18.

**dong2010: correct with changes, B for junction tuning.** Question (c) is answered in section 4.
- Major: Fig. 3 does show the bias steps (0 to -5 V); the record says the list was not read. Shift about 83 pm at -5 V. Add it as the target.
- Major: heater target to report only. The authors say the metal contacts also remove heat, and the K4 ring needs 1.42 mW/nm against 2.4 here, so a two-dimensional model without contacts misses by about 40 %. Fig. 2b stops near 14.7 mW; 18 mW comes from the eye test.
- Hand estimate: 90 pm for a full junction ring at 5 V, 68 pm with 75 % coverage, against 83.

**yang2014: downgrade to C.** Figure readings match.
- Blocker: the gate fails by construction. Measured 97 deg at 2 V lies above the abrupt upper bound (75 in the record, 62 mine), and the compensated corners can only lower it. Compensated extent, junction position and heavy-doping distance are not given; about 4e17 is the authors' estimate from implant conditions.
- Major: resistivity conflict not flagged. 1.72e-6 ohm cm over 2 um is 8.6 mohm/sq, the measured sheet resistance is 18.3 (aluminium 13.2 against 25.3).
- Major: the RF targets are `gap`; the only complete one, the unloaded line, is `paper_sim`.
- Omitted: measured dynamic loss, about 9.6 to 9.0 dB over 10 V (Fig. 6a inset).
- Hand estimate, 3 mm: 62, 101, 132, 156, 177 deg at 2 to 10 V against 97, 146, 175, 213, 250.

**oehme2014: downgrade to C; readiness `gap`** (Ge/GeSn/Si heterocontact; no Ge or GeSn permittivity or transport data held).
- Major, circular: doping comes from capacitance extracted from S-parameters on the same structures, and the 20 um bandwidth is 1/(2 pi 50 ohm C).
- Major: with the stated 1e16, samples 1 and 2 are already nearly depleted at 0 V (about 0.3 um, 5.4 GHz) but measured 3.5 and 3.0 GHz, so those points fail 20 %. Sample 3 agrees: 1.9, 2.95, 5.5 against 1.6, 2.6, 5.0 GHz.

**fatema2026: downgrade to C; readiness `gap`.** InP permittivity and InGaAs are not held; the record says InP is.
- Blocker: the stated charge layer, 1.6e17 x 70 nm, punches through near 9 V, so the gated -10 V capacitance (2720 fF) cannot be reproduced. Gate only the 0 V and 20 V plateaus.
- Major, circular: charge, grading and absorber doping were fitted to the 17 V punch-through. The later capacitance is a thickness sum (0.0779 fF/um^2 is 1440 nm at permittivity 12.67), so the 8 % test can hardly fail.

**timurdogan2017: correct with changes, B only for the second-harmonic wavelengths** (readiness `now`; the Kerr phase is `gap`, since quadratic coupling is not in DevLog-068). Question (b): yes, see section 4.
- Major: printed VpiL 2.4 V cm disagrees with Fig. 1d and 1e. Nulls at 7.2 V (4 mm) and 9.5 V (3 mm) give about 2.9 V cm. Drop the 2.4 target.
- Major: the phase curve needs the simulated law w_i = 200 + 58 sqrt(V + 0.5) nm. A change of 50 nm moves the Kerr part 20 to 30 %, as much as the 25 % tolerance. Report only.

### 3.2 Grade B records labelled `gap`

**alasio2024: correct with changes, B.** Table II and Fig. 6 match; the authors' curve is within 2 GHz of one sample; my transit limit is 51 GHz.
- Major: Ge data are not held. The width dependence is weak, so gate on bias dependence.
- Minor: Fig. 4 shows strong standing-wave generation, so "uniform or exponential" generation is doubtful. The "few GHz" sensitivity is not in the paper. Contact profiles are given: n+ 1e19 over about 50 nm, p Si 1e20 to 1e19. Fig. 7 adds simulated width and height sweeps.

**chen2019: downgrade to C.**
- Major: misread figure. The 100 nm layer is 1.0e18 in both text and Fig. 1a. Delete that `missing` item and its risk.
- Major: the authors' own RC (S11 fit) gives 7.7 GHz at 40 um, 7.5 with transit, against 5 measured, so a correct model misses the 25 % gate. The 31 GHz transit limit is derived from the 10 um point. Only the 20 um point is predictive (about 16 against 15 GHz). Superlattice transport is unknown.
- Hand estimate: capacitance slope 0.305 to 0.316 against 0.277 fF/um^2.

**gundlapalli2022: confirmed, B.** Geometry, target doping (1e19 and 2e17), the 0.1 mA criterion and Fig. 3 readings match.
- Minor: the same intrinsic width at different displacement spreads by 1.5 to 2 V (about 10 %), which a one-dimensional estimate cannot show. The 600 nm point sits at the axis limit: report only. Ionisation coefficients are not held.

**hsu2024: downgrade to C.** Fig. 4b readings match.
- Major, circular: HfO2 permittivity 12 was fitted to the 500 fF of the same device.
- Major: the ITiO effective mass is missing and sets the share of the gate voltage; the record itself says to regrade in that case. The paper uses a uniform 1 nm accumulation layer. Needs degenerate statistics and an oxide index law, neither planned.

**hu2023: downgrade to C.** One bias, one number, and three assumptions of about 15 % each (sidewall angle, doping tails, corner implants).
- Major: the record omits the printed junction capacitance 16.6 fF, series resistance 22 ohm and parasitic 11 fF (p.964). Add them as targets or inputs.
- Hand estimate: RC about 80 GHz and transit 60 GHz combine to about 48 against 53 GHz measured.

**huang2006: correct with changes, B at about 25 %.** Layers, C-V doping (1e16 at the interface, 1e15 in the film) and bandwidths match.
- Major: the printed 18 fF conflicts with the paper's own 62 GHz at 90 ohm (needs about 28.5 fF) and with Fig. 3 (about 28 to 30 fF at 10 V). Probably a misprint; not flagged.
- Minor: the SiGe buffer, up to 0.46 um, would change transit by about 20 %, the whole tolerance. The C-V width in the Fig. 3 inset (1.4 to 1.6 um) bounds it.

**Record held privately: correct with changes, B.** Values and findings are in the private set and are not published here.

**lischke2021: correct with changes, B at -2 V only.** Table 1 matches (p.928).
- Major: the zero-bias capacitance needs an unknown dopant tail; the authors suspect one (p.927). Gate at -2 V only.
- Major: resistance and capacitance are extracted from the same devices, so the RC part is an input. The fin width is uncertain by 10 to 20 %, and 10 % moves bandwidth by almost 20 GHz. The authors miss the wide device by 16 % (201 against 240 GHz).

**Record held privately: confirmed with small changes, B.** Values and findings are in the private set and are not published here.

**piels2014: correct with changes, B for capacitance; bandwidth report only except the RC part.** Printed values match p.3502-3506.
- Major: the 50 nm of depleted n-well was inferred by the authors from the capacitance itself. With the stated 1e18 cm^-3 I get about 8 nm at -5 V, so a solver returns about 250 aF/um^2, 8 to 10 % above 231 and on the edge of the 10 % gate. The measured sheet resistance (1.2 kohm/sq over 400 nm) also points to a lower active doping, about half. Add this to `missing` and use 15 %.
- Major: the stated scatter of 5 % is too small. In Fig. 9 the 3 x 90 um devices read about 50 fF against 62 fF on the common line.
- Major: the transit part depends strongly on bias (Fig. 11, 3 x 90 um about 22 GHz at -2 V and 33 at -5 V), which the authors link to the heterojunction. The band offset is not given and is not in `missing`. Gate RC only; add the -2 V curve.
- Minor: series resistance 27 ohm in the text against about 15 in Fig. 10; the record flags it.

**shahin2025: correct with changes, B.** Layers, breakdown 11.8 V, responsivity and Fig. 6b readings match p.9326-9329. The doping is measured by SIMS.
- Major: the charge dose is the controlling input and the paper is not consistent. Integrating Fig. 4a gives about 1.0 to 1.5e12 cm^-2; the quoted fields (465 and 115 kV/cm) need about 2.0e12. In a one-dimensional estimate this range moves breakdown by about 1.6 V, more than the 10 % gate. Use 15 % and state the dose used.
- Major: omitted inputs on p.9326-9327: device width 2 um, junction capacitance 6 fF, series resistance 145 ohm, saturated velocities.
- Minor: the 12 V bandwidth point lies above breakdown (11.8 V): report only. Bandwidth needs the dead-space model.

**virot2017: downgrade to C.** Table 2 values match (p.19495), and the last block is indeed the 1.0 um device.
- Blocker: the main target depends on an input the record does not list as missing. With a field near 1e4 V/cm (p.19494) simple drift gives roughly 20 GHz for 1.0 um and 75 GHz for 0.3 um; 0.95 and 4.8 GHz were measured. A factor of 15 to 20 is set by the Si/Ge offsets, the interface and the weakly biased top 40 nm of Ge. Contact doping is only "over 1e19". A 40 % gate on this is not a test.
- Major: at 4 V the 1.0 um device spans 7.9 to 17.1 GHz over length, rising with length, which no RC or transit model gives.
- Minor: light power is stated for the static measurement (-16 dBm, p.19493), not for the bandwidth.

**wang2025: downgrade to C until the supplement is read.** Fig. 1 readings and printed values match (p.68-70).
- Blocker: the 40, 70, 100 GHz steps are crossing points on a flat plateau. In Fig. 3c the -2 V and -3 V responses differ by only about 0.5 dB up to 110 GHz. The bandwidth numbers, one from a polynomial fit, exaggerate the bias dependence. Use the response in dB at fixed frequencies.
- Major: the record says the case "tests low-field velocity". With 300 nm intrinsic width the mean field at 1 V is already about 5e4 V/cm, near saturation, so a standard model gives little bias dependence and misses the 1 V point by about a factor of 2.
- Major: the solver parameters are in Tables S1 and S2, which were not read. The three `paper_sim` sweeps remain useful for code comparison once they are read.

**wun2017: downgrade to C.** Fig. 1 layers and the Fig. 7 table match (p.2-4).
- Major: fitted capacitances do not scale with area: 0.62, 0.75, 0.51 fF/um^2 for 3, 5, 8 um. One layer stack gives one value (0.58), so no model can pass at all three sizes. At 8 um the estimate is 29.3 against 25.5 fF, already 15 % off.
- Major: contact resistance and parasitics are fitted to the same reflection data, so the 60 GHz check is RC arithmetic.
- InP permittivity is not held; the record says it is.

**xue2026: correct with changes, B for breakdown.** Geometry, doping, 13 V at 100 uA and Fig. 1c readings match p.2-4. Doping is design.
- Major: with the stated doping and drawn edges the peak field is 8.0 to 8.1e5 V/cm, 18 % above the authors' 6.8e5, so the 15 % field gate fails for a correct solver with abrupt edges. Use the trend over the five Wp curves in Fig. 1c, or 25 %.
- Minor: the authors' field gives a one-dimensional ionisation integral of roughly 0.6 at 12.5 V and the abrupt one roughly 1.0, so breakdown near 13 V is plausible; a 13 % dose error moves it by about 1 V, inside the 15 % gate.

**yanikgonul2022: confirmed, B for breakdown level.** Widths, average doping (1e15, 3.5e17, 3.5e18, 3.5e19), the 10 uA criterion and Fig. 2a readings match p.1813-1814.
- Hand estimate (ionisation integral): 37.2, 42.4, 47.4 V against 43.5, 45.5, 47.5, reproducing the record's own check. The measured slope is 2 V per 200 nm, the estimate 5 V.
- Minor: 20 % is needed because the narrowest device is already 14 % low; report the slope. Breakdown needs only the electrostatic field and an ionisation integral, not optical generation, so it is closer to reach than `gap` suggests.

**Record held privately: confirmed with small changes, B.** Values and findings are in the private set and are not published here.

### 3.3 Grade C records (brief)

- **baehrjones2012: confirmed, C.** Values match the arXiv version (11 pages). Further evidence for the missing input: peak 7e17 p-type in a 90 nm slab (our assumed thickness) would give about 5 kohm/sq, 10 were measured.
- **chaisakul2014: confirmed, C.** 0.888 eV, 14.2e4 V/cm at 5 V and the Fig. 4a edges match. The authors' band calculation agrees with 0.888 eV; the calculation inputs are not given.
- **chakraborty2020: confirmed, C; readiness should be `gap`** (quadratic coupling is not in DevLog-068). The 1e18 doping is a target. Fig. 3c readings match. Journal reference below.
- **fard2017: confirmed, C.** Printed bandwidths, responsivity and level match. Capacitance and resistance are the authors' estimates.
- **watts2010: confirmed, C; readiness `chunk4` is right.** Values match p.160-162. The authors' depletion approximation with 1e18 agrees with the 1 mm device, but 1 and 2 mm differ by about 10 % per length. Best C record to recover: implant ions, energies and doses are printed (p.161), so a process simulation outside the engine could supply the map; anneal data are missing.
- **zaoui2009: confirmed, C.** The charge layer is 1.52e17 in the device drawing and 2e17 in the simulation (Fig. 1). My integral gives 30.5 and 24.8 V for these; 24 V measured, 26.4 V simulated by the authors.

## 4. Answers to the specific questions

**(a) sia2022.** The tabulated efficiency (median 1.60 V cm) is right. With the printed FSR of 5.69 nm the plotted dip shift gives 1.71 V cm, inside the measured spread. The printed 45 um arm difference is the inconsistent number; it does not enter the efficiency.

**(b) timurdogan2017.** Yes. The six measured second-harmonic wavelengths (1145.4, 1079, 1106, 1145.5, 1175, 1210 nm, Fig. 4) depend to first order on rib width, height, period and dispersion, not on the intrinsic width. The 1.5 % gate is about 17 nm, or about 0.01 in n(2w) - n(w). The DC Kerr phase is measured, but its prediction needs the authors' simulated width law, so it is not an independent test.

**(c) dong2010.** Different papers from the same group. P6 is Opt. Express 18(11), 10941 (PN ring with heater). K4 is Opt. Express 18(10), 9852 (passive racetracks with and without trenches). Keep both: K4 for the heater, P6 for junction tuning only. Rename one, since the ids clash.

**(d) First tests of a drift-diffusion solver, simplest first.** Analytic checks SC-01 and SC-02 come before these.
1. yoo2022: one cross-section; capacitance, phase and loss at four biases, so charge and optics are tested separately.
2. feng2010: junction offset from the rib centre, 0 to 8 V, two lengths; tests position and depletion across the mode.
3. sia2022: wafer statistics, one centred and one offset layout from the same process. Fix the rib width question first.
4. thomson2011: junction in the slab at the rib edge, so a one-dimensional model is not enough. Conductance as a report-only check.
5. A record held privately.
cao2018 at 1950 nm is the alternate for a second wavelength.

## 5. DOI, licence and rights

- 35 DOIs resolve on Crossref and match title, journal, volume and first author. baehrjones2012 has no DOI (arXiv).
- Corrections: littlejohns2020 title is "CORNERSTONE's Silicon Photonics Rapid Prototyping Platforms: Current Status and Future Outlook", CC BY 4.0. hsu2024 is Nat. Commun. 15, 826, CC BY 4.0 (the record cites the preprint). chakraborty2020 is Optica 7(10), 1385 (the record has N/A). sia2022 and alasio2024 are CC BY 4.0; xue2026 is CC BY-NC-ND 4.0.
- The versions read of huang2006, pantouvaki2016, piels2014, shahin2025, watts2010, wun2017 and yanikgonul2022 carry a restricted-use mark. Numbers may be cited; the papers must not be redistributed.
- feng2010 and dong2010 state approval for public release. No restricted-distribution mark was found by text search in any of the 36.

## 6. Part 2: reserve and unread papers

SCREENING.md was opened only after the grades above were fixed. I ran a keyword score over the extracted texts, then read figures of three papers and text excerpts of seven more. No record was written. DOIs below are from the paper index and were not checked on Crossref.

Deserve a record:
- Two more papers, recorded since. Values and findings are in the private set and are not published here.
- **campbell1988** (10.1109/3.151), InP/InGaAsP/InGaAs avalanche diode: Fig. 1 is legible in the PDF (only the text layer is poor), ionisation coefficients are printed for each layer, gain measured to breakdown near 63 V (Fig. 3). `gap`. Limits: multiplication doping was adjusted to the gain within the C-V range, layer thicknesses are ranges, and the p-InP doping is 1e18 in the text and 1e19 in Fig. 1. Probably C for gain, useful as a code comparison.

Looked at, no record: ochiai1995 (2 um laser: threshold against length, but internal efficiency and loss are fitted and layer doping is absent), hazan2022 (SOA: leakage coefficient, injection efficiency and transparency density fitted to the same gain), juodawlkis2011 (review, fitted), martinez2016 (charge dose only as a range), yanikgonul2018 (single-photon diode, simulation only), xu2007a (injection ring: lifetime and contact resistance not independent), dayfriedland2025 (injection ring, short abstract).

Laser threshold, SOA gain, measured single-photon diode, III-V quantum-confined Stark and injection modulator cases are still missing.

## 7. Checked and not checked

Checked: every record against its paper's text; target figures by eye for the records where a figure reading is a target, except those named below; DOIs; licence marks; materials files; engine scope.

Not checked:
- Figures by eye: fard2017 (text only), shahin2025 Figs. 7 and 8. Low-resolution curves in baehrjones2012 Fig. 2a could not be re-read to the stated +/-0.05 rad.
- Supplements: wang2025, xue2026, lischke2021 and others were not read. The cao2018 data set was not downloaded.
- Printed references cited for missing inputs (for example ref. 65 of littlejohns2020) were not opened.
- No two-dimensional calculation was made; all estimates are closed form or one-dimensional.
- Optical targets (responsivity, absorption) were compared with the text only.
- SiN index coverage at 850 nm in `materials/` for yanikgonul2022.
- The other reserve and unread papers in SCREENING.md, including the 60 with no extracted text.
