# P5 screening: field-effect electro-optic modulators and their RF lines

Date: 2026-12-26. Records: 16 YAML files (3 A, 12 B, 1 C). No simulation was run.

## Funnel

| Stage | Count |
|---|---|
| eo-modulator-atlas `devices.csv` | 521 rows, 217 papers (370 Pockels rows: LN 225, polymer 61, LT 44, BTO 28; 200 rows with measured VpiL) |
| photonics-atlas `modulator.*` | 814 components, 411 papers, of which 195 are not in the first set |
| of these, field-effect filter | 203 papers, 65 not in the first set |
| sibling-repository simulation configs reviewed (non-carrier) | 40 |
| papers skimmed by key passages | about 65-75 |
| papers read in full or nearly | about 27 |
| papers with page images viewed | 18 |
| accepted | 15 grade A/B, 1 grade C |

Every record has one key beyond the schema, `convention`: crystal cut, polarization, and what VpiL means for that paper.
Where the paper does not print "push-pull" or the cut, the key says so and gives the reason for the reading.

## Accepted

| Record | Grade | Readiness | Distinct content |
|---|---|---|---|
| li2026aa-eight-wavelength-mzm | A | now | one platform, eight wavelengths |
| yang2022-wet-etched-cpw-mzm | A | now | VpiL, RF index and impedance on one plain design |
| lin2025-copper-damascene-tflt | A | chunk4 (VpiL now) | line loss from an independently measured resistivity, LiTaO3 |
| renaud2023-visible-mzm-gap-sweep | B | now | gap sweep, visible |
| chen2023a-high-permittivity-cladding | B | now | cladding permittivity 3.9 to about 44 |
| didier2026-midir-ln-on-sapphire | B | now | mid-infrared, sapphire, gap sweep |
| lee2026-suspended-midir-mzm | B | now | suspended film, ten wavelengths |
| chen2022-elevated-t-electrode | B | now | fringing field through oxide, three lengths |
| qi2024-silica-rib-loaded-mzm | B | now | unetched film, low-index rib |
| nelan2022-sin-loaded-index-fluid | B | now | unetched film, electrodes on oxide, line index and impedance |
| xu2020-thick-film-iq-arm | B | now | wide rib, measured sidewall, two lengths |
| wang2018-racetrack-and-mzi | B | now | resonator tuning (pm/V) and MZI |
| tan2024-si-ln-racetrack | B | now | Si/LN hybrid mode, resonator tuning |
| zhang2022-cpw-to-300ghz | B | chunk4 (index, impedance now) | conductor and dielectric loss to 300 GHz |
| kharel2021-segmented-electrode-quartz | B | gap | segmented line, Si against quartz |
| holzgrafe2023-eo-relaxation | C | gap | DC against RF response, needs conductive permittivity |

## Rejected

| Paper | Reason |
|---|---|
| celik2022 (10.1364/oe.460119) | Geometry is nearly complete, but VpiL 1.26 V cm at 780 nm needs an overlap of only 0.27, about half of what a similar visible design shows (renaud2023, 0.55 V cm at 738 nm). The author model gives the same 1.26, so a factor-two convention or an unprinted material constant is likely. Resolve before use |
| shen2024 (Nat. Photon. 18, 371) | Superconducting Nb line; index against temperature is only in a supplement we do not hold |
| wang2025 | Rotated-propagation LiTaO3; the printed conversion factor 0.83 does not follow from the full tensor by hand estimate; in-plane crystal rotation is not supported |
| thiele2022 | Diffused index profile and Ti thickness not given |
| horst2025 | Metal height of the plasmonic slot not in the text |
| rahman2025 | Design 1: measured 4.29 against simulated 2.75, unexplained |
| chen2025 | Gap scaling is implausible (2.2x for a 1.3x gap); paywalled |
| weigel2018, sayem2026a, lomonte2021 | Signal width, gap, film or electrode thickness missing |
| mao2022 | Plot implies a 4.84 um gap, text states 6.0 um; sibling run 47 % off |
| boynton2020 | Sibling run 25 % low, not closed |
| li2026ba, xue2026, zhang2024, liu2021, liu2025b, xu2022, valdez2022, valdez2023 | T-rail symbols or cross-section not fully defined |
| montifiore2026 | PZT geometry missing |
| behzadfar2026 | Simulation only |
| churaev2023, vanackere2023 | Dimensions only as drawings, or scale unclear |
| eltes2019, eltes2020, kim2025, berman2026 (BTO) | Pockels coefficient extracted from the same VpiL: not a prediction |
| ummethala2021, kieninger2020, zwickel2020, witmer2020, kohli2025 (polymer, plasmonic) | Poled coefficient fitted to the same device; silicon-organic ones are also carrier limited (P6) |
| gaier2025 | 3D antenna at THz |
| mercante2016 | Text not available |
| pan2021, arabjuneghani2022 | Existing evaluation cases |

