# Flow examples from the photonics atlases and the local paper cache

Date: 2027-01-01. Sources: the local repos photonics-atlas and eo-modulator-atlas and the local paper cache `references/multiphysics`, all read only, no network. Facts and numbers only, in own words.

Terms: Re = Reynolds number. Pe = Peclet number. Pr = Prandtl number. Gr = Grashof number. Kn = Knudsen number, mean free path over gap; continuum flow with no slip needs Kn well below 0.01. Q = quality factor of a mechanical resonance, except where it is a flow rate (stated). CFM = cubic feet per minute. "Figure-read" = read by eye from a plotted point. Grades: A ready, B usable with a stated assumption, C weak.

## 1. Result

- Photonics offers few good flow examples. Of 5,523 documents searched, one gives geometry, fluid, flow rate and a measured optical result in laminar flow: the Bell Labs gas lens of 1965 (PH-1). It is a good one, grade A.
- The second good one is not photonics. It is an acoustics paper in the local cache with a measured pressure drop through a round hole in a thick plate (PH-2), grade B. It was graded before for its acoustics only.
- PH-3, a jet cooler at its lowest flow, gives a measured laminar point for step 3 (grade B). The thesis is already in the paper pool, but only for heat conduction.
- Biosensor papers treat the flow cell as plumbing. Only one of the sensor papers opened states both the channel and the flow rate (PH-4), and it has no measured transport result.
- Air-cooled laser modules and liquid-cooled optics report temperatures but not the fin or channel dimensions. At the stated air speeds and water flow rates laminar flow is unlikely in most passages (estimate, PH-7 and PH-8).
- Scope warning: gas damping of nanophotonic parts is not a continuum flow. With gaps of 200 to 300 nm in air at 1 atm, Kn is 0.2 to 0.3. Micrometre gaps (PH-5, 3 um) still need a slip correction.

## 2. Counts per search stage

| Stage | photonics-atlas | eo-modulator-atlas | paper cache | Sum |
|---|---|---|---|---|
| Documents with a text file, searched with 11 word groups | 4,161 | 233 | 171 | 4,565 |
| Papers with a PDF only, text extracted for the search | 958 | 0 | 0 | 958 |
| At least one match (text files only) | 649 | 39 | 50 | 738 |
| Three or more matches in one word group (text files only) | 135 | 10 | 24 | 169 |
| The same, without film deposition, spin coating and gas-cell words | 48 | 0 | 18 | 66 |
| PDF-only papers with three or more matches in total | 4 | 0 | 0 | 4 |

Counts are word matches, not checked cases. Reference lists were cut off where a "References" heading was found.
The word groups: microfluidic; flow rate; analyte transport; named numbers and flow laws; optofluidic; liquid cooling; air cooling; gas cells; gas damping; capillary and spin coating; electro-osmosis, electrophoresis, streaming and droplets.

What the large groups really hold:

| Word group | What it is |
|---|---|
| flow rate | Almost always process gas in film deposition or etching (for example douglas2016, mao2008) |
| spin coating, capillary | Process steps with a thickness, no flow result |
| gas cell, methane | Closed cells at fixed pressure for spectroscopy (hwang2023, zhou2024, rees2022); no flow |
| heat transfer coefficient | A fixed number on a surface, 5 or 10 W/(m2 K), in thermal models (huynh2025, seo2025, zhang2021i, zheng2020, parra2024); no flow solved |
| droplets | Lenses or resonators made from a drop (uddin2023, kovach2020); free surface, outside |

Nothing usable was found for: electro-osmosis, acoustic streaming, optofluidic tuning, capillary fill of cladding, liquid-cooled laser bars with a described cooler. eo-modulator-atlas has no flow example.

## 3. All candidates where flow matters

