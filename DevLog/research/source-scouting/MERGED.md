# Merged source list for the multiphysics atlas

Date: 2026-12-26. For approval before any bulk download. Inputs: S1 to S6 and their seed files, DevLog-079, DevLog-081, photonics-atlas DevLog-006 and -037. All seeds: `MERGED-seeds.csv` (178 rows in, 177 out). Numbers marked (P) are proposals, (E) estimates; the rest is counted.

## 1. Recommendation

1. Collect by seed and narrow query, not by whole journal: no sampled venue is dense in usable papers.
2. Start with open copies: theses and author copies, arXiv, NIST, NASA and OSTI reports, and MDPI with a tight query.
3. Run a pilot of 100 papers (P): 60 seeds and 40 papers nobody has opened yet. The 40 decide, because the seeds were hand-picked.
4. If the pilot passes, go to 300 in total (P), about half on package mechanics, thermal and electrical and a fifth on material data.
5. Leave flow and eddy-current papers as metadata until the engine can run them, and have about 30 paywalled papers fetched by hand.

## 2. Ranked sources

- **Abstract yield** = looks usable from title and abstract. **Full-text yield** = inputs found after opening. The scouts used different samples and strictness, so compare rows only roughly.
- S1 counts written a+b mean single-phase plus two-phase; two-phase needs a boiling model the engine lacks.
- "Biased" = drawn from links or queries around chosen papers; an upper estimate.
- Pilot and 300 columns are proposals; 300 includes the pilot.

| # | Source | Topics | How to harvest | Abstract yield | Full-text yield | Access, licence | Pilot | First 300 |
|---|---|---|---|---|---|---|---|---|
| 1 | Theses and author or repository copies | all, best for package mechanics and thermal | by research group and seed; no common API | MIT 7/36, EPFL 7/23, Nottingham 3/12, Purdue 4/12 (S6) | S1: 6/8 of the theses and author copies; about 11/16 with preprints (chosen, biased) | open to read; reuse terms vary | 23 | 55 |
| 2 | arXiv | superconducting lines, films, die stacks, piezo, acoustics | narrow query per topic | S3 10/20; S4 32/150; S6 about 13/84; S1 8/22 cooling (3 of them two-phase), about 14/24 films (by title) | S3 7/10 of papers already judged usable; THERMINIC papers on arXiv 1/7 (S1) | open; mostly cite-only licence | 18 | 45 |
| 3 | MDPI: Materials, Micromachines, Polymers, Sensors, Energies | warpage, adhesion, heat sinks, polymers | tight title query, then read the text | S2 15/84 tight, 10/130 broad; S1 22/90 (10 of them two-phase); S3 4/20 | S1 1/6 from the sample, 3/9 found by search; S3 0/2 | open, CC BY | 13 | 35 |
| 4 | OSTI (Sandia, NREL, ORNL) | underfill, interface materials, actuators, seals | quoted phrase in title | S3 0/20; S6 0-1/20, 2/15, about 3/20 | S1 0/6 as device cases; S5 3/3 with numbers (chosen) | open; not public domain by default | 9 | 18 |
| 5 | NIST and NBS reports, NIST data repository | resonance, inductance, MEMS, cure stress | targeted title search | not sampled | chosen papers only (S4, S6) | open; Standard Reference Data is copyrighted | 8 | 15 |
| 6 | NASA NTRS, NACA | thermal stress, vibration, planar lines, contacts | 3 to 4 search terms; best before 1995 | not sampled | chosen papers only (S6) | open; rights flag per record | 6 | 12 |
| 7 | Package venues: IEEE TCPMT, TDMR, ITherm, SEMI-THERM, J. Electronic Packaging | warpage, vias, solder, thermal tests | seeds and author copies; manual list | TCPMT 14/21 (S2, biased), 3/26 (S1), 4/20 (S3), 4/20 (S5, materials); ITherm 8+8 two-phase/30; SEMI-THERM 10+3/30; JEP 4+6/30 | none sampled | subscription | 0 | 25 |
| 8 | IEEE device journals: TED, EDL, TASC, TMTT | diodes, contacts, self-heating, lines, inductance | query plus repository copy | TED 7/20; TASC 5/20; TMTT 5/20 (deposited papers only) | TED 3/7; TASC 3/4; TMTT 3/3, of papers judged usable | subscription, many copies | 0 (copies are in rows 1, 2) | 20 |
| 9 | AIP: JAP, APL | crystals and films, via stress, electromigration | material plus property, no lower year limit | JAP 4/20 (S3), about 5/8 (S2, biased); in scope for materials 4/20 JAP, 1/20 APL (S5) | JAP 3/3 of papers judged usable | hybrid; manual | 0 | 15 |
| 10 | Optica: Optical Materials Express and seeds | index, dn/dT, films | enumerate; 239 papers a year | in scope 6/20 (S5) | none sampled | open | 3 | 12 |
| 11 | MEMS and ultrasonics: JMEMS, MEMS conferences, TUFFC, Microsystems and Nanoengineering | actuators, AlN, LiNbO3 resonators | seeds and author copies | TUFFC 8/25; Microsystems 9/25; JMEMS 8/12 and conferences 11/21 (biased) | none sampled | mostly closed; Microsystems open | 0 | 10 |
| 12 | Elsevier open papers: thermal and materials journals | interface tests, adhesion, films | seeds and review lists only | ATE 3+1/30, IJHMT 4+1/30 (by title); Materials and Design 4/36 | none sampled | per paper | 4 | 8 |
| 13 | Data deposits: Data in Brief, 4TU, Zenodo | fracture, creep, buckling | query; measured columns only | Data in Brief 7/69; Zenodo about 6/60 | none sampled | mostly CC BY; some hold COMSOL files, not to be used | 3 | 8 |
| 14 | Papers already held in photonics-atlas | lasers, amplifiers, detectors | read the local text; no download | not judged | 0 usable laser or amplifier cases so far (DevLog-079) | cite by DOI | 6 | 8 |
| 15 | Springer: J. Electronic Materials, Experimental Mechanics; Scientific Reports | solder creep, modal, laminates | seeds, tight query | Scientific Reports 5/22 (S2), 8/25 (S4); JEM in scope 5/20 (S5, titles) | none sampled | open or hybrid | 3 | 6 |
| 16 | IMAPSource | test chips, wafer bow, wire fusing | title search | not sampled | chosen papers only | open to read | 3 | 5 |
| 17 | TEAM problems | eddy currents, magnet forces | fixed list | none needed | inputs and measurements in 7, 15, 21, 28 (S3: 4 of 7 opened); 23 and 33b also measured (S4) | open; no licence stated | 1 | 3 |
| | **Total** | | | | | | **100** | **300** |

