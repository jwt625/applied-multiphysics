# Fifth round of blind runs: 7 papers, 7 files

Prepared 2026-12-26 16:34 PST. **Leak check by another reader finished 2026-12-26 16:43 PST: no answer leaked; inputs corrected in five files, each correction checked again on the paper by a second reader. The seven blind files may be used.** This file holds no measured targets and does not say which simple estimates work, so runners may read it. No simulation was run to prepare it.

## Rules for the runner
- Read only: this file, `BRIEF-runner.md`, the blind file, the engine code, `sims/`, and the material files `materials/*.yaml` that the blind file needs.
- Do not open `*.key.yaml`, the records and READMEs in the letter folders (P, K, X, L, M, N), `RIGHTS.md`, `references/`, `blind/SECOND-READER.md` or any file with LEAKS in its name.
- The blind file states inputs, limits, how to identify the mode, and what is reported only. Hash the setup before the first solve. Freeze the results before opening the key.
- Limits are those of the records and are not changed. Choices under `main_run` were fixed before any run. A range under `missing` is a separate sensitivity run.
- One heavy process at a time, Node heap at most 1536 MB.
- Pointing to the key in a setup: `target` counts from 0 in the order of the blind file. `at` is the first cell of a row. Rows with two or three input columns are named with all cells, for example '16,2.5' or '31,1,1'.

## State per paper, 2026-12-26 16:46 PST
Leak check done for all seven on 2026-12-26. Limits, graded values, main runs and mode rules are unchanged. Hash the blind file as it is now; older copies are out of date.

| Paper | State | What the runner must know |
|---|---|---|
| sun2022 | ready; wording corrected | every second finger carries the signal, the others are grounded; a thin seed layer under the molybdenum has no stated thickness and is left out; two close modes of similar strength can occur, so report both sums |
| burgess1923 | ready; four sizes corrected | hub apex and rim radii are new. The hub apex of the straight wheel is read from the drawing, 5 15/16 in; the figure prints 5 5/16 in, which does not fit its own drawing. Put one extra run with 5 5/16 in into the setup before the first solve, report only |
| hersh1979 | ready; one air temperature corrected | the square grid for 16, 36 and 64 holes is assumed; say so in the result |
| brooke2020 | ready; unchanged | a plate at the back is a planned sensitivity run |
| stang1943 | ready; mean areas corrected | these areas are not used; take gross and net area from the sizes |
| levy1949 | ready; unchanged | - |
| hickmann2002 | ready; definition corrected | first average the transmitted power over the band for every stack, then fit. **Centre and width of the band never count as passed**: the averaging bands show the centre. Only the two decay values are graded. The wave direction is an assumption |

A limit that treats single points apart says nothing about their size.

## Ranking

By physics or boundary conditions not yet covered, a clear geometry, memory, and data that can be published. Expected agreement was not used. "Memory" is our estimate from dimension and mesh size, not measured: small < 0.5 GB, medium 0.5 to 1.5 GB. "Runnable" was judged by reading the code, not by running.

| Rank | Paper | Batch | Physics | What is new | Memory | Blind file (`blind/`) | Input gaps |
|---|---|---|---|---|---|---|---|
| 1 | sun2022 | D | piezoelectric plate, eigenmodes | free plate with fingers, three margins | small | `sun2022-aln-plate-resonator.yaml` | film constants |
| 2 | burgess1923 | C | thermal stress, axisymmetric | full wheel section, bending of a conical plate, movement of the hub | small | `burgess1923-heated-rim-wheels.yaml` | one temperature curve for both wheels |
| 3 | hersh1979 | B | 3D acoustic eigenmodes | cavity open to a half space through 1 to 64 holes | medium | `hersh1979-clustered-hole-resonators.yaml` | pattern of 16 and more holes |
| 4 | brooke2020 | B | axisymmetric acoustic eigenmodes | long stack of thin cavities on one channel, eight samples | small | `brooke2020-pancake-absorber.yaml` | number of layers; no friction |
| 5 | stang1943 | A | plane stress, static | three holes with stiffened edges | small | `stang1943-perforated-plate-column.yaml` | bolts taken as a bond |
| 6 | levy1949 | A | plane stress, static | strain map around a loaded, reinforced hole | small | `levy1949-pin-loaded-hole.yaml` | share of the edge angles |
| 7 | hickmann2002 | E | driven microwaves, periodic sides | decay per layer of a crystal of hollow pipes, two polarisations | small | `hickmann2002-acrylic-pipe-gap.yaml` | wave direction assumed; two graded numbers only, band centre never counted |

## Batches

