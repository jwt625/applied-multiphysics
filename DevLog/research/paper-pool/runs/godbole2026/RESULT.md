# Glass core with one-sided build-up layers, warpage (Godbole, ECTC 2026)

Blind prediction, 2026-12-26, repo engine, linear elastic 3D. **All 4 gated layer counts pass, but layer 1 (+33 %) and layer 2 (+30 %) only just fit the 35 % limit.** That limit is wide, so this is weak evidence.

**This is an input test, not a solver test.** The multilayer plate formula gives the same answers within 0.02 %, and the same verdicts. The simulation adds only a check that edges and corners do not change the height range at these mesh sizes.

| Dielectric layers | Measured, um | Simulated, um | Plate formula, um | Error, % | Limit, % | Verdict |
|---|---|---|---|---|---|---|
| 1 | 88.0 | 117.0 | 117.0 | +33.0 | 35 | pass |
| 2 | 238.0 | 308.9 | 308.9 | +29.8 | 35 | pass |
| 3 | 566.4 | 488.6 | 488.6 | -13.7 | none | not gated (trapped air bubbles) |
| 4 | 638.0 | 656.6 | 656.6 | +2.9 | 35 | pass |
| 5 | 773.6 | 813.3 | 813.4 | +5.1 | 35 | pass |

**Model.** Quarter of the square plate in 3D, height range from centre to corner on the glass bottom. A free plate curves in both directions; plane strain, or generalised plane strain with only a uniform out-of-plane strain, blocks one and raises the curvature about 1.22 times. For a spherical cap the panel range is curvature x L^2 / 4, twice the centre-to-edge value. Each temperature step (180 C, 66.5 C, 180 C, ..., 25 C) is run on the layers present and the steps are summed. For linear elasticity this equals adding stress-free layers in sequence.

**Convergence.** In-plane cells of 20, 10 and 5 mm: the last halving changes the range by at most 0.013 %. Doubling the cells through every layer (10 mm mesh) changes it by under 0.005 %. The frozen list also had 2.5 mm. That level was stopped after about 11 minutes because the process reached 8.5 GB; it was replaced by the 20 mm level and the thickness check. Only one element type (tet10) was run. Edge zones, about one plate thickness wide, are not resolved.

**Input changes** (10 mm mesh, one at a time; error in % at layers 1 / 2 / 3 / 4 / 5)

| Change | Error | Gated verdicts that change |
|---|---|---|
| dielectric 12 um | +6.3 / +10.6 / -25.5 / -10.6 / -8.3 | none |
| dielectric 9 um | -20.3 / -8.6 / -37.3 / -24.1 / -21.8 | none |
| copper 5 um | +33.0 / +21.1 / -20.2 / -4.7 / -2.2 | none |
| dielectric 9 um and copper 5 um | -20.3 / -17.6 / -44.1 / -32.4 / -30.1 | none |
| copper coverage 0.6 | +33.0 / +17.9 / -22.5 / -7.3 / -4.6 | none |
| dielectric stress-free 150 C | -20.4 / -8.9 / -37.6 / -24.8 / -22.8 | none |
| copper stress 172 MPa (yield) at 25 C | +33.0 / +57.2 / +8.4 / +31.3 / +35.1 | layers 2 and 5 miss |
| room 20 C | +36.1 / +36.2 / -9.0 / +8.8 / +11.2 | layers 1 and 2 miss |

Copper 6 um, coverage 0.8, stress-free 165 C and room 27 C change no verdict (`comparison.csv`). Dielectric thickness, dielectric stress-free temperature and copper stress matter most.

**Known biases, stated before the run.** Elastic copper holds 96 MPa where yielded copper could reach about 172 MPa: too little warpage from layer 2 on. Small-deflection theory gives too much: about 0.1 % at layer 1 and 2.6 % at layer 5 (closed form). No dielectric relaxation and full copper sheets: too much. The good agreement at layers 4 and 5 can therefore come from cancelling errors; correcting copper alone makes layer 5 miss.

**What the data say.** Layer 1 has no copper, so its +33 % comes from the dielectric, the glass or the measurement. A thinner dielectric or a lower stress-free temperature would each explain it; this run cannot tell which. The measured steps (88, 150, 328, 72, 136 um) are uneven, while the model's fall smoothly after layer 2, and none of the input changes tested fits all five.

**Authors' own model.** Not run in the engine. The plane-strain plate formula taken over the half diagonal is 2.4 to 4.5 % below their 15 um / 7 um values. This comparison was added after the key was opened.

**Assumed.** 15 um dielectric, 7 um copper, full sheets, flat bare glass, 25 C, constant moduli, dielectric expansion 20 ppm/K below 150 C and 49 ppm/K above. Left out: copper yield, dielectric relaxation and cure shrinkage, gravity and support, seed layer. Copper coverage scales the copper modulus only.

**Record problems**
1. The 35 % limit is as wide as one large input error; the record says so itself. The plate formula alone passes.
2. The paper's thickness range moves layer 1 from +33 to -20 %; measured thicknesses would make this a real test.
3. Not listed as missing: panel support and orientation during the height measurement, and glass density for a gravity estimate.
4. The record's plane-strain basis (half diagonal) is only in the key file, so the authors' model could not be predicted blind.

**Engine problems.** No layer activation, copper plasticity or large deflection. Memory is not bounded by the Node heap flag: the final run peaked at 3.7 GB resident (2.3 GB footprint), **over the 2 GB limit set for this run**; which solve caused it was not measured. Thin layers give flat-tetrahedron warnings (0.09 degrees), harmless here.

**Blindness and changes.** Setup and assumptions were hashed before the first run and are unchanged (`frozen.txt`). No measured value was seen before the key was opened. After the first result, `run.ts` changed only in mesh levels and in using 10 mm for the input changes; the 5 mm values are the same as in `first-result.json`. `compare.ts` was written after the key was opened.

**Repeat:** `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/godbole2026/run.ts full` (342 s; overwrites `results.json` and `results.csv`), then `compare.ts` in the same folder. The first run took 141 s.
