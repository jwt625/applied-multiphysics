# K4 audit: process physics, less common couplings, optical packaging (fresh context)

Date: 2026-12-26. Sources read: full text of 24 papers plus page images of the pages that hold most targets (exceptions under "Not checked"). Grades were formed before SCREENING.md and the `grade` lines were opened. Hand estimates are closed form or one-line sums written for this audit; they are estimates, not results. No engine or mode solver was run.

## Verdicts

| Record | Was | Verdict | Now | Deciding point |
|---|---|---|---|---|
| sadeghinia2012 | A | confirmed (minor edits) | A, conversion points only | Kinetics fitted to temperature ramps, checked on separate isothermal samples; reproduced here |
| (held privately) | B | confirmed (minor edits) | B, gap | In the private set, not published here |
| densmore2009 | B | correct with changes | B at 30 % | A perfect sink 20 um down leaves out the real substrate and puts the prediction about 20 % low against a 15 % tolerance |
| guha2013 | B | correct with changes | B | Points confirmed; the assumed coating coefficient moves the narrow widths by about the tolerance |
| huang2019 | B | correct with changes | B | The -1 scaling target contradicts the record's own points |
| kim2020 | B | correct with changes | B, response shape only | Heat-only model with the record's nominal inputs misses its own 2 dB band by 3 to 8 dB |
| krause2012 | B | correct with changes | B, gap | Stress and tether size are in the paper; P3's rejection reason is wrong |
| (held privately) | B | correct with changes | B | In the private set, not published here |
| loi2018 | B | correct with changes | B | Measured and modelled impedance divide by different powers |
| malik2014 | B | correct with changes | B, length ratios with oxide only | Island width moves absolute powers by 25 to 33 %; undercut end length controls the suspended points |
| mueller2019 | B | correct with changes | B | Data-sheet expansion is 19 to 43 % above the value these dips require, so the 10 % gate must fail |
| sun2025 | B | correct with changes | B | Carbide k and dn/dT are not in the repo; group index is derivable from the paper |
| maeder2022 | B | correct with changes | B, reserve | Two figures disagree by 1.7 times for one device |
| schall2016 | B | correct with changes | B, reserve | Sound, but the same physics as the other over-cladding heaters |
| dong2010 | B | correct with changes | B, reserve | Values confirmed; trenched target barely able to fail; near duplicate |
| gao2023 | B | correct with changes | B, reserve | Values confirmed; near duplicate; restricted-use mark on the version read |
| lin2022 | B | correct with changes | B, reserve | Values confirmed; powers rest on voltages printed to 0.1 V; repeats densmore2009 |
| eaton2005 | B | downgrade | C | Three uncertain inputs move the high-pulse radius by -45 to +14 % against a 20 % tolerance |
| griffith2012 | B | downgrade | C, gap | Rate constants, steam pressure and hot nitride/oxide mechanics each move the shape by about the tolerance |
| motalab2012 | B | downgrade | C, gap | Factor-4 tolerance is set by a known factor-3.7 miss; no geometry |
| lesueur2025 | C | confirmed | C, gap | Target is a yield count; the bridge weight can be bounded after all |
| atabaki2010 | B | reject | - | P4 is right; see (a) |
| hosseini2015 | B | reject as duplicate | - | Same paper and targets as the audited P4 record; keep that one |
| yang2025 | C | reject | - | Every parameter is fitted to the curve it is tested on |

Result: 1 A, 16 B (5 of them reserve), 4 C, 3 rejected. Of the 16 records marked `now`, 14 stay in B, one drops to C (eaton2005), one is rejected (atabaki2010).

## Answers to the specific questions

**(a) Atabaki 2010 and Krause 2012**
- Atabaki 2010: reject, P4 upheld. Fig. 4a reads about 1.2 nm at 1.45 mW, roughly three times the 34.6 GHz/mW of Fig. 5a. The record avoids that conflict, but what is left does not stand alone. (1) Cladding k and heat capacity were fitted to the same time response. (2) A single-pole response with the measured 4.4 us rise has a 3 dB bandwidth near 80 kHz; 132 kHz is reported. The two agree only if "3 dB" means half amplitude (138 kHz), which the paper does not say, so both targets cannot be met at 25 %. (3) The width trend in rise time is about 11 %, the same size as the 9 % rise/fall asymmetry. (4) The 0.36 K/ohm behind the heater temperature has no stated origin.
- Krause 2012: accept, P3 overturned. 800 MPa and 400 nm are in Appendix B; 150 x 60 um plate and 150 nm x 560 um tethers are in the Fig. 1 caption; four tethers are visible in Fig. 1c and 1e.

