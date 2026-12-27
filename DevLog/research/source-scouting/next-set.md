# Next set of measured papers

Date: 2026-12-26. Purpose: choose, with evidence, the next published measurements this engine can reproduce.
Candidates: `next-set.csv` (one row per paper: what was read, the evidence, what the engine needs, open copy, status). Reading record for every judged paper: `scout-verdicts.csv`. Scores: `scout-scored.csv`. Papers found by hand: `scout-manual.csv`. Fetch queue: `next-queue.csv`. Notes on papers already held: `references/multiphysics/use.csv` (local only).

## Method

`tools/literature/scout.py`, settings in `scout.toml`, people in `scout-people.csv`. Each step can be stopped and run again; answers are kept.

1. `harvest`: titles and abstracts from arXiv, HAL, OSTI, NTRS, NIST (through Crossref) and DOAJ, plus the papers cited by our usable papers (`refs`). OpenAlex and IEEE Xplore were not used.
2. `score`: words for topic, measurement, device and dimensions; words that marked poor papers count against.
3. `people`: authors of usable papers and a few laboratories. They can only raise a score; the file says why each name is there.
4. Reading: titles of everything above the cut, then the abstract of what looked possible. `look` fetches the open copy of unsure papers and prints the lines with dimensions and tables.
5. `queue`, then `fetch.py --queue next-queue.csv`. Only papers marked keep reach the queue.

## Counts

| Step | Papers |
|---|---|
| Rows found (harvest and cited papers) | 8,484 |
| Distinct, after removing 714 already held | 6,472 |
| Dropped, off topic | 2,695 |
| Dropped, below the cut | 1,314 |
| Above the cut | 2,463 |
| Rejected on the title | 1,519 |
| Rejected on the abstract, or on the full text | 76, 8 |
| Unsure | 32 |
| Kept | 309 (103 full text seen, 156 abstract, 50 title only) |
| Cached | 62 |

Of the 309 kept, 18 had been dropped by the filter and were brought back by hand. What the engine needs: 166 run now, 81 after chunk 4, 26 are material data, 36 only in part or not yet. Another 537 papers above the cut were not judged, see Limits. Two arXiv author queries were not answered and are still open.

By search topic, priority 1 / 2 / 3 and cached:

| Topic | 1 | 2 | 3 | cached |
|---|---|---|---|---|
| mechanics | 11 | 11 | 5 | 8 |
| thermal_stress | 6 | 9 | 8 | 4 |
| piezo | 12 | 16 | 1 | 4 |
| acoustics | 11 | 17 | 10 | 5 |
| magnetostatics | 8 | 8 | 3 | 4 |
| eddy_currents | 7 | 8 | 0 | 6 |
| capacitance_lines | 10 | 13 | 12 | 6 |
| microwave_cavity | 9 | 9 | 1 | 5 |
| device_heat | 9 | 11 | 2 | 6 |
| dc_currents | 2 | 5 | 6 | 2 |
| photonics | 3 | 2 | 0 | 3 |
| semiconductor | 2 | 14 | 3 | 1 |
| transport | 11 | 6 | 4 | 7 |
| material_data | 8 | 11 | 5 | 1 |

Fetch run, 2026-12-26: 62 cached (hal.science 19, arxiv.org 16, MDPI 9, nist.gov 6, nasa.gov 4, compumag.org 3, lamar.edu 2, chalmers.se, osti.gov and nlr.gov 1 each). One refusal: jurnal.uns.ac.id gave a landing page. Two files failed the title check: one was fetched under a wrong title and is now filed correctly, the other was a different thesis. A further 54 kept papers were read in the open copy and lie in `.look`.

Nine of the cached papers mention COMSOL: zheleznova2026, tommasi2017, pic2019, messaoud2019, goepfert2023, grangeat2025, dai2008, wang2017, oxborrow2006. Use only their measured values.

## Test of the filter on papers already graded

Cut 4, set before the last test and not changed since (it was 7 in the first version).

