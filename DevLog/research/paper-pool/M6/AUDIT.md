# M6 audit: 18 randomly drawn papers, package mechanics and thermal

Date: 2026-12-26 14:10 PST. Records were not edited; the engine was not run.

Result: usable 2 of 18 instead of 0 (Wendel 2019, B; Zhang 2024, weak B). On topic: still 0 of 7. Paradkar 2025 goes from rejected to C, which does not change the count. The other 15 grades stand. A strict reader who keeps Zhang at C gets 1 of 18.

Blinding: grades were formed from the papers first, but only partly blind. The task gave the split (5 C, 13 rejected) and the file names showed which five were C. My first grade for Wendel was also C; it changed when Figs. 1c and 5 were enlarged, after the record had been read.

## All papers

| Paper | Extractor | Audit | On topic | Reason, and what was checked |
|---|---|---|---|---|
| wendel2019-microwave-probing | C | **B, now** | no (dielectric test on a coplanar line; fits the lines topic) | The blocking item is in the paper, see below |
| zhang2024-fluid-wetting | C | **B, weak, gap** (two-phase flow) | no (wetting; no heat) | No input is missing; the contact angle is measured with a stated spread, see below |
| paradkar2025-efficient-flip | rejected | **C**, not usable | no (superconducting circuit; fits the lines topic) | Loop widths, spacing and scale bars are given (Fig. 1d, f), so trace widths can be read. The blocking item is the current that reaches the coil: p.16 says the attenuators reduce it, and no divider value or correction is given (Fig. 8) |
| durand2016-solder-fatigue | C | C | yes | Clip area and lead frame size absent; Fig. 3 is a schematic. Fig. 6 scale bars give only the bottom solder. Heat sink layer not described |
| nasser2026-sequential-bayesian | C | C | no (building wall) | Disc radius absent, see below |
| treado1980-thermal-resistance | C | C | no (building roof) | Insulation is 85 % of the result and known only as a purchase limit (Table 1); its thickness could not be measured (p.9). Only the temperature difference is plotted, not the two surfaces |
| alonzo2026-long-term | rejected | rejected | yes | Die, die attach and lead frame thicknesses absent; Figs. 2, 3, 5 have no scale. The aged shrinkage was set to match the warpage |
| czernohorsky2007-evaluation-impact | rejected | rejected | yes | No power, dimensions or conductivities (ratios only); film coefficient fitted. Fig. 7 has no scale |
| maarouf2024-led-solder | rejected | rejected | yes | Only a board width is marked (Fig. 1); no layer thickness, pad size or heat power. Temperatures and strains are simulated |
| xu2026-reliability-optimization | rejected | rejected | yes | No drawing; Fig. 4 has mesh scale bars only. Tests give failure counts and deformation without a load |
| wang2026-low-temperature | rejected | rejected | yes (wafer bonding) | Crack lengths absent; the bond energy is their conversion |
| hwang2026-numerical-heat | rejected | rejected | yes, borderline (battery cooling) | Simulation only; the borrowed test has no geometry here |
| ren2022-smart-material | rejected | rejected | no (micro-actuator) | Film stress not measured; seven combinations were chosen to give the measured gap |
| pollard1942-relief-residual | rejected | rejected | no (steel tie rods) | Stress is a conversion of the measured deflection |
| chen2019-how-skin | rejected | rejected | no (touch) | Skin thickness, plate backing and sensor absent; metal contradictory |
| chen2022-comparative-current | rejected | rejected | no (inverter circuit) | Inductances simulated; board not dimensioned |
| barnyakov2017-response-microchannel | rejected | rejected | no (particle detector) | No thermal or mechanical quantity |
| gamesu2026-bead-resolved | rejected | rejected | no (3D printing) | Data files only. Displacement and stress are simulated; the measured shape comes without material, load or process data |

## The two raised grades

**Wendel 2019, C to B.** The record says the meander shape is a "photograph only", with no value, and leaves the line direction open (0.684 to 0.812 GHz).
- Fig. 1c has a 1 mm scale bar. The traced centre line is 11.4 to 11.6 mm long, against 11.533 mm stated for the TiO2 device, so the photograph shows this layout or an equal one.
- Orientation is given: Fig. 4 shows mode 17, and in Fig. 5 only the two resonators marked "meander || a-axis" reach mode 17; the c-axis one stops at 15.
- The c-axis resonator needs c in the plane, and the film was put on before cutting (p.4), so the surface normal is very probably an a axis.
- Own line calculation along the traced path, thick crystal, quoted permittivities 130 and 250: 0.690 GHz for mode 1; +/- 5 % on the long straights moves it by less than 0.001, permittivity 130 to 120 or 250 to 240 by 1 to 2 %. The range left is about 2 %, not 17 %.
- Suggested tolerance 10 % on mode 1. Weak point: the literature permittivities are quoted, not checked. Modes 1 and 17 are not independent.
- The grade does not rest on agreement: the measured value is 0.754 (corrected) or 0.747 GHz, 8 to 9 % above this estimate.