**(b) The ten heaters**

| Record | Differs from the others and from P4 by | Decision |
|---|---|---|
| kim2020 | polymer, frequency response with phase lag past 90 degrees | keep |
| malik2014 | 3D heat loss along the guide against length, 5 um light, germanium | keep |
| densmore2009 | one heater shared by 59 passes | keep |
| sun2025 | conducting slab acting as a fin, two ring radii, steady and transient | keep; partly overlaps P4 seo2025 (silicon slab) |
| maeder2022 | heater beside the guide on lithium niobate, four widths | first reserve |
| schall2016 | sheet heater 240 nm above a ring | reserve |
| lin2022 | repeat of densmore2009 with TE light | reserve |
| dong2010 | strip above a ring, with and without trenches | reserve; P4 zhu2019 and jacques2019 cover trenches |
| gao2023 | strip above a guide, three widths | reserve; P4 jacques2019 and seo2025 cover it |
| atabaki2010 | strip above a ring | reject |

**(c) Huang 2019, no fitted input:** confirmed as far as the paper states. Table I values are literature medians, dn/dT comes from an independent measurement, and the noise scale was set with a separate modulation tone. It is not the same as "all inputs known": oxide thicknesses, chip mount and the cross-section of each ring are not given.

**(d) Readiness labels, checked in `packages/physics/src`**
- Optical force against gap: supported. A gap sweep in `em-modes` plus a finite difference outside the engine; the resonance is a separate elastic run. There is no built-in force output.
- Thermal noise spectrum (huang2019): supported only with outside work. `heat` has steady and time studies, no harmonic study. It needs an axisymmetric step run, a Fourier transform and the fluctuation formula outside the engine. The source has to be a Gaussian or uniform stand-in, because `em-modes` rejects axisymmetric meshes. Label: "now, with post-processing".
- Moving-source laser heating (eaton2005): the record does not model a moving source; it uses the static equivalent. A source varying in space and time is accepted as a field expression, and one pulse can be run from a Gaussian initial field. Summing hundreds of pulses and tracking the isotherm are outside the engine, and k(T) is not available. Label: "now, single pulse plus outside superposition, constant properties".

## Findings common to several records

| Severity | Field | Finding | Replacement |
|---|---|---|---|
| major | materials, `in_repo` | Many claims are wrong at property level: thermal oxide has no density or heat capacity; LPCVD nitride has no E, nu, density, alpha, k or photoelastic constants; 4H-SiC has index only; TiN has index only; chromium and platinum are absent; germanium has no density or heat capacity | Name the held property, for example "n and dn/dT yes; rho, cp no". For oxide transients name `fused-silica` as a stand-in |
| major | engine, thermo-optic ring heaters | `em-modes` throws on axisymmetric meshes, so a ring heated in axisymmetry cannot feed the mode solver (huang2019, schall2016, sun2025, dong2010) | "axisymmetric heat for mean core temperature; d(neff)/dT from a separate planar mode run; product taken outside" |
| minor | engine, transient heaters | The thermo-optic coupling uses only the last time step | "time constants are read from core temperature, not from the mode index" |
| minor | paper | The versions read of gao2023, lesueur2025, motalab2012 and yang2025 carry a restricted-use mark | "restricted-use mark on the version read; cite numbers only, do not redistribute" |
| confirmed | engine limits | One scalar k per cell; no contact resistance; no k(T) iteration; no advection or flow solver; one reference temperature per thermal-expansion coupling and one such coupling per elastic physics; no prestress stiffening in the eigen study; photoelastic coupling only in the axisymmetric optomechanics path; no cure, creep, plasticity, oxidation or capillarity | The `gap` labels are right |

---

## Record by record

