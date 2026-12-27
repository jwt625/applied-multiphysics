# Third round of blind runs: 24 papers, 24 files

Prepared 2026-12-26 14:53 PST. Second reading finished 2026-12-26 15:06 PST: every blind file was compared with the page images of its paper, and the check for answer numbers passes for all 24. This file holds no measured values and does not say which simple estimates work, so runners may read it.

## Rules for the runner
- Read only: this file, `BRIEF-runner.md`, the blind file, the engine code, `sims/`, and the material files `materials/*.yaml` that the blind file needs. For stanfield2019 also the rows of sources tsubouchi1985 and urban2021 in `materials/observations/aln.csv` and of source xu2023 in `materials/observations/si3n4-film.csv`.
- Do not open `*.key.yaml`, the records and READMEs in the letter folders (P, K, X, L, M), `RIGHTS.md`, `references/`, `blind/SECOND-READER.md` or any file with LEAKS in its name.
- The blind file states inputs, limits, how to identify the mode, and what is reported only. Hash the setup before the first solve. Freeze the results before opening the key.
- Limits are those of the records and are not changed. Items marked (preparer) or (second reader) were fixed before any run. A range under `missing` is a separate sensitivity run.
- densmore2009: the key holds one more condition for the spiral, to be applied after the freeze.
- One heavy process at a time, Node heap at most 1536 MB.
- Pointing to the key in a setup: `target` counts from 0 in the order of the blind file. `at` is the first cell of a row, for example 210. A row with two coordinates is named with both, for example '252.5,50' in the second target of baghban2017. A named value uses its name, for example 'block, no trench'.

## Ranking

By physics or boundary conditions not yet covered, a clear geometry, memory, and data that can be published. Expected agreement was not used. "Memory" is our estimate from dimension and mesh size, not measured: small < 0.5 GB, medium 0.5 to 1.5 GB. "Runnable" was judged by reading the code, not by running.

| Rank | Paper | Batch | Physics | What is new | Memory | Blind file (`blind/`) | Input gaps |
|---|---|---|---|---|---|---|---|
| 1 | stanfield2019 | C | elastic eigenmodes, axisymmetric | layered disk held only near its centre, with a ring mesa | small | `stanfield2019-aln-ring-modulator.yaml` | AlN and nitride film constants from other sources, given |
| 2 | ryu2012 | C | 3D thermal stress | periodic array of blind copper vias, stress near a free surface | medium | `ryu2012-tsv-raman.yaml` | none |
| 3 | malik2014 | B | 3D heat conduction | heater length against heat flow along the guide, trenches | medium | `malik2014-germanium-midir-undercut-heater.yaml` | trench width read from a figure |
| 4 | kim2020 | B | heat, frequency response | amplitude and phase over a factor of 20 in frequency, one calibration point | small | `kim2020-polymer-phase-shifter-transient.yaml` | polymer diffusivity calibrated at 500 Hz |
| 5 | sacher2014 | E | driven waves, port, open space | two-layer grating with different teeth, tilted fibre overlap | medium | `sacher2014-dual-level-coupler.yaml` | angle in air or fluid not stated |
| 6 | wendel2019 | D | electrostatics and line equations | strongly anisotropic crystal, line that changes direction | small | `wendel2019-niobium-line-on-rutile.yaml` | crystal normal inferred; permittivity from the literature, not checked at 1.4 K |
| 7 | sun2025 | B | heat, axisymmetric, transient | thin conducting slab that spreads heat, two ring sizes | small | `sun2025-sic-ring-heater.yaml` | film conductivity assumed, bulk values as upper bound |
| 8 | xu2021 | E | driven waves, port, open space | sub-wavelength ridges, vertical emission, period sweep | medium | `xu2021-blazed-vertical-coupler.yaml` | number of periods; depth of the narrow trenches |
| 9 | schall2016 | B | heat, axisymmetric, transient | heater without thickness 240 nm above a ring | small | `schall2016-graphene-heater-ring.yaml` | HSQ conductivity assumed, wide range |
| 10 | baghban2017 | G | optical modes and transfer matrix | stop band of a side-wall grating, two shapes, two lengths | small | `baghban2017-tfln-sidewall-bragg.yaml` | width definition fixed beforehand |
| 11 | boes2019 | F | leaky optical modes | anisotropic film with absorbing side layers | small to medium | `boes2019-ln-lateral-leakage.yaml` | nitride index from another device |
| 12 | besse1994 | G | lateral modes and propagation | multimode coupler against wavelength and width | small | `besse1994-inp-mmi.yaml` | side index from a stated equivalent width |
| 13 | soldano1994 | F | lossy optical modes | 5 nm metal layer, small index difference | small to medium | `soldano1994-inp-metal-clad-splitter.yaml` | indices given at 1550 nm only |
| 14 | kitoh1995 | F | bent optical modes | junction offsets between bends | small | `kitoh1995-silica-offset-bends.yaml` | none |
| 15 | densmore2009 | A | heat and optical mode | many wires under a folded heater, 13 lengths, rise time | small to medium | `densmore2009-folded-spiral-switch.yaml` | wafer thickness |
| 16 | zhu2019 | A | heat and optical mode | conducting block and air trenches, four devices | small | `zhu2019-aln-block-heater.yaml` | AlN film conductivity |
| 17 | seo2025 | A | heat and optical mode | partly etched silicon slab, two layouts | small | `seo2025-soi500-heater-slab.yaml` | none |
| 18 | sun2016 | C | plane elasticity, bending | molding compound on silicon, warpage change on heating | small | `sun2016-emc-silicon-strip-heating.yaml` | modulus read from a figure |
| 19 | guha2013 | F | optical mode, temperature | cladding with a negative index change with temperature | small | `guha2013-tio2-clad-ring.yaml` | coating value from the literature |
| 20 | sabatier2024 | D | axisymmetric magnetostatics | measured planar spirals as coupled rings | small | `sabatier2024-spiral-inductors-65nm.yaml` | metal thickness not given |
| 21 | im2020 | E | driven waves, port, open space | reflection from the substrate, two layer stacks | medium | `im2020-sin-grating-antenna.yaml` | duty cycle read from a drawing |
| 22 | lin2022 | A | heat and optical mode | three passes under one heater | small | `lin2022-spiral-and-straight-switch.yaml` | edge of the side silicon read from a figure |
| 23 | renaud2023 | H | electrostatics, Pockels effect, optical mode | four gaps, visible wavelengths | small | `renaud2023-visible-mzm-gap-sweep.yaml` | side-wall angle |
| 24 | nelan2022 | H | electrostatics, Pockels effect, optical mode | strip-loaded film without etch, electrodes on oxide, line impedance | small | `nelan2022-sin-loaded-index-fluid.yaml` | nitride permittivity from another film |

