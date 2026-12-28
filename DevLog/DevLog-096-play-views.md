# DevLog-096: Play views, what is modelled and what can be changed

Started 2026-12-27 23:34. Branch `play-views`.

## Feedback of the owner (2026-12-27)
- The Play examples do not say what is held, loaded or insulated where. Every model needs a description of its set-up, which can stand behind an "i" icon.
- The thermal plate needs other boundary conditions to choose from: another temperature on another edge or on a part of an edge, as parameters.
- One parameter for the cylindrical cavity only scales it. Radius and height have to be independent.

## Rules taken from it
- A parameter gets a slider when it changes the shape of the answer. Pure scale factors and numerical windows stand in a folded group, Advanced.
- The list of conditions comes from the model file (type, label, settings with their present values), never from text beside it.
- Choice of a condition: the model file holds the alternatives and all but one have `enabled: false`. No change of `@amp/spec`; undo, links and the workbench work as they are.
- The heated part of the bottom edge is an embedded line on that edge and its own condition, both off by default, so the mesh of the original case is the same bit by bit. While it is on, the conditions of the edge select the other two pieces.
- A reference stands beside a number only while it holds for the present settings; else the box names the setting that has none.

## Plan
- [x] Results of all seven model files before the change kept (mesh hash, fields, scalars) and compared after it
- [x] Model files: labels, ranges, plain descriptions, conditions per edge
- [x] `play/closed.ts`: closed formulas (cavity, room, two loops, elliptical hole, slab guide)
- [x] `play/conditions.ts`: conditions in words, marks in the picture
- [x] `play/setup.ts`: per model: groups, presets, results, reference, short text
- [x] Play page: description, choices, mode chart, field on the axis, headline outside the picture
- [x] Tests, measurements, screenshots, regression, changelog

## Progress
- 2026-12-28 00:05: thermal plate and cavity ready. Results of all seven model files at their default settings are bit for bit those of before (mesh hash, fields, scalars; the plate has three more scalars from its heat balance).
- Checks in `apps/web/test/play-setup.test.ts`: heat in = heat out for every preset (below 1e-9 of the heat), three cold edges and a hot one against the series (1e-3 K, outside 15 cm around the two singular corners), all 18 cavity modes named and within 1e-3 of the closed formula at six heights, d/a from 0.73 to 3.3 (mesh of half size), presets and choices as valid patches and through a link.
- Drag, input to result, headless browser on this machine: plate about 30 ms (95 % below 50 ms), cavity about 30 ms.
- Daily regression: 11 repeated, 8 the same, 3 within the allowed difference, 0 moved.
- 2026-12-28 00:13: all six views and the three live ones done. Web tests 453 of 453. Everyday suite: 1523 run, 1 failed (`packages/geom/test/spec.test.ts`, whose provisional heat type does not know the setting `balance`); that test now leaves unknown physics settings to the test with the full registry, and all test files that name one of the changed models pass (180 of 180, slow ones included). The 175 slow tests of the complete suite were not run as a whole.
- One preset per view opened from Play in the workbench gives the same mesh and the same numbers. The rib waveguide opens there with its sweep over the slab thickness; the same answer comes from its study `modes`.
- 2026-12-28 00:21: merged main (0.2.11). Drags of the other views, input to result, headless browser, while the complete test suite was running beside it: hole 45 ms (95 % below 60), height of an elliptical hole 71 ms (155), distance of the coils 55 ms (91), room 16 to 19 ms (33). Rib waveguide: 301 ms for the slab thickness (10 previews in a drag of about 3.5 s) and over 1 s for the width (2 previews).
- The three live views run at 60 frames a second at 1440 and 390 px, take a drawn wall, and show their description.
- 2026-12-28 00:32: complete suite with the slow tests, before the second merge of main: 252 of 252 files, 1715 tests, 0 failed, 0 skipped. Merged main again (smooth 3D cuts, one period; in the packages it changes only `packages/post`): type check and web tests (478 of 478) pass, all six views and the 3D body of the cavity looked at again at 1440 and 390 px, main numbers unchanged.

## Open
- Rib waveguide: a preview cannot keep up with the drag. The shape follows the pointer in plain colours with "computing" over it, the last index stays in grey, and the field comes back after the release (0.7 s and 4.9 s in the two drags measured).
- Hovering a condition marks its edge in 2D only; in 3D the conditions stand as one line under the picture.
- The heated part is on the bottom edge only.
- Engine: at some long cavities the note "a mode may be missing" appears, because the count that proves the list complete found no reliable factorization near the end of the list. Seen at a height of 8.5 cm (order 1) and 10 cm (order 2) on the finest mesh of the sequence, a = 2.74 cm; not at 8, 9 or 9.5 cm. At 10 cm the solved frequencies fit the closed formula. Not changed here; the preset "Long" uses 9 cm.

### For Wentao (taste; built as recommended)
1. The heated part exists on the bottom edge only. Recommendation: leave it.
2. Start and length of the heated part are shares of the width, not metres.
3. The main number stands in the side panel; on a phone it stays above the picture.
4. The cavity opens as a flat full section, not as a turned 3D body; "3D body" switches to the slower 3D solver.
