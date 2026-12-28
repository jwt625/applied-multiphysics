# DevLog-091: accuracy grades

Started 2026-12-27 18:25. Branch `accuracy-grades` on main 498ad55.

Owner, 2026-12-27: "why are so many ones with literature references not graded? Grade the relevant metrics (eigen freq, coupling rate, tuning/actuation efficiency etc.) by accuracy to 1e-1 (orange), 1e-2 (yellow), and 1e-3 (green)."

## Plan
1. **Rule**, one pure module (`apps/web/src/lib/library/accuracy.ts`). Error = |simulated - reference| / scale; levels 0.1 % green, 1 % yellow, 10 % orange, worse red with the error printed. Scale = |reference|. Exceptions read from the data: an absolute temperature counts from the lowest surrounding temperature the model states (air, cold side or start), from 0 degC only without one; a reference of zero uses the largest reference of the same quantity. dB and phases are taken as printed.
2. **Levels are computed when shown, never stored.** A value that moves to another level is a failure of the browser smoke and of `compared-models.ts --levels`; measured cases are covered by the regression set, which reports every move above 1e-6. No fixed distribution in a test: it would break with every new example.
3. **Rows that count for a model:** those compared with limits set beforehand; a model without any counts its informational rows. The detail tab gives every row its level. Repeats of a setup that is not the measured one (variations) and rows without two numbers have no level.
4. **Missing values:** a script runs the evaluation cases of models without stored values and writes the rows (value, reference, unit, kind of reference, source). New cases where a formula or a published value exists. Nothing is typed into the interface.
5. **Setup differences** and **reasons for no grade** are data, one short line each. Models compared only with a private calculation stay "not graded": "compared privately, no published reference"; no difference and no level of those is published.
6. **Interface:** tag with a count per level on cards, picker, hover card, tabs; filter by the worst level; orange token; legend text. Pass limits stay in the detail tab and in the evaluation.
7. **Checks:** unit tests, `pnpm check`, full suite, previews, quick smoke, pictures at 1440 and 390 px.

## Progress
- 2026-12-27 18:28 Rule module drafted; distribution over the existing records counted (below).

### Distribution before the interface change
| values | 0.1 % | 1 % | 10 % | worse |
|---|---|---|---|---|
| measured records, with limits | 65 | 81 | 226 | 179 |
| measured records, all | 90 | 118 | 342 | 234 |
| formulas, benchmarks, solvers, with limits | 62 | 14 | 1 | 1 |
| the same, informational | 11 | 5 | 1 | 1 |

By model (117 of 179 listed have stored values), worst level: 27 / 15 / 23 / 52. 62 models have no stored value: 31 of them pass an evaluation case whose numbers were never stored.

- 2026-12-27 18:29 Interim distribution reported. Coordinator's adjustments: (1) a temperature counts from the ambient, sink or starting temperature that the record or the model states, from 0 degC only without one, and the hover names the base; (2) informational rows of a model with limits are left off the card, but its hover states how many there are and their levels; (3) small reflections and nulls in dB also state the absolute difference in dB. Report needs a table of all red models: largest error, kind of reference, known cause. Privately compared models are graded by a formula alone where one exists.
- 2026-12-27 18:54 Sources, rows and interface done:
  - 24 comparisons made for the library (`eval/cases/b/LIB-01` to `LIB-25` without 18, written by `validation/accuracy/build_cases.py`): exact solutions computed in `validation/accuracy/references.py`, published values with source and location. No limit, because the results were known.
  - Rows of these and of the evaluation cases whose numbers were never stored come from harness runs: `compared-models.ts --cases`. The value on the mesh the model opens with is taken. Rows that existed before did not move. Left out by rule: references of zero, a value against itself, a second evaluation of the same quantity, the error norm of another code on its own mesh, one bound given as a value.
  - Bounds: a value between two calculated bounds is compared with the farther one. If that is worse than 10 % there is no level, and the reason states the distance of the bounds.
  - A point solved with the clamped and the unclamped crystal is one value, the worse.
  - Privately compared models: slow strip, egg, glass disc with wires, quarter-wave layer and wedges have an exact solution or a coupled-wave calculation and are graded by it alone. Block with two strips, beam with blocks and the splitter used both ways have none and stay without a grade. The references of the thin nitride strips and of the strip group index are own open calculations (`validation/`), checked in the files.

### Distribution after
| values | 0.1 % | 1 % | 10 % | worse |
|---|---|---|---|---|
| measured records, with limits | 65 | 81 | 226 | 179 |
| measured records, all | 90 | 118 | 342 | 234 |
| formulas, benchmarks, solvers, with limits | 145 | 34 | 10 | 1 |
| the same, without a limit | 60 | 11 | 15 | 7 |

By model, worst level: 60 / 24 / 29 / 56, and 10 without a grade (before: 27 / 15 / 23 / 52 of 117, 62 without).

### Open
- 12 stresses of the heated flat plate are smaller than the uncertainty of their measurement (0.1 to 0.4 against 0.5 ksi) and show as 100 to 280 % off. The rule for values near zero does not reach them (they are above 1 % of the largest stress), and the uncertainty does not change a level. A rule "a reference smaller than its own uncertainty counts as near zero" would change only these and 5 values of two other models.

- 2026-12-27 19:22 Checks: `pnpm check` 0 errors; full suite passed except the README count of cases, corrected, then the web suite again 350 of 350; build and previews script exit 0 (it also drew pictures of 8 helper models that the library does not list; not kept); browser smoke: quick set, all interface checks, and 32 models with their accuracy levels, no failure. Pictures looked at in 1440 and 390 px: cards, hover card, filter, legend, model list, both tables.
- 2026-12-27 19:31 PST: independent audit: LIB-18 (lithium niobate plate) withdrawn before the release. Its search is centred on the formula value and all 20 modes lie within 0.3 % of it, so the grade was given by the setup. The model is not graded and says why. The other references were recomputed and hold; LIB-11 and LIB-12 could not be confirmed by a third solver.
- 2026-12-27 19:40 PST: audit, second point: a reference below 1 % of the largest of its series was measured on that largest one; small diode currents (0.28 and 0.22 % off) came out green. Now only a reference of zero is. Distribution above counted again after both corrections. Open for the next version: the workbench table shows the error of temperatures against 0 K, two assumed zeros of the pin-loaded hole are graded.
