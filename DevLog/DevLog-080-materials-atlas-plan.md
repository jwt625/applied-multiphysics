# DevLog-080: materials atlas (scope and plan)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | LN / LT data added; M0 (format) and M1 (pilot) running |
| Lane | coordinator |
| Owns | this file; `materials/**`, `packages/materials/**` while no chunk 4 lane is running (J1 owns them in DevLog-068) |
| Request | Wentao, 2026-12-26: bring in the two downloaded papers; scope and plan an atlas-like materials property collection for this repo |
| Inputs | DevLog-013, -041, -046, -058; advanced-packaging-atlas (APA) materials scope of 2026-10-20 and `engine/data/materials/`; eo-modulator-atlas `engine/data/materials.json` |

F = fact, E = estimate, D = proposed decision, O = open.

## 1. Done today

- F: Moretti 2005 gives LN dn/dT at 1523 and 632 nm, 300-515 K. At 1523 nm and 300 K: dn_o/dT 0.0, dn_e/dT 3.34e-5 /K. Stored as fits in T, accepted for 1500-1600 nm (our estimate, effect at most about 2e-7 /K at 300 K). Caveats kept in the entry: measured points start near 340 K; crystal composition not stated.
- F: Bashir 2024 (CC BY) gives room-temperature k: LN 2.24 (a) and 2.68 (c), LT 3.09 (a) and 3.80 (c) W/(m K), about 5 % on diffusivity. k(T) up to 1300 K exists only as a figure (not digitized).
- F: materials tests 39 / 39, validator 37 / 37, tsc clean; four physics test files that use LN 18 / 18. No full test run or eval.
- This clears the data block on the thermo-optic plus electro-optic phase shifter (DevLog-062 R1; DevLog-068 D5). One engine gap remains: the heat solver reads a scalar k, so the anisotropic k is not used by a `ref:` yet; until then a sim needs an explicit scalar override.
- PDFs live in `references/<paper_id>/` and are git-ignored; only `source.json` is tracked.

## 2. State of the library (F, counted 2026-12-26)

- 37 materials, 193 property values, 49 properties marked N/A, 63 alternatives.
- Basis: measured 61, datasheet 54, handbook 30, paper model input 22, derived 15, reference correlation 11.
- 44 of 193 values carry a numeric uncertainty; 40 depend on temperature; 2 depend on frequency.
- About half of the source records (53 of 98, by text match) say the primary paper was not read or only its abstract was.
- 10 materials have two properties or fewer: AlN, InP, LiTaO3, Si3N4, 4H-SiC, Ta2O5, Ta, TaN, TiN, Ti.
- 72 sims use overrides and 20 use a library `ref:` (a file can do both): most values still sit in the sims, not in the library.

## 3. What an atlas adds

Today each entry holds one default and a few alternatives, picked by whoever wrote it. A solver needs one number; a user needs to know how far published numbers disagree and which one fits their film.

D1: two layers, both in this repo.

| Layer | Content | Form |
|---|---|---|
| Observations | every published value read: material, form (bulk, film, plated, cured), process, thickness, orientation, property, value or curve, T, wavelength or frequency, method, uncertainty, source, locator | long-format tables, one row per value; curves in small data files |
| Curated entry | the existing `amp-material/0` YAML: default, alternatives, validity, spread | chosen from the observations by the rule in s.6 |

The engine keeps reading only the curated layer, so no solver code depends on the atlas. D2: this repo is the canonical home (DevLog-001 Q1); the sibling atlases stay read only and are harvested with their locators re-read.

## 4. Scope by physics

