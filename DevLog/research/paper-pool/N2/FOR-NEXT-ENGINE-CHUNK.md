# Which cached papers wait for which engine ability

2026-12-26. "Pool" counts are records marked as an engine gap (82 of 270). "Cached" counts are papers in `references/multiphysics` without a record; most were judged from title and abstract, so sizes and measured values still need the first check. Before that check, expect about one paper in three to survive (16 of 48 did in this set).

| Missing ability | Pool | Cached | Planned in chunk 4 (DevLog-068)? |
|---|---|---|---|
| Carriers in semiconductors (transport, light absorption, avalanche) | 28 | 1 | transport yes; absorption, avalanche and fast response not listed |
| Eddy currents, AC resistance | 0 | 15 | yes in 2D; 3D benchmark plates no |
| Moisture uptake and swelling stress | 1 | 11 | no |
| Driven 3D electromagnetics | 11 | 2 | no |
| Viscoelastic, plastic, creep, cure | 10 | 0 | no |
| Driven acoustics (axisymmetric, 3D), periodic cell, wall friction | 4 (+1 for the peak height of moleron2015) | 4 | axisymmetric only, as a stretch goal |
| 3D magnetostatics | 4 | 3 | no |
| Modes under built-in stress, large deflection | 3 | 3 | no |
| Orthotropic elasticity | 1 | 3 | no |
| Flow | 4 | 0 | no |
| Other solid shapes (revolved, twisted), vibration orders above 0 | 2 | 3 | no |
| Stress to refractive index (photoelastic) | 4 | 0 | no |
| Superconductors with kinetic inductance | 0 (2 more under 3D magnetostatics) | 4 | thin films in 2D |

Some records need more than one ability and are counted once. 9 pool records with other gaps are left out, and the axisymmetric cavity with two permittivities (oxborrow2006).

## Moisture: the three papers

All three give measurements on moulding compound. A constant diffusion coefficient runs today through the heat solver with other units (as noted for yang2025); swelling does not.

| Paper | Offers | Needs | Test that is not circular |
|---|---|---|---|
| shirangi2008 | weight gain of discs (50 mm radius, 2 mm thick) at 85 C and 85 % humidity, no clear saturation; drying at 110, 160 and 220 C; package weight | two-stage uptake, coefficient against temperature | drying of the package with coefficients from the discs |
| he2021 | uptake and length change of a 0.395 mm film at several temperatures and humidities | uptake plus swelling strain; two-stage at 80 C | length against time, with the coefficient taken from the weight test |
| ardebili2003 | swelling coefficient of four compounds, 0.3 to 0.6 (% length per % mass) at 85 C; bars 2 x 7 x 13 mm | swelling strain coupled to stress | none found; material data |

Cached with them, by abstract: fan2009 (two papers), placette2012, leger2010, ibrahim2018, grangeat2025, vandier2022, peron2020 (also orthotropic). ardebili2003, shirangi2008 and he2021 were searched for sizes and conditions, not read in full; the package drawing of shirangi2008 has not been checked for dimensions.

## Proposal, in order

1. Swelling strain from a moisture field, plus a concentration that is continuous after division by solubility. Small: it follows the path from temperature to thermal strain. It opens up to 11 cached papers and suits packaging. Two-stage uptake comes second.
2. Driven acoustics in axisymmetric and 3D, with zero-reflection ends and a periodic phase. davis1954 alone holds many mufflers; wang2017, richoux2014 and wall friction in moleron2015 follow.
3. Orthotropic elasticity (laminates, wafers along a given direction, circuit boards). The full stiffness tensor is used today only together with a piezoelectric material, which also limits coffy2021.
4. Built-in stress in eigenfrequency studies: messaoud2019, krause2012, phinney2009 and three cached papers.
5. Linear viscoelasticity: sun2016, chuang2022, saito2024. More work, and the material data are often missing.

3D driven electromagnetics opens the most pool records after semiconductors (11), but is by far the largest job.

## Names behind the counts (cached, no record)

- Eddy currents: burke1988, fontchastagner2018, fujiwara1990, karl-team28, pereira2015, unknown2013, hall1926, belkacem2024, breit1922, cohen1907, hickman1922, kahn1984, miller1915, platten2026, snow1926.
- Acoustics: simon2018, lee2008 (also stretched membranes), guild2014, timankova2025 (stopped: layout only in a photograph).
- 3D magnetostatics: alkurdi2025, zivanov1997, kraemer2010 (also AC).
- Built-in stress or large deflection: vosteen1957 (rejected), leclaire2016, gigliotti2008.
- Orthotropic: lesar1992, gigliotti2008, peron2020 (the last two are counted above as well).
- Revolved shells: dixon1970, naumann1971 (two papers).
- Superconductors: beilvert2024, hahnle2020, inomata2009, santavicca2021.
- Driven 3D electromagnetics: allen2016, boudarham2013. Semiconductors: amrani2025.
