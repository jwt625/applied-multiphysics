# Audit 2027-01-01: collected flow examples (DevLog-111)

| Field | Value |
|---|---|
| Date | 2027-01-01 |
| Auditor | independent; wrote none of the audited files |
| Target | `DevLog/research/fluids/closed-forms-and-textbook.md`, `examples-packaging-atlas.md`, `examples-photonics-atlas.md`; `validation/fluids/closed_forms.py`, `closed-forms.json` |
| Edits | this file only |

**Result.** The closed forms hold: one last digit is wrong (FC-21) and several definitions are missing. In the example files one fit is wrong (PK-1), two measured PK-1 points break the heat balance for water, and one Reynolds number uses the wrong water temperature (PH-3).

Line references are to the section or row of the audited file. "Exact text" is meant to replace or extend the stated place.

## 1. Wrong

| # | Claim | Evidence | Exact text |
|---|---|---|---|
| W1 | PK-1, pressure check: "A fit to the five points gives about 10.9 Q + 25.4 Q^2 (kPa, Q in LPM)" | At 1.5 and 2 LPM this gives 73.5 and 123 kPa against 66 and 91 in the table. Least squares through zero on the same five points: 28.5 Q + 8.9 Q^2 (9.4, 16.5, 37.4, 62.8, 92.6 kPa). Weighted by 1/value: 24.9 Q + 11.1 Q^2 | "A least-squares fit to the five points gives about 28.5 Q + 8.9 Q^2 (kPa, Q in LPM). The linear part is two to four times the channel estimate, so most of the drop, linear and square, comes from slits, plates, manifold and fittings. The pressure drop is therefore no test of the channel model." Delete "The linear part has the size of the channel estimate. The square part must come from slits, plates, manifold and fittings." |
| W2 | PK-1, measured resistance at 0.3 and 0.5 LPM offered as a trend, no warning | For water the mixed outlet rise alone is 1/(rho cp Q) = 0.0482 and 0.0289 C/W. The printed points are 0.0337 and 0.026, which is lower. The hottest junction cannot be below the mixed outlet temperature if all the heat goes into the metered flow. A glycol mixture makes it worse. At 1, 1.5, 2 LPM the limit is 0.0144, 0.0096, 0.0072, below the data | Add under the target table: "Heat balance: for water the outlet rise alone is 0.0482, 0.0289, 0.0144, 0.0096 and 0.0072 C/W at the five flows. The points at 0.3 and 0.5 LPM lie below it, so the stated heat does not all enter the metered flow or the flow or power is misstated. Do not use these two points, not even as a trend. At 1 LPM the outlet rise is most of the measured value." |
| W3 | PH-3: "From 0.575 mm and water at 25 C: 4Q/(16 pi d nu) = 258"; "Re about 170 to 260" in the table of section 3 | The inlet is 10 C (Fig. 6.27b, seen on the page image). With 1.306e-6 m2/s (10 C) Re = 177 for 0.575 mm, 169 for 0.6 mm, 135 for 0.75 mm. 0.6 mm at 10 C and 600 mL/min gives 1015.5, the value printed in the thesis | "With water at the 10 C inlet: 4Q/(16 pi d nu) = 177 for 0.575 mm, 169 for 0.6 mm, 135 for 0.75 mm." Table in section 3: "Re about 135 to 180" |
| W4 | FC-21 inflow speed 0.884473 | Both routes end the domain at height 20, which cuts the inflow short by 7e-7. With height 28: 0.8844741. Shears unchanged to all digits given | Table: "inflow speed 0.884474". Script: `length = 28.0` in `rotating_disk`, then write the JSON again. Section 1.4, add: "FC-21: both routes also share the domain height." |
| W5 | PK-4, overview table "Re 490 to 9000" and "Only the three lowest points can be laminar" | 490 to 9000 holds only for flow along the short side (18.4 LPM: 8980); along the long side it is 970 to 17900. Fig. 5 has four flows at or below 4 LPM (1, 2, 3.7, 4). Short side: Re 490, 980, 1800, 1950. Long side: 970, 1950, 3600, 3900 | "Re 490 to 9000 (flow along the short side), 970 to 17900 (long side)". "Points up to 4 LPM can be laminar if the flow runs along the short side, only 1 and 2 LPM if along the long side." |
| W6 | PH-2, rights: "Author copy on HAL; cite numbers only" | The HAL front page of the cached copy states CC BY 4.0, and the copy is the journal layout | "HAL copy, marked CC BY 4.0 on its front page; numbers may be reused with attribution." |

