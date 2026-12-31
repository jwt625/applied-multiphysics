# DevLog-098: tables, drawing and handles in the workbench

Date: 2026-12-31. Branch `draw-tables`, from main at release 0.3.2. Phase 3 of DevLog-089 (gaps 16 and 17, the form of gaps 18 and 19). Interface only: `packages/geom` and `materials/` are not changed.

## Plan (written 13:35, before any code)

1. **Tables.** Outline points (x, y), layers of an extrusion (thickness, sketches, divisions, name) and the points of a band path (label, k) as rows with cells.
   - A new tree operation `rows`: a list and its new rows, each with the row it came from. Names that count rows (`shape.e5`, `shape.v5`, unnamed layers `L2`) follow in the same operation, so a condition stays on its edge when a row is put in, taken out or moved. A layer that gets another name takes the names of its bodies and faces along.
   - Cells take numbers with units or formulas. Tab and Enter as in a spreadsheet, a paste of rows is one operation. Row and picture light each other up.
2. **Drawing.** Tool group Draw in the Geometry view of 2D models and of sketches of a 3D model: line and polygon, rectangle, circle. Snap to points, edges, axes, grid. Length and angle (width and height, radius) stand at the pointer and can be typed, also as a formula. A shape is one `add` operation that brings its settings; the agent has the same. A point that was snapped to keeps the formula of the point, so the drawing follows the parameters.
3. **Handles** on the selected shape: plain value, parameter, or grey with the reason. One drag, one Undo.
4. **Array and import**: the form against the section "For the interface" of the geometry work, when that is merged.

Files: `state/rows-ops.ts`, `state/formula.ts`, `state/draw.ts`, `state/shape-handles.ts`, `ui/TableField.svelte`, `gfx/DrawLayer.svelte`, `workbench/drawing.svelte.ts`; changes in `state/edit-ops.ts`, `ui/FieldEditor.svelte`, `gfx/Graphics.svelte`, `gfx/Canvas2D.svelte`, `gfx/GfxToolbar.svelte`, `workbench/Workbench.svelte`, `workbench/Settings.svelte`.

Goals: B in at most 260 steps and C in at most 200, nothing typed as JSON or YAML; tests of the operations with undo and rename; a browser check at 1440 and 390 px.

## Progress
- 2026-12-31 13:35: plan. Steps 1 to 3 built and checked by 14:15.

### What was built
- [x] Tables: outline points, layers of an extrusion, points of a band path. Tree operation `rows`; names that count rows follow (tests with undo and rename).
- [x] Drawing: line and polygon, rectangle, circle, with snap and typed values. A drawn shape is one `add` operation with `settings`.
- [x] Handles: plain value, parameter, or grey with the reason.
- [ ] Array and import of an outline: waits for the merge of the geometry work.

### Steps to build a model by hand (`scripts/build-by-hand.ts`, 1440 px)
| Trial | Before | With tables | Goal | Lists typed as code | Numbers against the original |
|---|---|---|---|---|---|
| C `beam-with-blocks-bands` | 237 | 243 | 200, missed | 3, now 0 | 12 compared, 0.0 % |
| B `si-grating-coupler-2d` | 302 | 302 | 260, missed | 1 (3845 characters), now 0 | 26 compared, 0.0 % |

- C has more steps than before, because one list typed as code counted as one step and four cells count as four. Its run ends with FAIL, because the script allows 240; the limit was not changed.
- In B the outline is one paste of 124 rows. The array will not lower this count, because a paste is one step already; it makes the number of periods one value. Most steps are parameters, eleven shapes and the entries of the results. In C steps 94 to 243 are results.

### Decisions
- At 1440 px the view toolbar had 8 px left. "Copies and full body" is folded into one button to make room for the three drawing tools; at 1600 px both are open. `e2e-smoke.ts` opens the folded group.
- Drag steps are joined for 60 s instead of 1.5 s, so that a pause does not cut a drag in two; the end of the drag closes the step.
- A snapped point keeps the formula of the point. A rectangle between a formula corner and a grid corner gets a plain size and hangs on the formula.
- The grid is drawn below the numbers of the axes.

### Known limits
- Sloped walls and the map of an extrusion are still text fields. Lists of values and wavelengths stay one line.
- No handles for the start and end angle of an arc, and none for outlines above 200 points.
- On a phone the handles have touch size and cover much of a thin shape.

### Selection field
The list of drawn names left out the ancestors of a piece, so 15 of 15 valid faces of one terminal in `chirped-finger-transducer` were called unknown. The notes about them stood beside the field and pressed its width to 0. Now the ancestors count (`namesIn` in `state/pick.ts`, test over four library models), and notes stand below the field. Left: the tag shows the name of the drawn piece (`ln.top#2`) where the model says `bnd:f1.bottom`; the tooltip has the model's name.

### Step 4, planned
From the list in the geometry work: shapes that may stand beside boxes and cylinders (`state/edit-ops.ts`), bodies in the list of what is missing (`state/open-items.ts`), names with a copy number that stay (`state/pick.ts`), rename inside `bnd:teeth.3.core.top` and `dom:teeth.3&core` (`state/edit-base.ts`), the icon `array: ['copies']` (`icons/map.ts`), an empty new array (its form). `engine/picture.ts` waits for the repair that is under way there. The import asks for the unit and shows what was left out and the notes as plain text. Copies count from 1.

### Checks, 2026-12-31 14:26
Type check 0 errors; web tests 597 of 597; agent tests 79 of 79; `draw-check.ts` at 1440 and 390 px and `pick-faults-check.ts` at 1440 px pass. Interface smoke 15 of 16: the check of the controls failed because a source file was edited during the run; repeated alone it passes. Trials B and C ran before the last small edits (grid below the axis numbers, selection field) and only at 1440 px. The Play checks and the solved models of the smoke were not run.
