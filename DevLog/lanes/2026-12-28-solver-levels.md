# Lane solver-levels: rebuilt models rated against another solver

Branch `solver-levels`. Owner, 2026-12-28: rebuilt models listed without a reference "should be another solver, and define relevant metrics to rate their accuracy/accuracies."

## Plan
1. Every rebuilt model with a real comparison gets the type "Another solver". The four without one (silicon diode, membrane with air, package with moisture, radar echo of a truck) stay "No reference".
2. Quantities per kind of model by a rule (DevLog-091, last section), not by how well they agree.
3. Our side is solved on the mesh of the published model (same cell sizes), with dimensions, materials and conditions of the other calculation.
4. Tracked: `apps/web/src/lib/library/solver-levels.json` with the name of a quantity, its level and the number of points in each level. No value, no error. Written by `apps/web/scripts/solver-levels.ts` from a local file. A test allows nothing else in it.
5. Interface: card, hover, filter and table show these levels like the others.
6. Checks: `pnpm check`, web tests, private check of the build, browser smoke of the interface, pictures at 1440 and 390 px.

## Progress
- 2026-12-28 10:40 PST: plan above. Earlier comparisons used finer meshes than the published models in ten cases; these are solved again on the published cell sizes (local files only).
- 2026-12-28 11:02 PST: 34 models have the type "Another solver" from stored comparisons, 33 with levels, 112 quantities, 90 of them count, the others are for information. Level by the rule of `accuracy.ts`, cause stated for every quantity further off than 10 %. The arms on a spine have the type without a level: the other calculation holds points in a repeating cell, which the app cannot.
- Interface: tag without a size of the error, own block in the hover, own section in the table of the workbench (opened through `comparedOf`, no change in the workbench itself), filter counts, texts. The four models without a comparison stay "No reference".
- Checks: `pnpm check` 0 errors, web tests 490 of 490, private check of the build clean, card, hover and table looked at in 1440 and 390 px. Browser smoke of the interface: see below.
- New rule of the owner: a rebuilt model is "Another solver" from its first day; without a finished comparison its tag says "comparison not finished".
- To add a model: one entry in the local file, then `node scripts/solver-levels.ts <local file>` in `apps/web`; set the type in `example-types.ts` and drop its reason in `accuracy-notes.ts`.

## Wave 4 models (branch `levels-wave4`)
- 2026-12-28 12:56 PST: levels for wave-billiard-triangle, silicon-unlike-guides, flat-guide-round-tube, coax-to-round-flat-guide, slanted-guide-end and three-wires-in-tube, solved on the cells of the published models. slanted-guide-end is rated with the port condition of the other calculation; its rows with the port of the model are for information. The quantities were chosen before the other results were opened; the matched port of slanted-guide-end came after.

## Mirror cell (branch `levels-mirror-cell`)
- 2026-12-28 13:19 PST: levels for ln-beam-light-and-motion, solved on the cell sizes and film layers of the published model. The other calculation has a round air space; its first air layers here are as thin as those of the model, since light near the film needs that. Waves are paired by order: the other calculation keeps only frequencies.

## Finer cells of the slanted guide end (branch `levels-slanted-finer`)
- 2026-12-28 13:42 PST: levels of slanted-guide-end formed again on the finer cells of the model. No rated quantity changed its worst level; the power at the top came closer. The cause now names the cells inside the guide: refining only these brings the power at the bottom close, refining any other part does not.

## Second half of wave 4 (branch `levels-0220`)
- 2026-12-28 14:24 PST: levels for tethered-ln-plate-heat, strips-on-sapphire-normal-drive, clamped-ln-drum, poled-ln-beam-cell, flexure-gripper and sapphire-lens-in-water, solved with the setup of the comparison on the cell sizes (and, for the heat pulse, the time step) of the published models. The quantities were chosen before the other results were opened. The rise and the time constant of the heat pulse miss: the other calculation took large first-order time steps; an estimate of one mode with the same steps comes close to its values.

## Eight microwave models (branch `levels-0221`)
- 2026-12-28 15:49 PST: levels for microwave-oven-box, coax-cavity-rod, loop-gap-resonator, drilled-cavity, tethered-silicon-block, two-pads-in-cavity, coplanar-line-two-ports and open-coax-end-with-pin, solved on the cells of the published models. The quantities were chosen before the other results were opened. Two miss: the reflected power of the coplanar line (one cell across the gaps in the other calculation; the same coarse cells move our reflection most of the way to its values) and the power not reflected by the open coaxial end (its open wall stands too close; a separate round model with such a wall gives nearly its value). ln-beam-cavity stays "not finished".

