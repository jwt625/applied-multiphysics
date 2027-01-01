# Which parts of the models have a control in the interface

Job 0A of DevLog-101. Made by `apps/web/scripts/rebuild/coverage.ts`; all parts, all models and all ids: `interface-coverage.json` (`--write` makes it again, `--parts` prints every part without a full control).

Correction, 2027-01-01: "listed" here means an entry in `EXAMPLE_TYPES`. Measured models take their type from their record, so 81 of the 96 called unlisted have a card on the site; 15 files have none.

Scope: all 296 files of `sims/` (owner, 2026-12-31). 200 are listed in the library, 96 are not. The unlisted ones are rebuilt too but not published: they are marked (u), and nothing of them goes to the library or the site.

## After the repairs (2026-12-31 23:15 PST)
- 297 files now (201 listed, 96 unlisted). All 297 have a control for every value; before the repairs, on the same 297 files, 210 had one for the calculation and its results, and 82 had no gap of any kind.
- Still read from the code: `coverage.ts` was changed together with the forms, so it shows that an editor exists and writes the same value, not that it works on the page. Clicks: `DevLog/lanes/2026-12-31-interface-gaps.md`.
- 12 kinds of part are still one line with a plain list ("1, 2, 5 GHz"), among them the names of leaning walls.
- Correction: the camera could be saved before, with Camera, Save in the toolbar of the picture, and hidden parts were saved as they were hidden. Missing were removing the camera, typing values, the menu of the row and the phone.
- `interface-coverage.json` has the new state. All below is the state before the repairs.

## Result
- 210 (137 listed, 73 unlisted) of 296 models have a control for everything that their calculation and results need, saved views, sources and notes aside. 5 (3 listed, 2 unlisted) more need only another name for an entry. 82 (29 listed, 53 unlisted) have no gap of any kind.
- This is read from the code, not clicked. Whether the controls work on the page is for the builder and the visitors.
- 815 parts (path, form of the value and outcome): 759 have a control, 16 take a plain list in one line ("1, 2, 5 GHz"; counted as a control), 23 only as code, 10 are refused, 7 have no control, 0 unknown.
- Every type of entry that the files use is in the "+" and the right-click menu of its row, and is added at its place in the order of the file. The 10 refusals are all about names.
- No gap needs the engine: it solves all these values when they come from a file.

## Gaps by cause
States: code = brackets or braces must be typed into one line; refused = a control is there and does not take the value; none = no control. Sizes are estimates. A model can have several gaps, so the columns do not add up. Paths of the repair are below `apps/web/src/lib/` unless they begin with `packages/`.