## 2. Incomplete: definition or condition missing

| # | Place | Missing | Exact text |
|---|---|---|---|
| M1 | FC-07 | A finite box needs the displaced outer flow. With only "outer flow u = x" the top boundary is ambiguous and the wall shear will be missed. Computed here: 0.647900 (plane), 0.568902 (axisymmetric) | "On a box of height H (6 or more) set at the top u = x, v = -(H - 0.647900) (plane) or u = r, w = -2 (H - 0.568902) (axisymmetric)." |
| M2 | FC-08 | Slope and curvature have no unit; radii not stated | "Slope and curvature are derivatives of u over centre speed with respect to angle over half angle. All values are the same at every radius; use for example r = 1 to 2." |
| M3 | FC-13 | Bulk temperature and plate length not defined | "Bulk temperature = (T_bulk - T_wall)/(T_inlet - T_wall). Plates: Nu on twice the gap. Axial conduction must be switched off or Pe made large." |
| M4 | FC-19 | Unit and phase sign only in the script | "Temperatures in flux amplitude times gap over fluid conductivity; interface flux from wall to fluid, over the applied amplitude. Phase p means cos(pi x/2 + p); flow towards +x, so negative p is downstream." |
| M5 | FC-04 | Phase sign | "Phase p means cos(wt + p), relative to the pressure gradient." |
| M6 | FC-15 | When the value applies | "From the growth of the variance, long after the start (time much larger than radius^2/D)." |
| M7 | PK-1, missing inputs | Die thickness is listed as missing. p.4 says cracks of about 385 um are about half of the silicon thickness | "Die thickness about 0.77 mm (derived from p.4, test parts)." |
| M8 | PK-1 | The resistance counts from the server inlet (p.3, eq. 1), but the coolant first cools the HBM plates | "The coolant enters the die channels warmer than the stated inlet, by the HBM heat; that heat is not given." |
| M9 | PK-3, faults | "1.35 W additional" is not clearly a fault: the sentence on p.3 scales the heat to a full 858 mm2 die | "The text gives 1.35 W 'additional' pumping power for a scaled 858 mm2 die; its relation to the 1.9 W of the figure is unclear." |
| M10 | PH-1 | Error relative to the value, and the limit of the closed form | "The error of 0.006 1/m is 6 to 50 % of the measured values. At CO2, 12 K, zm (3.9 cm) exceeds the warm length (3.82 cm): leave this point out." |
| M11 | PH-3, gap | The thesis (p.167 to 168) gives 0.65 mm as the cavity depth, 0.78 mm with the O-ring uncompressed, and expects 0.6 to 0.8 mm | "Gap 0.6 to 0.8 mm (cavity depth 0.65 mm measured; 0.78 mm with the O-ring uncompressed). The thesis finds little effect on the thermal resistance above 0.6 mm." |
| M12 | PH-3, area and heating | Heaters cover 75 % of the chip (p.51); the heating is quasi-uniform. Resistance is normalised with the chip area A (definition at the end of chapter 2) | "Heaters cover 75 % of the 8 x 8 mm (quasi-uniform). Resistance times chip area, 0.64 cm2." |
| M13 | PH-3, rights | No rights row | "Rights: arXiv non-exclusive distribution licence, author keeps copyright; cite numbers only." |

## 3. Correct

