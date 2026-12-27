# Fourth round of blind runs: 7 papers, 7 files

Prepared 2026-12-26 15:53 PST. **Leak check by another reader finished 2026-12-26 15:59 PST: the seven blind files may be used.** This file holds no measured targets and does not say which simple estimates work, so runners may read it. No simulation was run to prepare it.

## Rules for the runner
- Read only: this file, `BRIEF-runner.md`, the blind file, the engine code, `sims/`, and the material files `materials/*.yaml` that the blind file needs.
- Do not open `*.key.yaml`, the records and READMEs in the letter folders (P, K, X, L, M, N), `RIGHTS.md`, `references/`, `blind/SECOND-READER.md` or any file with LEAKS in its name.
- The blind file states inputs, limits, how to identify the mode, and what is reported only. Hash the setup before the first solve. Freeze the results before opening the key.
- Limits are those of the records and are not changed. Choices under `main_run` were fixed before any run. A range under `missing` is a separate sensitivity run.
- Values under `calibration_input` (spinner1958, arreolalucas2016) are measured, are inputs, and are not graded.
- One heavy process at a time, Node heap at most 1536 MB.
- Pointing to the key in a setup: `target` counts from 0 in the order of the blind file. `at` is the first cell of a row, for example 1.237 or 'extra peak 1'. In wood1989 a row is named with both cells: 'steel,0.268'.

## Leak check
Finished 2026-12-26 15:59 PST by a reader who prepared none of these files. All seven blind files were compared with the papers, figures included. Limits and graded values are unchanged. Reworded, so read them again if you have an older copy: romerogarcia2011 (extra peaks, search ranges), sanchezdehesa2010 (absorbed power), arreolalucas2016 (end of the range of nu), thibodeau1938 (sign of the stress difference), spinner1958 (source of the Poisson ratio).

## Ranking

By physics or boundary conditions not yet covered, a clear geometry, memory, and data that can be published. Expected agreement was not used. "Memory" is our estimate from dimension and mesh size, not measured: small < 0.5 GB, medium 0.5 to 1.5 GB. "Runnable" was judged by reading the code, not by running.

| Rank | Paper | Batch | Physics | What is new | Memory | Blind file (`blind/`) | Input gaps |
|---|---|---|---|---|---|---|---|
| 1 | wood1989 | C | 3D thermal stress | two metals bonded edge to edge, strain close to the joint on a free face | medium, only with `solver: amg-pcg` | `wood1989-thermal-strains.yaml` | solder thickness |
| 2 | romerogarcia2011 | A | driven sound, open space | channel through a cylinder array, with and without a side pocket, line source | small to medium | `romerogarcia2011-stubbed-guide.yaml` | source shape; measuring point of the attenuation |
| 3 | sanchezdehesa2010 | A | driven sound, open space | reflected and transmitted power of a cylinder barrier, two diameters | small to medium | `sanchezdehesa2010-cylinder-barrier.yaml` | rear microphone distance has two readings |
| 4 | spinner1958 | B | 3D elastic eigenmodes | torsion of 12 bars from square to flat | small to medium | `spinner1958-torsion-bars.yaml` | Poisson ratio; shear modulus calibrated |
| 5 | arreolalucas2016 | B | plane stress eigenmodes | many in-plane modes of one free plate | small | `arreolalucas2016-plate-in-plane.yaml` | E and Poisson ratio calibrated |
| 6 | thibodeau1938 | C | plane stress, static | rigid disk bonded in a stretched sheet | small | `thibodeau1938-rigid-disk-in-rubber.yaml` | 12 % stretch treated as small strain |
| 7 | liu2020 | B | 3D elastic eigenmodes | layers of different width on a long thin beam with an end plate | medium | `liu2020-aln-cantilever.yaml` | end plate read from a photograph; silicon thickness tolerance |

## Batches

| Batch | Papers | Shared setup | Do first |
|---|---|---|---|
| A | sanchezdehesa2010, romerogarcia2011 | 2D sound at given frequencies, cylinders as holes with hard walls, absorbing layers | sanchezdehesa2010 (plane wave, wide gaps) |
| B | arreolalucas2016, spinner1958, liu2020 | free vibration, mode chosen by shape, calibration frozen before the graded modes | arreolalucas2016 (2D) |
| C | thibodeau1938, wood1989 | static stress in two bonded parts | thibodeau1938 (2D) |

