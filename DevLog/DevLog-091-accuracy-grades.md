# DevLog-091: accuracy grades

Started 2026-12-27 18:25. Branch `accuracy-grades` on main 498ad55.

Owner, 2026-12-27: "why are so many ones with literature references not graded? Grade the relevant metrics (eigen freq, coupling rate, tuning/actuation efficiency etc.) by accuracy to 1e-1 (orange), 1e-2 (yellow), and 1e-3 (green)."

## Plan
1. **Rule**, one pure module (`apps/web/src/lib/library/accuracy.ts`). Error = |simulated - reference| / scale; levels 0.1 % green, 1 % yellow, 10 % orange, worse red with the error printed. Scale = |reference|. Exceptions read from the data: an absolute temperature counts from the lowest surrounding temperature the model states (air, cold side or start), from 0 degC only without one; a reference of zero uses the largest reference of the same quantity. dB and phases are taken as printed (dB: changed later, last section).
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
| measured records, with limits | 68 | 83 | 231 | 157 |
| measured records, all | 94 | 119 | 338 | 208 |
| formulas, benchmarks, solvers, with limits | 143 | 35 | 7 | 1 |
| the same, without a limit | 58 | 14 | 12 | 5 |

By model, worst level: 60 / 26 / 29 / 54, and 15 without a grade, five of them new models on lithium niobate (before: 27 / 15 / 23 / 52 of 117, 62 without).

### Open
Nothing. The two rules left open here, values in dB and references below their uncertainty, were decided by the owner (last section).

- 2026-12-27 19:22 Checks: `pnpm check` 0 errors; full suite passed except the README count of cases, corrected, then the web suite again 350 of 350; build and previews script exit 0 (it also drew pictures of 8 helper models that the library does not list; not kept); browser smoke: quick set, all interface checks, and 32 models with their accuracy levels, no failure. Pictures looked at in 1440 and 390 px: cards, hover card, filter, legend, model list, both tables.
- 2026-12-27 19:34 PST: independent audit: LIB-18 (lithium niobate plate) withdrawn before the release. Its search is centred on the formula value and all 20 modes lie within 0.3 % of it, so the grade was given by the setup. The model is not graded and says why. The other references were recomputed and hold; LIB-11 and LIB-12 could not be confirmed by a third solver.
- 2026-12-27 19:34 PST: audit, second point: a reference below 1 % of the largest of its series was measured on that largest one; small diode currents (0.28 and 0.22 % off) came out green. Now only a reference of zero is. Distribution above counted again after both corrections. Open for the next version: the workbench table shows the error of temperatures against 0 K, two assumed zeros of the pin-loaded hole are graded.

## Corrections after the audit (branch `accuracy-followups`, for the version after 0.2.9)
Plan: (1) the comparison table prints the error the level rests on; (2) no level for a zero that a model assumes; (3) one result compared twice is one value; (4) look for other searches centred on their reference; (5) a second method for the thin nitride strips, or withdraw them; (6) numbers of the two undecided rules, no change.