| Id | Source | What flows | Laminar | Target | Step | Effort | Grade |
|---|---|---|---|---|---|---|---|
| PH-1 | Berreman 1965 | Gas through a heated tube that acts as a lens | yes, Re 9 to 43 | measured lens strength; closed form | 2 | S | A |
| PH-2 | Brooke 2020 | Air through a round hole in a thick plate | yes at the lowest flow, Re 829 | measured pressure drop | 1 | S | B |
| PH-3 | Wei, thesis | Water jets on a chip, lowest flow | yes, Re about 135 to 180 | measured thermal resistance | 3 | L | B |
| PH-4 | Janz 2013 | Water over ring sensors | yes, Re 3.7 | none for transport | 3 | M | C |
| PH-5 | Roy 2026 | Air squeezed under a moving switch | yes, with slip | measured switching time | 1, moving wall | M | C |
| PH-6 | Berreman 1965 | Gas around a warm helix in a pipe | yes, seen with smoke | measured lens strength | 3 with buoyancy | L | C |
| PH-7 | Umeta 2024, 2025; Matsuyama 2026 | Air over laser modules | not shown; likely transitional | allowed power, laser temperature | outside | L | C |
| PH-8 | Mahajan 2022 | Water cold plates on a switch with optics | channels not given | thermal resistance, figure only | 3 | L | C |
| PH-9 | Papon 2019; Jiang 2020; Van Acoleyen 2012 | Air around nanobeams | not a continuum | measured or calculated Q | outside | - | C |
| PH-10 | Zhang 2024 | Water front entering a T-channel | yes, Re 0.3 to 8.6 | front position | outside, free surface | - | C |
| PH-11 | Hwang 2026 | Ferrofluid driven by magnetic force | yes | simulation only | 2 | M | C |
| PH-12 | Tommasi 2017 | Air convection around a hot plate | simulated as laminar | 250 mW at 400 C, measured | 2 | M | C |

Mentioned but not usable: vos2007 (measured at zero flow on purpose), doolin2015 (salt spreading in a mixed drop), tu2012, donzella2015, samusenko2016 and worhoff2015 (pumped liquids, no flow rate found), sano2023 and measor2009 (liquid-core devices, no flow result), suebka2024 (fluid chamber described, no numbers), tombez2017 (methane sensor, no flow stated).

## 4. Best entries

### PH-1 Gas lens: laminar gas heated in a tube (grade A)

| Field | Value |
|---|---|
| Source | D. W. Berreman, J. Opt. Soc. Am. 55, 239 (1965), https://doi.org/10.1364/josa.55.000239 |
| Read | Full text; Tables I to IV checked on the page images |
| Tests | Heat carried by pipe flow, weak buoyancy drive, a line integral of the temperature |
| Dimension, study | Axisymmetric, steady. The whole loop with the chimney is 3D |
| Geometry | Two equal focusing tubes, radius a = 0.338 cm, length l = 5.10 cm: cool part 0.64 cm, transition 0.64 cm, warm part 3.82 cm. Chimney height h = 6.35 cm. Extra flow resistance of the rest, as tube length: l' = 2.0 cm (p. 244) |
| Gases | At 300 K, 1 atm (Table II). CO2: cp 768 J/(kg K), k 0.0155 W/(m K), viscosity 1.5e-5 Pa s, density 1.79 kg/m3, n-1 = 4.05e-4. Air: 1005, 0.0240, 1.84e-5, 1.177, 2.66e-4 |
| Target | Lens strength 1/F of the pair of tubes, measured, +/-0.006 1/m (Table III). That is 11 to 50 % of the seven values to use; 6 % at CO2, 12 K, which is left out (see below) |
| Rights | Publisher copyright; cite numbers only |
| Missing | Flow rate was computed, not measured, in the tabulated runs. The author checked it on a similar pair of tubes with metered flow and found the same or slightly larger 1/F at the same flow |
| Step, effort | Step 2, S. The heat part alone can run with the existing heat model and a prescribed velocity |

