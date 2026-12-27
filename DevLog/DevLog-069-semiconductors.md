# DevLog-069: semiconductors, drift-diffusion in the browser engine (chunk 4, lane 1)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Base | 5b59c0b |
| Owns | `packages/physics/src/semi/**`, `packages/physics/test/semi*.test.ts`, `validation/semi/**`, `sims/pn-junction.yaml`, `sims/devsim-diode-1d.yaml`, `sims/silicon-diode.yaml`, `apps/web/src/lib/library/catalog-semi.ts`, this file |
| Source | sibling repo eo-modulator-atlas, `engine/src/semi/{device,solver,linear,models,config}.mjs` at 5ce99b3 (GPL-3.0-or-later, same owner; read only). Its audits D1-D11 and R1-R11 were read and their fixes are kept |
| Status | all three stages work; state per stage in s.6 |

## 1. Plan (2026-12-26 23:32 PST, before code and before any run)

Three stages, each handed over as a patch: equilibrium; currents; capacitance and example.

### Equations
- Poisson: div(eps0 eps_r grad psi) = -q (p - n + N_D - N_A) in the semiconductor, 0 in insulators; zero normal D elsewhere.
- n = n_i exp((psi - phi_n)/V_t), p = n_i exp((phi_p - psi)/V_t), V_t = kB T / q. Boltzmann statistics, full ionisation, one semiconductor material per physics.
- Steady continuity: div J_n = q U, div J_p = -q U. J_n = -q mu_n n grad phi_n, J_p = -q mu_p p grad phi_p.
- Box method on P1 triangles, Scharfetter-Gummel (IEEE TED 16, 64 (1969)): outflow of electrons from node i to j is g B(D) n_j [exp(phi_n,j - phi_n,i) - 1], of holes -g B(D) p_i [exp(phi_p,j - phi_p,i) - 1], with D = psi_j - psi_i, B(x) = x / (exp(x) - 1), g = mu (sum of cot / 2). These are the standard forms B(-D) n_i - B(D) n_j and B(D) p_i - B(-D) p_j, written so that they do not lose digits when the quasi-Fermi level is almost flat (0.1 V on a diode: the current is 14 orders below its drift and diffusion parts).
- SRH: U = n_i^2 [exp(phi_p - phi_n) - 1] / (tau_p (n + n1) + tau_n (p + p1)), same reason.
- Ohmic contact: charge neutral, n p = n_i^2, psi = V + V_t asinh(N / 2 n_i). Gate: psi = V - shift, no carriers.
- Current of contact k: I_k = sum over edges of (w_i - w_j) q (F_p - F_n), w = 1 on contact k and 0 on the other contacts, w from a conduction problem with weight n + p. For a solved state any w gives the same number; this one is flat where the drift and diffusion parts are large and cancel. Positive into the device.
- Second, separate evaluation of the current: residuals of the minority carrier at the contacts plus total recombination (the way of the source code). Difference reported; above 1e-3 a note.
- Capacitance: exact derivative of the terminal charge from one linear solve per terminal, no finite step. Charge of a contact: displacement charge plus the carriers that can enter only there. Defined for at most one n contact and one p contact, plus gates; otherwise not reported.
- Axisymmetric: every integral weighted by 2 pi r.

### Interface
Settings as agreed in step 0, plus what they could not express: `mobility` gains `mu_n`, `mu_p` (kind constant) and `donor` (the library asks for phosphorus or arsenic); `recombination` gains `Et` (trap level; absent = middle, i.e. at the intrinsic level) and keeps only the kind that is solved (srh). Every domain named in `doping` is semiconductor (N = 0 for undoped), the other domains of the physics are insulators. The temperature is the `T` of the material, or the run temperature; none given stops the run.