**Zhang 2024, C to B, weak.**
- Geometry, fluid, flow rates, contact angle (93 +/- 5 degrees) and its speed law are all stated. The law was fitted to angles, not to the depth.
- Own pressure balance: +/- 5 degrees moves the depth by +15 / -10 % at 0.004 ml/s (0.4 mm channel), close to the record's own numbers. The brief compares this with the tolerance; the record compared it with the difference between the four samples, a stricter test.
- Suggested tolerance 20 %, flow 0.002 ml/s and above only (leakage at lower flow, p.11). Weak: the depth includes the 1 mm main channel, and a constant depth would also pass. Use the depth minus 1 mm, at about 35 %, or do not count it.

## Nasser 2026: is the disc radius anywhere?
No. The text, captions, tables and Appendix A were searched: the radius is the symbol h_c, and Appendix A.1 uses it as the unit of length. Fig. 1 is a sketch without dimensions. Fig. 6b and c were viewed enlarged: no scale bar, and the wire grid and laptop have no stated size. The three virtual walls are synthetic and need h_c too. The record's effect (2.5 to 4.5 K for 0.20 to 0.30 m) rules out an assumed value. C stands.

## Errors in the records

All graded values in the five records agree with the page images within reading error: Durand five points (Fig. 4), Nasser five points and the flux steps (Fig. 7), Treado 0.89 and 33 / 14 W/m2 (p.9, Fig. 7), Wendel four frequencies (Fig. 4), Zhang four depths (Fig. 6).

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| wendel | geometry, missing | meander N/A; share along each axis open | readable in Fig. 1c with its scale bar | 1 | major |
| wendel | risks | which rutile resonator is not stated | an a-axis one, from mode 17 in Figs. 4 and 5 | 3, 4 | major |
| zhang | missing | contact angle per run | not missing: stated with a spread | 5 | major (sets the grade) |
| zhang | targets | conditions as if means of repeats | printed depths belong to single images; plotted means differ (0.3 mm, r 0.2: about 1.77, printed 1.827) | 10 | minor |
| zhang | risks | not mentioned | Fig. 5 legend gives 1.05 nm and 376 kHz, its caption 1.13 nm and 225.73 kHz | 9 | minor (+0.1 mm in depth) |
| durand | materials | intermetallic layer left out | 34.1 W/(m K), 286 J/(kg K), 8280 kg/m3 | 3 (Table 3) | minor |
| README | paradkar reason | trace widths and ground opening | current divider in the coil line | 15, 16 | minor |

## Screening out off-topic papers
11 of 18 are off topic, by the extractor's count and by mine. Titles alone would have caught most:
- Word with another meaning: "microchannel" (plates, wetting), "flip-chip" (superconducting resonators, twice), "residual stress" (tie rods, microbeams, printed plastic). Require a second word from packaging: package, die attach, solder, mold compound, interposer, junction temperature.
- Subject named in the title: "skin", "tactile", "roof", "inverse", "tierods", "additive manufacturing", "current-source inverters", "self-deployment", "showers".
- Metadata: arXiv class (superconductivity, quantum physics, instrumentation, fluid dynamics) and journal (mathematics, tactile sensing).
- For yield rather than topic: drop "numerical study" titles, and records without a paper file.
- Wendel and Paradkar are misfiled rather than useless: move them to the lines topic.

A better filter would not have helped the on-topic yield here: 0 of 7, mainly because inner dimensions are not published.

## Not checked
- Whether any target is reproduced by the engine.
- Supplements, linked data and cited papers (no network); so the source named for the Nasser radius is unconfirmed.
- The records' own scripts and sensitivity numbers, except for Zhang and Wendel.
- Literature permittivities of rutile at 1.4 K; crystal cut of the Wendel sample (inferred).
- Barnyakov p.15 to 20, most of the long Gamesu tables, and reference lists.
- Durand was read by text recognition, with key pages as images.
- My two estimates are simple formulas; Wendel uses an infinitely thick crystal and hand-read lengths.
