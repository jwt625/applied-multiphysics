# M6: random draw, package mechanics and thermal

Read 2026-12-26. All 18 papers of block B with these two topics were opened, by one bar; none was skipped or replaced. No engine run was made: checks are formulas or short scripts of ours. Corrected 2026-12-26 after the check in AUDIT.md.

## Result

| | Papers | A | B | C | Rejected |
|---|---|---|---|---|---|
| Package mechanics | 10 | 0 | 1 | 1 | 8 |
| Thermal | 8 | 0 | 0 | 4 | 4 |
| All | 18 | 0 | 1 | 5 | 12 |
| On topic only | 7 | 0 | 0 | 1 | 6 |
| Off topic only | 11 | 0 | 1 | 4 | 6 |

Usable as a check (A or B): 1 of 18 (wendel2019, runnable now, off topic), and 0 of 7 without the off-topic papers.

| Source | Papers | B | C | Rejected |
|---|---|---|---|---|
| HAL (hal.science 4, cnrs.fr 1) | 5 | 0 | 2 | 3 |
| arxiv.org | 4 | 1 | 2 | 1 |
| mdpi-res.com | 4 | 0 | 0 | 4 |
| nist.gov | 2 | 0 | 1 | 1 |
| osti.gov | 2 | 0 | 0 | 2 |
| zenodo.org | 1 | 0 | 0 | 1 |

## All papers

"On topic" is judged by the subject alone: electronic packages, their joints and materials for package mechanics; heat flow in devices, packages or their cooling for thermal. "Formula" says whether a short formula already meets the measured target. Minutes marked ~ are shares of a batch read together.

| Paper | Source | Topic | On topic | Verdict | Readiness | Formula | Main missing input or reason | Min |
|---|---|---|---|---|---|---|---|---|
| maarouf2024-led-solder | cnrs.fr | package mechanics | yes | rejected | gap (creep) | no | no dimensions or heat power; the only measured value is a damage ratio, with fitted fatigue constants | ~0.2 |
| wang2026-low-temperature | mdpi-res.com | package mechanics | yes | rejected | - | circular | crack lengths of the blade test not given; the bond energy comes from the beam formula itself | ~0.2 |
| hwang2026-numerical-heat | mdpi-res.com | thermal | yes | rejected | gap (flow) | - | simulation only; the measured set is borrowed and its geometry not given | ~0.2 |
| durand2016-solder-fatigue | hal.science | thermal | yes | C | now | not tried | clip contact area; then lead frame thickness and heat sink | 2.6 |
| pollard1942-relief-residual | nist.gov | package mechanics | no (steel tie rods) | rejected | gap (creep) | circular | the stress is derived from the measured deflection by a beam formula; no independent load | ~0.2 |
| treado1980-thermal-resistance | nist.gov | thermal | no (building roof) | C | now | yes for the mean (+3.4 %), no for the transient | inside air and surface temperature records; real insulation conductivity | 1.9 |
| xu2026-reliability-optimization | mdpi-res.com | package mechanics | yes | rejected | - | - | no module dimensions; stresses and modes are simulated, tests give failure counts; solder alloy contradictory | 0.4 |
| czernohorsky2007-evaluation-impact | hal.science | package mechanics | yes | rejected | - | - | power, dimensions and conductivities not given; film coefficient fitted to the same data | 0.4 |
| chen2019-how-skin | mdpi-res.com | thermal | no (skin contact) | rejected | - | no | skin thickness not given, sample metal contradictory, sensor side not stated | 0.6 |
| nasser2026-sequential-bayesian | hal.science | thermal | no (building wall) | C | now | no (one-dimensional wall is off by a factor of 2) | radius of the heated disc | ~0.9 |
| paradkar2025-efficient-flip | arxiv.org | package mechanics | no (superconducting circuits) | C | gap (3D superconducting films) | no (+32 and +81 %) | current that reaches the coil: 60 dB of attenuators in its line, no division ratio or correction given; the authors' own simulation is 46 and 73 % above the measured inductance | ~3 |
| zhang2024-fluid-wetting | arxiv.org | thermal | no (fluid wetting) | C | gap (two-phase flow) | no (-16 to -25 %) | contact angle per run | ~0.4 |
| alonzo2026-long-term | hal.science | package mechanics | yes | rejected | gap (viscoelasticity) | no | die, die attach and lead frame thicknesses; the aged shrinkage is fitted to the same warpage | ~0.4 |
| gamesu2026-bead-resolved | zenodo.org | package mechanics | no (3D printing) | rejected | - | - | data files only, no paper; displacement and stress are simulated, only the printed shape is measured | ~0.4 |
| ren2022-smart-material | osti.gov | package mechanics | no (micro-actuator) | rejected | - | circular | residual stresses not measured, chosen to give the measured gap | ~0.4 |
| chen2022-comparative-current | osti.gov | thermal | no (inverter circuit) | rejected | - | - | no thermal target; inductances are simulated, circuit board layout not dimensioned | ~0.4 |
| wendel2019-microwave-probing | arxiv.org | package mechanics | no (dielectric test) | B | now | yes (-6 %, limit 10 %) | none that blocks; crystal cut inferred, meander traced from the photograph | ~0.4 |
| barnyakov2017-response-microchannel | arxiv.org | thermal | no (particle detector) | rejected | - | - | no heat or mechanics; detection efficiency with fitted parameters | ~0.4 |

