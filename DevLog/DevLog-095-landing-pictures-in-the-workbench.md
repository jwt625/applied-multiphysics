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
- [x] saved plots of the other models (separate change)
- [x] pictures on the example cards against what Compute shows: list below; the choice is open

## Checks on the merged state (main a114d515, 2026-12-28 00:36)
- 20 of 20 pictures come out of their link (`apps/web/scripts/landing-links.ts`). The mean difference of a drawing over its drawn pixels is at most 3.2 of 255 for a still and 5.4 for a frame of a loop; limits 5 and 6.5.
- A dark "Motion" of the microdisk beside a bright picture was the phase only: a mode is drawn at its momentary size, so it is dark near its neutral position. The check therefore compares every moving picture at two equal instants, the start and a sixth of the period later. At equal phase the microdisk differs by 1.25 and 1.10; the beam differs least at exactly the same phase and more than 7.4 at 5 degrees off.
- Phone, 390 px: the progress gives way to the convergence plot while it runs and to the picture when it is solved, unless the visitor picked a pane meanwhile.
- The length of a vector written out as an expression moves with the code of main (`waveOfLength`); the own version of this branch was taken out again.
- Hot arm, current density: 15.7 instead of 16.8 A/mm^2 at the top of the scale since main draws both sides of a material boundary; picture recorded again.

## Saved plots for the solved physics without one
Of 82 pairs of a study and a physics without a field plot (59 models), 26 models got 37 plots. The seven models added on main later were checked the same way: the folded bender got the potential of its lowest resonance, the tilt mirror that and the potential with the benders against each other; the five antennas and wave models have one physics each, with a plot. The first plot of each model stays first; no physics, mesh or value changed. Every plot was drawn in the workbench and checked with `apps/web/scripts/plot-check.ts`.

Left out, with the reason:
- One uniform temperature, so the map would be one flat colour (range 0 on the solved field): bimetal-strip, chip-warpage-2d, copper-via-array-surface-stress, die-warpage-3d, glass-panel-buildup-step, hybrid-bond-pad, molded-silicon-strip-heating, silicone-layer-well-shrinkage, silicone-well-shrinkage, tsv-stress-3d, tsv-stress-axisym, graphene-heater-ring-mode, sic-ring-heater-mode. The same for the moisture of flax-laminate-curvature (saturated everywhere).
- si-microheater-to: the heater carries a given current evenly over its section and has no potential of its own to draw.
- si-wire-on-pillar: the potential is zero in all 20 modes of this crystal direction.
- Studies along a path or over a band, whose result is the curve that the model already shows: beam-with-blocks-bands, slow-strip-guided-waves, surface-wave-cell, wave-machine-arms, wave-machine-meander (paths); cylinder-array-channel-pocket, cylinder-array-straight-channel, folded-channel-acoustic-cell, sound-barrier-cylinder-rows, plastic-pipe-stack-microwaves, si-nanowire-scattering, glass-disc-two-wires (bands).
- Studies that give one number or curve to compare with the main study, which has the field plot: lvdt-voice-coil, single-layer-solenoid, microactuator-legs-in-gas (no gas), silicon-hot-strip (constant conductivity, drawn as a curve).
- Repeats of a field that has a plot in another study of the same model: aln-on-soi-surface-waves and aln-plate-resonator-six-fingers (shorted, open, all modes).

## Colour range printed by the check (2026-12-28 01:48)
In 0.2.12 the check called all 20 pictures the same, but printed a range of 116 or 170 Pa for the cylinders and 291 or 337 A/m for the splitter, depending on the run.
- Cause: the check read the range too early. A picture that moves is first drawn as its still, with the range of the still (the real part at that instant: 116 Pa, 291 A/m). The data of the movement comes a moment later, and from then on the range is the largest amplitude of the whole period (170 Pa, 337 A/m) and stays. In a record of every frame on this machine the range of the still was never on a frame while the picture moved; on a slower machine it can show for a moment before the movement starts.
- The check also compared the range only for pictures that carry a scale on the page, so it could not fail for these two.
- Now the view says when it draws what was asked for (`data-drawn`), and the check waits for that. `banner.json` holds a range for every picture; the check fails when a range is missing, differs, or changes between the two instants of a loop.

