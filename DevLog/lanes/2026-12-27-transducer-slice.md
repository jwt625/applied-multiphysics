# One-way transducer as a thin 3D slice, 2026-12-27

Branch `transducer-slice`, from the end of [the repairs](2026-12-27-transducer-fixes.md). Decision of the owner: keep the author's crystal cut and keep the motion along the strips; the 2D version in another cut goes.

## Plan (15:25 PST)
1. Count. 2D: 94508 unknowns (3 per node). One layer of second-order cells with periodic ends: nodes on the ends (one set) and at mid thickness (a second set), 4 unknowns each: 8/3 = 2.67 times. Measured 258224 = 2.73. So the slice had no hidden extra unknowns; the 4 GB was put down to the factor (wrong, see Progress).
2. Nothing varies along the strips. A setting `uniform` of the periodic pair gives all nodes on one line between the ends the same unknowns (4/3 of the 2D count). On an extruded mesh the remaining functions are exactly the second-order functions of the cross-section, so the result is the one with zero variation along the strips.
3. Check against the untied slice, two layers, a cut where 2D is exact, power balance, refinement.
4. Memory: measure, then factor, box and mesh.
5. Model in the author's cut, saved views, previews, browser time and memory.

## Progress (16:07 PST)
Slice
- `uniform: true` on the periodic pair: 129112 unknowns = 1.37 times 2D. On one and the same section mesh (ceramic poled in the plane) the admittance equals 2D to 1e-8 and the modes to 1e-7; two layers of cells, two stacked layers or another length give the same to 1e-8. Against the untied slice of the full transducer (258224 unknowns): power 2e-4 apart at 1.85 and 1.9 GHz.
- Memory: the factor holds only 0.24 GB. The rest was work arrays of the assembly: every absorbing layer had matrices of the size of the whole system, new at each frequency. They now have their own small pattern, and one set of work arrays serves all frequencies: 2.5 GB to 1.3 GB in Node without stress. Stress in 3D took 58 MB per frequency; `stress` now also takes a list of components, and the model asks for sxx only.
- Browser page (headless, software graphics): peak 1.64 GB with plots, 35 s for 9 frequencies, 3.9 s each with all overheads, before the new layer check (0.6 s per frequency under load).
- Crystal cut of the author: the largest motion is along the strips. The strips feed a fast wave (4.35 to 4.46 km/s from the phase beside them) that leaks into the crystal; the power taken in peaks near 2.2 GHz instead of 1.9 GHz. The 2D model of this cut has no such wave.
- At 2.2 GHz, 1 V: 16.27 W/m; 95.32 % left, 0.63 % right, 2.02 % down, 2.03 % lost; sum 1 to 1e-14. At 1.9 GHz: 7.475 W/m; 94.06, 0.79, 2.95, 2.20 %. Reversed phases swap left and right.
- Mesh and box at 2.2 GHz, one at a time: edge cells of 5 and 3 nm lower the power by 0.33 and 0.41 %; cells of half the size elsewhere 2e-4; depth 7 um 3e-4; layer 4 um 1e-4; slice of 0.1 um or two cells through it 0. Shares move by less than 1e-4, except where the waves run farther: more depth shifts 0.7 % from down to left.

