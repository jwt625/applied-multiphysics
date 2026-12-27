# DevLog-070: eddy currents, turns with a given current, superconductors

Lane 2 of chunk 4 (DevLog-083 s.5.1). Written 2026-12-26 23:32 PST, before code and before the first run.

## 1. Scope

- `magnetostatics`: planar form (A_z, per metre of length) next to the axisymmetric one (A_phi); complex solve in a `frequency` study.
- Solid turns that carry a stated net current, all turns of one coil in series.
- Resistance and inductance per coil and between coils.
- London term: superconductor as a volume (penetration depth in the material) and as a thin film on a boundary.
- The present path (axisymmetric, stationary, no superconductor) stays as it is, bit for bit.

Not in scope: 3D, motion, nonlinear or lossy permeability, magnets, circuits other than series turns, displacement current.

## 2. Equations

Phasors are peak amplitudes with e^{+j w t}. A = A_z, or A_phi in (r, z). s = 1 planar, s = r axisymmetric.

- Current density in a conductor: J = -y (A - U_k / s), with y = j w sigma + 1 / (mu0 lambda^2).
  j w U_k is the voltage per metre (planar) or per radian (axisymmetric, times 2 pi per turn) of conductor k.
- Field: curl (nu curl A) = J. Weak form with q_k = int y w dS (both forms) and Y_k = int y / s dS:
  (K + M_y) A - sum_k q_k U_k = F_stranded, and -q_k^T A + Y_k U_k = I_k.
  The matrix K + M_y is complex symmetric and factored once per frequency. U comes from the small dense system
  S = Y - q^T (K + M_y)^-1 q, S U = I + q^T (K + M_y)^-1 F.
- Voltage of a coil: j w Lambda, Lambda = c sum U_k over its turns (c = 1 or 2 pi); a stranded coil: Lambda = c int A J / I.
  Z = j w Lambda / I = R + j w L, so L = Re Lambda / I and R = -w Im Lambda / I.
- Loss density: |J|^2 / (2 sigma) = sigma w^2 |A - U/s|^2 / 2. Check: sum of R I^2 / 2 equals the integral.
- Thin superconducting film on a boundary, field on one side: K = -(A - U/s) / Ls, Ls = mu0 lambda coth(d / lambda)
  (flat film, as in the reference of the micro-coax case).
- Stationary study: the same with w = 0. A normal solid turn then carries J = sigma E / s with E from its current.

Which conductor is what:
- `coil-current` with `netCurrent: true` (on the coil, or on the physics for all coils): each connected body is one solid turn.
- `coil-current` without it: fine strands, uniform J as before. In a frequency study a coil domain that has a conductivity
  must say which of the two it is; else the run stops.
- `return-conductor` (planar): U = 0; takes whatever current closes the circuit. A film without a stated current: the same.
- Any other conducting domain: planar, no net current per connected body; axisymmetric, closed ring (U = 0).

## 3. Mesh against skin depth

Indicator per conducting cell: extent of the cell along the gradient of J, divided by the skin (or penetration) depth;
only cells with at least 1 % of the largest |J|^2 count. The limit for the warning is set from the measured error in s.6.

## 4. Tests and tolerances (fixed before the first run)

| Test | Reference (independent) | Tolerance |
|---|---|---|
| EM-05 hollow cylinder in a 60 Hz field | exact Bessel solution, eval/expected/EM-05.json | 2e-3 (case) |
| EM-61 micro-coax with films | closed form, eval/expected/EM-61.json, also its sweep of lambda | 1e-4 (case) |
| Round wire, depth 5 to 0.1 radius, R and L | Bessel functions J0, J1 | 1e-3 at two mesh levels |
| Two parallel wires, opposite currents, R and L | series of cylinder harmonics, own Python program | 2e-3 |
| Coax with superconducting walls of finite thickness | modified Bessel functions I, K | 1e-3 |
| Conducting sphere in a uniform AC field (axisymmetric) | spherical Bessel solution: loss, dipole moment | 3e-3 |
| Three foil turns in series, long coil (axisymmetric) | cylinder functions of order 0 and 1 | 1e-3 |
| Loss integral against R I^2 / 2 | identity | 1e-6 |
| Static results | SHA-256 of fields and scalars before and after | equal |