Eight papers are optical-mode or modulator cases (batches F, G, H), the limit set for this round. The heat papers of batches A and B use a mode solve as a second step.

## Batches

| Batch | Papers | Shared setup | Do first |
|---|---|---|---|
| A | densmore2009, lin2022, seo2025, zhu2019 | 2D steady heat below a heater, index change of the mode, power for a phase of pi | lin2022 (one section, checks the shared scripts) |
| B | sun2025, schall2016, malik2014, kim2020 | heat only, or heat with a separate mode run: two axisymmetric rings, one 3D, one frequency response | schall2016 |
| C | ryu2012, sun2016, stanfield2019 | linear elasticity: 3D cell, plane strip, eigenmodes | sun2016 |
| D | sabatier2024, wendel2019 | low-frequency fields and a sum or line formula outside the engine | sabatier2024 |
| E | im2020, sacher2014, xu2021 | 2D driven waves: port, absorbing layers, field on a line above the grating | im2020 (needs no fibre overlap) |
| F | boes2019, soldano1994, kitoh1995, guha2013 | optical mode solver: leakage, metal loss, bends, temperature | guha2013 |
| G | besse1994, baghban2017 | modes from the engine or a slab solver, then propagation or transfer matrix in a script | besse1994 |
| H | renaud2023, nelan2022 | electrode field, index change, line capacitance | renaud2023 |

Batch B is the least uniform. If two runners are free, give malik2014 to one of them alone.

## Before starting
- Geometry is described in the blind files as drawn in the paper. Before the first solve, plot the materials of the section and compare the plot with the blind file: which layers cover what, and from which plane a height is counted. Points that are easy to get wrong:
  - renaud2023: the top oxide fills the space between the electrodes. There is none on the metal.
  - sun2025: the oxide over the ring is conformal, not flat.
  - lin2022: a silicon film as thick as the guides runs on both sides of them.
  - densmore2009: the wires under the folded heater are not evenly spread. There is a space on each side of the centre wire. Oxide thicknesses count from the wire axis.
  - besse1994: the ridge ends at the top of the core, which runs on beside it.
  - sacher2014: the lower silicon teeth stand on the buried oxide and start nearer to the waveguide than the nitride teeth.
  - stanfield2019, ryu2012: which faces are free and which are held is stated face by face. Follow it literally.
- im2020: limits, main run and scan are in its blind file. The scan is wider than the band of the paper.
- sacher2014, xu2021: the overlap with a fibre mode has to be written as a line integral. Test it first on a Gaussian beam in free space, where the result is known. Check the tooth positions on a plot of the index before the first solve.
- sun2025, schall2016: the mode solver takes no axisymmetric mesh. Combine the axisymmetric temperature with a planar mode run in a script. Run the full conductivity range given under `missing` and report it next to the main run.
- lin2022: the 4 um between passes is a centre-to-centre distance. The text calls it a gap; the radii in Fig. 1c settle it.
- renaud2023, nelan2022: `sims/tfln-mzm-pushpull.yaml` overrides the library constants of lithium niobate. Remove the override.
- renaud2023: a point passes only if both sets of constants are within the limit.
- stanfield2019: select the mode by the written rule, never by the nearest frequency.
- malik2014, guha2013 and renaud2023 also contain values computed with COMSOL. They were left out of the blind files and keys and must not be used after the freeze either.

## Not in this round
- colgan2023: not ready. Its blind file asks for a heat transfer coefficient that has to be predicted first, and the engine has no fluid flow.
- 28 further public records are graded A or B, are marked runnable now, and have neither a run nor a blind file. 22 are optical-mode or modulator cases, held back by the limit of eight. The others:
  - dong2010: close to the ring heaters of batch B, reserve.
  - gao2023: the copy carries a restricted-use mark; clear the rights first.
  - maeder2022: the power values in the paper disagree with each other.
  - fernandes2019: no graded target.
  - xiang2021a: a single number to compare.
  - timurdogan2017: needs a sourced silicon index from 1.08 to 1.20 um.