### sadeghinia2012: A confirmed (conversion points only)
Confirmed: kinetic constants (Table 2), reaction heats, Tg parameters, all six conversion points, shrinkage 3.4 and 2.1 % (p.83-85). The isothermal points are independent of the fit (p.84). Integration here gives 0.294, 0.593, 0.894 (unfilled) and 0.288, 0.579, 0.887 (filled) against 0.29, 0.62, 0.89 and 0.29, 0.63, 0.91.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| minor | targets, filled 110 min | Misses by 0.051 against 0.06 tolerance, so the test is close to its limit | add "expected misfit 0.05 at 110 min" |
| minor | targets, filled shrinkage | Authors' inert-filler estimate is already 19 % low; not needed for grade A | "report only" |
| minor | risks | Spatially uniform sample | "verifies the reaction term only; no transport is tested" |

### Record held privately: B confirmed
Values and findings are in the private set and are not published here.

### densmore2009: B at 30 %
Confirmed: geometry (Fig. 1 and text), Fig. 4 readings, half period 6.4 to 6.5 mW from Fig. 5.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | boundary_conditions, bottom | A 65 um disc on thick silicon adds 1/(4ka) = 52 K/W with a = 32.5 um and k = 148, before subtracting the 20 um already modelled. The perfect sink at 20 um leaves most of this out | "silicon at least 300 um thick, or add the disc spreading resistance" |
| major | targets, tolerance 15 % | Estimate with the 20 um sink is 5.0 to 5.3 mW against 6.5 measured. Contact loss is one-sided, 0 to 15 % | "30 percent on power; report the bias" |
| minor | materials | Chromium heater not held | `in_repo: false`; not needed if the heater is a plain source |

### guha2013: B
Confirmed: 200 nm coating, measured index 2.35, all TE and TM points and bars in Fig. 3a (p.26560-26561).

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | missing, coating dn/dT | About -1e-4 1/K is a literature value; its spread moves the narrow points by about 0.02 nm/K, equal to the tolerance | "gate the 450 nm TE and TM points and the sign change with width; other widths at +-0.03 nm/K" |
| minor | missing | Buried oxide thickness and coating profile over the ridge are not stated | add both as `N/A` |
| minor | conditions | Spectra in Fig. 3b are at 1608 and 1544 nm; the model is at 1550 nm | state both |

### huang2019: B
Confirmed: Table I, the spectrum readings from Fig. 4c for the three rings, scatter 0.9 to 1.09 in the power sweep.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | targets, scaling exponent -1 +-0.2 | The record's own points give (112/26.5)^2 = 17.9 and (45/9.9)^2 = 20.7 for a radius ratio of 11.4, an exponent of about -1.19 to -1.25. The 88 and 99 GHz rings differ by 1.4 in amplitude where radius alone gives 1.06 | remove the exponent target |
| major | geometry, ring width | One cross-section for all rings is not stated; the authors' own curves for the two large rings differ by about 1.17 | "width per ring: N/A; gate the 1 THz ring at 35 percent, large rings report only" |
| major | engine | see (d) | "now, with post-processing" |

### kim2020: B, response shape only
Confirmed: Fig. 7 points, 116 Hz pole, 2.5 mW, 12.7/13.4 ms, 45 ohm (p.3771-3773).

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| **blocker** | targets, +-2 dB and +-15 deg above 100 Hz | A strip on an 18 um slab with k 0.2 and heat capacity 1.8e6 gives -1.1, -3.1, -7.6, -12.3, -18.1 dB and 27 to 117 deg lag at 100 to 2000 Hz. Measured: -3.7 to -27 dB and 40 to 153 deg. Only the extreme corner (k 0.15, 2.2e6, core 0.7 um lower) comes near | "calibrate one number, the polymer diffusivity, on the 500 Hz lag; then predict the remaining points at +-2 dB and +-15 deg" |
| major | missing, k | Listed as affecting drive power only; it shifts the corner in proportion | add "corner frequency proportional to k" |
| major | targets, normalisation | About 1 dB is already lost at 10 Hz, which a heat-only model cannot give | "normalise at 10 Hz" |
| major | targets, 2.5 mW | Inputs give -35 to +55 % against a 25 % tolerance. The estimate is 1.7 mW, and slow diffusion would need a lower k, which moves drive power further from 2.5 | "report only; authors' own simulation 2.1 mW" |
| minor | materials, Cr-Au | Chromium not held | "Au only" |

