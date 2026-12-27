# DevLog-081: multiphysics atlas, literature sources and ingestion plan

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | source scouting started; no papers downloaded |
| Lane | coordinator; scouts S1-S6 |
| Owns | this file, `DevLog/research/source-scouting/**`; later `atlas/**`, `references/**` |
| Request | Wentao, 2026-12-26: to fix the missing balance, scout which journals and preprints to cache and ingest, and plan the work as was done for photonics-atlas; build a multiphysics atlas as needed under this project |

F = fact, E = estimate, D = decision taken as a default, O = open.

## 1. Why

- F: the pool (DevLog-079) has 83 distinct usable candidates before checks, mostly photonics. Package thermal gave 2 of 300 papers and package mechanics 5.
- F: the thermal check re-judged 26 rejected papers and accepted none, so the atlas is exhausted on that topic, not under-read.
- F: 202 of the 300 packaging papers are from ECTC. Its papers often withhold stacks, polymer data or units. More of the same source would not fix the balance.
- D1: rank sources by disclosure (measured result plus stated inputs), not by topic fit or prestige.

## 2. Topic gaps to fill

| Topic | Missing now |
|---|---|
| Heat | transient thermal impedance, interface-material tests with a stated stack, lid against no lid, absolute stacked-memory temperatures, contact and boundary resistance, conduction in films |
| Flow | microchannels, jet impingement, pin fins, natural convection, two-phase cooling |
| Mechanics | warpage with full stack data, fracture and adhesion with raw data, glass cracking, modal and drop response, solder creep and fatigue, viscoelastic relaxation, copper plasticity |
| Electrical | through-via and interposer lines with roughness data, power delivery, inductors, electromigration, eddy currents |
| Semiconductor | diodes, detectors and modulators with stated doping; power devices with self-heating |
| Coupled | piezo and MEMS with pull-in, thermoelastic damping, thermoelectric, moisture swelling, cure, electroplating, magneto-mechanics, acoustics, induction heating |
| Optics | polymer guides, slow light, stress birefringence, fibre edge couplers |
| Materials | the Tier 1 list in DevLog-080 |

## 3. Scouting lanes

| Lane | Scope | State |
|---|---|---|
| S1 | heat transfer and flow, electronics cooling | done |
| S2 | solid mechanics, fracture, reliability, polymers, solder | done |
| S3 | RF, power and signal integrity, electromigration, semiconductor devices | done |
| S4 | MEMS, piezo, acoustics, magnetics, electrochemistry, moisture and cure | done |
| S5 | material property sources for DevLog-080: evaluated data, thin-film measurements | done |
| S6 | preprints, theses, laboratory reports, benchmark and data collections, all topics | done |

At most 10 agents run at once; a lane starts when a scout or checker of DevLog-079 finishes. Brief: `DevLog/research/source-scouting/BRIEF.md`.

## 4. Pipeline (from photonics-atlas DevLog-006, with changes)

| Step | Work | Change against photonics-atlas |
|---|---|---|
| L0 | source scouting (this step) | new: yield is measured on a sample before a venue is harvested |
| L1 | enumerate chosen venue-years and seeds, metadata only | Crossref first; OpenAlex list pages share one small daily budget with the photonics jobs |
| L2 | merge, remove duplicates and papers held by the three atlases, keyword prefilter by topic | same |
| L3 | score title and abstract 0-10 | rubric rewards a measured target and stated inputs; no credit for record performance |
| L4 | curate per topic, select by rule with a floor per topic | floors come from the gap table, so well-covered topics cannot fill the list |
| L5 | fresh-context check of the selection | same |
| Stop | inspection point: selection, download plan and manual list to Wentao | same as D129 there |
| L6 | retrieve: arXiv and open publishers first, then sign-in sources, then a manual list | one owner per host; never at the same time as the photonics daily run |
| L7 | extract text and figures; pilot of 10 papers per topic | disclosure is judged on the full text; a venue whose pilot fails is dropped before the rest is fetched |
| L8 | record: experiment records, material observations (DevLog-080) and rejects with the missing input | one paper feeds both the cases and the materials data |
| L9 | recurring run with its own runbook | only after L8 works by hand |