### Stop the calculation or a result
| What is missing | State | Cause | Parts | Stops | Listed | Unlisted | Examples | Place of the repair | Size | Engine |
|---|---|---|---|---:|---:|---:|---|---|---|---|
| Lists whose entries hold a region, a second list or complex numbers (absorbing layers of modes, doping, circuit elements, conductivity per region, graded media, parts of an equation, heating-up times) | code | the same rule: one entry with a selection, a pair or a group turns the list into one line of text | `physics.acoustics.settings.graded`, `physics.circuit.settings.elements`, `physics.em-modes.settings.pml`, `physics.emw-2d.settings.graded`, `physics.equation.settings.parts`, `physics.heat.settings.conductivity`, `physics.heat.settings.response`, `physics.semiconductor.settings.doping` | 20 | 14 | 6 | complex-potential-levels, devsim-diode-1d, leaky-si-wire, line-between-capacitors, line-current-index-by-angle | `schema/form.ts:128`, `workbench/Settings.svelte:339` | M | no |
| Crystal axes as three numbers [1, 1, 0] in a list of materials | code | a list gets fields only when each entry holds single values; three bare numbers count as no form, so the whole list is one line of text | `physics.elastic.settings.crystals`, `physics.electrostatics.settings.crystals`, `physics.emw.settings.crystals` | 19 | 18 | 1 | channel-guided-sound, clamped-ln-drum, ln-beam-cavity, ln-beam-light-and-motion, ln-film-on-silicon-100ghz | `schema/form.ts:128` | S | no |
| Material values that depend on direction (index, permittivity, stiffness, piezoelectric and electro-optic constants) | code | the value field of a material takes one text; symmetry and components are typed in braces | `materials.override.C`, `materials.override.compliance`, `materials.override.e_piezo`, `materials.override.eps_r`, `materials.override.n`, `materials.override.r_eo` | 18 | 5 | 13 | stretched-film-ring-in-tube, tfln-mzm-eo, tfln-mzm-pushpull, tfln-rib-air, tfln-rib-oxide | `workbench/MaterialForm.svelte:90` | M | no |
| Leaning walls and narrowing layers of an extrusion | code | the table of layers has no form for slopes, and the map of levels has none at all | `geometry.extrude.settings.layers[].slopes`, `geometry.extrude.settings.map` | 14 | 14 | 0 | car-radar-echo, coupled-coplanar-resonator-filter, fan-probe-guide-to-chip-line, fibre-into-silicon-taper, ln-beam-cavity | `ui/table.ts:53` | L | no |
| Even or odd fields across a mirror plane of the results | code | values under names of physics have no editor | `results.datasets.mirror.parity` | 13 | 13 | 0 | fibre-into-silicon-taper, flat-guide-round-tube, ln-strips-end-electrodes, pads-above-silicon-chip, probe-pads-on-silicon | `schema/form.ts:114` | S | no |
| A name that a layer or another inner entry has already | refused | the forms want every name once in the whole model, the check of the file does not; another name does the same work | `materials`, `physics.elastic.roller`, `physics.electrostatics.ground`, `physics.electrostatics.terminal`, `physics.emw.pml`, `physics.emw.port`, `results.plots.plot3d` | 9 | 7 | 2 | bent-tapered-steel-strip, car-radar-echo, coplanar-line-two-ports, ln-ridge-on-sapphire-sound, metal-comb-on-ln-ridge | `state/edit-base.ts:138`, `packages/spec/src/duplicates.ts:7` | S | no |
| Dispersion per material for the group index | code | the setting is a switch or a group of values per material; a choice between forms has no editor | `physics.em-modes.settings.dispersion` | 7 | 4 | 3 | si-strip-te0-ng, sin-strip, tfln-mzm-eo, tfln-rib-air, graphene-heater-ring-mode (u) | `schema/form.ts:114` | S | no |
| Number or values of contour lines | code | a choice between a count and a list of values has no editor | `results.plots.plot2d.items.contour.levels` | 4 | 4 | 0 | coil-pair-permeable-disc, magnetic-hose, shield-can-three-rings, two-disc-magnets | `schema/form.ts:114` | S | no |
| Another published value set of a library material | code | names under names of properties have no editor | `materials.alternative` | 1 | 0 | 1 | visible-ln-mzm-oxide-gap (u) | `workbench/MaterialForm.svelte:90` | S | no |

The three rows of `dispersion`, `parity` and `levels` share one place, and so do crystal axes and lists with regions: two repairs in `schema/form.ts` and the editor that shows their result serve 59 models.

Names: a layer of an extrusion counts as taken for every other entry (`allIds`), while the check of the file (`duplicates.ts`) lets it pass. It depends on the order: an entry made before the layer gets its name, since the table of layers does not ask.

### Saved views, sources and notes
The calculation and its numbers are the same without them.

| What is missing | State | Cause | Parts | Stops | Listed | Unlisted | Examples | Place of the repair | Size | Engine |
|---|---|---|---|---:|---:|---:|---|---|---|---|
| A source or an assumption for a place that the list does not offer | none | the list of places leaves out whole lists of conditions and sizes of a refinement | `assumptions.paths`, `provenance.place` | 128 | 117 | 11 | au-air-spp, beam-with-blocks-bands, bimetal-strip, bow-tie-antenna, bragg-mirror-ports | `state/notes.ts:34` | S | no |
| Saved views: camera, zoom, hidden parts of geometry, mesh and plots | none | the tree leaves them out of the form and no button writes them | `model.views`, `results.plots.plot2d.view`, `results.plots.plot3d.view` | 99 | 92 | 7 | beam-with-blocks-bands, bent-tapered-steel-strip, bow-tie-antenna, car-radar-echo, channel-guided-sound | `state/tree.ts:58`, `state/tree.ts:101` | M | no |
| Kinds of origin that the list does not offer | none | the list is shorter than what the files use | `provenance.basis` | 12 | 6 | 6 | chip-warpage-2d, si-grating-coupler-2d, si-microheater-to, si-slot-slab, sin-strip | `state/origins.ts:11` | S | no |