## 5. Files

New: `magnetostatics/{eddy,spec}.ts`, `test/eddy-currents.test.ts`, `validation/magnetics/`, `sims/` (eddy cylinder, micro-coax film, coil).
Shared: `planned.ts`, `registrations.ts`, `prepare.ts`, `driver.ts` (few lines each), case builder of EM-05 and EM-61, catalog import.

## 6. Results

Largest deviation from the reference over the points of each row; level 0 is the base mesh, level 1 the same mesh refined once.
All rows: `node packages/physics/test/eddy-all.ts` (complete table), sampled in `test/eddy-currents.test.ts`.

| Test | Points | R or loss, level 0 / 1 | L, level 0 / 1 | Tolerance | Pass |
|---|---|---|---|---|---|
| Round wire | depth 5, 2, 1, 0.5, 0.2, 0.1 radius | 7.0e-5 / 5e-6 | 2.3e-5 / 2e-6 | 1e-3 | yes |
| Two parallel wires | depth 2, 1, 0.5, 0.25 radius | 5.7e-4 / 6.1e-4 | 7.9e-4 / 7.5e-4 | 2e-3 | yes |
| Superconducting coax, thick walls | penetration depth 0.1, 0.3, 1 um | - | 5e-6 / < 1e-6 | 1e-3 | yes |
| Sphere in AC field | depth 1, 0.3, 0.15 radius | 1.1e-4 / 3.0e-5 | - | 3e-3 | yes |
| Three foil turns | depth 2, 1, 0.5, 0.2 thickness | 6.7e-5 / 4e-6 | 7e-6 / < 1e-6 | 1e-3 | yes |
| Loss integral against R I^2 / 2 | round wire, foil turns | <= 1e-10 | - | 1e-6 | yes |

- Two wires: the deviation does not fall with the mesh, it comes from the outer boundary at 60 radii. At 480 radii and depth
  0.5 radius it is 6e-6 (R) and -2.2e-5 (L).
- EM-05, refined mesh: field on the axis -0.0018437 - 0.0210466j T against -0.0018439 - 0.0210448j T; loss 9153.36 against
  9151.79 W/m (1.7e-4). 3 of 3 gated values pass (2e-3).
- EM-61, base mesh: total inductance -3.1e-5, part in the films +9.5e-7, relative. 3 of 3 gated values pass (1e-4).
- Static cases EM-03 and EM-04 pass as before. Six static models (two Helmholtz coils, coplanar rings, solenoid, spiral rings,
  voice coil): SHA-256 of fields, scalars, stats and notes equal before and after.
- Coil example (example dimensions): direct-current resistance 14.23 mohm, 63.6 mohm at 100 kHz, 203.7 mohm at 1 MHz
  (refined mesh 203.65); inductance 2.34 and 2.27 uH. No reference for these values.

Mesh against skin depth (P2 triangles, indicator of section 3), error of the resistance on round wires and foil turns:
about 0.1 % at 0.7 cells per depth, 1 % at 0.5, 6 % at one third. The run warns below 0.7.

Departures from section 4: added after the first runs were a wire with relative permeability 20, fine strands against the static
solver, and the field at the centre of the sphere (0.01 T of 1 T allowed). No planned tolerance was changed.

Limits
- 2D only. No nonlinear or lossy permeability, motion, displacement current, or phase per coil.
- Fine strands: the resistance of the strands is not computed (a note says so).
- One conductor without a return: the inductance depends on where the outer boundary is (a note says so).
- Film: formula of a flat film, field on one side only.
- Not checked against a reference: normal current next to the penetration depth, films in axisymmetric models, films at a finite
  frequency, a return conductor of normal metal. No cross-check with a second finite-element program; the references are series.
- The three new conditions have no icons; field lines are offered only for the static axisymmetric potential.

## 7. Progress

- 2026-12-26 23:32 PST: plan written.
- 2026-12-26 23:42 PST: EM-05, EM-61, EM-03, EM-04 pass in the harness.
- 2026-12-26 23:45 PST: contracts updated; previews of the three models made.
- 2026-12-26 23:48 PST: results written; a note now lists materials without conductivity in a frequency study; complete test runs under way.
- 2026-12-26 23:53 PST: all tests and type checks pass: physics 277, spec 66, eval 138, agent 78, post 28, web 233. Static hashes
  equal again. The case builder reproduces EM-05 and EM-61; 8 other class-c files differ in a clone without their download cache.
