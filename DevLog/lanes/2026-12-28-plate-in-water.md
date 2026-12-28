# Piezoelectric plate in water, driven, 2026-12-28

Branch `plate-in-water`, from main 038c1f10. Engine part first (this section); the model follows when its input sheet is there.

## Plan (07:50 PST)
One frequency study over a solid, the electric field in and around it, and the pressure of a fluid.

- **One matrix.** Unknowns u, V, p; time factor exp(+i omega t), peak amplitudes. With n pointing out of the fluid, C = int N_u . n N_p:
  `[[K - w^2 M, -C], [-C^T, K_f / w^2 - M_f]] [u; p] = [F; F_f]`, K_f = int grad p . grad q / rho, M_f = int p q / (rho c^2). Symmetric, so the LDL^T of the driven solid serves. The diagonals of u, V and p differ by about 34 orders of magnitude at 1 GHz and 0.1 um; the diagonal scaling of the coupled solvers is applied with the fluid in it.
- **Reused from `coupled/piezo-driven.ts`:** assembly of the solid (`assemblePiezo`), terminals and lumped elements, factor and refinement, loss factor, power as 0.5 w Im(x^H A x) per part of the matrix, check of the layers by their strength. The fluid adds unknowns and parts of the matrix; without a fluid nothing changes.
- **Reused elsewhere:** boxes and strength of the stretched coordinate from `coupled/layer.ts`; formulation in the scattered pressure and names of the results from the 2D acoustics (`wave2d`); face loop as in `coupled/fsi.ts`.
- **Open fluid:** absorbing layer in Cartesian directions (`pml` of the acoustics). It is there for solids already, needs no fit to a sphere and works beside symmetry planes.
- **Incident plane wave:** unknown = scattered pressure in all of the fluid; loads only on the wet faces and on rigid walls. The power that the loads give to the body is then what the wave loses (extinction): scattered + lost + given to the circuit.
- **Model file:** the couplings `piezoelectric` and `acoustic-structure` in one study share the solid; `acoustic-structure` alone also runs a frequency study.
- **Refused:** periodic sides with a fluid, a solid in contact with the fluid inside a layer, incident wave with several fluids or with a lossy fluid, other acoustic conditions than rigid wall, given pressure, layer, plane wave.

Proofs: piezoelectric plate between two half spaces of water in 1D (admittance, radiated power; pressure of the received wave), elastic and rigid sphere in a plane wave (series), transmit against receive.

## Progress
**08:03 PST: engine part stands.** `coupled/fluid.ts` (unknowns, layers, open sphere, loads of the wave), `coupled/fluid-spec.ts` (model file), hooks in `piezo-driven.ts`, a group of three physics in `driver.ts`. Without a fluid the driven solver takes the same path as before.
- Added to the plan: an open sphere in 3D, dp/dn = -a p + (1 / (2 a)) surface Laplacian of p with a = i k + 1 / r (condition `scattering` with a centre of three components). It needs no cells for a layer. A boundary that is not a sphere about its centre is refused.
- The plane wave takes its direction in 3D as `vector`; `direction` stays the angle in 2D.

Proofs (`packages/physics/test/piezo-fluid.test.ts`, 3.6 s):

| Case | Against | Difference |
|---|---|---|
| Plate 1 um between two half spaces of water, 1, 2, 3 GHz: admittance | closed form | 3e-8, 1.7e-5, 5e-7; at 2 GHz 2.7e-4, 1.7e-5, 2.6e-6 with cells of 0.1, 0.05, 0.025 um |
| the same: radiated power, power of the source | closed form | below 2e-4 |
| the same, hit by a wave: short-circuit current with its phase, open voltage | closed form by reciprocity | below 1e-4 to 2e-4 |
| Rigid sphere, radius 0.4 um, 1.5 GHz, layer: scattered power, field | series | 4e-4, 1.2 %; half the cell size 7e-5, 0.1 % |
| Rigid sphere, open sphere of radius 1.0 um | series | 6e-4, 0.8 % |
| Elastic sphere, open sphere of 1.0 um | series | 3.5e-3, 0.9 %; half the cell size 9e-5, 0.3 % |
| the same, open sphere of 0.7 um, any cell size | series | 1.5e-3 to 1.9e-3, 1.2 %: error of the open sphere at k r = 4.4 |
| Piezoelectric cube in water, two oblique directions: charge received against pressure sent | integral over the faces | below 1e-6 |
| the same: field in the water against that integral | second way | below 3 % on cells of 0.15 to 0.2 um |
| Balance of powers | in = out + lost | below 1e-9; follows from the matrix, says nothing about the cells |

A softer elastic sphere (10 GPa) near a resonance is 15 % off on the coarse grid and 1.8 % on the finer one: the cells of the bent grid are poor at the edges of the solid. Tests use the stiffer one.

**08:12 PST: checks.** Type check, web tests 488, daily regression 0 moved of 11, physics 627 with the slow ones, spec 75, evaluation hygiene 29. In that run two expectations failed and were corrected: the table of study types of the couplings (the fluid coupling now has frequency studies) and the rule for records behind loops; both tests and the proofs pass after it, the full run was not repeated.
Size: a ball of water of 2 um around a plate of 1 um at 2.4 GHz has 65,000 unknowns, 15 s, 1.7 GB in Node with cells of 0.22 um; 48,000 unknowns, 9 s, 1.3 GB with 0.25 um. Page memory not measured yet.

## Model `ln-plate-in-water` (08:48 PST)
A free lithium niobate plate of 1 x 1 x 0.3 um with two aluminium strips in water; a plane wave of 100 kPa travels in its plane at 45 degrees to the strips. Box of water as a layer stack with absorbing layers, because the geometry features have no ball around a plate. Materials from `materials/`; one strip at 0 V, the other open.

- Default: 31,198 unknowns, 9 frequencies from 2.2 to 2.6 GHz, 41 s in the browser, page peak 1554 MB after six solves in one page.
- Open voltage 38 mV at 2.37 GHz (highest of the nine), largest motion 15.7 pm at 2.49 GHz, scattered power 3.9 nW at 2.37 GHz.
- Mesh: 60,314 unknowns give 0.2 to 2.7 % more voltage, up to 8 % more scattered power, up to 7 % more motion. Refining one direction at a time points to a limit 4 % above the default in the voltage at 2.37 GHz, 14 % in the power and 12 % in the motion. The phase of the voltage moves more, because the plate stands on the slope of a resonance.
- Box: 0.2 um more water changes the voltage by up to 0.8 % and the power by up to 4 %; thicker layers by up to 0.9 % and 0.6 %.
- Box against ball: a ball of 2 um with the open sphere gives an open voltage 0.5 % larger and turned by 3 degrees at 2.37 GHz, with cells of similar size (52,710 and 40,972 unknowns).
- Named in the model: the field in the water and the slit is left out, the water absorbs nothing.
- Cells with fewer unknowns (28,000, thinner water or layers) bring the note that the layers may not stand for an open body (0.2 % change of the pressure with 10 % stronger layers); the default does not.

**09:02 PST: checks of the model.** Plot check, 12 interface checks and the model in the browser at 1440 and 390 px pass. In the complete run one web test failed: it asks for the reason why a picture of a moving solid is drawn flat; the reasons for the two pressure pictures and the potential are now in it. The complete run is repeated after this change; its result is in the pull request.