## Creating and ordering
- Adding was run with the operations of the menus (`modelAddMenu`, `treeOpPatch`, `addMenu`, `addPatch`), entry by entry in the order of the file, for shapes, materials, physics, conditions, couplings, mesh size and refinements, studies, sweeps, datasets, evaluations, tables, plots and their items.
- "+" and right-click use one list (`state/tool-entries.ts`, `nodeEntries`), which `test/tool-entries.test.ts` guards.
- Move up and Move down exist for every list of entries; parameters and the mesh size have no order.

## Classes
Each file is in exactly one class, by its physics and studies; the first rule that fits counts: semiconductor or general equation 12; guided modes 1; waves with any other physics, or currents with any other physics, 12; 2D waves 2; 3D or axisymmetric waves 3 with a frequency study, else 4; solid with voltage 10, also in water; sound 11; magnetic 6; solid 9 with modes, bands or frequencies, else 8; heat alone 7; electrostatics, currents, circuits 5.

| Class | Models | Listed | Unlisted | Buildable |
|---|---:|---:|---:|---:|
| 1 Guided light in 2D, with heat, voltage or current | 52 | 26 | 26 | 31 |
| 2 Waves in 2D: ports, gratings, scattering, resonances, bands | 23 | 19 | 4 | 22 |
| 3 Waves in 3D, driven: ports, antennas, lines | 20 | 20 | 0 | 12 |
| 4 Resonators for waves, 3D and axisymmetric | 12 | 10 | 2 | 10 |
| 5 Electrostatics, currents, circuits | 19 | 16 | 3 | 13 |
| 6 Magnetics and eddy currents | 18 | 11 | 7 | 14 |
| 7 Heat: stationary, time, harmonic | 31 | 17 | 14 | 28 |
| 8 Solids: stress, thermal stress, contact, moisture, rubber | 28 | 17 | 11 | 24 |
| 9 Vibration and elastic bands | 21 | 14 | 7 | 16 |
| 10 Piezoelectric devices | 38 | 32 | 6 | 18 |
| 11 Sound, and sound with solids | 19 | 6 | 13 | 17 |
| 12 Semiconductors, general equation, several physics in a chain | 15 | 12 | 3 | 5 |
| Total | 296 | 200 | 96 | 210 |

Debatable: solids with voltage under water (3 listed) stand in 10 and not in 11, because of their electrodes; light and sound crystals computed with the sound physics (unlisted) stand in 11.

## Models with a gap in the calculation or the results
Number of parts without a control; the causes are the ids of `interface-coverage.json`. Views and notes of all models are counted there.