## Reserves, in order

1. jin2015 (10.1109/lpt.2015.2507136): SiN rib on 700 nm x-cut LN, LN handle; VpiL 3.0 V cm, design impedance 52.5 ohm. Handle orientation missing; close to nelan2022.
2. powell2024a (arXiv 2405.05169): LiTaO3 500 nm film, etch 300 nm, gap 5 um, VpiL 3.4 V cm, impedance 39 ohm. Needs LiTaO3 constants.
3. hou2024: single ring, 40 um radius, 4.8 pm/V. Needs an angular average over the crystal.
4. celik2022: after the factor above is resolved.
5. li2020: photonic-crystal nanobeam, 16 pm/V. 3D.
6. li2025j: LiTaO3, 3.17-3.2 V cm. Conference abstract, thin geometry.

## What earlier runs in the sibling repository say

| Paper | Result |
|---|---|
| renaud2023 | +14 to +16 % with clamped constants, +2 to +4 % with unclamped constants and 60 deg walls |
| yang2022 | 2.59 against 2.37 V cm; roll-off -2.66 against -2.5 dB |
| qi2024 | 2.85 against 2.53 V cm |
| lin2025 | loss 5.31 against 5.3 dB/cm at 67 GHz; VpiL not met |
| zhang2022 | 6 dB bandwidth met, 3 dB not; loss at 250 GHz 16.6 against 13 dB/cm; impedance met |
| kharel2021 | index 2.268 against 2.23; impedance 43 against 42 ohm |
| liu2021 | 2.26 against 2.3 V cm |
| mao2022, boynton2020 | +47 %, -25 %, not closed |

Pattern: clamped constants overshoot VpiL by 9-16 % for renaud2023, yang2022 and qi2024 (kHz-MHz drives). Choose the constant set from the drive frequency before comparing.

## Topics without a usable paper

- BTO, EO polymer and plasmonic-organic: no paper with an independently measured coefficient and complete geometry.
- DC against RF difference as a clean prediction: only holzgrafe2023 (C); zhang2022 shows 2.3 against 2.67 V cm without explanation.
- Loaded-line index, impedance and loss: no engine path (3D periodic cell, anisotropic permittivity in 3D).
- EO S21: no travelling-wave response step in the engine.
- Superconducting line: supplement needed.

## Repository data gaps found

LiTaO3 Pockels coefficients and permittivity; sapphire optical index; quartz; glycerol; PECVD SiO2 and SiN; HSQ; UV15; BTO; Nb.

## Documents to request

- Supplements: shen2024 (Nat. Photon. 18, 371), li2026aa (10.1038/s41467-025-67902-2), didier2026 (10.1038/s41467-026-69880-5, electrode widths), renaud2023, rahman2025, xu2020 (10.1038/s41467-020-17806-0, cross-section notes).
- Data: lin2025, Zenodo 10.5281/zenodo.18148021.

## Leads for other scouts

- shen2024: Nb line on LN, London-film test (superconducting or RF scout).
- thiele2022: phase-matching wavelength 1472 to 1584 nm between 295 and 5 K at a 19.9 um period (birefringence, thermal).
- rahman2025: loss of a low-resistivity silicon substrate.
- montifiore2026: PZT stress-optic device (piezo scout).
- xu2020: titanium heater, 160 um, 760 ohm, null at 68.2 mW; cross-section not given (thermo-optic scout).
- Silicon-organic modulators: P6.