| Batch | Papers | Shared setup | Do first |
|---|---|---|---|
| A | levy1949, stang1943 | 2D plane stress with strips of different thickness, written as different E | levy1949 (one run) |
| B | brooke2020, hersh1979 | acoustic eigenmodes of cavities, hard walls, zero pressure at the open end | brooke2020 (axisymmetric) |
| C | burgess1923 | axisymmetric thermal stress | straight plate, then conical plate |
| D | sun2022 | piezoelectric eigenmodes in a cross-section | middle margin |
| E | hickmann2002 | periodic cell with a plane wave | stack of 6 rows |

## Engine facts, read in the code on 2026-12-26
- 2D elasticity takes one thickness per physics, and it only scales forces. Parts of other thickness: multiply E by the thickness ratio. This is exact in plane stress if the Poisson ratio is the same. Stresses in such a part are then scaled too; strains are not.
- Rollers need a side parallel to an axis. A given displacement can be put on any boundary, also on a circle.
- Acoustic eigenmodes work in 2D, axisymmetric (no waves around the axis) and 3D. Allowed boundaries: hard wall, and pressure with p = 0. No loss, no impedance. A closed room has a mode at zero; a model with a p = 0 boundary has none.
- 3D acoustics for layered shapes: `extrude` with one sketch per layer; the plate layer holds only the holes, so the plate itself is simply not meshed. The eigen solver factors the matrix directly, so memory grows fast with refinement. `sims/box-acoustics.yaml` is the closest acoustic file.
- Axisymmetric elasticity takes isotropic E and nu and one thermal-expansion coupling with one reference temperature. Temperature on a boundary may be an expression in r and z. Output: srr, szz, sphi, srz and displacements; strain is not an output, take it from displacements.
- Piezoelectric eigenmodes in 2D are plane strain. Metals enter with E and nu, the nitride with its stiffness tensor; `crystals: cut z, propagation x` puts the axis along the plate normal. Ground = shorted, terminal = floating without charge. `sims/aln-on-soi-surface-waves.yaml` is the pattern.
- 2D microwaves: periodic sides work with a plane wave and absorbing layers, not with ports. `sims/floquet-slab-oblique.yaml` is the pattern. TM is E out of the plane, TE is H out of the plane.

## Before starting
Before the first solve, plot the geometry and compare it with the blind file. Points that are easy to get wrong:

- levy1949
  - The pin pulls towards the near end, which is free. The far end is held.
  - Strains are asked, not stresses. The ring is thicker than the sheet; its strain needs no correction, its stress does.
  - Scale to the full force of the whole panel, not of the half model.
- stang1943
  - Load is carried by plate and angles together. The first target divides by gross area, the second by net area, angles included in both.
  - Stress is right only where the plate has its own thickness; the hole edge is there.
  - All three holes must be in the model, also for the widest spacing.
- brooke2020
  - The first plate is part of the stack length; the last cavity ends at the rigid back.
  - All cavities of a sample get the same thickness, chosen so that the stack has the printed length. It differs from the nominal one.
  - Choose the mode by shape. The piece of tube has modes of its own.
- hersh1979
  - The four holes stand in one row. The larger numbers are square grids.
  - Spacing is given over the hole diameter, centre to centre.
  - With an even number of holes per side the symmetry planes run between holes; with the row of four one plane cuts all of them.
  - Correct every frequency to the air temperature of its own test before taking a ratio.
- burgess1923
  - The stress of the paper is a strain converted with E, after the free expansion is taken away. It is not the radial stress of the model.
  - It is a mean over 2 in, not a point value.
  - The hub stands out on one side. Check which side has the flange before reading the surface.
  - The expansion law is a total from 0 C, the wheel starts at 19 C.
- sun2022
  - The bottom sheet ends with the finger area; the margins are bare nitride.
  - The plate is 72 um plus two margins wide.
  - Many modes lie in the search range. Use the rule of the blind file, not the closest frequency.
  - All electrodes are grounded for the series resonance.
- hickmann2002
  - The pipes are hollow; leave air inside and between them.
  - One row is not one period of the grid along the beam: rows are shifted by half a period.
  - Average the power over the band for each stack length first, then fit the fall over several lengths; one stack alone is not enough, because the surfaces reflect too.
  - The averaging bands belong to the definition of the graded value.

## Not in this round
- oria2013: the answer is a well-known nominal value, so no blind test is possible.
- davis1954, richoux2014: the engine has no driven sound in axisymmetric or 3D models and no periodic acoustic cell.
- mortada2017, dai2008, othman2016, coffy2021, kakou2026: an input is missing.
- hersh1979 single holes, goepfert2023, moleron2015, hill1993, takigawa2019, hund1925: suited to checks of the input, not to blind runs.
