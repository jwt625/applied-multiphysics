# Fields with fewer steps than their solution, 2026-12-27

Task: in the thin-film modulator the line plot of the voltage was empty with "field 'V' has no step 1". Find the cause, check every model, repair it where the step is chosen.

## Cause

- The electrostatic solver numbers its solves, one per terminal, also when there is one terminal only. Its own solution then has no steps, but the field carried step 0. In a coupled solution step 0 means the first optical mode, so the voltage belonged to mode 0 only. A line plot without a step of its own shows the last mode, here step 1.
- Second fault, 2D view: the step was used as the place in the list of the field and cut to its length. In a solution where the optical field has steps 0 to 3 and the displacement 4 to 9 (GaAs disk), another mode was drawn than the one chosen, and the list named mechanical modes by optical frequencies. No message.
- Third, found by the check of all models: two point values of the thick cylinder read a vector without component, which is an error since the reader stopped taking the first component silently.

## What was affected

All 183 models, each solved on a coarse mesh, every plot group and evaluation group at every step (298 and 208). Parametric studies were not run, their inner studies were.

| Model | Before | Now |
|---|---|---|
| tfln-mzm-eo, tfln-mzm-pushpull | voltage line empty | drawn, same for every mode |
| lame-cylinder | radial displacement at A and B: error | component along x, the radial one at these points |
| gaas-microdisk-om | 2D view of a field at another mode than chosen, wrong frequency in the list | each field lists its own modes; a mode it does not have is said in words |

Six more models hold a voltage with step 0 behind optical modes (ln-on-sapphire-mzm-4um, tfln-mzm-7um-gap, nitride-loaded-ln-mzm and visible-ln-mzm-oxide-gap, these two also unclamped). Their plots did not fail; a line, point or table that a visitor adds would have. Eleven more have a temperature, current or stress without steps; these were right before.

## Repair

- Where solutions are merged (`packages/physics/src/driver.ts`): fields of a solve without steps carry no step. They hold for every step, as contract C11 says.
- `packages/post/src/store.ts`: the message names the steps that the field has.
- `apps/web/src/lib/gfx/step-pick.ts`: the one rule of the 2D and 3D view. No steps: shown always. Step missing: nothing drawn, the reason in full at the lower right.
- Check for all models: `apps/web/scripts/plot-check.ts`, about 4 min; named in the skill release-site.

## Progress

- 2026-12-27 05:26 PST: Reproduced in Node on the released state plus the patch of round six.
- 2026-12-27 05:31 PST: Survey before the repair: 183 models, 3 with an error, 0 not solved.
- 2026-12-27 05:35 PST: The same after it: 0 with an error, 0 not solved.
- 2026-12-27 05:42 PST: Looked at on the local build at 1440 and 390 px: voltage lines of both modulators, voltage map, optical and mechanical modes of the disk, a mechanical mode picked in the Modes table for each field.
- 2026-12-27 05:51 PST: Web type check clean; tests of post, web, eval and physics pass (Node 24.24.0). The new model test fails when the change where solutions are merged is taken back.

## Second part: numbers and plots of another mode

Found by the audit of the first part. All faults are older than it.

| Place | Before | Now |
|---|---|---|
| Modes table of gaas-microdisk-om | effective mass and zero-point motion of the mechanical modes 0 to 5 stood on lines 0 to 5, four of them optical modes; the line of the 1.375 GHz mode had none | on lines 4 to 9, the steps of the mechanical modes |
| `show_plot` of the agent | the mode clicked last replaced the step of the plot, without a word | the plot's own step, as after a click in the tree; both use `state/show-plot.ts` |
| Marked line of the Modes table | the mode clicked last | the mode that is drawn, also when a plot sets it |
| Tip of the message "has no step" | named the list of the toolbar, which a plot does not have | inside a plot: the Modes table or the settings of the plot |
| Far field of a driven solve | a frequency without one showed the first one stored | the reason, and at how many frequencies there is one |

Rule for numbered scalars (`rowOfMode` in `apps/web/src/lib/state/modes.ts`): `mech.meff_2` is the third mode of `mech`, so it belongs to the third step that has a field of `mech`. The solver output is as before.

Compared before and after for the 18 models that couple physics in a study with modes: the table changes for gaas-microdisk-om only.

`plot-check.ts` now also covers the fields that the view draws itself and the Modes table. With the former rules put in, it reports both faults of the disk (test `mode-rows.test.ts`).
