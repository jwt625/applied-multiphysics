# Next blind runs: 16 papers, 17 files

Prepared 2026-12-26, checked by a second reader the same day. This file holds no measured values and does not say which simple estimates work, so runners may read it.

## Rules for the runner
- Read only: this file, the blind file, the engine code, `sims/`, the material files `materials/*.yaml` that the blind file needs, and for kittlaus2020 the rows of source tsubouchi1985 in `materials/observations/aln.csv`. For krupka2006 do not open `materials/silicon.yaml` or `materials/observations/silicon.csv`. Do not open `*.key.yaml`, the records and READMEs in the letter folders (P, K, X, L, M), `RIGHTS.md`, `references/`, `blind/SECOND-READER.md` or `blind/LEAKS-NEXT.md`.
- The blind file states inputs, limits, how to identify the mode, and what is reported only. Hash the setup before the first solve. Freeze the results before opening the key.
- Limits are those of the records and are not changed. Items marked (preparer) were fixed before any run.
- One heavy process at a time, Node heap at most 1536 MB.

## Ranking

"Memory" is our estimate from dimension and mesh size, not measured: small < 0.5 GB, medium 0.5 to 1.5 GB. "Runnable" was judged by reading the code, not by running.

| Rank | Paper | Batch | Physics | What is new | Memory | Blind file (`blind/`) | Material gaps |
|---|---|---|---|---|---|---|---|
| 1 | heldenfels1952 | C | heat to plane stress | 36 measured stress components, end effects of a free plate | small | `heldenfels1952-plate-thermal-stress.yaml` | 7075 aluminium: values given |
| 2 | kittlaus2020 | F | piezoelectric layered eigenmodes | surface waves on a five-layer stack, six pitches | small to medium | `kittlaus2020-aln-soi-saw-transducer.yaml` | AlN film constants from another source, given; oxide density from fused silica |
| 3 | xie2013 | D | driven acoustics, two ports | S-parameters and index retrieval of a folded-channel cell | small | `xie2013-labyrinth-cell-index.yaml` | none |
| 4 | wei2023 | B | 3D heat conduction | hot spots on a cooled chip, two coolers and two heater maps | medium | `wei2023-hot-spot-chip-conduction.yaml`, `wei2023-hot-spot-maps-array-cooler.yaml` | none |
| 5 | krupka2006 | D | microwave eigenmodes, axisymmetric | hybrid mode of azimuthal order 1 in a dielectric disk in a metal cavity | small | `krupka2006-silicon-dielectric-resonator.yaml` | quartz permittivity: sourced across the crystal axis, not along it |
| 6 | simons1993 | D | microwave hybrid mode, 2D | open slot line on silicon, five frequencies | small to medium | `simons1993-slotline-ring.yaml` | none |
| 7 | curtis1938 | A | axisymmetric magnetostatics | inductance to high accuracy, open boundary | small | `curtis1938-solenoid-inductance.yaml` | none |
| 8 | kukkadapu2026 | A | axisymmetric magnetostatics | mutual inductance against position, departure from a line | small | `kukkadapu2026-lvdt-nonlinearity.yaml` | magnet permeability assumed with a range; turns derived |
| 9 | phinney2009 | B | 3D heat, solid and gas | heat loss of thin legs through a gas gap | medium | `phinney2009-thermal-actuator-pressure.yaml` | nitrogen conductivity: air as stand-in |
| 10 | loi2018 | B | 2D heat conduction | nine attach and substrate stacks with one source | small | `loi2018-transfer-printed-laser-thermal.yaml` | InP, InAlAs, AlN ceramic: values given |
| 11 | koyaz2026 | E | anisotropic optical modes | backward quasi-phase matching, 14 widths, two processes | small | `koyaz2026-ln-backward-phase-matching.yaml` | film doping unknown: both fits listed |
| 12 | liu2026m | F | elastic and optical modes, axisymmetric | breathing mode of an undercut disk at three radii | small | `liu2026m-sic-microdisk-breathing-mode.yaml` | 4H-SiC elastic values given by the paper, isotropic |
| 13 | xu2008a | E | bent optical mode | very tight bend, resonance spacing with dispersion | small to medium | `xu2008a-si-ring-1p5um.yaml` | PMMA index set equal to oxide |
| 14 | zhu2011 | E | lossy optical modes | metal slot with a silicon core a few tens of nm wide | small | `zhu2011-al-si-plasmonic-slot.yaml` | HfO2 and metal values given |
| 15 | mueller2019 | C | near-incompressible elasticity, axisymmetric | nearly incompressible solid; prediction from two calibration depths | small | `mueller2019-pdms-cavity-shrinkage.yaml` | silicone modulus without effect: check it |
| 16 | yang2021 | C | plane elasticity, prescribed displacement | thin epoxy layer between two silicon beams, mixed loading | small | `yang2021-silicon-epoxy-dcb-stiffness.yaml` | epoxy given |

## Batches

| Batch | Papers | Shared setup | Do first |
|---|---|---|---|
| A | curtis1938, kukkadapu2026 | axisymmetric magnetostatics, homogenised coils, inductance matrix | curtis1938 (checks the outer boundary for the other) |
| B | wei2023 (2 files), loi2018, phinney2009 | steady heat with flux, convection and fixed temperature | wei2023 |
| C | heldenfels1952, mueller2019, yang2021 | static linear elasticity, small 2D meshes | heldenfels1952 |
| D | krupka2006, simons1993, xie2013 | waves in closed 2D sections; three separate modules (axisymmetric fields, guided modes, driven acoustics) | xie2013 |
| E | koyaz2026, xu2008a, zhu2011 | optical mode solver, index against wavelength, root search outside the engine | koyaz2026 |
| F | kittlaus2020, liu2026m | elastic eigenmodes with a rule to select modes | liu2026m |

Batch D is the least uniform. If two runners are free, give xie2013 to one of them alone.

## Before starting
- krupka2006: ready with one gap, the permittivity of quartz along its axis has no source; the blind file has a sensitivity run for it. If the spread over the support diameters exceeds the limit, the result is context only, as the blind file says.
- liu2026m: the optical part needs a new solve per azimuthal order.
- kittlaus2020: sort and select modes by the written rule before comparing; never take the nearest frequency.

## After these
51 further public records are graded A or B, are marked runnable now, and have neither a run nor a blind file. im2020 and colgan2023 already have blind files (`blind/SECOND-READER.md`, not for runners) and have not been run. Most of the rest are optical mode and electro-optic modulator cases. First candidates: boes2019, sun2025, malik2014, ryu2012, sacher2014, besse1994, renaud2023, sabatier2024.
