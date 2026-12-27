# Audit of the P3 records

Date: 2026-12-26 (finished about 11:55 local). Fresh-context audit of the 15 YAML records against the source papers held in the atlas repos. The papers were read first and an own grade formed before the record grades were looked at. Nothing was simulated. Paper content is paraphrased. "Reading" means read by eye from a figure. "Auditor estimate" marks numbers that come from neither the paper nor the repo.

Severity: blocker = the case would be set up wrongly or cannot support its claim; major = changes a gate, a grade or an input that matters; minor = wording, completeness.

## Verdicts

| Record | Record grade | Verdict | Proposed grade | Main reason |
|---|---|---|---|---|
| jiang2020-ln-nanobender | B | downgrade | C | sidewall slope and tether load each move the measured target by about the claimed 20 % or by an unknown amount |
| jin2018-pzt-tuned-sin-ring | C | confirmed, with changes | C | PZT-5H and the undercut sweep are in the paper and missing from the record |
| kervazo2025-alumina-ring-460nm | B | correct with changes | B | cladding index must be the paper's; film tolerance not listed |
| kittlaus2020-aln-soi-saw-transducer | B | correct with changes | B | acoustic targets good; optical tolerance does not discriminate |
| koyaz2026-ln-backward-phase-matching | B | correct with changes | B | gate on the rise with width is tighter than the authors' own model achieves |
| laer2015-si-nanowire-brillouin | B | correct with changes | B | frequency only; width-plane error exceeds the 3 % gate |
| liu2026m-sic-microdisk-breathing-mode | B | correct with changes | B | absolute gate is tighter than the unsourced modulus allows; gate ratios |
| luo2018-ln-shg-phase-matching | B | correct with changes | B | paper names the omitted effects and the index sources; record says otherwise |
| pintus2017-ceyig-ring-electromagnet | C | confirmed | C | field discrepancy is real |
| pruessner2016-mems-index-tuning | B | downgrade | C | bridge index unknown and not bounded; bridge orientation mislabelled; authors' own curve misses the gate |
| riemensberger2012-sin-ring-dispersion | B | downgrade | C | index curves unpublished; error bars and authors' own misfit exceed the gates |
| soltani2007-si-microdisk-mode-families | B | correct with changes | B | two of the four gates cannot fail; dispersion input not listed |
| tian2020-hbar-sin-photonics | B | correct with changes | B | AlN stiffness definition ambiguous |
| xu2008a-si-ring-1p5um | B | confirmed, minor changes | B | |
| ye2019-sin-ring-dispersion-sections | B | correct with changes | B | gate only the difference and widen it; absolute values depend on the film index |

No record is rejected. No grade A was claimed and none is warranted.

## ye2019 and riemensberger2012: one example or two?

They test different things but share the same dominant unknown, so they should be **one example family with ye2019 as the base case**, not two independent gates.

- ye2019: waveguide-section dispersion of a nearly straight guide, normal at 600 x 1850 nm and anomalous at 740 x 2000 nm. Needs only the mode solver and a wavelength sweep.
- riemensberger2012: a 55 nm HfO2 coating turns TM11 from normal to anomalous, and strong bends (24 to 50 um) dominate the dispersion. Needs a coating, a bend and very accurate eigenfrequencies.
- Shared unknown: the dispersion of the nitride film. Bulk group-velocity dispersion computed at 1570 nm from the repo's Luke 2015 fit is about +4 ps2/km; from the Philipp 1973 fit (coefficients recalled by the auditor, not in the repo, and extrapolated beyond its 1.24 um upper limit) it is about +99 ps2/km. That spread is several times the +/- 20 ps2/km gate of ye2019 and the +/- 150 kHz gate of riemensberger2012 (about 30 ps2/km for the 301 um ring).
- Recommendation: count one example. Add from riemensberger2012 only the TM11 sign change with coating and the trend with radius, as qualitative checks.

## Findings per record

### jiang2020-ln-nanobender: downgrade to C

