# Guo 1990, PZT-5A rod and disc resonances: blind result (2026-12-26)

**Pass: 5 of 5 rod modes, 11 of 11 disc radial modes, and the thickness mode** (limit 4 % each). The paper's mode numbers equal the numbers from the rule fixed before the run; nothing was shifted.

| Disc mode | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | thickness |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Measured, kHz | 50.2 | 129.9 | 204.8 | 276.7 | 344.6 | 407.4 | 463.7 | 512.8 | 555.5 | 592.8 | 623.2 | 951.1 |
| Simulated, kHz | 49.56 | 128.07 | 201.62 | 272.05 | 338.51 | 399.86 | 455.15 | 504.01 | 547.04 | 585.24 | 616.87 | 957.96 |
| Error, % | -1.3 | -1.4 | -1.6 | -1.7 | -1.8 | -1.9 | -1.8 | -1.7 | -1.5 | -1.3 | -1.0 | +0.7 |
| Coupling keff | 0.608 | 0.261 | 0.168 | 0.126 | 0.102 | 0.087 | 0.076 | 0.068 | 0.061 | 0.068 | 0.089 | 0.374 |
| Formula error, % | -1.2 | -0.8 | -0.0 | +1.2 | +3.1 | **+5.7** | **+9.0** | **+13.2** | **+18.0** | **+23.2** | **+29.3** | +0.2 |

| Rod mode | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Measured, kHz | 134.0 | not seen | 405.0 | 478.6 | 547.1 | 590.4 | none listed |
| Simulated, kHz | 133.45 | 387.63 | 404.24 | 476.57 | 543.69 | 594.11 | 627.67 |
| Error, % | -0.4 | | -0.2 | -0.4 | -0.6 | +0.6 | |
| Coupling keff | 0.695 | 0.100 | 0.180 | 0.069 | 0.152 | 0.097 | 0.010 |

**Formulas.** Thin-disc radial formula: passes modes 1 to 5, fails 6 to 11 (bold). Infinite-plate thickness formula: passes, so the thickness value is an input test. Bar formula for the rod: 136.7 kHz passes mode 1 (+2.0 %); as overtone numbers it fails the rest (+33 % and more). The strong evidence is disc modes 6 to 11 and rod modes 3 to 6.

**The numbering of the rod, openly.** My rule lists mode 2 as excited; the paper predicts a mode 2 at 353.5 kHz and did not see it. If the five measured values are instead matched to my first five excited modes without a gap, only mode 1 passes (-4.3, -15.5, -12.9, -7.9 % for the others). The gap is the paper's own. It is supported by the modal constants (Qm^2, F/s2), read in the thesis after the key: measured 9.23, 3.21, 0.76, 3.31, 1.42 for modes 1, 3, 4, 5, 6; simulated 9.39, 3.11, 0.61, 3.96, 1.90. Not explained by my model: mode 2 (0.86) should be as visible as mode 4. The thesis says shunt capacitance smeared out weak modes (p.118).

**Rule (before the run).** Axisymmetric: more than half of |u|^2 survives the angular average. Excited: kappa = Qm^2 / (w^2 C_clamped) at least 8.9e-5 (keff 0.0094), the smallest value for which one resonance with the handbook quality factor 75 gives a minimum of impedance. Excited modes are numbered by frequency. The first 12 disc modes and rod modes 1 to 6 keep their numbers for a threshold 10 times lower or higher; rod mode 7 disappears at 10 times higher. All axisymmetric modes, also those below the threshold and the mid-plane-antisymmetric ones with zero coupling: `modes-rod.csv`, `modes-disc.csv`.

**Constants.** Stiffness at constant field, clamped permittivity, poling z: the form the engine takes. Consistent: derived free permittivity 1704 / 1726 against 1700 / 1730 listed; stiffened thickness speed 4325 m/s against 4350. Derived kp 0.603, kt 0.484, k33 0.702. C66 taken as (C11 - C12)/2 = 22.8 GPa (listed 22.6); it does not enter axisymmetric modes.

