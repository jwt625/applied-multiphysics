# Study check and periodic heating, 2026-12-27

## Part 1: a study that a physics does not solve is refused

Fault: solids, electrostatics and currents took any study type other than eigen, heat took a frequency study, and returned the stationary result without a word.

Plan
- One file, `packages/physics/src/studies.ts`: for every physics and every two-way coupling the study types it solves, and one function that answers "solved", "carried as a steady state" or a sentence.
- Read by the study plan (readiness and run of a study) and by the wrapper of every module (single physics, direct run). The separate checks in the modules go.
- Kept: a steady physics inside a time or mode study when couplings connect it to a physics that solves that study (stress at a stored temperature, heater under a mode); a parametric study stands for the study inside it.
- Test: every physics with every study type, every coupling with every study type, all models in `sims/` and all cases in `eval/`.

## Part 2: heat driven by a sine

Plan
- Physics heat gets the study type frequency: complex amplitude about a stationary state, (K + j w M) A = F. 2D, axisymmetric, 3D through the existing assembly.
- Refused: conductivity against temperature, radiation, flow, time-dependent values, coupled inputs.
- Checks: half space, slab, sphere in closed form; the time solver as a second formulation.
- Model: two-layer body in water, water temperature that changes periodically.

## Progress

- 2026-12-27 11:42 PST: Code read, all study and physics combinations in `sims/` and `eval/` listed, plan written.
- 2026-12-27 11:51 PST: Part 1 done in code. `studies.ts` holds the table and the check; the plan of a study and the wrapper of every module read it; eight separate checks in modules and couplings removed. 12 physics x 6 study types, plain and swept, and 3 two-way couplings x 6 are tested, readiness and run agree. All studies of the models in `sims/` and of the specs in `eval/` (252 studies) give the same readiness as before the change. Physics tests: 423 of 425; the two others expected the old behaviour (a solid without a coupling in a time study, the old wording) and were changed. Regression still to run.
- Also changed by it: a parametric study given to a run is solved as the study it sweeps, at the parameter values of the model, with a note (before: heat inside a swept time study would have been solved as stationary). A steady current source inside a time study says so in a note.
- Refused now: a solid, voltage or current physics in a time or mode study that no coupling connects to the physics solved in it.
- Part 2, solver: `heat/harmonic.ts`, results `T_mean`, `T_re`, `T_im`, `T_abs`. Conditions take `amplitude` and `phase`. Errors against closed forms, of the largest amplitude: slab at 8 cells per depth 2.9e-5 to 4.3e-5 (temperature, flux, convection, source), falling with the third power of the cell size; half space down to 3 depths 2.6e-4 of the local amplitude and 2.4e-4 rad; sphere 8.7e-5; 3D at 3 cells per depth 9.8e-4 and 1.5e-3 (conductivity per direction). Time solver over one period, two materials, two phases: 2.8e-4 K of 23 K.
- 2026-12-27 11:55 PST: A frequency study also names missing `rho` and `cp` before the run; time studies of heat too. Readiness of all shipped studies is unchanged after this.
- 2026-12-27 11:55 PST: Model of a two-layer body in water that changes periodically: written, not part of this change. Conductivity, density and heat capacity of its two materials have no open source here yet, so both studies are refused and name them. The solver path was tried with water in both bodies: both studies ran (22,221 unknowns, about 1.3 s each).
- 2026-12-27 12:04 PST: Checks. Physics tests 432 of 432, spec 66, post 37, agent 79, eval 151, all pass. Web 275 of 276: one record in `heat/harmonic.ts` lacked `...FRESH`; fixed, that test file, the two new physics test files and the physics type check pass again. `pnpm check` exit 0 (before this last one-word fix). Quick daily regression: 11 of 11 papers the same, largest difference 0; two-dimensional optics with frequency (`emw-2d`) is not covered by it.

## What the workbench shows for periodic heating, and what it does not

Tried through the data path of the results items (water in both bodies), not looked at in a browser.

Works: maps of amplitude and of lag, amplitude along a line, amplitude at a point against frequency, table of amplitude and lag, temperature at a point against time for the time study.

A user cannot show today:
1. Temperature at a point over one period from a frequency study. The x axis of a point graph is always the list of solved steps, here the frequency. One instant works, with the frequency typed as a number: `ht.T_mean + ht.T_re*cos(2*pi*250/1000) - ht.T_im*sin(2*pi*250/1000)`. Needed: a point graph (and a line graph) with the phase or the time in one period as x axis.
2. Anything that contains the frequency of the step. No name for it exists in result expressions, so thermal depth or an instant cannot be written for all frequencies at once.
3. A lag of more than one turn. `atan2` folds it, so the curve jumps; there is no unwrapping along a line or over frequency.
4. A clean lag where the amplitude is almost zero (deep points at high frequency): the shown phase is noise, without a mask.
5. One model for both kinds of heating. An amplitude is refused in a time study, so sine and switching need two heat physics.

## For the contracts (coordinator)

- C3: `temperature`, `heat-flux`, `convection`, `heat-source` take `amplitude` (peak; a temperature difference in K where the value is a temperature) and `phase` (against cos). Study `frequency` for heat gives `T_mean` (if a condition holds the mean), `T_re`, `T_im`, `T_abs`, with exp(+j w t).
- C4: `readiness(spec, id, study?)`: optional third argument. A new physics must have a line in `packages/physics/src/studies.ts`, otherwise it does not register.
- The memory estimate counted complex factors as real ones, about half of the need in a frequency study: corrected by the coordinator (2026-12-27 12:05 PST), and the hint to an iterative solver is left out there.

