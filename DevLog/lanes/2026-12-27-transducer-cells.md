# Transducer cells: periodic and open piezoelectric solids, 2026-12-27

Branch `transducer-cells`, on the driven piezoelectric solver and the periodic solids.

## Plan (13:29 PST)
Conventions: exp(+i w t), u(x + a) = u(x) exp(-i k.a), peak amplitudes.

1. Periodic faces (`coupled/piezo.ts`, `piezo-driven.ts`). The condition `periodic` of the solid ties displacement and potential. The unknown map already merges nodes (electrodes): partners get one unknown too. With a wavevector every node carries a factor p; the element matrices are multiplied by conj(p_a) p_b when they are added, so one map and one pattern serve all cases.
   - k = 0: the matrix stays symmetric, all solvers as before. k not 0: eigen by the Hermitian solver of the periodic solids, driven by the complex LU of the periodic 2D waves.
   - An electrode that touches one side goes on at the other. With k not 0 an electrode on both sides is refused unless it is ground.
2. Absorbing layer (`pml` on domains of the solid): stretched coordinates s = 1 - i f(d), gradients divided by s, volume times the product of s, for displacement and potential. f follows the frequency, so the absorption is the same at each one. Layer cells are assembled apart per frequency; the power into each layer is a result.
   - Solids without the piezoelectric effect get a frequency study (the same solver without potential).
   - Eigen studies with a layer: complex symmetric pencil at k = 0, solver of the open resonators; with k not 0 refused.
3. `phase` of a terminal source.
4. Stress of the driven solution: `sxx_re`, `sxx_im`, ... on request (setting `stress` of the coupling), so existing solutions keep their fields.
5. Models: surface wave cell (2D), plate cells with two and four phases (3D), a finite transducer with absorbing ends (2D).

- [x] 1 periodic faces
- [x] 2 absorbing layer
- [x] 3 phase
- [x] 4 stress
- [ ] 5 models

## Progress

### 13:48 PST, items 1 to 4
Surface wave on a poled ceramic, cell 5 wavelengths deep, against partial-wave theory: open 2074.987 m/s (theory 2074.957), shorted 2055.910 (2055.884). Plate waves within 6e-5. Doubled cell and shifted wavevector give the same frequencies.

Absorbing layer (R0 1e-6, order 2), second-order cells, isotropic test solid. Amplitude of the reflected wave, normalised to energy flow; first letter the incoming wave; the angle is that of the S wave, the P wave has the same wavenumber along the surface.

| cells per S wavelength | thickness (S wavelengths) | S 0 deg | S 15 deg | S 30 deg | S 45 deg | S 60 deg | S 75 deg | P 0 deg | P 29 deg | P 69 deg |
|---|---|---|---|---|---|---|---|---|---|---|
| 8 | 0.5 | 3.4e-3 | 1.2e-3 to 3.8e-3 over the other angles | | | | | 6.5e-4 | | |
| 8 | 1 | 1.1e-5 | 2.5e-5 (into P 2.1e-4) | 6.2e-5 | 1.7e-4 | 1.6e-4 | 1.5e-3 | 1.3e-5 | | 1.3e-3 |
| 16 | 0.5 | 5.8e-5 | | | 1.3e-4 | | 1.4e-3 | 3.9e-5 | | |
| 16 | 1 | < 2e-6 | < 1.9e-5 | 2.2e-6 | 1.7e-5 | 4.5e-5 | 1.1e-3 | < 2e-6 | | 1.5e-3 |

Two wavelengths give about the same as one. At steep angles the reflection follows R0^cos(angle). Power in = power into the layer to 1e-9 (worst 8e-7).

3D: a column answers as a half space within 1e-3. Modes: a slab on a softer half space has the exact Q within 1e-3. Four phases on a finite transducer: more than ten times the power to one side, mirrored when the order is reversed; electrical power = layers + losses within 1e-8. Stress: change over the depth equals the inertia, with losses; at 10 Hz equal to the static solid within 1e-7.

Refused: layer with a wavevector for modes, layer on a periodic side, layer between other domains, layers with different R0, lumped elements in modes with a layer or wavevector, phase and periodic sides at rest. Not covered: 2D ignores the displacement out of the plane. Waves whose phase and energy run in opposite directions grow in a stretched layer; the power into the layer is then negative and a note says so.

Tests of the physics package: 486 pass.
