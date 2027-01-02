# DevLog-108: repairs after the rebuild of all models

Date: 2027-01-01. Base: 0.3.20, branch rebuild-repairs. Cause of the work: `lanes/2027-01-01-rebuild-all.md`, table "Gaps by cause". Every model should be buildable from the empty workbench with the visible controls alone.

## Plan (2027-01-01 22:13 PST)
Each repair: a test that fails on the present code, the repair where the fault arises, unit tests, the stopped model built again by `apps/web/scripts/rebuild/` and compared, solved where it can be.

1. Crystal direction that cannot be taken out. `ui/field-values.ts` gets the rule for directions of plain numbers: the first number typed in an empty direction sets the others to 0 (as before, and visible); a box emptied later stays empty and is listed as "no value yet"; three empty boxes take the field out. The same widget serves 14 fields (crystal x, y, z in three places, axes of materials, direction of a magnet, scale of a shape, camera and others). Readers of directions must not take an empty box for 0 (`state/crystal-axes.ts`).
2. Cut and propagation. `state/options.ts`: "belong together" asks for another field. A scan over all models looks for other pairs: choice F and neighbour G both taken out, then F offered.
3. Cut plane on a Revolution dataset: `results/plot-ops.ts`, any 3D body of the results, not only a 3D model.
4. First field of a solution that holds vectors only: the size of the displacement, else of the first vector.
5. Button of another plot over "solver notes"; own state of an item in a switched-off group; page error while cut and propagation lie along one axis.
6. Read only: memory of die-warpage-3d and glass-panel-buildup-step; `bnd:board.edge.plate` of tapered-slot-antenna.

Regression: the five stopped models, 15 others of different classes, `pnpm check`, quick tests. Screenshots at 1440 and 390 px.

## Measure (owner, 2027-01-01)
Release 1.0.0 follows once all 297 models are built on one and the same build, the same as their file, without a detour, none stopped, none unjudged. So this work also builds the six detour models and half-wave-dipole again, and point 6 comes with the first report: cause and proposal, no repair. The run over all 297 is a step of its own on the finished build.

## TODO
- [x] 1 directions
- [x] 2 cut and propagation
- [x] 3 cut plane
- [x] 4 first field
- [x] 5 smaller ones
- [x] 6 memory (endless loop) and tapered-slot-antenna
- [x] five stopped models, six with a detour, half-wave-dipole, 15 others
- [x] check, quick tests, screenshots, changelog

## Progress
- 22:14 Test file `apps/web/test/after-rebuild.test.ts`: 7 tests, all fail on the present code.
- 22:18 Repairs 1 to 5 written; these 7 and the 93 tests of the files around them pass.
- Other pairs that need each other: scan over all 297 models, 127 pairs of a choice and a neighbour. Apart from cut and propagation only the lumped port is refused (direction and gaps before its mode is chosen); that is right, a port without a mode is no lumped one.
- Cut and propagation along one axis are not refused in the list: to exchange the two, one has to pass through that state.
- tapered-slot-antenna: the model file is at fault, not the page. A rectangle has the sides left, right, top and bottom; `bnd:board.edge.plate` is none of them. Proposal: take the entry out (the picture stays as it is), or name the four sides `bnd:board.left.plate`, `.right.plate`, `.top.plate`, `.bottom.plate` if the edge of the board should show.
- Memory of glass-panel-buildup-step: the solve alone takes 0.3 GB in Node (6199 unknowns, factor 13 MB), so the page takes the rest.
- 22:20 Running: the five stopped models on a build of this state, then the memory of the page.
- 22:23 Cause of the 4 GB found, the same in die-warpage-3d and glass-panel-buildup-step. It is no memory of the solve: the page hangs in an endless loop that fills a list. Stopped there in the debugger in both models: `evenTicks`, `apps/web/src/lib/results/plot-zoom.ts:118`.
  - A new line graph starts with the first field, here the temperature, which is 298.15 K everywhere up to rounding. The axis then runs over about 1e-13 K with steps of 1e-14 K. The count `k` is about 3e16, above 2^53, where `k++` no longer changes it: the loop never ends. The page grows by about 250 MB a second, from 0.45 GB to 4.3 GB in 17 s, and does not answer.
  - Opened as an example and computed, both models stay at 0.3 to 0.46 GB: their line graph shows `solid.u.z`.
  - Any visitor who draws a value that is the same everywhere up to rounding can meet it.
  - Proposal, not built: (1) the range of the axes in `results/LinePlot.svelte` gets at least the width that the zoom has as its limit already (1e-11 of the value), so such a curve is drawn flat; (2) `evenTicks`, `linearTicks` (`LinePlot.svelte:44`) and `niceTicks` (`gfx/ticks.ts:12`, `v += step`, same fault by its form) give one tick when the step is too small to change the value. About 10 lines and one test.
- 22:27 The five stopped models pass on a build of this state: same as their file, equal key, no detour, solved beside the original, largest difference 0 (egg-in-changing-water 4 numbers, ln-silicon-bender 53, transducer-into-silicon-plate 102, rutile-cpw-quarter-wave 6, steel-bar-rectangular 4).
- 22:28 `pnpm check`: exit 0. The first run found a comparison in the new test that could never fail; repaired.
- Screenshots at 1440 and 390 px looked at. In the narrow view the button of the 1D plot lay over the colour bar and the count of cells; it stands above the notes there too now.
- First report sent, with the question whether the endless loop is to be repaired here.

