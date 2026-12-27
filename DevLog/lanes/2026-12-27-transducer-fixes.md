# Transducer cells: faults found in the audit, 2026-12-27

Branch `transducer-fixes`, from the head of `transducer-cells` ([lane log](2026-12-27-transducer-cells.md)).

## Plan
1. A frequency study checks its absorbing layers in the solution: power that runs back, displacement left at the outer end.
2. No static field through a layer: electrodes on its outer side, or two of different voltage running on into it, are refused.
3. Charge of a `potential` at a wavevector refers to the node on the electrode, as for a terminal.
4. Models: 2D only where the drawing is a mirror plane of the crystal, a thin 3D slice otherwise.
5. Readiness runs the shape checks of the solver on the coarsest mesh. Phase of a terminal in an eigen study: a note. Memory estimate also for the solve at a wavevector. New slow tests listed.

- [x] 1 to 5 done

## Results (14:54 PST)

### 1. When a layer does not absorb
Power through planes in the layer: the sum over its waves of amplitude squared times their own power. It is positive where all energy runs outwards. The note appears when more than 1e-3 of the power runs back in any eighth of the thickness, or when the rms displacement of the last eighth is above 0.2 of that of the first (such a wave comes back with about the square, 4 %). Sides which the waves do not reach are left out.

The limits were chosen on a steel plate (0.8 to 3.3 MHz, three loads, layers of 3 and 6 thicknesses, R0 1e-6 and 1e-3) and four half spaces. Hold-out cases, not used for the choice; error = field in the body against a long body with slowly rising loss:

| Case | Error | Note |
|---|---|---|
| Lithium niobate, 9 other cuts, layer 1 or 2 wavelengths (18 runs) | 1.2 to 3.8 %, of which the reference has 1 to 3 % | 2 of 18 (errors 2.7 and 3.8 %, 1.5 and 1.2 % with the thicker layer) |
| Aluminium plate 1.2, 2.0, 2.5, 4.0 MHz | up to 1.3 % (1.2 MHz: 0.1 % against a longer reference) | none |
| Aluminium plate 2.7 MHz, layer of 3 thicknesses | 27 % | yes |
| the same, layer of 6 | 0.3 % | none |
| Aluminium plate 2.8, 2.9, 3.05, 3.2 MHz, both layers | 9 to 350 % | all |
| Silica plate 1.5, 2.4, 3.4, 3.7, 4.0 MHz | up to 1.4 % (1.5 MHz: 0.05 % against a longer reference) | none |
| Silica plate 2.8 MHz, both layers | 32 and 1390 % | both |

Cases of the audit: steel plate 2.6 MHz (25 %) and 2.85 MHz (112 %), 41Y-X lithium niobate (7 %): all have the note. No case above 4 % is without it. Eigen studies are not checked; their note says so.

### 2. Static field
Column of lithium niobate, ground behind the layer: refused. Unstretched electrostatics was not taken: with coupling the two parts of a wave would no longer belong to the same coordinate.

### 3. Charge at a wavevector
Electrode on the right side only, k = 0.2: potential and terminal both 9.5675e-10 - 1.1417e-10i C/m.

### 4. Models
| Model | Before | Now |
|---|---|---|
| surface-wave-two-strips | 2D, waves at 1.91862 and 1.92443 GHz | 3D slice, same cut, 48028 unknowns: 1.88100 and 1.88159 GHz, mesh 7e-5; admittance off resonance 0.8 % high |
| one-way-surface-wave-transducer | normal to z, waves along x, 2D: off by the motion along the strips | normal to y, waves along z: 2D exact by the mirror plane of class 3m. At 1.72 GHz 95.2 % left, 0.5 % right, 2.2 % down, 2.1 % lost; 8.81 W/m and 17.4 S/m at 1 V; mesh 0.3 % |

A thin 3D slice of the whole transducer in the old cut needs 4 GB and 16 s per frequency; with a small box and coarse mesh still 2.0 to 2.2 GB and 8 s with 2 to 3 % error. Therefore the cut was changed. Check of 2D against the slice with the strip cell (coarse mesh): normal to y 1.70496 and 1.72921 GHz in 3D, 1.70496 and 1.72922 in 2D; old cut 1.8812 and 1.8820 in 3D, 1.9191 and 1.9247 in 2D. A 2D piezoelectric run in a cut that is not flat now has a note.

### 15:10 PST, models in the browser and checks
| Model | Compute in the browser | Peak memory of the page process |
|---|---|---|
| surface-wave-two-strips (3D slice) | modes 4 s, driven (19 frequencies) 26 to 34 s | 1.7 GB |
| one-way-surface-wave-transducer (2D) | 14 s (11 frequencies) | not measured again; same number of unknowns as before (1.5 GB) |

The slice is 0.05 um long, so that no cell is taller than wide enough to raise the mesh warning; 0.1 um gives the same within 1e-6. A scale stated in a deformation item now also holds in 3D pictures (it did in 2D).

Checks: type check 0; tests physics 501, spec 71, post 44, mesh 36, agent 79, eval 152, web 328 pass. 65 studies of the older solid models are bit-identical to the state before the transducer work.

### 15:19 PST, after the rebase onto the main branch with the splitter models
Daily regression before this rebase: 11 the same, none moved. After it: type check 0; physics 514, spec 71, post 44, geom 59, eval 152, web 328 pass; previews up to date; 183 models.