**Known answers.** Thin disc (0.05 mm, same radius and in-plane mesh), 11 radial modes against the exact plane-stress solution: frequency within 4.8e-5; kappa within 4e-4 for modes 1 to 10, 6 % for mode 11 (split with a neighbouring non-axisymmetric mode). Clamped plate, short circuit, three thickness modes: within 4.6e-5.

**Model.** `solvePiezo` called directly (no spec file), quarter in angle, half in height, curved tet10. Every search window passed the solver's inertia count: no mode missed.

**Convergence.** Disc mode 11: 618.2, 616.9, 615.6 kHz (radial x half-height elements 32 x 2, 48 x 2, 72 x 3); last change 0.2 %. Thickness mode 958.1, 958.0, 956.7. Angular elements 4, 6, 10: mode 11 within 0.003 %. Rod mode 6: 601.0, 594.1, 593.4. Rod in full height: within 0.01 %. All grades are the same on the finest meshes. Above 640 kHz the coarse angular mesh mixes axisymmetric with other modes, so the list of weak disc modes there depends on the mesh.

**Sensitivity**, change in % for -5 / +5 % of one constant (assumed batch spread; disc on the 32 x 6 x 2 mesh)

| | C11 | C13 | C33 | density | all others |
|---|---|---|---|---|---|
| Rod mode 1 | -1.8 / +1.6 | +5.1 / -5.6 | -5.1 / +4.8 | +2.6 / -2.4 | up to 1.1 (C12) |
| Rod mode 3 | -1.8 / +1.7 | +2.1 / -2.2 | -1.1 / +1.1 | +2.6 / -2.4 | up to 0.7 |
| Disc mode 6 | -4.3 / +4.1 | +4.1 / -4.3 | -2.6 / +2.4 | +2.6 / -2.4 | below 0.1 |
| Thickness mode | see note | +0.1 / +0.2 | -2.4 / +2.3 | +2.6 / -2.4 | up to 0.2, C44 +1.8 (note) |

Note: for some changes the rule picks a neighbour of the thickness mode, or a disc mode drops out of the numbering because it is mixed; those entries are not true shifts. A 5 % error in C13 or C33 alone can exceed the 4 % limit, so the pass also says that the handbook set suits these samples.

**Assumed:** handbook constants for this batch, no electrode mass, no damping, no holder, room temperature.

**Record problems.** (1) Rod: the thesis's own prediction for modes 2 to 6 (353.5, 389.3, 486.7, 535.2, 583.9 kHz, 8 x 4 elements) differs from mine by up to 10 %, while its mode 1 and modal constant (133.4; 9.393) and its first ten disc modes agree within 0.7 %. The cause is unknown; my values hold on three meshes and are nearer to the measurement in all four measured modes. (2) The rod record should carry the measured modal constants and the shunt capacitance: they settle the mode numbers. (3) The disc thickness mode and modes 1 to 5 do not test the solver, the formulas pass them.

**Engine problems** (none blocking). No axisymmetric piezoelectric mode; the roller works only on coordinate planes, so a thin wedge is impossible; no modal charge or coupling output (computed in `run.ts`); no driven piezoelectric response; solver memory is not limited or predicted.

**Blindness.** Setup, rule and script were hashed before the rod and disc runs (`frozen.json`; the hashed script is `run.frozen.ts`); the first valid result is `first-result.json`; it is the graded one. Afterwards only the convergence and sensitivity loops of `run.ts` were changed (one process per row). I recalled no measured value. The allowed constants table shows a measured thickness wave speed of this disc (4303 m/s); not used. Two checks came after the key: the modal constants and the summed impedance in `compare.py`.

**Memory limit broken once:** the rod mesh 10 x 10 x 20 peaked at 3497 MiB against the 2 GB limit. I noticed it only afterwards, stopped the process and added a guard (`guard.py`, stops at 1716 MiB); no later run passed 1450 MiB. That row is kept; grades do not depend on it. Repeating the convergence stage through the guard will skip it.

Repeat from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/guo1990/run.ts <stage>` for constants, exact (30 s), base (about 4 min), sens-rod (105 s, one row per call); `uv run --no-project python DevLog/research/paper-pool/runs/guo1990/guard.py <stage>` for convergence (about 14 min) and sens-disc (about 21 min); then `compare.py`. Existing rows are kept, so move the result files first for a full repeat.