### Tests and tolerances (set before the first run)
| Test | Reference | Limit |
|---|---|---|
| built-in voltage, abrupt junction 1e18 / 1e18 cm^-3 | closed form (`eval/expected/SC-01.json`) | 1e-5 |
| peak field of the same junction | first integral of Poisson-Boltzmann | 1e-3 after Richardson, 3 meshes |
| forward current 0.1 to 0.5 V | DEVSIM in extended precision (`eval/expected/SC-02.json`) | 1e-3 after Richardson, 3 meshes |
| C(V) 0 to -4 V, junction 1e17 / 5e17 | DEVSIM reference of the sibling repo and depletion form | 1.9e-4 (mesh budget of the sibling's engine; not the uncertainty of DEVSIM, about 3e-5, and not an error estimate for the mesh here) |
| p-i-n forward current 0.5 to 0.9 V, Masetti mobility, SRH | DEVSIM reference of the sibling | 2e-3 |
| rib C(V), silicon only / with oxide | DEVSIM reference of the sibling | 3.9e-3 / 3.1e-3 (limits of the sibling) |
| ring-shaped resistor, axisymmetric | 2 pi h sigma V / ln(b/a) | 1e-3 |
| MOS capacitor on p silicon, accumulation to inversion | quadrature of the first integral with the oxide in series | 2e-3 |
| capacitance by linear solve against a central difference | own code, consistency | 1e-5 |
| currents of the two contacts; two evaluations of one current | conservation | 1e-6 |
| sign of the fluxes | uniform n and p bars against q mu N V / L | 1e-6 |

## 2. Limits of the method
No Auger, no radiative recombination, no band-gap narrowing, no incomplete ionisation, no Fermi statistics, no tunnelling, no heterojunctions, no surface recombination, no self-heating, steady state only. The mobility can depend on the field (settings.mobility.kind `field`); that dependence is lagged inside the Newton loop and left out of the capacitance (a note says so).

## 3. Changes against the plan
- **Edge flips.** Uniform refinement of an obtuse triangle gives edges with a negative box coupling. Set to zero, they made the current converge to a wrong value (up to 2.5 % at 0.5 V). `buildDevice` now flips such edges inside a domain (Lawson); the number of couplings set to zero is 0 in every model below.
- **Peak field** is the gradient of a quadratic fitted around each node near the maximum, per domain. The largest cell value lags half a cell behind the junction and converged irregularly (2.4e-3 off after Richardson).
- **Driving force of the mobility law.** The plan took the electric field along each edge. A uniform bar on an unstructured mesh then gave 10 % too much current at 2e6 V/m, because edges oblique to the current see too little field. Now: size of the gradient of the quasi-Fermi level per triangle, coupling-weighted over the two triangles of an edge. Below the intrinsic density it goes over to the electric field with weight n / (n + n_i); without that the lagged iteration stalled in reverse bias on fine meshes. The weight is a numerical choice, not a measured law.
- **Contacts at one voltage** (gate sweeps): the quasi-Fermi levels are constant, so only Poisson is solved, also for the capacitance of a gate. The coupled system is singular to rounding once a depleted layer cuts the inversion charge off.
- **Settings:** `mobility.fieldAlternative` added (set of the high-field law, separate from the low-field set). The kinds `auger` and `radiative` of the step-0 schema are gone until they are solved.
- **Found only in the browser:** the solution carried the solver object, which cannot be copied out of a worker, so no semiconductor run finished there. It is now a hidden property; a test copies the solution.
- **Example:** one sweep from -5 to 0.6 V. With separate forward and reverse sweeps the capacitance plot showed one point of the forward sweep, because the workbench keeps only the study that was solved last.
- **Mistake found by the tests of the p-i-n diode:** two test models shared one settings object; only the tests were affected.

## 4. Results (Node, M4 Pro, 2026-12-26)
| Test | Result, relative | Limit |
|---|---|---|
| built-in voltage | 1e-16 | 1e-5 |
| peak field, graded mesh, three levels (harness) | pass; own Richardson 1.7e-5 to 1.0e-4 for three mesh settings; a uniform 4 nm mesh misses with 1.16e-3 | 1e-3 |
| forward current 0.1 / 0.2 / 0.3 / 0.4 / 0.5 V, DEVSIM, three nested levels | 2.0e-5 / 1.6e-5 / 7.5e-6 / 1.7e-6 / 5.2e-7 (finest level alone at 0.1 V: 1.6e-4) | 1e-3 |
| junction C(V), nine voltages, DEVSIM | 4.0e-6 to 1.8e-4; the largest at -3.5 V, where Richardson is worse than the finest level (6.2e-5) | 1.9e-4 |
| p-i-n current 0.5 to 1.0 V, DEVSIM | 2.6e-7 to 1.6e-6 | 2e-3 |
| rib C(V), nine voltages, two levels, DEVSIM | silicon only 1.8e-4 to 7.4e-4, with oxide 5.7e-5 to 3.4e-4 | 3.9e-3 / 3.1e-3 |
| gate capacitor, ten voltages, closed form | 1.2e-6 to 2.0e-4, 8.2e-4 in strong accumulation | 2e-3 |
| ring resistor, uniform bars, C against central difference, contact currents | within limits (test) | see s.1 |
| high-field and low-field mobility in a uniform bar against the law of the material file | within 1e-5 and 1e-6 (test) | same |

- Evaluation cases SC-01 (2/2 gated; the depletion width of the depletion approximation is not compared) and SC-02 (5/5) pass in the harness.
- Two evaluations of one current agree within 1e-6 in the tests. The sum of the two contact currents is zero by construction of the weights, so it is not evidence; the second evaluation is.
- Field-dependent mobility in devices has no reference here: only the uniform bar is checked. On the 1e17 / 5e17 junction at 0.9 V it rises by 1 % at every overall refinement and the steps do not shrink: the cells at the contacts are too coarse, the base mesh (40 nm there) is 3.2 % low. Refine at the contacts (s.7).
- Existing results: 12 models of eight physics types give bitwise the same fields, scalars and notes as 5b59c0b. The physics suite passes, 272 tests.

## 5. Commands
- Tests (about 6 s): `node --max-old-space-size=1536 --test test/semi.test.ts` in `packages/physics`.
- Complete comparison (about 1 min): `nice -n 10 node --max-old-space-size=1536 packages/physics/gates/semi.ts`.
- References: `uv run python semi/gen_references.py [summary-s8.json of the sibling]` in `validation`; the DEVSIM values are copied, not run again here.
- Cases: `eval/cases/a/SC-01.yaml` carries `spec` and `extract` by hand (kept by the class-a builder); `eval/cases/c/SC-02.yaml` is written by `validation/c/build_cases.py` (`t2_apply`).

## 6. Status
| Stage | State |
|---|---|
| equilibrium Poisson | done |
| currents, recombination, mobility laws | done |
| capacitance, example `silicon-diode` | done |
| Auger, radiative, Fermi statistics, incomplete ionisation, surface recombination, `carriers-to-index` coupling | not built |
| browser run of the three models (headless Chromium, `scripts/previews.ts` and the workbench) | done 2026-12-26 23:53 PST |
| landing previews and the number of models in README.md | left for the merge: 143 listed models here instead of 140; until then the README count test fails |

### Not checked
- The silicon-diode example has no reference. Its peak field sits at the sharp corner of the well and grows with refinement (5.7e6, 6.3e6, 6.7e6 V/m), so no peak field is shown; the current changes by 0.04 % and the capacitance by 0.02 % between the two finest meshes.
- Second-order (tri6) meshes, which arise only when another caller passes them, are split into four triangles; no test covers this.
- Three or more contacts, a gate together with a current (transistor): accepted by the solver, no reference.

## 7. Corrections after the audit (plan 2026-12-27, written before any comparison)
- **Capacitance.** Up to here `C_` was d(all stored carriers)/dV. In forward bias part of the injected carriers leaves through the other contact, so the terminal shows less. New: Im(Y)/omega in the limit of low frequency. With the response x = x0 + i omega x1: J x0 = -(column of the terminal), J x1 = -(stored carriers of x0), current of order omega = displacement current of x0 + particle current of x1. One more linear solve with the same factors, no complex system. `Q_` stays the stored charge, a note says when its slope departs by more than 1 %.
- **Reference:** the AC solve of DEVSIM (`validation/semi/devsim_ac.py`), 1D diode 5e17 / 2e16 cm^-3, -1 to 0.75 V. **Limit: 1e-3 after Richardson on three meshes of both programs.**

### Results (2026-12-27 00:25 PST)
| Bias | C, off after Richardson | finest mesh | current, off |
|---|---|---|---|
| -1 / 0 / 0.4 / 0.5 V | 1.7e-6 / 7.4e-7 / 1.6e-8 / 1.8e-7 | at most 1.2e-5 | at most 7.7e-5 |
| 0.6 / 0.7 / 0.75 V | 2.1e-6 / 1.2e-5 / 7.2e-6 | at most 3.5e-5 | at most 1.9e-5 |

- At 0.9 and 1.0 V the capacitance of this diode is negative; DEVSIM gives the same: -3.0516e-6 and -6.530e-6 F/cm^2, here -3.0502e-6 and -6.516e-6 (second mesh, not graded).
- The shipped example at 0.6 V: 5.06 nF/m for both halves instead of 7.00 nF/m. Capacitances in reverse bias are unchanged within 1e-9.
- **Contact cells with field-dependent mobility**, junction at 0.9 V, current in A/m: 40 nm 1.3198, 20 nm 1.3287, 10 nm 1.3441, 5 nm 1.3516, 2.5 nm 1.3608, 1.25 nm 1.3603, 0.6 nm 1.3636. The scale is V_t mu / v_sat of the arriving carrier (5 to 18 nm here); a run-time note asks for a quarter of it.
- **Squashed meshes** (a good mesh pressed flat; bar against its closed form, three cell sizes): largest removed coupling 0.05 to 0.07 of the strongest, current 0.5 to 1.1 % off; 0.087 to 0.103, 1.9 to 4.2 %; 0.135 to 0.142, 18 to 38 %. Runs stop above 0.08. No mesh of the models or tests has any such coupling.
- **High doping:** a note from N / (sqrt(8) N_c) = 5 % on, N_c = 2 (2 pi m_e k T / h^2)^(3/2) = 2.51e19 1/cm^3 at 300 K for a band with the mass of the free electron (constants CODATA 2018), so from 3.5e18 1/cm^3. It is an estimate of size, not a value for silicon.
- **Further notes:** stated intrinsic density away from 300 K or 20 % off the law of the material, material without a file taken as insulator, reverse bias with its peak field (no breakdown). The breakdown field itself is not stated: no source was read for one.
- **Large bias:** the ramp stops when 30 steps made less than 0.2 V each and more than 300 such steps are left. -200 V on the junction stops after 0.6 s near -28 V with a message; -40 V still runs (250 steps, 4 s). Superseded by section 8: that stop also refused ordinary diodes, and its advice (smaller cells) was wrong.
- The second linear solve is asked for a relative residual of 1e-8: rounding leaves 1e-10 to 4e-9 in reverse bias, and with 1e-11 the capacitance of the fine rib mesh was left out (found by the complete comparison, now a test). All 56 rows of that comparison pass.

## 8. Strong reverse bias (2026-12-27 00:50 PST)
- **Cause of the short steps beyond -26 V:** the matrix of each carrier was made symmetric with factors exp(phi), limited to exp(+-500). Once the quasi-Fermi levels span more than 1000 V_t (25.9 V at 300 K) the limit made these factors wrong, so the preconditioner and the Gummel warm start failed. It was not the field and not the mesh.
- **Fix:** above that span the block is factorised as it is, by an LU without pivoting on the same ordering (`src/semi/lu.ts`; the block is diagonally dominant by columns). Below it the code path is the old one: the 56 earlier comparisons give the same numbers in all digits.
- **Reference:** DEVSIM 2.11.2, 1D diode 1e17 (1 um) / 1e15 (15 um) cm^-3, three meshes. Limit 1e-3 after Richardson, as for section 7. The solver had already been run on similar diodes against the depletion formula when it was set.

| Bias | C, off after Richardson | current, off |
|---|---|---|
| -10 V | 9.9e-7 | 3.9e-5 |
| -40 V | 1.9e-8 | 4.0e-6 |
| -100 V | 4.8e-6 | 3.3e-6 |

- Against the depletion formula (V_bi - 2 V_t - V, abrupt junction): 1e15, 10 um, -40 V within 7e-5 on two meshes; 1e14, 50 um, -100 V within 1.1e-4; 1e15, 20 um, -200 V within 2.0e-4.
- Steps are 1 V again: -40 V in 40 to 42 steps (0.3 to 0.6 s), -200 V on the 1 um junction in 200 steps (1 s). 150 um of 1e14 at -1000 V: 1013 steps, 66 s.
- The stop for a ramp that only creeps stays as a safeguard, without the advice on cells. No model tried here reaches it; its test shortens the steps by hand.
- The note on the capacitance at fixed mobility now gives the size found by the audit in one diode: at most 0.6 % up to 0.8 V, 24 % at 0.9 V near the zero crossing.
