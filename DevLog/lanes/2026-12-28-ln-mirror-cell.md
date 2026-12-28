# Lane ln-mirror-cell: one cell of a lithium niobate nanobeam mirror, light and motion

Started 2026-12-28 10:11 PST. Branch `ln-mirror-cell`, from main 5e01aa2b (0.2.15). Engine check first, then the model.

## What exists
- `em3d/bloch.ts`: bands and modes of a periodic cell, one permittivity number per cell. Lithium niobate has two (n_o, n_e) and a direction.
- Piezoelectric bands with sloped walls (lane solids-a). Slopes are tested on straight walls and circles, not on ellipses or curved outlines with periodic sides.
- `prepare.ts`: at an optical search frequency a library material gives n squared; a crystal with two indices is refused.

## Plan, engine
1. Permittivity as a real symmetric tensor per cell of the mesh. Only the mass matrix changes; the gradients that are removed are built from it, so the
   static fields and the count of the modes follow. In the model: two permittivities or indices (perp, par) from the library or stated, and the
   orientation of the crystal in the settings of the physics (`crystals`, as in elasticity). Closed cavities and driven waves keep one number and say so.
   Proof: uniform cell with a turned tensor against the ordinary and extraordinary wave; layers against a transfer matrix of the same tensor; the turned
   cell of an unturned tensor; a tensor with three equal values against the number.
2. Open sides. Bands below the light line decay in the air. Move the walls and state the change; mark the light line; say what lies above it.
3. Slopes on an ellipse and on a wavy outline in one stack with periodic sides: volumes and wall positions against closed forms, partners exact.
4. Two studies on one geometry: motion in the beam only, light in beam and air. Time per study and page memory in the browser.

## Progress
### 2026-12-28 10:34 PST, engine part
What was added
- Light in crystals: `tensors` in `em3d/bloch.ts`; in the model `crystals` in the settings of `emw`, values from `eps_r` {uniaxial, perp, par} or, at an optical search frequency, the library index. Closed cavities and driven waves refuse `crystals`.
- Walls: an ellipse can lean by an angle (parallel curve; refused beyond its smallest radius of curvature). New `scale`, `drawnScale`, `center` of a slope: the outline at the far side is the drawn one times factors for x and y, straight lines between equal points. For walls whose two outlines are both known; with `drawnScale` layers follow a round outer wall.
- Round lines that are no wall in a layer straighten there, and cells that a curve turns over get straight sides, with a warning. Before, the wave solver took such cells without a word (absolute value of the determinant), the others stopped.
- `potential: open` of a periodic condition: only the displacement repeats, the sides carry no charge.

Proof (errors in frequency or volume)
| Test | Reference | Error |
|---|---|---|
| uniform crystal, turned axis, 3 wavevectors, 6 waves | ordinary and extraordinary wave | 2.6e-2 with 2 boxes per side, 2.3e-3 with 4 |
| turned crystal and plain layer, slanted wavevector, 5 waves | 4 x 4 transfer matrix | 1.5e-5 |
| three equal values; cell turned with its crystal | the number; the unturned cell | 1e-14; 4e-15 |
| elliptical hole and wavy edge (32 chords), 11 deg, periodic | parallel curves | volume under 5e-5, corners 1e-9 um |
| hole between two ellipses | closed form | volume under 2e-4, corners 1e-9 |
| short cell with open potential | thickness wave stiffened by both field components | under 3e-3 |

Size and time on a trial cell of the kind to be modelled (Node; its dimensions and results are not kept here)
| Study | Unknowns | Time | Peak of the process |
|---|---|---|---|
| motion, 20 modes, zone centre | 20 713 / 44 856 / 84 752 | 5 / 17 / 27 s | 0.70 / 1.35 / 2.51 GB |
| light, 15 modes, zone edge (real matrix) | 105 168 / 154 824 | 53 / 75 s | 1.93 / 2.84 GB |
| light, 8 modes, general wavevector (complex matrix), less air | 82 720 (165 440 real) | 64 s | 3.42 GB |

- For the page a band diagram of light must stay near 40 000 unknowns; the coarser mesh needs its own error statement.
- At 84 752 unknowns the count that proves the list of vibrations complete is skipped (too large).
- Air layers near a wavelength high give false modes of light among the guided ones; with layers of less than half a wavelength they are gone and the others stay.
- Metal wall round the air: moved outwards from about one to two beam widths away, it changes the guided waves at the zone edge by up to 0.33 %, the lowest by 0.01 %.
- Symmetry: with the crystal axis in the film at an angle to the beam no mirror plane is left. A half turn about the film normal remains at the zone centre and edge; not used.

