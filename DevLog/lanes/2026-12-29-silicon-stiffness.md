# Stiffness of silicon after Hopcroft, Nix and Kenny 2010

Branch `silicon-stiffness`. Started 2026-12-29 21:55 PST. Decision of the owner, 2026-12-29: research the paper of the Kenny group on the Young modulus of silicon and use it.

## Plan
1. Read the paper (local cache, full text and page images), note its values with page, table and equation.
2. Library: enter its values in `materials/silicon.yaml`, with named alternatives for the usual directions and load cases.
3. Rebuilt models that solve single-crystal silicon with an average over all directions: full stiffness of the crystal with the axes stated. Before and after in one table.
4. Unchanged: models with the constants of a paper or of a closed form, blind runs, models that state another orientation.
5. Texts, provenance, card pictures, accuracy levels, regression, tests, pull request.

## What the paper says
M. A. Hopcroft, W. D. Nix, T. W. Kenny, "What is the Young's Modulus of Silicon?", J. Microelectromech. Syst. 19(2), 229-238 (2010), doi 10.1109/JMEMS.2009.2039697. Full text read in the local cache, tables read from the page images, 2026-12-29.

| Subject | Value | Place |
|---|---|---|
| Stiffness constants | C11 165.6, C12 63.9, C44 79.5 GPa at 298 K, taken from Hall 1967; differences to Mason 1958 "not significant" | p.232 Table III |
| Young's modulus | <100> 130, <110> 169, <111> 188 GPa | p.233 eq. (10) and text |
| Standard (100) wafer, axes [110], [-110], [001] | Ex = Ey 169, Ez 130 GPa; nu_yz 0.36, nu_zx 0.28, nu_xy 0.064; Gyz = Gzx 79.6, Gxy 50.9 GPa | p.233 eq. (8), p.237 Table VI (which prints Gxy twice, the first is Gyz) |
| Axes along <100> | E 130 GPa, nu 0.28, G 79.6 GPa | p.233 eq. (7) |
| Usual direction of a design | x and y along <110>, because the flat of the wafer is | p.230 Sec. III |
| Wide plate, <110> in (100) | E/(1 - nu^2) = 170 GPa | p.234 eq. (11), Table VI |
| Equal stress in both directions, (100) | biaxial modulus 180 GPa; (111): formula only, no number (228.9 GPa from its constants, our calculation); (110): no single value | p.234 eq. (13) |
| Averages | Voigt 166, Reuss 159 GPa, bounds for stress concentrations and polycrystals | p.234 eq. (14) |
| Polysilicon | E 160 GPa, nu 0.22, G 65 GPa, after Sharpe 2002; films differ widely | p.234, p.236 |
| Bulk modulus | 97.8 GPa | p.234 eq. (15) |
| Temperature | about -60 ppm/degC for E near room temperature, nearly the same in all directions; first and second order for each constant after Bourgeois 1997 | p.234 Table IV, p.235 |
| Doping | 1 to 3 % lower when heavily doped, usually ignored | p.232 Sec. VI |
| Finite elements | the full anisotropic stiffness is "strongly recommended"; the direction must be stated | p.233, p.236 |
| Uncertainty of the constants | not stated; a flat off by 1 degree changes E by much less than 1 % | p.230 |

Not in the paper: one isotropic stand-in for the crystal ("the choice depends on the orientation and loading of the structure", p.236), and Young's modulus in the plane of a (111) wafer.
Its printed numbers do not all follow from its Table III: eqs. (7) and (8) use 165.7 and 79.6; nu_xy comes out as 0.0625, not 0.064. The library therefore keeps the constants and names the printed values as alternatives.

## What changed in the library
- C stays 165.64, 63.94, 79.51 GPa: the paper recommends these constants of Hall 1967 and prints them rounded. Named set `hopcroft2010` = the rounded ones. The recommendation, wafer directions and temperature coefficients stand in the note.
- E and nu without a direction stay the Hill average (162.58 GPa, 0.2231): the paper gives no value to put in its place, and says for which load each value holds. New alternatives: E `dir110` 169, `dir111` 188, `polysilicon` 160; nu `dir110` 0.064, `polysilicon` 0.22.