## Example cards that show another picture than the first Compute (2026-12-28 01:48)
Of 204 listed models 45 (with the seven models added on main, 2026-12-28 02:08). Old drawings of the right plot were drawn again; here the choice of plot differs, or its camera and deformation. Main cause: after the first Compute the workbench shows a field in its own quick view, while the card shows a line plot (25) or a saved plot (20).
Proposal, not built, for the owner to decide: the first Compute opens the plot of the card.

| Model | Card | After the first Compute |
|---|---|---|
| acoustic-duct | line plot: p_axis | field p (complex) at 500 Hz |
| anti-reflection-glass-wedges | line plot: Reflectance over angle and frequency | field Ez (complex) at 800 THz |
| anti-reflection-quarter-wave-layer | line plot: Reflectance over angle and frequency | field Ez (complex) at 800 THz |
| au-air-spp | line of ewg.normE along the middle, made for the card, no saved plot | field normE at 1.04 |
| beam-with-blocks-bands | Wave 1, movement | field normU at k band 1: 613.7 Hz |
| bimetal-strip | line plot: uy_line | field solid.sxx |
| bragg-edge-lower | line of wave.p along the middle, made for the card, no saved plot | field p at 141 THz |
| bragg-edge-upper | line of wave.p along the middle, made for the card, no saved plot | field p at 245.9 THz |
| chip-warpage-2d | line plot: warp_line | field solid.mises |
| devsim-diode-1d | line plot: current_voltage | field psi |
| die-warpage-3d | warp_3d | field solid.u |
| dispersion-reactor | line plot: C_line | field T |
| floquet-slab-oblique | line of w.Ez_re along the middle, made for the card, no saved plot | field Ez (complex) at 299.8 THz |
| heated-wire | line of ht.T along the middle, made for the card, no saved plot | field T |
| hot-arm-actuator | Movement | field ht.T |
| hybrid-bond-pad | line plot: top_profile | field solid.u |
| interposer-thermal-3d | Temperature of the whole package | field T |
| joule-wire | line of ht.T along the middle, made for the card, no saved plot | field ec.V |
| ln-block-two-strips | Motion: coupled mode, strips shorted, 2.155 GHz | field solid.u at 2.155 GHz |
| ln-folded-bender | Bent shape at 1 V, colour = potential in the crystal, aluminium lines hidden | field es.V |
| ln-tilt-mirror | Plate tilted at 1 V, colour = height | field solid.u |
| nafems-le10 | syy_map | field syy |
| nafems-le11 | szz_map | field ht.T |
| nafems-t1-hotspot | syy_map | field ht.T |
| nafems-t2 | line plot: T_line | field T |
| nafems-t3 | line plot: T_line | field T at 32 s |
| one-way-surface-wave-transducer | Motion along the strips at 2.2 GHz, 1 V, one instant | field solid.u (complex) at 2.2 GHz |
| package-moisture-warpage | line plot: uptake | field solid.mises at 1.73e5 s |
| plate-wave-transducer | Travelling wave at 1.45 GHz, motion along the strips, 1 V (Animate shows it run) | field solid.u (complex) at 1.45 GHz |
| pn-junction | line of sd.psi along the middle, made for the card, no saved plot | field psi |
| semi-infinite-convection | line plot: T_line | field T at 2000 s |
| si-grating-coupler-2d | line plot: spectrum | field Ez (complex) at 181.7 THz |
| si-microheater-to | E_map | field ht.T at 2.36 |
| si-slab-te0 | line plot: E_line | field normE at 2.85 |
| si-slab-tm0 | line plot: E_line | field normE at 2.05 |
| si-slot-slab | line plot: E_line | field normE at 2.33 |
| slow-strip-guided-waves | line plot: Movement across the strip, modes 1 to 3 | field normU at k band 1: 699.2 MHz |
| surface-wave-cell | line plot: Wave speed over depth | field normU at k band 1: 2.462 GHz |
| surface-wave-two-strips | Surface wave that the strips drive | field solid.normu at 1.882 GHz |
| tfln-mzm-eo | E_map | field es.V at 1.8 |
| tfln-mzm-pushpull | E_map | field es.V at 1.89 |
| wave-machine-arms | Wave 1, movement | field normU at k band 1: 3.69 Hz |
| wave-machine-meander | Wave 1, movement | field normU at k band 1: 12.62 Hz |
| wave-ring | Wave 1, movement | field normU at k band 1: 9.48 Hz |
| waveguide-heater-to | E_map | field ht.T at 2.45 |

