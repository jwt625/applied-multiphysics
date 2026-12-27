# Audit of the M7 papers (8 electrical, 8 material data)

Date: 2026-12-26, written 14:10 PST. All 8 electrical papers were read from the PDF and graded before the record's grade was opened (exception for sabatier2024 under "Not checked"). Table values were compared with page images. No record was changed. "Estimate" = auditor's hand or script calculation. No engine run.

## Result

| Set | Extractor | This audit |
|---|---|---|
| Electrical, grade A or B, all | 1 of 8 | 2 of 8 |
| Electrical, grade A or B, on topic | 1 of 7 | 2 of 7 |
| Electrical, B and readiness "now" | 1 | 1 |
| Material data, usable | 7 of 8 | 7 of 8 |
| Material data, usable without the weak ones | 5 | 5 |

One grade changed: ruffieux2019, C to B. With the other lanes as reported before their audits (1 of 6 and 0 of 18), the total is 3 of 32 instead of 2 of 32. Both are in the "5 or fewer" band.

## Electrical papers

| Paper | Extractor | Auditor | On topic | Reason | Corrections needed |
|---|---|---|---|---|---|
| sabatier2024 | B, now | B, now, on two of three coils | yes | Plan dimensions and measured values are stated for LA and LB; metal thickness is missing but bounded | withdraw coil 501-3; see Errors |
| ruffieux2019 | C, chunk4 | **B, gap** | yes | The C is right for the targets chosen, but the paper holds a target that does not need the penetration depth; see below | add the target, regrade, readiness gap |
| sreenivasiah1980 | C, now | C, now | yes | Missing: complex permittivity of the absorber at 30 MHz. Only its name and heights (Fig. 6, p.58) are given; absent from text, tables and appendices. The unlined-cell curve is theory, so it is no substitute | none |
| woo2022 | C, chunk4 | C, chunk4 | yes | Missing: loss tangent above 2 GHz (p.9 gives 2 GHz only); connector loss and foil roughness are missing too. The second line in the paper has the same gaps | reword the missing-input statement |
| jeong2020 | rejected | rejected | yes, borderline (photonic device) | Missing: positions of doped regions and contacts (Fig. 2c has no dimensions), with contact barrier and lifetime. The wavelength-grating device lacks path difference and coupler length | none |
| chen2018 | rejected | rejected | yes | Missing: doping level independent of the target; the shift is chosen to match the same resistance change. Defect density is called not measurable (p.6) | none |
| hernandez2019 | rejected | rejected | yes | Missing: inductor line width (and finger width), which sets the inductance; sheet inductance is fitted to the same frequencies and no normal-state resistance is given | correct the README reason |
| beltran2002 | rejected | rejected | no (accelerator beam instability) | Cover sheet and abstract, no numbers | none |

### ruffieux2019: the missed target
- Quantity: effective area of the pickup loop divided by its measured coupling inductance, 0.292 mm2 / 75 pH = 3.89 mm2/nH (text, p.14). Both parts are measured, with a Helmholtz coil and with injected current, near 78 K.
- Inputs: loop outer size 8.6 x 9.2 mm, linewidth 1 mm, dimensioned in Fig. 1b (p.4).
- Second loop: 9.2 mm outer size, one third of the linewidth, 5.36 mm2/nH (p.15).
- Not fitted. Penetration depth squared over thickness is 0.7 to 3 um against a 1 mm line, so it hardly enters. The responsivity is constant within 0.4 % from 72 to 79 K (Fig. 9c).
- Bounded gaps: taper and slit near the SQUID (readable from the drawing); injected current in the pickup loop, below 1 % (authors); scatter between values in the paper, 3.89 to 4.2. Suggested tolerance about 10 %.
- Do not use the authors' loop inductance of 17.88 nH: it is a COMSOL result.
- Readiness gap: needs a perfectly screening thin sheet in 3D magnetostatics. A round washer in the axisymmetric solver would be an approximation.
- Calculated after grading: an equal-area round washer gives 3.87 and 4.94 to 5.09 mm2/nH (estimate). A simple model does nearly as well as a solver.
- The two temperature-ratio targets in the record are correctly described: they test mainly the temperature law. The absolute inductances of Table 2 stay excluded.

## Errors