| Graded set | usable kept | unusable dropped | same, without people: usable kept | unusable dropped |
|---|---|---|---|---|
| Hand-picked | 18 of 24 | 5 of 21 | 16 of 24 | 5 of 21 |
| Random draw | 2 of 4 | 13 of 22 | 2 of 4 | 14 of 22 |
| Packaging shortlist | 13 of 23 | 7 of 25 | 11 of 23 | 7 of 25 |
| Lasers and detectors | 0 of 1 | 2 of 5 | 0 of 1 | 4 of 5 |
| Photonics shortlist | 43 of 71 | 14 of 30 | 34 of 71 | 17 of 30 |

Hand-picked set by topic (usable kept; unusable dropped): MEMS and piezo 1 of 2; 2 of 3. Acoustics 1 of 2; none to drop. Eddy currents and magnetics 1 of 1; 1 of 1. General mechanics 4 of 4; none. Lines and package electrical 5 of 6; 0 of 2. Package mechanics 3 of 5; 1 of 6. Package thermal 0 of 1; 0 of 4. Semiconductor devices 3 of 3; 1 of 3.

This is not independent proof. The words, the people list, the reading lessons and the cut were all built from some of these same papers. A paper never counted for its own authors, but the words did see it. The numbers are therefore optimistic, and they are still modest: the filter is a topic gate. It does not tell a usable paper from an unusable one; reading does.

## What the filter wrongly drops

Random sample of 20 of the 2,796 papers dropped at that time, abstracts read. Two were clearly wrong to drop: full-sheet resonance of copper-clad boards (NIST IR 5053, now priority 1) and noise barriers of porous cylinders (10.1121/1.3531815, now priority 1). Up to three more may be useful: conductivity of copper-beryllium (NBS report 8997), bonded lap joints (NBS IR 76-1053), gas permeation through coated glass (10.1063/5.0213432, now priority 1). So 2 to 5 of 20, too small a sample for a rate.

The main cause: NIST and NBS records carry a title and no abstract, so they score low. The titles of all 525 dropped NIST and NBS reports were then read by hand, which brought back 13 more candidates.

## Coverage

Held = records we already graded, counted by the physics they use (one record can count in several rows): runs now / after chunk 4 / gap. New = candidates of priority 1 and 2 in the search topics named.

| Physics | Held | New, by search topic | Verdict |
|---|---|---|---|
| Drift-diffusion | 1 / 6 / 10 | semiconductor 16 | still thin: few open papers give doping and layers |
| Eddy currents | 0 / 2 / 1 | eddy_currents 15, some in magnetostatics | filled |
| Superconducting lines | 0 / 4 / 1 | part of capacitance_lines 23 | filled |
| Piezoelectric | 5 / 0 / 1 | piezo 28 | filled |
| Acoustics | 3 / 0 / 0 | acoustics 28 | filled; several need viscous loss in narrow gaps |
| Moisture and other species | 0 / 0 / 1 | transport 17 | filled |
| DC currents | 6 / 4 / 6 | dc_currents 7 | thin |
| Magnetostatics | 4 / 4 / 3 | magnetostatics 16 | better; nonlinear iron still thin |
| Thermal stress | 5 / 0 / 1 | thermal_stress 15 | better |
| Closed cavities | not counted apart | microwave_cavity 18 | filled |
| 2D waves, bands | 3 / 0 / 2 | photonics 5 and part of microwave_cavity | a few added |
| Photoelastic and optomechanical | 1 / 0 / 1 | two photoelastic loading papers | thin |
| Open resonances and driven 3D waves | 1 / 0 / 5 | not searched further | gap in the engine first |
| Viscoelastic, plastic, cure | 2 / 0 / 2 | one fan-out panel paper | gap |
| Flow | 1 / 0 / 1 | none | gap in the engine first |
| Heat, elastic, electrostatics, line modes | 26, 19, 21, 57 now | a few | already deep |

Topic in the csv is the search that found the paper, so a few sit under a neighbouring topic.