### krause2012: B, gap
Confirmed: see (a); 27.5 kHz in vacuum; 1e-11 kg is from the authors' finite elements (p.2). Estimate: 27.5 kHz with that mass, 25.9 kHz for a solid plate with a third of the tether mass added.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | missing | Tether width error is not listed; the frequency goes as its square root | add "+-10 nm (assumed): +-3.3 percent" |
| major | materials, `in_repo: true` | E, nu and density are N/A in `si3n4-lpcvd.yaml` | `false` |
| minor | targets | An out-of-plane mode lies next to 27.5 kHz (Fig. 2b) | "select the in-plane mode" |

### Record held privately: B
Values and findings are in the private set and are not published here.

### loi2018: B
Confirmed: Table I with errors, Table II, Table III, Fig. 4 dimensions (p.5937-5938). No fit stated.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | targets, definition | Measured impedance divides by injected electrical power (eq. 2, p.5937); the model divides by electrical minus optical power (eq. 4, p.5938) | "per watt of electrical power; the heat-based value is higher by the share of power emitted, under 30 percent by the paper's bound" |
| major | missing | Devices sat on a copper heat sink with paste | keep, and gate "difference to bare silicon" for each layer rather than the ratio, since a series offset cancels in differences |
| minor | tolerance | Authors' own SOI row is 11.5 % high (104.8 against 94) | "20 percent on the SOI row, 15 elsewhere" |

Not in K1; distinct from P4 sysak2011 because one device is moved across nine stacks.

### malik2014: B, length ratios with oxide only
Confirmed: geometry (p.28480-28486), all Fig. 11 and 13 readings; dn/dT formula.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | targets, oxide present | Absolute power scales with island width, known only from micrographs (12 to 16 um) | "P(L)/P(700 um): 2.42, 1.42, 1.07, 1.02 at 70, 140, 210, 280 um, within 20 percent". The fin length sqrt(k t h / k_ox) = 26 um does not depend on island width; a clamped fin gives 2.64, 1.47, 1.23, 1.14 |
| **blocker** (suspended device) | missing, undercut beyond the trench ends, "about 10 percent" | A 70 um beam clamped at its ends needs about 194 mW against 91 measured. A 10 um overhang at each end nearly doubles the mean temperature rise at 70 um and adds about 30 % at 210 um | "effect up to about 90 percent at 70 um and 30 percent at 210 um; all suspended points report only" |
| minor | risks | Excluding the 140 um suspended point because it is off trend is a selection by result | "excluded with the whole suspended set" |

### mueller2019: B
Confirmed: cavity sizes, Table 1, all Fig. 5 readings including the odd 1.0 mm S184 bar at 135 degC, fitted values (p.781-783).

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| **blocker** | targets, "10 percent with data-sheet expansion" | The dips require an expansion that falls with cure temperature: 287e-6 at 60 degC and 238e-6 at 135 degC for S184. The data sheet gives 340e-6, that is 19 to 43 % high (S182: 20 to 39 %). The dip is proportional to it, so a correct solver fails every row | remove; use "expansion and Poisson ratio calibrated on the 0.5 and 1.5 mm depths at each temperature, then predict 0.75 and 1.0 mm within 5 percent" |
| major | fitted_by_authors | A pass at depth ratios with nu 0.4950 is partly circular, since nu was fitted to these ratios | "prediction only for held-out depths" |
| minor | engine | Authors used large-deflection analysis; they state strains of 1 to 2.35 % dominate | "linear model for depths up to 1.0 mm" |
| minor | materials | Neither silicone is in the repo | confirmed `false` |

### sun2025: B
Confirmed: layer stack, 11.7 and 21.6 pm/mW, 7 us, linear to 200 mW (Fig. 2). Authors predicted 12 and 24 from their own model; no fit.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | materials, carbide `in_repo: true` | k, heat capacity and dn/dT are absent from `sic-4h.yaml` | "index only" |
| major | missing, k | With the group index, k 250 to 450 gives 11.8 to 9.1 pm/mW (36 um) and 23.6 to 18.1 (18 um) | "about +-13 percent" |
| major | sanity_check, targets | Group index follows from the stated 475 and 963 GHz spacings: 2.79 and 2.76, not the core index 2.6 the authors used | use it; it lowers the expected rate by about 7 % |
| minor | geometry | 18 um ring width is stated: 2 um (p.6). The 36 um ring is 1.5 um in the tuning test (p.4) and 2 um in the filter device | "18 um ring: 2 um, p.6" |