## Point 6 is built after all (coordinator, 22:29)
- One rule for the width of an axis, in one place, for lines, colour scales, maps and zoom; a constant curve is flat with readable labels.
- Every loop that makes ticks has a fixed limit. Search for other loops of that kind in `apps/web/src` and `packages/post/src`.
- tapered-slot-antenna: take the name out, compare the picture; check over all model files that saved views name only parts that exist.
- 22:36 Built: `apps/web/src/lib/gfx/axis-range.ts` holds the rule (`axisRange`, `isConstant`) and the only loop over multiples of a step (`multiples`, at most 1000, none beyond the whole numbers a double can count). Used by the line plot, the line plots of Play and of the materials atlas, the map over two parameters, the colour scale, the grid in 3D and the drawing grid. `linearTicks` is gone; the map uses the ticks of the line plot.
- Results in double precision count as constant below 1e-11 of their value, the former limit of the zoom; pictures in the graphics card, which computes in single precision, below 1e-6 as before.
- Looked at and left: loops with a fixed count or limit (`play/closed.ts`, `ui/step-form.ts`, `packages/post/src/flux2d.ts`, `evaluate.ts`, `refine.mjs`).
- Tests `apps/web/test/axis-range.test.ts`: constant, constant up to rounding, a large value with a tiny true variation, and NaN, infinite, zero width, reversed, 1e-300, 1e300, linear and log.
- tapered-slot-antenna: the name is out. The picture is equal pixel by pixel at 1440 px, apart from the drawing time written in its corner.
- New check in `apps/web/test/saved-view.test.ts`: saved views of all models name only parts that the model has. It fails with the former file of tapered-slot-antenna and names it; it finds no other model. It takes 6 s.
- `pnpm check`: exit 0. 120 tests of the files around the changes pass.
- 23:08 Model runs ended. All on one build of the code of 0.3.21 before the repair of `.norm` in `packages/spec`: 30 of 30 models passed, the same as their file, equal key, no detour, none unjudged. The numbers are compared with the original file solved on the same build, not with the values stored in the repository.
- Quick tests: 2244 run, 0 failed, 255 slow ones left out.
- Pictures at 1440 and 390 px: constant temperature as a flat line at 298.15 K, 0.41 and 0.45 GB; a true variation of 1e-9 of the value is still a slope; colour scale with a constant value. Map over two parameters at 1440 px only.
- Learned: the test of the added plots did not run `validateSpec` on the result, so it missed that the model check refused `u.norm`. Tests of anything that is added by a menu run it.

| Model | Why built | Class | Numbers compared | Largest relative difference |
|---|---|---|---|---|
| die-warpage-3d | reached 4 GB before | 8 | 3 | 0 |
| glass-panel-buildup-step | reached 4 GB before | 8 | 1 | 0 |
| egg-in-changing-water | stopped before | 7 | 4 | 0 |
| ln-silicon-bender | stopped before | 10 | 53 | 0 |
| transducer-into-silicon-plate | stopped before | 10 | 102 | 0 |
| rutile-cpw-quarter-wave | stopped before | 5 | 6 | 0 |
| steel-bar-rectangular | stopped before | 9 | 4 | 0 |
| tes-chip-pulses | detour before | 7 | 470 | 0 |
| tes-chip-steady | detour before | 7 | 7 | 0 |
| heat-plate-fin | detour before | 7 | 1 | 0 |
| kirsch-plate | detour before | 8 | 1 | 0 |
| cylinder-cavity | detour before | 4 | 6 | 0 |
| cylinder-cavity-qd | detour before | 4 | 2 | 0 |
| half-wave-dipole | not judged before | 3 | 9 | 0 |
| tfln-rib-oxide | regression | 1 | 3 | 0 |
| open-ring-resonator | regression | 2 | 5 | 0 |
| coplanar-line-two-ports | regression | 3 | 5 | 0 |
| dielectric-disk-cavity | regression | 4 | 9 | 0 |
| cpw-sapphire | regression | 5 | 2 | 0 |
| two-disc-magnets | regression | 6 | 5 | 0 |
| nafems-t3 | regression | 7 | 1 | 0 |
| package-moisture-warpage | regression | 8 | 35 | 0 |
| chip-warpage-2d | regression | 8 | 4 | 0 |
| silicon-cantilever-vibration | regression | 9 | 3 | 0 |
| steel-bar-round | regression | 9 | 1 | 0 |
| ln-fbar-2d | regression | 10 | 3 | 0 |
| clamped-ln-drum | regression | 10 | 16 | 0 |
| membrane-air | regression | 11 | 4 | 0 |
| gaas-microdisk-om | regression | 12 | 5 | 0 |
| tapered-slot-antenna | file repaired | 3 | not solved | N/A |

### Release check of 0.3.21 (2027-01-01 23:11 PST, coordinator)
- Independent review: ready. It found that new plots of a vibration mode were marked red: the model check refused `.norm`, which the evaluator has always known. Repaired in `packages/spec/src/results.ts`; the tests of added plots run `validateSpec`.
- Plots and tables of all 297 models at every step, coarse meshes, on the commit before that repair: 0 models with an error.
- The preview of tapered-slot-antenna was made again: the three pictures are the same, byte for byte; only its record changed.
- Left for later, from the review: an emptied box of a saved camera direction shows "Invalid option" instead of "no value yet"; in a piezoelectric coupling cut and propagation along one axis stay grey (as in 0.3.20); a new Maximum in undercut-ring-modulator-disk-vibration starts with an empty selection, cause not examined.
- 2027-01-01 23:29 PST 0.3.21 live (#222, 8c8f2870) since 23:25. Before: types, 2,244 quick and 854 web tests 0 failed, 22 of 22 interface checks, 20 of 20 pictures of the examples page, update from 0.3.20 also without connection, CI. Live: all 282 cards at 1440 and 390 px, egg-in-changing-water, tes-chip-pulses and steel-bar-rectangular solved.