| Claim | Verdict | Evidence |
|---|---|---|
| `--check` passes | correct | run with the named environment: all ok, 1.2 s, largest disagreement 7.2e-8 in FC-13 |
| Tables 1.1 and 1.2 equal the JSON | correct | all printed values compared by script, signs included. Not printed in the table: the FC-12 exponents and the FC-19 top value (the latter is mentioned in the notes) |
| FC-02, definitions and values | correct | own finite-volume solution of the 2D problem, extrapolated from two grids. 1:1: f Re 14.2271, Nu_H1 3.60796, Nu_T 2.97752; 2:1, 4:1, 8:1 agree to 2e-6 or better. f is Fanning, length is 4 area / perimeter. Published, opened: square duct Nu_H1 3.60795, f Re 14.226 (Table I and eq. 19, https://bura.brunel.ac.uk/bitstream/2438/6936/1/MNF2009.pdf). No opened source for Nu_T: the DTIC copy of Shah and London answered 403 |
| FC-07 reduction | correct | by hand from u = x f', v = -f and u = r f', w = -2f |
| FC-08 reduction and values | correct | solved in the real angle from F''' + 4F' + 2FF'/nu = 0, all six values reproduced to 1e-9. No published value found |
| FC-09 | correct | drag from my own integral of pressure and viscous stress over the sphere: 7.294118; pressure checked against the momentum equation |
| FC-12 reduction and values | correct | roots from a separate form of the corner condition: 16.5674, 2189.09; 4.99972, 687.463 |
| FC-13 | correct | own radial finite-volume march from the inlet: 4.916064, 3.709988, 0.751106, 0.395299 |
| FC-15 | correct | decay rate of a long wave in the full equation: 3.08333, 2.90479 |
| FC-17 reduction and values | correct | eigenvalues of the linear equations in velocity, pressure and temperature, no stream function: 1707.7618 at 3.11632, 1707.9223, growth -1.440987 and +1.888371 |
| FC-19 reduction and values | correct | full 2D two-layer finite-volume solution, not reduced: 0.075321, 0.045022, 0.316707; phases -0.09465, -0.21099, +0.31171 |
| FC-20 | correct | own implementation, 30 digits: divergence 0, momentum residual below 1e-30, same u, v, w, p. That the formula is the one printed by Ethier and Steinman was not checked; it solves the equations, which is enough |
| FC-21 reduction, shears | correct | by hand from u = rF, v = rG, w = H; shears unchanged on a taller domain |
| FC-01, 03, 04, 05, 06, 10, 11, 14, 16, 18 | correct | formulas and definitions read; FC-03, 10, 11, 16, 18 recomputed by hand |
| FB-01 values and geometry | correct | Table II and section 3.2 read in the author's copy, including the misprint in Table I |
| FB-03 values and geometry | correct | page opened, automated reader |
| PK-1 geometry, flow, Re 41 to 520, 737 W | correct | 75 x 350 um, pitch 150 um, 3 inlets and 2 outlets (p.2); 0.3 to 2.0 LPM (p.2); Fig. 7 read again, same values; 14.44 C on slide 8 of the talk. Re rests on assumed channel counts, as stated |
| PK-2 geometry, Fig. 8, Re | correct | 25.2 x 32.2 mm, nine zones, 40 C, 60 C limit; all seven points read again within 0.01 kW; Re 154, 1540, 1925, 2425. The gap is indeed not given |
| PK-4 geometry, flow, targets | correct | 13.0 x 25.9 mm, five sensors, 1.7 kW at 5.6 LPM and 2.5 kW at 11.5 LPM (p.3); Fig. 5 read again; pillar curve is a simulation |
| PH-1 geometry, gases, measured values | correct | Tables II to IV and p.244. Recomputed: all eight 1/F equal the print; flow differs by up to 0.014 cm3/s, not 0.01 |
| PH-2 geometry, Table 3, pressures | correct | all six pressure drops, Re 829 and 1414 Pa s/m2 recomputed |
| PH-3 target | correct | 0.64 measured, 0.72 model at 100 mL/min; 0.47 at 200 (Figs. 6.24b, 6.27b) |
| Absolute paths, emoji, personal names, session talk | none found | searched in the three files |
| Copied passages | none found | no shared run of seven words with the six opened papers, except titles, DOIs and axis numbers |
| Rights wording elsewhere | acceptable | PK entries: IEEE copyright, numbers only. PH-1: numbers only |

## 4. Not verifiable or not checked

| Item | Reason |
|---|---|
| Nu_T of rectangular ducts and the six FC-08 values against print | no open table found; rest on two or three independent computations |
| FC-09 formula in a printed source | not searched; confirmed by own integral |
| FB-02, 04, 05, 06 and section 2.2 | not opened |
| PK-3, 5 to 8 and PH-4 to PH-12 | outside this audit; only PK-3 was touched, because it shares the paper of PK-2 |
| Search counts in both example files | not repeated |
| Whether unpublished local collections may be named in public files | `photonics-atlas` is already named in tracked files; no new disclosure found |