## Models changed: from the average to the crystal, (100) film, x along <110> (assumption, none names a direction)
| Model | Result | Average | Crystal | Change |
|---|---|---|---|---|
| silicon-plate-waves | bending | 3.895 GHz | 4.016 GHz | +3.1 % |
| | sideways | 6.678 | 5.841 | -12.5 % |
| | stretching | 10.563 | 10.387 | -1.7 % |
| | bending at an angle | 12.056 | 12.499 | +3.7 % |
| channel-guided-sound (channel along [001]) | guided waves | 7, 5.049 to 5.269 GHz | 9, 5.132 to 5.543 GHz | |
| | slowest wave inside the silicon | 5.342 | 5.647 | +5.7 % |
| silicon-guide-vibration-shield | even wave 1 | 5.234 GHz, Q 4.33e5 | 5.102 GHz, Q 4.93e5 | -2.5 % |
| | even wave 2 | 6.716 GHz, Q 2.13e5 | 6.485 GHz, Q 2.08e5 | -3.4 % |
| | odd wave | 5.309 GHz, Q 1.96e4 | 5.522 GHz, Q 1.25e4 | +4.0 % |
| silicon-nanobeam-breathing-cell | motion, waves 1 to 5 in rising order | 5.238, 6.876, 10.853, 11.484, 15.269 GHz | 5.138, 6.289, 10.536, 10.575, 13.918 GHz | -1.9, -8.5, -2.9, -7.9, -8.8 % |
| silicon-wavy-beam-light-and-motion | in the plane | 2.553, 5.985, 9.195, 9.415 GHz | 2.418, 5.643, 8.670, 8.704 GHz | -5.3, -5.7, -5.7, -7.5 % |
| | out of the plane | 3.649, 5.317, 7.891, 10.699 GHz | 3.760, 5.230, 7.647, 10.973 GHz | +3.0, -1.6, -3.1, +2.6 % |
| package-moisture-warpage | edge height after 48 h | 0.5377 um | 0.5284 um | -1.7 % |
| | highest stress, at the die corner (grows with the mesh) | 47.5 MPa | 50.5 MPa | +6.4 % |

Light in the two beams is the same.
Checks: exact waves of a free crystal plate (separate calculation, polynomials through the thickness): 4.0104, 5.8408, 10.3844, 12.4025 GHz, so the model is 0.01 to 0.2 % and, at an angle, 0.8 to 1.0 % too high; the same calculation with the average gives the earlier exact values. The edge at 5.647 GHz is the lowest of all bulk waves with 1 um along [001] (search over the sideways wavevector). Channel waves told apart by the number of lobes at the wall: 0, 1, 1, 2, 2, 3, 3, 4, 4. Finer cells for all five, outer radius 7 um for the channel, three times the damping for the shield: in the model files.

## Texts corrected, results the same
`ln-film-on-silicon-100ghz`, `ln-transducer-cell-on-silicon`, `silicon-strip-on-metal-comb` said that the silicon is isotropic; the piezoelectric study takes the crystal, with cube axes along the model axes (its own note says so).

## Models left as they are
| Model | Silicon now | Direction | Paper advises | Why left |
|---|---|---|---|---|
| tsv-stress-axisym, tsv-stress-3d | average | not stated | full crystal | tested against a closed form for isotropic silicon with these values; the axisymmetric study cannot hold a cubic crystal |
| die-warpage-3d | average | not stated | biaxial modulus 180 instead of 209 GPa | same; the closed form would give 1.3 % more curvature |
| silicon-cantilever-vibration | crystal | [110], stated | the same | already so |
| the six of lithium niobate with silicon | | | | turned on 2026-12-30, see the last section |
| aln-on-soi-surface-waves | crystal, turned to <110> | stated | the same | constants of a comparison |
| aln-stack-overtones | crystal | normal [100] | the same | measured comparison |
| si-wire-on-pillar | 166, 64, 79 GPa | cube axes | full crystal | constants of another calculation |
| bonded-beams-opening-shear, chip-warpage-2d, copper-via-array-surface-stress, molded-silicon-strip-heating, layered-cantilever-bending, hot-arm-actuator | E and nu of a paper | as the papers | | published values on purpose |
| undercut-ring-modulator-disk-vibration | average | amorphous silicon | | takes no part in the vibration |

