# Library values at the frequency of the study, and a look at the plots of models with several studies

Plan (2026-12-28, before the code)
- [x] A driven study gives its frequency to the library; several frequencies of a wave: one value for each.
- [x] Modes: the value at the search frequency, with a note.
- [x] An own value of the model wins.
- [x] List of the published models whose material values move, before anything else.
- [x] Tests against closed forms.
- [x] plot-check over the models with more than one study.

Log
- 2026-12-28 19:01 PST: code in `packages/physics/src/prepare.ts` and `common/missing.ts`. The only library values over the frequency are permittivity and loss tangent of `bt-hl832nx` (1, 5, 10 GHz). Two models use this material: `die-warpage-3d` (no electric part) and `tapered-slot-antenna` (own values).
- 2026-12-28 19:01 PST: `packages/physics/test/library-frequency.test.ts`: guide filled with the laminate at 4, 7 and 10 GHz against exp(-gamma L); the value of the first frequency would miss by more than 5e-3, the run is within 2e-3. Filled box: modes next to 5 and 7.5 GHz within 3e-3.
- Limit: a material has no field for a frequency of its own; only `override` states one. Solvers other than the waves read their materials once, so several frequencies with such a value are refused with the reason.
- 2026-12-28 19:12 PST, pause: material values and notes of all 286 models compared before and after the change: none differs. `pnpm check` and the tests of the touched parts pass.
- plot-check: 46 of the 133 models with more than one study looked at, 0 with a fault. Stopped before `ln-film-gapped-electrodes`.
- 2026-12-29 17:39 PST, continued: main after 0.2.24 merged; against main only the change of this branch is left. `pnpm check` and the physics tests touched pass.
- 2026-12-29 17:57 PST: plot-check of the other 87 models: 85 without a fault, one with a fault, one not finished within 300 s (`tapered-slot-antenna`: the coarse mesh of the check has under one cell per wavelength, its own mesh needs about 7 min for 19 frequencies).
- Fault 1, `tethered-silicon-guide-cell`: the table read `em.freq`, which no solver gives, so its column was empty. Column removed; the table already names the frequency of each mode. Pictures of the card made again, unchanged.
- Fault 2, `tapered-slot-antenna` (found on its own mesh, `--coarse 1 --seconds 2400`): after the study of 19 frequencies was solved, the plot of the gain, which belongs to the other study, showed the pattern at the last frequency. Cause in the page: the plot items `farfield` and `spacings` read the solution without asking which study it is of (`apps/web/src/lib/results/plot-data.ts`). They now say that the study is not solved, like all other items. Test in `apps/web/test/unsolved-study.test.ts`.
- 2026-12-29 18:19 PST: after both repairs `tethered-silicon-guide-cell` and `tapered-slot-antenna` (own mesh, both studies) have no fault; `pnpm check` and all 524 web tests pass. Then main merged once more.
- Not looked at: the models with several studies that main has got since the list was made (`bent-tapered-steel-strip`, `fibre-into-silicon-taper`, `silicon-guide-widening`, `stretched-film-ring-in-tube`), and the 46 models of the first part again on the newer main. Parametric studies are not solved by the check.