## Engine facts, read in the code on 2026-12-26
- Sound at given frequencies works in 2D only. Plane wave and port cannot be used in one model, and only one plane wave is allowed. The time factor is exp(+i omega t).
- Absorbing layers are straight strips outside an inner box. Keep cylinders, source and microphones inside that box.
- There is no array feature: write each cylinder as its own circle. `sims/pec-post-scattering.yaml` is the closest layout, for electromagnetic waves.
- A line source is a small circular hole with `normal-velocity` on its wall. No validated case combines this with absorbing layers. Test it first in free space, where the field of a line source is known.
- 3D eigenmodes use a direct solver only. A 3D box has one cell size for all directions, so a thin part sets the cell size of the whole box. Use symmetry planes or an `extrude` layer stack.
- Symmetry planes must be parallel to the axes. `sims/steel-bar-rectangular.yaml` already holds the one-eighth studies for both torsion families.
- 3D thermal strain needs a heat physics that gives the uniform temperature, with the thermal-expansion coupling, as in `sims/copper-via-array-surface-stress.yaml`. Set `solver: amg-pcg`.
- Mesh refinement at a line works in the 2D section of an `extrude` stack, not in plain 3D boxes. Strain is not an output field: take it from the displacements, or from the stresses with the constants of the metal in question.

## Before starting
Before the first solve, plot the geometry and compare it with the blind file. Points that are easy to get wrong:

- wood1989
  - The strain asked for is total strain minus the free contraction of that metal. The free part differs between the two metals, so subtract each on its own side.
  - Read on the free front face, not at half thickness: the camera saw the face, and the stress state changes through the thickness.
  - The value at the joint is the limit from inside each metal. Averaging over both sides mixes two materials.
  - The width is 4.40 in, so the measuring line is 1.10 in from the side edge, not at the middle.
- thibodeau1938
  - The points were read on the stretched sheet. The model uses the loaded width, length and thickness.
  - T is force over the loaded cross-section of the sheet, not the stress at the clamp.
  - The value is a principal stress difference, on two axes: along and across the load. The two targets are easy to swap.
- spinner1958
  - Depth = 3.143 cm divided by the listed ratio. Only the square bar is 3.150 x 3.150 cm.
  - Choose torsion by its shape, not by its place in the list: bending and plate-like modes lie between.
  - Flat bars need a finer mesh, because the thin side sets the cell size.
- arreolalucas2016
  - Do not count the three rigid motions. Solve far enough above the wanted mode, and add up all four symmetry families before numbering, or the count is wrong.
  - Two modes can lie very close together. A mesh change can then swap their numbers.
  - Freeze the calibration rule, then the pair of constants, then solve the higher modes.
- liu2020
  - Only silicon continues into the end plate. The three films stop 1010 um from the root.
  - The plate is part of the 1100 um, not added to it.
  - Each layer is narrower than the one below and centred. The metal is one 30 um strip in the model.
  - Choose the bending modes by shape; twisting and sideways bending also occur.
- sanchezdehesa2010
  - 11 cm is the distance between cylinder centres, not the gap. The diameter differs between the samples, the grid does not.
  - The front distances (8.5 and 10 cm) count from the surface of the first row, not from its axis.
  - Reflected power comes from the two-microphone formula, because the experiment did it so. Do not use the scattered field alone or an integrated power flow.
  - Transmitted power is a squared pressure at one point, not power through a line.
  - The formula changes with the sign of the time factor. Check it on a plain hard wall, where all power is reflected.
- romerogarcia2011
  - x = 0 is at the centre of the first cylinders, not at the edge of the array.
  - The channel is a missing row of cylinders, so it is wider than a gap between two of them.
  - The pocket is a missing cylinder in the row next to the channel, fourth from the front. It is on one side only, so the model has no symmetry about the channel axis.
  - The gaps between cylinders are 1 cm. Sound passes through them, so mesh them finely.
  - The source and the point at x = 6.5 a must be inside the non-absorbing region. Repeat with a larger one.
  - Sharp peaks need the finer frequency step given in the blind file.
  - Freeze the rule for extra peaks (height, width, upper end) before the first solve. The number of measured peaks is not stated; grade by number, not by nearest value.

## Not in this round
- miserentino1972: the engine cannot build a cone. A model file has only boxes, cylinders and extruded shapes in 3D, and axisymmetric elasticity has no waves around the axis. It needs a revolved solid with second-order elements.
- pijolat2009: now grade C. The stated layers do not lead to the measured frequencies in a layered-plate formula; film thickness and constants are missing.
- messaoud2019: the engine cannot put an initial stress into an eigenmode study.
- mohan1999: the engine has no 3D magnetostatics.
- wang2017: the engine has no driven sound in 3D.