Kept for later: ERCOFTAC, the FDA nozzle and NIST fire data (need flow); J. Acoust. Soc. Am. (10/25) and driven 3D acoustics benchmarks; J. Electrochem. Soc. (5/8, biased; needs electrode kinetics). Look-up only: refractiveindex.info (CC0), vendor data sheets (terms unchecked). Do not harvest: ECTC as a feed (2 thermal and 3 mechanics cases survived from 300 packaging papers), IEEE Access, IRPS, general preprint servers.

## 3. Budget per topic (proposals)

| Topic | Seeds: all / open or copy | Pilot | First 300 | Reasoning |
|---|---|---|---|---|
| Package mechanics | 21 / 21 | 22 | 60 | Only 3 usable in the pool. Elastic warpage and via stress run now; relaxation, copper plasticity and solder creep do not |
| Package thermal, with cooling at an imposed film coefficient | 34 / 22, of which 18 are flow | 15 | 45 | Only 2 usable in the pool. Conduction and transients run now; flow and contact resistance do not |
| Lines, inductors, package electrical | 17 / 15 | 16 | 40 | 6 usable in the pool. Quasi-static line parameters run now; superconducting lines are planned |
| Material data | 36 / 20 | 19 | 60 | Blocks pool records already accepted (for example LiTaO3). Judged as data, not as cases |
| Semiconductor and electro-thermal devices | 15 / 14 | 8 | 30 | Heating runs now; carrier transport is the next planned step and unlocks doping-based cases |
| Lasers, amplifiers, detectors | 0 / 0 | 6 | 20 | No scout covered lasers or amplifiers, and no complete detector case was found. Read held papers before searching |
| MEMS and piezo | 15 / 10 | 5 | 20 | Piezo runs now (6 of 6 seeds at least in part); pull-in does not |
| General mechanics and resonance | 14 / 14 | 5 | 10 | Cheap, clean tests; little new physics |
| Moisture, cure, electrochemistry | 8 / 3 | 0 | 10 | The 3 moisture seeds run now but all are closed: manual list |
| Acoustics, magnetics | 17 / 13 | 4 | 5 | Most need driven 3D acoustics or eddy currents |
| **Total** | 177 / 132 | 100 | 300 | |

Expected result (E): 240 non-material papers at 15 to 45 % gives about 35 to 110 usable cases. The range comes from our own pool: papers read to grade A or B after checking were 11 of about 72 in packaging (K1 to K3) and 61 of about 137 in photonics (P1 to P5). Those papers were already shortlisted.

## 4. Pilot

| Block | Papers | Content |
|---|---|---|
| A: seeds | 60 (49 case papers, 11 material) | Marked `pilot = yes` in the CSV. All have an open copy; 50 were already opened by a scout, so this block tests extraction more than yield |
| B: unseen | 40 (32 case papers, 8 material) | Package mechanics 10, thermal 8, electrical 8, lasers and detectors 6, materials 8. Drawn at random after the prefilter from rows 1 to 6, 10, 13 and 14 |

