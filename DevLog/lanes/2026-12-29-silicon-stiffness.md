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
| ln-silicon-bender, ln-to-silicon-sound-guide, transducer-into-silicon-plate | crystal | cube axes along the model, stated | <110> for a usual wafer | direction stated by the model |
| the three of the section above | crystal | cube axes along the model, now stated | <110> for a usual wafer | results compared with another solver in this direction |
| aln-on-soi-surface-waves | crystal, turned to <110> | stated | the same | constants of a comparison |
| aln-stack-overtones | crystal | normal [100] | the same | measured comparison |
| si-wire-on-pillar | 166, 64, 79 GPa | cube axes | full crystal | constants of another calculation |
| bonded-beams-opening-shear, chip-warpage-2d, copper-via-array-surface-stress, molded-silicon-strip-heating, layered-cantilever-bending, hot-arm-actuator | E and nu of a paper | as the papers | | published values on purpose |
| undercut-ring-modulator-disk-vibration | average | amorphous silicon | | takes no part in the vibration |

The levels of the five rebuilt models are taken out until they are compared again. They were made with the silicon constants of the other calculation, so they did not depend on the values changed here. `scripts/solver-levels.ts` writes them back from the local file as long as that file holds them.

## Log
- 2026-12-29 23:04 PST. `pnpm check` 0; web tests 524 pass; material tests pass; browser smoke of the nine touched models passes; PK-06 passes. Measured cases with the inputs of this branch: 74 repeated, 50 the same, 23 within 1e-6, none moved, no changed verdict, one (MEAS-059) takes its values from a paper run and is not repeated there. Finished papers (`stage`) not run: no engine edit, and they use frozen inputs.
- Pictures: three result pictures changed (plate, channel, shield) and were looked at; the first picture of the two beams and of the package shows light or water and is the same.
