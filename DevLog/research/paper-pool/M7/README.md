# M7: electrical and material-data papers drawn at random (deciding part of the pilot)

Read 2026-12-26. All 16 papers of block B with topic "electrical" (8) or "material data" (8) were opened. Four records, 17 observation tables with 133 rows. No engine run was made; checks are formulas or short scripts of ours. Corrected 2026-12-26 after the check in AUDIT.md.

## Result

"On topic" is judged by the subject alone: the electrical behaviour of a structure or device, or a property of a material. "Formula" says whether a one-line formula already reproduces the target.

| Paper | Host | Topic | On topic | Verdict | Readiness | Formula passes | Main missing input | Minutes |
|---|---|---|---|---|---|---|---|---|
| sabatier2024-topological-optimization | hal.science | electrical | yes | B (two coils) | now | yes | metal thickness | 0.6 |
| sreenivasiah1980-electrically-small | nist.gov | electrical | yes | C | now | no | absorber permittivity and loss | 0.5 |
| woo2022-microstrip-line | mdpi-res.com | electrical | yes | C | chunk4 | no | loss tangent above 2 GHz, connector loss and foil roughness, equally important | 1.1 |
| ruffieux2019-role-kinetic | arxiv.org | electrical | yes | B | gap (3D superconducting sheet) | yes, with a round washer | none that blocks; the penetration depth matters only for the secondary targets | 0.3 |
| jeong2020-monolithic-dwdm | mdpi-res.com | electrical | yes | rejected | gap | not testable | position of the doped regions, contact barrier, carrier lifetime | 0.4 |
| chen2018-variability-mwcnt | cnrs.fr | electrical | yes | rejected | gap | not testable | defect and contact data; doping level fitted to the same resistance | 0.2 |
| hernandez2019-homogeneity-tin | arxiv.org | electrical | yes | rejected | gap | not testable | width of the inductor line and of the fingers | 0.2 |
| beltran2002-calculations-observations | osti.gov | electrical | no | rejected | N/A | not testable | everything: the file is a cover sheet and an abstract | 0.4 |
| powell1972-refractive-index | amazonaws.com | material data | yes | usable | - | - | temperature | 0.2 |
| hidnert1927-thermal-expansion | nist.gov | material data | yes | usable | - | - | none | 0.4 |
| gueguen2015-relationship-between | hal.science | material data | yes | usable | - | - | none for the relaxation fit | 0.2 |
| phansalkar2025-enhanced-dma | mdpi-res.com | material data | yes | usable | - | - | compound name | 0.2 |
| zaidi2023-thermal-conductivity | hal.science | material data | yes | usable | - | - | none | 0.7 |
| triponcanseliet2022-millimeter-wave | mdpi-res.com | material data | yes | usable, weak | - | - | uncertainty; values disagree with each other | 0.7 |
| chen2025-thermally-induced | arxiv.org | material data | yes | usable, weak | - | - | digits: one index value, "about 1.9" | with hao2024 |
| hao2024-copper-delocalization | arxiv.org | material data | yes | not usable | - | - | a measurement: all values are calculated, the one measured value is quoted | 0.6 with chen2025 |

## Yield

| Set | Electrical | Material data |
|---|---|---|
| Papers | 8 | 8 |
| A / B / C / rejected | 0 / 2 / 2 / 4 | - |
| Usable / not usable | - | 7 / 1 |
| Usable without the two weak papers | - | 5 |
| Grade A or B, all papers | 2 of 8 | - |
| Grade A or B, on topic only | 2 of 7 | - |
| Can run now with every input stated or bounded | 1 (sabatier2024) | - |

- By host (graded or usable / opened): nist.gov 2/2, hal.science 3/3, mdpi-res.com 3/4, amazonaws.com (NASA) 1/1, arxiv.org 2/4, cnrs.fr 0/1, osti.gov 0/1.
- Borderline on "on topic": jeong2020 and chen2025 are photonic-device papers, counted as yes. With both counted as no: electrical 4 graded of 6, material 6 usable of 7.
- "Usable" follows the brief (value, form, method and locator stated). It does not say the material is wanted: beryllium alloys, flax-gum foam and GeSe9 fibre are outside photonics and packaging. Of the seven, sic-2h / sic-6h, the moulding compound, silicon under light and the nitride film are closer to the library.

## Time

Clock stamps, 13:45:41 to 13:54:39 PST: 9.0 minutes for 16 papers, 0.6 per paper, including a break of about 2.4 minutes inside sabatier2024 that is left out of its figure. The stamps lie between batches of tool calls, so single values are rough. The second comparison with the page images and the writing came after and are not in these minutes. The reading was faster than the pace the brief warned about; an independent check is advised.