Working time 13:45:35 to 14:00:28 PST, 15 minutes with checks and records: 0.8 per paper.

## Records
- durand2016-clip-mosfet-zth: thermal impedance, 0.15 to 3.0 K/W from 1 ms to 1 s.
- treado1980-roof-heat-flow: mean resistance 0.89 m2 K/W, heat flow over four days.
- nasser2026-heated-earth-wall: outer surface +3.6 K after 24 h. Best candidate to rise to B: one number is missing and its likely source is named.
- zhang2024-water-front-t-channel: penetration depth 1.752 to 1.956 mm.
- wendel2019-niobium-line-on-rutile (B): fundamental at 0.747 GHz, 0.754 corrected. Weak test of anisotropy, see its risks.
- paradkar2025-flip-chip-input-coil: mutual inductance 116 and 67 pH, scale of the current not documented.

## Most common missing inputs
- Dimensions of the inner parts, 9 papers: maarouf, durand, xu, czernohorsky, chen2019, nasser, alonzo, chen2022, hwang (borrowed test).
- Scale of the measured quantity, 1 paper: paradkar.
- The graded quantity is only simulated, 5 papers: maarouf, hwang, xu, gamesu, chen2022.
- The input was fitted to, or derived from, the target, 5 papers: wang, pollard, czernohorsky, alonzo, ren.
- Heat power not given, 2 papers: maarouf, czernohorsky.

## Closest calls
- alonzo2026: warpage of a 6 x 6 x 0.85 mm package is measured (fresh 9.1 +/- 1.2 um across, 6.9 +/- 2.6 um diagonal; aged 23.5 and 52.0 um) with a material table. Our layered-plate estimate runs from about -10 to +13 um for lead frames of 0.1 to 0.2 mm, dies of 0.1 to 0.3 mm and two readings of the 0.2 % shrinkage: even the sign is open. The table also gives the aged compound a higher expansion (12 against 8 ppm/K), the text a lower one.
- zhang2024: stays C; the check proposed a weak B. Of each depth 1 mm is the width of the main channel, an input. The predicted rest, 0.75 to 0.96 mm, moves by about a third for the stated +/- 5 degrees of contact angle, and a constant depth would pass a 20 % limit. The angle in each run would settle it; it may be in the linked data set.

## Not checked
- Supplements, videos, linked data sets and cited papers: none is held and there was no network.
- Published versions against the preprints and repository copies read here.
- gamesu2026: the paper itself is not in the folder; the verdict rests on the nine data files, whose long tables were only sampled.
- Reference lists and lists of symbols were skimmed, not read.
- wendel2019: whether the photographed chip is the measured one, and the crystal cut; both are inferred.
- Literature permittivities of rutile, and handbook values quoted by the papers, at their sources.
- On topic or not, and all verdicts, are one reader's judgement; a second reader checked all 18 (AUDIT.md).
- Whether the engine reproduces any target: nothing was run.
