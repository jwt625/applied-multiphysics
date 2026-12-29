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
