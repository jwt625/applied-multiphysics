# Diagnosis of the miss: surface dip of silicone cured in metal wells

Written 2026-12-26 after the key was opened. Nothing here is blind. The frozen setup, results, limits, record and model are unchanged; the blind result stays 2 of 23.

## Answer

**The record misses part of the geometry.** In the paper a 0.5 mm silicone layer covers the wells and the metal between them. The record calls it "spacer thickness beside the cavities", and our model has silicone in the wells only, pinned at a rim that does not exist.

| Geometry, same method (calibrate on 0.5 and 1.5 mm, linear) | Within 5 % | Mean error | Range | Poisson ratios in 0.49 to 0.50 |
|---|---|---|---|---|
| Wells only: frozen run | 2 of 23 | -7.4 % | -11.3 to -4.6 % | 8 of 12 |
| Wells only: independent solver | 2 of 23 | -7.3 % | -11.2 to -4.5 % | 8 of 12 |
| With the 0.5 mm layer: independent solver, **not blind** | 23 of 23 | +0.2 % | -4.6 to +2.3 % | 12 of 12, but 10 at the search end 0.4999 |

The engine is not at fault. Finite strain, the calibration and the figure readings do not explain the miss.

## 1. Reading of the paper

What the paper shows (figures viewed at full resolution):

- Fig. 1, p.780, the authors' model: silicone from r = 0 to 10 mm between z = 0 and -0.5 mm, and the well below it from -0.5 to -2.0 mm for the 1.5 mm depth. The mesh is refined at the metal edge, which lies 0.5 mm below the surface.
- Fig. 2, p.781: the wells are cut into the floor of a recess of depth t = 0.5 mm; H is measured from that floor. The glass slide rests on the raised margins, so the recess fills with silicone.
- Fig. 6 inset, p.782: the same layer between block and glass.
- Dip (p.781): lowest point after levelling on the surface *between the cavities*. That surface is silicone on metal, which itself sinks. It is not a metal rim.

| Item | Record and setup | Paper | Verdict |
|---|---|---|---|
| Silicone | in the well only | well plus 0.5 mm layer | **wrong** |
| Reference of the dip | metal rim, "levelled rim" | silicone surface between wells | **wrong** (follows from the first) |
| Diameter 3 mm, depths 0.5 to 1.5 mm | same | same, depth from the recess floor | correct |
| Walls and floor bonded, top free, block on rollers | same | same; outer side free | correct |
| Shrinkage | linear expansion times cooling, wall constrained | same; cure shrinkage about 0.1 %, neglected by the authors | correct |
| Room temperature | 25 degC assumed | not stated for the measurement | 20 degC changes the corrected result by less than 0.1 points in the mean |
| Dips from Fig. 5 | +-1.5 um | bar tops located again by pixel: same within about 2 um, the new readings slightly higher because they include outlines and error-bar caps | correct |

Two checks on the measured data that do not depend on the calibration:

**Ratio to the dip at 0.5 mm** (linear, expansion 280 ppm/K, cooling by 65 K). No Poisson ratio in the search range lets the wells-only model reach the measured ratios at 0.75 and 1.0 mm.

| Depth | Wells only, Poisson ratio 0.45 to 0.4999 | With layer, 0.45 to 0.4999 | Measured, lowest / mean / highest of 11 sets |
|---|---|---|---|
| 0.75 mm | 1.552 to 1.589 | 1.601 to 1.699 | 1.660 / 1.721 / 1.786 |
| 1.0 mm | 2.197 to 2.313 | 2.156 to 2.424 | 2.380 / 2.471 / 2.593 |
| 1.5 mm | 3.443 to 4.058 | 3.018 to 3.831 | 3.778 / 3.969 / 4.205 |

**Shape of the measured profile** (Fig. 2, Sylgard 184 at 120 degC, digitised). Width of the dip at a given part of its depth; simulated with Poisson ratio 0.4999 and 272 ppm/K. A pinned rim gives steep walls, which the profile does not have. At 50, 75 and 90 % of the dip the measured widths are nearer to the layer model at all four depths, and still a little narrower than it. Near the top (25 %) the two models differ too little to tell.

| Depth | Width at 50 % of the dip, mm: measured / wells only / with layer | At 75 %: measured / wells only / with layer |
|---|---|---|
| 0.5 mm | 2.41 / 2.85 / 2.61 | 1.94 / 2.68 / 2.19 |
| 0.75 mm | 2.32 / 2.77 / 2.44 | 1.76 / 2.51 / 1.92 |
| 1.0 mm | 2.19 / 2.67 / 2.34 | 1.59 / 2.30 / 1.75 |
| 1.5 mm | 2.11 / 2.48 / 2.25 | 1.51 / 1.90 / 1.62 |

## 2. Calibration

The paper does not calibrate on two depths. It weights all four depths by their scatter and takes the most probable pair of expansion and Poisson ratio (eqs. 8 and 9). The two-depth step is ours, so that two depths stay as predictions. It is a fair test, but it is sensitive:

