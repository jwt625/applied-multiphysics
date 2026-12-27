# DevLog-074: heat (conductivity per direction and against temperature, growing time steps, reaction, flow)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Lane | 6 of chunk 4 (DevLog-083 s.5.1) |
| Owns | `packages/physics/src/heat/**`, `packages/physics/test/heat-*.test.ts` (new), `packages/physics/gates/heat-*.ts` (new), `validation/heat/**`, `apps/web/src/lib/library/catalog-heat.ts`, new sims, this file |
| Base | 5b59c0b |

## 1. Plan (written 2026-12-26 23:33 PST, before code and before the first run of new code)

### 1.1 Rules of this lane

- The function `solveHeat(p)` and the present fields of `HeatProblem` stay. All new inputs are optional fields, because the moisture lane calls the kernel at the same time.
- A problem without new fields takes the present code path with the present order of additions: same bits. Shown by a hash over fields, steps and scalars of every shipped model with heat, before and after.
- One exception on purpose: an iteration (surface radiation) that has not converged after the allowed number of steps used to return its last iterate. It now stops with a message.

### 1.2 Equation

rho cp (dT/dt + u . grad T) - div(K(T) grad T) + b (T - T_ext) = Q

| Term | Form | Notes |
|---|---|---|
| K(T) | sum_i k_i(T) e_i e_i^T; axes e_i constant per domain | 2D: x, y; axisymmetric: r, z; 3D: x, y, z. One value = isotropic. Uniaxial library values (perp, par) need the direction of the special axis |
| k_i(T) | expression in T, or the library table or fit of the material | library range is enforced on the converged result: a temperature outside stops the run. During the iteration the end value is used |
| b (T - T_ext) | heat exchange per volume; same algebra as a first-order reaction | b >= 0 |
| rho cp u . grad T | flow with a given velocity field | u must conserve mass (checked) |
| inlet | -n . (K grad T) = rho cp abs(u . n) (T - T_in) on an inflow boundary (Danckwerts) | conduction upstream of the inlet is left out, heat conducted back is carried in again |
| outlet | n . K grad T = 0 | natural condition |

Stabilisation: streamline upwind (SUPG) with the full residual, second derivatives included. tau = h / (2 p abs(u)) max(0, 1 - 1 / Pe), Pe = rho cp abs(u) h / (2 p k_u), h along the flow, p element order: exactly zero where the mesh resolves the flow (Pe <= 1). Can be switched off.