## Why the rejected papers were rejected
- jeong2020: only current, attenuation and resonance figures of a finished transmitter. Distances of the doped regions, contact barrier and lifetime are absent; each moves the attenuation by more than any agreement.
- chen2018: mostly simulation. The doping level is chosen to match the measured resistance change, so the target was fitted.
- hernandez2019: 48 measured resonator frequencies. Fig. 3 is a photograph with stated lengths A to H, from which two of the twelve pixels can be scaled, but the inductor line is only a few image pixels wide, so its width, which sets the inductance, stays unknown. The sheet inductance was fitted to the same frequencies and no normal-state resistance is given.
- beltran2002: two pages, no number. The conference paper behind the DOI may hold more; it was not in the folder.
- hao2024: phonon calculations. The measured 0.27 to 0.275 W/(m K) at 300 K belongs to Hawkins et al., Chem. Mater. 36 (2024) 4530, on a sample of 88 % density; that is the paper to fetch.

## Second finds (not counted)
- Cases in material papers: chen2025 gives a suspended waveguide heater (pi phase shift at 1.77 mW at 561 nm; 508 um long, 14 um wide bridge, layer thicknesses in Fig. 1b). It would be C: undercut depth, heater width and thermo-optic coefficients are not stated. Its temperatures come from COMSOL and must not be used. gueguen2015 predicts delayed-elastic and viscous strain from the relaxation fit without a new fit (Fig. 3): closed formula, needs viscoelasticity.
- Material data in electrical papers, no rows written: sabatier2024, sputtered NbN, 122 nm on silicon: about 455 (300 K) and 600 microhm cm (15 K), critical temperature 13 K (p. 122); cobalt disilicide films 21.25 to 27.58 microhm cm and 1.15 to 1.33 K, thickness withheld (Table 4.6, p. 113). hernandez2019, 25 nm titanium nitride by atomic layer deposition: critical temperature 4.05 to 4.11 K, sheet inductance 19.2 to 22.1 pH per square, both fitted. ruffieux2019: critical temperatures 87.7 and 89.0 K of 140 nm YBCO films.

## Errors found in the papers
- powell1972: birefringence at 435.8 nm is 0.0846 in the abstract, 0.0845 in the table.
- triponcanseliet2022: photoconductivity and permittivity tables disagree by 18 to 29 % (our check); the six rows of the real part are marked as not to be used; dark conductivity 2.2 S/m against 1e-3 S/m from the stated resistivity; dark permittivity 10.4 to 10.9; the real part rises with light although free carriers lower it.
- phansalkar2025: modulus at 0 C is 26.3 GPa (monotonic) and 29.5 GPa (1 Hz), while the frequency sweep ends near 26 GPa; the sign of the shift factors is opposite to the equations.
- zaidi2023: density of the pure-gum sample printed 228.9 g/cm3; dense epoxy 0.782 W/(m K) in Table 1, about 0.28 in Fig. 6 (not collected). Density and porosity do not fit: 219 kg/m3 at 61 % porosity gives a solid of 0.56 g/cm3 against 1.1 for the epoxy; the scan counts only pores resolved at 8 um.
- woo2022: difference of the two lines printed 0.28 dB/cm, the values give 0.29.
- sabatier2024: tracks of coil 501-3 are 5 um wide on p. 144 and 12 um on p. 153, so this coil is no longer a target. Quality-factor gains in the text do not match the plots; the alloy is named both Ni45Fe55 and Ni55Fe45.
- jeong2020: a coupling loss is given in dB/cm.

## Tables
- 133 rows, format check: 0 errors; warnings only for new ids and new property names.
- New property names: `E_storage`, `log10_aT`, `kww_beta`, `kww_tau0`, `sigma_photo`, `delta_eps_r`, `porosity`.
- Overlap: M5 has `sic-6h` (thermal conductivity); the table here adds the refractive index.
- `alpha` rows of hidnert1927 are mean coefficients over the stated interval, not values at a temperature. The 0.3e-6 of the alloy rows is the average difference between two heatings: moved from the uncertainty to the note.

## Checked twice against the page images
All values in the four records and all rows of the tables. The four curve readings of sreenivasiah1980 agree within 0.6 % with ratios from its printed Table I. Plot readings are by eye.

## Not checked
- No engine run; readiness is from reading the code and the chunk 4 plan.
- sabatier2024: chapters 1 and 2, the French summary and the references were not read.
- Cited sources (Gueguen 2013, Hawkins 2024, absorber data sheet) were not opened.
- Licences are those of the download manifest; N/A there stays N/A here.