| Change of the calibration dips, with layer | Within 5 % | Mean error |
|---|---|---|
| none | 23 | +0.2 % |
| 0.5 mm dip -1.5 / +1.5 um, all twelve cases together | 20 / 20 | -2.7 / +3.2 % |
| 0.5 mm dip -0.5 / +0.5 um | 22 / 23 | -0.8 / +1.1 % |
| 1.5 mm dip -1.5 / +1.5 um | 23 / 23 | -0.4 / +0.8 % |

With the wells-only model +1.5 um at 0.5 mm raises the 90 degC predictions by 3.3 to 4.3 % (`attempt-1/RESULT.md`), about half of the mean miss, and would have to be wrong in the same direction twelve times.

Fitting all four depths instead (equal relative weights, 47 dips) does not rescue the wells-only model: rms error 3.8 %, with the same pattern in every case (0.5 and 1.5 mm too high, 0.75 and 1.0 mm too low). With the layer the rms error is 1.9 %.

## 3. Engine

Independent solver: axisymmetric, quadratic displacement with separate linear pressure (no locking), silicone only, on rigid aluminium that contracts with 23.03 ppm/K. numpy and scipy, written for this check.

| Case | Engine | Independent | Difference |
|---|---|---|---|
| Wells only, Poisson ratio 0.4917059, 305.7204 ppm/K, 50 K: 0.5 / 0.75 / 1.0 / 1.5 mm | 24 / 37.925 / 54.883 / 94 um | 23.994 / 37.918 / 54.872 / 93.994 um | 0.03 % or less |
| Wells only, 0.4999, 273.0841 ppm/K, 95 K: 0.75 / 1.0 mm | 66.421 / 96.676 um | 66.397 / 96.651 um | 0.04 % or less |
| With layer, first set of inputs, scratch model: 0.5 / 0.75 / 1.0 / 1.5 mm | 24.726 / 41.608 / 58.648 / 90.163 um | 24.726 / 41.536 / 58.560 / 90.050 um | 0.2 % or less |
| Shallow bonded layer, exact answer, 0.4965 and 0.4999 | not repeated | -5.9445 / -5.9985 um against -5.9444 / -5.9984 um | 0.002 % |

No engine error found.

## 4. Finite strain

Same inputs, linear against finite strain (Poisson ratio 0.496, 280 ppm/K). The effect depends on the elastic law, and the paper does not name its strain measure or the way expansion enters.

| Geometry, cooling | Neo-Hookean: 0.5 / 0.75 / 1.0 / 1.5 mm | St Venant-Kirchhoff: 0.5 / 0.75 / 1.0 / 1.5 mm |
|---|---|---|
| Wells only, 35 K | -1.0 / -0.9 / -1.0 / -0.5 % | +2.5 / +3.3 / +4.9 / +6.5 % |
| Wells only, 110 K | -2.8 / -2.8 / -3.1 / -1.9 % | +8.8 / +12.4 / +18.7 / +25.3 % |
| With layer, 35 K | -0.7 / -0.5 / 0.0 / +0.9 % | +3.3 / +4.1 / +4.8 / +6.8 % |
| With layer, 110 K | -1.9 / -1.5 / -0.2 / +2.6 % | +12.1 / +15.1 / no convergence / +26.1 % |

Most of this is absorbed when the two depths are calibrated again:

| Calibrated again | Within 5 % | Mean error | Poisson ratios in 0.49 to 0.50 |
|---|---|---|---|
| Wells only, Neo-Hookean | 2 of 23 | -7.6 % | 7 of 12 |
| Wells only, St Venant-Kirchhoff | 7 of 23 | -5.8 % | 0 of 12 |
| With layer, Neo-Hookean, **not blind** | 23 of 23 | -0.4 % | 12 of 12, 7 at the search end |
| With layer, St Venant-Kirchhoff, 60 to 105 degC only (eight cases), **not blind** | 16 of 16 | +0.1 % | 8 of 8 (0.492 to 0.4999) |

The last row leaves out 120 and 135 degC: no solution converged at 1.5 mm in the three hot cases that ended, and the fourth was not finished.

Finite strain is therefore not the cause of the miss. It does matter for the *value* of the Poisson ratio. The law most used for rubber moves the Sylgard 184 values at 60 to 105 degC from 0.498 to 0.4999 (linear) to 0.495 to 0.497; St Venant-Kirchhoff gives 0.492 to 0.493.

## 5. What the authors' model has that ours has not

1. The 0.5 mm layer (Fig. 1). This is the cause.
2. Geometric nonlinearity (p.781). Secondary, see section 4.
3. All four depths in the fit, weighted by scatter. Secondary, see section 2.

Their fitted expansion and Poisson ratio come from their own finite element runs. They were not used here as input or reference.

## Corrected prediction, NOT BLIND

Layer 0.5 mm, everything else as frozen, dip taken from the far flat surface. Errors against the measured dips. "End" marks a Poisson ratio at the search limit 0.4999, where the two calibration dips are matched only by least squares.

