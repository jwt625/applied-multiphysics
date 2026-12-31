# Blind run, stage 1 (steady state): transition edge sensor chip

Source: only the inputs sheet `carlson2026-tes-temperature-profile` (doi 10.1109/tasc.2026.3766672). The answer key, the paper and its text were not opened. No published value of the targets is known to the runner.
Repo commit at the start: 7c3df2cad5074d4d791eb9eb73e85523f11ab080. Model: `sims/tes-chip-steady.yaml`. Code: `lib.ts`, `run.ts` (steps main, levels, thickness, start, sliders, vary).

## Main runs, equal weight, both reported
- Main run: joint between sensor and ribbon 5.3 W/(m2 K) over the read contact area (0.016 mm2).
- Second run: the same with an ideal joint (gold through and through).
- Each for the full plate (CSPEC06) and for the plate with the opening (CSPEC06-cutout).
- Bath 20 mK. Uniform heat flux on the free face of the sensor, adjusted until the volume mean of the sensor film is 92 mK within 1e-8 K. Heat into the sensor = this flux times its area. The model file for visitors holds the free face at 92 mK instead; that value is reported beside it.
- Mesh `medium`: quadratic tetrahedra, 0.25 mm, 0.05 mm at the sensor, two cells over each of the two silicon layers.

## Targets
- n 1 heat into the sensor, full plate, pW.
- n 2 volume mean of the square pad film minus mean of the sensor film, cutout, mK.
- n 3 volume mean of the absorber minus mean of the sensor film, cutout, mK.
- n 4 silicon surface (z = 0) at the listed places, both plates, mK.

## Limits (from the sheet)
n 1: 10 %. n 2: 1.0 mK. n 3: 0.5 mK. n 4: 4 mK at each place.

## Choices of the runner (not in the sheet)
- The narrow ribbon starts at the front edge of the contact: y 1.54 to 1.59 mm (corner of the L). Contact 0.14 x 0.10 mm plus 0.04 x 0.05 mm = 0.016 mm2.
- Attachment pads 0.2 x 0.2 mm, outer edge 0.06 mm beyond the ribbon end: x 0.92 to 1.12 and 3.78 to 3.98 mm, y 3.45 to 3.65 mm.
- Ribbons end flush at the side faces of the absorber, and share its lower face. Absorber, ribbons and contacts are drawn 30 um above the silicon (three stand-in layers of 10 um), so the top of the absorber lies at 75 um instead of 55 um; no heat crosses the gap in this model, so the height has no influence.
- Stand-in layers 10 um thick with isotropic conductivity: electron-phonon k = 5 S d D T^4, joint k = 5.3 D, films k = 24 T d/D.
- The silicon is not insulated from the electrons of any pad other than by the electron-phonon layer. The small pad at the back right has the same layer and no bath link.
- Bath link: 5.3 W/(m2 K) on the whole top face of both long pads, as a boundary condition.
- Thermal insulation everywhere else. Heat conduction only (diffusive), with the conductivities of the sheet at all temperatures, also between 10 and 20 mK or above 100 mK if they occur.

## Runs beside the main runs (never replacing them)
Ranges of `missing` and `report_only`, at mesh `coarse`, sensor face held at 92 mK: attachment pads 0.1 and 0.3 mm; the joint also on the square pad and the attachment pads; small pad linked to the bath; electron-phonon constant 1.4e9 and 3.8e9 W/(m3 K5); absorber 30 and 60 um; square pad, and all large pads, 0.03 mm smaller or larger per side; ribbon widths and thickness at both ends; contact area 0.012 and 0.020 mm2; larger sensor. Not varied: densities (no influence in the steady state), positions of the parts, silicon thickness.

## Checks before freezing
Energy balance (heat into the sensor = heat to the bath, and as the sum of the separately integrated paths), three meshes, stand-in layers 5, 10 and 20 um, sensor mean at 92 mK, two different starting temperatures of the iteration, extreme slider values, hand estimate (`estimate.py`), stand-in layers against the exact formula (`check-layers.ts`, done before the first solve of the chip).

Trial solves before the hashes were taken used other sizes and temperatures (sensor 70 mK, bath 35 mK, silicon 300 um, attachment pads 0.3 mm).

## Amendments, 2026-12-30 20:43 -0800, key still closed
1. All four main runs with the uniform flux stopped without a result: the iteration starts at the bath temperature (20 mK) and its first steps went below 0 K. Only the starting value of the iteration changed (60 mK, through a condition with zero conductance). Inputs, geometry, meshes, targets and limits are as before. At this time the runner had already seen the solves with the sensor face held at 92 mK (mesh, thickness and range runs), so the amended code was not written without knowledge of own results; no published value was seen.
2. The fine mesh of the full plate with the printed joint went over the memory limit of 2 GB; it is replaced by a mesh of 0.2 mm with three cells over each silicon layer (step fine2).
3. 2026-12-30 21:00 -0800: the replacement mesh of amendment 2 (0.2 mm), and a repeat of the fine mesh with a smaller heap, also went over 2 GB. Step fine2 now uses 0.22 mm (0.044 mm at the sensor), three cells over each silicon layer. Mesh check only; the main runs were finished before.