- **Major, `geometry` and `missing` (sidewall slope).** The paper measured sidewalls on micrographs: about 11 deg from vertical on the outer side and 22 deg on the inner side of a zipper structure (PDF p.18). The record assumes vertical. At 300 nm film and 11 deg the base is wider than the top by about 58 nm per side. The authors' width sweep (Fig. 8a, PDF p.15, reading) gives about 4.35, 3.5 and 2.9 nm/V at 400, 450 and 500 nm for their swept beam, so 50 nm more width costs about 20 %, the whole tolerance. Replace the `missing` line by: `{input: sidewall slope of the beam, assumption: vertical, range: "0 to 11 deg from vertical (measured near 11 deg outer, 22 deg inner on a zipper structure, PDF p.18); 450 nm may be top or mean width", effect_on_target: "about -20 % per +50 nm of mean width (Fig. 8a, PDF p.15)"}`.
- **Major, `missing` (tether and cavity load).** The measured 22 um device drives the cavity halves through tethers. The paper compares cavities with and without tethers and finds less tuning with them, only partly explained by simulation. Tether dimensions are not given. The record's "must be computed" cannot be done from the paper. Under the brief this makes the measured target C. Proposed text: `effect_on_target: "unknown; tether dimensions not given, so it cannot be bounded. Look in the published version's supplement or ask the authors"`.
- **Major, `targets`.** The only well-posed target is the curvature 95.2 /(m V), which is a simulation. The 25 nm/V value and the contact voltage are one measurement, not two. State: "contact voltage and displacement per volt are the same datum; count once".
- **Minor, `missing`.** Not listed: undercut of the beam root by the release etch (longer effective beam), and electrostatic attraction close to contact. The sweep starts at -1 V, not 0 (Fig. 4 caption, p.7).
- **Minor, `value`.** "Close to zero motion" for a wrong rotation: the paper shows roughly two orders of magnitude less for the perpendicular direction. Say so.
- Arithmetic redone: 23.0 and 23.3 nm/V, correct.

### jin2018-pzt-tuned-sin-ring: C confirmed, with changes

- **Major, `materials` (PZT).** The paper says its simulation used literature data for PZT-5H (p.6). Replace `material: PZT` by `material: "PZT film; authors simulate with PZT-5H literature values (p.6)"`. PZT-5H is not in `materials/` (PZT-4 is).
- **Major, `fitted_by_authors` and `targets` (undercut).** Fig. 5b (p.9) holds simulated lines for undercuts of 55, 70, 85, 100 and 115 um. Readings at 15 V are about -0.12, -0.19, -0.28, -0.38 and -0.50 nm. The measurement (-0.40 nm) lies on the 100 um line, while the measured undercut is about 86 um, where the same model gives about 30 % less. Replace the text by: `"The 100 um undercut line is the one said to agree; the measured value is about 86 um with larger local undercut, so undercut acts as a chosen parameter."` Add the five lines as `paper_sim` targets.
- **Major, `materials` (Si3N4, `in_repo: true`).** The repo film entry has E, nu and density as N/A; only optics exist. Set `in_repo: "optics only; E and nu N/A"`.
- **Minor, `targets`.** The paper states that the photoelastic term reduces the shift by roughly 15 to 30 % (p.7-8). Useful secondary target, and it separates geometry from stress-optics.
- Engine gap confirmed in code: `coupled/piezo.ts` rejects axisymmetric meshes.
- Arithmetic redone: 0.164 um and group index 1.60, correct.

### kervazo2025-alumina-ring-460nm: correct with changes, B

- **Major, `materials` (cladding).** The record gives the paper's 1.470 but marks SiO2 as `in_repo: true`. The repo fit gives 1.4649 at 459.5 nm. The 0.005 difference is larger than the 0.002 tolerance on effective index. Set: `in_repo: "false for this film; override with 1.470"`.
- **Major, `missing`.** Fabrication errors of core thickness, width and sidewall are not listed. Add: `{input: fabricated core thickness and width, assumption: nominal 100 x 550 nm, range: "not stated in the paper", effect_on_target: "N/A until computed; the 100 nm core makes the group index sensitive to thickness"}`.
- **Minor, `targets` and `missing`.** The record bounds the material slope at up to 2.8 % before weighting against a 1.5 % gate. Compute the confinement-weighted value first, or use 2.5 %.
- **Minor.** Free spectral range and group index are the same datum: count once. The mode-solver details are in Supplement 1, which is not held.
- Cut-off width 650 nm and effective index 1.514 confirmed on Fig. 1a. Arithmetic redone: 200.4 pm, correct.