### 2026-12-28 10:38 PST, turned cells
- The wave solver now refuses a curved cell whose determinant changes sign at its integration points (`refuseTurned` in `em3d/base.ts`, the entry of cavities, periodic cells and driven waves). The other 3D solvers already stopped.
- `packages/physics/test/turned-cells.test.ts`: one cell turned over by hand in eleven 3D settings (heat, electrostatics, currents, elastic at rest / modes / cell, piezoelectric cell, acoustics, light in a cavity / driven / in a cell); each stops.
- Published models: the 3D ones in `sims/` meshed at their stated size, 51 in all. Smallest determinant over that of the straight cell at corners, side middles and centre: 0.42 (`half-wave-dipole`), 0.79 next, none turned. Four on box grids have straight cells only. The two models with leaning walls (`ln-shield-cell-1d`, `ln-shield-cell-2d`) have straight walls, and their mesh is the same bit for bit as before this change, so their results do not move. Finer nested meshes of a convergence study were not scanned.

### 2026-12-28 10:54 PST, checks of the engine part
- Types and lint 0; web tests 488 pass; whole suite 268 files, 1818 tests, 0 failed; daily regression 11 papers: 8 the same, 3 within the allowed difference, 0 moved.

### 2026-12-28 12:37 PST, model `sims/ln-beam-light-and-motion.yaml`
- One cell for two studies: crystal x normal to the film, z across the beam; own round dimensions; materials from `materials/linbo3-congruent.yaml`. Type "another solver", comparison not finished.
- Light: seven waves nearest a search frequency that rises with the wavevector (153 THz at 0.6 of the zone, 195 THz at its edge), so that the lowest band is always in the list. A second search for 14 waves at 0.6 found nothing lower. The library index is read at the search frequency.
- Light only from 0.6 of the zone on, five wavevectors: a general wavevector needs a complex matrix, and closer to the centre nearly all waves belong to the air box.

Mesh study, light at the zone edge (THz, bands 1 to 6)
| Mesh | Unknowns | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| elements 0.14 um, one cell per air layer | 36 726 | 185.939 | 218.471 | 226.434 | 227.877 | 231.313 | 240.471 |
| air layers near the film halved | 49 530 | 185.766 | 218.703 | 226.681 | 228.332 | 231.871 | 240.563 |
| all air layers halved | 62 334 | 185.674 | 218.640 | 226.695 | 229.118 | 232.676 | 240.538 |
| finest: 0.08 um, three layers in the film, 14 in the air | 186 648 | 185.617 | 218.701 | 226.838 | 229.342 | 232.940 | 240.590 |

- Bands 4 and 5 have much of their field along z. They need thin air layers; finer elements in the beam do not show this error.
- Mesh of the file: 0.2 um in the beam, 30 622 unknowns; within 0.1 % of the first row. On 0.14 um the page reached 2092 MB in the light sweep, above the limit of 2048.
- Motion on the mesh of the file (12 409 unknowns): 0.2 to 2.3 % above 0.1 um with four layers over the film (30 625 unknowns).
- A turned cell at a periodic side: straightening moves no node of the side, since sides are flat and their edges straight; the pairing refuses a node without a partner. Test in `packages/mesh/test/lean.test.ts`.
- Not solved here: a light band diagram down to the zone centre, and a potential that does not repeat (the model uses the repeating one).
- Browser (headless Chromium, machine under load): light sweep 67 s, 1740 MB; light at the edge 6 s, 774 MB; motion at the edge 8 s, 985 MB; motion along the path 42 s, 1014 MB. The first Compute opens the plot of the light bands.

### 2026-12-28 13:16 PST, sweep over the period of the cell
- New study `light_period` in the same model: light at the zone edge for periods 0.5, 0.55, 0.6, 0.65 and 0.7 um; hole, width and film stay. New plot: bands 1 and 2 with the light line. The first plot stays the bands of light.
- The search frequency now goes with 0.6 um over the period, so that band 1 stays in the list; at 0.6 um nothing changes.

| Period, um | Band 1, THz | Band 2, THz | Finer mesh, bands 1 and 2 | Unknowns, finer |
|---|---|---|---|---|
| 0.5 | 214.661 | 252.622 | 214.258, 252.923 | 53 552 |
| 0.6 | 186.033 | 218.490 | 185.754, 218.692 | 62 334 |
| 0.7 | 167.149 | 191.542 | 166.930, 191.650 | 65 294 |

- Both waves have their field across the beam and keep their symmetry at all five periods. A search for 14 waves at 0.5 and 0.7 um finds none below band 1 and none between the two.
- The gaps of periods 0.5 and 0.6 um have 215 to 218 THz in common.
- Browser (headless Chromium): sweep over the period 29 s, 973 MB; the light sweep over the wavevector 81 s, 1184 MB, still the one that the first Compute runs.
