# Lane: periodic solids (Bloch waves in elastic bodies)

Started 2026-12-27 11:43 PST. Worktree of its own; the coordinator commits.

## Plan
- [x] One dimension-independent core, `packages/physics/src/common/bloch.ts`: node classes of the periodic conditions (2D and 3D, one to three directions), reduction of a system with several unknowns per node, Hermitian eigenproblem, mode following. The 2D wave solver keeps its results bit by bit and uses the same classes.
- [x] Mesh: matching side faces of layer stacks (2D already matches, box grids match by construction), pairing of the nodes of two faces in 3D.
- [x] Elastic: `elastic/bloch.ts`, studies `eigen` (wavevector from the periodic conditions) and `bands` (path). Real wavevector. Motions without strain at 0 Hz by construction, not by a threshold.
- [x] Refusals: periodic in a stationary run, axisymmetric, coupled runs, different supports on the two sides.
- [x] Checks: folded plane waves of both kinds (2D, 3D, crystal), Rayleigh wave, layered medium (Rytov), Lamb modes, orthogonality, mode count.
- [x] Three shipped models: surface wave cell, strip waveguide, plastic beam with blocks.
- [x] Notes for the piezoelectric solver; list of what the harness made hard.

Conventions, as in the 2D wave solver: time exp(+j w t), u(x + a) = u(x) exp(-j k.a), k in units of the reciprocal vectors of the periodic conditions in their listed order.

## Progress

2026-12-27 12:15 PST: solver, mesh, tests and three models are in place; the checks below are done, the test runs follow at the end.

### What works
| check | result |
|---|---|
| uniform cell, plane strain and plane stress, both kinds of folded plane waves | error below 3e-4 at h = 1/8 of the cell, falls with h^4 |
| turned cubic crystal against the Christoffel equation | below 1e-3 |
| Rayleigh wave, cell three wavelengths deep | below 5e-5 |
| two layers against Rytov, in the bands and at the gap edges, both kinds | below 1.5e-4 |
| free plate against Rayleigh-Lamb, 2D; with sideways waves in 3D on a box grid | below 5e-4; below 1.5e-3 |
| uniform 3D cell, three periodic directions | below 3e-3 |
| motions at 0 Hz at the zone centre | 3 in the 3D cell, 4 in a bar (with the turn about its axis) |
| bending and lengthwise waves of a bar close to the centre against beam theory | below 2e-3 and 1e-3 |
| `eigen` at a wavevector and the end of a path | equal to 1e-9 |
| shipped surface wave model, ten frequencies against Rayleigh-Lamb | below 1e-4 |
| side walls of a skew layer stack | same nodes and triangles, also after refinement; without the renumbering 6 triangles differ and the test fails |
| electromagnetic band models before and after the core moved | four models identical bit by bit |

Not in a test, tried once by hand: a skew cell of a two-layer stack with a column, periodic in two directions, uniform material, against Rayleigh-Lamb: below 9e-4 (17004 unknowns, 14 s).

Found on the way: modes of equal frequency at the first wavevector that part at the next one lost one of them in the mode following (four motions at 0 Hz of the beam). They are now replaced by the mixture nearest to the new modes.

### What is refused
Periodic conditions in a stationary study and in an axisymmetric model; a bands study without them; different supports on the two sides; faces that do not match (named with the position); a path with the wrong number of components; thermal or moisture strain into a bands study. The refusal for a stationary study comes when it is run: `readiness` of the elastic module does not know the study. Complex wavevectors (evanescent waves), damping and a search frequency in a bands study do not exist.
The check of study types that another lane adds to `elastic/index.ts` must let `bands` pass.

### Models
- `surface-wave-cell`: eigen, path, sweep of the depth (both lowest waves approach the Rayleigh speed).
- `slow-strip-guided-waves`: eigen, path, sweep of the strip width with the cell ten times as high. The strip is slow because it is heavy, its stiffness is that of the surroundings.
- `beam-with-blocks-bands`: eigen at one wavevector, path of 21 wavevectors (64 s for 6534 unknowns). Bending of the thin links converges slowly at their corners: 2.1 and 2.5 percent on the second and fourth frequency at half the element size.

### What the piezoelectric solver needs from this
- `PeriodicNodes` for the pairing and the phases, `BlochReduction` for K, M and vectors. `BlochReduction` takes a fixed number of unknowns per node (`nComp`); a system of displacement and potential needs either four per node with the potential held outside the dielectric, or an extension to a list of unknowns per node.
- `hermitianEigen` with `kPsd: false` (the potential makes K indefinite) and a singular M. Scale the potential as in `coupled/piezo.ts` before the reduction.
- Electrodes that cross the periodic sides: held at a voltage of 0 they fit any phase; a floating one has the same voltage in every cell and fits only k = 0. Refuse the combination otherwise. A floating electrode inside one cell is fine: one unknown without phase.
- Motions at 0 Hz: the same three (or two in 2D) at the zone centre, without potential. `motionsAt` in `elastic/bloch.ts` can be exported.
- The electrostatics physics has no `periodic` condition yet; both physics must name the same pairs. The mesher already matches the sides for any physics that has a condition of type `periodic`.
- `ModeFollower` works with the mass matrix, so the potential takes no part.

### What got in the way (model format, sweeps, plots); proposals
1. The band diagram is only an inset of the graphics panel. It cannot be saved as a plot of the model, put in a card, or drawn over a light line or a sound line. Proposal: a plot1d item `bands` on a solution dataset, with x = path or reduced wavevector.
2. The inset connects frequencies in rising order, so curves that cross change colour. The followed modes are in the solution (`wave2d.bands.follow`, scalars `follow_<b>_<k>`). Proposal: a switch in the same item.
3. Path points take plain numbers in units of the reciprocal vectors. No expression of parameters, no wavenumber in 1/m, no wavelength.
4. A bands study has no search frequency; only the lowest modes. The strip model wants the modes near a chosen frequency.
5. Mode shapes are stored at named points of the path only. A click on a curve cannot show the shape there.
6. A parametric sweep has no mode following: columns are the n-th frequency, not the same mode. The follower compares vectors on one mesh; for a changing geometry it needs a comparison on points.
7. A parametric sweep changes one study with parameters; it cannot run a bands study per width and plot one band edge over the width without evaluation columns written by hand.
8. A line graph with several steps draws the last one only, without a word. The strip model has one item per mode instead. The legend of table graphs shows column ids, not their labels.
9. A narrow periodic cell is a needle on the screen. Proposal: draw the cell n times with the phase factor (a dataset like `mirror`, for a translation).
10. Animate exists in the quick view only; a saved plot of `normU` with a deformation by `u_re` stands still, and a saved plot cannot ask for the moving picture.
11. The Modes table takes every scalar `name_<k>` as a value of mode k. In the electromagnetic bands study `kx_<k>` counts wavevectors, so the table shows the wrong wavevector per mode there. The elastic study numbers them by shape. `fmax_<b>` has the same weakness in both.
12. The band inset divided by the speed of light on request ("f a/c0"); the button is now hidden for solids. This and passing the kind of the solution on are the only changes to the interface code.
13. The complex problem is solved as a real one of twice the size; a 3D path of 21 points at about 6500 unknowns takes a minute. Above about 15000 unknowns the check that no mode was missed does not run (a note says so).

2026-12-27 12:27 PST: test runs: mesh 36, spec 66, physics 430 passed; web 273 passed and 3 failed (README count, pictures, records without FRESH), repaired and those three passed again; `pnpm check` exit 0; daily regression 11 papers, all the same bits. The models were solved in the built site and looked at.