### kittlaus2020-aln-soi-saw-transducer: correct with changes, B

- **Major, `targets` (phase-matched wavelength).** Over the five points the required index difference only runs from 0.104 to 0.121. A 10 % band around the middle nearly accepts a constant, so the gate barely tests anything. Replace by: `suggested_tolerance: "index difference within 4 % at each point, and its slope with wavelength within 25 %"`, and record that the authors' own line is about 60 to 65 nm off at 6.02 deg (not about 50) and has a slope of about 136 nm/deg against about 247 nm/deg in the data (readings, PDF p.20). If the authors' model cannot meet 4 %, treat the target as report-only.
- **Minor, `materials` (claddings, `in_repo: true`).** `sio2-thermal-oxide` has density N/A; density exists only in `fused-silica` (2.20 g/cm3). Name that entry. AlN: `aln.yaml` exists but holds optical index only; the record's `engine.missing` is right.
- **Minor, `missing`.** AlN and oxide thickness errors are not listed. Add with range "not stated".
- **Minor, `paper`.** The atlas folder is `kittlaus2020a`. The supplement's velocity relation is not consistent with an acoustic wavelength of twice the pitch; use the main text.
- Engine: `now` is justified for frequencies. AlN symmetry (6mm) and rotated cubic silicon are supported, side rollers and grounded electrodes exist, and no periodic elastic boundary was found, so the half-wavelength cell is needed. That cell returns only standing waves symmetric about the finger centres.
- Arithmetic redone: 4665, 4930, 4380 m/s and 0.121, correct.

### koyaz2026-ln-backward-phase-matching: correct with changes, B

- **Major, `targets` (rise with width).** The gate is +/- 2 nm on 12.8 nm. The authors' own simulated curve rises about 15.3 nm (readings, Fig. 5c: about 1969.7 to 1985 nm), 2.5 nm more. The reference model would fail. Replace by `"+/- 4 nm on the 12.8 nm rise with width"`.
- **Major, `missing` (index formula).** "Same for all widths" is not what is observed: the offset between data and the authors' model falls from about 5.6 to about 3.1 nm over the width range. Replace by `"about 5 nm for 0.005 in index; not exactly the same for all widths"`.
- **Major, `risks`.** The paper reports a crossing of the fundamental TE mode with a TM10 mode near 993 nm at 1.26 um width (p.3, Fig. 2a), about 3 nm from the 990 nm harmonic. Add: `"Mode crossing near 993 nm at 1.26 um width: hybridisation shifts the index and can swap mode labels; track by polarisation and overlap."`
- **Minor, `missing` (width plane).** Resolved: the inset of Fig. 1a (p.2) draws the width across the top edge. Remove the item and set the geometry name to `waveguide top width`.
- **Minor, `sanity_check`.** The peak does not move one to one with mode index. Dispersion reduces it by the ratio of mode index to group index, about 0.9 (auditor estimate).
- **Minor.** The 1.30 um point reads 1981.57 nm in Fig. 5b and about 1981.3 nm in Fig. 5c. The temperature of the harmonic test is not stated.
- Arithmetic redone: 2.085, correct.

### laer2015-si-nanowire-brillouin: correct with changes, B

- **Major, `missing` against `targets` (width plane).** The record itself puts up to 8 % on the frequency if width is taken at one face, against a 3 % gate. State the condition: `suggested_tolerance: "3 % with width at mid height; report top- and bottom-width variants"`. The authors modelled the exact micrograph shape but do not state the angle.
- **Minor, `targets` (coupling).** Their own model gives about 18 to 19 at 364 nm against 15.5 measured (reading, Fig. 4c), so 20 % is marginal. Use 25 to 30 % when the feature exists.
- **Minor, `targets` (Q).** Pillar width is uncertain by about 1.5 % of the wire width, close to half of the narrowest pillar (3.5 %). Restrict the 30 % gate to the three wider pillars.
- **Minor, `materials` (pillar).** Density of `sio2-thermal-oxide` is N/A; use `fused-silica`.
- Engine: `now` for frequency is right, through the piezoelectric module with zero piezoelectric constants. A {110} plane is a mirror plane of cubic silicon, so the 2D reduction is valid.
- Arithmetic redone: 8433 and 9127 m/s, 81 nm, correct.

