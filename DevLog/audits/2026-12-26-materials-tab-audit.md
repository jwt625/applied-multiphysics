# Audit: Materials tab (2026-12-26)

Independent, read-only. Written 2026-12-26 15:36 PST. Audited: the build served on port 47523 (made from a copy of the tree) and its source files. The filter panel and layout were taken out of scope during the audit because they are being rebuilt; that new code is not audited.

**Verdict: not ready.** No private value is in the site or in the tables. Three things to settle first: status labels, one document that must not be committed, and a rebuild with checks after the panel edit.

## Blockers
1. **Wrong status "measured" on simulation values.** The tooltip says "Measured, read in the original publication" (`apps/web/src/lib/atlas/view.ts`, STATUS_TIP). `apps/web/src/lib/atlas/build.ts`, addLibrary, passes a fixed `'primary_read'` to `statusOf` (line 234 in the audited version), so what the entry says about reading is dropped. The basis itself is set in `materials/*.yaml`. The same source then shows two labels on one page: Ho 1972 for silicon conductivity is "measured" on the simulation curve and "quoted" in the table. Full list below (59 entries).
2. **`DevLog/research/materials-atlas/AUDIT-sio2.md`, lines 18 and 61, quotes two values of the private sheet.** The file is untracked but not ignored; adding the folder would publish them. Leave it out or remove the two values. The lane notes know this; nothing enforces it.
3. **The release build does not exist yet.** The audited build lacks the new panel and the other agents' final files. Rebuild, then run the private check, base check, type check and tests again.

## Smaller faults
- **66 collected rows shown as "calculated" are quoted by the paper that was read.** `statusOf` in `build.ts` tests the basis before the read status. By table: `aln.csv` 37 (C 007 to 034, e_piezo 004 to 012, via Urban 2021); `molybdenum.csv` 11 (E, G, nu, via Gong 2024); `si3n4-film.csv` 10 (k 003 to 009 via Ftouni 2015; rho 018, C 003, tcv 003); `sio2-film-elastic.csv` 4 (c 015, rho 001, C 012, tcv 001); `silicon.csv` 3 (E_g_0 001, E_g_varshni_alpha 001, E_g_varshni_beta 001); `copper-plated.csv` 1 (T_stress_free 007). Clearest case: c 015, a literature range the authors did not measure. In all, 200 rows have a fitted, derived or calculated basis and a secondary source.
- **24 rows are "measured" although only the abstract was read** (read status `primary_abstract`); the tooltip says the original was read.
- **Silicon and germanium index: the simulation curve is not the printed table, and the page does not say so.** The source states air; the engine converts to vacuum. Largest difference 0.0010 (Si, 1.22 um) and 0.0012 (Ge, 1.92 um); the first point (1.2 and 1.9 um) is dropped. The curve is right for "used in simulations"; a remark is missing.
- **Internal wording is visible and downloadable.** Short row ids pass the filter in `words.ts`: 21 remarks, for example "n_i--001" (silicon) and "tcv--001" (AlN); "stored before as k--012 (id retired)" (silicon dioxide films). Also "page image read" (285), "text layer read" (38), "page render" (23), "earlier packaging materials collection" (10), "not evidence for a resonator simulation" (42).
- **The sources page shows an internal decision** ("Decided on 2026-12-26: ...", `materials/observations/LICENSES.md` line 5) and "not checked" six times in the licence column.
- **Licence list is complete for the tables only.** 53 of 76 sources of simulation values are not in `LICENSES.md`; 40 of them show "not stated". The sources page points to the material pages instead.
- **CC BY in downloads:** CSV and YAML name the licence, but give no licence link and no note that values were extracted or converted. The sources page has both.
- **Two fused silica photoelastic rows (p_pe 008, 009)** come from a web search extract of the abstract record; the YAML says so. Read the abstract or drop them.
- **`private-check.ts`** finds a private curve as a list (JSON, YAML), not as CSV lines; the JSON file of the same material covers this today. The `measured` script in `apps/web/package.json` builds without the check.

## Labels: simulation values shown as measured that are not
Line = the `basis: measured` line in `materials/`.
- **Compilations, reviews, recommended values and reference-page fits (33):** aluminum-6061-t6 51 (E, alternative), 85 (k), 98 (cp); aluminum 93 (k); copper 79 (k), 94 (rho_e), 104 (E), 115 (nu), 145 (alpha); germanium 40 (n), 58 (n, alternative), 93 (k); gold 79 (k), 94 (rho_e); linbo3-congruent 78, 92 (eps_r), 104, 118, 131, 144 (r_eo), 156, 171 (C), 266 (rho); nickel 57 (nu), 72 (k); ptfe 50 (k), 63 (cp); silicon 214 (k), 244 (alpha), 283 (n), 317 (n, alternative); tantalum-film 132 (k, alternative); titanium 26 (k).
- **Taken from the refractiveindex.info database, paper not read (21):** aln 39; aluminum 164, 182, 198, 216; fused-silica 42; gaas 35; gold 127, 142, 154, 169; inp 26; linbo3-congruent 63; litao3 40; si3n4-lpcvd 34; sic-4h 44; silicon 301; sio2-thermal-oxide 48; ta2o5-film 27; tungsten 152, 165. Collected rows of the same kind are "quoted".
- **Abstract or publication page only (4):** si3n4-lpcvd 48, 60; tin-film 33, 50.
- **Second-hand column in the paper read (1):** silicon 101 (C, McSkimin values inside Hall 1967).
- Unclear, not counted: structural-steel 31, 55 (fits in an NIST report that also uses literature data).

