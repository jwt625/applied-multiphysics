# Audit of the dashboard filters release, 2026-12-26

Independent. Baseline: HEAD a2888de. Written 2026-12-26 15:44 PST. Verdict: ready, no blockers, provided `Landing.svelte` is committed in its release version (below).

## Release version of one file
- `apps/web/src/lib/landing/Landing.svelte` line 71 of the working copy links to `/materials`. The release version leaves that line out; nothing else differs. Saved as `<scratch>/audit2/Landing.release.svelte`, with `Landing.release.patch` against HEAD (applies cleanly).
- No other file on the list has Materials lines. Changed in the working copy only for Materials, so not in the release: `scripts/base-check.ts`, `src/lib/workbench/Settings.svelte`, `src/service-worker/index.ts`, `static/_headers`, `vite.config.ts`, `.gitignore`.
- Also left out: `apps/web/scripts/.x` (empty stray file).
- 60 files. List and hashes: `<scratch>/audit2/release-files.txt`, `release-sha256.txt`.

## Should fix, not blocking
1. `sims/pzt5a-disc-resonances.yaml` opens at 400 kHz on the sixth radial resonance. The exaggerated shape has scalloped edges and reads as a different part; the 3D view states no deformation factor. The first table row is the 50 kHz resonance, whose shape is a plain disc. Agree with the builder: start at 50 kHz, check the plot step, new preview.
2. Absolute limits without a unit beside errors in percent: the coil sensor shows "+14.1", limit "0.2", pass; the heated plate shows errors above 100 % with limit "0.7", pass. The numbers are right, but they read as failures. Write "0.2 points" and "0.7 ksi".
3. MEAS-017 grades 17 measured resonances, but Table 4.1 of the thesis (p.126) lists more, among them radial resonance 12 at 639.2 kHz and thickness modes at 893.5, 936.5, 972.1 and 1003 kHz. The case does not say so. Resonance 12 was simulated in the frozen run at 634.7 kHz (-0.7 %), so no miss is hidden. State the selection.
4. MEAS-020 "Cause open": the pool record says the authors' own closed-form solution misses the same point (4.39 against 3.5 ksi) and is within the limit at 35 of 36. The case names only the strip formula (11 of 36). Add it.
5. Example types: `cpw-sapphire` is "Textbook problem" only through an ungraded value; `micro-coax-lgeom` through a target this model does not compute. Both should be "Analytic solution" only, unless the coaxial formula itself is meant.

## Minor
- "Measured" excludes ungraded comparisons, but "Published simulation" (`si-grating-coupler-2d`) and "Analytic solution" (`nafems-t1-hotspot`) include them.
- `membrane-air` has type "No reference" and result "Not graded", whose tooltip says "Compared".
- The Physics filter has one field per model: the heated plate is under Multiphysics, not under Heat transfer or Structural mechanics.
- The table rounds uncertainties to two digits: 355 N/mm shows as 360.
- MEAS-021: loads and end rotations at one moment were measured and simulated but not compared; the case says so.
- The lane log cites DevLog-082 and the Materials pages, which are not in the release. It names no private record.
- `eval/cases/c/WO-72.yaml`: confirmed. S11 and S21 come from an eigenmode expansion on a numerical grid (`validation/driven/mmi_eme.py`) but have `form: closed_form`; `solver_ref` fits. Reciprocity, energy and symmetry are exact. The site shows "Another solver"; `test/filters.test.ts` carries an exception for it.

## Geometry recheck
- MEAS-018, 019, 020 (Curtis, Kukkadapu, Heldenfels) and MEAS-017 (Guo): no geometry fault, no number affected. MEAS-021 (Yang) was not rechecked there.
- Already public, not changed by this release: MEAS-009 (micrograph gap 5.5 to 6.2 um instead of 7 um gives 2.76 to 3.28 V and 1.59 to 1.89 V, so "no single unknown input closes the gap" needs review); MEAS-016 (finger taper explains part of the high quality factors, "cause is open" needs review); MEAS-004 (curved pillar, no verdict change).

## Checks
- Clean tree (HEAD plus the list): web type check 0 errors; tests web 163, eval 111, spec 65, no failure; production build; private check clean without the Materials folders, and it fails on a planted text; base-path and content-policy check 27 of 27. Its first run stopped at the end because `logs/` did not exist in the fresh tree.
- Smoke: 23 of 23 measured models and the landing pass.
- Five cases rerun: all 65 values and verdicts equal the records. MEAS-020 exits with 2 because of its known miss.
- Against the frozen runs: MEAS-018 to 021 equal in measured value, limit, grading and verdict; simulated values within 1e-10. MEAS-017 uses another mesh: largest difference 5e-4, verdicts equal. Uncertainties agree with the pool records.
- Read against local copies of the papers: Table 4.1 and part of Table 4.3 (Guo), both inductances, the response values, the Yang inputs and DOI. Stresses and stiffnesses read from figures were compared with the pool record only.
- Text overlap of seven words or more with the papers: titles and author names only.
- Example types: all 73 non-measured models read against case references, sims headers for those without a case. The 23 measured ones follow the records. Counts add up to 96 for physics, dimension and result.
- Filters in the browser: counts equal the data, OR within, AND between and with the search, URL round trip, unknown values dropped, other parameters kept, Clear, Escape, arrows, Space, Enter, click outside, 360 and 390 px, model picker.
- No case ids in landing or opened workbench text and tooltips, no emoji, no local paths, no private names in files or build. The 65 other cases are unchanged.

## Not checked
Full test command of every package (unchanged from HEAD), Play views, non-measured models in the smoke script, a real touch device, browsers other than headless Chromium, stresses against the figures, the hosted build.