## 5. Shape of the atlas

- D2: it lives in this repo. Three linked tables: **papers**, **experiments** (geometry, conditions, measured targets, missing inputs; the pool record is the first version) and **material observations**. A finished experiment links to its simulation and eval case.
- D3: PDFs, text and figures stay local and are git-ignored; the NAS is not used (Wentao, 2026-12-26); citations and extracted numbers are public.
- D4: papers already held by a sibling atlas are referenced by DOI, not copied.
- F: 19 GiB free on the system disk on 2026-12-26; the photonics references take 16 GB for about 4,000 papers. The earlier default, new PDFs on the NAS, was withdrawn on 2026-12-26: they stay local, page images are made only where a page must be looked at, and downloads stop below 10 GiB free.
- O: the photonics-atlas scripts can be reused, but that repo is private for now. Default: write what this repo needs here and do not copy its files into this public repo.

## 6. Size

- E: no paper budget is set yet. Once S1-S6 give yields, budget per topic = (examples wanted) / (measured yield), so the number follows from evidence.
- F: Wentao, 2026-12-26: the number of examples has no hard cap; 300 or 1,000 is fine if the candidates are good.
- D5: grow in steps (about 100, 300, 1,000 reproduced examples). At each step: check the balance (no topic group above about a third), the share of examples that reproduce, and the time per example, before raising the target.
- D6: from 300 on, hand-written work per example is the limit, not papers. Before that step the record must be able to generate a draft simulation and eval case, comparison plots must be automatic, and runs must be batched within the 2 GB rule.

## 7. TODO

- [ ] L0: lanes S1-S6
- [ ] Merge into one ranked venue list; check a sample of DOIs
- [ ] Per-topic budget; schema for experiments and papers
- [ ] L1-L5, then the inspection point
- [ ] L6-L9

## 8. Progress log