- 2026-12-27 00:10 PST: corrections after the independent audit (section 8).
- 2026-12-27 00:17 PST: all tests and type checks pass after the corrections: physics 283, spec 66, eval 138, agent 78, post 28, web 233; static hashes
  equal; EM-03, EM-04, EM-05 and EM-61 pass.

## 8. Corrections after the audit

An independent audit confirmed equations, signs and factors, and found three setups with a wrong number and no proper warning.

| Setup | Before | Now | Check |
|---|---|---|---|
| Coax, return conductor inside an insulated outer boundary, 50 Hz | return current -0.056 - 0.232j A | -1 A; R and L equal to the model without that boundary | resistances in series and closed-form L at 1 Hz, 1e-4 |
| Insulation on the return conductor itself | current leaks to the boundary | stops, names the current that the boundary takes | test |
| Conductor without a condition, cut by a symmetry plane | 5.54 W/m for half a plate | stops and names `return-conductor`, which gives 14.65 W/m = half of 29.29 | test, 1e-3 |
| `return-conductor` in an external field | 7.38 or 210.7 W/m, by the origin of the coordinates | stops, except where such a symmetry plane cuts the conductor | test |
| Coil with a current in an external field | L from 7.8e-7 to -1.0e-3 H/m, by the origin | R and L left out, with a note; Rdc stays | test |

- Return conductors inside a boundary with a given potential get one unknown common voltage and the net current that closes the
  coils (one more row in the dense system). The voltage of a coil is measured against them. Without such a boundary the solution
  is the former one. Strands and direct current go the same way.
- `Rdc` of a coil and of the model now holds the return conductors, as `R` does: R tends to Rdc at low frequency.
- `Lkin` is the inductance of the moving carriers in films and in volumes. A film stores them in the share 1/2 + u / sinh(2 u),
  u = d / lambda, of its sheet inductance. The whole sheet inductance is `Lfilm_per_m` / `L_film`; EM-61 and its model read that one.
- `external-field` without a component stops. An insulation boundary that meets the external field away from the plane of zero
  potential stops; one inside the field gives a warning. The note on insulating materials names the others before air.
- 19 solutions of the reference and example models: fields and scalars bitwise equal before and after, `Rdc`, `Lkin` and `Lfilm` left out
  of the comparison because their meaning changed for return conductors of metal and for films.

## 9. Second correction (2026-12-27 00:28 PST)

The recheck of section 8 found two wrong numbers that still got through and one good model that was refused.

- A symmetry plane is now a checked thing: a straight line at A = 0 with the whole model on one side, insulated over its full length,
  and the only given potential that the return conductors touch.
- External field with `return-conductor`: runs only if the plane reaches the external field, all insulation lies where the potential of
  that field is zero, and the plane cuts every return conductor. Insulation on the cut face only (372.6 instead of 14.65 W/m) and a
  second return conductor beside the plane (84.5 W/m) now stop.
- Coils over a plate cut by the plane (half of a differential pair): runs, with a warning that states the current closing through the
  plane. Against the full model: L 2e-5, R 2.2e-4, twice the loss 1.3e-4 (relative). Rdc holds the coil only: at direct current the plane
  closes the current.
- The leak of section 8 stays closed: a return conductor on a curved boundary, on two walls or on two faces, or flat on a wall (contact
  longer than twice its depth) still stops when the boundary takes current.
- Limit: a ground plate that touches one side wall of an insulated box has the same geometry as the half model. It runs, and the warning
  states the current and asks for a gap at the wall of a box. A plate with its midplane in the symmetry plane needs the full model.

## 10. Result that did not repeat (2026-12-27 02:00 PST)
Direct-current resistance of one coil 0.00038314 instead of 0.028736 ohm/m in some fresh processes of Node 23.7.0. Cause: engine fault, two conductor records sharing their numbers (DevLog-084). The record made by `turnOf` in `eddy.ts` now starts with `...FRESH`.