The levels of the five rebuilt models are taken out until they are compared again. They were made with the silicon constants of the other calculation, so they did not depend on the values changed here. `scripts/solver-levels.ts` writes them back from the local file as long as that file holds them.

## Log
- 2026-12-29 23:04 PST. `pnpm check` 0; web tests 524 pass; material tests pass; browser smoke of the nine touched models passes; PK-06 passes. Measured cases with the inputs of this branch: 74 repeated, 50 the same, 23 within 1e-6, none moved, no changed verdict, one (MEAS-059) takes its values from a paper run and is not repeated there. Finished papers (`stage`) not run: no engine edit, and they use frozen inputs.
- Pictures: three result pictures changed (plate, channel, shield) and were looked at; the first picture of the two beams and of the package shows light or water and is the same.

## Six models of lithium niobate with silicon: the crystal along <110>
Branch `silicon-110`, started 2026-12-29 23:36 PST, paused, resumed 2026-12-30 19:08 PST. Owner, 2026-12-29: the crystal of a usual SOI wafer, [001] along the normal of the film and <110> along the device.

### Engine
A piezoelectric run refused `crystals` of the solid ("give the orientation in the settings of the coupling"), and `euler` of the coupling turns every material alike, so silicon could not be turned by itself where the normal is y. Now a material listed under `crystals` of the solid takes that orientation, the others follow the coupling as before. Listed at both places, listed twice, unknown, or without a tensor C: refused with the reason.
- The tensors enter at one place (`twoway.ts`), before the solvers for modes, bands, frequencies, ports, absorbing layers and fluids. `piezo-turned.test.ts` solves 15 cases with the silicon listed and with the turned tensor typed by hand: static, modes (free, at a wavevector, absorbing layer, damped density, water), bands, frequencies (absorbing layer, damped density, ports, water) in 2D; modes (free, at a wavevector), a repeating slice and ports in 3D. All agree within 1e-6, and without the turn each result is at least 1000 times that difference and 1e-4 away. Half a body (periodic condition with `m`) has no case of its own.
- C11' along [110] = (C11 + C12 + 2 C44)/2 = 194.3 GPa: test in `solids-anisotropic.test.ts`.
- Lithium niobate stays: in the sound guide the four propagation constants of its end are the same to every digit before and after.
- Models without `crystals` at the solid give the same bits as before. All 33 piezoelectric models of `sims/` and `eval/cases/` were solved with main and with this branch, 54 studies, at most 3 frequencies each: 52 have the same fields, mode frequencies and scalars bit by bit. In up to 7 of them the note on the estimated memory (it rounds differently from run to run, also on main) changed the first fingerprint; compared without it they are equal. Two studies of `ln-beam-light-and-motion` were not solved, on neither side: the script gives no search frequency for the light.

### Orientation in each model
| Model | Normal of the film | Along the device | Setting |
|---|---|---|---|
| ln-film-on-silicon-100ghz (2D section) | y | x | x [110], y [001] |
| ln-silicon-bender | y | x, the beam | the same |
| transducer-into-silicon-plate | y | x, the waves; the fingers along z lie along <110> too | the same |
| ln-transducer-cell-on-silicon | z | x, the row of fingers | x [110], z [001] |
| silicon-strip-on-metal-comb | z | x, the strip | the same |
| ln-to-silicon-sound-guide | z | x, the strip | the same |