| Model | Class | Calculation | Results | Causes |
|---|---:|---:|---:|---|
| bent-tapered-steel-strip | 9 | 1 | 0 | name-taken |
| car-radar-echo | 3 | 2 | 0 | leaning-walls, name-taken |
| channel-guided-sound | 9 | 1 | 0 | crystal-axes |
| clamped-ln-drum | 10 | 1 | 0 | crystal-axes |
| coil-pair-permeable-disc | 6 | 0 | 1 | contour-levels |
| complex-potential-levels | 12 | 1 | 0 | lists-with-regions |
| coplanar-line-two-ports | 3 | 2 | 0 | name-taken |
| coupled-coplanar-resonator-filter | 3 | 1 | 0 | leaning-walls |
| devsim-diode-1d | 12 | 1 | 0 | lists-with-regions |
| fan-probe-guide-to-chip-line | 3 | 1 | 0 | leaning-walls |
| fibre-into-silicon-taper | 3 | 1 | 1 | leaning-walls, mirror-parity |
| flat-guide-round-tube | 3 | 0 | 1 | mirror-parity |
| leaky-si-wire | 1 | 1 | 0 | lists-with-regions |
| line-between-capacitors | 5 | 1 | 0 | lists-with-regions |
| line-current-index-by-angle | 2 | 1 | 0 | lists-with-regions |
| ln-beam-cavity | 12 | 2 | 0 | crystal-axes, leaning-walls |
| ln-beam-light-and-motion | 12 | 2 | 0 | crystal-axes, leaning-walls |
| ln-block-between-block-rows | 10 | 1 | 0 | leaning-walls |
| ln-film-on-silicon-100ghz | 10 | 1 | 0 | crystal-axes |
| ln-line-beside-shield | 10 | 1 | 0 | leaning-walls |
| ln-ridge-on-sapphire-sound | 10 | 2 | 0 | leaning-walls, name-taken |
| ln-shield-cell-1d | 10 | 1 | 0 | leaning-walls |
| ln-shield-cell-2d | 10 | 1 | 0 | leaning-walls |
| ln-silicon-bender | 10 | 1 | 0 | crystal-axes |
| ln-strips-end-electrodes | 5 | 1 | 1 | crystal-axes, mirror-parity |
| ln-to-silicon-sound-guide | 10 | 1 | 0 | crystal-axes |
| ln-transducer-cell-on-silicon | 10 | 1 | 0 | crystal-axes |
| magnetic-hose | 6 | 0 | 1 | contour-levels |
| metal-comb-on-ln-ridge | 10 | 1 | 0 | name-taken |
| package-moisture-warpage | 8 | 1 | 0 | crystal-axes |
| pads-above-silicon-chip | 5 | 0 | 1 | mirror-parity |
| pn-junction | 12 | 1 | 0 | lists-with-regions |
| probe-pads-on-silicon | 5 | 0 | 1 | mirror-parity |
| shield-can-three-rings | 6 | 0 | 1 | contour-levels |
| si-strip-te0-ng | 1 | 1 | 0 | dispersion-group |
| si-wire-bend | 1 | 1 | 0 | lists-with-regions |
| silicon-beam-crystal-cell | 4 | 0 | 1 | mirror-parity |
| silicon-cantilever-vibration | 9 | 1 | 0 | crystal-axes |
| silicon-diode | 12 | 1 | 0 | lists-with-regions |
| silicon-guide-between-metal-guides | 3 | 1 | 1 | leaning-walls, mirror-parity |
| silicon-guide-vibration-shield | 9 | 1 | 1 | crystal-axes, mirror-parity |
| silicon-guide-widening | 3 | 1 | 1 | leaning-walls, mirror-parity |
| silicon-hot-strip | 7 | 1 | 0 | lists-with-regions |
| silicon-nanobeam-breathing-cell | 12 | 1 | 1 | crystal-axes, mirror-parity |
| silicon-plate-waves | 9 | 1 | 0 | crystal-axes |
| silicon-strip-on-metal-comb | 10 | 2 | 0 | crystal-axes, name-taken |
| silicon-wavy-beam-light-and-motion | 12 | 1 | 1 | crystal-axes, mirror-parity |
| sin-strip | 1 | 1 | 0 | dispersion-group |
| sound-source-in-graded-air | 11 | 1 | 0 | lists-with-regions |
| stretched-film-ring-in-tube | 11 | 3 | 0 | crystal-axes, name-taken, tensors |
| tes-chip-steady | 7 | 1 | 0 | lists-with-regions |
| tethered-ln-plate-heat | 7 | 1 | 0 | lists-with-regions |
| tethered-silicon-guide-cell | 4 | 0 | 1 | mirror-parity |
| tfln-mzm-eo | 1 | 4 | 0 | dispersion-group, tensors |
| tfln-mzm-pushpull | 1 | 3 | 0 | tensors |
| tfln-rib-air | 1 | 2 | 0 | dispersion-group, tensors |
| tfln-rib-oxide | 1 | 1 | 0 | tensors |
| thin-nitride-strip-substrate-leakage | 1 | 1 | 0 | lists-with-regions |
| transducer-into-silicon-plate | 10 | 1 | 0 | crystal-axes |
| two-coupled-resonators | 5 | 1 | 0 | lists-with-regions |
| two-disc-magnets | 6 | 0 | 1 | contour-levels |
| two-pads-in-cavity | 12 | 0 | 1 | mirror-parity |
| two-wired-ln-blocks | 10 | 1 | 0 | leaning-walls |
| aln-on-soi-surface-waves (u) | 10 | 3 | 0 | tensors |
| aln-plate-resonator-six-fingers (u) | 10 | 3 | 0 | tensors |
| aln-stack-overtones (u) | 10 | 3 | 0 | tensors |
| copper-via-array-surface-stress (u) | 8 | 1 | 0 | name-taken |
| flax-laminate-curvature (u) | 8 | 1 | 0 | tensors |
| glass-panel-buildup-step (u) | 8 | 1 | 0 | name-taken |
| graphene-heater-ring-mode (u) | 1 | 1 | 0 | dispersion-group |
| ln-on-sapphire-mzm-4um (u) | 1 | 3 | 0 | tensors |
| ln-rib-substrate-leakage (u) | 1 | 2 | 0 | lists-with-regions, tensors |
| nitride-loaded-ln-leakage (u) | 1 | 1 | 0 | lists-with-regions |
| nitride-loaded-ln-mzm (u) | 1 | 1 | 0 | dispersion-group |
| nitride-loaded-ln-mzm-unclamped (u) | 1 | 3 | 0 | dispersion-group, tensors |
| pzt5a-disc-resonances (u) | 10 | 3 | 0 | tensors |
| pzt5a-rod-resonances (u) | 10 | 3 | 0 | tensors |
| rutile-cpw-quarter-wave (u) | 5 | 2 | 0 | crystal-axes, tensors |
| si-ring-tight-bend (u) | 1 | 1 | 0 | lists-with-regions |
| si-wire-on-pillar (u) | 10 | 1 | 0 | tensors |
| silica-offset-bend (u) | 1 | 1 | 0 | lists-with-regions |
| silicon-rib-junction-capacitance (u) | 12 | 1 | 0 | lists-with-regions |
| silicon-strip-titania-coating (u) | 1 | 1 | 0 | lists-with-regions |
| tfln-mzm-7um-gap (u) | 1 | 2 | 0 | tensors |
| visible-ln-mzm-oxide-gap (u) | 1 | 1 | 0 | material-alternative |
| visible-ln-mzm-oxide-gap-unclamped (u) | 1 | 2 | 0 | tensors |

