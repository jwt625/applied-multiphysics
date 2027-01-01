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
- [x] Array and import of an outline (step 4 below).

### Steps to build a model by hand (`scripts/build-by-hand.ts`, 1440 px)
| Trial | Before | With tables | Goal | Lists typed as code | Numbers against the original |
|---|---|---|---|---|---|
| C `beam-with-blocks-bands` | 237 | 243 | 200, missed | 3, now 0 | 12 compared, 0.0 % |
| B `si-grating-coupler-2d` | 302 | 302 | 260, missed | 1 (3845 characters), now 0 | 26 compared, 0.0 % |
| Grating from slab, groove and array | - | 322 | none set | 0 | 26 compared, 0.0 % |

- C has more steps than before, because one list typed as code counted as one step and four cells count as four. Its run ends with FAIL, because the script allows 240; the limit was not changed.
- The grating with an array takes 20 steps more than the pasted outline, because parameters and shapes are entered one by one. After that, 30 to 60 periods is one edit; it meshes and solves. Its own limit in the script is 340, the same as B.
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

### Step 4: array and import
- Array form: input (only shapes that can be repeated), count, step with 2 or 3 fields. "Repeat" in the row of buttons of a shape adds an array with 2 copies one width apart; later uses of the shape (tools of a difference, layers) move to the array.
- Names inside copies follow a rename (`bnd:teeth.3.core.top`, `dom:teeth.3&core`) and stay when the number of copies changes. A pick takes one copy ("array1, copy 3"); "All copies" takes the whole row.
- Handle on the step in 2D pictures and sketches; it snaps the step, not the place of the copy. No handle for arrays of combined shapes and for boxes and cylinders; a formula in the step makes it grey with the reason.
- Import outline (Geometry, "From elsewhere"): pasted points, SVG or DXF, or a file. The unit is asked every time, a unit named in the file is only shown. Preview, choice of outlines, what was left out and notes as plain text. One import is one Undo.
- Tried on three files in `apps/web/test/outline-files/`, written by hand after the documented formats. No file saved by a real program was tried.
- Reader (`packages/geom`, not changed here): old DXF POLYLINE entities are listed as not read, and a closed LWPOLYLINE gets the note that its last point was left out though it was not.
- 2D band structures from the start page take `permittivity: low-frequency`. The notes beside the materials were run again for this choice (40 materials, 0 faults); silicon and thermal oxide need no typed value any more. The other notes were taken over unchanged.

### Checks, 2026-12-31 14:26
Type check 0 errors; web tests 597 of 597; agent tests 79 of 79; `draw-check.ts` at 1440 and 390 px and `pick-faults-check.ts` at 1440 px pass. Interface smoke 15 of 16: the check of the controls failed because a source file was edited during the run; repeated alone it passes. Trials B and C ran before the last small edits (grid below the axis numbers, selection field) and only at 1440 px. The Play checks and the solved models of the smoke were not run.

### Checks of step 4, 2026-12-31 15:09
| Trial | 1440 px | 390 px | Limit of the script | Numbers against the original |
|---|---|---|---|---|
| B `si-grating-coupler-2d` | 302 | 344 | 340, 380 | 26, 0.0 % |
| C `beam-with-blocks-bands` | 243, over the limit | 279 | 240, 280 | 12, 0.0 % |
| Grating with an array | 322 | 365 | 340, 380 (new trial, same limits as B) | 26, 0.0 % |

Type check 0 errors; web tests 607 of 607; agent tests 79 of 79. `draw-check.ts` and `pick-faults-check.ts` at both widths, `keep-check.ts` and `start-check.ts` pass. Interface smoke, four parts: 16 of 16. After the trials only the notes beside the materials and the wording of an import error changed. The Play checks and the solved models of the smoke were not run.