### maeder2022: B, reserve
Confirmed: stack, Fig. 2d ranges, 301 mW, lengths and widths.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | risks | Fig. 2c gives 767 mW for a 3.1 um x 1.2 mm device; Fig. 2d gives about 432. Not explained in the paper | "unresolved factor 1.7 for one device; keep in reserve until the authors or the supplement settle it" |
| minor | sanity_check | Resistance need not be assumed: 18.3 V at 432 mW gives 775 ohm, so the authors' map means about 55 K per W/mm, against 50 needed | replace the 600 ohm estimate |
| minor | missing | The other arm, 200 um away, also warms at 100 Hz (p.4378) | add as an upward bias on power |
| minor | materials | Platinum not held; extraordinary dn/dT is held (3.34e-5 1/K at 300 K) | use the held value |

### schall2016: B, reserve
Confirmed: geometry, 0.33 nm/mW, 7.2 nm, 3.0 and 3.6 us (p.7873-7876). My strip estimate gives about 0.28 nm/mW, 15 % low.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| minor | missing | Contact losses can only lower the measured slope, while the estimate is already low | "bias known in sign; 25 percent stands" |
| minor | materials | dn/dT 1.8e-4 is a 1550 nm value used near 1350 nm | state it |

### dong2010, gao2023, lin2022: B, reserve

| Severity | Record, field | Source / estimate | Replacement |
|---|---|---|---|
| major | dong2010, trenched target 0.55 to 0.85 | Almost any trench passes | "report only" |
| minor | dong2010, targets | Omits measured times with trenches: 9 us rise, 6 us fall (p.9857); the paper warns 2D fails for small rings, and this radius is 4 um | add both; use axisymmetric |
| major | gao2023, materials | TiN k not held; waveguide width and top oxide not stated | `in_repo: "index only"` |
| minor | gao2023, targets | Time constants 6.65 and 6.3 us at 50 and 400 um also given | add |
| major | lin2022, uncertainty | 8.73 mW is (2.46^2 - 2.0^2)/235; +-0.05 V on each reading moves it by about +-25 % | "about 25 percent on the spiral; gate the ratio at 25 percent" |
| minor | lin2022, targets | Authors' simulated 9.0 and 22 mW missing; paper is CC BY 4.0 | add as `paper_sim`; fix licence |

### eaton2005: downgrade to C
Confirmed: Fig. 4 readings, Table 1, 40 % absorption fitted and about 50 % from transmittance.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| **blocker** for B | targets, 20 % | Summed pulses over absorption 0.40 to 0.50, heat capacity 700 to 1000 and diffusivity 5.5e-3 to 8.0e-3 give 3.7 to 5.4 um at 26 pulses (measured 5.5) and 5.5 to 11.4 um at 770 (measured 10). Diffusivity alone changes the last point by 22 % | "grade C; verification against the exact sum, measured radius as context" |
| major | targets, definition | That the visible edge is the 1225 degC working point is the authors' assumption | label it |
| minor | targets | The estimate undershoots at low pulse count with any allowed input | "the model runs low up to about 100 pulses" |

### griffith2012: downgrade to C, gap
Confirmed: recipe (p.21342), 300 x 500 nm core, 140 nm gap slab (Figs. 2a, 3b).
- Major, `missing`: rate constants (+-45 nm) and nitride/oxide mechanics (tens of nm) each compare with the +-50 nm band on the gap slab and +-60 nm on the core. The best oxidation lead; needs held rate constants to return to B.

### motalab2012: downgrade to C, gap
Confirmed: both constant sets (Fig. 12), five creep slopes (Fig. 14). Recomputed: 0.89, 0.85, 0.39, 0.41, 0.27 of the measured rates; the printed creep set gives 4 to 8 times the measured rates, so its misprint warning stands.

| Severity | Field | Source / estimate | Replacement |
|---|---|---|---|
| major | targets, factor 4 | The worst known miss is a factor 3.7, so the band was drawn around the answer. The miss grows with stress | "factor 2 at 10 MPa; other points report only" |
| minor | uncertainty | Specimen count is 6 beside the creep results and 5 in the methods section | state both |
| minor | materials, `in_repo: true` | SAC305 has E only, no viscoplastic constants | "E only" |

### lesueur2025: C confirmed, gap
Confirmed: Tables I and II, 25 um target height. The record says no weight assumption is defensible. Table I bounds it: 15 um pads need two per corner and 25 um pads one, so the weight lies between 4 x 4.61 = 18.4 and 4 x 6.03 = 24.1 uN, about 1.9 to 2.5 mg, if that model used the assembled bridge. Add this as `derived`. The count target and unmodelled friction keep it at C.

