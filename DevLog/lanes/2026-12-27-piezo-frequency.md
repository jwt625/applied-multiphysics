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

### 13:04 PST: corrections after the audit
- Displacement in the 3D view: a driven solid has a complex displacement; the view took its real part, which is almost zero at resonance. It now takes Re(u e^(j phase)) at the phase of the largest motion, unless the plot shows the real or imaginary part. Eigenmodes and static models have no imaginary part and are unchanged. Test `driven-motion.test.ts`.
- `steps` of a plot: one function (`plotSteps`) for lines, cuts and 3D, with every form of contract C8. Lines draw one curve per step, maps draw the first and say so ("2.1 GHz, 1 of 5 steps"); a value outside the solution is an error. `plot-check` finds lines with missing steps. Of the shipped plots only the depth curve of `aln-stack-overtones` changes: it drew the last mode instead of the named one.
- Loss factor: one note in every solid study that is solved without losses (elastic alone, piezoelectric eigen and stationary). Before: nothing.
- Readiness of the piezoelectric coupling judges the study that is asked for, and names tan_delta by direction, thermal and moisture strain, elements that a study type cannot use, and a missing potential reference. A tan_delta by direction that comes from the material library, not from the model, is refused in the run only.
- Ground: two voltage terminals without a ground solve; without any voltage, ground or element to ground the reason is given.
- Mesh: two cells through the strips. First 14 modes, shorted, against the finest mesh (98352 unknowns, cells in the plane down to 80 nm):

| mesh | unknowns | first 14 modes | coupled mode (GHz) |
|---|---|---|---|
| 250 nm, one cell through the strips | 24588 | 0.3 to 2.0 % high | 2.1555 |
| 250 nm, two cells (used) | 32268 | 0.2 to 1.7 % high | 2.1545 |
| 170 nm, two cells | 69008 | up to 0.3 % high | 2.1507 |
| finest, two cells | 98352 | reference | 2.1498 |

  Most of the error comes from the cells in the plane, not from the thickness of the strips. The 170 nm mesh takes 28 s and 3.3 GB per lossy frequency: too heavy for the browser.
- Results with this mesh, replacing those of 12:01: shorted 2.1545, open 2.4138, with the capacitor 2.3150, with the inductor 1.9308 and 2.8652 GHz; largest |Y| 105.7 uS at 2.155 GHz, smallest 0.195 uS at 2.415 GHz; largest displacement 2798 pm at 1 V.
- Browser: driven study 80 s for 16 frequencies, 1.98 GB resident at most in the page process; shorted study 4 s.

### 13:15 PST: checks after the corrections
- `pnpm check` exit 0. Tests: physics 447, web 282, eval 152, agent 79, spec 66, post 37, all pass. Daily regression: 11 of 11 the same.
- Preview images made again from the saved model; the result image shows the coupled mode.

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
- The Animate button does not move the shape of a driven 3D solution.
- The preview image of the geometry shows the air box only: neither the model nor the preview script can hide a domain.
- The automatic scale of the deformation follows the whole model with its air, so the small block looks strongly bent.
