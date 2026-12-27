# Free steel bars: bending, lengthwise and twisting resonances (blind test, 2026-12-26)

Measured: Spinner, Reichard, Tefft, J. Res. NBS 64A, 147 (1960); Tefft, Spinner, J. Res. NBS 65A, 167 (1961).
Engine: elastic eigenfrequency study of this repo (3D and axisymmetric, second-order elements). No value was fitted.

| Part | Graded | Pass | Limit | Largest error | RMS error |
|---|---|---|---|---|---|
| First bending, round bars | 8 | 8 | 0.5 % | -0.132 % (I-1) | 0.062 % |
| First bending, square and rectangular bars, both directions | 9 | 9 | 0.5 % | +0.173 % (II-3a flatwise) | 0.108 % |
| Lengthwise, II-1r: f1 to f3, f2/f1, f3/f1 | 5 | 5 | 0.15 % | +0.045 % (f3/f1) | 0.027 % |
| Twisting, square bars | 21 | 21 | 0.1 % | +0.092 % (A12 f7) | 0.030 % |

Reported only: I-20 f1 to f5 within +0.044 %; I-1 f1 +0.090 %. All values: `comparison.csv`. Limits are those of the key files.

## Against textbook formulas (same inputs, same limits)
- Bending: Euler-Bernoulli fails all 17 (1.9 to 49 % high). Timoshenko with the Cowper shear factor passes all 17 (largest -0.485 %, I-1), so bending has no case where only the simulation passes. RMS for round bars: Timoshenko 0.28 %, simulation 0.06 %. For square and rectangular bars both are near 0.11 %, and Timoshenko is closer on I-12b, I-12c and II-3a.
- Lengthwise II-1r: the plain bar formula fails all 5; with the first-order Rayleigh correction f3 (+0.480 %) and f3/f1 (+0.485 %) still fail.
- Twisting: the Saint-Venant formula fails 10 of 21: A f6; A1 f4; A12 f3 to f7; A2 f2, f3; A11 f1 (0.10 to 0.95 % high). The simulation passes these.

## Setup
- One eighth of each bar with symmetry planes; free outer surface. The symmetry class separates bending in each direction, twisting and lengthwise motion; rigid motions come out at 0 Hz and are skipped. Overtones are numbered by sign changes along the bar.
- Poisson ratio 0.285. Bending and lengthwise: E of each steel held (208.4 and 211.3 GPa), G follows (81.09 and 82.22 GPa; the paper gives 82.09 and 82.21). Twisting: G/rho = 104.117e9 (cm/s)^2 held, E follows.
- Density: given for I-1, I-20, II-1r and the twisting bars; middle of the stated range for the others. Using the paper's density per bar changes no error by more than 0.023 %.

## Accuracy
- Known answers, at the working mesh: twisting of a round bar, first three odd overtones, 0.0007, 0.005 and 0.014 %; Lame mode of a cube 0.0007 % (8 cells per half edge); three modes of a free sphere below 0.0014 % (0.0001 % on the finer mesh); first lengthwise mode in 3D against axisymmetric 0.000006 %.
- Three or more meshes per case. Estimated mesh error left: bending below 0.008 %, lengthwise below 0.0001 %, twisting below 0.035 % for graded values (worst A12 f7).
- The last mesh step is above the 0.02 % target set beforehand for I-4 (0.023 %) and for eight graded twisting overtones (A f5, f6; A1 f4; A12 f3 to f7; up to 0.095 %). Finer meshes for the long bars exceed the 2 GB limit. Mesh-extrapolated twisting values also pass all 20 for which they exist (not A11).
- Mode count check (inertia) passed on the coarser meshes; the solver skips it on the finest ones.

## What the result depends on
- Frequency scales as the square root of E (or G/rho); 0.1 % in E is 0.05 %.
- Poisson ratio 0.269 to 0.292 with E held: bending shifts by +0.11 to -0.05 % at most; II-1r f3 by +0.25 to -0.11 %. With G held: twisting shifts by 0.03 % at most.

## Correction before the keys were opened
The first run (`first-result.json`, kept) reported 108199 Hz as f1 of the cube A11. That is a higher mode: the real first twisting mode (41967 Hz) is one of a degenerate pair and my mode rule rejected it. The rule in `run.ts` was changed and only A11 was run again (`results.json`, `frozen-correction.txt`). Without the correction A11 would be a miss. Nothing changed after the keys were opened.

## Not explained or not checked
- Square and flat bars I-12b, I-12c, II-3a come out 0.12 to 0.17 % high. Edge rounding, dimensions, texture or a bar-to-bar change of E could do this; none was tested.
- No air, support or damping effect, no anisotropy, no temperature dependence, no independent second solver. The papers were not opened; the key values were not checked against them.

## Repeat
`nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/steel-bars/run.ts`, then `compare.ts`. 210 s, at most 1.4 GB per case.
