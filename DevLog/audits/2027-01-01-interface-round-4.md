# Audit: fourth round of the workbench interface

2027-01-01 09:53 PST. Independent audit of branch `ui-gaps-5` at 36f94cdc against release 0.3.12, on copies of both trees. The commit after it (550fa44d) changes one line of a release skill and no code. Nothing was repaired here.

**Ready.** No blocker. One check should be made stricter soon (smaller point 1).

## Smaller points
1. **Modes: a missing index can pass the check before a solve.** `packages/physics/src/modes/index.ts`, readiness, loop over `sel`. When a name of the physics stands for several bodies (an array, a layer), only the first material that shares a body with it is read. One copy without n, or one body without a material, is then not reported; the release refused such a model. No wrong number: the solve stops at its start ("em-modes: domain dom:row.2 has neither a refractive index n nor eps_r"). Fix (not tried): read every material that shares a body with the name, and report a body that no material covers (`covered` in `common/parts.ts`).
2. **Good choices are still greyed when a material value is missing as well.** 32 cases in the test below, 51 in the release, none new. Example: bimetal-strip, model of the solid and E of the copper both missing: plane-strain is greyed with "Cu has no E". The repair covers one missing value, not two.
3. **Choices that break the model are offered in a few cases, as in the release.** Port of three high-frequency models: "rectangular" although the port has settings of a lumped port. Also where a selection is missing. The solve is refused afterwards.
4. **View condition emptied while bodies are chosen:** the view stays with bodies only and the model reports "missing required key 'where'". Undo, or removing the bodies, repairs it. Fix: remove the bodies with the condition.
5. Mesh warnings still name `mesh.refine`, `mesh.size.hmax`, `nz` and `dz`, the keys of the model file, not the words of the forms.
6. Time: the geometry alone takes 1.5 s in clustered-hole-resonator and 0.5 s in silicon-guide-between-metal-guides; all others stay below 0.3 s. This is an upper bound, met once per change of geometry or parameter, and only when names differ. Typing with all values missing: worst 254 ms (release 282 ms).
7. A body without any material in heat is still found only by the solve, as in the release.

## Checked
| Claim | Test | Result |
|---|---|---|
| 1 | 430 lists of choices, each with the value missing alone, with a material value, with a selection; release rule beside it | no choice refused by the release is offered now; no new greyed choice |
| 2 | 297 models, 6896 comparisons with other names for the same bodies and values taken away in turn | body names equal those of the mesh in all models; reasons the same except point 1 (6 cases) |
| 2 | own shapes: two-layer stacks, fragments, unions, 2D and 3D arrays, turned and disabled bodies, geometry that cannot be built | right, or stricter than the release, except point 1 |
| 2 | materials from the library under other names, 48 models, 70 studies | same material values; two differ in one note, see below |
| 2 | solves with materials or physics named body by body | 32 comparisons in small models and 42 in models with optical modes: same numbers |
| 2 | tes-chip-pulses, gold picked body by body | passes the check (the release refused); steady and pulse: difference 0 |
| Results | inputs of 406 studies of 297 models: mesh, materials, study, parameters | 0 differ |
| Results | full solves of 11 more models (heat, solid, piezoelectric, acoustic, high frequency, moisture, modes) | difference 0, scalars equal |
| 3 | browser, 1440 and 390 px: one end, the other, text, reversed, emptied, Undo | works; a reversed range is reported |
| 4 | browser: bodies offered, taken, taken out, Undo | works, except point 4 |
| 5 | search for readers of old texts in packages, apps and tools; frozen paper records | none; the comparison of papers leaves notes out, also for moldover1988 |
| Gates | type check, web tests, build | 0 errors, 784 of 784, built |

The two different notes belong to nitride-loaded-ln-mzm and its unclamped form. In that test the names left out the part of the film inside the optical window, so it was another model; release and branch stop with the same message.

## Not checked
- Full solves of the other 285 models (only their inputs).
- Solves under other names of the larger models (125 comparisons left out for size, 2 with modes).
- Tests of the packages other than web; the paper regression itself; the known chance failure of the device test.
- Touch input; the live site.