Test: open every paper, grade it with the paper-pool rules, then have a second agent check each A or B. Report blocks A and B apart, by source and topic. Material papers count separately: usable if value, material form, method and locator are all stated.

| Result on the 32 unseen case papers (P) | Action |
|---|---|
| 11 or more reach A or B (a third) | go on to 300 |
| 6 to 10 | go on only with the sources and topics that delivered |
| 5 or fewer (16 %, about the old packaging rate) | stop; use seeds and citation lists only |

With 32 papers the uncertainty is wide: 11 of 32 means roughly 19 to 53 % (95 % binomial interval). Also stop, or drop the part concerned, if:
- a source or topic gives 0 usable in 8 opened papers;
- a host answers 403, 429 or a challenge page (stop that host, no retry the same day);
- more than half of the A or B grades fall in the second check;
- free space on the Mac falls below 10 GiB (P).

## 5. Storage and rate

**Size.** Measured in photonics-atlas on 2026-12-26: PDF mean 2.9 MB, median 1.6 MB, largest 52 MB (4,025 files); text mean 0.04 MB. With page images and figures, 2,043 papers took 24.8 GB, so about 12 MB per paper.

| Set | PDF and text only | With page images and figures |
|---|---|---|
| Pilot, 100 | 0.3 GB (E) | 1.2 GB (E) |
| First 300 | 0.9 GB (E) | 3.6 GB (E) |

- Allow twice this (P): theses and scanned reports are longer than journal papers.
- The 16 GB in DevLog-081 for about 4,000 papers is after most figures were moved away, so it understates the need.
- PDFs, page images and figures stay local under `references/multiphysics/` (git-ignored) (owner, 2026-12-26). Stop below 10 GiB.

**Rate.** One owner per host.

| Host | Limit |
|---|---|
| Crossref | 1 s or more apart, one job at a time. It returned 429 to four of six scouts, after 1 to 53 requests; two others made 139 and about 30 without one |
| OpenAlex | single-record lookups only; list calls share a small daily budget with the photonics jobs |
| arXiv | 5 s or more apart, one owner |
| NTRS, NIST, TEAM, Zenodo, DataCite, MDPI | no limit met; use 5 s or more (P) |
| OSTI | 10 s or more (P); one scout got a 403 after about ten files, another none |
| engrXiv | 60 s, as the site asks |
| Optica | headed browser, 60 to 120 s apart, at most 20 per session (photonics-atlas rule) |
| IEEE Xplore | not in the pilot |

**Leave alone (refused automated access).** By the scouts: IOPscience, Acta Acustica, ChemRxiv, MatWeb, Materials Project, OECD-NEA, eScholarship, Semantic Scholar (429). By photonics-atlas: Wiley, AIP, De Gruyter, ACS, PubMed Central (captcha). Use an author copy or the manual list. Failed without a clear refusal: Southampton, CORE and Purdue downloads, the IBM report server, Caltech theses. nature.com refused plain requests but worked in a headed browser. No shadow libraries.

## 6. Paywalled papers for manual download

Ranked by what they unblock now. None has been read in full, so their inputs are unproven unless noted.

