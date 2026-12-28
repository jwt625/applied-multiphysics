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
- Engine: at some long cavities the note "a mode may be missing" appears, because the count that proves the list complete found no reliable factorization near the end of the list. Seen at a height of 8.5 cm (order 1) and 10 cm (order 2) on the finest mesh of the sequence, a = 2.74 cm; not at 8, 9 or 9.5 cm. At 10 cm the solved frequencies fit the closed formula. Not changed here; the preset "Long" uses 9 cm.

### For Wentao (taste; built as recommended)
1. The heated part exists on the bottom edge only. Recommendation: leave it.
2. Start and length of the heated part are shares of the width, not metres.
3. The main number stands in the side panel; on a phone it stays above the picture.
4. The cavity opens as a flat full section, not as a turned 3D body; "3D body" switches to the slower 3D solver.

## Heaters on all edges (2026-12-28, branch `play-heaters`)

### Feedback of the owner (2026-12-28)
- "add optional heater at all edges. Leave a section near the corner open to avoid conflict/singular point."
- Agreed: start and length as shares of the edge; the place of the main number; the cavity opens as a flat section.

### Plan
- [x] Model file: one embedded line and one condition for each edge, off by default, put after those that exist, because links hold places in the lists. The names of the bottom heater stay (`patch`, `x_hot`, `w_hot`, `T_hot`).
- [x] `free`: share of an edge next to each corner that no heater covers. `x_from*` and `x_end*` are the start and the end in use; geometry, handles and sliders read these
- [x] Panel: a button "Heater" in the row of each edge; three one-line sliders while it is on
- [x] Picture: a thick line along each heater, handles at both ends
- [x] Tests: heat balance, symmetry, all combinations, old links; measured drag time

### Free length near a corner: 5 % of the edge
Test: a heater on every edge as long as it can be, 200 °C and 0 °C in turn, the rest insulated, so that the heat across each corner is as large as it can get. Compared with a mesh four times finer (cells of a quarter size). Published size of the plate, 0.6 m x 1 m; "corner" is the region within 1.5 free lengths.

| free | heat, full mesh | heat, drag mesh | largest temperature error at the corner | cell sides on the free piece, full mesh |
|---|---|---|---|---|
| 1 % | 2.4 % | 3.8 % | 10.6 K | 1 |
| 2 % | 2.0 % | 3.3 % | 9.0 K | 1 |
| 3 % | 1.3 % | 3.1 % | 7.3 K | 2 |
| 4 % | 1.1 % | 2.2 % | 5.9 K | 2 |
| 5 % | 1.05 % | 2.4 % | 5.5 K | 2 |
| 6 % | 0.8 % | 2.1 % | 4.7 K | 3 |
| 8 % | 0.7 % | 1.7 % | 4.5 K | 3 |
| 10 % | 0.6 % | 1.6 % | 4.5 K | 6 |

- Chosen: 5 %, the smallest with the heat right to about 1 % on the full mesh. From there on the error at the two ends of each heater, which no free length removes, is most of what is left. In plates of 0.2 m x 2 m and 2 m x 0.2 m the heat is off by 0.7 % at 5 %.
- Two heaters nearer to each other exchange more heat without limit, as the logarithm of the distance; that is why a free length of zero has no answer.
- An edge held at another temperature touches its own heater at the two ends. The heat there has no finite value at any free length; the panel shows N/A for it and says why, as before.
- Links made before keep their meaning, with one exception: a heated part that began or ended within 5 % of a corner (possible down to 1 %) is now cut at 5 %.

### Progress
- 2026-12-28 10:22: free length tested, 5 % chosen (table above).
- 2026-12-28 10:28: model file, panel, handles and tests ready. The default case is the same bit by bit at three mesh sizes (mesh hash, fields, scalars).
- 2026-12-28 10:32: a handle that sets two values (start of a heater, marked point) was one Undo step for every position on the way. The edit log merged only steps with one value (`packages/spec/src/oplog.ts`); it now merges steps with the same set of values. The end handle writes the length only.
- The slider of the length ends where the free part begins and always shows the length in use. Moving the start keeps the stored length, so the length comes back when the start goes back. A typed value outside the limits is set to the limit.
- Labels of conditions move outwards where one would cover another, and on phones where a handle would cover them.
- 2026-12-28 10:42: tests: 1296 combinations of four heaters and three conditions per edge are valid, go through a link and go back; heat in = heat out below 1e-9 of the heat for 41 sets of heaters and conditions; the same heater on another edge of a square plate gives the turned or mirrored field within 0.15 K of a span over 40 K at 81 points (the meshes differ); a link written by 0.2.15 gives the same model as before.
- One drag step in Node (check, mesh, solve; processor time, median of 60): 32 ms before and now for the published case, 27 ms before and 33 ms now with the bottom heater, 31 ms with four. In the browser, input to result, with the machine busy with other runs (load 26 to 33), median of two rounds each: published case 189 and 91 ms before, 135 and 109 ms now; end of the bottom heater 109 and 89 ms before, 154 and 94 ms now; four heaters 121 to 206 ms. The 30 ms of a quiet machine was not measured again.

- 2026-12-28 10:59: type check passes; web tests 492 of 493, the last one asked for a new preview picture, because the model file changed; made again, the picture is the same and the test passes. Interface checks 17 of 18; the coil view timed out on its screenshot under load and passed when repeated.
- 2026-12-28 11:05: daily regression: 11 repeated, 8 the same, 3 within the allowed difference, 0 moved. Merged main (#73) after it; the default case is still the same bit by bit.

### Open
- Phone: the label of a heater on the top edge lies partly under its handles, because the headline leaves no room above the plate.
- In the workbench the sliders of start and length keep their full range (1 % to 94 %, 5 % to 98 %), because old links hold such values; `x_from*` and `x_end*` beside them show what is used.
