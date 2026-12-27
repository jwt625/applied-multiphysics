# Settings panel: a tree of named groups, values in use first, 2026-12-27

Report: the Settings panel of a material (egg white of the egg model) shows some 40 empty override fields, and only below them the library values that the model uses.

## Plan

- One rule for all nodes and nesting levels, as pure functions in `apps/web/src/lib/schema/fold.ts`: shown are required fields, fields whose value differs from the schema default, fields with an issue, and fields shown earlier while the same node stays selected. The rest folds into one row at the end of its group.
- State of the folds in `apps/web/src/lib/workbench/field-folds.svelte.ts`, owned by the workbench, so that a jump to a field can open its fold. "All" in the panel header shows everything and is kept between visits.
- Materials: id, ref, then the library values in use, the other library values folded, then the other fields, then the overrides.
- Values in use are not listed by hand. The engine's own preparation of a run (`prepareRun`) is called for the physics on the domains of the material, with a one-cell stand-in geometry and a library that only notes which properties are asked for.
- Tests for the rule and for the values in use over all models; browser check at 1440 and 390 px.

## Progress
- 2026-12-27 13:10 PST: Read the panel, the schema forms and the engine's material lookup; plan written.
- 2026-12-27 13:22 PST: Built and looked at, 1440 and 390 px, folded and open: egg white and yolk, lithium niobate with library tensors, silicon with a stiffness override, a 2D wave physics, a port, a study, a mesh size, a plot item.

## How it came out

- The schema states no default values as data (only some descriptions say "default ..."), so today a field folds only when it is not set. The comparison with a schema default is in place and tested on a small schema.
- Values in use: the lookup answers for all 97 library materials of the models in `sims/`. Without a mesh, or when the engine refuses the stand-in, all library values are shown. "In use" means that the engine reads it: it may read two properties and then use one (refractive index and permittivity of a waveguide material; E and nu next to a stiffness tensor).
- Library values are now evaluated at the temperature and with the alternative set that the material states; before, always the default set at 293.15 K. A value that does not depend on temperature shows also outside the temperature it was measured at, as in a run (density of silicon read "unavailable" before).
- Older fault found on the way: a value typed into a group that does not exist yet (every override of a material without overrides) was lost with an uncaught error. `setOp` now adds the group; clearing the last value of an optional group removes it.
- 2026-12-27 13:25 PST: Final state: type check of all packages, 289 web tests, build, interface checks of `e2e-smoke.ts` (9 of 9, before a last small simplification), egg and lithium niobate models solved in the browser; a script edits, undoes and clears a value in a fold, follows an error message and an agent link to a folded field, at 1440 and 390 px.

## Second version: a tree instead of "N more"

The owner on the first version: "settings not good. Should be a clear tree instead of "xx more", and easy toggleable fold/unfold." This replaces the first two plan points and the header button "All fields".

- Form as a tree: `apps/web/src/lib/schema/groups.ts` (pure). Required fields stand alone, nested objects of the schema are groups, loose optional fields form "Options", overrides are grouped by kind of property. The registry has no such grouping, and the one of the Materials page (`atlas/labels.ts`) has no kinds for magnetic, fluid and moisture, so there is one table, `PROPERTY_GROUPS`; a test fails when a property has no kind. A group of one field is that field.
- A group starts open with a set value, a required field or an issue, and when it holds only groups ("Overrides": its kinds are seen without a click). An open group shows all its fields. A closed row says the values set, their number, or "empty".
- `workbench/FoldGroup.svelte` is the row, also for adding conditions, the sweep editor and the run state. `workbench/setting-folds.svelte.ts` keeps what the visitor folds per type of node and between visits; undo, redo, a message, a link and the agent open the way to the field.
- Switches had no way to say "off" where the schema leaves them optional (a tick or nothing). They are now "(not set)", on, off.

## Progress, second version
- 2026-12-27 13:36 PST: Rebased on main, built, looked at with 1440 and 390 px: egg white, silicon with overrides, port, 2D wave physics, plot item, study, geometry item, mesh size, coupling. A script clicks and types through it at both widths.
- 2026-12-27 13:42 PST: Final state: type check, 296 web tests, build, interface checks of `e2e-smoke.ts` 9 of 9.
