# Gaps of the workbench interface (lane, DevLog-101 wave 1)

Base: branch `ui-gaps`, release 0.3.4 with the table of parts. Owns `apps/web` without `src/lib/engine`, `CHANGELOG.md` (Unreleased), `DevLog/research/interface-coverage.*`. Not touched: `packages/core`, `packages/physics`.

## Plan
Each repair: reproduce, repair the cause, test, run `coverage.ts`, click it in a browser at 1440 and 390 px.
1. `schema/form.ts`: more forms of a value get an editor, found from the schema and not by name.
   - lists of entries: each entry has its fields, also a selection, a pair, three numbers or a real and an imaginary part
   - a choice between forms of a value (a switch or a group, a count or a list, one value or two)
   - values under names (physics, materials, properties), one row per name
   - fixed numbers such as 1 or 2 as a choice
2. Names: new entries and Rename follow the check of the file.
3. Places for sources: every place that the file can name; every kind of origin in use.
4. Material values by direction: symmetry and components, with the editors of 1.
5. Saved views: save, show, remove, for the model, the mesh and plots.
6. Leaning walls: the editors of 1 inside a layer and for the levels.

## Progress
- 2026-12-31 22:55 PST Code read. Start: 210 of 297 models have every control for calculation and results, 82 have no gap at all (the library has one model more than in the table of parts: the pulses of the sensor chip, which adds one to lists with regions, places and views).
- 2026-12-31 23:15 PST Code of all six repairs written. They were not finished one by one as planned: the clicks wait for the guard, and the next repair was written meanwhile.
  1. `schema/form.ts`, `workbench/FieldTree.svelte`, `schema/nested.ts`. A half typed entry counts as unfinished (`packages/spec/src/validate.ts`).
  2. `namesInUse` in `packages/spec/src/duplicates.ts` is asked by the forms too. Renaming a material follows into crystal axes and dispersion. Made-up names still keep clear of layers.
  3. `placesOf` in `state/notes.ts` goes into lists and groups; `state/origins.ts` has every kind of the file.
  4. `state/tensor-value.ts`, `workbench/TensorValue.svelte`. The check of a union reports the form with the right symmetry.
  5. `workbench/SavedView.svelte`, `pictureAt` in `gfx/view-ops.ts`, tool `save-view`.
  6. Table for the levels of an extrusion in `ui/table.ts`, names of levels and leaning parts in `ui/names.ts`.
- 2026-12-31 23:15 PST `coverage.ts`: 297 of 297 without a gap (from the code). All 297 files open, pass the check, and have the same text after an edit and Undo.
- 2026-12-31 23:15 PST A full run of the web tests was started outside the guard by mistake and stopped after about two minutes; 482 tests had passed. It is queued again.
- 2026-12-31 23:30 PST Full web tests: 680 of 680 pass. Clicks in a headless browser on an own server at 1440 and 390 px, one model or more per repair, screenshots looked at: entries, crystal axes, complex numbers, number of contour lines, names, origins, places, tables by direction, saved view, leaning walls and moved levels work, each with one Undo.
- 2026-12-31 23:31 PST Found on the screenshots and repaired: the word "parity" was gone from a mirror as soon as it had an entry; the name now stands first and the entries below it.
- 2026-12-31 23:32 PST Repaired: a copied extrusion gave its layers new names and its moved levels kept the old ones, so the file check refused the model (`duplicateNodePatch`).
- 2026-12-31 23:33 PST Handed back with these checks open, because the computer had too little free disk for the guard to start anything: type check after the 7 errors of the first run were corrected, `pnpm check`, site build, and clicks for the last changes (row of parity, adding a dispersion value, contour levels one by one, "all conditions" in the list of places, "Save the camera" in the right-click menu, copy of an extrusion). The full web tests ran before the last three changes; the tests of the changed operations ran again and pass.
- 2026-12-31 23:36 PST Room again: type check, `pnpm check`, build, web tests and the open clicks are queued.

- 2027-01-01 00:16 PST `pnpm check` passes (0 errors; it includes the type check of the web app), the site build passes with its private check.
- 2027-01-01 00:16 PST Clicked at 1440 and 390 px, each with one Undo: the parity row with a field added, a dispersion value for another material, a copy of an extrusion. "All conditions" is in the list of places; the script had failed on it because the assumption it used was about that place already.
- 2027-01-01 00:16 PST Correction: a copied extrusion now has levels that fit its layers, but a model takes only one extrusion, so the copy is still refused until the original is gone ("put every layer in one stack"). The line in the changelog is taken out.

- 2027-01-01 00:18 PST Full web tests on the present code: 681 of 681 pass. Clicked at both widths: contour levels typed as 1, 2, 5 and "all conditions" added to an assumption, each with one Undo. The field shows the typed list as [1,2,5].
- 2027-01-01 00:36 PST Clicked at both widths: turn the picture, then "Save the camera" in the menu of Geometry; the new direction is saved, the hidden parts stay, one Undo takes it back. Seen, not looked into: without any zooming the phone saves zoom 1.366 where the file had 2.2, the wide page saves 2.2.

## Changed in packages/spec
- `src/validate.ts`: an empty text where a number, a choice or a name is needed says "no value yet". Before, only some of these did, and the others counted as an error while an entry was being filled in.
- `src/validate.ts`: a missing key whose value can have several forms is reported as missing, not as a form that is not accepted.
- `src/validate.ts`: of several forms of a value, one with another fixed word (symmetry: cubic) is considered last. Before, a hexagonal stiffness with one component left out was reported as a wrong cubic one.
- `src/duplicates.ts`: `namesInUse` gives the names with the kind of entry that has each. The forms ask it, so the form and the check of the file cannot differ. What `duplicateIds` reports is the same.
- No file is accepted or refused that was not before; only messages and their places changed. Compared on 25 model files and 175 copies with a value emptied or removed: the check before and after gives the same verdict on all 200, 132 of them refused.

## Still typed as a list in one line (12 kinds)
Models as listed + unlisted. "Clear" is a judgement from the label, unit, example and tooltip of the field, not a test with a user.

| Part | Models | Would a normal user know what to type |
|---|---:|---|
| Frequencies of a frequency study | 53 + 6 | yes: unit and example |
| Wavelengths of a frequency study | 11 + 3 | yes: unit and example |
| Positions of a slice in a 3D plot | 29 + 0 | yes: unit and example |
| Output times of a time study | 5 + 9 | yes: unit and example |
| Fractions of a heating-up time | 1 + 0 | yes: explained |
| Rows of a pixel pattern | 1 + 0 | yes: explained, 1 and 0; drawing it would be easier |
| Copies of an array | 26 + 0 | partly: one number per direction, but the field does not say how many directions there are |
| Angles of a plane wave | 1 + 0 | partly: the field does not say that a bare number is in radians |
| Steps of a stationary path | 1 + 0 | partly: any unit, no explanation |
| Azimuthal orders of a round body | 2 + 3 | no: no explanation |
| Columns of a table plot | 1 + 2 | no: the names of evaluations must be known; no list to choose from |
| Walls of a shape that lean | 7 + 0 | no: names such as bnd:name.edge must be known; empty means all walls |