### Results on the cells of the models
| Model | Quantity | Cube axes | <110> | Change |
|---|---|---|---|---|
| ln-film-on-silicon-100ghz | main peak | 98.73 GHz | 98.73 GHz | none |
| | conductance at 98.74 GHz | 48.7 S/m | 48.9 S/m | +0.5 % |
| | largest motion at 98.74 GHz | 19.6 pm | 19.4 pm | -0.8 % |
| ln-silicon-bender | bending 1, 2, 3, 4 | 4.647, 28.71, 78.66, 149.6 MHz | 4.872, 30.06, 82.20, 156.0 MHz | +4.8, +4.7, +4.5, +4.3 % |
| | swinging sideways (was the fourth tone, now the third) | 85.80 MHz | 78.25 MHz | -8.8 % |
| | stretching | 134.3 MHz | 138.8 MHz | +3.4 % |
| | free end at 1 V | 9.609 nm | 9.839 nm | +2.4 % |
| | charge at 1 V | 6.811 fC | 6.809 fC | -0.03 % |
| transducer-into-silicon-plate | peak of the conductance | 1.77 GHz, 118 uS | 1.62 GHz, 124 uS | -8.5 %, +5 % |
| | share of the wave along the fingers at the peak | 98.3 % | 94.7 % | |
| ln-transducer-cell-on-silicon | wave that the fingers drive | 5.590 GHz | 5.657 GHz | +1.2 % |
| | largest conductance (frequencies of the model) | 0.51 mS | 0.38 mS | -25 % |
| | second peak | near 5.8 GHz | near 5.84 GHz | |
| silicon-strip-on-metal-comb | lowest wave, strip | 1.617 GHz | 1.659 GHz | +2.6 % |
| | second wave of the strip (now the third of the list) | 1.733 GHz | 1.755 GHz | +1.3 % |
| | first wave of the ridge (now the second) | 1.752 GHz | 1.735 GHz | -1.0 % |
| ln-to-silicon-sound-guide | on into silicon, sideways wave | 75.8 % | 75.6 % | |
| | back as the same wave, as twisting | 19.7, 4.2 % | 19.3, 4.7 % | |
| | propagation constants in silicon: stretching, twisting, sideways, up and down | 0.841, 1.560, 2.615, 3.760 /um | 0.738, 1.854, 2.553, 3.541 /um | -12.3, +18.8, -2.4, -5.8 % |

### Checks
- Bender against the layered plate (plane strain across the beam, free normal; silicon 169.6 GPa instead of 141.0 GPa): 9.986 nm, 4.861 MHz, 6.835 fC against 9.839 nm, 4.872 MHz, 6.809 fC. For cube axes: 9.759 nm, 4.634 MHz, 6.838 fC against 9.609 nm, 4.647 MHz, 6.811 fC. The same small differences both times. The stiffer silicon bends more: the neutral line moves away from the crystal.
- Transducer on a plate: exact waves of the bare plate, computed apart by polynomials through the thickness with C11', C12, C11, C44 and (C11 - C12)/2, carry the power taken in within 4e-4 at nine frequencies from 1.3 to 2.12 GHz. This is a second proof of the turned tensor.
- Films at 100 GHz: the stiffness through the thickness is C11 in both cases, and the peak stays.
- Transducer cell: the driven motion at 5.657 GHz overlaps 0.999 with the mode of that frequency, the third of the list (5.644 GHz on the finer cells, 0.999 too); the plots of the wave show this one.
- Finer cells: at the head of each model.

### Levels
The other calculations give silicon one stiffness for all directions, E and nu; none of the six had the cube axes. The new model files were solved with the materials and conditions of the comparison, silicon given as a tensor without a preferred direction and turned like the crystal: every rated quantity is the same as before: to twelve digits for the transducer cell, the transducer on a plate and the strip, to all recorded digits (five or more) for the bender and the sound guide, and to nine digits for the films, at eight frequencies against the build of the comparison. All levels stay; their note names the difference. The sentence stands in `solver-levels.json` only; `levels-make.py` in the local folder needs it before it writes the file again.

### Log
- 2026-12-30 20:10 PST. Final model files solved, all studies: the numbers of the tables. 207 tests of 25 files that hold a piezoelectric or crystal model pass; the 15 typed-tensor cases are among them. Browser smoke of the six models: 6 pass. Daily regression: 11 papers, 8 the same, 3 within 2.6e-8, none moved. Pictures of the six made again and looked at. Not run: the complete suite.
