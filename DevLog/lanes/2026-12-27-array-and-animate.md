# Array of periodic cells and animation of solutions

Lane log. Branch `plot-array-animate`, based on 81edb77. Started 2026-12-27 (reading), plan written 2026-12-27 13:23 PST.

## Asked
1. Draw a periodic solution as an array of cells, each copy with the Floquet phase of the wavevector the physics used (or none, or a stated wavevector).
2. Animate: harmonic extension of every complex field, solved steps, swept parameters, other methods where they are honest.
3. Views to reproduce: wedge cell in 5 copies over a period; periodic elastic cell in 8 to 10 copies deformed, with arrows; the same over a swept wavevector on one branch; axisymmetric periodic heat revolved with a cut-out; driven piezo solid in 3D; a long driven 2D model.
4. Save one loop as a GIF.
Limits: the solver is not extended; the settings panel belongs to another lane.

## Conventions
Fields are Re(u e^(+j w t)), Bloch u(x+a) = u(x) e^(-j k.a). The wave runs towards +k when the phase w t rises.

## Plan
- [x] `packages/spec`: dataset type `array` (source, copies per periodic direction, offsets, phase: floquet, off or a wavevector). Tests.
- [x] `packages/post/src/array.ts`: pure functions. Periods and node pairs of the periodic conditions; wavevector of the shown step from the solution (bands: the k list of the field step; ports: the tangential k scalar; plane wave cell: read from the two sides of the solved field); the factor is always checked against the field at the paired nodes and refused when it does not fit. Real fields: plain repeat when the factor is 1, else a refusal, never a guess.
- [x] Tests: continuity across every cell border for emw-2d with ports at an angle, emw-2d bands, elastic 2D and elastic 3D at non-zero k; the opposite sign fails; the direction of the phase velocity agrees with the port angle.
- [x] 2D renderer: instanced copies, factor and time phase in the shader; magnitudes from the instantaneous components; deformed shapes, outline, mesh, arrows and probe in every copy.
- [x] 3D viewer: the same with instanced geometry; instantaneous |u| of driven solids; von Mises at each instant when complex stress components exist (tested with a synthetic field); revolved view with a cut-out for complex axisymmetric fields.
- [x] Animation control: what runs (period, steps, wavevectors of a branch, sweep parameter, load from zero), play, speed, frame slider, colour range fixed or per frame. Space stays.
- [x] Save one loop as GIF: own small encoder (no dependency) in a worker, frames k/N so the loop closes.
- [x] Anti-reflection models: array in the saved results; previews by the script if they change.
- [x] Contract lines C8, C10. Checks: `pnpm check`, tests, `preview-inputs`, browser.

Commit order: array and harmonic extension in 2D, 3D, steps and sweeps, saving.

## Known before starting
- The mirror, revolve and cut plane datasets are not evaluated or drawn anywhere; the array is drawn by the graphics view, values on it for cut lines are not evaluated, as for the mirror.
- The driven piezo solution stores displacement and potential, no stress: |u| at each instant until complex stress components exist.

## Progress
- 2026-12-27 13:40 2D done: array dataset, copies on the plot, harmonic extension for colours, arrows, outline and deformed shapes. Seen in the browser: wedge cell at 60 deg with 5 copies, surface wave cell with 20 copies, two-direction bands 3 x 3, slab at oblique incidence, grating antenna, acoustic channel cell. Tests: spec results 13, post array 7, web wave 4, cells 2, link 1 new.
- 2026-12-27 13:48 3D done: copies and complex motion by one instanced material (value and displacement at the instant, in the shader), sections and slices follow, isosurfaces only for a still field of one cell; (r, z) results turned about the axis with a cut-out quarter for any nodal field; von Mises at each instant where the complex stress components are stored. Seen: beam with blocks, 8 periods at phi 0.5; egg at 1 mHz; cantilever mode.
- 2026-12-27 13:55 Sequences done: solved steps, one band over its wave vectors, sweep points with the mode followed by its shape; the first pass reads every frame for one colour range, one frame and one deformation scale. GIF of exactly one loop by an own small encoder in a worker. Seen: surface wave cell, 10 copies, wavelength swept 2 to 0.6 um; egg over nine frequencies; wedge cell at 50 deg.
- 2026-12-27 14:00 Load ramp of static linear elastic solutions (colour and shape together); both anti-reflection models draw their field on 5 cells through a saved array, previews remade; the mesh view opens on the one cell that is meshed.
- 2026-12-27 14:14 Checks: `pnpm check` exit 0; tests spec 67, post 44, web 301, 0 failures; `preview-inputs` exit 0, 0 out of date. Four models without a periodic pair (2D, 3D, r-z) against a build of the base commit: 0 different pixels in the plot area. Probe values in copies, 2D and 3D, agree with the solved nodes. Space key, 390 px width, three Play pages looked at. The daily regression did not run: it refuses while paper runs are active; no source of a solver, mesh or material package changed (additions in `spec/results.ts` and the new `post/array.ts`).

## Limits
- The driven piezo solution stores no stress; von Mises at each instant is tested on a synthetic field only (names in the contract, C8).
- Band studies store shapes at the labelled wave vectors only, so a band animates over those; a finer walk needs a sweep of the wave vector.
- Isosurfaces are drawn for a still field of one cell. Cut lines and derived values read the solved cell, not the copies.
- The revolved view is refused for values per cell, values that jump between materials, and fields solved in a part of the model.
- A group's expression that is not a stored field (a sum, a ratio) has no harmonic motion and is repeated only without a phase.
- On triangles, moving fields are linear between the refined points; the still plot keeps the element basis per pixel.

## Other animations considered
- Rotation of the camera, tracing of particles, and growth of a cut plane through the body: not built, each needs its own drawing. A cut or slice position is already a slider.
- MP4: not built; it would need a browser encoder that not every browser has.
