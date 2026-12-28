# Plate wave transducer with 16 strips, 2026-12-27

Branch `transducer-plate`, from `transducer-slice` (28d2496). A free lithium niobate plate with 16 strips in four phases and an absorbing layer at each end: the finite version of the four-phase plate cell. No engine change planned.

## Plan (19:42 PST)
1. Model: strips, crystal cut, plate and drive of the four-phase cell, four periods long; bare plate and an absorbing layer on both sides. Full 3D, since the plate is as wide as half a wavelength and has free long edges.
2. Mesh: one second-order cell (three nodes) through the metal, at most three cells. Page memory at most 1.7 GB over three solves.
3. Checks, each stated with what it compares: own convergence (cells, bare plate, layer length), balance of the powers, reversed phases, wavelength of the wave in the bare plate and resonance against the modes of the unit cell.
4. Views: travelling wave first, animation from the still picture. Preview pictures, catalogue, README count, changelog, reason why there is no accuracy.
5. Open questions stated in the model and here.

## Progress (19:54 PST)
Model plate-wave-transducer: 8736 cells, 62100 unknowns, one second-order cell (three nodes) through the metal, 3 um of bare plate and 2 um of absorbing layer on each side, nine frequencies from 1.1 to 1.7 GHz.
- Result, 1 V: largest power taken in 30.6 uW at 1.45 GHz; 93.27 % left, 0.74 % right, 6.00 % lost. From 1.2 to 1.6 GHz at least 92.5 % left. The largest motion is along the strips.
- Own convergence, power at 1.4 GHz, one change at a time: strip edges with cells of 0.05 um -0.40 %, faces of the plate with cells of 0.1 um -0.86 % (in a shorter box), 0.2 um everywhere +0.06 %. Shares within 1.5e-4 of the input. All changes together were not solved, since that needs more than 2 GB; the sum of the changes is about -1.2 %.
- Box: layers of 2, 3, 4 um agree within 5e-5 from 1.2 to 1.6 GHz (1.0 GHz: 8e-5); bare plate of 4 um within 2e-5. No note about the layers.
- Balance: left, right and lost add up to the input within 5e-14. This follows from the way the powers are formed and says nothing about the mesh. Reversed phases swap left and right (93.09 and 0.98 %).
- Wave against the modes of the plate: three waves fitted to the field over 4.2 um of bare plate; the main one has 2.408, 2.282, 2.169, 2.066, 1.973 um at 1.2, 1.3, 1.4, 1.5, 1.6 GHz. A cell of the plate without strips with these wavelengths has a mode at 1.2060, 1.3028, 1.3999, 1.4974, 1.5950 GHz (0.5 % and better; the ends of the band carry the weaker fit). It is the same solver with another study, so it checks the drive, the layers and the wavevector, not the material values. The two weaker waves (4.5 and 1.44 um at 1.4 GHz) fit modes at 1.420 and 1.383 GHz.
- Against the unit cell with four strips: its driven pair lies at 1.388 GHz, the largest power here at 1.45 GHz. Not the same question: four periods are short, and the waves leave. Not examined further.
- Browser page (headless, software graphics), three solves: 20 s each, peak 1.47, 1.54, 1.57 GB.
- Views: the automatic deformation (10 % of the length) is far too strong for a plate 18 times longer than wide; the plots state a scale of 300.
Open
- No published value and no formula: no accuracy. The loss factor is an example value; a real plate has supports, which are left out.
- The page memory grows from solve to solve, as in the other transducer models.
- Checks (19:59 PST): type check clean; spec 71, eval 152, materials 71, web 366, all pass; preview made, none out of date; 184 listed models. No engine file changed, so the physics suite was not run again.
