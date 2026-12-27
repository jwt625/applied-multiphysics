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
Periodic conditions in a stationary study and in an axisymmetric model; a bands study without them; different supports on the two sides; faces that do not match (named with the position); a path with the wrong number of components; thermal or moisture strain into a bands study. The refusal for a stationary study came only when it was run, because the elastic module did not read the study that `studyReadiness` passes to it (corrected, see the end). Complex wavevectors (evanescent waves), damping and a search frequency in a bands study do not exist.
The check of study types that another lane adds to `elastic/index.ts` must let `bands` pass.

### Models
- `surface-wave-cell`: eigen, path, sweep of the depth (both lowest waves approach the Rayleigh speed).
- `slow-strip-guided-waves`: eigen, path, sweep of the strip width with the cell ten times as high. The strip is slow because it is heavy, its stiffness is that of the surroundings.
- `beam-with-blocks-bands`: eigen at one wavevector, path of 11 wavevectors. Mesh and its error: see the end.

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
11. The Modes table takes every scalar `name_<k>` as a value of mode k. The wavevectors are now read from the band diagram (see the end); `fmax_<b>` still stands on the line of step b, which is right for the first point of the path only.
12. The band inset divided by the speed of light on request ("f a/c0"); the button is now hidden for solids. This and passing the kind of the solution on are the only changes to the interface code.
13. The complex problem is solved as a real one of twice the size; a 3D path of 21 points at about 8000 unknowns takes 90 s. Above about 8e6 stored entries of the factor (3D: some 9000 unknowns) the check that no mode was missed does not run (a note says so).

2026-12-27 12:27 PST: test runs: mesh 36, spec 66, physics 430 passed; web 273 passed and 3 failed (README count, pictures, records without FRESH), repaired and those three passed again; `pnpm check` exit 0; daily regression 11 papers, all the same bits. The models were solved in the built site and looked at.

## Corrections after the audit
2026-12-27 12:59 PST

1. Beam mesh. Four calculations on a quarter of the cell (mirror planes held for each of the four symmetries) give reference values: 16 layers over the height, 0.02 mm at the inner corners. The first mesh was up to 4.8 percent too high at phi = 0.5 (2996 and 7295 Hz against 2861 and 6957 Hz). The error sits at the inner corners and in the number of layers. New mesh: 0.3 mm at the corners, 0.7 mm along the links, 5 mm in the block, 3 layers, 7959 unknowns, 0.75 GB for one wavevector. All ten frequencies at phi = 0.1, 0.5 and 1 are 0.1 to 2.7 percent too high; description, assumptions and card say "up to 3 percent". A mesh for 1 percent needs some 25000 unknowns and minutes per path. The path has 11 points instead of 21: 40 s and 1.0 GB in Node (not timed in the browser). The tenth band leaves the ten lowest between the second and third point, and the run says so.
2. Readiness reads the study: periodic sides in a stationary study (also swept), axisymmetric models, bands without periodic sides, path points with too many components (solids and electromagnetic waves).
3. Long waves. 0 Hz came from two sides that fit within rounding of a squared difference, which a long bending wave passes. The motions without strain are now sought at a wavevector with the same exact relations but a phase far from 1. Where rounding of the matrix is above 1 percent of an eigenvalue, the frequency comes from the strain energy of the shape, for two searches. Against plate theory: better than 1e-5 down to k = 1e-5 (thickness 0.8 and 0.2 of the period). Below about k = 5e-7 the number is shown with a note that it is not resolved; the run no longer stops.
4. Modes table: wavevectors of a band diagram are those of the shape on the line.
5. The surface wave card says that it was compared.

Not changed: the electromagnetic bands solver still sets 0 Hz by a threshold on the eigenvalue, so a very long wave can be shown as 0 Hz there. In a layer stack the points of a sketch cannot be selected for a finer mesh; the short sides at the inner corners stand in for that. Proposal: point selections `pnt:<sketch>.<n>` in stacks.

Each new test was run against the code before the fix and failed there.

2026-12-27 13:11 PST: `pnpm check` exit 0; tests: mesh 36, physics 447, web 278 passed; daily regression 11 papers, all the same; previews up to date.