### liu2026m-sic-microdisk-breathing-mode: correct with changes, B

- **Major, `targets` (absolute frequency).** The record gives E +/- 5 %, hence +/- 2.5 % on frequency, against a 2 % gate, which breaks the brief's rule. The modulus is also likely high for in-plane motion: hexagonal constants of 4H-SiC recalled by the auditor (not sourced here, none found in the atlases) give an in-plane plate velocity about 5 % lower. Replace the gate by: `"ratios f(4.5)/f(4.3) and f(4.7)/f(4.3) within 0.7 %; absolute value 5 %, reported with isotropic and hexagonal constants"`. The main strict check is then the authors' 945.93 MHz with their inputs, a code comparison and not a validation.
- **Major, `materials`.** `sic-4h.yaml` has optics only (E and density N/A), so `in_repo: true` is wrong for mechanics. Set `in_repo: "optics only"`. The pedestal density is N/A in `sio2-thermal-oxide` too.
- **Major, `engine` (optical spacing).** The axisymmetric optical module takes a fixed permittivity. For bulk 4H-SiC the group index exceeds the index by about 2 % at 1550 nm (repo fit), so adjacent orders solved with one index give a spacing that is wrong by about that much, against a 3 % gate. Add to `engine.missing`: `"index updated per azimuthal order"`.
- **Minor.** The 71 pg mass is quoted for a 4 um disk (p.3) and for a 4.3 um disk (p.6). Note the ambiguity.
- **Minor, `engine`.** Only isotropic elasticity exists on axisymmetric meshes, so hexagonal constants need a 3D model or an engine extension.
- Fig. 5 points 906 and 867 MHz confirmed by reading. **Arithmetic is slightly off:** with 13130 m/s and root 1.973 the frequencies are 964.5, 921.6 and 882.4 MHz (1.5 to 1.8 % high), not 959, 916 and 877 (1 %). Correct the text.

### luo2018-ln-shg-phase-matching: correct with changes, B

- **Major, `missing` and `targets` (cause of slope error).** The record blames the index formula. The paper attributes the difference (0.69 modelled, 0.84 nm/K measured) to the pyroelectric field acting through the electro-optic effect and to thermal expansion, both left out of its model (p.3). Add: `{input: pyroelectric-electro-optic and thermal expansion terms, assumption: omitted, range: "0.15 nm/K according to the authors' comparison", effect_on_target: "about -18 % on the slope"}`. Gate a pure thermo-optic model on 0.69 nm/K within 10 % as a code check, and report the measured 0.84 with an expected bias of about -18 %.
- **Major, `missing` (index formula).** It is given: refs 14 (Moretti 2005) and 38 (Zelmon 1997). Both are already the sources of `linbo3-congruent.yaml`. Replace the item by `"known: Zelmon 1997 and Moretti 2005; the thermo-optic values at 780 nm must be interpolated between 632 and 1523 nm"`.
- **Minor, `materials`.** "Congruent" is an assumption; the paper names only the wafer supplier and Z cut.
- Fig. 4b points confirmed by reading. A least-squares fit to readings taken in this audit gives 0.839 nm/K. Arithmetic correct.

### pintus2017-ceyig-ring-electromagnet: C confirmed

- **Minor, `targets` (thermal shift).** The disagreement between 0.33 (figure) and 0.4 nm (text) at 140 mA can be settled: the spectra in Fig. 6 put the zero-current dip near 1552.235 nm and the two directions near 1552.425 and 1552.73 nm (readings), a mean shift of about 0.34 nm and a split of about 0.305 nm. Use 0.33 +/- 0.02.
- **Minor, `geometry`.** The Ce:YIG thickness is 400 nm in the text (p.3) and 230 nm in the caption of Fig. 2, as the record notes. It should also be listed under `missing`, because it enters the overlap with the optical mode; the paper says a small thickness change matters less than the oxide thickness.
- The field estimate was redone: 44.6 Oe against the authors' 19 to 20 Oe. The discrepancy stands and justifies C. Heat estimate 4.6 K correct.

