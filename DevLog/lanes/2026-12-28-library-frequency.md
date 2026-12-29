# Library values at the frequency of the study, and a look at the plots of models with several studies

Plan (2026-12-28, before the code)
- [x] A driven study gives its frequency to the library; several frequencies of a wave: one value for each.
- [x] Modes: the value at the search frequency, with a note.
- [x] An own value of the model wins.
- [x] List of the published models whose material values move, before anything else.
- [x] Tests against closed forms.
- [ ] plot-check over the models with more than one study.

Log
- 2026-12-28 19:01 PST: code in `packages/physics/src/prepare.ts` and `common/missing.ts`. The only library values over the frequency are permittivity and loss tangent of `bt-hl832nx` (1, 5, 10 GHz). Two models use this material: `die-warpage-3d` (no electric part) and `tapered-slot-antenna` (own values).
- 2026-12-28 19:01 PST: `packages/physics/test/library-frequency.test.ts`: guide filled with the laminate at 4, 7 and 10 GHz against exp(-gamma L); the value of the first frequency would miss by more than 5e-3, the run is within 2e-3. Filled box: modes next to 5 and 7.5 GHz within 3e-3.
- Limit: a material has no field for a frequency of its own; only `override` states one. Solvers other than the waves read their materials once, so several frequencies with such a value are refused with the reason.
- 2026-12-28 19:12 PST, pause: material values and notes of all 286 models compared before and after the change: none differs. `pnpm check` and the tests of the touched parts pass.
- plot-check: 46 of the 133 models with more than one study looked at, 0 with a fault. Stopped before `ln-film-gapped-electrodes`.
- Left: the other 87 models; web tests once; pull request with base main (the branch holds batch-0223a and gaps-6).
- Next command: `nice -n 10 node apps/web/scripts/plot-check.ts ln-film-gapped-electrodes ...`, load at or below 30. List of the models, results so far and scripts: `logs/handover-20261228/gaps-7/` in the main folder (`multi.txt`, `plots.txt`, `plots.sh`).