## Models that should be buildable today
Listed (137): acoustic-duct, anti-reflection-glass-wedges, anti-reflection-quarter-wave-layer, au-air-spp, beam-with-blocks-bands, bimetal-strip, bow-tie-antenna, box-acoustics, bragg-mirror-ports, bump-array-thermal, chip-warpage-2d, chirped-finger-transducer, coax-cavity-rod, coax-line, coax-pin-before-pads, coax-to-round-flat-guide, coax-to-wr10-launcher, coil-current-crowding, coplanar-rings, copper-rod-seven-plates, cpw-halfspace, cpw-sapphire, cpw-si-interposer, curled-horn-on-board, cylinder-cavity, cylinder-cavity-axisym, cylinder-cavity-qd, dealii-step7, die-warpage-3d, dispersion-reactor, drilled-cavity, eddy-hollow-cylinder, egg-in-changing-water, fibre-vibration-weight, flexure-gripper, floquet-slab-oblique, folding-table-load, gaas-microdisk-om, glass-disc-two-wires, hadley-rib-wo02, hadley-square-core, hadley-square-hole, half-wave-dipole, heat-plate-fin, heated-wire, helmholtz-coil, helmholtz-em04, hot-arm-actuator, hybrid-bond-pad, interposer-thermal-3d, joule-wire, kirsch-exact, kirsch-plate, ladder-line-resistance, lame-cylinder, light-behind-black-strip, ln-block-two-strips, ln-cantilever-metal-films, ln-disk-on-tethers, ln-fbar-2d, ln-film-gapped-electrodes, ln-folded-bender, ln-plate-in-water, ln-ridges-across-gap, ln-tilt-mirror, loop-beside-line, loop-gap-resonator, meep-ring, membrane-air, micro-coax-lgeom, micro-coax-superconducting, microstrip-pair-to-wr10, microstrip-rdl, microstrip-thick, microwave-oven-box, mmi-1x2-splitter, nafems-le1, nafems-le10, nafems-le11, nafems-t1-hotspot, nafems-t2, nafems-t3, nafems-t4, one-way-surface-wave-transducer, open-coax-end-with-pin, open-ring-resonator, pec-post-scattering, phc-square-rods-bands, phc-triangular-rods-bands, pixel-pattern-filter, plate-cell-four-phases, plate-cell-two-phases, plate-wave-transducer, poisson-square, poled-ln-beam-cell, pzt4-cube, resonator-in-shell-under-water, ring-resonator-bus, rubber-letters-in-glass, rubber-ring-in-groove, sapphire-lens-in-water, semi-infinite-convection, si-dc-supermodes, si-grating-coupler-2d, si-microheater-to, si-nanowire-scattering, si-rib-waveguide, si-slab-te0, si-slab-tm0, si-slot-slab, si-strip-te0, silicon-coated-glass-rod, silicon-comb-pull, silicon-splitter-both-ways, silicon-unlike-guides, slanted-guide-end, slot-antenna-board, slow-strip-guided-waves, smooth-pattern-filter, star-coupler-100ghz, strip-transducer-under-water, strips-on-sapphire-normal-drive, surface-wave-cell, surface-wave-two-strips, tapered-slot-antenna, tethered-silicon-block, thin-nitride-strip-top-oxide, three-wires-in-tube, tsv-stress-3d, tsv-stress-axisym, two-spheres, wave-billiard-triangle, wave-machine-arms, wave-machine-meander, wave-ring, waveguide-heater-3d, waveguide-heater-to