## Sixteen models (branch `levels-0222`)
- 2026-12-28 17:06 PST: levels for tethered-silicon-guide-cell, silicon-guide-between-metal-guides, coupled-coplanar-resonator-filter, probe-pads-on-silicon, pads-above-silicon-chip, coax-pin-before-pads, silicon-comb-pull, two-disc-magnets, magnetic-hose, shield-can-three-rings, coil-pair-permeable-disc, loop-beside-line, ln-cantilever-metal-films, ln-silicon-bender, tapered-slot-antenna and ladder-line-resistance, solved with the setup of the comparison on the cells of the published models. The quantities were chosen before the other results were opened; the gain of the antenna was added later, when the published model showed it.
- Misses kept: reflected power of the silicon guide between metal guides (open walls explain a part), power far from the band of the filter (cells), reflected power and field line of the antenna (not separated; metal corners), pull on the aluminium alone of the combs (on the cells of the model it agrees better than with finer ones, so the finer value is the one that counts).
- Cantilever between two films: its plate tones lie lower than those of the other calculation. An own solve on the mesh of the other calculation gives its twenty tones exactly; with its cells split in four across the width they fall to ours. Two pairs change places in the order, which makes the largest differences.
- ln-strips-end-electrodes cannot be compared: the other calculation left no usable result. The site says so (list NOT_COMPARABLE) instead of "comparison not finished".

## Five models (branch `levels-0222b`, on top of `levels-0222` and `batch-0222d`)
- 2026-12-28 17:19 PST: levels for silicon-plate-waves, channel-guided-sound and silicon-wavy-beam-light-and-motion on the cells of the published models with the silicon constants of the comparison; two-coupled-resonators and line-between-capacitors with their published values. Extents of parts and conditions were compared before any result, the quantities were chosen before the other results were opened.
- The vibrations of the wavy beam were compared at the smaller sizes that the other calculation has for them; its light at the sizes of the model.
- The peak of the line between two capacitors is narrower than the steps of the other sweep: its frequency, width and height come from a straight line through one over the voltage at three samples.

## Twenty models of 0.2.23 (branch `levels-0223`)
- 2026-12-28 18:49 PST: levels for fan-probe-guide-to-chip-line, silicon-coated-glass-rod, ln-ridges-across-gap, ln-transducer-cell-on-silicon, transducer-into-silicon-plate, ln-ridge-on-sapphire-sound, ln-line-beside-shield, two-wired-ln-blocks, ln-film-on-silicon-100ghz, chirped-finger-transducer, sound-source-in-graded-air, light-behind-black-strip, silicon-nanobeam-breathing-cell, complex-potential-levels, rubber-letters-in-glass, copper-rod-seven-plates, silicon-guide-vibration-shield, metal-comb-on-ln-ridge, silicon-strip-on-metal-comb and strip-transducer-under-water, on the cells of the published models with the setup of the comparison. The quantities were chosen before the other results were opened; the pressures under water are fewer than chosen, because the absorbing layers of the model begin closer to the plate. ln-cantilever-metal-films gets its quality factor.
- line-current-index-by-angle is not rated: at mirrored points the other calculation differs from itself by far more than any error of ours, because its cells do not resolve the waves in front of the source.
- Compared in a state that the model does not open with: metal in the slot of the fan probe; ends without charge for the ridge on sapphire, the transducer cell and the line beside the shield; the bend condition of the complex potential; cold side faces and a ball of air for the copper rod; a second circuit with a load for the two blocks.
- Misses kept: phase and transmission of the fan probe (cells at the opening), source current of the two blocks close to a resonance, distances of the peaks and susceptance of the film at 100 GHz (cells of the model, and those of the other calculation at the edges of the electrodes). For the chirped transducer the cause of the difference in conductance is not known, nor is a second row of resonances of the film that only the other calculation shows.
- Quantities chosen and left out: the higher waves of the silicon strip on the comb, because the model draws less of the sapphire.
- 2026-12-28 19:00 PST: ln-to-silicon-sound-guide added, silicon side only. At the lithium niobate end the other calculation uses waves of the bare elastic section, without the electric field that its strip has; an own run without the coupling gives its propagation constants there. Its powers therefore do not add up to the power that comes in, and the powers back into lithium niobate are no clean reference.
- The quantities of two-wired-ln-blocks with a load are solved on the published file with the second block taken out and the load put in.