### pruessner2016-mems-index-tuning: downgrade to C

- **Major, `geometry` (bridge width).** 3 um is the bridge dimension across the waveguide, slightly wider than the 2.5 um rib (p.5, p.11); the light travels along the bridge length (120 um in Fig. 4b). As written, a 2D cross-section would be given a wrong or unlimited bridge width, and a phase-shift estimate would use 3 um instead of 120 um. The index target itself does not depend on the length. Replace by: `{name: bridge width across the waveguide, value: 3, unit: um, locator: "p.5, p.11"}` and add `{name: bridge length along the light path, value: 120, unit: um, locator: "Fig. 4b, p.6"}`.
- **Major, `missing` (bridge index).** The paper does not state it, and "+/- 10 %, scaling as n^2 - 1" is not supported. For a 300 nm bridge without metal the authors' appendix (p.13-14) finds behaviour like a directional coupler: the waveguide mode falls in index as the gap closes and is lost below about 300 nm gap, leaving a bridge mode. The gated device has the same bridge thickness plus thin metal, and its simulated index rises (Fig. 1c), so the result hinges on bridge index and metal. Replace by `effect_on_target: "not bounded; near the condition where the followed mode changes character (appendix, p.13-14)"`. Possible source: earlier papers by the same group on this film.
- **Major, `boundary_conditions` (mode).** "Fundamental TE" is ambiguous when the bridge itself guides. State which supermode is followed and how it is tracked.
- **Major, `targets` (30 %).** The authors' calculated curve misses their own data by more than that: about 0.010 against 0.0045 to 0.007 at 157 nm, and about 0.006 against 0.0045 at 169 nm (readings, Fig. 4b). Bridges of other lengths in Fig. 4c differ several-fold. If kept, use a factor of 2 and report only.
- **Major, `materials` (metal, `in_repo: true`).** `titanium.yaml` holds thermal conductivity only; there is no optical index of Ti. Gold is present. Set `in_repo: "Au yes, Ti optical index no"`.
- **Minor.** The release etch may thin the bridge; the paper reports 254 nm for uncoated devices.
- Arithmetic redone: 0.013, correct, but it rests on an assumed decay length.

### riemensberger2012-sin-ring-dispersion: downgrade to C

- **Major, `missing` (index curves).** The authors used their own ellipsometry and do not tabulate it. For the 301 um ring 1 ps2/km is about 5 kHz, so the +/- 150 kHz gate is about 30 ps2/km, while published film fits differ by more (see the section above). This is the C rule of the brief. Possible source: first author's thesis or the authors.
- **Major, `targets` (small-ring conditions).** The Fig. 4 caption gives 1.58 um for panels c and f. 1.55 um is for the field maps. Replace `near 1.55 um` by `at 1.58 um` in both targets.
- **Major, `targets` (uncertainty).** Coated 24 um points carry error bars of about +/- 20 to 25 MHz (reading, Fig. 4f), not +/- 3 MHz, so their sign is not established. Devices of one radius also scatter: TE 37 um about 13 to 21, TM 37 um about -25 to -36 MHz.
- **Major, `targets` (tolerance).** The authors' own simulation is about -53 against -81 MHz measured (TM11, 24 um) and about -18 against -30 (37 um). A gate of 6 MHz or 20 % fails the reference. Keep only the trend and the sign for uncoated TM11.
- **Major, `targets` (301 um ring).** The TE11 change with coating (150 kHz) equals the tolerance and lies inside the device spread of +/- 250 kHz. Only the TM11 sign change discriminates.
- **Major, `geometry`.** The HfO2 also covers the oxide beside the core (Fig. 1; p.6). Add: `"HfO2 slab of the same thickness on the oxide floor on both sides"`.
- **Major, `engine`.** `emw-axisym` takes a fixed permittivity, so the index must be iterated per azimuthal order. The record lists this under `risks`; move it to `engine.missing`. Readiness `now` holds only for the bent mode solver with a wavelength sweep.
- **Minor, `value`.** "30-fold growth from bending" has no support. TM11 goes from -0.18 to -81 MHz, about 450 times; the squared radius ratio alone is 157.
- **Minor, `missing` (height).** Not N/A: Fig. 3e-f give a sensitivity of roughly 10 kHz/nm for TM11 (auditor reading).
- Arithmetic redone: 2.11, correct.