Absorbing layers (second audit)
- Criterion with a reason: the field of an open body does not depend on the strength of the layer. The driven solve now computes the derivative of the solution with respect to the strength at every frequency: one more solve with the factor that is there. A note follows when the displacement in the body or the power taken in changes by more than 0.02 per relative change of the strength. The old limit on the displacement at the outer end is gone. One case cannot show that way: a wave with its energy against its phase that is absorbed from the wrong side; it brings power into the body, limit 1e-3 as before.
- Check against long layers of graded losses. 76 cases on which the limit was chosen (plates of two metals from 0.6 to 2.3 of the thickness resonance, ten crystal cuts): every error above 2 % has a note. 122 cases computed after the limit was fixed (four materials, plates near their resonances, layers of 2 and 3 thicknesses, cubic plates, nine more cuts): the same, but for five. The auditor's plate and cubic cuts are reported, also as a 3D strip.
- These five silent cases differed by 2 to 12 % from the graded layers. Three were repeated with a longer graded layer or a finer mesh (one plate at 0.45, two cubic cuts at 45 degrees): the difference fell to 5e-3 or less, so the comparison or the mesh was off, not the layer. The other two plates at 0.45 are of the same kind and were not repeated.
- One silent difference is real: a soft cubic crystal at 45 degrees with about 2 elements per wavelength of its slowest wave, layer of 1 against 3 wavelengths, 5 %. It is an error of the mesh; with cells of 0.6 of the size it is 5e-3. The check does not see it.
- False notes, error below 0.8 %: 10 of all 198 cases. The note is worded as a doubt and says how much a layer 10 % stronger would change.
- Static field: the same derivative shows in the power. Ground on the side walls of the layer: note (a stronger layer by 10 % changes the power by 43 %). Strip pair without coupling two wavelengths away: note. All electrodes at one potential: a grounded outer side is allowed.
- Own models: no notes; the strips of the two-strip cell are 4 wavelengths from the layer, those of the transducer about 2.5 below and 2 beside.
- Frequencies in notes are written as 2.85 MHz.

Checks and state (16:22 PST), after a clean rebase on main
- Browser page with the layer check: 40 s for 9 frequencies (4.4 s each, machine load about 22), peak 1.65 GB. Preview pictures made anew.
- 65 studies of older solid models: identical in every bit to the state before the transducer work. Daily regression: 11 of 11 papers the same.
- Type check clean. Tests: physics 520, spec 71, post 44, geom 59, eval 152, web 328, all pass. New ones on this branch about 7 s in total without load.
- Open: the note is a doubt, not an error bound; it does not see a mesh that is too coarse for the slowest wave. Eigen studies with a layer are not checked this way. The mesher warns about flat cells at the strip edges of the slice; two layers of cells or a slice twice as long give the same result. A list of stress components is a text field in the Settings panel.

## Conditions through the slice (third audit, 16:49 PST)
- Fault: a slice with `uniform: true` was solved although an electrode, load or support changed through it (electrode on one of two stacked boxes: as on both; load on one box: half; one full wave of pressure: nothing). Only nodes and materials were compared.
- Now `requireEven` (coupled/periodic.ts) follows lines through the slice: on every edge of the section it samples 17 irregular depths and one between any two facet corners, at two places, finds the facets there and compares what acts: the sum of the loads as a vector, the held components with their values, the electrode potential or terminal. One condition may be split in parts with equal values. A condition on a face across the slice is refused, points and edges must hold whole lines. The sentence names the condition. The solver and the readiness check (coarsest mesh) call the same function.
- Material values take no position (the spec check refuses it), volume loads and initial values do not exist in these studies, an absorbing layer on part of the slice was refused already, and so are stationary studies.
- Two electrodes with different potentials that meet, also across sides that repeat: a sentence about the potentials instead of one about a wavevector; also before the run.
- Strip pair on lithium niobate beside a layer: the note is true. Two wavelengths from the strips to the layer, layer of 1 wavelength, against 5 wavelengths: power 6 % too high, displacement 2.3 % off; layer of 2: 3 % and 1.2 %. At 5 wavelengths there is no note, 1 % and 0.9 %. The limit stays.
- Without coupling the pair radiates nothing; the power that is left (9e-4 to 7e-3 W/m) falls with every thicker layer, and the note is true there as well.
- 2D cut of the transducer (own runs): 1.449 W/m at 2.2 GHz against 16.27, largest near 1.93 GHz (4.86 W/m) instead of near 2.2 GHz. Two-strip cell: 1.9186 and 1.9244 GHz against 1.8810 and 1.8816 GHz. Both are stated in the assumptions of the models.
- Checks (17:05 PST), on main at 0.2.7: 65 studies of older solid models identical in every bit; daily regression 11 of 11 the same; type check clean, also of the web app; tests: physics 523, spec 71, post 44, eval 152, geom 59, mesh 36, materials 71, core 103, rt 16, agent 79, web 329, all pass; new tests 0.5 s. Previews of both slice models made anew.
- Browser page (headless, software graphics): transducer 38 s for 9 frequencies, peak 1.70 GB; two-strip cell, driven study 20 s, peak 1.74 GB, modes 1.28 GB.