### Repairs after the audit, 2026-12-31 15:33
Each was reproduced first. The new tests of 1, 4 and 5 failed on the code before; 2 and 3 were measured and read on it.
1. A paste of names into a table lost its first line: any plain word counted as a column head. Now a first line is a head only when it names the columns of this table, or stands as words over columns of numbers; over words, in doubt it is a row. A head, empty lines and columns that were left out are told above the table.
2. Reading many outlines froze the page (4,000 squares 0.6 s, growing with the square of the number). Outlines are sorted by area and compared by their bounds first. One import takes at most 500 outlines and 20,000 points together. Measured in Node: 500 squares 3 ms, the worst text tried within the limits 0.46 s (four combs of 4,990 points), 250,000 squares refused after 0.2 s. A model of 500 squares takes about 80 ms per edit in the browser, one of 1,000 about 160 ms. The dialog lists 30 outlines and counts the rest.
3. The unit "mil" was offered and always refused; it is out of the list. A test reads, checks and draws an outline in every unit that is left.
4. A sketch of a 3D model that no layer uses is a note in the list and in the messages, and leads to the layers. It is a note, not something missing, because the study is solved without it; the check mark beside Compute becomes the sign for a note. It holds for drawn shapes and for those added with "+", which main does not tell either. No model of the library gets such a line (test over all of them).
5. Esc breaks the drag of a handle off, of shapes and of cut lines: the operation is dropped from the record (`drop` in `packages/spec/src/oplog.ts`), and what could be redone still can be. Cut lines share the code but were not tried in a browser. The message about a count of 2.5 has no stray 1 any more; the same text served all numbers without a unit.

Checks: type check 0 errors; web tests 611 of 611, geom 90, spec 77, agent 79; `draw-check.ts` and `pick-faults-check.ts` at 1440 and 390 px, `open-items-check.ts` at 1440 px. The last had one line that still expected the words from before the start page; its text was brought up to date.

### Everything that can be created is in the menu of its row, 2026-12-31 16:03
Owner, 2026-12-31: drawing was not found in the "+" menu of Geometry. Rule: all tools and nodes that can be created stand in the right-click menu of the tree row where the result appears, and in "+" of that row. One list (`apps/web/src/lib/state/tool-entries.ts`) serves the right-click menu, "+" and "Add to ..." of the settings. What cannot work is grey with the reason.

| What makes an entry | Row | Before | After |
|---|---|---|---|
| Draw outline, rectangle, circle (toolbar) | Geometry | in no menu | first group |
| Import outline | Geometry | "+", right click behind "Add" | both, directly |
| Shapes by numbers | Geometry | "+", right click behind "Add" | both, directly |
| Repeat | a shape | right click, settings | the same |
| Parameter, material, physics, conditions, couplings, mesh size and refinement, studies | their rows | "+", right click behind "Add" | both, directly |
| Parametric sweep (form in the settings) | Studies | always grey, with a pointer to the form | opens the form |
| Draw a cut line, click a cut point (toolbar) | Datasets | in no menu (the types by numbers were) | group "From the picture" |
| Repeat cells, revolve, mirror on the shown plot (toolbar) | Datasets | in no menu (the types by numbers were) | group "From the picture" |
| Cut plane, edge, join, solution | Datasets | "+", right click behind "Add" | both, directly |
| Pin the clicked points (table of the probes) | Evaluations | in no menu | group "From the picture" |
| Evaluation groups and items, tables, plot groups and items | their rows | "+", right click behind "Add" | both, directly |
| Save the quick view as a plot (toolbar) | Plots | in no menu | group "From the picture" |
| All of the results | Results | no "+", "nothing goes under this row" | all four folders, each under its name |

- No entry of the tree, so not listed: section, slice, isosurfaces, contours and deformation of the quick view (view only; "Save the quick view" keeps contours), saved camera, the mark at a probe, layers of an extrude and points of an outline (rows of a table). Saving slices or isosurfaces of the quick view would need a change of that operation in `apps/web`, none in `packages/`.
- Folders list the entries first, then the actions. Rows with a name keep their actions on top, the entries follow.
- Toolbar: the word "Draw" stands beside the icons from 794 px of the picture, below that on the folded button. The other groups fold about 41 px earlier. Between 500 and 542 px (window of 1200 px) and below 376 px, fit, camera and wireframe fold into one button. Measured from 322 to 1042 px: the row never runs over.
- A 3D model of boxes and cylinders refuses drawing with the reason, in the menus and in the toolbar. Before, the tool started and the shape was refused at its end.
- Guard: `test/tool-entries.test.ts` checks every registered type, every tool, the buttons of the toolbar groups that make entries, and counts the places that write in the model; a new one fails until it has its entry.
- Checks, 2026-12-31 16:20: type check 0 errors; web tests 615 of 615, agent 79 of 79; `draw-check.ts` (new part "menu", also at 1200 and 1728 px) and `pick-faults-check.ts` at 1440 and 390 px, `open-items-check.ts` at 1440 px, interface smoke 16 of 16, trial `grating-array` at 1440 px. One run of `draw-check.ts` at 390 px broke off because the smoke, started beside it, made the development server reload the page; two full runs alone pass. The Play checks and the solved models of the smoke were not run.