- 2026-12-26 11:44 PST: Plan and brief written; S1 launched.
- 2026-12-26 11:44 PST: S2 launched.
- 2026-12-26 11:46 PST: S3 launched.
- 2026-12-26 11:47 PST: Size section updated: no hard cap (s.6).
- 2026-12-26 11:53 PST: S5 launched ahead of S4: checks of the pool show missing materials.
- 2026-12-26 11:57 PST: S4 launched.
- 2026-12-26 12:00 PST: S6 launched; all six source lanes are out.
- 2026-12-26 12:10 PST: S1 done (S1.md, 28 seeds): 26 venues sampled. Ranked first: theses and author copies (6 of 8 opened state geometry and conditions; not a sample), arXiv with THERMINIC 2006-2007, Journal of Electronic Packaging, ITherm, SEMI-THERM. Abstracts overstate yield: of 6 sampled MDPI papers that looked usable, all have measurements but only 1 has gaps small enough to bound, so the pilot must open full texts before any budget is set. Crossref returned 429 at request 53; 17 seed DOIs are matched by title in OpenAlex only and need a Crossref rerun.
- 2026-12-26 12:10 PST: P2, P3, P4 corrections started (DevLog-079).
- 2026-12-26 12:11 PST: S3 done (S3.md, 16 ranked sources, 30 seeds): 98 of 478 sampled abstracts looked usable (21 %); of 47 of those opened in full, 29 state the main inputs. Harvest by narrow query and seed, not whole venues. Ranked first: TEAM benchmark problems (7 sheets opened, 4 confirmed with inputs and measurements), arXiv by narrow query, IEEE Trans. Electron Devices, IEEE Trans. Applied Superconductivity, IEEE Trans. Microwave Theory Tech. Journal samples come mostly from author-deposited copies. No complete case for power delivery, vias, roughness at 110 GHz, photodetectors or MOS capacitors. OSTI returned 403 partway. Crossref: 27 seed DOIs need the batch rerun (17 more from S1).
- 2026-12-26 12:11 PST: K1 and K2 corrections started (DevLog-079).
- 2026-12-26 12:13 PST: S5 done (S5.md, 30 seeds, all DOIs resolved on Crossref with matching titles; 21 not yet read in full text). Harvesting journals by volume does not work for material data: 0-6 in-scope papers per 20 after a topic query, in 26 journals. Search by material and property, with no lower year limit: a 2016-2026 window would miss 19 of the 30 seeds. Vendor data-sheet reuse terms unchecked.
- 2026-12-26 12:21 PST: S4 done (S4.md, 30 seeds): 14 runnable now at least in part (piezo 6 of 6, moisture 3 of 3, acoustics 2 of 5, MEMS 1 of 6, magnetics 1 of 5, electrochemistry 1 of 4, cure 0 of 1), 15 gaps, 1 by untested workaround. Ranked first: TEAM benchmarks (licence not stated; TEAM 28 time unit looks wrong), NIST J. Research and NASA NTRS archives, JMEMS with the MEMS conferences, IEEE TUFFC, J. Electrochem. Soc. (batteries). Largest unlocks: eddy currents (3 seeds), moving-gap electrostatic force (3), electrode kinetics (2). Only 13 seeds had any full text seen. No DOI verified on Crossref (429 on the first request); 27 matched by title in OpenAlex. Crossref rerun list: S1 17, S3 27, S4 27.
- 2026-12-26 12:21 PST: Code search: no eddy-current formulation in packages/physics/src or packages/spec/src, so TEAM 7, 15 and 21 are engine gaps, not first-batch cases.
- 2026-12-26 12:23 PST: S2 done (S2.md, 15 sources, 30 seeds, 20 opened as full text or data notes). Ranked first: MDPI Materials, Micromachines, Polymers (15 of 84 usable with a tight query, 10 of 130 with a broad one), theses and author copies, NIST Public Data Repository, IEEE TCPMT (14 of 21, biased to warpage), Data in Brief (7 of 69). Gaps: blade-test crack length with dimensions, glass-core and edge cracking, lid against stiffener, JEDEC drop with raw traces, package-film blister data, copper pad expansion, copper film plasticity. Crossref rerun list: S1 17, S2 29, S3 27, S4 27 = 100. Run it slowly once S6 has finished.
- 2026-12-26 12:39 PST: S6 done (S6.md, 30 seeds: 5 runnable now, 7 partly, 16 gap, 2 not assessed). Ranked first: NIST and NBS reports, NASA NTRS and NACA (value mostly before 1995), OSTI (found only by phrase in title), TEAM problems, arXiv (13 of 84). FDA nozzle and ERCOFTAC once flow exists. No thesis full text opened by this lane. Licences: OSTI free access is not public domain; TEAM states none; some Zenodo deposits hold COMSOL files, use measured columns only. All six lanes are done; merge into one ranked list started.
- 2026-12-26 12:42 PST: DOI check of all 168 seed rows (167 distinct) in source-scouting/doi-check.csv: 148 found in Crossref with matching titles (two differ only by a subtitle), 20 are preprints, datasets or theses registered elsewhere and were looked up at DataCite. A found DOI shows the paper exists as cited, not that it is usable.
- 2026-12-26 12:46 PST: Merged list done (source-scouting/MERGED.md, MERGED-seeds.csv: 177 seeds). Proposal: seeds and narrow queries, no whole journals; pilot of 100 open-copy papers, then 300. No bulk download before Wentao approves.
- 2026-12-26 13:03 PST: Wentao approved the 100-paper pilot: open copies only, mindful of rate limits, spread out, with extraction overlapping the download. The NAS is not to be touched directly. Download and extraction start together.
- 2026-12-26 13:12 PST: Laser and detector part of the unseen block done (paper-pool/L1): 6 papers drawn at random (seed 20261226) from 203 laser and 107 detector candidates held in photonics-atlas: 1 B, 2 C, 3 rejected. The B covers only a grating-set lasing wavelength that a hand formula passes, so yield on laser or detector physics is 0 of 6. No second reader yet. Main reasons: gain-chip stacks, doping values and instrument response not stated.
- 2026-12-26 13:15 PST: Downloads running (tools/literature, background session "literature"): 19 papers in the first minute from many hosts, 2 failed (404, 502). Limits now count the final host after redirects. Extraction brief: paper-pool/BRIEF-pilot.md; extraction starts with the next free agent slot (10 of 10 in use).
- 2026-12-26 13:15 PST: Extraction batch 1 started (paper-pool/M1, 8 mechanics and thermal papers, up to 3 more), overlapping the download.
- 2026-12-26 13:28 PST: Batch 1 extracted (paper-pool/M1): 11 papers, 5 records runnable now (3 A: Heldenfels 1952 plate thermal stress, Tefft 1961, Spinner 1960 bending; 2 B: Spinner 1960 longitudinal, Ryu and Jiang 2012 via stress, one data set in two papers), 3 C, 3 papers without a record. About 1.2 min per paper, unusually fast: the second reader must check it closely. Engine additions wanted: cubic or orthotropic elasticity, layer activation with viscoelasticity, driven structural dynamics. These are hand-picked seeds, not the unseen block. Batches 2 to 5 running.
- 2026-12-26 13:28 PST: Permanent public eval cases for Huang, Cai, Godbole and Tian started; Xu waits for the record check and the voltage review.
- 2026-12-26 13:29 PST: Batch 3 extracted (paper-pool/M3): 9 case records from 7 papers and 119 material rows. Runnable now by code reading: Guo 1990 piezo disc and rod (B), Xie 2013 acoustic labyrinth (B), Phinney 2009 heater actuator, heat part (B), TEAM 23 (C). Kielb twisted plates B but needs a twisted geometry. Formulas fail for Guo disc modes 6-11, Xie and Phinney heat, so these are solver tests. Altermatt confirms the intrinsic density choice. Independent check of the A and B records of batches 1 and 3 started.
- 2026-12-26 13:33 PST: Batch 2 extracted (paper-pool/M2): 12 papers, 14 records. Runnable now with a graded target: Goppl 2008 (2 records, B, solver tests) and Kukkadapu 2026 (2, B, input tests, magnet as current sheet). After chunk 4: Karimelahi 2017 and Fretwurst 2017 (B; the second needs a gate contact on oxide, not in the DevLog-068 interface). Six C, five of them limited by missing inputs. Stavitski: 9 contact resistance rows. Independent check started.
- 2026-12-26 13:38 PST: Batch 4 extracted (paper-pool/M4): 10 papers, 11 records. Runnable now: Curtis 1938 inductor (A), Moldover 1988 gas modes (A) and steel shell (B), Taub 1993 and Simons 1993 lines (B, B), Marshall 2010 (C). After chunk 4: Tolpygo 2014 and 2021 (3 records), Wang 2019, Zhang 2024 (all B). Cassard rejected (repeats Marshall). For lane J2 of the chunk 4 plan: four records need a planar 2D form with a prescribed net current per conductor; DevLog-068 names "axisymmetric or planar" only for EM-61. Independent check started.
- 2026-12-26 13:39 PST: OpenAlex answered 429 after 107 requests, made by the film-data collection (searches and lookups), because the coordinator's brief left out the rule against search calls. Stopped for today. The daily budget is shared with the photonics-atlas job, whose next run may be short of it. Rule for every brief with network access: no OpenAlex search calls.
- 2026-12-26 13:39 PST: The random draw of the 34 unseen papers is slow because its OSTI queries are 60 s apart; it is running, not stuck. Topics that are complete are to be queued first.
- 2026-12-26 13:39 PST: Batch 5 extracted (paper-pool/M5): 13 papers, 9 case records, 85 material rows. Usable: Yang 2021 (silicon and epoxy beam slopes, B, now), Fernandes 2019 (B, now, weak), Sun 2016 heating (B, now below 100 C) and cooling rate (B, gap), Wei 2023 hot spots (B, now). LiTaO3 Pockels values found at 1558 nm (r33 27.1, r13 6.84 pm/V, Casson 2004); the pool's LiTaO3 modulator still lacks permittivity. All papers of block A downloaded so far are extracted except the last few. Check started. Correction: underfill-fp4526 is a different resin from the one in Wyatt 2015.
- 2026-12-26 13:42 PST: Batch 2 checked (M2/AUDIT.md): 6 major, 7 minor errors, grades unchanged; Karimelahi resistance and Fretwurst move from chunk 4 to gap. A magnet as a current sheet works in the engine (553 MB): relative voice-coil force 0.921/0.874/0.789 against 0.92/0.88/0.79 measured, absolute force 41 % high, unexplained. The planned semiconductor interface lacks for these papers: small-signal admittance, gate contact on insulator, interface charge, integrated electron density, contact resistance, temperature, length scaling, axisymmetric form. Goppl line goes to a blind run.
- 2026-12-26 13:47 PST: Batches 1 and 3 checked (M1/AUDIT.md, M3/AUDIT.md): 10 usable records, 9 major and 12 minor errors, no grade change, all nine tried run on the engine. Best solver tests: Spinner 1960 bending (four short round bars fail the usual formula), Tefft 1961, Guo 1990 rod, Guo 1990 disc. Heldenfels is an input test. One check run reached 4.6 GB against the 2 GB limit.
- 2026-12-26 13:49 PST: Download agent done: 84 of 94 papers fetched (59 of 60 seeds, 25 of 34 unseen), 9 waiting in the background queue. Not obtained: weihrauch2025 (403). Refused today for the film-data collection: OpenAlex, EPFL, Twente, Aalto, Saarland. The random draw used a loose prefilter, so some drawn papers are off topic (microchannel plates, a roof system, inverters); the draw was not changed afterwards. Decision, taken before any result of this block is known: the frozen rule (11, 6-10, 5 or fewer of 32) is applied to all drawn papers as planned; the yield without off-topic papers is reported beside it, so that a weak filter and weak sources can be told apart.
- 2026-12-26 13:51 PST: Batch 5 checked (M5/AUDIT.md): 9 major and 15 minor errors, no grade letter changed; all 85 material rows match print. Fernandes: show, do not grade. Wei 2023 has two better hot-spot maps with a stated heat transfer coefficient in an unread chapter: best solver test of the batch. Relaxation tables: the column in Sun 2016 is proven to be E; the one in Lee 2021 cannot be proven. LiTaO3 values at 1558 nm: not for radio-frequency use (free crystal, frequency not stated). Corrections to batches 1, 2, 3 and 5 started.
- 2026-12-26 13:52 PST: Batch 4 checked (M4/AUDIT.md): 10 major, 6 minor errors; proposed B to C for Tolpygo 2014, Taub 1993 and Wang 2019, to be confirmed from the pages. All five runnable records ran on the engine within 0.5 GB on the final mesh. Coordinator's decisions: the proposal to loosen the Simons 1993 tolerance because the engine is 4-5 % low is refused (a tolerance never follows a simulation result; the case is no longer blind); a grade does not fall because an estimate misses. Needs for lane J2 of chunk 4: planar form as a must, net current per conductor and per group, return current with open boundary, split of magnetic and kinetic inductance; missing everywhere: R, L, G, C to propagation constant.
- 2026-12-26 13:53 PST: Downloads complete: 93 of 94 papers (59 seeds, 34 unseen), queue ended by itself at 21:53 UTC. One not obtained (403). With the six held laser and detector papers the pilot has 99 papers. Extraction of the unseen block continues in M6 and M7.
- 2026-12-26 14:01 PST: Random papers, electrical and materials (M7), as extracted, not yet independently checked: electrical 1 usable of 8 (7 on topic); materials 7 of 8 usable, 2 of them weak. Independent check started, including the rejected papers.
- 2026-12-26 14:01 PST: Random papers, mechanics and thermal (M6), as extracted: 0 usable of 18 (7 on topic), 5 C, 13 rejected. With L1 (1 of 6) and M7 (1 of 8): 2 of 32 case papers, against the frozen rule <=5 stop. Independent check of M6 started; no decision before both checks are in.
- 2026-12-26 14:04 PST: Wentao: keep all cached papers (also rejected and off-topic ones), they may be useful later; scope, explore and cache more as needed. Next papers are hand-picked, not drawn at random; the frozen rule on the random route is unchanged. Scouting and spread-out caching of the next set started.
- 2026-12-26 14:05 PST: Wentao: prefilter by keywords and key people/labs, and read title and abstract before any download. Added as stages: metadata harvest, keyword score per topic, people/lab score, title and abstract read, download. The filter is tested on papers already graded, and a sample of dropped papers is read.
- 2026-12-26 14:09 PST: Corrections applied to all 52 hand-picked pilot records; new record Wei 2023 (hot spots, B). Grades A or B now: M1 5, M2 7, M3 5, M4 8, M5 6 = 31. Two limits changed for reasons in the papers (Yang shear 10 to 30 %, Tolpygo 2021 symmetric line 6 to 10 %), neither simulated yet.
- 2026-12-26 14:10 PST: M7 independently checked (M7/AUDIT.md): electrical 2 usable of 8 (2 of 7 on topic); Ruffieux 2019 raised C to B for a target the extractor missed (needs a thin-sheet superconductor in 3D, a gap). Materials 7 of 8, 5 without the weak ones. No transcription errors found. Random case papers now 3 of 32, M6 check pending. Corrections to M6 and M7 records to be applied together after that.
- 2026-12-26 14:11 PST: M6 independently checked (M6/AUDIT.md): 2 usable of 18 (0 of 7 on topic): Wendel 2019 C to B, runnable now; Zhang 2024 C to weak B, needs two-phase flow, keeping C defensible. FINAL count of the random case papers: L1 1 of 6, M7 2 of 8, M6 2 of 18 = 5 of 32 (4 with Zhang at C); on topic 3 of 20. Frozen rule: 5 or fewer, stop. Result is at the edge of the band; the checks were allowed to raise grades and the M6 check was only partly blind. Decision by the rule: no bulk ingestion of 300 by random draw. Hand-picked papers with the prefilter continue (31 usable of 57), as asked by Wentao today.
- 2026-12-26 14:20 PST: M6 and M7 corrections applied. Zhang 2024 kept at C from the paper itself. Corrected final count of random case papers: L1 1 of 6, M7 2 of 8, M6 1 of 18 = 4 of 32; on topic 3 of 20. Inside the stop band; supersedes the 5 of 32 above. New runnable: Sabatier 2024, Wendel 2019 (10 % limit is a weak test of anisotropy).
- 2026-12-26 15:12 PST: Scouting finished: 6,472 distinct records harvested, 309 candidates (166 runnable now, 81 after chunk 4), 62 cached, 54 more kept in .look. Filter test, optimistic because built on some of the same papers: keeps 18 of 24 usable hand-picked, 2 of 4 random, 13 of 23 packaging, 43 of 71 photonics, 0 of 1 laser; drops 5/21, 13/22, 7/25, 14/30, 2/5 unusable. It sorts topics, it does not judge usability. Two of 20 sampled dropped papers were clear losses. Extraction of the first cached group starts.