## What was checked
1. **Privacy.** All 29 private rows and the 6-point curve against the build (977 files), tables, code, tests and committable text: no private id, no curve point. Two numbers are equal to Corning values on the site (density, one expansion coefficient); these rows cite Corning. No PDF in the build, no local path, no personal data, no DevLog reference on Materials pages or in downloads. All 1945 rows have a source in `LICENSES.md`; group totals add up; no curve from the two CC BY-NC-ND papers.
2. **Numbers.** All 1945 collected rows and all curve points: value, unit, temperature, wavelength, frequency and basis equal in page data and table, 0 differences; CSV downloads equal to page data, 0 differences. All unit factors read, correct. Random draw of 50 (seed 20261226): 29 read on the rendered page, all correct; the other 21 are coefficients in parameter sets, checked in page data only. 15 rows against cached papers: values agree; one minus sign (oxynitride, temperature coefficient of velocity) is lost in the text layer and rests on the abstract. Outliers in each property looked at: no unit or digit error found.
3. **Simulation values.** 202 constants and 53 tables recomputed from the YAML files with separate code: equal, apart from the silicon and germanium index and dn/dT tables above. Not recomputed: 36 fits and 27 values in units the script did not know; these come from the engine's own function.
4. **Behaviour, 1440 and 390 px.** Plot hover, log axes, four downloads, direct link to a property, back button: work. 40 material pages: no page or console error. A wrong name gives status 404 and the bare text "404" from the local server; the hosted 404 page was not tested.
5. **First load.** Landing page: 93 requests, none for Materials; offline cache 23 entries, none for Materials.
6. **Tests.** Atlas 8 of 8; type checks clean (web and materials packages); table checker 0 errors, 309 warnings; 37 of 37 library files valid. Materials package 63 of 64: `library.test.ts` fails on the untracked model `sims/inp-ridge-metal-clad.yaml` (YAML anchors). Web 169 of 171: two failures in the measured-model tests. Both belong to other work, but would fail CI if released together.

Not checked: filter panel, layout and search; hosted headers; quality of values beyond the 15 rows; licence terms at the publishers; a build from only the files below.

## Release files
**Tracked, this tab only:** `.gitignore`; `apps/web/scripts/base-check.ts`; `apps/web/src/lib/workbench/Settings.svelte`; `apps/web/src/service-worker/index.ts`; `apps/web/static/_headers`; `apps/web/vite.config.ts`; `materials/linbo3-congruent.yaml`; `materials/litao3.yaml`; `DevLog/contracts/CONTRACTS-v0.md`; in `packages/materials/`: `package.json`, `schema/amp-material-0.schema.json`, `scripts/validate.ts`, `src/{index,library,node,schema,units,validate}.ts`, `test/library.test.ts`.

**Mixed, take only the part named:**
- `apps/web/src/lib/landing/Landing.svelte`: the Materials link (line 71); the rest is the dashboard filters.
- `apps/web/package.json`: the `build` line; the `measured` line belongs to the measured models.

**New:**
- `apps/web/src/lib/atlas/` (all files, including the new `MaterialTree.svelte` and `TreeButton.svelte`)
- `apps/web/src/routes/materials/`, `apps/web/src/routes/data/materials/[file]/+server.ts`
- `apps/web/scripts/private-check.ts`, `apps/web/test/atlas.test.ts`
- `materials/observations/` (all files, including `curves/`, `FORMAT.md`, `LICENSES.md`)
- `packages/materials/scripts/{check-observations,import-rii,spread}.ts`, `scripts/rii-entries.yaml`
- `packages/materials/src/{errors,laws,models,observations-node,observations,rii,spread,validate-models}.ts`
- `packages/materials/test/{models,observations,rii}.test.ts`, `test/fixtures/{models,observations,rii}/`
- Notes: `DevLog/DevLog-080-materials-atlas-plan.md`, `DevLog/lanes/2026-12-26-materials-{rights,tab}.md`, this file

**Optional:** `DevLog/research/materials-atlas/` without `AUDIT-sio2.md`; the `source.json` files of the 37 new folders in `references/`.