| Record | Field | Stored | Finding | Page | Severity |
|---|---|---|---|---|---|
| sabatier2024 | geometry, 501-3 | width and spacing 5 um | The thesis contradicts itself. P.144 says 5 um; chapter 6, p.153, gives 12 um for the two-turn inductor with quality factor 3.4, which is this coil with film at 4 K (Fig. 5.34). The photograph Fig. 5.1 scales to about 12 um. The measured resistance favours 5 um: 5.9 mohm per square against 6.3 for LA; 12 um would give 12.7. Withdraw as a graded target | 126, 144, 153 | major |
| sabatier2024 | model_note, ring replacement | "circle of equal mean radius" | An octagon measured across flats has 5.5 % more perimeter than that circle. For LA at 3 um thickness the choice of circle (equal diameter, area or perimeter) moves the result from -1 to +5 % of the measured value; for LB from +12 to +19 %. This is as large as the tolerance. State equal area or equal perimeter and carry the difference in the tolerance | 104 | major |
| sabatier2024 | missing, metal thickness | 0 to 5 um | About 6 mohm per square corresponds to about 2.8 um of bulk copper (estimate): 5 um is a high-side value | 105, 143 | minor |
| sabatier2024 | risks, LB | not listed | LB gives about 4.6 mohm per square against 6.3 for LA, unexplained. LB is the weaker target | 105 | minor |
| sabatier2024 | pages_read | "start of chapter 6" | add the p.153 contradiction | 153 | minor |
| woo2022 | missing, loss tangent | one input can close the whole gap | At 2 and 3 GHz the measured loss is 0.113 and 0.153 dB/cm (figure_read, Fig. 14b); an estimate with the stated 2 GHz loss tangents gives 0.076 and 0.100. About a third is unexplained where the loss tangent is known. Name connector loss and roughness as equally important | Fig. 14b | minor |
| README | hernandez2019 | pixel described only by ground and line gaps | Fig. 3 is a photograph with stated lengths A to H, from which two of twelve resonators can be scaled. The line is only 2 to 3 pixels wide, so its width stays unknown | Fig. 3 | minor |
| README | triponcanseliet2022 | tables disagree by about 20 % | 18 to 29 % | | minor |
| README | yield table | electrical 1 of 8, 1 of 7 | 2 of 8, 2 of 7 if the regrade is accepted | | minor |
| hidnert1927 rows | note | mean of 1 to 3 tests | 1 to 4: the 20 to 100 C interval has four | Table 1 | minor |
| hidnert1927 alloy rows | uncertainty | 0.3e-6, stated | This is the average difference between first and second heating, not a measurement error. Set N/A and keep the number in the note | | minor |
| triponcanseliet2022 rows | six real-part permittivity rows | listed as values | The real part rises with light, while free carriers in the paper's own model lower it. Mark as not to be used | | minor |
| zaidi2023 rows | porosity | no caution | Density and porosity do not fit: 219 kg/m3 at 61 % porosity gives a solid of 0.56 g/cm3, against 1.1 for the epoxy. The porosity counts only pores resolved at 8 um | Table 1 | minor |

No blocker, 2 major, 11 minor. No transcription error was found in any table value.

## sabatier2024, values checked
- LA 4 turns, 8.5 / 8.5 / 163 um and LB 4 turns, 12 / 12 / 63 um agree with Table 4.2 (p.104). The LA photograph, scaled with the 100 um pad pitch, agrees in turns, outline and size ratio.
- Measured 4.85, 1.94 and 1.5 nH agree with the curves (pp.105, 143, 145). The author gives no uncertainty, as the record says.
- Formula values 5.16, 2.20 and 1.55 nH were reproduced.
- Coil 501-3 with 12 um gives 1.37 nH by the same formula. Both readings pass the 15 % tolerance, so the formula check cannot settle the contradiction.

## Material papers

| Paper | Extractor | Auditor | Values checked | Specimen / method / condition | On topic |
|---|---|---|---|---|---|
| hidnert1927 | usable | usable | all, match | stated / stated / stated | yes; beryllium alloys are outside the library's needs |
| powell1972 | usable | usable | all 84 for 2H and the 6H set, match | stated / stated / temperature not stated | yes |
| gueguen2015 | usable | usable | all 4 rows, match | stated / stated / 20 C | yes; marginal need |
| phansalkar2025 | usable | usable | all 6 rows, match | compound unnamed / stated / stated | yes |
| zaidi2023 | usable | usable, with caution | all 15, match | stated / stated / "ambient" | yes; insulation foam is outside the library's needs |
| triponcanseliet2022 | usable, weak | usable, weak | all 18, match | stated / stated / temperature and uncertainty not stated | yes |
| chen2025 | usable, weak | usable, weak | the 1 value, "about 1.9", matches | film / ellipsometry / 561 nm | borderline (device paper) |
| hao2024 | not usable | not usable | calculated only; the one measured value is quoted from another paper | N/A | yes |

- gueguen2015, phansalkar2025 and chen2025 have fewer than ten rows; every row was checked.
- gueguen2015: the two relaxation parameters are a fit to five points, not direct measurements.
- triponcanseliet2022: use the photoconductivity and the imaginary part only.
- Format check: 46 files, 0 errors, 28 warnings (new ids and property names).

## Not checked
- No engine run. Readiness was judged from the record, the README and the plan, not from the engine code.
- sabatier2024: chapters 1, 2 and the French summary were searched by keyword and sampled, not read line by line. The brief itself named this paper as having measured inductors, so that grade is less blind than the others.
- zaidi2023 Fig. 6 value (0.28) was taken from the README.
- Reference lists, cited sources, licences, the conference paper behind beltran2002, and the other lanes' yields.