| Physics | Properties | Schema today | To add |
|---|---|---|---|
| Heat | k, rho, cp | yes; k uniaxial | solver support for tensor k; film k against thickness; interface resistance |
| Mechanics | E, nu, G, C, alpha, Tg | yes | orthotropic laminates; yield and hardening; Prony series with shift function; Anand set for solder; film residual stress; cure shrinkage |
| Electrostatics, RF | eps_r, tan_delta, sigma, rho_e, tcr | yes, f tables rare | GHz data to at least 110 GHz; conductor roughness as a process record |
| Optics | n, kappa, dndT, p_pe | yes | wafer- and process-specific films; n(lambda, T) |
| Electro-optics, piezo | r_eo, e_piezo, C | 3m, 6mm, 4mm | r_eo for 4mm (BaTiO3) and zincblende; values near 1550 nm |
| Semiconductors | none | no | intrinsic density, mobility models, lifetimes, effective masses, plasma-dispersion coefficients (needed by chunk 4 carrier transport) |
| Coupled and process | none | no | moisture diffusivity and swelling, cure kinetics, viscosity against T, electromigration parameters, magnetic and superconducting constants |

D3: interface properties (thermal boundary and TIM contact resistance, adhesion energy, electrical contact resistance) get their own record type keyed by a pair of materials and a process. They are often the controlling unknown in packaging.

## 5. Priority

Rank = number of sims, planned sims and pool papers (DevLog-079) that need the value, times how strongly it moves their result. The scouts list missing materials per paper; that list replaces the guess below once they report.

- Tier 1, blocks known work: Si carrier-transport set; SiO2, Si3N4, LN, LT completed over heat, mechanics, optics and RF; heater metals (TiN, Ti, W, NiCr, Pt) as films; plated Cu; Ge; underfill, mold compound, ABF and core laminate over temperature; SAC305 creep; TIMs.
- Tier 2: BaTiO3, AlN and AlScN, InP and InGaAsP, GaAs and AlGaAs, SiC, diamond, polymers (SU-8, BCB, PI), glass-core glasses, low-k, stiffener steels.
- Tier 3: phase-change materials, magneto-optic garnets, superconductors, coolants, 2D materials.

## 6. Quality rules (on top of the current schema)

1. Default value: primary measurement on the same form of the material > evaluated compilation > vendor datasheet for a named product > paper model input. Never an average across products.
2. Each default shows the spread of its observations. If the spread would change a typical result by more than the numerical error, the entry says so.
3. Bulk values are not defaults for films. A film entry names its deposition.
4. Fitted values record what they were fitted to; a value fitted in a pool paper cannot be used to validate that same paper.
5. A second reader checks every Tier 1 default against the page image. The half of today's sources whose primary was not read goes first.
6. Rights: store numbers and citations; PDFs stay local; digitized curves name the figure and the reading error.

## 7. Phases

| Phase | Work | Gate |
|---|---|---|
| M0 schema | observation table, interface record, semiconductor and rate-dependent property types, spread report; harvest scripts for both sibling atlases | current 37 files load unchanged; validator and tests green |
| M1 pilot | 5 materials end to end: Si, SiO2, LN, plated Cu, one underfill | independent audit of every value; time per value measured, which sets the estimate for M2 |
| M2 Tier 1 | one agent per material family (semiconductors, optical films, ferroelectrics, metals, polymers and laminates, solders and TIMs) | audit; sims switched from overrides to `ref:` where values agree, with eval results compared before and after |
| M3 engine | tensor k in the heat solver; uncertainty sweep over the alternatives of a material | anisotropic slab against the exact solution; existing results bitwise |
| M4 UI | materials browser in the workbench: search, property against T / wavelength / f with all observations and the chosen default, source on hover, compare, "use in model" | browser check; no internal codes shown |
| M5 Tier 2 and 3 | by demand | as M2 |

M0 and M1 can start as soon as the scouts free agent slots. M3 touches the heat solver, which lane J5 owns in the chunk 4 plan: one of the two must carry it.

## 8. Decisions (Wentao, 2026-12-26)

1. Home: this repo; the data is tightly tied to the simulations.
2. Observation rows are published openly here (numbers and citations only).
3. O: paywalled primaries: Wentao downloads from a ranked list, as for the two papers of today; the first list comes out of M1.

