# Fourth round of the workbench interface (lane, DevLog-101)

Base: branch `ui-gaps-5`, from 0.3.12. Source: gaps found while 40 models were rebuilt by clicks. More points come as the other models are rebuilt. Not touched: `apps/web/scripts/rebuild`, `packages/physics/src/driver.ts`, `packages/core`.

## Points
1. A choice greyed for a fault of another entry (`state/options.ts`).
2. Names compared instead of parts in the checks before a solve (`common/ctx.ts`, `heat/spec.ts` and sister checks).
3. No slider range for a parameter with the value 0 (`ParamTable.svelte`).
4. Bodies of a view's element condition not offered (`SavedView.svelte`).
5. Names of files, functions and options of the code in notes and messages.

## Progress
- 2027-01-01 08:56 PST Repaired, tests running.
  (1) As long as a value is missing, the check of the entries against each other and the readiness of the engine do not run. The last value sets them off, and all they say looked new. Now such a reason counts only when it depends on the choice, or, with one choice to compare, when it leads to the entry itself. The other places that grey or refuse (menus of the tree, couplings, studies of a new model, rename, delete) compare like with like or read the type alone; no change there.
  (2) New `packages/physics/src/common/parts.ts`: the bodies as the mesh will name them, from the geometry alone (kept for the last four geometries). Used by the material check of all physics, heat (conductivity and heat capacity, by study type), crystals of a solid, loss of a piezoelectric, mode materials and wave materials of the library. Names that are equal still count as before; where the geometry cannot be built, names decide.
  (3) The end that was typed stays in its field until the other one comes; a line says which is missing, or that a text is no number.
  (4) The bodies are offered once the condition is there; without one they would make the view invalid.
  (5) Reworded in physics, mesh, geom and post. Kept: names of fields that the forms show under the same name (nModes, outOfPlane, maxLayerAspect).
- For the solver lane, `packages/physics/src/driver.ts` still says "@amp/physics" in three messages. Lines to change: `no implementation of coupling type '${c.type}' in @amp/physics` to `this coupling (${c.type}) is not solved yet`; both `no @amp/physics module registered for type '${t}' (${pid})` to `${pid}: this physics (${t}) is not solved yet`. In `packages/core/src/la` failures of the linear algebra start with function names (`factorNumeric:`, `solveNumeric:`, `amdOrder:`, `cmatEig:`); a visitor sees them only when a solve breaks down.
- 2027-01-01 09:29 PST Checked: web 784 tests, physics 817, mesh 65, spec 77, post 78, geom 90, type check 0 errors. One physics test fails now and then, here and in the released state alike: "the device keeps its answer when the residual is at round-off" (`gpu-solid.test.ts`, 1 of 3 runs here, 2 of 3 there). All 297 models: the same readiness reasons for all 507 studies as the release, and the names of bodies read from the geometry equal those of the mesh. Clicked at 1440 and 390 px: axis of a cylinder without a study, range of a parameter with the value 0, bodies of a view's condition (now a list, not a text field), the chip with gold picked body by body. Before the repair points 1 to 4 were confirmed by tests against the old code, not in the page. Not done: a built site, solves of the models, the stored notes of one accepted paper run (`validation/paper-regression`, old wording kept as a record).
- 2027-01-01 09:57 PST After the audit, three repairs.
  (a) Readiness of the mode solver: one name that covers several bodies had only the first material checked. Now every material that shares a body with the name is checked, and bodies without one are named (`holders` in `common/parts.ts`). The other checks that compare bodies go over all materials already.
  (b) Emptying the condition of a view takes its bodies along, one step for Undo (`withValue` in `gfx/view-ops.ts`).
  (c) Mesh warnings say "a refinement", "the largest element size", "more cells through the layer". `plain-messages.test.ts` now also refuses keys of the mesh settings in any sentence of physics, mesh, geom and post.
- 2027-01-01 10:14 PST Checked: type check 0 errors; quick suite 349 files, 2086 tests, 0 failed (255 slow ones left out; two files at once, four pass 3 GB); web 785 tests; readiness reasons of all 507 studies as in the released state; condition emptied and undone in a browser at 1440 and 390 px.
