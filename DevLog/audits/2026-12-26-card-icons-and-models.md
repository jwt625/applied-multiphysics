# Audit of the card icons and measured models release, 2026-12-26

Independent. Baseline: 415ce3b. Written 2026-12-26 16:54 PST. Verdict: not ready as listed. Ready as the 248 files of the audited tree `<scratch>/audit-rel7/t4`, which contains every fix below.

- List: `<scratch>/audit-rel7/final-files.txt`; hashes: `final-sha256.txt`.
- Take the files from that tree, not from the working copy: the working copy of at least ten of them has moved on.

## Blocking, with the fix
1. The listed release fails the eval tests (110 of 111), so CI would fail: MEAS-004 has a later finding that the committed record builder does not copy. Add `packages/eval/scripts/measured-record.ts` and `packages/eval/test/measured-record.test.ts`.
2. The CC0 part is missing from the list. Add `README.md` (415ce3b plus the CC0 paragraph only; the working copy has the logo), `materials/LICENSE`, `materials/observations/LICENSES.md`, `apps/web/src/lib/atlas/{export.ts,labels.ts,MaterialTree.svelte}`, `apps/web/test/atlas.test.ts`. Leave out `AtlasHeader.svelte`, `favicon.svg`, `app.html` and the brand files (logo).
3. The Measured tab shows a false heading. MEAS-025 (silicon ring): a blind, graded pass stands under "Not blind ... Not graded". MEAS-034 (chip hot spots): ungraded rows stand under "These are graded". Fix: `notBlind` in `record.ts` also needs `!t.gated`; drop ". These are graded" in `MeasuredTab.svelte`.
4. MEAS-033, 034 and 035 tell what was found after the comparison without a date. Fix: `later_findings` entries dated 2026-12-26 in the cases and records.
5. The physics icons cover the title in the closed model picker: `hot-arm-actuator` 17.7 px, `si-microheater-to` 12.5 px, `waveguide-heater-to` 0.9 px, at 1440 and 390. The corrected `LibraryPicker.svelte` is right: 70 openings, no overlap. Rows, cards, hover cards and filters have no overlap.

Also added: `validation/c/cases_ext/driven.py`, the generator of the WO-72 `solver_ref` change.

## Minor
- Card tags and filter words differ: "passed" and "measured n/n" against "All within limits"; "missed" and "measured n/m" against "With a miss"; "axisym" against "Axisymmetric". `sc-cpw-resonator-line` shows "measured 4/4" but is counted under Pending (4 values are pending).
- The error tooltip says "/ measured"; the code divides by the absolute value. This matters for negative values (folded-channel cell).
- MEAS-009 still says no single unknown input closes the gap, and MEAS-016 that the cause is open; their later findings say more.
- Headers of `sims/silicone-well-shrinkage.yaml` (does not say the geometry is not the paper's) and `sims/chip-heater-maps-full-face-cooling.yaml` (finding without a date).
- Internal wording in visible notes: "case format has no output", "this format cannot repeat them", "Known miss, not re-tuned". Temperature rises are labelled "Hot spot at ..." without "rise". Citations of MEAS-031 and 032 lack titles.
- The record test does not scan `later_findings` for internal codes.
- About 60 card titles are cut off at 1440.

## Checked
- Listed tree: type check, web tests, production build and private check pass; eval tests fail (item 1). Favicon equals the baseline; no logo files.
- Final tree: type check, web tests 181, eval tests 112, build and private check (1052 files) pass.
- Tree with items 1, 2 only: base and policy check 30 of 30; e2e smoke 18 of 18 (17 new models and the PZT-5A disc); mesh, post, physics, agent tests pass. Core, spec, geom, materials, rt tests pass on the listed tree.
- All 14 new cases (17 models) solved again: no difference, no verdict change. Verdicts and errors recomputed: no mismatch. Records against frozen runs: every reference value, limit and blind verdict equal; the blind results are the published ones.
- Filter counts equal the cards shown for every option (113 models). No horizontal scroll at 1440, 390, 360. Screenshots looked at: cards, filters, hover cards, measured models with misses, picker, Materials pages.
- Rights: word overlap against the papers held locally shows only titles and authors. No local paths, private values, secrets or emoji.

## Not checked
- Reference values against the papers themselves (only against the frozen comparison files). Text overlap for 9 of the 14 papers, not held locally.
- Base check and smoke were not repeated after items 3 to 5. Smoke does not cover older models or Play views.
- Other browsers, a real touch device, the hosted build.
- The date and content of the three findings in item 4 were checked against `DevLog/research/paper-pool/runs/GEOMETRY-RECHECK.md`, not against the papers.
