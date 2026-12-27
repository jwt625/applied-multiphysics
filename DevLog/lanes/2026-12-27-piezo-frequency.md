# Piezoelectric response over frequency, 2026-12-27

## Plan (11:45 PST)
Files: `packages/physics/src/coupled/piezo.ts` (assembly split off, eigen with lumped elements), new `coupled/piezo-driven.ts` (driven solve), new `coupled/terminals.ts` (lumped elements), `couplings/twoway.ts`, terminal settings in `registrations.ts`, refusal in `electrostatics/index.ts`, material loss in `prepare.ts`, test `mt-piezo-frequency.test.ts`, one model in `sims/`.

Equations, time factor exp(+i w t):
- [K_uu (1 + i eta) - w^2 M, K_uV; K_uV^T, -K_VV (1 - i tan_delta)] [u; V] = [F; -Q].
- Every terminal is one shared unknown. Per frequency one factorisation with all electrode voltages given: one volt on each terminal in turn gives the charge matrix C(w) of the body, so Y = i w C, plus one solve for forces and given potentials.
- Drive and lumped elements act on the terminal voltages only: a dense system of the size of the number of terminals. Series branch (R, L, C) between a voltage source and the terminal, parallel elements (R, L, C) from the terminal to ground.
- Eigen: a capacitor adds -C to the diagonal of the terminal; an inductor adds the charge q through it with V + q / C = w^2 L q. Symmetric, linear, mass matrix stays semidefinite. A resistor makes the problem quadratic in w: refused.
- The degree-of-freedom map (node, component) -> unknown already merges nodes (terminals), so matching faces can be tied later in the same map.

- [x] assembly split without a change of existing results
- [x] driven solve, terminal settings, losses
- [x] lumped elements, driven and eigen
- [x] tests against the one-dimensional plate
- [x] rebuilt block model, air box size, saved plots
- [x] package tests, pnpm check, daily regression

## Progress
### 12:01 PST: solver, tests, model
Checks (`packages/physics/test/mt-piezo-frequency.test.ts`, 9 tests, 1.3 s):
- Lossy admittance of a plate through resonance and antiresonance against the one-dimensional formula, 2D and 3D: within 1e-4 with 20 elements. Error near resonance falls with order 4: about 1e-2, 8e-4, 5e-5, 3e-6 for 5, 10, 20, 40 elements.
- No losses: real part of Y exactly 0, matrix symmetric within 1e-7; poles at 3 shorted and zeros at 3 open eigenfrequencies, sign change within +-1e-6 of each.
- Low frequency against the stationary charge and floating voltage: 1e-6.
- Capacitor in series and in parallel, eigen and driven, against the plate with the element: 2e-5. Inductor: avoided crossing for 5 values within 1e-4; its share of the kinetic energy passes from one mode to the other.
- R, L, C in series and parallel, driven: 1e-4. Force to charge against voltage to displacement (reciprocity): 1e-8.
- Two-terminal block in 3D with elements: at the eigenfrequency, Im Y of the driven solution equals that of the element with opposite sign, to about 1e-10.

Existing models (shorted and open ceramic cube, 2D plate resonator): fields and numbers identical bit for bit to the main folder.

Model `sims/ln-block-two-strips.yaml`, 3D:
- Air box, half width a, elements 200 nm in the solids:

| a (um) | C (fF) | shorted (GHz) | open (GHz) |
|---|---|---|---|
| 0.8 | 0.34970 | 2.15295 | 2.41634 |
| 1.0 | 0.35222 | 2.15385 | 2.41485 |
| 1.5 | 0.35449 | 2.15376 | 2.41230 |
| 2.0 | 0.35517 | 2.15375 | 2.41157 |
| 3.0 | 0.35554 | 2.15374 | 2.41118 |

  1.5 um is used: C 0.3 % and the open mode 0.05 % from the 3 um box.
- Elements 250, 200, 170, 100 nm: shorted 2.1555, 2.1538, 2.1517, 2.1509 GHz; open 2.4145, 2.4123, 2.4100, 2.4088 GHz. 250 nm is used (24.6k unknowns): the 100 nm mesh has 85k unknowns and takes up to 4 GB and 56 s per frequency with losses.
- The study with an open signal strip is also the block with both strips unconnected: the whole body is neutral, so the grounded strip carries no net charge either.
- Crystal directions checked: crystal y along model +z, c axis along model -y.
- Results: largest |Y| 106 uS at 2.155 GHz, smallest 0.195 uS at 2.415 GHz; with the capacitor 2.3160 GHz; with the inductor 1.9304 and 2.8702 GHz. The loss factor 0.01 is an example value, not a measured one.

### 12:03 PST: checks
- `pnpm check` exit 0. Daily regression: 11 of 11 the same.
- Web tests: missing example type, reference text, README count and list of integer records added.

### 12:14 PST: tests and interface
- Physics tests 428 of 428, web 276, eval 151, agent 79, spec 66, post 37: all pass.
- Workbench: the driven study solves in 54 s in the browser; both admittance plots and the displacement at resonance (largest 2830 pm at 1 V with loss factor 0.01) are drawn; preview images made.

## Refused, with a sentence
- Resistor in an eigenfrequency study; lumped elements or a current source in a stationary study; frequency 0.
- Series element without a voltage source; more than one of V, Q, I on a terminal; Q, I or an element in 2D without the out-of-plane length.
- Thermal and moisture strain in a frequency study; axisymmetric and plane stress; terminal settings in electrostatics alone; directional tan_delta.
- Not offered: elements between two terminals, circuit nodes, mutual inductance. Eigenfrequencies are those without losses.

## Limits of the program met here
- Numbers and global expressions are real: each terminal value comes as `_re`, `_im`, `_abs`, `_phase`. dB needs an expression with a 1 S parameter; a log axis is a view switch and cannot be saved in the model.
- The frequency study takes an explicit list: no range, no refinement at a peak.
- Shorted and open connection need one electrostatics physics and one coupling each; two studies cannot be drawn in one plot. No sweep of an element value that follows a mode.
- No fF unit. Air around the block is written as 7 boxes; no sphere.
- All fields of all frequencies are kept. The completeness check of eigenfrequencies does not run at this size.
- A 3D plot takes its frequency from an index only: a frequency given by value (`steps: {values, unit}`) passes the check of the model, but the view silently draws the first frequency. To be repaired in the interface; the model uses the index.
- The automatic scale of the deformation follows the whole model with its air, so the small block looks strongly bent.
