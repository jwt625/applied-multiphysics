# Second round of the workbench interface (lane, DevLog-101)

Base: branch `ui-gaps-2`, release 0.3.5. Sources: the open list of the first round (`2026-12-31-interface-gaps.md`) and the report of a visitor who built three models by looking at the page only. Not touched: `state/session.svelte.ts`, `lib/results`, `lib/post` (another lane).

## Plan
Each point: reproduce, repair the cause, test, click at 1440 and 390 px. Hand back after 1 to 5.
1. Faces of an extruded body in a mesh refinement: the mesh of the drawn section gets the curves below the chosen faces. No mesh of a model that solves today changes (compared for all files).
2. New: an empty model (dimension and physics). Delete of a used entry: one step takes it out of the selections; places named as in the tree.
3. Overlapping bodies while building: both drawn, overlap marked, both selectable, typed names stay.
4. Select field keeps the keyboard until Done; letters hide nothing while a field is in use; names of bodies and edges in "more"; a click in the tree adds a body; a body of several parts by its own name.
5. Hidden bodies: a line in the picture with the number and "show all".
6. New plot group: the surface that is added is drawn. New cut point starts empty.
7. One name for each physics and study kind; errors without places in a file.
8. Dispersion "on"; typed camera direction; azimuthal orders, table columns, leaning walls; hints for array copies, angles, path steps.
9. Material values before a body belongs to a physics; result names before the first solve; an existing parameter name refused at its row.
10. A plain list is shown as it is typed.

## Progress
- 2027-01-01 00:39 PST Start.
- 2027-01-01 00:51 PST Points 1 to 5 written, unit tests pass; clicks, type check and full tests wait in the queue.
  - 1: `refineInSketch` in `packages/mesh/src/stack.ts`, used for stacks and turned bodies. All 80 3D models with a refinement give the same mesh as in 0.3.5 (bytes of nodes, cells, names). A single cylinder still ignores a refinement (`packages/mesh/src/spec.ts`), not changed.
  - 2: `state/delete-uses.ts`; `emptyModel` in `state/setup.ts`.
  - 3: `engine/overlap.ts`, `engine/picture.ts`: the smaller body is taken out, meshed by itself and laid over the others, for the picture only. Overlapping boxes, parts of a layer, and three or more flat shapes had no picture at all before. Sketches of a 3D model that lie over each other are all drawn and not marked. A cylinder along x or y beside other solids is still left out and named.
  - 4: `ui/SelectionField.svelte`, `workbench/picking.svelte.ts` (`body`, `choices`).
  - 5: `hidden` in `gfx/view-state.svelte.ts`; for a result plot only when every body is hidden, since saved plots hide parts on purpose.
- 2027-01-01 01:29 PST Checks so far: clicks for 1 to 5 pass at 1440 and 390 px. The browser showed two faults that the unit tests did not: a click on a shape in the tree took nothing (the shape was looked up in the results only), and the outline of an overlap was missing in 3D on a phone (parts were not read while the view tools are closed). Both repaired. Tests: packages/mesh 64, packages/geom 90; 297 files open and are written back unchanged, and their pictures have the same mesh as in 0.3.5; coverage 297 of 297.
- 2027-01-01 01:35 PST Added at the request of the coordinator: no warning colour for a stiffness when E and nu are given; components that a new symmetry leaves out are named (under the tree, beside the form where the tree does not show); the settings of Geometry and Mesh have the camera only under "Saved view", the menu of the tree keeps it; Rename from a row's menu shows the tree on a phone. `tensor-value.ts`, `TensorValue.svelte`, their test and `slow-tests.json` start from the lines of release 0.3.5. New test files have their times in `slow-tests.json`.
- 2027-01-01 02:45 PST Final checks for points 1 to 5 and the four additions: type check 0 errors, site build passes, 695 web tests pass, clicks at 1440 and 390 px pass. Points 6 to 10 not started.