Closed form, tube long enough for the gas to reach the wall temperature (Eqs. 7, 8b, 25):
- Flow per tube: V = rho/(8 (l+l') mu) x (pi a^4 g h dT/T - V^2/pi)
- Lens strength of the pair: 1/F = 2 V (n-1) rho cp dT / (pi a^2 k T)
- Valid if the warm part is longer than zm = 0.23 V rho cp / k
- Path difference over the radius: L(r) - L(0) = K dn (r^2 a^2/4 - r^4/16), K = 2 V rho cp/(pi a^4 k), dn = -(n-1) dT/T. It does not depend on how sharp the wall temperature step is.

Recomputed from the table values with T = 300 K. All eight printed values of 1/F are reproduced to the last digit; V differs by at most 0.014 cm3/s.

| Gas | dT, K | V, cm3/s | Mean speed, cm/s | Re | Pe | zm, cm | 1/F closed form, 1/m | 1/F measured, 1/m |
|---|---|---|---|---|---|---|---|---|
| CO2 | 4 | 0.68 | 1.91 | 15 | 11 | 1.4 | 0.018 | 0.018 |
| CO2 | 6 | 1.01 | 2.80 | 23 | 17 | 2.1 | 0.040 | 0.036 |
| CO2 | 8 | 1.31 | 3.66 | 30 | 22 | 2.7 | 0.070 | 0.056 |
| CO2 | 12 | 1.90 | 5.30 | 43 | 32 | 3.9 | 0.152 | 0.102 (marked uncertain; leave out) |
| Air | 8 | 0.75 | 2.08 | 9 | 7 | 0.9 | 0.015 | 0.012 |
| Air | 12 | 1.11 | 3.08 | 13 | 10 | 1.3 | 0.032 | 0.025 |
| Air | 15 | 1.37 | 3.82 | 17 | 13 | 1.6 | 0.050 | 0.035 |
| Air | 18 | 1.63 | 4.54 | 20 | 15 | 1.9 | 0.071 | 0.050 |

Re = rho U 2a/mu and Pe = U 2a/alpha, alpha = k/(rho cp). Example, CO2 at 12 K: U = 1.90e-6/(pi x 0.00338^2) = 0.0530 m/s; Re = 1.79 x 0.0530 x 0.00676/1.5e-5 = 43; Pe = 0.0530 x 0.00676/1.13e-5 = 32.

How to use it:
- Gate 1, grade A: the closed form, with prescribed parabolic flow and a long tube.
- Gate 2, grade B: the measured values without CO2 at 12 K. There zm (3.9 cm) exceeds the warm length (3.82 cm), so the closed form does not hold for the real tube, and the author marks the reading as uncertain.
- The closed form is above the seven values left by a factor of 1.0 to 1.4, more at larger dT (1.5 at the point left out). The author says larger loss terms M and l' would fit better and that some gas data are uncertain.
- Not in the closed form: buoyancy across the horizontal tube. Gr/Re^2 on the diameter is 0.9 to 4, so it is not small. Whether it explains the gap was not computed.
- The C4F10 row is left out: the tube is too short for it and its gas data are estimates.

### PH-2 Pressure drop through a round hole in a thick plate (grade B)

| Field | Value |
|---|---|
| Source | D. C. Brooke et al., J. Sound Vib. 485, 115585 (2020), https://doi.org/10.1016/j.jsv.2020.115585 |
| Read | Section 3 and Tables 2 and 3 in full, rest skimmed |
| Tests | Pipe flow with entrance and exit losses; side cavities that should change little |
| Dimension, study | Axisymmetric, steady |
| Geometry | Hole radius 4 mm in a cylinder of radius 50 mm, in a tube of radius 50 mm. Length L = 30, 60, 90 mm. Also stacks of 1 mm plates with side cavities of 1, 3, 5, 6 mm |
| Fluid | Air, room conditions. Values used are not printed; 1.81e-5 Pa s and 1.2 kg/m3 assumed here. They give the printed Re = 829 at 0.01 m/s |
| Target | Measured flow resistivity sigma = dp/(Vf L) = sigma0 (1 + xi Vf), Table 3. Stated error 2.5 % per reading, about 10 % for each fitted constant |
| Range | Vf = 0.01 to 0.03 m/s in the 100 mm tube |
| Rights | Open access under CC BY 4.0, stated on the HAL front page and in the article (p. 1); numbers may be reused with attribution |
| Step, effort | Step 1, S |

Pressure drop computed here from the printed fit. U = Vf/0.0064 (area ratio). Re = rho U 2 r0/mu.

| L, mm | sigma0, Pa s/m2 | xi, s/m | dp at 0.01 m/s (Re 829), Pa | Poiseuille part alone, Pa | dp at 0.02 m/s (Re 1657), Pa |
|---|---|---|---|---|---|
| 30 | 1481.0 | 511.1 | 2.72 | 0.42 | 9.97 |
| 60 | 1449.4 | 346.9 | 3.89 | 0.85 | 13.8 |
| 90 | 1425.8 | 154.4 | 3.26 | 1.27 | 10.5 |

- Entrance and exit losses are most of the drop, so this is a real flow test, not a pipe formula.
- Fault in the data: the 90 mm sample shows a smaller drop than the 60 mm one. That cannot be right for the same hole. Use a limit of 25 % or wider, or the 30 mm sample alone.
- Use Re 829 as the main point. At 0.03 m/s Re is 2486, no longer safely laminar. The jet behind the hole may be unsteady even at 829; not checked.
- The low-flow limit sigma0 is a second gate: closed form 8 mu/(phi r0^2) = 1414 Pa s/m2 with the values above; the paper prints 1405; measured 1415 to 1542 for all ten samples.

### PH-3 Jet cooler at low flow (grade B, figure-read)

| Field | Value |
|---|---|
| Source | T. Wei, PhD thesis, KU Leuven, https://doi.org/10.48550/arXiv.2310.11663, pp. 168 to 173 |
| Read | Chapter 6, pp. 169 to 173, Figs. 6.24 and 6.27 as page images; parts of chapters 2, 4, 5 |
| Tests | 3D flow with heat in the solid |
| Geometry | Chip 8 x 8 x 0.2 mm; 4 x 4 nozzles, 2 mm cell, nozzle plate 0.55 mm. Gap to the chip 0.6 to 0.8 mm: cavity depth 0.65 mm measured, 0.78 mm with the O-ring uncompressed (pp. 167 to 168). In the author's model at 300 mL/min the gap hardly changes the thermal resistance above 0.6 mm; not shown at 100 mL/min |
| Conditions | Water, inlet 10 C, 50 W (Fig. 6.27). Heaters cover 75 % of the 8 x 8 mm chip (832 of 1089 cells), called quasi-uniform |
| Target | Average thermal resistance, multiplied by the full chip area (0.64 cm2, not the heater area). At 100 mL/min: 0.64 K cm2/W measured, which is 1.0 K/W, 0.72 in the author's model (figure-read, +/-0.02). At 200 mL/min: 0.47 |
| Laminar | The thesis calls jets laminar below Re 1000 on the nozzle diameter. It states Re 1015 at 600 mL/min for an earlier cooler of the same array; scaled to 100 mL/min that is 169. With water at the 10 C inlet (1.306e-6 m2/s): 4Q/(16 pi d nu) = 177 for 0.575 mm, 169 for 0.6 mm, 135 for 0.75 mm. The stated 1015 fits 0.6 mm at 10 C |
| Rights | Author keeps copyright. Neither the local copy nor its download record states a licence; look it up on the arXiv page before reusing more than numbers. Cite numbers only |
| Missing | The nozzle diameter is given three ways: 0.6 mm designed, 0.575 mm in the text, 0.75 mm in Table 6.4. The outlet pattern and inlet chamber come from drawings |
| Step, effort | Step 3, L. One cell with symmetry is a start, but the thesis says it fits less well at low flow |

The stated single-jet tests are not laminar: Re 4286 at 600 mL/min, so about 1430 at the lowest flow of 200 mL/min.

### PH-4 Water over ring resonator sensors (grade C)

| Field | Value |
|---|---|
| Source | S. Janz et al., Opt. Express 21, 4623 (2013), https://doi.org/10.1364/oe.21.004623 |
| Read | Channel, binding and bacteria sections |
| Geometry | Channel 130 um wide, 50 um high; sensor 50 um in diameter at the bottom |
| Flow | 20 uL/min |
| Re | U = 3.33e-10/(130e-6 x 50e-6) = 0.051 m/s; hydraulic diameter 72 um; Re = 1000 x 0.051 x 72e-6/1e-3 = 3.7 |
| Pe | For a 1 um radius bacterium D = kT/(6 pi mu r) = 2.2e-13 m2/s; Pe = U H/D = 1.2e7 |
| Target | None for transport. Stated estimate: diffusion over 50 um takes about 100 min; recomputed, 95 min |
| Missing | Diffusion constant of the protein, binding rate, and whether binding was limited by transport. The flow rate is stated for the bacteria run only |
| Use | Real numbers for a demonstration. Pressure drop by formula: about 0.32 kPa per mm of channel |

Species transport at Pe of 1e4 and above makes layers of about a micrometre. That needs a fine mesh at the wall or a layer formula. It is also a new equation outside the three steps.

### PH-5 Air squeezed under an optical switch (grade C)

| Field | Value |
|---|---|
| Source | Roy et al. 2026, https://doi.org/10.1364/ol.614852, arXiv 2608.03146, pp. 2 to 4 |
| Geometry | Gap about 3 um, unit cell about 360 x 130 um, motion up to about 1 um |
| Target | Switching time about 600 us in air, measured; mechanical resonance near 300 kHz |
| Numbers | Mean free path 67 nm (computed from the viscosity of air), Kn = 0.022. Viscous depth at 300 kHz is 4.1 um, larger than the gap, so inertia of the air is small |
| Missing | Width, length and hole pattern of the moving plate. The printed damping formula cannot be evaluated |
| Value | Shows a use for a thin-film (Reynolds equation) damping model, which needs no flow mesh |

### PH-6 Warm helix in a pipe (grade C)

Same paper as PH-1, Table I. Helix of 1/4 inch tube, 35 turns, pitch 2.2 cm, open radius 0.40 cm, in a pipe of 5.7 cm inner diameter. Measured lens strength per length with air at 1 atm: 0.190 1/m2 at 14.67 K and 0.062 1/m2 at 6.17 K, +/-0.005. Ra on the tube diameter is 387 for air at 14.67 K. All dimensions are given, but the flow is 3D. The author offers no analysis. Useful later as a measured buoyancy case.

### PH-7 Air-cooled external laser modules (grade C, outside)

| Field | Value |
|---|---|
| Sources | Umeta 2024, https://doi.org/10.1109/ectc51529.2024.00028; Umeta 2025, https://doi.org/10.1109/ectc51687.2025.00018; Matsuyama 2026, https://doi.org/10.1109/ectc51846.2026.00300 |
| Conditions | 3.75 CFM = 1.77e-3 m3/s, 40 C |
| Results | Allowed power 8.4 W (QSFP) and 11.4 W (OSFP; the 2025 paper says 11.0 W); 12.6 W and 20.8 W for the 8 and 16 channel ELSFP modules |
| Air speed | Simulated maximum about 20 m/s (QSFP), 36.7 m/s (OSFP), 36 m/s (ELSFP) |
| Re | Fin gaps are not stated. With 1.7e-5 m2/s for warm air (from memory, to be checked), Re stays below 2300 only for a hydraulic diameter under 2.0 mm at 20 m/s and 1.1 mm at 36.7 m/s |
| Why outside | Fin dimensions missing, inlet vent jets, short fins in developing or turbulent flow |

### PH-8 Cold plates for co-packaged optics (grade C)

R. Mahajan et al., J. Lightwave Technol. 40, 379 (2022), https://doi.org/10.1109/jlt.2021.3104725, p. 385. Water at 1200 mL/min through a switch cold plate first, then the optical engines; 540 W switch, 56 W per engine; commercial flow model checked against a prototype. Inside dimensions are not given. In a round feed line this flow is laminar only above about 14 to 16 mm diameter (Re = 4Q/(pi D nu) below 2300; water at the stated inlet of 32 and 37 C, viscosity 0.77e-6 and 0.70e-6 m2/s from memory, to be checked). No target can be built from it.

### PH-9 Gas damping of nanobeams (outside)

| Paper | Gap | Kn in air, 1 atm | Q |
|---|---|---|---|
| Papon 2019, https://doi.org/10.1364/optica.6.000524 | 300 nm | 0.22 | 11.5 in air, 1295 and 1375 in vacuum, at 1.35 MHz (measured) |
| Jiang 2020, https://doi.org/10.1038/s42005-020-00412-3 | about 200 nm | 0.33 | about 18 to 20 at 1 atm, about 1000 at 5 mbar (measured) |
| Van Acoleyen 2012, https://doi.org/10.1109/jphot.2012.2198880 | 100 nm slot | 0.67 | 7 (calculated with a free-molecule formula) |

Navier-Stokes with no slip is the wrong model here. A gas-film model with a rarefaction factor would be the right tool. That is a separate small feature, not part of these steps.

## 5. The flow-related folders of the paper cache

| Folder | Laminar flow target | Reason |
|---|---|---|
| brooke2020-acoustic-metamaterial | yes, PH-2 | Measured pressure drop at Re 829 |
| wei2023-jet-cooling-thesis | yes, PH-3 | Lowest flow rate only |
| kirincic2025-plate-fin | already a record | Natural convection on fins; not reopened |
| zhang2024-fluid-wetting | no | Moving water front with contact angle. Channel 1 x 0.4 mm, Re 0.3 to 8.6, but every result is the free surface |
| hwang2026-numerical-heat | no | Simulation only; its check figure uses other papers. Those papers may be worth a look |
| tommasi2017-modeling-fabrication | weak | Hot plate in air; the authors solved laminar convection in an 8 x 8 x 1.5 mm air box. The share of convection was not found |
| hersh1978-grazing-flow | no | Sound in holes under a fast outer stream; hole losses come from sound, not from steady flow |
| goepfert2023-modeling-fluid | no | Plate radiating sound into oil; not a flow |
| barnyakov2017-response-microchannel | no | Particle detector; "microchannel plate" is an electron multiplier |
| miserentino1972-vibration-aerodynamic | no | Mach 3 wind tunnel |
| narumanchi2008-interface-materials | no | Grease data; the cooler is background |
| moldover1988-spherical-resonator | no | Sound in a gas-filled sphere |
| zheleznova2026-acoustic-bound | no | Sound with wall losses; simulation |
| savidis2014, tarter2012, pic2019, shoemaker2023 | no | Chip heating; cooling enters as a boundary value |

## 6. Papers worth fetching

None is held locally. "Abstract" means only the harvested abstract was read, so the value of each is a guess until opened. No DOI is known here for rows 2 and 7; it must be looked up.

| Order | Paper | Why | Read |
|---|---|---|---|
| 1 | Nanoplasmonic biosensor, photonic and mass transport aspects, ACS Photonics 2018, https://doi.org/10.1021/acsphotonics.7b01319 | Model and experiment for analyte transport; best chance for a Peclet case | Abstract |
| 2 | Marcuse and Miller, Bell Syst. Tech. J. 43, 1759 (1964), and Beck, same volume, 1818 (1964) | Read 2027-01-02, paper pool `F1/beck1964-gas-lens`, grade C: the wall condition of the outlet tube is missing and buoyancy is not negligible. PH-1 stays the better test | Cited in Berreman 1965 |
| 3 | Liquid-cooled Nd:phosphate split slabs, Opt. Express 2020, https://doi.org/10.1364/oe.394271 | Flow, heat, deformation and wavefront, each checked by experiment; flow regime unknown | Abstract |
| 4 | Ring sensors inside silicon-glass microchannels, Opt. Lett. 2017, https://doi.org/10.1364/ol.42.001084 | Real-time protein binding in a channel | Abstract |
| 5 | Natural convection from a light-heated microdisk, Opt. Lett. 2018, https://doi.org/10.1364/ol.43.003870 | Measured speeds of several um/s; creeping flow with buoyancy | Abstract |
| 6 | Wavefront error from air above a heated mirror, Opt. Express 2023, https://doi.org/10.1364/oe.485223 | Buoyant air and its optical effect; flow may be too fast to be laminar | Abstract |
| 7 | Suebka et al., ACS Sens. 6, 2700 (2021) | Flow delivery to a toroid sensor made visible | Cited in suebka2024 |
| 8 | Air convection in thin-disk lasers, Opt. Lett. 2017, https://doi.org/10.1364/ol.42.003263 | Heated air in front of a disk tilts the beam | Abstract |
| 9 | Direct-liquid-cooled multi-disk laser, Opt. Express 2016, https://doi.org/10.1364/oe.24.015012 | Thin coolant layers between disks; probably turbulent | Abstract |

Not worth fetching for flow: the membrane squeeze-film pressure sensors (https://doi.org/10.1016/j.sna.2019.111588, https://doi.org/10.1063/5.0011795), because they work in rarefied gas.

## 7. Not checked

- Figures were not searched, only text. A flow rate printed inside a drawing is missed.
- The PDF-only papers and the conference talks were searched by word. Only two of the PDF-only papers were opened (sano2023, suebka2024). Some talks mention flow rates for chip cooling; they belong to packaging.
- The word search was done once per group; papers below three matches were mostly not opened.
- No flow or heat simulation was run. The tables of PH-1 and PH-2 come from formulas and printed values only.
- PH-1 to PH-3 were audited on 2027-01-01 (`DevLog/audits/2027-01-01-fluids-examples.md`) and corrected here. PH-4 to PH-12 and the search counts have had no second reader.
