# DevLog-073: moisture (diffusion, uptake, swelling stress)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Lane | 5 of chunk 4 (DevLog-083 sections 2 and 5.1) |
| Status | done: solver, coupling, exact cases, example; not released |
| Owns | `packages/physics/src/moisture/**`, `packages/physics/src/couplings/moisture.ts`, `packages/physics/test/moisture*.test.ts`, `validation/moisture/**`, `apps/web/src/lib/library/catalog-moisture.ts`, `sims/package-moisture-warpage.yaml`, this file |

F = fact, D = decision, E = estimate, O = open.

## 1. Plan (written 2026-12-26 23:31 PST, before code)

### 1.1 Equations

- Unknown w = C / S, S = `C_sat` of the material: S dw/dt = div(D S grad w). w is continuous, C = S w jumps at an interface by the ratio of S. S is the concentration at w = 1, so w is the relative humidity over the humidity at which `C_sat` holds (linear sorption).
- Mapping to the heat kernel: k = D S, rho = S, cp = 1, T = w, T0 = w0; `saturation` = temperature, `sealed` = insulation, `surface-transfer` with flux h S (w_ext - w) = convection with h S and w_ext. D: the mapping is done on the run context (materials, conditions), and the heat module builds and solves its problem from it. The kernel is called, not copied, and later options of its time stepping arrive without work here.
- The kernel's condition has one h per boundary list. h S depends on the material at the surface, so each condition is split by the S of the adjacent moisture cell.
- Swelling: free strain beta S (w - w_ref), equal in all directions, handed to `elastic` as `stress-free-strain` {coef = beta S per cell, X = w, ref = w_ref}; added to the thermal strain, which keeps its own reference. `concentration: mean` uses the volume mean of w in each domain instead (uniform swelling of a coefficient measured against the mean content).
- Outputs: w (nodal), C (with one value per side at an interface), mass at the last time and at w = 1, extremes of w. Mass against time = integral of C over the stored steps.
- Second uptake stage (two independent Fickian fields added): a second moisture physics whose `values` state D and S of every material it covers, both swelling strains into the same solid. D: taken only because it needs no solver code (limit in the plan: 80 lines).

### 1.2 Refused, with a sentence that says what to do

| Input | Why |
|---|---|
| S as a function of time, place or temperature | a dS/dt term appears and w is no longer enough |
| a heat physics in the same study whose temperature is not uniform and constant | D and S hold at one temperature per run |
| materials of one moisture physics at different stated temperatures | same |
| S = 0 (metal, silicon) inside the selection | leave the domain out; an interface to it is sealed |
| no `w0` in a time study; study types other than stationary and time | not defined |
| a condition on a boundary that touches no moisture domain; two conditions on one surface piece; surface transfer on an interior interface | would have no or a doubled effect |
| swelling into an eigen study | no prestress in modal analysis |

### 1.3 Tests, references and tolerances (fixed before the first run)

References come from `validation/moisture/references.py` (series and closed forms, numpy and scipy, no code shared with the engine), stored in `references.json`. Level 2 halves cell size and time step. M = mass / mass at w = 1; errors of M and w are absolute.

| Test | Reference | Level 1 | Level 2 |
|---|---|---|---|
| plate, both faces at w = 1, 2D and 3D: M at D t / L^2 = 0.02, 0.05, 0.1, 0.2, 0.5 | Fourier series | 2e-3 | 5e-4 |
| square bar, 2D and 3D; cube, 3D | 1 - F^2, 1 - F^3 with F of the plate | 4e-3 | 1e-3 |
| long and finite cylinder, axisymmetric | Bessel series, times F for the finite one | 4e-3 | 1e-3 |
| plate with surface transfer | series with the roots of b tan b = h l / D | 2e-3 | 5e-4 |
| two layers, different D and S, steady: flux, w at the interface, C on both sides | closed form | 1e-9 relative | 1e-9 |
| same layers, uptake from one face: mass, w at the interface | eigenfunction series of the layered slab | 2e-3 | 5e-4 |
| free plate during uptake from both faces and from one: stress through the thickness, curvature, zero force and moment | E beta (mean C - C) / (1 - nu), plus the linear term of the moment | 2e-2 of the peak stress | 5e-3 |
| bilayer at w = 1, both layers swelling, and one inert layer outside the moisture domain | Timoshenko 1925 | 1e-3 relative | 1e-4 |
| same model as heat with thermal expansion, 2D, axisymmetric, 3D | the engine itself: mapping only, not independent | 1e-12 relative (w), 1e-9 (stress) | - |

