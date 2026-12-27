# Audit of the measured-examples release, 2026-12-26

Independent, read-only. Baseline: HEAD adfc765. Written 2026-12-26 14:46 PST. Verdict: release after the two blockers below are fixed.

## Blockers
1. MEAS-003 drops two frozen misses. The blind run graded the 1/e times of the doped-silicon heater (50 % limit): rise 3.42 us against 2.2 us (+55 %), fall 3.42 us against 2.0 us (+71 %), both misses. They are absent from the case targets and from `eval/measured/MEAS-003.json`, and are named only in a case note as "context only". The dashboard therefore shows the doped-silicon model as "2/2", "all within limit". Fix: add both as graded rows (pending if the harness cannot compute them) and name the misses in `known_issue`.
2. `.gitignore` line 35 names a record held in the private set (the `K2/...2024*.yaml` pattern). Remove the line and its comment before the commit.

## Should fix
1. MEAS-002 was not blind (its RESULT.md says the answers were read before the setup), but neither the case nor the record says so. MEAS-004, 009, 010, 011 and 016 say so in the case notes only; no record carries it, so the site never shows it. The info popover says "The limits were fixed before the run" for all.
2. MEAS-013 and 014: Young's modulus comes from the authors' lengthwise resonances of bars of the same sets. The absolute lengthwise frequencies of MEAS-014 are not independent; only ratios and overtones are. `known_issue` is null in both. MEAS-015 has the same relation for the shear modulus.
3. `permittivity: optical` ignores absorption: library gold at 1 um gives eps_r = +0.0517 (n^2) with no warning; n^2 - kappa^2 would be about -47 for n = 0.2, kappa = 7. It should refuse a material with a non-negligible kappa. No released model uses such a material with it.
4. `rankModes`: a degenerate pair split by the mesh (1e-4 relative) and mixed by 0.3 rad is returned as one mode, score 0.91, `clear: true`; the default degeneracy tolerance is 1e-6. With 1e-3 the pair is found, score 1.
5. The served candidate tree contains the uncommitted packages/materials, materials/observations and two material files. Build and deploy from the list here, not from that tree.

## Minor
- MEAS-009: the figure locators are swapped (Fig. 3a is 13 mm, Fig. 3b is 7.5 mm).
- MEAS-014 note "Reported only, as in the earlier run." says nothing to a reader.
- `rankModes` with a partial `density` map gives the unlisted domains weight 0 silently.
- A static field solved with a single mode would still be labelled normalized (the rule needs more than one step). No such model in sims/.
- The landing page shows two case ids in existing titles (EM-04, WO-02) and one in an existing tooltip; none in the measured models.
- Comments cite DevLog-082 and DevLog-079, which are not in the release.

## Release list
153 files: .gitignore 1, apps/web 78, eval 33, packages/eval 5, packages/physics 16, packages/post 3, sims 17. Exact list: `<scratch>/release-audit/release-files.txt`. packages/spec has no change.

Left out: DevLog (all changes), materials/observations, packages/materials, both material files, references, tools, new sims of the 16 further papers, HOWTO-reproduce.md (depends on unpublished files), packages/eval/src/repro and its test. Nothing on the list imports repro. Read, not run: repro `check` reuses finished known-answer solves whose file name does not include the engine or material version, so it can pass on stale numbers after a fix.

packages/materials, linbo3-congruent and litao3: not needed. Not self-contained: without materials/observations one of 64 tests fails (rii entry list). The YAML change adds dndT and k only; WO-82, WO-83, CP-43 and MEAS-009 give identical values with and without it.

## Checks
- Clean tree (HEAD plus the list): offline frozen install, `pnpm check` and the web build pass. Tests, run package by package on the same files: eval 111, physics 227, post 27, spec 65, core 103, rt 16, agent 78, materials 38, geom 58, mesh 30, web 156; no failure. Physics takes 174 s and 3.3 GB. The full `pnpm test` command was not run in one go.
- Cases outside MEAS: 65 run (43 pass, 20 pending, 2 fail). All 375 targets equal the last value recorded in November. The two failing cases, WO-41 and RF-62, failed the same targets then.
- MEAS-001, 002, 004, 009, 011, 012, 014, 016 rerun: equal to the records. Limits equal the frozen runs in all 16. Verdicts equal except MEAS-003 above; argon frequencies that were graded are now for information.
- More than 60 measured values read against the seven papers available locally; all correct.
- Records: 94 pass, 10 miss, 4 pending of 108 graded measured values. Six passing comparisons with authors' calculations are counted apart. Site tags follow the records.
- Browser, own build with the base path: base-check all ok (headers, CSP, scope, reload from the service worker). Row click plus Compute gives the recorded number for seven models (LiNbO3 7 um modulator through its voltage-length product); argon and the steel shell differ by up to 0.05 %, the records being extrapolated from several meshes. Temperature shows K and voltage V in the two models checked; leaky models open on the lowest-loss mode.
- Content scan of the list: no local paths, secrets, e-mail, private content or COMSOL values. Build: no eval-private, no local paths.
- CI: ten cases 31 s here, tests about 5 min, check 20 s; inside the 15 min limit unless the runner is over twice as slow.

## Recheck, 2026-12-26 15:03 PST
Go. Both blockers are fixed; the doped-silicon model shows 2/4 with rise and fall as misses.
- Final list: 154 files (`<scratch>/release-audit/release-files-final.txt`, hashes beside it). The three packages/post files are out: nothing on the list uses them. Four files are new on the list: catalog-bc.ts, couplings/optomech.ts, and the two retitled sims.
- HEAD plus the list: offline install, check, full test command, build and base-path check (27 of 27) pass. The ten CI cases, RF-01 and CP-06 equal the last records; MEAS-003, 008 and 010 equal theirs.
- DevLog-082, the lane logs and this audit stay out: they refer to the private set or to unpublished documents.
- Minor: on a phone the Result column of the doped-silicon table is cut off at the right edge.
