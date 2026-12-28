# DevLog-095: the landing pictures come up in the workbench

Owner, 2026-12-27: many examples do not solve to the pictures shown; e.g. the GaAs microdisk seems to have one solver only, the mechanical modes and their picture are missing.

Goal: a visitor clicks a picture, presses Compute once and sees that picture: same study, field, step, cut, visible parts, deformation, camera and colours, moving when the picture moves.

## Found before any change (2026-12-27 23:28)
Release build of 57497434, 20 pictures of 11 models, 1440x900: none came up as shown. The solves and all 35 printed values were right. Wrong study: 3 (coil, dielectric disk axial, splitter backwards). Other plot: rib junction, cylinders pressure. Flat section instead of the turned body: 7. Camera, hidden parts, shape or movement: the rest. Solver steps were visible in no model; no saved plot of the potential (ln block), the current (hot arm), the mechanics (microdisk).
Cause: the recorder drew each picture from settings of its own, with a temporary plot; the link named something close to it.

## Plan
1. Each picture is a saved plot of its model file (dataset, item, step, range, deformation, view with camera and visible bodies). The landing entry names only the plot, and how it moves. The link is made from that entry, and the recorder opens that link and presses Compute.
2. Link: new key for the animation that starts after the first solution. A linked plot selects the study it reads, visibly in the list; nothing is solved by opening a link. Old links keep working.
3. Graphics: camera and visible bodies of a view also on a revolved body.
4. Solver steps: each study that solves several physics or a coupling lists its steps in the tree, in solve order, from the planner of the engine. A step shows the real settings (physics, coupling), nothing is copied. The progress list has the same steps.
5. Record the pictures again, look at the frames.
6. Tests: every picture names an existing plot, step and body; a browser script opens each link, computes and compares; part of the release skill.
Not touched: physics, mesh, materials, values.

## Progress
- [x] check of all pictures as a visitor
- [x] microdisk: steps, plots, link
- [x] other heroes
- [x] recorder and new pictures
- [x] tests, script, release skill
- [ ] saved plots of the other models (separate commit)
- [ ] pictures on the example cards against what Compute shows: list