Example: moulded package on a substrate, section, uptake against time and warpage. Sizes and material values are sourced or labelled as example values. The measured papers peron2020 and placette2012 are not opened.

## 2. TODO

- [x] Plan
- [x] Module, coupling, registrations
- [x] References and tests
- [x] Example, catalog entry
- [x] Checks, patch
- [ ] Blind runs of the measured papers (other agents)

## 3. Progress log

- 2026-12-26 23:31 PST: code read (heat, elastic strain list, driver, prepare, couplings, recovery of fields with element values); plan written.
- 2026-12-26 23:38 PST: module, coupling, registrations and references written; all exact cases pass at both levels with the limits of 1.3 on the first run of each diffusion case (errors fall by 4 per level, second order in time). Series against own finite volumes: 4.5e-9.
- 2026-12-26 23:38 PST: two faults of the tests, not of the solver, corrected without touching a limit: probes of the free plate took the nearest node instead of interpolating; the 3D plate had 5, then 8 slices through the thickness, which missed 2e-2 (2.6e-2 at one probe in both) and now has 12 (1.2e-2, level 2 with 24 slices 3.1e-3).
- 2026-12-26 23:38 PST: D: a temperature check at stored times only would miss a start temperature or a load that changes between them, so the start value is included and time-dependent heat conditions stop the run.
- 2026-12-26 23:49 PST: example `sims/package-moisture-warpage.yaml` written (moulded die on a BT substrate, half section, 60 % relative humidity, 48 h), solved in Node and in the browser, listed in the example library, pictures made. Contracts C3, C11 and README updated.
- 2026-12-26 23:49 PST: checks: physics 276 tests, web 233, spec 66, post 28, agent 78, type check of all packages: all pass. Fourteen of 15 existing models (heat, thermal stress, Joule heating, thermo-optic, electro-optic) give the same bits as the physics source of 5b59c0b; `pzt4-cube` has the same fields and scalars, but the note with the memory estimate differed in one comparison (1.2 against 1.5 GB); three runs of each version in fresh processes are identical, so the estimate depends on the state of the process, not on this change.

## 4. Results

Largest error of the exact cases, level 1 / level 2 (limits in 1.3):

| Case | Error |
|---|---|
| plate, 2D and 3D | 4.9e-5 / 1.2e-5 |
| square bar 2D; 3D; cube | 9.6e-5 / 2.5e-5; 3.7e-4 / 9.6e-5; 3.5e-4 / 1.0e-4 |
| cylinder long; short | 5.0e-5 / 1.3e-5; 8.9e-5 / 2.3e-5 |
| surface transfer | 4.0e-6 / 1.0e-6 |
| two layers, steady (relative) | about 1e-13 |
| two layers, uptake: mass; w at the interface | 1.25e-5 / 3.3e-6; 1.2e-4 / 2.9e-5 |
| free plate, stress over its peak: 2D and axisymmetric; 3D | 1.3e-2 / 3.3e-3; 1.2e-2 / 3.1e-3 |
| bilayer (relative) | 4e-10 |
| heat equivalence | same bits (mapping only, not an independent check) |

Example, both levels: water at 48 h 11.479 mg/m in the compound and 13.853 mg/m in the substrate (half section, at saturation 11.484 and 13.86); height of the lower edge over the centre -2.00 um at 4 h (-2.00 at level 2) and 0.538 um at 48 h (0.537). Laminate formula for the saturated state, two regions, outside the engine: 0.584 um against 0.545 um of the engine after 168 h; the formula leaves out the ends of the die and of the package. The highest stress is at the die corner and grows with the mesh (62 MPa, 76 MPa).

## 5. Limits

- Linear sorption, one temperature per run, `C_sat` constant. No concentration-dependent D, no vapour pressure, no reflow.
- The solid is solved at one time; bending against time is a sweep, which repeats the time study for each point.
- A front the mesh or the time steps do not resolve gives a wrong uptake (section 6); a note states the size. It looks at steps of the saturation and transfer conditions, not at jumps in `w0` or fronts that cross into another material.
- C of a time study above 128 MB is stored for the last step only, with a note.
- Level 2 of the 3D free plate needs 1.6 GB and runs only with `AMP_MOISTURE_FULL=1`.
- Time units are s, ms or ks: the unit parser has no hour.

## 6. Fix after the first audit (2026-12-27 00:11 PST)