**Not part of this tab:** `apps/web/scripts/{e2e-smoke,previews,measured-models}.ts`; `apps/web/src/lib/{gfx,library,measured,results,state}/`; `landing/previews.json`; `workbench/{Bottom,Workbench}.svelte`; `static/previews/`; `test/{measured,filters}.test.ts`; `packages/post/`, `packages/eval/`; `eval/`; `sims/`; `tools/literature/`; `DevLog/research/{paper-pool,source-scouting}/`; DevLogs 037, 068, 079, 081, 082; the other lane notes; the measured release audit.

The model counts on the material pages follow `apps/web/src/lib/library/catalog.ts`. The audited build used the committed version; the numbers change if the new models are released too.

## Corrections of the data files (2026-12-26 15:45 PST)
The findings above describe the audited state. Corrected since, without a change to `materials/*.yaml` or `packages/*/src` (blind runs compare these files by hash). No value, unit or condition number changed: all 1943 remaining rows were compared with the state before.

- **Simulation values:** new file `materials/observations/library-sources.yaml` with 67 entries (60 quoted, 7 calculated) and the 76 sources with kind and terms. The 59 entries above are in it. Added: `linbo3-congruent` e_piezo, a value of Warner and co-workers listed in Ogi 2002, missed by the audit; the two structural-steel fits; five values computed here from compilations.
- **Collected rows:** 66 quoted rows say "quoted" in their remark (their read status was already `secondary`); all 46 rows from abstracts, 24 of them measured, say "quoted from the abstract, paper not read". The label itself follows `statusOf`, now read status before basis.
- **Internal wording:** no short row number or id history is left in the tables. Reading remarks ("page image read") stay in the tables and are filtered on the site.
- **Two photoelastic rows** (fused silica, Bertholds and Dandliker 1988) removed; the source stays, with the reason. No cached copy of the paper was found.
- **`LICENSES.md`:** new section with all 76 sources of simulation values (53 were missing); the sentence with the decision is gone. Terms come from notices in cached copies or earlier records; 38 sources have no stated terms.
- **`AUDIT-sio2.md`:** the two private values are replaced; the file is ignored by git. A new search of the text files that could be committed found no private row id and no private value beside the name of the sheet.
- **Test:** `packages/materials/test/observation-labels.test.ts` (6 tests). Each fault put in on purpose, in a copy, made the matching test fail.

Add to the release files: `packages/materials/test/observation-labels.test.ts`.

## To move into `materials/*.yaml` after the blind runs
Line = the `basis:` line on 2026-12-26. When an entry is corrected there, remove it from `library-sources.yaml`.

- **database, shown as quoted (23)**, basis stays, reading status "database, paper not read": aln 39 n; aluminum 164 n, 182 n/mcpeak2015, 198 kappa, 216 kappa/mcpeak2015; fused-silica 42 n; gaas 35 n; gold 127 n, 142 n/olmon2012_evaporated, 154 kappa, 169 kappa/olmon2012_evaporated; inp 26 n; linbo3-congruent 63 n; litao3 40 n; si3n4-lpcvd 34 n; sic-4h 44 n; silicon 301 n/salzberg_villa_tatian; sio2-thermal-oxide 48 n; ta2o5-film 27 n; tin-film 33 n, 50 kappa; tungsten 152 n, 165 kappa.
- **compilation, shown as quoted (33)**, basis `measured` to a compiled or recommended value: aluminum-6061-t6 51 E/nist_cryo_e_t, 85 k, 98 cp; aluminum 93 k; copper 79 k, 94 rho_e, 104 E, 115 nu, 145 alpha; germanium 40 n, 58 n/li1980_eq28, 93 k; gold 79 k, 94 rho_e; linbo3-congruent 78 eps_r, 92 eps_r/unclamped, 104 r_eo, 118 r_eo/clamped_kaminow1980, 131 r_eo/clamped_3390nm, 144 r_eo/unclamped, 156 C, 171 C/smith_welsh1971, 266 rho; nickel 57 nu, 72 k; ptfe 50 k, 63 cp; silicon 214 k, 244 alpha, 283 n, 317 n/li1980_eq22; tantalum-film 132 k/bulk_hpl1972; titanium 26 k.
- **compilation, shown as calculated (5)**, already `derived`; name the compilation in the remark: aluminum-6061-t6 114 alpha; aluminum 77 nu; ptfe 78 alpha; sapphire 58 alpha; tungsten 73 nu.
- **second-hand, shown as quoted (2)**, name the original paper, reading status "second-hand": linbo3-congruent 184 e_piezo; silicon 101 C/mcskimin1964.
- **abstract, shown as quoted (2)**, reading status "abstract only": si3n4-lpcvd 48 n/arbabi2013_1550, 60 dndT.
- **report, shown as calculated (2)**, basis `measured` to a fit: structural-steel 31 E, 55 nu.
- **Terms:** copy `licence` of each of the 76 sources from `library-sources.yaml` into the `licence` field of the source (now empty for most).
- **Local references:** `read` and `via` fields name other projects and cache folders; use plain words.