Unlisted (73): al-si-plasmonic-slot, aln-block-heater, aluminium-plate-in-plane-modes, argon-sphere-resonances, bonded-beams-opening-shear, bragg-edge-lower, bragg-edge-upper, chip-heater-maps-full-face-cooling, chip-hot-spots-jet-cooled, clustered-hole-resonator, cu-tsv-rc, cylinder-array-channel-pocket, cylinder-array-straight-channel, dealii-step7-linear, dielectric-disk-cavity, doped-si-heater-rib, folded-channel-acoustic-cell, folded-spiral-heater-step, folded-spiral-heater-switch, germanium-heater-length, graphene-heater-ring, graphene-heater-ring-step, heated-plate-thermal-stress, inp-multimode-coupler-overlap, inp-ridge-metal-clad, laser-coupon-on-substrate, layered-cantilever-bending, ln-strip-backward-phase-matching, lvdt-voice-coil, microactuator-legs-in-gas, molded-silicon-strip-heating, niobium-line-ground-planes, niobium-line-slotted-planes, niobium-microstrip, nitride-grating-antenna, nitride-on-silicon-dual-grating, octagon-spiral-rings, pancake-absorber-stack, perforated-column-plate, phc-point-defect, phc-square-rods-lower, phc-square-rods-upper, pin-loaded-reinforced-hole, plastic-pipe-stack-microwaves, polymer-heater-sinusoidal, railway-wheel-hot-rim, sc-cpw-resonator-line, si-strip-ng-dispersion, sic-microdisk-breathing, sic-microdisk-optical-modes, sic-ring-heater, sic-ring-heater-mode, sic-ring-heater-step, silicon-blazed-vertical-grating, silicon-rib-junction-resistance, silicon-slotline, silicon-spiral-heater-switch, silicone-layer-well-shrinkage, silicone-well-shrinkage, sin-ring-thermal-noise, single-layer-coil-round-wire, single-layer-solenoid, sound-barrier-cylinder-rows, steel-bar-lengthwise, steel-bar-rectangular, steel-bar-round, steel-shell-resonator, straight-heater-step, tfln-etched-grating-guide, thick-silicon-rib-heater, tin-heater-si-strip, undercut-ring-modulator-disk-vibration, wr90-te-cutoffs

With another name for one entry: bent-tapered-steel-strip, coplanar-line-two-ports, metal-comb-on-ln-ridge, copper-via-array-surface-stress (u), glass-panel-buildup-step (u)

## Method and check by hand
Every value of every model is typed through the functions that the form calls, and what they write is compared with the value of the file after units and parameters are resolved. All written values together pass the same check as the original file. Three things stand in page components and are repeated in the script, so they must be changed together: the choice of editor for a field (`workbench/Settings.svelte`, `ui/FieldEditor.svelte`), the value field of a material (`workbench/MaterialForm.svelte`), the fields of the notes (`workbench/NotesForm.svelte`).

44 parts marked "has a control" (drawn by a fixed random sequence, over all 12 blocks) were followed from the component to the written value by reading. 1 was wrong: the name of a 3D plot group was not checked against names in use, although Rename refuses it. The script now asks for all results entries; that added one model. Many of the 44 share a component, so this is no check of 44 separate pieces of code.

## Not checked
- Nothing was clicked, drawn or solved.
- Menus of results were asked with a stand-in for the solution, so entries that wait for a real solution can still be grey.
- Whether a control is easy to find, and the number of steps.
- Settings that no file uses.

## Log
Plan: walk all files, type every value through the code of the forms, group what is left by cause, check by hand, write.
- 2026-12-31 21:58 PST First run over 296 files.
- 2026-12-31 22:06 PST Tensors and outlines were judged wrongly, repaired. Causes and classes added.
- 2026-12-31 22:11 PST Hand check, names of results repaired. Scope changed by the owner to all 296 files.
- 2026-12-31 22:14 PST This text written.