- 2026-12-27 19:52 PST:
  - (1) `ComparedTab.svelte`: error from the grade, so a temperature counts from the surroundings in the column, the hover and the tag alike. Both tables say so in the tip of the column.
  - (2) The two values of the pin-loaded hole: the computed zero is the assumption (the place lies inside the part taken as rigid), the reference is measured. No level; the table still shows both numbers. Computed zeros that are results (multimode coupler) keep their level.
  - (3) One computed value against two references of the same standing, and T beside R = 1 - T of one case, count once, by the one further off. 8 values fewer; no model changes its worst level. The table lists every row.
  - (4) All comparisons of eigenfrequencies and mode indices were gone through, in the comparisons with calculations and in the measured records. No other search selects by the distance from its reference. The mode is taken by its number in the ordered list, by its symmetry, or by a rule fixed before the run (electric activity, coupling, volume change). Checked closely because the start of the search is near the reference:
    - Open ring: starts 0.2 % from the exact value; the other resonances lie 2.5 % away or more, the result is within 0.01 %, and the quality factor is compared too.
    - Ring of angular orders 3 to 5: starts within 0.3 %; the next resonance is 0.8 % away or more, the results are within 0.01 %.
    - Argon sphere: starts at 0.999 times the ideal value, the next resonances lie about 1 % away or more. The frequencies themselves are no independent test (the speed of sound came from them) and do not count; their ratios do.
    - Piezoelectric cube: other modes lie 0.5 to 1.8 % from the references, but the compared ones are the only ones that move when the electrodes are opened.
    - Piezoelectric disc: other modes lie closer than 0.1 % near the thickness mode; it is chosen by its coupling, and the start is the result of a wide scan, not the measured value.
    - Steel shell: one mode in the band, the next ones 9 and 19 % away.
    - Thin nitride strips: any guided mode lies between the oxide (1.4444) and 1.4521, so 1 % for the index was given by the materials; 0.1 % was not, and the loss is compared too.
  - (5) Second method for the thin nitride strips, `validation/optics/thin_strip_modes.py`: slab modes of the layers, matched on the side wall of the strip, exact along the width; it shares neither the grid nor the formulation with the finite differences. Index within 4e-6 of them in all six cases, loss 1094.70, 261.95 and 18.17 dB/m against 1094.62, 261.91 and 18.18 dB/m. Three resolutions agree to 1e-8 in the index and 4e-5 in the loss. The comparisons stay.
- 2026-12-27 20:05 PST: Checks on this branch: `pnpm check` 0 errors, web tests 368 of 368, tests of the evaluation package 152 of 152; the 51 values of the library comparisons solved in the browser, all in their stored level; browser smoke of the 8 models touched and of the interface, no failure. Before that, the complete browser smoke of the release state without failure (210 checks, 17 of them warnings: values outside a limit that is set for refined meshes). Table looked at in 1440 and 390 px.

## The two open rules, decided (branch `accuracy-rules`, for 0.2.10)
Owner, 2026-12-27: "yes, add both grading rules to 0.2.10".

1. **dB as power.** A value in dB is compared as the power ratio it stands for, 10^(-v/10) for a loss and 10^(v/10) for a gain or a transmission. The error depends only on the difference in dB; its sign follows the power. The name of the quantity gives the direction (`dbSign` in `accuracy.ts`), never the sign of the number; a test fails for a quantity in dB whose name does not say. Losses per length stay as they are.

   | quantity in dB | model | direction |
   |---|---|---|
   | Loss of a 90 degree bend (9) | bent silicon wire | loss |
   | Excess loss per S-bend (16) | offset in a silica bend | loss |
   | Excess loss of the couplers (23) | multimode coupler | loss |
   | Extinction of the stop band (4) | etched grating | loss |
   | Phase amplitude per power, relative to 10 Hz (5) | polymer heater | gain |
   | Highest coupling per coupler (1) | dual grating | gain |

   Per length, not touched: rib over a substrate, metal slot, metal-clad ridge, loaded guide, thin nitride strip.
2. **Reference smaller than its uncertainty**, counted from the same zero as the error: no level. The hover and the table say why; the table lists both numbers. 13 values: 12 stresses of the heated plate (0.1 to 0.4 against 0.5 ksi) and one drift of the titania-coated strip. In dB the zero is no power at all, so the four couplers measured at 0 ± 0.1 dB lost nothing and are compared like the others (3.5 to 6.5 % of the power). In every other case an uncertainty is shown and changes nothing.

- 2026-12-27 20:10 PST: Built. Worst level changes for three models: bent silicon wire 10 % to 1 %, offset in a silica bend off 49 % to 1 %, dual grating off 21 % to 10 %. Tags only: heated plate (off 280 % ×24 to off 55 % ×12), polymer heater (off 19 % ×2 to off 14 % ×5), multimode coupler (off 640 % ×14 to off 40 % ×5), etched grating (off 410 % to off 190 %). Distribution above counted again, also with a second script that has its own statement of the rules: the same counts for all 169 graded models. That count also showed that the row "measured records, all" had included 10 values of a variation with other inputs, which have no level; it is now without them.
- 2026-12-27 20:21 PST: Checks: `pnpm check` 0 errors, web tests 414 of 414, evaluation package 152 of 152; browser smoke of the 8 models whose tags or texts change and of the interface, no failure. Looked at: card, hover and table of the silica bend and the heated plate, in 1440 px, the table of the plate also in 390 px. The limits of the evaluation stay on the number of dB: one value of the silica bend is within 1 % as power and outside its limit of 30 %; the text behind the "i" says so.