### hosseini2015: reject as duplicate
Same DOI and targets as `P4/hosseini2015-pzt-stress-optic.yaml`, already corrected in P4/AUDIT.md. Move nothing except the readiness wording, which is clearer here.

### yang2025: reject
Confirmed: Tables II to V, curves, and the unit conflict: half-uptake takes 3.9 min if D is per minute, 4 s if per second. D, saturation, beta and gamma are fitted per humidity to the tested curve, and the bridge test is a yes/no detection. Keep in the leads list.

---

## Part 2: promising papers re-read at the source

| Source | Verdict | Reason |
|---|---|---|
| ma2026b (arXiv 2610.15754v1) | **deserves a record**, B expected | Nitride film stress on silicon and on sapphire from one furnace run: about 1085 and 205 MPa at room temperature, plus stress against temperature to 600 K (Fig. 2). The difference between substrates cancels the unknown growth stress. Estimate about 1000 MPa from the plotted expansion curves with a biaxial modulus of 330 GPa (assumed), against 880 measured. Runs now as linear thermal stress. Risk: stress on silicon rises slightly on heating where expansion alone predicts a fall, so gate the room-temperature difference only. Film E, nu and alpha must be sourced |
| zheng2018 (10.1364/OME.8.001551) | **deserves a record**, B expected | Phase-change film on a silicon rib: 7.6 +-1.0 dB/um crystalline and 0.444 / 1.14 nm/um shifts, from about 40 rings, with film index measured separately. Lossy modes exist now. The amorphous loss (0.27 against 0.08 modelled) is scattering: report only |
| pintus2019 (10.1109/JLT.2019.2896650) | **deserves a record**, B expected, gap | Nonreciprocal shift against current for four devices (Fig. 11), arm lengths and layer stack stated, literature Faraday rotation. Saturated shift: about 24 nm from the stated index split, about 20.6 measured. Better posed than P3 pintus2017 (C). Needs magneto-optic perturbation of the mode |
| alferness1982 | reserve, C | Measured mode sizes for many strip widths, but diffusion depth and index change are not given independently |
| iseghem2022 | reject | Surface anchoring unknown, 0 V state not reproducible, threshold above the model |
| grottke2020 | reserve, C | Phase, resonance and pull-in data are good; electrode and arm widths not found by a text search |
| winger2011 | reject | Voltage tuning measured, but needs a 3D photonic crystal cavity; stiffness and capacitance only from the authors' model |
| zhang2017 | reject | Beat length off through an unquantified real cross-section |
| zhang2017e | reserve | Same physics as zheng2018, with film index measured |
| sun2017c | reject | Relaxation and heating rates fitted to the same oscillation |
| kenning2025 | reject | Two-page abstract; layer stack and piezo film incomplete |
| brinkmann1994 | reject | Amplifier gain; no matching physics planned, and cross-sections come from earlier work |
| camus2020 | reject | Index profile inferred from the guides themselves |

Skimmed only (searched for dimensions and targets), nothing recordable seen: lee2012, jung2021, seki1996, pfeiffer2018a, gradkowski2023, mu2026, lin2023a.

## SCREENING.md corrections
- Accepted table: apply the grades above; adds 1 A and 16 B, of which 5 are reserve, not "21 unique A or B".
- eaton2005 is a static pulsed source, not "pulsed moving laser heating"; mueller2019 is thermal contraction, not "cure shrinkage as eigenstrain" (the paper neglects the 0.1 % cure shrinkage).
- "Topics with no usable paper": film stress has one, ma2026b.
- Atabaki and Krause: settled in (a).

## Not checked
- DOIs: all 23 resolve on Crossref with matching title, journal, year and first author. sun2025 has no DOI in the record (arXiv 2506.15035); no journal version was searched for.
- Supplements of maeder2022 and huang2019; the lesueur2025 figures (text only).
- Assumed ranges were not checked against outside sources. No mode solve was made, so guha2013 and the d(neff)/dT factors are unverified beyond the papers' own numbers.
- Part 2 papers were read for geometry, inputs and targets, not cover to cover; the remaining SCREENING.md rejections were not re-opened.
- Whether Table I of lesueur2025 used the weight of the assembled bridge.
