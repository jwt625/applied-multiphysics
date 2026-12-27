# P2 screening: passive driven optics

Date: 2026-12-26. Topic: fibre-chip and chip-chip couplers, splitters, reflectors, wavelength filters, free-space emitters, micro-optics.

## Funnel

| step | count |
|---|---|
| component rows in the topic classes | 4389 (3881 fabricated, 508 design) |
| papers | 1888 (1812 with a fabricated device) |
| papers with a measured metric | 1316 |
| papers with a measured metric and at least 3 measured parameters | 470 |
| previewed (abstract and key numbers) | about 65 |
| read in text, fully or the design and results sections | 28 |
| records written, all with figure pages viewed | 17 |
| grade A / B / C | 1 / 15 / 1 |

Papers with measured metrics by group (a paper can count twice): edge couplers 458, grating couplers 351, Bragg and other reflectors 131, cascaded MZI and other WDM 124, MMI 115, AWG and echelle 110, chip-to-chip and others 109, free-space emitters 98, other splitters 97, directional couplers 81, micro-optics 50.

51 papers have no text file and were not screened by content.

## Accepted

| paper | grade | readiness | reason |
|---|---|---|---|
| Takagi 1992 | A | now | silica couplers, all inputs stated; hand check hits both nulls and the maximum |
| Im 2020 | B | now | grating antenna with FIB-measured layers, two oxide thicknesses |
| Gatkine 2017 | B | now | full AWG layout stated |
| Dwivedi 2015 | B | now | SEM widths; width and thermal sensitivities; TE and TM |
| (held privately) | B | now | Bragg band, polarization, width and temperature in one device family |
| Baghban 2017 | B | now | lithium niobate Bragg, eight band widths |
| Besse 1994 | B | now | measured MMI tolerance curves |
| Gupta 2017 | B | now | rib couplers against length and wavelength |
| (held privately) | B | now | ten couplers with a phase section, TE and TM |
| Samusenko 2016 | B | now | SiON couplers at 850 nm with measured section |
| Bucio 2017 | B | now | angled MMI filter, spacing and width slope |
| Xu 2021 | B | now | vertical blazed coupler, two parameter trends |
| Sacher 2014 | B | now | two-layer apodized coupler, all teeth printed |
| Romero-Garcia 2013 | B | now | visible thin-film grating, decay length |
| Sun 2011 | B | gap | three-axis misalignment; needs displaced-mode overlap |
| Wessling 2022 | B | gap | micro-lens focal distance; needs driven axisymmetric or 3D waves |
| Priyadarshini 2024 | C | gap | heated Bragg cavity; heater power share missing |

## Reserves, best first

Would grade about B unless noted; no record written.

| paper | DOI | what it offers | what holds it back |
|---|---|---|---|
| Taillaert 2006 | 10.1143/JJAP.45.6071 | measured fibre coupling, Fig. 11: peak 31 %, 1 dB width about 40 nm, 10 deg, mode diameter 10.4 um | same structure as eval case WO-74, which uses the paper's simulated curve; best added there as a second target |
| Chen 2008 | 10.1109/LPT.2008.2004715 | chirped vertical coupler, 34 %, 45 nm | fourth 2D fibre coupler; symbols lost in the text, read page images first |
| Spencer 2015 | 10.1364/OE.23.030329 | weak SiN post gratings, eight devices against gap | kappa is an author fit; their mode solver predicted reflection about half as strong; facet reflections |
| Liu 2019 (2 um multimode grating) | 10.1109/JLT.2019.2900439 | mode-converting Bragg, three corrugations, heater tuning | tooth duty not stated |
| Van Acoleyen 2011 | 10.1109/LPT.2011.2159785 | two-axis beam scanner | overlaps Im 2020; only half read |
| He 1998 | 10.1109/50.664075 | InP echelle dispersion and TE-TM shift | core composition not found in the text |
| Gao 2017 | 10.1364/OE.25.012260 | thermal shift of SiN filters | delay lengths and film index not given |
| Han 2015 | 10.1364/OPTICA.2.000370 | electrostatic movable coupler | grade C: film stress and layout missing |

## Read and rejected

| paper | DOI | reason |
|---|---|---|
| Yen 2020 | 10.1109/JLT.2020.3026314 | measured shift is set by an unknown width bias; coupler gaps not given |
| Primiani 2019 | 10.1109/LPT.2019.2915262 | stated grating order does not satisfy the Bragg condition with the stated period |
| Subramanian 2013 | 10.1109/JPHOT.2013.2292698 | loss study; no fibre angle for the couplers |
| Takenobu 2008 | 10.1109/OFC.2008.4528185 | expansion coefficients missing; dn/dT derived from the same data |
| Theurer 2019 | 10.1109/LPT.2019.2892851 | alignment curves; near-duplicate of Sun 2011 |
| Fowler 2025 | 10.1364/OE.569871 | alignment curves; cladding missing |
| Wang 2012 | 10.1364/OE.20.015547 | corrugation strongly rounded by lithography, no measured shape |

Previewed only and not judged (about 35), among them Watanabe 2017, Vitali 2023, Ong 2018, Hung 2020, Romero-Garcia 2014, Selvaraja 2009, Simard 2013, Cheung 2019, Zou 2013, Tian 2018, Dietrich 2018, Doylend 2011, Ropp 2021.

## Coverage holes

- Echelle: no accepted case. AWG: Gatkine 2017 only; absolute wavelengths and crosstalk not usable.
- Cascaded MZI or lattice filter with measured coupler values: none found complete.
- Fibre-to-chip edge coupler with fibre mode, tip size and misalignment all measured: none found in the papers read; the edge group is the largest (458) and is the least deeply read.
- Wire bonds and printed micro-optics: no accepted case.
- Coupled physics is thin: uniform-temperature thermo-optic only (Dwivedi and one record held privately), plus Priyadarshini at grade C.

## Requests

- Supplement 1 of Han 2015 (10.1364/OPTICA.2.000370): cantilever layout and film stress.
- Reference 28 of Priyadarshini 2024 (10.1364/OE.530001): heater resistance split and thermal model.

## Leads for other scouts

- Resonators: Priyadarshini 2024, passive Q and resonance of three cavity lengths; Samusenko 2016, ring Q, free spectral range and liquid sensitivity.
- Electrostatic actuators: Han 2015 (14 V switching, 2.5 us rise, 3.8 us fall).
- Thin-film stress: Sun 2011, oxide bilayer cantilever deflects 28 deg as made and 90 deg after a 770 degC anneal; stress not stated.
