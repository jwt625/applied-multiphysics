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
- [x] 5 models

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

### 14:10 PST, item 5, models
Repair found on the way: with losses and a layer in one study, the second and later frequencies used the layers of the earlier ones too (the loss matrix was the work array). Seen because the shares of the power did not add up. Now one study of several frequencies equals each solved alone (test).

| Model | Unknowns | Browser (Compute, peak memory of the page process) | Main result | Mesh error |
|---|---|---|---|---|
| surface-wave-two-strips (2D) | 57914 | modes 2 s, driven 10 s, 1.2 GB | surface waves 1.91862 and 1.92443 GHz | 4e-5; admittance off resonance 5e-4 |
| plate-cell-two-phases (3D) | 18238 | 3 s, 30 s, 1.4 GB | driven mode 1.3976 GHz | 2e-4; other modes to 5e-3; admittance at 1 GHz 1.4e-2 |
| plate-cell-four-phases (3D) | 21780 | 2 s, 27 s, 1.4 GB | driven pair 1.3879 GHz, displacement amplitude nearly even along the cell: a running wave | 1.2e-3; other modes to 9e-3; admittance 1.3e-2 |
| one-way-surface-wave-transducer (2D) | 94508 | 13 s, 1.5 GB | at 1.9 GHz 94.9 % of the power to the left, 0.4 % right, 2.8 % down, 1.9 % lost; mirrored with the phases reversed | power 4.5e-3, shares 1e-4 |

The admittance errors come from the singular field at the strip edges. The 3D cells do not reach 1e-4: finer meshes need more than 2 GB for the driven study.

Four-phase cell: the repeated length is 2 um with a strip every 0.5 um, one phase each. Stress has no value in absorbing layers; the drawing and the readers of fields leave them out (`packages/post/src/solved.ts`).

Not included: air around strips and plate, displacement out of the plane in the 2D models, modes with strips left open.

### 14:19 PST, checks
65 studies of the existing solid models (coarse mesh, first two frequencies, sweeps and bands left out) are bit-identical to the state before this branch. Daily regression: 11 the same, none moved. Type check passes; previews up to date.