## Models compared with another solver whose values are not published (branch `solver-levels`)
Owner, 2026-12-28: rebuilt models listed without a reference "should be another solver, and define relevant metrics to rate their accuracy/accuracies". This replaces point 5 of the plan above for models that are compared with stored results of another finite-element solver.

**Published:** the name of a quantity, its level (0.1 %, 1 %, 10 %, worse) and how many of its points lie in each level. **Never published:** a value of the reference, an error in percent, a value of ours from the comparison, the name of the product or of a file. A red tag of these models says "> 10 %", not the size of the error.

**Exception to "levels are never stored".** The values stay in a local file, so the level cannot be computed in the interface. `apps/web/scripts/solver-levels.ts` computes it from the local file with the rule of `accuracy.ts` and writes `apps/web/src/lib/library/solver-levels.json`. `test/solver-levels.test.ts` allows nothing but the listed fields, levels, counts and words without digits. A new model is one entry in the local file and one run of the script. After a change of the engine the local comparisons have to be solved again; the browser smoke cannot notice a level that moves.

**Which setup.** The reference has other dimensions and materials than the published model. Our side is therefore solved with the dimensions, materials and conditions of the reference, in the solver of the app, on the mesh of the published model (same cell sizes). A finer mesh used in an earlier comparison does not count: where one was used, the comparison was solved again on 2026-12-28. A difference that comes from the other setup of the published model is never rated as accuracy. What else differs is said beside the level. If the app cannot take the conditions of the reference, the model has the type but no level (arms on a spine: points held in a cell that repeats).

**Rules per kind**, set on 2026-12-28 after the numbers were known. One level per quantity, by the point furthest off, over all points that were compared; no point is taken out.

| kind | quantities that count | for information |
|---|---|---|
| vibration, waves in solids, bands | lowest frequency; all other frequencies; edges of a gap; resonance with the electrodes driven | |
| piezoelectric, driven | charge on the electrodes at the same distance from the resonance or away from it; strength of the main resonance; power taken in; shares of the power sent out; currents; open voltage | charge at one frequency next to a resonance without loss |
| deflection | height, tilt and largest displacement | a remainder of two large movements |
| ports, 3D and 2D waves | transmitted and reflected power or shares of it, where it is at least a hundredth of the incident; frequency of a notch | the same below a hundredth; depth of a notch; largest field at a sharp metal corner |
| antennas | reflected and radiated power, largest gain as power | as above |
| guides | effective index | |
| scattering | total scattered power, power over angle, field | |
| sound on a body | voltage, largest displacement, scattered power, strongest scattered sound as power | the two parts of the voltage, which hold its phase |
| heat | size and lag of the swing, from a hundredth of the drive | smaller swings |

- "For information" is shown and does not count for the tag of the model, as for all other models. The limit of a hundredth was also set after the numbers were known, so nothing is left out by it.
- Without a level: values that are zero but for the arithmetic (below 1e-12 of the largest), and quantities for which the two calculations do not hold the same thing. The table of the model names them.
- Fields and pictures were compared point by point for many models. They are rated only where the field is the result (glass disc, movement along the fibre).
- Every level "> 10 %" has one line on the cause: what the comparison proved, or "cause not known".
- Owner, 2026-12-28: every rebuilt model has the type "Another solver" from its first day. Without a finished comparison it shows "comparison not finished" instead of a level, never "No reference".
- Type stays "No reference": radar echo of a truck (own shape), silicon diode, membrane with air, package with moisture. They are our own examples, not rebuilt from an earlier calculation, and nothing was compared.
- The thin nitride strip over silicon is compared with our own finite-difference solver only, as before.