### soltani2007-si-microdisk-mode-families: correct with changes, B

- **Major, `targets` (1520.188 nm, 1 %).** 1 % is 15 nm, three azimuthal spacings of 0.33 % each. With order 218 fixed the authors chose the label to match, so the test is at best "within half a spacing". Replace by `"+/- 0.16 % at order 218, second radial family; consistency check, not a prediction"`. The listed thickness and cap errors (a few tenths of a percent) are as large, so report it without gating.
- **Major, `targets` (second family).** "Must match one of the first four radial families" can hardly fail, and the grouping is ambiguous: a third series is visible near 1518, 1522.8, 1528.0, 1533.2 and 1538.3 nm. Fix the radial order first. Fig. 4 (p.6) gives a doublet at 1533.642 nm, in a passage about the fundamental radial mode; the label is implied, not stated. It matches the 1533.6 nm dip of this family and is a more precise anchor.
- **Major, `engine.missing` and `missing` (dispersion).** Listed as empty. The axisymmetric optical module uses a fixed permittivity. For bulk silicon at 1520 nm the index is 3.480 and the group index 3.613, so a single index gives a spacing about 3 to 4 % too large, against a 1.5 % gate. Add: `"index updated per azimuthal order (re-solve at each resonance wavelength)"`.
- **Minor, `missing`.** Add disk thickness, +/- 5 nm: the record uses it as a tolerance reason but does not list it.
- **Minor.** The 5.1 nm simulated spacing and the 5.08 nm measured one are the same check: count once.
- Arithmetic redone: 2.64 and 3.62, correct.

### tian2020-hbar-sin-photonics: correct with changes, B

- **Major, `materials` (AlN C33).** The tabulated 11050 m/s enters the authors' transducer model as the stiffened velocity (constant electric displacement), so density times velocity squared, 403 GPa, is the stiffened constant. The engine needs the constant-field value. Replace `C33 = rho v^2` for AlN by: `"stiffened C33 = 403 GPa; constant-field C33 = 403 x (1 - 0.065) = 377 GPa; eps33 = e33^2/(kt2 x 403 GPa), about 10.4 eps0"`. Using 403 GPa directly raises the AlN velocity by about 3.4 %.
- **Minor, `geometry`.** The 800 nm nitride waveguide layer inside the oxide is ignored by the authors' 1D model. List it as an omission.
- The record already says that the layer thicknesses in Table 1 may have been adjusted. Confirmed: the paper does not say either way. Keep the mean spacing out of the gate and gate the oscillation.
- Engine: `now` is right (2D eigenproblem, rollers on the sides, all symmetries supported). Mo and AlN mechanical data are missing, as stated.
- Arithmetic redone: 28.54 ns, 17.52, 17.63, 18.21 and 518 MHz, correct.

### xu2008a-si-ring-1p5um: confirmed, minor changes, B

- **Minor, `targets` (Q).** Fig. 1 has seven simulated points. Readings: 1.0 um 1700, 1.1 um 3300, 1.2 um 6400, 1.3 um 12500, 1.4 um 24000, 1.5 um 46600 (text), 1.6 um 90000. Add them; they fix the slope better than two points.
- **Minor, `missing` (radius).** Five cascaded rings have dips about 12 nm apart (Fig. 4b). That corresponds to about 20 nm between radii and up to about +/- 40 nm over the set (auditor estimate), so +/- 0.02 um may be low.
- **Minor, `sanity_check`.** The second wavelength cannot be read, since Fig. 4b ends at 1580 nm. The record says it is assumed; keep that.
- **Minor, `engine`.** Use the bent mode solver with the wavelength-dependent index, not `emw-axisym`, for the spacing.
- Arithmetic redone: 62.1 nm, correct.

