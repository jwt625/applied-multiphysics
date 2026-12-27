# Audit: 18 more papers, logo, model tree icons (2026-12-26)

Independent audit of the second release of the day, on a clean tree from commit 0332fd1. The auditor built none of it.
Scope: cases 036 to 053 (18 papers, 25 new models, 17 with cards), logo, tree icons, one set of result words, dated later findings, text corrections in cases 009, 016, 020, 021, 022, 029, 034, 035.

## Faults corrected in the release tree
1. `eval/cases/b/MEAS-046.yaml` line 191 and `eval/measured/MEAS-046.json`, `known_issue`: the run says that 11.7 pm/mW was remembered and turned out to be a graded value. The page said so only in the tooltip of one row. Now in the open: "Not strictly blind: ...". This was a blocker.
2. `MEAS-045`, `known_issue`: the assumed detector filter of the second calculation was only in the later finding (tooltip and "i"). One sentence added.
3. `MEAS-053`, `known_issue`: "A uniform beam formula passes too, so this case checks the inputs, not the solver" added; it was only behind the "i".
4. `MEAS-039`, `known_issue`: the two remembered values are now called "Not strictly blind", the wording used elsewhere.
5. `README.md`: release version with logo and counts (below).

Corrected in the tree only: eight files (case and record of 039, 045, 046, 053) and README.md. They must be copied to the working copy.

## Numbers in README.md, each counted by a script in the clean tree
| Number | Value | How |
|---|---|---|
| Cases | 168 (a 29, b 73, c 66) | files in `eval/cases/` |
| Measured cases, papers | 53, 51 | records in `eval/measured/`, distinct DOI |
| Models compared with measurements | 57 | cards under the filter "Measured data"; 65 models in the records, 8 of them helpers without a card |
| Library cards | 130 | cards on the built page and landing smoke test |
| Within limits, miss, pending | 335, 79, 4 | graded values of all records |
| Compared with calculations | 7 of the 335 | `reference` is not `measured` |

Case 049 (visible-light modulator) counts as 7 points, 4 within: a point needs both sets of crystal constants, as on the site. Counted by row it would be 10 of 14, and the totals 341 and 80.

## Checks
- List: the builder's 157 files are exactly the difference to the commit. No import of `packages/post/src/modes.ts` or `packages/eval/src/repro`; both absent. The 95 icon files and `map.ts` are already in the commit, unchanged; every file is named in the map; the only new part is `Tree.svelte`, covered by `icons.test.ts`. The edits of Landing, Play and RtPanel are only the logo (and later the GitHub mark).
- Frozen runs: all 18 records against the blind attempt: 142 graded values, every reference value, verdict and limit equal. Largest difference 2.6e-3 (case 043), explained in its notes. Every key was opened after the freeze, except case 048: its third attempt was frozen after a crashed comparison had opened the key; its values are identical to those of attempt 2, frozen before. Published for case 045 is blind attempt 2, not attempt 3.
- Older cases with changed text: only text changed in the five records; no value or verdict.
- Models: against the frozen inputs only the `# eval:` line, plot order and added evaluations differ. Eleven models were written after the run and have no frozen file of the same name (eight step, mode and unclamped helpers, the coupler, the polymer heater, the aluminium plate). Four of the helpers were compared with their main model: only crystal constants, studies and evaluations differ. The others are covered by the equal results only.
- "Assumed (remark):": 26 models read, no wrong or cut text; one model uses the form.
- Solved again on the command line: 12 cases (036, 037, 040, 041, 043, 045, 046, 049 to 053), 17 of the 25 new models and the steel bar, with the paired and all fitted ones. 83 of 83 graded values identical to the records.
- Fast evaluation set: 10 of 10.
- Gates: types 0 errors; web tests 189 of 189; package tests 784 of 784; both builds; private check clean; base path 30 of 30; content scan clean.
- Browser: 28 models meshed and solved, landing, controls and 6 Play views pass. 130 cards at 1440, 390 and 360 px without sideways scroll; every filter option shows as many cards as it says. Measured tab of 26 models at 1440 and 390 px without errors. 4 of 7 on card, hover card, picker, filter and tab.
- Logo: 16 and 32 px, light and dark, header and phone; manifest, start address and icons resolve under the base path. Service worker, live version replaced by this one on the same address: the first visit still shows the old page and icon from the cache, the second shows the new one.
- Rights: runs of seven words against 168 local papers: only titles and citations.
- Later patch (GitHub mark, Compute opens Progress): read, applied, gates repeated. Icon from Octicons, MIT, entry in `apps/web/NOTICE`.

## Smaller faults, not blocking
- On a phone Compute now opens the Progress pane and stays there after the solve; the visitor must tap "graphics" to see the result.
- After a deploy an open or returning browser shows the old site once more (service worker, by design). The live check blocks service workers and does not see this.
- Case 044: about 105 mW was remembered from the abstract; the table shows a measured 105 mW, not graded. The page does not say so.
- At 390 px four card titles are cut after two lines, at 360 px sixteen.

## On the newer commit
HEAD moved to 3e5333a while the audit ran (research tools, logs, packages/eval/src/repro, packages/post/src/modes.ts; none of the release's files). The final tree is that commit plus the release; types, web, eval, post and spec tests and the site build were run again there: no errors; web 189 of 189, eval 127 passed and 1 skipped of 128, post 27 of 27, spec 65 of 65.