## Order of extraction

First, papers that run now and whose dimensions and measured values were seen in the full text:

1. dickson1971-alumina-standard: alumina bars, the cleanest resonance reference.
2. spinner1958-comparison-theoretical: torsion of rectangular bars.
3. arreolalucas2016-plane-vibrations: in-plane plate modes, table.
4. unknown1997-relative-permittivity: copper-clad boards as microwave resonators.
5. anele2015-computation-magnetic: field of two coils.
6. 10.1063/1.3258496 and 10.3390/s21010087: lithium niobate thickness mode; layered AlN cantilever.
7. 10.1103/physrevapplied.11.044044: silicon cylinder modes, table.
8. wang2017-longitudinal-near and 10.1121/1.3531815: acoustics.
9. 10.6028/jres.020.027: stress around a rigid disk in rubber.
10. adams1983-prediction-natural and miserentino1972-vibration-aerodynamic: plates and shells.

Then, when chunk 4 is in: 10.48550/arxiv.2609.04326 (rods, the simplest eddy current case), hund1925-radio-frequency, hall1926-resistance-conductors, 10.6028/nbsscipaper.145, karl-team28-levitation, inomata2009-film-thickness, beilvert2024-broadband-modeling, fan2009-moisture-behaviors, 10.1063/5.0213432, amrani2025-numerical-thermal.
Later, with 3D eddy currents: fujiwara1990-results-benchmark, burke1988-benchmark-problem, fontchastagner2018-axial-field.

Papers named by DOI in this list were read from the open copy, which is kept in `references/multiphysics/.look`; `scout.py queue N` files them without a new download.

## Closed papers worth getting

Abstract or full text seen for each, no free copy that may be fetched. In order:

1. https://doi.org/10.1109/84.623116 ZnO cantilever, deflection against voltage
2. https://doi.org/10.1109/4.792620 about 60 spiral inductors with sizes and measured inductance
3. https://doi.org/10.1109/TCAPT.2002.806172 swelling and sorption of four moulding compounds
4. https://doi.org/10.1109/ESIME.2008.4525009 two-stage moisture uptake in moulding compound
5. https://doi.org/10.1007/s10973-021-10941-w moisture uptake and swelling at three temperatures
6. https://doi.org/10.1109/16.259622 self-heating of silicon-on-insulator transistors
7. https://doi.org/10.1109/JMEMS.2015.2512379 AlN cross-section mode resonators
8. https://doi.org/10.1109/MEMSYS.2017.7863565 5 GHz lithium niobate resonators
9. https://doi.org/10.1016/S0924-4247(02)00318-7 thermoelastic damping, beam table
10. https://doi.org/10.1109/TED.2023.3321010 GaN guard rings, breakdown
11. https://doi.org/10.2514/6.2005-2853 duct with acoustic liner, tabulated pressures
12. https://doi.org/10.1109/TPEL.2020.2983248 power module, infrared temperatures
13. https://doi.org/10.1063/1.1660528 lithium niobate and tantalate constants against temperature
14. https://doi.org/10.1063/1.1657244 lithium niobate and tantalate expansion
15. https://doi.org/10.1109/T-ED.1983.21207 silicon mobility against doping

More closed papers are in `next-set.csv` under the status "no copy that may be fetched".

## Limits

- 50 candidates are kept on the title alone, mostly closed papers cited by our usable papers. Their abstract was not available; read it before paying for them.
- 1,519 papers above the cut were rejected on the title alone. A second look at the 165 strongest of them changed 11.
- 537 cited papers on photonics and material data were not judged; those topics are already well covered.
- Dimensions seen means seen in the text. No paper was fully extracted, so some will still fail on a missing input.
- Two moisture papers are publisher's copies on an author's university page that forbid redistribution. They are for local reading only.
- One dissertation link led to a different thesis (steel-brass joint, 1992); the title check caught it and the file is in quarantine.
- TEAM problem 7 is a scan without text; it was checked by eye.
