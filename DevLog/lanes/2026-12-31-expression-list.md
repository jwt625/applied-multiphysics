# Lane: list of names for expression fields (2026-12-31)

Part "Expression list" of DevLog-099, gap 24 of DevLog-089: "Expressions are typed blind: no list of result names, parameters or functions".

## Plan (written 2026-12-31 18:54 PST)
1. Words and units of the result names stand beside `RESULT_NAMES` in `packages/physics/src`. The names themselves stay where they are; a test fails when a registered physics or one of its names has no words.
2. What a field may take, `apps/web/src/lib/results/expression-names.ts`:
   - Solved study: fields, components and single values of the solution in hand, with the units the engine gives. Each candidate passes the check of the model and the compiler of the evaluator before it is offered.
   - Study not solved: only names that the study surely gives (`sureResults`; changed 19:00, a name of `RESULT_NAMES` may not exist for the settings in hand), with a line that says the rest comes after Compute.
   - The kind of field decides: value on a body, a cut plane, a line or points; one value for the whole model; vector field for arrows, streamlines and deformation.
   - Then parameters, functions (`RESULT_FUNCTIONS`, `EXPRESSION_FUNCTIONS`) and constants.
   - Formula fields of the model get parameters, functions and constants only. A parameter is not offered its own name or one that depends on it.
3. The list, `apps/web/src/lib/ui/ExpressionList.svelte`, opened from the text box (`TextCommit`): button in the box or Ctrl+Space; the word at the cursor filters; arrows, Enter, Tab, Esc; a fixed box beside the field (`popover.ts`), so no panel cuts it. An insertion goes through the editing of the browser, so Ctrl+Z takes it back; once committed it is one operation of the model.
4. Hooks in `FieldEditor.svelte`, `Settings.svelte`, `ParamTable.svelte`, `TableField.svelte`, `MaterialForm.svelte`, as small as possible.
5. Test over solved library models of all physics, then a look at 1440 and 390 px.

## Fields
Result expression (the schema marks them `x-amp-expression: results`; all drawn by `FieldEditor`):
- evaluations: `expr` of point, global, integral, average, max, min (measure has none)
- 1D plots: `expr` of linegraph, pointgraph, global; `x` of linegraph ("arc" or an expression)
- 2D and 3D plots: `expr` of surface, contour, slice, isosurface, volume, line, maxmin, point, height, deformation, arrow, streamline
- datasets: none; they take quantities, so parameter formulas

Parameter formula:
- every quantity and every component of a vector in the forms of geometry, physics, conditions, mesh, studies, datasets and view ranges (`FieldEditor`)
- lists of quantities in one box (`FieldEditor`), cells with a unit in the tables of points and layers (`TableField`)
- value of a parameter and of a new one (`ParamTable`), own values of a material (`MaterialForm`)
- values, start and stop of a sweep (`SweepEditor`)

Some quantities also accept x, y, z, r and t (loads, sources, initial values). The list does not offer these there, as the task asks for parameters, functions and constants only.

## How it decides
- Solved: every field and component goes through `compileFieldExpr` with the mesh and parameters in hand; edge-element fields are left out (no value at a point); on a revolved body a mode that turns about the axis gives only `E_rphiz`. A field that some steps lack says so ("step 1 only").
- One value per step (`f_0`, `f_1`): an item of single values gets the plain name once, as the evaluator reads the one of its step.
- Before Compute: `sureResults`, the names that every solved model of that physics, study and dimension had in a sample of 189 study runs of the library on coarse meshes, 2026-12-31. Eigenmodes of solids have none, as their names depend on damping and periodicity.

## Progress
- 2026-12-31 18:54 Plan written; code of the evaluator, the check of the model and the forms read.
- 2026-12-31 19:00 Words for all types written; names that solutions had and `RESULT_NAMES` lacked were added; list, hooks and test written.
- 2026-12-31 19:06 Seen at 1440 and 390 px: one physics, two physics, modes, single values over frequency, cut line, parameters, geometry, material, table, sweep. Fixed on the way: an error when a field in use was taken away, the button of a table cell in the wrong column, Enter after a number took the first name of the list.
- 2026-12-31 19:22 pnpm check exit 0; tests: web 641, spec 77, agent 79, physics 794, all pass.