| # | Paper | Why | Link |
|---|---|---|---|
| 1 | LiTaO3 and LiNbO3 constants (1971) | blocks an accepted LiTaO3 modulator record | https://doi.org/10.1063/1.1660528 |
| 2 | Material data for a 102 mm four-die package (2025) | companion paper; would likely lift a reserve warpage paper to usable | https://doi.org/10.1109/TCPMT.2025.3602869 |
| 3 | Anand constants for SAC solder (2012) | solder creep data | https://doi.org/10.1109/itherm.2012.6231522 |
| 4 | Dielectric properties of packaging materials (2022) | package line loss | https://doi.org/10.1109/tcpmt.2022.3196275 |
| 5 | Silicon mobility against doping (1983) | needed by the carrier-transport solver | https://doi.org/10.1109/t-ed.1983.21207 |
| 6 | Moisture uptake and swelling of a molding compound (2021) | runs now in part | https://doi.org/10.1007/s10973-021-10941-w |
| 7 | Dual-stage moisture diffusion and swelling (2008) | runs now in part | https://doi.org/10.1109/ESIME.2008.4525009 |
| 8 | Hygroscopic swelling of molding compounds (2003) | runs now in part | https://doi.org/10.1109/TCAPT.2002.806172 |
| 9 | Inter-tier thermal resistance of 3D stacks (2017) | hybrid-bond interface test | https://doi.org/10.1115/1.4035597 |
| 10 | Power-module thermal transients (2020) | layered transient case | https://doi.org/10.1109/tpel.2020.2983248 |
| 11 | Self-heating in SOI transistors (1994) | conduction against oxide thickness | https://doi.org/10.1109/16.259622 |
| 12 | Piezoelectric cantilever microactuators (1997) | runs now | https://doi.org/10.1109/84.623116 |
| 13 | AlN Lame-mode resonators (2016) | runs now | https://doi.org/10.1109/JMEMS.2015.2512379 |
| 14 | LiNbO3 5 GHz resonators (2017) | runs now in part | https://doi.org/10.1109/MEMSYS.2017.7863565 |
| 15 | MOS-capacitor silicon modulator (2004) | silicon modulator reference | https://doi.org/10.1038/nature02310 |
| 16 | Thermal expansion of LiTaO3 and LiNbO3 (1969) | material data | https://doi.org/10.1063/1.1657244 |
| 17 | Glass permittivity and loss to 115 GHz (2023) | glass substrates | https://doi.org/10.1109/tim.2023.3256463 |
| 18 | Freestanding plated copper films (2006) | copper yield, the main unknown in via stress | https://doi.org/10.1557/jmr.2006.0195 |
| 19 | Resistivity of narrow copper wires (2004) | conductor data | https://doi.org/10.1063/1.1834982 |
| 20 | Germanium-on-silicon absorption (2008) | detectors | https://doi.org/10.1063/1.2987999 |
| 21 | Suspended platinum nanofilm (2005) | heater metal | https://doi.org/10.1063/1.1921350 |
| 22 | Optical constants of 11 metals (1998) | heater metals | https://doi.org/10.1364/ao.37.005271 |
| 23 | 4H and 6H SiC piezoelectric and elastic constants (1989) | settles a 9 % conflict | https://doi.org/10.1063/1.344477 |
| 24 | 4H and 6H SiC elastic constants (1997) | other side of that conflict | https://doi.org/10.1063/1.366100 |
| 25 | Rotating-cylinder Hull cell (1992) | primary current distribution runs now | https://doi.org/10.1007/BF01297417 |
| 26 | Electromigration path in copper lines (1999) | needs new physics | https://doi.org/10.1063/1.123974 |
| 27 | Electromigration in thin aluminium (1976) | needs new physics | https://doi.org/10.1063/1.322842 |
| 28 | MEMS pull-in test chip (1997) | needs a moving-gap force | https://doi.org/10.1109/84.585788 |
| 29 | Stacked dies in air and water (2017) | package thermal; judged from the title only | https://doi.org/10.1016/j.microrel.2017.02.016 |
| 30 | Ge/SiGe quantum wells (2005) | quantum-well electroabsorption reference | https://doi.org/10.1038/nature04204 |

Rows 2, 15 and 30 were added later, not by the scouts. Row 7 has an open companion paper, row 17 an open sister paper that shows results as figures only.

## 7. Questions for the owner

1. Do you approve the 100-paper pilot with open copies only? Recommendation: yes; stop and report before going to 300.
2. Will you download the paywalled list? Recommendation: rows 1 to 15 now, the rest after the pilot.
3. Should lasers, amplifiers and detectors get their own scout? Recommendation: yes, after the 6 held papers are read; no scout covered lasers or amplifiers.
4. Should a flow solver follow carrier transport and eddy currents? Recommendation: decide after the pilot. 18 of 177 seeds are flow or convection, several of them classic benchmarks, but DevLog-068 leaves flow out.
5. May records be published from papers whose notice reserves text and data mining, or that state no licence? Recommendation: hold them until the rights list in DevLog-079 is done; publish only citation and extracted numbers.

## 8. Limits of this merge

- **Conflicts between scouts.** TCPMT is first-rank for S2 and rejected by S1; it is used here by seed only. MDPI is first for S2, but S1 and S3 found few complete texts. OSTI is priority 1 for S5 and S6, while S3 got 0 of 20 from broad queries. S3 read TEAM problem 7 from the page image; S4 called it unreadable. S3 lists TEAM 28 as complete; S4 doubts its time unit. S1 calls theses the best source; S6 opened none.
- **Readiness.** Only S4 and S6 judged what the engine can run. For S1 to S3 the CSV column `readiness_merge` is an estimate made here from the seed notes, DevLog-068 and the engine folders; nothing was run.
- **DOIs** were not checked here. The scouts left 100 for a Crossref rerun (S1 17, S2 29, S3 27, S4 27).
- **Overlap.** Two seeds are already in photonics-atlas (marked in the CSV) and are not in the pilot. The match was by exact DOI, so arXiv or title variants may remain.
- S1 to S4 sampled 2016 to 2026 only; S5 found that such a window misses 19 of its 30 seeds.
