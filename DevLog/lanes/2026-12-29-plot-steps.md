# Lane: modes, frequencies and times of saved plots (2026-12-29 22:27)

Question of the owner: the mode list of a saved plot was locked, said "set by the plot", and the setting was called "steps". Asked for: the list works, a better name, a locked control leads to its setting, arrows and keys.

## Built
- `gfx/step-list.ts`: name (Mode, Frequency, Time, else Step), entries from 1, next and previous stored step, key test, line plot at a step, patch for "Save in plot".
- `gfx/StepPick.svelte`, `StepSaved.svelte`: arrows and list; "Mode 1 shown, 7 saved", Go back, Save in plot. Used by the 2D/3D view and line plots.
- The chosen step goes through the existing override of the saved plot's evaluation; there is no second path. While one evaluation runs, only the newest wanted step waits.
- `ui/StepField.svelte`, `ui/step-form.ts`: the `steps` setting. Unusual forms stay as text; opening writes nothing.
- Field, Component, Part, Map, Range, Scale and Contours of a drawn plot lead to the setting (selected, unfolded, focused, marked for 2 s).

## Decisions
- Keys: [ and ]. They do nothing while a text field, a list, the YAML editor or a dialog has the focus, and stop at the ends.
- In a split view the keys belong to the 2D/3D view unless the focus is in the line plot.
- "Save in plot" keeps the by-value form when the plot has it.
- A shared link opens a saved plot at its saved step. Headline values and tables keep the steps they state.
- The Modes table counts from 1, so that its numbers match the lists. The model file still counts from 0.

## Checks
- `test/step-list.test.ts`; `scripts/e2e-steps.ts` (part of the interface smoke, 1440 and 390 px).
- Looked at: clamped-ln-drum, line-between-capacitors, straight-heater-step, aln-stack-overtones (line plot), nafems-t3.