### ye2019-sin-ring-dispersion-sections: correct with changes, B

- **Major, `targets` (difference, 10 %).** The gate is +/- 14 ps2/km. The record's own height error gives +/- 12 per section, about +/- 17 for two separately deposited films. Replace by `"+/- 30 ps2/km (about 20 %)"`.
- **Major, `targets` (absolute values).** The +/- 20 ps2/km gates depend on an unreported film index. The two fits compared above differ by about 95 ps2/km in bulk. Mark both as `report only` and gate the difference. The sign of section B is not safe either under an unsuitable fit. If only the absolute values were gated the record would be C.
- **Major, `missing` (width plane).** Not listed. With 85 deg walls the base is wider than the top by about 105 nm at 600 nm and 130 nm at 740 nm height. Add: `{input: whether width is top or base width, assumption: top width, range: "105 to 130 nm", effect_on_target: "N/A until computed"}`.
- **Minor, `missing`.** The annealed TEOS oxide next to the core has a higher index than before annealing (p.4). Add it.
- **Minor, `targets`.** The paper also gives third-order terms, about 2.8 and 0.4 kHz; possible secondary targets.
- **Minor.** The authors' misfit has the same sign in both sections (+14 and +17), consistent with a material-index error that cancels in the difference.
- Arithmetic redone: +75 ps2/km and radius near 218 um, correct.

## Engine readiness, checked in code

| Capability | Found | Affects |
|---|---|---|
| Piezoelectric module: 3D and 2D plane strain, stationary and eigen only | yes; axisymmetric meshes are rejected | jiang, kittlaus, tian, laer ok; jin gap |
| Crystal rotation; symmetries 6mm, 4mm, 3m, cubic | yes | jiang (LiNbO3), kittlaus and tian (AlN), laer (Si) ok |
| Periodic or absorbing elastic boundary | not found | kittlaus needs a symmetric half cell; laer and liu Q are gaps |
| Axisymmetric elasticity | isotropic, azimuthal order 0 only | liu: no hexagonal constants |
| Axisymmetric optics | fixed permittivity per solve; closed boundary only | soltani, riemensberger, liu optical spacing |
| Mode solver with bend, absorbing layers, oriented uniaxial crystal | yes | xu, ye, riemensberger, luo, koyaz ok |
| Frequency-domain piezoelectric response | not found | as stated in kittlaus and tian |

Material gaps marked wrongly as `in_repo: true`: Si3N4 mechanics (jin), 4H-SiC mechanics (liu), Ti optical index (pruessner), alumina-chip SiO2 index (kervazo). `sio2-thermal-oxide` has no density (kittlaus, laer, liu); use `fused-silica`.

## DOI and citation

All 15 citations and DOIs agree with the atlas metadata; koyaz2026 has N/A and could carry its arXiv number as identifier. DOIs were not resolved online. Atlas metadata lists a CC-BY publisher licence for jiang2020 and tian2020, in addition to the preprint licence recorded for the copy that was read.

## What was checked and what was not

Checked: all target values, conditions and locators in the text; all geometry, material and boundary numbers stated in the text; figure readings on page images for jiang Fig. 4 and 8, jin Fig. 5, kervazo Fig. 1, kittlaus Fig. 2c and supplement Fig. 4d, koyaz Fig. 1 and 5, laer Fig. 3b and 4, liu Fig. 5, luo Fig. 3 and 4, pintus Fig. 2, 3, 5, 6 and 7, pruessner Fig. 1 and 4, riemensberger Fig. 3 and 4, soltani Fig. 3, tian Fig. 3, xu Fig. 1 and 4; every sanity check.

Not checked:
- No model was run, so every "effect on target" is an estimate.
- Published journal versions where a preprint was read (jiang, kittlaus, laer, liu, luo, tian, ye).
- Supplements that are not held (kervazo Supplement 1).
- The Philipp index fit and the 4H-SiC hexagonal constants, which are from memory and must be sourced before use.
- Figure readings were made by eye, not digitised.
- `SCREENING.md` and papers that were rejected at screening.