Newton with step halving on the residual. Linear solves: symmetric problems as before; k(T) without flow: GMRES with the factor of the symmetric part (Cholesky or AMG, so the study's solver setting still works); flow: own sparse LU with threshold pivoting.

Time: BDF1, BDF2 with variable step ratio (coefficients of Hairer, Norsett, Wanner, Solving ODEs I, s.III.5; derived again in the test from exact polynomials), Crank-Nicolson for linear problems without flow. `growth` (1 < g <= 2) and optional `dtMax`; dt is then the first step; steps are planned from output time to output time and scaled down to land on it. BDF2 is zero-stable for step ratios below 1 + sqrt(2).

Response: mean, largest or smallest temperature over domains or boundaries at every step; first time at which it reaches given temperatures or given fractions of the change from the start to the last value or to the steady value. Crossing on the parabola through three neighbouring steps. A level that is not reached gives no number and a note.

Energy balance: power by path (sources, prescribed flux, convection, radiation, exchange, flow, fixed temperature, stored) at the last step and energy over the run, added up with the same time formula as the solution. The power through fixed temperatures comes from the rows of the fixed nodes. The error is what is left; it tests the solve and the bookkeeping, not the mesh.

### 1.3 Stops with a message

k <= 0 or not a number at a temperature of the result; temperature outside the library range; no convergence; inflow through a boundary without temperature or inlet condition; velocity that creates mass (more than 1 % of the scale max(rho cp abs(u)) V^(1-1/d)); Crank-Nicolson with k(T) or flow; tensor conductivity without axis; two entries on one domain; steady reference value with loads that change in time; LU above 1 GiB.

### 1.4 Tests and tolerances (fixed before the first run)

| # | Test | Reference | Limit |
|---|---|---|---|
| 1 | dispersion reactor, Pe 1, 10, 100, outlet and inlet (TR-01) | closed form in `eval/expected/TR-01.json` | 1e-3 at the finest level |
| 2 | same without dispersion, k = 0 | exp(-1) | 1e-4 |
| 3 | reaction and mixed conditions, three Gaussians (TR-61) | exact solution | L2 rate P1 >= 1.9, H1 rate P2 >= 1.9 |
| 4 | slab with k(T): linear, 1/T, power law, Dirichlet on both sides | Kirchhoff transform, inverted in closed form | flux 1e-6, temperature 1e-6, on the finer of two meshes |
| 5 | slab with the silicon table | integral of the log-log table, piecewise closed form | flux 1e-4 |
| 6 | k per direction, axes along x, y and turned by 30 degrees; 2D and 3D | linear field (patch): exact; 2D field sin times sinh in stretched turned coordinates | 1e-10; P2 order >= 2.8 |
| 7 | uniaxial value with the axis given equals the same tensor by principal values | equality | 1e-12 |
| 8 | step response of a slab, heated uniformly, one side cold: 10, 50, 90 % of the mean and of the far side | eigenfunction series | 1e-3 with growing steps |
| 9 | order of BDF2 with growing steps | smooth exact solution | >= 1.8 |
| 10 | energy balance: steady, transient, axisymmetric, flow, k(T), radiation | in = out + stored | 1e-9 of the largest term |
| 11 | power through a fixed temperature | slab, closed form | 1e-9 |
| 12 | no convergence, k <= 0, out of range, missing inlet | error text | |
| 13 | shipped models with heat | hash before | same bits |
| 14 | k(T) in 2D with source, axisymmetric rod with k = A/T | closed form through the Kirchhoff transform | 1e-6 |

### 1.5 Example

Cross-section of a silicon chip with a strip heater on top, cooled from below: k(T) from the library (Glassbrenner and Slack 1964) against the value at the coolant temperature. Dimensions and power are example values and say so.

### 1.6 Steps

- [x] baseline hashes
- [x] kernel
- [x] model entries, conditions, study settings
- [x] tests (no separate gate scripts: every test runs in seconds)
- [x] TR-01, TR-61 models and cases
- [x] example with card
- [x] hashes after, full tests of physics and spec, type check
- [x] patch and report

## 2. Results

| # | Result | Limit |
|---|---|---|
| 1 | reactor with dispersion through the evaluation case: 7 of 7, largest relative error 8e-11 on three nested meshes. On 80 elements along the tube: outlet 8e-9 (Pe 1), 7e-7 (Pe 10), 3e-5 (Pe 100) | 1e-3 |
| 2 | no conduction at all: tri6 1.1e-7, tri3 9e-11, hex8 1e-8, tet10 1.3e-6 | 1e-4 |
| 3 | three Gaussians: P1 L2 order 1.99, P2 H1 order 1.92 on structured meshes; evaluation case on unstructured nested meshes 1.95 and 1.94 | >= 1.9 |
| 4 | Kirchhoff slab, 64 elements: temperature 3.8e-7 (linear), 2.2e-8 (1/T), 6.1e-8 (power law); power through the wall 3e-15 | 1e-6 |
| 5 | silicon table: power 2.4e-8, temperature 3.8e-4 K of 200 K | 1e-4 |
| 6 | axes turned by 30 degrees: linear field exact to 2e-12 K (2D) and 5e-12 K (3D); curved field order 2.81 | 1e-10; >= 2.8 |
| 7 | the same tensor by values, rotation or special axis | 1e-12 |
| 8 | step response: 10 % 2.1e-5, 50 % 1.1e-4, 90 % 1.8e-4 (mean); same size at the far side | 1e-3 |
| 9 | BDF2 with growing steps: order 2.00 | >= 1.8 |
| 10 | balance, plane and axisymmetric, eight kinds of run: at most 1e-12 | 1e-9 |
| 11 | power through a fixed temperature, closed form | 1e-9 |
| 12 | error texts | |
| 13 | shipped models with heat, 58 studies: fields, steps, scalars and notes all equal | same bits |
| 14 | source with k(T) 2.1e-7, rod with k = A/T 9.6e-8 | 1e-6 |

Added after the plan, limits written before the first run: flow oblique to the mesh with a made-up solution (orders 2.97, 2.99 with stabilisation, 2.97 with k(T), 1.95 for hexahedra; limits 2.5 and 1.7); front against a cold wall with and without stabilisation; the hot-strip example against the integral of k over T (2.8e-3 K of 187 K; limit 1e-3 of the rise).

Example (example dimensions and power): peak 601 K with k(T), 487 K with the constant value of 300 K. On the mesh refined once both change by less than 0.01 K.

### 2.1 Departures from the plan

- Tests 4 and 14 missed 1e-6 on the first pair of meshes (2.3e-6 on 32 elements, 1.3e-6 on 24). The limit stayed; the meshes are now 32 and 64, and 48 elements.
- The first limit written for the front against a cold wall (1e-2 up to one cell before the wall) was not met: 0.19 in the last column, falling by about 2.6 per cell. The test now asks for 0.02 up to three columns before the wall. This is a limit of the method, see 2.2.
- Balance: the power through fixed temperatures is counted in and out separately in the scale of the error. With the net value a slab between two temperatures gave an error of 1 out of round-off.
- No separate gate scripts: all tests of the lane together take a few seconds.
- New setting `order: 1 | 2` of heat, needed for the linear elements of test 3. The cache key of the nested meshes now contains the order.
- Rule `rate` of the evaluation cases: `of: value` for a number that is itself an error norm. Before, the rate of (error norm minus published rate) was fitted.

### 2.2 Limits of the method

- rho and cp have one value per material; they do not follow the temperature.
- Conductivity against temperature takes the library table only inside its stated range. A result outside stops the run.
- Stabilisation acts along the flow only. A front inside a few cells can over- or undershoot in those cells; a note says so.
- The velocity is given, not solved. Its divergence is checked to 1 % only.
- Flow uses our own direct LU: 2D and small 3D models. It stops above 1 GiB; `amg-pcg` is refused.
- Crank-Nicolson only for linear problems without flow.
- The balance error tests the solve and the bookkeeping, not the mesh.
- The LU, the flow terms and the growing steps are checked against exact solutions, not against a second solver.

## 3. Progress log

- 2026-12-26 23:33 PST: plan written, baseline hashes of the shipped models with heat started.
- 2026-12-26 23:42 PST: kernel, model entries and shared edits in place; 59 lines of the hash list equal to the baseline.
- 2026-12-26 23:47 PST: evaluation cases: reactor 7 of 7, three Gaussians 2 of 2 (2 informative).
- 2026-12-26 23:54 PST: example, catalog entries, contract text; type checks of physics, spec, eval, agent, post and the web app pass; full tests running.
- 2026-12-27 00:03 PST: full tests: physics 297, eval 138, agent 78, spec 66, web 233, all pass (the first round had two failures of this lane: size of the exported schema, example type of one model; corrected and repeated, together with all heat tests). Hash list after all edits equal to the baseline. The four new models solve in the browser without errors; three previews made.

## 4. After the independent audit (2026-12-27 00:20 PST)

The audit confirmed the equations and found two silent faults. Both are fixed, each with a test that fails without the fix.

- Flow with `stabilization: off` on a mesh that is too coarse said "resolved by the mesh in every cell". The cells with a Peclet number above 1 are now counted in both cases; with stabilisation off the note is a warning.
- Growing steps passed over a load that switches (174 K instead of 50 K), and the energy balance cannot see it, because it uses the same steps. With `growth` and a load or boundary value that depends on time the run now stops unless `dtMax` or an output time inside the run is given. The velocity of a flow cannot depend on time.
- Even so the steps can be too long. The time integral of every such load, as the time formula sees it, is compared with a fine sampling (4000 points over the run, at least 8 per step, up to 24 places). The largest difference at any step over the integral of the change of the load is the share missed.

Threshold 1 %, measured on seven loads (switch, two pulses, ramp, exponential, 2 and 10 periods) with five values of dtMax, on an insulated and on a cooled slab:

| Load, dtMax of a run of 1 s | share missed | error at the end, insulated / cooled |
|---|---|---|
| switch, 0.2 | 15 % | 15 / 14 % |
| switch, 0.02 | 1.7 % | 1.1 / 0.9 % |
| switch, 0.005 | 0.37 % | 0.21 / 0.18 % |
| pulse of 0.05 s, 0.2 | 100 % | 100 / 67 % |
| pulse of 0.05 s, 0.005 | 2.7 % | 0.19 / 0.10 % |
| exponential, 0.2 | 1.8 % | 1.8 / 1.6 % |
| 10 periods, 0.02 | 1.1 % | 0.60 / 0.78 % |

All runs below the threshold were within 0.5 %. The warning is on the cautious side for short pulses. Not seen: a change shorter than 1/4000 of the run and an eighth of a step, or one between the 24 places. Constant steps are not checked; they can miss a pulse as before.

Smaller: note when growing steps have no `dtMax` and a rise time is asked for; `P_error` is 0 with a note when all powers are round-off (below 1e-13 of the terms they are made of); note when `conductivityOfT` finds one library value; a conductivity of 0 along an axis names the domain when the matrix cannot be solved; bound on the overshoot in the test of the cold wall (below 0.2 of the step on 10 cells).

## 5. Second round of the audit (2026-12-27 00:38 PST): replaces the rule and the measure of section 4

Two cases stayed silent: a small pulsed spot between the 24 places (121 K instead of 43 K, with output times but no dtMax), and opposite pulses inside one step.

- Rule: `growth` with a load, boundary value or surface value that depends on time always needs `dtMax`. Output times no longer count. The same holds for moisture, which uses the same code. No shipped model or case is affected: the one that uses growth has constant loads.
- Warning: the larger of two shares, both of the whole load (for a temperature: its distance from the start value). First the sum over the steps of the integral of |load - straight line between the ends of the step|, so that opposite pulses add up; second the difference of the time integrals as before. A change of 0.1 % of a large load no longer warns.
- Threshold unchanged at 1 %. On nine loads with five values of dtMax the largest temperature error without a warning is 0.42 %. For short pulses the warning comes early (5 % for an error of 0.2 %).
- Still not seen by the warning: a spot between the 24 places, a change shorter than its sampling. The rule carries the safety, as the constant `dt` does: a change shorter than a step is not seen. The descriptions of the settings say so.