The audit confirmed the equations and found three silent cases:

- A front that the mesh does not resolve was said only when w fell below 0, and the note called the mass much less affected, which was wrong. Drying or a step from 0.3 to 0.6 said nothing. Now `moisture/front.ts` looks at each step of a surface value above 5 % of the range of w, and compares sqrt(D t) of the first stored time after it with the height h of the cells at that surface. w outside the range of its start and boundary values is said as well.
- Two `moisture-swelling` couplings from one moisture physics into one solid counted the swelling twice: this stops.
- `beta_moisture` in a solid domain outside every moisture physics that feeds the solid had no effect: a note says so.

Measured with this solver on a plate with one exposed face, against the half-space solution 2 sqrt(D t / pi), bdf2 with 20 steps. The error of uptake or loss depends only on x = sqrt(D t) / h, not on the size or sign of the step:

| x | 0.05 | 0.08 | 0.1 | 0.15 | 0.2 | 0.25 | 0.3 | 0.4 | 0.7 |
|---|---|---|---|---|---|---|---|---|---|
| tri6, % | 97.7 | 41.4 | 25.3 | 8.2 | 2.7 | 0.6 | -0.1 | -0.4 | -0.1 |
| tet10, % | 112.1 | 49.7 | 31.2 | 10.7 | 3.6 | 0.9 | -0.1 | -0.5 | -0.1 |

Surface transfer, tet10, by the ratio h_transfer h / D, %:

| ratio | x = 0.05 | 0.1 | 0.2 | 0.3 | 0.4 |
|---|---|---|---|---|---|
| 0.1 | 0.3 | 0.3 | 0.2 | 0.1 | 0.1 |
| 1 | 2.5 | 3.2 | 2.1 | 0.9 | 0.4 |
| 3 | 7.5 | 8.8 | 4.6 | 1.5 | 0.4 |
| 10 | 23.7 | 22.5 | 6.5 | 1.1 | -0.1 |
| 100 | 108.0 | 34.6 | 4.2 | 0.0 | -0.5 |

Number of time steps since the step, on a mesh that resolves the front, %:

| steps | 1 | 2 | 3 | 4 | 5 | 10 | 20 | 30 |
|---|---|---|---|---|---|---|---|---|
| bdf2 | -11.3 | -3.0 | -1.0 | -0.4 | -0.3 | -0.1 | 0.0 | 0.0 |
| bdf1 | -11.3 | -6.0 | -4.1 | -3.1 | -2.5 | -1.3 | -0.6 | -0.4 |
| crank-nicolson | -37.2 | -11.7 | -9.2 | -6.3 | -5.2 | -2.6 | -1.3 | -0.9 |

D: sqrt(D dt) against h is not used as a criterion. With x = 0.41 the error is -0.4 % for 10 and for 50 steps, although sqrt(D dt) / h falls to 0.06, so it would warn about good results. The number of steps is checked instead. The notes state the larger value of the two element types and speak from 1 % on.

## 7. Fix after the recheck (2026-12-27 00:21 PST)

- The note on time steps came on every run without an output list, because the first stored time is then one step away. It now judges the first listed output time after a step of w, or the last time without a list. The note on the mesh still looks at the first stored time.
- w may leave its range by 1 % of it before a note says so (was 0.1 %): resolved fronts on graded meshes reach -0.001 to -0.006 with 0.01 to 0.07 % error of the uptake.
- The errors in the notes are worded as typical values: 59 % was measured where the note says 50 %.
- Growing time steps (added on the main line meanwhile): the check uses the real times of the steps. Steps that grow from the step of w on, measured on a resolved mesh, first step 1/100 and 1/1000 of the run:

| growth | bdf2, % | bdf1, % | crank-nicolson, % |
|---|---|---|---|
| 1.2 | 0.16, 0.14 | -1.21, -1.11 | -0.21, 0.01 |
| 1.5 | 0.69, 0.65 | -2.42, -2.34 | 0.04, 0.15 |
| 2 | 1.82, 1.77 | -3.83, -3.77 | 0.11, 0.48 |

Not checked, stated in the description of the physics and in the contracts (values from the audit): a step that reaches a slow layer through a fast one (up to 58 % error of the uptake of the slow layer, about 1 % of the total); a jump inside `w0` (amount passed across it 15 to 73 % too low); a ramp of the surface value in steps below 5 % of the range of w on a coarse mesh (49 %). A note for the jump in `w0` was not added: the error depends on the cell across the jump, whose direction the present check does not know.