## First Compute opens the plot of the card (2026-12-28 10:22)
Owner, 2026-12-28: yes. Count on 0.2.15: 205 listed models; the card shows the first plot of the model file in 65, another saved plot in 27, a line made for the card in 5, the quick view of the first field in 108.

Plan
1. One rule for both sides: the first plot of the model file is the picture of the model. The 27 other plots move to the front, the 5 lines become saved plots. No physics, mesh or value changes.
2. Workbench: the first solve opens that plot (already so for models with measured data and for driven 3D waves). When the default run does not answer for it, its study is selected in the list from the start. A plot or study picked before, a plot in the link and every later Compute stay as they were.
3. The card script presses Compute once and takes what comes; its own rules for choosing a plot go.
4. Test: the card was made from the first plot of the model file, and Compute answers for it. Browser check: card against the workbench.

- [x] models
- [x] workbench
- [x] card script, cards
- [x] tests and browser check

Added by the owner on 2026-12-28: the tree selects the node of the plot that a solve brings into view.
- Rule in `state/tree-follow.ts`, applied by `treeToPlot()` in Workbench.svelte: after a solve has placed its plot, when a growing curve comes forward, and when the plot is set to none (then the solution of the solved study is selected, else the study). The rows above open, only the tree scrolls, no pane opens on a phone.
- A row that the visitor picks during the run stays selected, also when the run then opens a plot. While text is typed or a setting has the focus the selection does not move, and it does not move later either.
- A plot picked before anything is solved selects the study it reads, so that Compute can answer for it.

Findings (2026-12-28 10:29)
- No model without measured data needs another study than the default run. Among the measured ones, nitride-loaded-ln-mzm (std1) and silica-offset-bend (tm_bend) open with the study of their first plot chosen, as before.
- glass-disc-two-wires: its card showed the wave straight from the source, its first plot the directions one by one. The straight wave is now a saved plot and comes first.
- Cards now take the saved plot with its range, shape and part of the field, no longer the quick view. The picture changed in kind for gaas-microdisk-om (the disk turned around, before the cross-section), phc-square-rods-bands (the signed field), silicon-diode (the logarithm of the electron density); silicon-splitter-both-ways is closer and nafems-le1 bent.

Checks (2026-12-28 11:12)
- `test/first-plot.test.ts`: for every listed model the card was made from the first plot and Compute opens it. `scripts/previews.ts --check` solves models again and compares plot, drawing and the selected row of the tree.
- `e2e-smoke.ts`, check "opens": first Compute, Compute again, a row picked and text typed during the run, a plot picked before, 390 px.
- Landing pictures 20 of 20; the pictures of the two landing models whose plots changed order (lithium niobate block, hot-arm actuator) were compared, not recorded again.

After the merge of main with the other-solver ratings (2026-12-28 11:42)
- Web tests 496 of 496, `pnpm check` 0. The remaining 48 cards checked again: 47 the same at once. curled-horn-on-board differed once (68.4 of 255) while other checks ran on the machine, and was the same (0.0) when repeated; the cause of the single difference is not known.
- The 33 models whose file changed: 30 pass, 3 warnings from comparing one mesh with a converged value (au-air-spp, pn-junction, si-slab-tm0), no failure.
