# Steel spherical resonator and its argon resonances (Moldover, J. Res. NBS 93, 85, 1988)

Run 2026-12-26 with the repo engine, axisymmetric. **Shell: 2 of 3 measured values pass; the outside-pressure value misses (-8.2 %, limit 7 %).** The plain-sphere formula also passes 2 of 3, but a different pair: it passes both pressure values and misses the vibration mode. **Argon: all 7 values pass, and so does the exact formula**, so argon is an accuracy test only.

| Target | Measured | Simulated | Error, % | Limit, % | Verdict | Exact plain sphere (error, %) |
|---|---|---|---|---|---|---|
| Volume change, inside pressure, 1e-11/Pa | 3.03 +/- 0.03 | 2.918 | -3.71 | 4 | pass | 3.017 (-0.42) pass |
| Volume change, outside pressure, 1e-11/Pa | -3.85 +/- 0.13 | -3.536 | -8.16 | 7 | **miss** | -3.636 (-5.57) pass |
| Strongest shell mode, kHz | 13.22 | 13.030 | -1.44 | 2.5 | pass (frequency only) | 13.613 (+2.97) miss |
| Argon mode 2, Hz | 2476.0952 | 2476.5493 | +0.0183 | 0.05 | pass | same |
| Argon mode 3, Hz | 4257.1896 | 4257.7841 | +0.0140 | 0.05 | pass | same |
| Argon mode 4, Hz | 6009.1145 | 6009.8234 | +0.0118 | 0.05 | pass | same |
| Argon mode 5, Hz | 7751.7880 | 7752.6060 | +0.0106 | 0.05 | pass | same |
| Argon mode 6, Hz | 9490.3337 | 9491.2519 | +0.0097 | 0.05 | pass | same |
| Argon ratio, mode 3 / mode 2 | 1.71932 | 1.719241 | -0.0046 | 0.02 | pass | same |
| Argon ratio, mode 6 / mode 2 | 3.83278 | 3.832450 | -0.0086 | 0.02 | pass | same |

Half widths are not graded: the engine has no wall heat exchange or bulk absorption. The key's shell-mode tolerance also asks for more than one coupled mode in the band (13.1 to 13.3 kHz measured). That part is **not met**: this model has one mode there; its neighbours are at 11.88 and 15.50 kHz.

**What the results say.** The belt makes the shell stiffer by about 3 %, which moves both pressure values away from the measurement. For any shape of one isotropic steel, the inside and outside values must add up to -3(1-2 nu)/E = -0.618e-11/Pa; the measured ones add up to -0.82 +/- 0.13. So no change of belt, boss or fillet can match both. The argon frequencies are not an independent prediction: the sound speed was derived from them in the paper. Only the ratios are independent. The errors, positive and falling with mode number, have the size the blind file gives for the omitted wall effects (up to about 0.02 %).

**Model.** Upper half section, equator on a roller (u_z = 0). Volume-changing modes are symmetric about the equator when both bosses are equal. The full section was also solved without the roller: the antisymmetric modes (6.80, 11.88, 15.50, 19.82 kHz) change the volume by less than 0.3 % of the chosen mode. Mode rule: largest volume change at equal modal mass, below 20 kHz; equal largest displacement gives the same mode. Half-section modes: 5.342, 9.044, **13.030**, 15.534 kHz with relative volume change 0.03, 0.09, 1, 0.41. Only modes without variation around the axis were solved.

**Drawing choices.** Belt: square-cornered cylinder, outer radius 107.96 mm, flat ends at +/-46 mm. Bosses: solid 50.8 mm cylinders on both poles, flat ends at 160 mm. The file gives no fillets: sharp corners in the baseline, 3 and 6 mm fillets as a variation.

**Known-answer tests.** Plain thick sphere against the exact solution: pressure values and breathing mode agree to all printed digits (3.017373e-11, -3.635648e-11, 13.61297 kHz). Inside plus outside equals the exact sum to 1e-12 for every shape. Gas sphere against the Bessel roots: below 0.8 parts per million on the finest mesh for all five modes.

**Convergence.** Quadratic elements with curved edges, four nested meshes. Shell, last change: 0.003 % (pressure), 0.005 % (mode), slowed by the sharp corners. Argon mode 6 error: 2600, 183, 11.9, 0.76 parts per million (fourth order); extrapolated values are within 0.012 parts per million of exact.

**Input sensitivity** (one change at a time, %)

| Change | Inside | Outside | Mode |
|---|---|---|---|
| modulus -2 / +2 % | +2.04 / -1.96 | +2.04 / -1.96 | -1.01 / +1.00 |
| both heights -1.3 mm | +0.22 | +0.18 | +0.25 |
| belt half height -0.3 / +0.3 mm | +0.05 / -0.05 | +0.04 / -0.04 | +0.05 / -0.05 |
| boss end -0.3 / +0.3 mm | 0.00 / 0.00 | 0.00 / 0.00 | +0.01 / -0.01 |
| boss diameter -0.3 / +0.3 mm | 0.00 / 0.00 | 0.00 / 0.00 | +0.01 / -0.01 |
| fillets 3 / 6 mm | -0.07 / -0.19 | -0.06 / -0.16 | +0.10 / +0.19 |
| no belt | +3.17 | +2.61 | +1.92 |
| no bosses | +0.26 | +0.21 | +2.80 |

The verdicts are close to their limits. A 2 % lower modulus would pass the outside value (about -6.3 %); a 2 % higher one would miss the inside value (about -5.6 %).

**Assumed.** Isotropic 316L at 197 GPa, 0.297, 7960 kg/m^3 for both the 273 K and the 22.5 C targets; bonded joint; no ports, valve or blocks. Mode 2 is the first non-zero radial mode (constant pressure counts as mode 1).

**Blindness.** The keys were opened only after both parts were saved. From memory of the paper I held a vague shell mode near 13.6 kHz and a first argon mode near 2.5 kHz; this is noted in `cases.yaml` and no input was set from it.

**Changes after the first run, both before the keys were opened.** (1) The first run labelled argon modes 2 and 3 wrongly: the picker took the zero-frequency mode and mode 2. The pick rule was fixed; the search frequency is the Bessel value, the solved frequency is not. (2) The fillet variations stopped on an invalid boundary name. The shell results are identical in both runs. Kept: `first-result-attempt1.json`, `frozen-attempt1.txt`, both logs. `compare.ts` was written after the keys were opened and solves nothing.

**Record problems.** The blind files do not state the temperature of the modulus, whether the bosses are solid, any fillet, or how radial modes are numbered. The second half of the shell-mode tolerance (several coupled modes) appears only in the key. The simulation and the formula each miss one shell target: the vibration mode favours the simulation, the outside pressure favours the formula.

**Engine problems.** No built-in cavity-volume integral of the displacement, mode picker, or fillet feature; `run.ts` does all three. Acoustics gives frequencies only (no losses).

**Repeat:** `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/moldover1988/run.ts` (51 s, 1.05 GB peak for the whole process), then `compare.ts`.
