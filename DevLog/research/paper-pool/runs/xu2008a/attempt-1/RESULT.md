# Silicon ring of 1.5 um radius, spacing of the resonances

Q. Xu, D. Fattal, R. G. Beausoleil, Silicon microring resonators with 1.5-um radius, Optics Express 16(6), 4309 (2008), doi 10.1364/oe.16.004309

**1 of 1 graded targets are within the limit.** The simple formula is within it for 1 of 1. Frozen 2026-12-26T14:40:08-08:00; key opened 2026-12-26T14:55:02-08:00.

The spacing passes by a narrow margin: 60.70 nm against 62.5 nm, 2.88 % low with a limit of 3 %. **This target was not blind**: the runner remembered about 62.5 nm from the literature and wrote that into the setup before the first solve; it is the measured value. Model, limits and mode rule were fixed before the solves and not changed after. The radiation-limited Q is 28 to 33 % below the authors' own simulation at every radius, within the ungraded factor of 1.5. The slope of log Q against radius agrees: 6.72 against 6.62 per um, +1.6 % (limit 15 %).

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Spacing from the resonance nearest 1540 nm to the next longer one | nm | 62.5 | measured | 60.702 | -2.88 | 3 % | pass | 60.926 | -2.52 |
| Spacing to the next shorter resonance | nm |  |  | 56.245 |  |  | reported |  |  |
| Resonance nearest 1540 nm | nm |  |  | 1542.7 |  |  | reported |  |  |
| Azimuthal order of that resonance | 1 |  |  | 15 |  |  | reported |  |  |
| Group index at 1540 nm, referred to the guide centre | 1 |  |  | 4.3342 |  |  | reported |  |  |
| Mode index at 1540 nm, radius 6 um (is the mode followed?) | 1 |  |  | 2.4474 |  |  | reported |  |  |
| Mode index at 1540 nm, radius 3 um (is the mode followed?) | 1 |  |  | 2.4495 |  |  | reported |  |  |
| Mode index at 1540 nm, radius 2 um (is the mode followed?) | 1 |  |  | 2.4532 |  |  | reported |  |  |
| Mode index at 1540 nm, radius 1.5 um | 1 |  |  | 2.4586 |  |  | reported |  |  |
| Group index, radius 1 um | 1 |  |  | 4.3169 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1 um | 1 |  |  | 0.00094516 |  |  | reported |  |  |
| Radiation-limited Q, radius 1 um | 1 | 1700 | paper's simulation | 1141.9 | -32.83 | factor 1.5 | reported |  |  |
| Group index, radius 1.1 um | 1 |  |  | 4.3187 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1.1 um | 1 |  |  | 0.00047743 |  |  | reported |  |  |
| Radiation-limited Q, radius 1.1 um | 1 | 3300 | paper's simulation | 2261.4 | -31.47 | factor 1.5 | reported |  |  |
| Group index, radius 1.2 um | 1 |  |  | 4.3202 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1.2 um | 1 |  |  | 0.00024265 |  |  | reported |  |  |
| Radiation-limited Q, radius 1.2 um | 1 | 6400 | paper's simulation | 4451.1 | -30.45 | factor 1.5 | reported |  |  |
| Group index, radius 1.3 um | 1 |  |  | 4.3212 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1.3 um | 1 |  |  | 0.00012403 |  |  | reported |  |  |
| Radiation-limited Q, radius 1.3 um | 1 | 12500 | paper's simulation | 8710.1 | -30.32 | factor 1.5 | reported |  |  |
| Group index, radius 1.4 um | 1 |  |  | 4.3218 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1.4 um | 1 |  |  | 0.000063617 |  |  | reported |  |  |
| Radiation-limited Q, radius 1.4 um | 1 | 24000 | paper's simulation | 16984 | -29.23 | factor 1.5 | reported |  |  |
| Group index, radius 1.5 um | 1 |  |  | 4.3221 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1.5 um | 1 |  |  | 0.000032659 |  |  | reported |  |  |
| Radiation-limited Q, radius 1.5 um | 1 | 46600 | paper's simulation | 33085 | -29.00 | factor 1.5 | reported |  |  |
| Group index, radius 1.6 um | 1 |  |  | 4.3222 |  |  | reported |  |  |
| Imaginary part of the mode index, radius 1.6 um | 1 |  |  | 0.000016764 |  |  | reported |  |  |
| Radiation-limited Q, radius 1.6 um | 1 | 90000 | paper's simulation | 64457 | -28.38 | factor 1.5 | reported |  |  |