## 9. TODO

- [x] LN dn/dT and k, LT k; reference folder
- [ ] M0-M5
- [ ] Digitize k(T) for LN and LT (Bashir Fig. 1), if a sim needs it

## 10. Progress log

- 2026-12-26 11:25 PST: Papers read, values added, plan written.
- 2026-12-26 11:34 PST: Decisions 1 and 2 recorded.
- 2026-12-26 11:53 PST: Needs found by the pool checks: Si3N4 film mechanics and index by deposition, 4H-SiC constants, thermal-oxide density, AlN constant-field stiffness, Ti index, LiTaO3 Pockels and permittivity. Added to the S5 source scout (DevLog-081).
- 2026-12-26 12:13 PST: S5 source scout done (research/source-scouting/S5.md). Sources first: refractiveindex.info (CC0), NIST data outside its Standard Reference Data. Values read in full text for Si3N4 film E, density and Poisson ratio (10.1002/adma.202306513), AlN constant-field set (10.1109/t-su.1985.31647), LiNbO3 Pockels near 1550 nm (10.1038/s41563-025-02158-1), 4H-SiC conductivity (10.1016/j.mtphys.2017.12.005), underfill viscoelastic data (10.2172/1213488).
- 2026-12-26 12:13 PST: Conflicts to settle before setting defaults; keep both as observations: 4H-SiC c33 553 or 605 GPa; LPCVD nitride E 259-265 or 173-243 GPa. LiNbO3 conductivity depends on composition; the entry held is congruent. No good source yet: ABF mechanics over temperature, orthotropic package core, one fully characterised mold compound, polyimide loss to 110 GHz, NiCr and W film conductivity, 4H-SiC piezo constants, micrometre-thick oxide density.
- 2026-12-26 12:32 PST: Wentao: start the pilot as slots free up. Table format drafted (materials/observations/FORMAT.md) so M0 and collection run side by side. During the pilot, collection writes only materials/observations/; curated entries change after the audit. Order: Si (chunk 4 needs mobility and intrinsic density), SiO2, LN, plated Cu, then the underfill.
- 2026-12-26 12:33 PST: Launched M0 and collection for Si, SiO2, LN and plated Cu. Underfill queued for the next free slot; then one independent audit of every value.
- 2026-12-26 12:35 PST: Underfill collection launched; all five pilot materials are running.
- 2026-12-26 12:39 PST: M0 written: checker, spread report, interface-record format (packages/materials, materials/observations/FORMAT.md), schema proposal (research/materials-atlas/M0-schema-proposal.md). Agent's printed results: materials tests 46 of 46, tsc clean, validator 37 of 37. Decided: ranges allowed as low..high; optional set_id column; plated copper shown beside the bulk default, labelled as another form.
- 2026-12-26 12:39 PST: O: the proposed optional models block (whole coefficient sets for mobility, plasma dispersion, Prony series, creep) should land before chunk 4 or inside its lane J1. Recommended: before, because two chunk 4 lanes need it. Needs Wentao or the chunk 4 session; not implemented.
- 2026-12-26 12:42 PST: Decisions 2 to 4 of the format applied; agent's printed results: tests 49 of 49, tsc clean, validator 37 of 37. Known limit: the spread report treats single coefficients of a parameter set as ordinary values; ignore those rows.
- 2026-12-26 12:44 PST: Wentao: add model parameter sets to the material file format before chunk 4.
- 2026-12-26 12:44 PST: Model parameter sets approved and started: one optional models block in the existing files; laws in code, coefficients in materials/; no curated file is filled until the collected values are audited. No chunk 4 code exists yet, so nothing collides.
- 2026-12-26 12:47 PST: Underfill collected: Hysol / Loctite FP4526, 75 rows (28 of them one Prony table), 3 sources read in full text, 12 minutes. The only named underfill found with a printed Prony table and shift function. Not found: Poisson ratio, conductivity, heat capacity, permittivity, moisture, fracture, adhesion. Conflict: the printed relaxation times fit the source's own master curve only when multiplied by about 100, so there is no viscoelastic default. Independent check started. No curated file changed.
- 2026-12-26 12:52 PST: Silicon collected: 377 rows, 19 curves, 19 minutes. Carrier transport covered except Shockley-Read-Hall lifetime (process dependent, no default) and impact ionisation (no recommended default). Recommended by the collector, not yet checked: n_i 1.00e10 per cm3 without narrowing, Masetti mobility, Scharf-Klanner field dependence, Niewelt Auger, Nedeljkovic plasma dispersion. Flags on the present silicon.yaml: index at 1.2-1.3 um said to be 0.003-0.006 low; tables from copyrighted NIST reference data. Independent check started.
- 2026-12-26 12:53 PST: Underfill checked (research/materials-atlas/AUDIT-underfill-fp4526.md) and corrected: 75 of 75 rows compared with page images, no wrong number; process text fixed in 39 rows, warnings added. Fit as defaults with conditions: alpha 33e-6 and 101e-6 /K, Tg 133 C (TMA), E 8.5 GPa. Rejected for now: the Prony set (relaxation times off by a factor of 98 from the authors' own fit, cause unknown), shear moduli, shift constants, cure kinetics, shrinkage. Rights to settle before a push: a 99-point digitized curve from an all-rights-reserved thesis. Collection 12 min plus check 6 min for 75 rows.
- 2026-12-26 12:53 PST: Plated copper collected: 251 rows, 27 sources, 8 curves, 22 minutes. Yield depends on form and anneal (75-167 MPa vias and annealed foil, 184-234 MPa 2.6 um film, up to 748 MPa as-plated foil). The model input 172.38 MPa with 1034.2 MPa tangent, used by the sibling library and Godbole 2026, has no traced measurement; it is close to 25 ksi and 150 ksi. Not found: temperature coefficient of resistance, power-law creep, current exponent, yield above 150 C. Independent check started.
- 2026-12-26 12:55 PST: Lithium niobate collected: 459 rows, 46 curves, 28 sources, 23 minutes. r33 at 1550 nm in films 26.1-27.3 pm/V; the present default 30.8 is a 633 nm value. If 26.9 replaced 30.8, simulated VpiL would rise by about 14 % by r33 alone and the unexplained excess over measurement would widen. Not changed: the check must first say whether the film values were themselves derived from modulator voltages. No independent film permittivity was found; most permittivity rows are quoted values. Check started.
- 2026-12-26 12:57 PST: Model parameter sets done (optional models block; laws.ts, getModel, validator rules; contracts updated). Materials tests, validator and tsc rerun by the coordinator. Agent's printed results elsewhere: spec 65 of 65, web 149 of 149, physics 215 of 215; eval and agent packages typecheck only. No published worked example for Anand found: checked against the paper's closed form. Not done: a solver does not yet say when it ignores a model a material holds; needed before curated files get such data.
- 2026-12-26 12:57 PST: Lines to add to DevLog-068 (owned by the chunk 4 session, not edited here): J1 scope: "The models block already exists in @amp/materials; J1 does not add it. J1 enters the audited silicon sets in materials/silicon.yaml, including the plasma-dispersion rows for J9." J9 scope: "Reads the rows through getModel('silicon', 'plasma_dispersion'); does not edit materials/**." Section 6, models chosen in settings: "Settings name a kind and an alternative id."
- 2026-12-26 13:03 PST: Silicon checked (AUDIT-silicon.md): transcription right in all model coefficients; do not use Arora holes or Klaassen 1992; recommended Sproul-Green n_i, Masetti, Becker <100>, Nedeljkovic. Default index 0.003-0.0045 below Frey at 1.2-1.3 um on one basis, within 0.001 of Green 2008. Silicon dioxide collected: 254 rows, 14 curves, three tables; check next. Wentao: refractiveindex.info is a good public example (one CC0 file per paper data set, with reference, conditions and data); import of its data sets for the pilot materials starts.
- 2026-12-26 13:04 PST: Plated copper checked (AUDIT-copper-plated.md): all 251 rows compared (214 with page images or drawings, 37 with source text only); no wrong number, 12 medium and 53 low label, definition or locator errors. 172.38 / 1034.2 MPa are rounded 25 and 150 ksi handbook inputs; no original measurement found. The 66.5 C stress-free temperature is an empirical reference for an elastic model on glass. Rights to settle before a push: Rogers data (20 rows, website terms forbid copying) and two complete thesis figures (65 points). Corrections and draft defaults for copper and the underfill start.
- 2026-12-26 13:07 PST: Lithium niobate checked (AUDIT-linbo3.md): 421 of 459 rows compared, no wrong value, 5 medium groups and 11 low label errors. All film r33 values come from device voltages plus a simulated overlap, so they are partly circular evidence. Proposed by the check, not applied: r33 at 1550 nm 28.0 +-1.5 pm/V (derived; bulk 1550/633 ratio 0.925 from an open report, read from a figure), keep 30.8 at 633 nm; r51 28 to 18.2 at 633 nm; elastic and piezoelectric set from Warner to Ogi 2002. VpiL would rise 6-16 % and the unexplained excess over measurement would widen. No default is changed before Wentao decides. The checker began a file search over all of / before the no-NAS rule reached it and stopped it early.
- 2026-12-26 13:10 PST: Copper table corrected (105 rows touched, 1 row and 10 curve points added; value, unit, curve and condition columns identical in all 251 original rows by the agent's comparison; checker 0 errors). Inactive drafts for plated copper and the underfill in research/materials-atlas/drafts/. By hand estimate, switching to plated copper raises via stress about 3.7 % in the through-via models and raises the resistance in MEAS-002 about 13 % (keep bulk there). No simulation was run and no default changed. Format limit: a yield value needs a hardening slope, so foil and via yields are text only. Lithium niobate corrections, draft and before/after comparison start.
- 2026-12-26 13:12 PST: Silicon table corrected (377 to 419 rows; Arora holes and Klaassen 1992 marked not to be used). refractiveindex.info import done (RII-import.md, script in packages/materials/scripts): 61 data sets, 49,858 points for silicon, amorphous silicon, fused silica, SiO2 films, LiNbO3, LiTaO3, copper, Si3N4 and germanium, in new optical-* tables. Li 1980, Pierce (from Palik) and Werner left out for rights; Green 2008 flagged. Air or vacuum is never stated in the database. Proposed, not applied: Frey 2006 as default silicon index for 1.1-5.6 um up to 300 K. Agent's printed results: checker 0 errors, materials tests 64 of 64, validator 37 of 37. Silicon draft with the carrier model sets starts.
- 2026-12-26 13:15 PST: refractiveindex.info import spot-checked by the coordinator: all 571 Nunley germanium points kept (0.2-2.48 um) are identical to the database file, n and k.
- 2026-12-26 13:15 PST: Silicon dioxide checked (AUDIT-sio2.md): all 186 rows marked as read were compared (182 with page images); one wrong value (fused silica photoelastic p, 0.090 should be 0.092), 11 medium and 8 low entries. Correction of an earlier statement: 1.27 W/(m K) for thermal oxide includes boundary resistance; inside the film the value is about 1.35-1.41, close to the bulk 1.38. So the present default is reasonable for films from 0.3 um when boundary resistance is modelled separately; thinner films 1.18 +-0.15. Deposited oxide: no default, process specific. Vendor sheets (Corning, Heraeus, Korth), also used in the yaml files, need a rights decision. Corrections and draft queued.
- 2026-12-26 13:23 PST: Silicon draft done, inactive (drafts/silicon.yaml, DRAFT-silicon-effect.md): Sproul-Green, Masetti, Becker <100>, Nedeljkovic, Frey index, Glassbrenner-Slack conductivity, Middelmann with Okada expansion. Activating it moves PK-01, PK-06 and PK-08 from pass to fail because their stored references use the old expansion or conductivity (regeneration untested), and seven existing tests fail because the index then needs a temperature. Open: Nedeljkovic holes at 1.30 um are 11.7 % below our own figure reading; cp stays on NIST data; SC-01 permittivity 11.7 against 11.665 supported. No default changed.
- 2026-12-26 13:23 PST: Needed next, from Tian 2020: elastic data of deposited oxide films, Mo, AlN and Si3N4.
- 2026-12-26 13:31 PST: Lithium niobate table corrected (70 rows; values, units and temperatures identical in all 459; 14 rows and 6 curves added) and draft written, inactive (DRAFT-linbo3-effect.md). Clamped r51 of 28 at 633 nm is very probably wrong: independent calculation from unclamped, photoelastic and piezoelectric data gives 18.7, all input sets 13.4-20.8. Correction of an earlier expectation: four of the five simulations with this material set their own values, so new defaults move only ln-fbar-2d (matched resonances -0.9 %; it then needs a new search frequency and mode numbers); no eval verdict changes. library.test.ts would need new expected values.
- 2026-12-26 13:31 PST: Later briefs: each agent makes its own named scratch folder; two agents overwrote each other's script in the shared one.
- 2026-12-26 13:33 PST: Silicon dioxide tables corrected (67 of 254 rows touched, one value changed: p11 0.092; checker 237 files, 0 errors) and drafts written, inactive (DRAFT-sio2-effect.md). With the drafts PK-09 fails until its reference is regenerated (+2.1 %), WO-82, WO-83 and CP-43 fail or stop unless they name the bulk index. Coordinator's recommendation: do not make the film index (+0.4 %, from an abstract only) the default; take film conductivity, modulus, density and the fused silica microwave values.
- 2026-12-26 13:33 PST: All five pilot materials are collected, checked, corrected and drafted. Proposed activation, for Wentao: plated copper and underfill as new files; silicon and silicon dioxide (without the film index) with regenerated references; lithium niobate held until the voltage review reports.
- 2026-12-26 13:54 PST: Film elastic collection done, not yet checked: sio2-film-elastic 89 rows, molybdenum 102, aln 107, si3n4-film 100. Oxide sound velocity: LPCVD film 5.94 +-0.025 km/s, equal to bulk (5.85-5.97); dense sputtered 6.07-6.31; PECVD only quoted, 5.8-6.0. None supports the 5.64 km/s of the Tian 2020 authors, so the oxide velocity is not confirmed as the cause of that miss; their value may be fitted. OpenAlex: 39 searches and 15 lookups by this lane. Two requests bypassed the shared host lock. Independent check started.
- 2026-12-26 14:04 PST: Film elastic, molybdenum, AlN and nitride tables checked (AUDIT-film-elastic.md): 303 of 305 primary rows against page images, no wrong value, unit or sign; 11 medium and 9 low corrections. Oxide sound velocity: 5.64 km/s (Tian 2020) lies outside thermal, LPCVD and quoted PECVD ranges. Corrections and inactive drafts started.
- 2026-12-26 14:10 PST: Film corrections applied (20 of 20, 145 rows, no stored value changed). Inactive drafts added: bulk molybdenum, AlN film, stoichiometric LPCVD nitride. No simulation uses a value they change. Added to the rights list: Tsubouchi copy marked as licensed to one university; NSRDS-NBS 16 molybdenum rows (already listed). On activation the nitride test at photonics-packaging.test.ts:122 needs updating.
- 2026-12-26 14:57 PST: Wentao: the materials atlas goes online as its own tab; as much public as possible (the whole site is educational and open access), the rest split off as private and local. Started: sorting the tables into public and local, and the Materials tab.
- 2026-12-26 15:04 PST: Tables split into public (1754 rows) and local (220 rows, 11 curve files in materials-private/). Local by stated terms: NIST reference data 12 rows, Rogers 20, a thesis with 6 curves. Unclear, local until Wentao decides: Weis and Gaylord 1985 (142), Heraeus 29, Corning 9, NSRDS-NBS 16 (2). Five inactive drafts still hold local values; silicon.yaml and germanium.yaml, public since November, hold NIST tables.
- 2026-12-26 15:06 PST: Wentao: publish Weis and Gaylord 1985, Corning and NSRDS-NBS 16 molybdenum values (153 rows); Heraeus stays local.
- 2026-12-26 15:07 PST: Wentao: follow the process of refractiveindex.info (numbers from public papers and data sheets, own tables, original source cited, no text or figures) and publish as much as possible. NIST, Rogers and thesis curve values become public; only Heraeus stays local.
- 2026-12-26 15:09 PST: Material tables final: 1945 public rows, 29 local (Heraeus). Second local copy of the private folder made and verified. AUDIT-sio2.md quotes two Heraeus values: stays uncommitted. Open for Wentao: CC0 for our own tables.
- 2026-12-26 PST (after 15:22): Materials tab, first version, served locally: 40 materials, 2,263 values, 59,832 curve points, CSV and YAML downloads, sources and licences page. Agent's print: web tests 167/167, type check 0 errors. Not deployed. Independent audit started (rights, private values, numbers, labels). Known: sample column needs sideways scrolling on silicon, some source names lack a year, handbook compilations labelled as measured.
- 2026-12-26 15:36 PST: Audit of the Materials tab (DevLog/audits/2026-12-26-materials-tab-audit.md): not ready. All 1945 collected rows match page and downloads; no private value in build, tables or downloads. Blockers: 59 simulation entries falsely labelled as measured and read in the original; a research note quoting two private values was committable (now excluded from git, values to be removed). Fixes assigned: data side through materials/observations/library-sources.yaml, because running blind tests hash the material files; code side with the tree panel. To do after the runs: same corrections in materials/*.yaml; YAML anchors in two sims of the propagation batch break the materials and spec tests.
- 2026-12-26 16:03 PST: Second audit passed for the corrected tree (DevLog/audits/2026-12-26-materials-tab-audit-2.md; 12 more labels corrected). Materials tab pushed as commit 415ce3b, 332 files; research notes, rights lane and DevLogs left out. To do after the running blind tests: move the label corrections into materials/*.yaml.
- 2026-12-26 16:22 PST: CC0 1.0 for our own material tables (materials/LICENSE, scope in LICENSES.md, README, sources page, download heads) and property group icons done locally; web tests 179/179 (agent's print). Goes out with the next dashboard release.
- 2026-12-28 13:46 PST: Added heat capacity of lithium niobate (600 J/(kg K), quoted), density (3986 kg/m3) and stiffness of sapphire (Wachtman 1960; sign of C14 changed to + for the present crystal setting), 51 table rows. Each value read a second time on the page image by the collector; no separate auditor yet. Sites that refused a script: Springer (bot check), Taylor and Francis (403).
- 2026-12-28 14:10 PST: Independent audit of these values: no correction. The sign +23.5 GPa of C14 is confirmed in the crystal axes of the engine; with it, sound along the r axis is 7.1 % slower than along c and a, as the abstract of Winey 2001 states (about 7 %); with the other sign 0.6 %. Support for 600 J/(kg K) of lithium niobate: Zhou 2026, Fig. 4a, plots the congruent point of Yao at about 604 J/(kg K) near 328 K. Not checked: Yao 2008 and the closed papers themselves.
