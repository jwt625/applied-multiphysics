# Lane: driven 3D electromagnetic waves (ports, open boundaries, scattering)

Started 2026-12-27 13:33 PST. Branch `em3d-driven`.

## Plan
- [ ] 1 `emw` with a `frequency` study: curl(nu curl E) - k0^2 eps E = 0, complex eps (loss tangent, conductivity, n and kappa), PEC, PMC, impedance wall; Nedelec order 1 or 2 (order 2 default) on straight and curved tetrahedra; complex symmetric LDL^T of the engine, size stated before the factor.
- [ ] 2 Ports: rectangular guide (TE and TM modes, analytic), coaxial TEM (analytic), numeric modes on a flat section, lumped port. S parameters at a stated reference plane, power balance, amplitudes and phases for several ports.
- [ ] 3 Open boundaries: first-order absorbing boundary, matched layer (box and spherical shell); far field, directivity, radiated power.
- [ ] 4 Plane wave (scattered field) and radar cross section.
- [ ] 5 Geometry: list and cost to the coordinator first, then what is agreed.
- [ ] 6 Two models from open sources.
- [ ] Contract lines, study table, registrations, readiness, material binding, daily regression.

## Method
Time convention exp(+j omega t), as in the 2D solver. Weak form: int nu curl E . curl W - k0^2 int eps E . W + boundary terms = sources.

- Port. The field on the port is a sum of modes, E_t = sum (a + b) e_m, n x H = sum (a - b) beta_m / (omega mu0) nu q_m with
  q = e_t + grad_t e_z (e for TE and TEM, k^2 / beta^2 e for TM). Each listed mode, decaying ones included, gets its exact admittance; what is
  left of the field sees an absorbing sheet with the constant of the first mode. The modal terms are a low-rank change of the
  sparse matrix: they are applied through a small dense system (Sherman-Morrison-Woodbury), not written into the matrix. The
  matrix stays sparse and never becomes singular, and the same triangular solves give every column of S.
- Plane wave and far field use one functional. With a function chi that is 1 at the scatterer and 0 at the open boundary, the unknown is
  the scattered field plus chi times the incident field: walls keep their homogeneous condition, and the source
  int (grad chi x Ei) . curl W - curl Ei . (grad chi x W) lives in the background only. The same integral with the solution in
  the place of Ei and a plane wave in the place of W is the far field (reciprocity); it averages over all background cells instead of
  reading the field on one surface.
- Matched layer: complex stretching as in 2D, tensors evaluated at the quadrature points; for a sphere the radial stretching with the
  matching tangential factor.

## Progress

- 2026-12-27 13:54 PST: step 1 runs through the whole model path. WR-10 guide 3 mm long at 95 GHz, order 2: error of S21 2.6e-2, 1.5e-3, 4.9e-4 with 3, 6, 8 cells across (rate about 4); dielectric slab against line theory 7e-4 to 1.5e-3; wall loss against Pozar eq. (3.96) within 0.03 %. The cavity models of sims/ give the same bytes as on main (fields and scalars). Own nested dissection on cells: 70 000 unknowns 32 M entries of L and 5 s, 163 000 unknowns 91 M entries, 20 s and 3.0 GB; under 2 GB that is about 100 000 unknowns (estimate).
- 2026-12-27 13:57 PST: step 2, ports. Coaxial line with a bead of eps 4 against line theory: 5e-5 to 1.4e-4 with coaxial, numeric and lumped ports. Guide half filled with eps 4, numeric port: index 1.479906 against 1.479909 from the transcendental equation, S21 1.2e-3. Thick inductive window against mode matching: 4.7e-3, 1.9e-3, 9.1e-4 with edge cells of 0.1, 0.05, 0.025 mm; sharp metal edges converge at first order, so they need local refinement. The metal cap around an opening has a name of its own only if the sketch is cut there (difference with keepTools).