Simple formula: Spacing = wavelength^2 / (2 pi R ng) at 1540 nm with the group index of the straight guide from the effective-index method (mean width, vertical walls).


Uncertainty of the reference: Spacing from the resonance nearest 1540 nm to the next longer one: +/- 0.1 (last digit); radii of the five cascaded rings differ slightly; Radiation-limited Q, radius 1.6 um: about 5 % (figure_read); 46600 at 1.5 um is from the text.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| spacing, of a ring between metal walls | nm | 67.48846 | 67.48843 | -4.0e-5 | 0.02 nm |
| spacing_short, of a ring between metal walls | nm | 61.57157 | 61.57157 | +7.5e-6 | 0.02 nm |
| line of a ring between metal walls | nm | 1549.806 | 1549.801 | -3.7e-4 | 0.02 nm |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| spacing | nm | 60.72953, 60.70795, 60.70208 | -0.0097 | 1.9 | 60.6999 |
| Q_1000 | 1 | 1101.374, 1126.781, 1141.851 | +1.3374 | 0.75 | 1163.819 |
| Q_1500 | 1 | 31945.67, 32714.7, 33084.52 | +1.1304 | 1.1 | 33427.1 |

## What the result depends on
| Change | spacing, % | spacing_short, % | Q_1500, % |
|---|---|---|---|
| absorbing layer 0.5 um closer | -1.8e-3 | -1.3e-3 | +0.09 |
| absorbing layer 1 um further out | -2.7e-4 | -1.8e-4 | +0.55 |
| absorbing layer 1.5 um thick | +3.5e-4 | +2.2e-4 | +0.83 |
| absorbing layer twice as strong | +5.5e-6 | -1.9e-5 | +0.26 |
| inner wall 0.2 um closer to the guide | +2.8e-3 | +1.5e-3 | +0.33 |
| oxide 2 um and cladding 1.5 um | +2.9e-4 | +2.4e-4 | +0.48 |
| cladding index 1.49 | +1.40 | +1.10 | -35.02 |
| R = 1.46 | -0.36 | -0.22 | -23.36 |
| R = 1.48 | -0.18 | -0.10 | -12.46 |
| R = 1.52 | +0.18 | +0.12 | +14.24 |
| R = 1.54 | +0.30 | +0.30 | +30.51 |

## Mode choice
Rule: `{"kind":"energy-share","domains":["dom:core"]}`. Best score 0.561 to 0.637; 19 of 19 choices are clear.

## Assumed
- Radius exactly 1.5 um; width 440 nm at mid-height; PMMA with the index of the oxide; library silicon (Li 1980, 293 K) and oxide.
- The oxide and the PMMA continue into absorbing layers; the silicon substrate and the air above the PMMA are left out.
- Mode: largest share of the field in the core among modes with a TE share of at least 0.5; its index is reported at 6, 3, 2 and 1.5 um radius to show that it is one mode.
- Q: guide 450 x 250 nm with vertical walls at 1546 nm; slope of log Q against radius judged by hand, limit 15 %.
- Remembered before the first solve, not used: the paper quotes a free spectral range of about 62.5 nm. Nothing remembered for the Q values.

