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