| Silicone, cure | Linear: Poisson ratio | Expansion, ppm/K | 0.75 mm, um | 1.0 mm, um | Errors, % | Neo-Hookean: Poisson ratio | 0.75 mm, um | 1.0 mm, um | Errors, % |
|---|---|---|---|---|---|---|---|---|---|
| S182, 60 degC | 0.4999 end | 295.3 | 29.49 | 42.08 | -1.7, -2.1 | 0.4999 end | 29.31 | 42.04 | -2.3, -2.2 |
| S182, 75 degC | 0.4999 end | 289.5 | 41.22 | 58.81 | +0.5, -0.3 | 0.4998 | 40.86 | 58.70 | -0.3, -0.5 |
| S182, 90 degC | 0.4999 end | 280.2 | 51.74 | 73.81 | +1.4, +1.1 | 0.4999 end | 51.17 | 73.64 | +0.3, +0.9 |
| S182, 105 degC | 0.4999 end | 271.5 | 61.51 | 87.75 | -1.6, -1.4 | 0.4999 end | 60.79 | 87.62 | -2.7, -1.6 |
| S182, 120 degC | 0.4999 end | 273.5 | 73.63 | 105.04 | +2.3, +1.0 | 0.4999 end | 72.66 | 104.91 | +0.9, +0.9 |
| S182, 135 degC | 0.4999 end | 254.9 | 78.93 | 112.62 | -0.7, -4.6 | 0.4999 end | 77.67 | 112.23 | -2.3, -4.9 |
| S184, 60 degC | 0.4978 | 308.3 | 30.49 | 43.35 | +1.6, +0.8 | 0.4950 | 30.43 | 43.33 | +1.4, +0.8 |
| S184, 75 degC | 0.4995 | 298.1 | 42.45 | 60.52 | +2.3, +1.7 | 0.4957 | 42.33 | 60.46 | +2.0, +1.6 |
| S184, 90 degC | 0.4999 end | 290.5 | 53.81 | 76.77 | -0.4, +1.0 | 0.4970 | 53.46 | 76.63 | -1.0, +0.8 |
| S184, 105 degC | 0.4999 end | 289.0 | 65.85 | 93.95 | +1.3, +2.1 | 0.4964 | 65.33 | 93.74 | +0.5, +1.9 |
| S184, 120 degC | 0.4999 end | 271.3 | 72.98 | 104.12 | 0.0, -1.3 | 0.4999 end | 71.97 | 103.91 | -1.4, -1.5 |
| S184, 135 degC | 0.4999 end | 260.6 | 80.87 | 115.38 | +1.1, not graded | 0.4999 end | 79.56 | 114.99 | -0.5, not graded |

Robustness: taking the dip from the midpoint between wells (r = 2.5 mm; pitch about 5 mm read from Fig. 2), or closing the model there with a symmetry condition as a stand-in for neighbours, leaves 23 of 23 and a mean of +0.3 %. A layer of 0.05 / 0.1 / 0.25 / 0.4 / 0.6 / 0.75 mm gives 6 / 9 / 18 / 23 / 22 / 21 of 23, so the stated 0.5 mm is supported.

## Still open

- Many calibrated Poisson ratios sit at 0.4999: the measured 1.5 mm dips are still slightly larger than the linear layer model allows (by 5.6 % or less in the all-depth fit). Reading error, finite strain and the elastic law all act at this size and were not separated.
- The dips alone test little. A straight line between the two calibration dips is within 5 % for 23 of 23 (mean +1.0 %, rms 1.9 %; layer model rms 1.7 %). The depth ratios and the profile shape above are the stronger evidence for the geometry.

## What should change

1. Record `K4/mueller2019-pdms-cavity-shrinkage.yaml`: replace the line "spacer thickness beside the cavities" by "silicone layer over the wells and the metal between them, 0.5 mm, Fig. 1 p.780, Fig. 2 p.781"; state that depth H counts from the recess floor and that the block's metal top is at -0.5 mm; replace "below the levelled rim" by "below the silicone surface between the wells"; correct the sanity check, which says that the wall holds the edge. The audit entry in `K4/AUDIT.md` confirmed the well sizes without noticing the layer.
2. Blind copy and key: same corrections, and a note that the frozen run used the wrong geometry.
3. `sims/silicone-well-shrinkage.yaml`: add the layer, or say in its header that it is not the geometry of the paper.
4. `attempt-1/RESULT.md` says "cause open" and suggests finite strain. Point it to this file. The blind score stays.
5. A second attempt can only be labelled "not blind". Use the straight line as the simple formula, since it is the harder one to beat.
6. Record check for all papers: when the paper shows its model geometry, compare every region of that figure with the record. This record cites Fig. 2 and the Fig. 6 inset for dimensions, but not Fig. 1.

## Reproduce

Scratch files, not kept in the repo: `<scratch>/mueller-diag/fem.py` (solver), `t3.py`, `t4.py`, `t6.py` (calibration and prediction), `t5.py` (ratios, all-depth fit), `t8.py` (finite strain), `prof2.py` (profile), `layer.yaml` and `eng.ts` (engine with the layer).