## To note
- Mesh: Q_1000 still changes by 1.3 % in the last refinement (accepted: 0.1 %).
- Mesh: Q_1500 still changes by 1.1 % in the last refinement (accepted: 0.1 %).
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- The straight-guide estimate (60.93 nm) is as close as the bent mode solver, so the spacing checks inputs more than the solver.
- The spacing is 1.8 nm low; cause open. Cladding index 1.49 instead of the oxide index adds 1.4 %; a radius of 1.54 um adds 0.3 %. The width and height were not varied. The spacing moves by less than 0.003 % with every change of the absorbing layers and the window.
- Q: mesh error about 1 to 2 %, position, thickness and strength of the absorbing layer below 1 %. These do not explain the 30 % difference from the authors' time-domain result; cause open.
- The engine source changed at 14:48 local time (another session), while the changes of input were being solved. The step had started before, so its record may show the older source hash. The main run and the mesh check were finished before that.
- Not solved: the loaded and the measured Q (roughness), the silicon substrate, the air above the cladding.

## Gaps
- Paper-specific code `hook.ts` (edit, extract spacing, extract spacing_short, extract line, extract order): a study cannot search for the wavelength at which a condition on the mode index holds (here a ring resonance), with the material index taken at each wavelength
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: materials.Si (materials/silicon): library values at T = 293 K (material temperature)
- Engine note: materials.Si.dn_dlambda: -88003.05389894475 1/m from materials/silicon n at lambda = 0.0000015399999999999999 m, central difference h = 1.5399999999999999e-10 m (piecewise-linear: slope of the table segment(s) around lambda, only as good as the node spacing); source: H. H. Li, Refractive index of silicon and germanium and its wavelength and temperature derivatives, J. Phys. Chem. Ref. Data 9(3), 561-658 (1980), doi:10.1063/1
- Engine note: materials.SiO2 (materials/sio2-thermal-oxide): library values at T = 293.15 K (material temperature)
- Engine note: materials.SiO2.dn_dlambda: -11940.101153106421 1/m from materials/sio2-thermal-oxide n at lambda = 0.0000015399999999999999 m, central difference h = 1.5399999999999999e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: materials.PMMA (materials/sio2-thermal-oxide): library values at T = 293.15 K (material temperature)
- Engine note: materials.PMMA.dn_dlambda: -11940.101153106421 1/m from materials/sio2-thermal-oxide n at lambda = 0.0000015399999999999999 m, central difference h = 1.5399999999999999e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: em-modes dispersion: n_g with eps_g = n (n - lambda dn/dlambda) at lambda = 0.0000015399999999999999 m for Si (n 3.477567073829253, dn/dlambda -88003.05389894475 1/m, material n_g 3.613091776833628); SiO2 (n 1.4445429001319097, dn/dlambda -11940.101153106421 1/m, material n_g 1.4629306559076936); PMMA (n 1.4445429001319097, dn/dlambda -11940.101153106421 1/m, material n_g 1.4629306559076936)
- Engine note: em-modes bend: metric model, radius 0.0000015 m, centre of curvature at x = -0.0000015 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes pml: dom:p_ot x 0.000002 -> 0.0000029999999999999997 m; dom:p_top y 0.000002 -> 0.0000029999999999999997 m; dom:p_bot y -0.000003 -> -0.000004 m; dom:p_ob x 0.000002 -> 0.0000029999999999999997 m; dom:p_ct x 0.000002 -> 0.0000029999999999999997 m y 0.000002 -> 0.0000029999999999999997 m; dom:p_cb x 0.000002 -> 0.0000029999999999999997 m y -0.000003 -> -0.000004 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7296598479062384); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.729660, PML fraction 0.859), 1 (n_eff 2.676942, PML fraction 0.840), 3 (n_eff 2.484063, PML fraction 0.746), 4 (n_eff 2.453312, PML fraction 0.775) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.000006 m, centre of curvature at x = -0.000006 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: mode(s) 1 (n_eff 2.039172, PML fraction 0.980), 2 (n_eff 2.021911, PML fraction 0.982), 3 (n_eff 1.992980, PML fraction 0.984), 5 (n_eff 1.952040, PML fraction 0.985) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.000003 m, centre of curvature at x = -0.000003 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6694223568171322); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.669422, PML fraction 0.988), 1 (n_eff 2.646144, PML fraction 0.989), 2 (n_eff 2.607238, PML fraction 0.991), 3 (n_eff 2.552333, PML fraction 0.991), 5 (n_eff 2.393710, PML fraction 0.942) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.000002 m, centre of curvature at x = -0.000002 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: mode(s) 0 (n_eff 2.634685, PML fraction 0.851), 1 (n_eff 2.607914, PML fraction 0.871), 2 (n_eff 2.562785, PML fraction 0.889), 4 (n_eff 2.396297, PML fraction 0.834), 5 (n_eff 2.388880, PML fraction 0.868) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: materials.Si.dn_dlambda: -88003.01830796935 1/m from materials/silicon n at lambda = 0.0000015459999999999999 m, central difference h = 1.546e-10 m (piecewise-linear: slope of the table segment(s) around lambda, only as good as the node spacing); source: H. H. Li, Refractive index of silicon and germanium and its wavelength and temperature derivatives, J. Phys. Chem. Ref. Data 9(3), 561-658 (1980), doi:10.1063/1
- Engine note: materials.SiO2.dn_dlambda: -11965.067841931525 1/m from materials/sio2-thermal-oxide n at lambda = 0.0000015459999999999999 m, central difference h = 1.546e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: materials.PMMA.dn_dlambda: -11965.067841931525 1/m from materials/sio2-thermal-oxide n at lambda = 0.0000015459999999999999 m, central difference h = 1.546e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: em-modes dispersion: n_g with eps_g = n (n - lambda dn/dlambda) at lambda = 0.0000015459999999999999 m for Si (n 3.4770390556129027, dn/dlambda -88003.01830796935 1/m, material n_g 3.6130917219170233); SiO2 (n 1.44447118480489, dn/dlambda -11965.067841931525 1/m, material n_g 1.462969179688516); PMMA (n 1.44447118480489, dn/dlambda -11965.067841931525 1/m, material n_g 1.462969179688516)
- Engine note: em-modes bend: metric model, radius 0.000001 m, centre of curvature at x = -0.000001 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7204252066398844); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.720425, PML fraction 0.742), 2 (n_eff 2.376926, PML fraction 0.641), 3 (n_eff 2.339891, PML fraction 0.678), 4 (n_eff 2.241852, PML fraction 0.731) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000011 m, centre of curvature at x = -0.0000011 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: mode(s) 1 (n_eff 2.580942, PML fraction 0.746), 2 (n_eff 2.547500, PML fraction 0.750), 3 (n_eff 2.266999, PML fraction 0.636), 4 (n_eff 2.232020, PML fraction 0.676) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000012 m, centre of curvature at x = -0.0000012 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6915927890424918); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.691593, PML fraction 0.813), 2 (n_eff 2.488145, PML fraction 0.857), 3 (n_eff 2.465127, PML fraction 0.748), 4 (n_eff 2.432314, PML fraction 0.754) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000013 m, centre of curvature at x = -0.0000013 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6740348903750224); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.674035, PML fraction 0.746), 1 (n_eff 2.639149, PML fraction 0.776), 2 (n_eff 2.576965, PML fraction 0.808), 4 (n_eff 2.367484, PML fraction 0.750) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000014 m, centre of curvature at x = -0.0000014 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: mode(s) 0 (n_eff 2.570905, PML fraction 0.740), 2 (n_eff 2.537512, PML fraction 0.771), 3 (n_eff 2.478864, PML fraction 0.804), 4 (n_eff 2.284096, PML fraction 0.750) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7189410960575264); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.718941, PML fraction 0.862), 1 (n_eff 2.663677, PML fraction 0.839), 3 (n_eff 2.481706, PML fraction 0.734), 4 (n_eff 2.449622, PML fraction 0.766) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000016 m, centre of curvature at x = -0.0000016 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6677982629509325); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.667798, PML fraction 0.825), 1 (n_eff 2.659978, PML fraction 0.885), 2 (n_eff 2.627474, PML fraction 0.861), 3 (n_eff 2.574659, PML fraction 0.837), 5 (n_eff 2.403820, PML fraction 0.728) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.8024008965928418); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.802401, PML fraction 0.680), 1 (n_eff 2.669160, PML fraction 0.749), 2 (n_eff 2.616363, PML fraction 0.750), 4 (n_eff 2.375204, PML fraction 0.909), 5 (n_eff 2.366526, PML fraction 0.941) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.739848827409518); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.739849, PML fraction 0.576), 2 (n_eff 2.455430, PML fraction 0.593), 3 (n_eff 2.220341, PML fraction 0.901), 4 (n_eff 2.197427, PML fraction 0.897) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 2.620842, PML fraction 0.701), 1 (n_eff 2.585678, PML fraction 0.711), 3 (n_eff 2.485280, PML fraction 0.738), 4 (n_eff 2.420629, PML fraction 0.919), 5 (n_eff 2.419305, PML fraction 0.972) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7285867455624913); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.728587, PML fraction 0.799), 1 (n_eff 2.675722, PML fraction 0.816), 2 (n_eff 2.595449, PML fraction 0.821), 4 (n_eff 2.495062, PML fraction 0.757), 5 (n_eff 2.286018, PML fraction 0.913) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 1 (n_eff 2.364622, PML fraction 0.624), 2 (n_eff 2.335545, PML fraction 0.642), 3 (n_eff 2.278518, PML fraction 0.898), 4 (n_eff 2.226908, PML fraction 0.662) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6515222358016035); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.651522, PML fraction 0.808), 2 (n_eff 2.488841, PML fraction 0.725), 3 (n_eff 2.445057, PML fraction 0.741), 4 (n_eff 2.379560, PML fraction 0.769) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_ot x 0.0000015 -> 0.0000024999999999999998 m; dom:p_top y 0.000002 -> 0.0000029999999999999997 m; dom:p_bot y -0.000003 -> -0.000004 m; dom:p_ob x 0.0000015 -> 0.0000024999999999999998 m; dom:p_ct x 0.0000015 -> 0.0000024999999999999998 m y 0.000002 -> 0.0000029999999999999997 m; dom:p_cb x 0.0000015 -> 0.0000024999999999999998 m y -0.000003 -> -0.000004 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: mode(s) 0 (n_eff 2.640758, PML fraction 0.884), 1 (n_eff 2.613784, PML fraction 0.899), 2 (n_eff 2.570329, PML fraction 0.909), 4 (n_eff 2.496498, PML fraction 0.911) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 2.639952, PML fraction 0.880), 1 (n_eff 2.606765, PML fraction 0.898), 2 (n_eff 2.562045, PML fraction 0.911), 4 (n_eff 2.308902, PML fraction 0.857) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_ot x 0.000003 -> 0.000004 m; dom:p_top y 0.000002 -> 0.0000029999999999999997 m; dom:p_bot y -0.000003 -> -0.000004 m; dom:p_ob x 0.000003 -> 0.000004 m; dom:p_ct x 0.000003 -> 0.000004 m y 0.000002 -> 0.0000029999999999999997 m; dom:p_cb x 0.000003 -> 0.000004 m y -0.000003 -> -0.000004 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7557688326872083); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.755769, PML fraction 0.618), 1 (n_eff 2.713971, PML fraction 0.638), 3 (n_eff 2.511523, PML fraction 0.726), 5 (n_eff 2.483384, PML fraction 0.594) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6601778498978765); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.660178, PML fraction 0.657), 1 (n_eff 2.563142, PML fraction 0.702), 2 (n_eff 2.537540, PML fraction 0.807), 5 (n_eff 2.439211, PML fraction 0.557) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_ot x 0.000002 -> 0.0000035 m; dom:p_top y 0.000002 -> 0.0000035 m; dom:p_bot y -0.000003 -> -0.0000045 m; dom:p_ob x 0.000002 -> 0.0000035 m; dom:p_ct x 0.000002 -> 0.0000035 m y 0.000002 -> 0.0000035 m; dom:p_cb x 0.000002 -> 0.0000035 m y -0.000003 -> -0.0000045 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.754146734824259); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.754147, PML fraction 0.987), 2 (n_eff 2.474229, PML fraction 0.971), 3 (n_eff 2.397067, PML fraction 0.977), 4 (n_eff 2.191417, PML fraction 0.980) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 2.613531, PML fraction 0.992), 2 (n_eff 2.241362, PML fraction 0.889), 3 (n_eff 2.195448, PML fraction 0.986), 4 (n_eff 2.076097, PML fraction 0.974) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 2.585532, PML fraction 0.951), 2 (n_eff 2.448526, PML fraction 0.755), 3 (n_eff 2.424625, PML fraction 0.836), 4 (n_eff 2.305457, PML fraction 0.985) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 2.567856, PML fraction 0.711), 2 (n_eff 2.537209, PML fraction 0.932), 3 (n_eff 2.478083, PML fraction 0.957), 4 (n_eff 2.460962, PML fraction 0.886) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.772569072506294); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.772569, PML fraction 0.834), 1 (n_eff 2.750266, PML fraction 0.836), 3 (n_eff 2.479710, PML fraction 0.744), 4 (n_eff 2.448283, PML fraction 0.760) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.776273733290305); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.776274, PML fraction 0.920), 1 (n_eff 2.769540, PML fraction 0.883), 3 (n_eff 2.454789, PML fraction 0.734), 4 (n_eff 2.424069, PML fraction 0.767) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_ot x 0.000002 -> 0.0000029999999999999997 m; dom:p_top y 0.0000015 -> 0.0000024999999999999998 m; dom:p_bot y -0.000002 -> -0.0000029999999999999997 m; dom:p_ob x 0.000002 -> 0.0000029999999999999997 m; dom:p_ct x 0.000002 -> 0.0000029999999999999997 m y 0.0000015 -> 0.0000024999999999999998 m; dom:p_cb x 0.000002 -> 0.0000029999999999999997 m y -0.000002 -> -0.0000029999999999999997 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.759571608768257); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.759572, PML fraction 0.882), 1 (n_eff 2.694352, PML fraction 0.859), 3 (n_eff 2.501930, PML fraction 0.744), 4 (n_eff 2.434480, PML fraction 0.806) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 3 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.760143606321853); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.760144, PML fraction 0.815), 1 (n_eff 2.737286, PML fraction 0.891), 2 (n_eff 2.670592, PML fraction 0.872), 4 (n_eff 2.483135, PML fraction 0.749) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: materials.PMMA (materials/sio2-thermal-oxide): library values at T = 293.15 K (material temperature); override values as given
- Engine note: materials.PMMA: n 1.49 (override) differs from the library n 1.4445429001319097 whose slope gives dn_dlambda
- Engine note: em-modes dispersion: n_g with eps_g = n (n - lambda dn/dlambda) at lambda = 0.0000015399999999999999 m for Si (n 3.477567073829253, dn/dlambda -88003.05389894475 1/m, material n_g 3.613091776833628); SiO2 (n 1.4445429001319097, dn/dlambda -11940.101153106421 1/m, material n_g 1.4629306559076936); PMMA (n 1.49, dn/dlambda -11940.101153106421 1/m, material n_g 1.5083877557757839)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.709418715454916); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.709419, PML fraction 0.824), 1 (n_eff 2.609511, PML fraction 0.771), 3 (n_eff 2.502071, PML fraction 0.782), 4 (n_eff 2.394587, PML fraction 0.916) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: materials.PMMA: n 1.49 (override) differs from the library n 1.44447118480489 whose slope gives dn_dlambda
- Engine note: em-modes dispersion: n_g with eps_g = n (n - lambda dn/dlambda) at lambda = 0.0000015459999999999999 m for Si (n 3.4770390556129027, dn/dlambda -88003.01830796935 1/m, material n_g 3.6130917219170233); SiO2 (n 1.44447118480489, dn/dlambda -11965.067841931525 1/m, material n_g 1.462969179688516); PMMA (n 1.49, dn/dlambda -11965.067841931525 1/m, material n_g 1.5084979948836261)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6863652307166395); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.686365, PML fraction 0.810), 1 (n_eff 2.587391, PML fraction 0.751), 3 (n_eff 2.488014, PML fraction 0.768), 4 (n_eff 2.434439, PML fraction 0.762) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.00000146 m, centre of curvature at x = -0.00000146 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7145989228183858); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.714599, PML fraction 0.816), 1 (n_eff 2.632760, PML fraction 0.822), 2 (n_eff 2.529841, PML fraction 0.759), 4 (n_eff 2.315295, PML fraction 0.913) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.689931536461915); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.689932, PML fraction 0.808), 2 (n_eff 2.523045, PML fraction 0.728), 3 (n_eff 2.478640, PML fraction 0.743), 4 (n_eff 2.411616, PML fraction 0.770) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.00000148 m, centre of curvature at x = -0.00000148 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6948954182329303); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.694895, PML fraction 0.816), 1 (n_eff 2.613850, PML fraction 0.822), 3 (n_eff 2.512212, PML fraction 0.758), 4 (n_eff 2.300457, PML fraction 0.913) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.670464559072628); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.670465, PML fraction 0.808), 2 (n_eff 2.505710, PML fraction 0.727), 3 (n_eff 2.461617, PML fraction 0.742), 4 (n_eff 2.395367, PML fraction 0.770) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000015199999999999998 m, centre of curvature at x = -0.0000015199999999999998 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.7093729685695482); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.709373, PML fraction 0.800), 1 (n_eff 2.657057, PML fraction 0.816), 2 (n_eff 2.577535, PML fraction 0.821), 4 (n_eff 2.478373, PML fraction 0.756), 5 (n_eff 2.271964, PML fraction 0.914) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: mode(s) 0 (n_eff 2.633084, PML fraction 0.808), 2 (n_eff 2.472421, PML fraction 0.724), 3 (n_eff 2.428941, PML fraction 0.741), 4 (n_eff 2.364179, PML fraction 0.768) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes bend: metric model, radius 0.0000015399999999999999 m, centre of curvature at x = -0.0000015399999999999999 m (bend in the x-z plane, axis parallel to y); n_eff referenced to the radius |R| at x = 0 m; field Ez is reported in bend coordinates (h Ez, h = 1 + (x - x0) / R)
- Engine note: em-modes: 1 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.6906647617450044); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.690665, PML fraction 0.800), 1 (n_eff 2.638881, PML fraction 0.815), 2 (n_eff 2.560090, PML fraction 0.820), 4 (n_eff 2.462127, PML fraction 0.755), 5 (n_eff 2.258280, PML fraction 0.914) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 2 returned mode(s) have Re n_eff above the shift n_target = 2.65 (max 2.715822096948166); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 2.715822, PML fraction 0.810), 1 (n_eff 2.673139, PML fraction 0.793), 2 (n_eff 2.615129, PML fraction 0.808), 4 (n_eff 2.456432, PML fraction 0.723), 5 (n_eff 2.413253, PML fraction 0.740) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 11 | 251.3 | 954 | 2026-12-26T14:44:22-08:00 |
| converge | 9 | 249.6 | 954 | 2026-12-26T14:45:39-08:00 |
| vary | 24 | 609.5 | 731 | 2026-12-26T14:54:58-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/xu2008a/setup.yaml run` with the inputs in `attempt-1/inputs`.
