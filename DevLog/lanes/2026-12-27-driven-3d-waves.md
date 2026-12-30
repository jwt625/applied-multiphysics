# Lane: driven 3D electromagnetic waves (ports, open boundaries, scattering)

Started 2026-12-27 13:33 PST. Branch `em3d-driven`.

## Plan
- [x] 1 `emw` with a `frequency` study: curl(nu curl E) - k0^2 eps E = 0, complex eps (loss tangent, conductivity, n and kappa), PEC, PMC, impedance wall; Nedelec order 1 or 2 (order 2 default) on straight and curved tetrahedra; complex symmetric LDL^T of the engine, size stated before the factor.
- [x] 2 Ports: rectangular guide (TE and TM modes, analytic), coaxial TEM (analytic), numeric modes on a flat section, lumped port. S parameters at a stated reference plane, power balance, amplitudes and phases for several ports.
- [x] 3 Open boundaries: first-order absorbing boundary, matched layer (box and spherical shell); far field, directivity, radiated power.
- [x] 4 Plane wave (scattered field) and radar cross section.
- [ ] 5 Geometry: `revolve` done; next one map of the nodes of a layer stack (horn, car body, ball around a board), proposal first.
- [ ] 6 Models: launcher and dipole done; next microstrip pair to guide, bow-tie, slot, star coupler, horn and Vivaldi boards, scattering.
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
- 2026-12-27 14:30 PST, summary of the work since the last entry:
  - Open boundaries. Reflection of the absorbing sheet for TE10 as in theory to 1e-4; matched layer at the end of a guide 2e-4. Half-wave dipole (thin tube, box layer) 77.4 + j4.5 ohm against 76.8 + j4.0 ohm of an own integral equation, directivity 1.6385 against 1.641; moving the box from a quarter to an eighth of a wavelength changes about 0.3 ohm.
  - Scattering against the Mie series: cross-sections 2e-4 to 8e-4, backscatter 5e-4 (metal) and 7e-3 to 9e-3 (dielectric).
  - Far field on a grid of directions: sources are moved to a regular grid and transformed there; same values as the direct sum to 2e-6.
  - `revolve` with curved cells and named faces.
  - Powers. A lumped port also takes power from the uneven part of the field, so the accepted power is P_in - P_ports and that part is reported (P_rest). The balance closes to 1e-14 (direct) and about 1e-8 (iterative).
  - Iterative solver for large meshes: GMRES with a direct factor of the order-1 part, of the matched layer and of flat cells (height below a tenth of the longest edge). Without the last two it does not converge in the layer and in thin boards. Same S as the direct solver to 1e-7. Launcher 187 000 unknowns 24 s, 1.5 GB; dipole 373 000 unknowns 70 s, 2.8 GB.
  - Launcher: between two meshes at most about 0.002 dB in the transmission and 0.03 dB in the reflection from 60 to 110 GHz.
  - Microstrip pair to guide: draft runs (144 000 unknowns, 95 GHz). Two finer meshes were refused by the 2.1 GB limit of the factor, so its mesh error is not known yet; the model is not in sims/.
- 2026-12-27 14:41 PST: checks before the engine audit. `pnpm check` 0; all 214 test files, 1392 tests, one failure: the copper-wall task of the agent suite took the missing impedance condition as given; it now checks that a mode study refuses such a wall, and passes. Daily regression: 11 repeated, 11 the same. The two cavity models give the same bytes as on main; the launcher repeats to 6e-6 dB.
- 2026-12-27 14:41 PST: microstrip pair, 95 GHz, meshes of 77 000 to 225 000 unknowns (scripts may raise the factor limit): abs(S11) 0.234 to 0.248 and abs(S12) 0.968 to 0.971. Large cells of 0.35 and 0.25 mm differ by 5e-4 in abs(S11) and 1e-4 in abs(S12); cells of 0.12 and 0.08 mm at the strips by 2e-3 and 4e-4. The draft used 0.45 mm, which is too coarse; 0.25 and 0.08 mm need 230 000 unknowns, 17 s and 1.7 GB.
- 2026-12-27 15:26 PST: two audits of the engine, corrections. The core (equations, S, Mie, dipole) held; these did not:
  - The mesh error stated above for the launcher (0.002 dB, 0.03 dB) is wrong: both meshes had three cells through the height. The microstrip numbers above have the same fault. A stated mesh error needs a refinement in every direction and at every metal edge; both are measured again below.
  - Far field: the phase centre was the origin of the coordinates, a metal face that only touched the open boundary was mirrored as an endless plane, a hole without a condition was left out of the scatterer, cross-sections over a ground counted both halves. The largest directivity was read from the table and is now refined between its directions.
  - Numeric ports: the sign of a mode on a symmetric line was round-off (coaxial step off by pi on two of three meshes); now a fixed rule, checked against the coaxial port. Decaying modes were not taken up: the search stopped at the null vectors of the pencil (e_z alone, beta = 0), which are now kept out of it. Port 1 mm behind a step: power in unreported modes 2.3e-2 before, 2e-5 now; |S11| 0.2166, 0.2167, 0.2168 with the port 1, 2, 4 mm away (0.204, 0.216, 0.217 before). Propagating modes that are not listed are named, and a port that takes more than 1 % of the input power outside its modes is named.
  - Matched layer with several media: one stretching per medium made the surface between them reflect (0.043 for a guide with a filling of eps 6; 0.004 with one stretching).
  - S for a stated impedance: converted from the waves of the line with its own impedance V^2 / (2 P) at each frequency. This is exact for lossy and dispersive lines; ending the port with the stated impedance would excite other modes at a face that is not the end of the real line. Coaxial line with eps 2.2 and loss tangent 0.1 at 50 ohm against line theory: below 1e-3 in S11 and S21. Boxed microstrip (eps 9.8) at 0.05 GHz: 47.8, 48.0, 48.2 ohm with finer cells, static finite differences 48.0 on their finest grid and 48.5 extrapolated.
  - Matched layer around a vertical cylinder: a short dipole has the radiation resistance of the box layer within 0.2 %, directivity 1.51 in both.
  - Said before or instead of a run: library materials without a permittivity at the frequency, cells far below the wavelength (phase error 0.4 at k h = 7e-7), lumped ports that end in the air, fillings below zero.
- 2026-12-27 16:57 PST: models finished and checked again after the merge of main.
  - Matched layer: one cell across is not enough. S off by 0.03 to 0.05 and the far-field power off by 7 % (slot antenna, two cells against one); a run with such a layer now warns. The design reflection stays 1e-6: 1e-4 is better for thin layers but fails the Mie test (3.3e-3 against the limit 2e-3).
  - Fault found in the workbench: a sweep over a parameter written as `{value: 3 GHz}` failed ("expected a quantity in Hz, got 1"). Repaired; driven 3D waves are swept one point at a time, so the memory stays that of one solve.
  - Check of a model: hint when a difference uses up a part of a layer sketch.
  - Mesh errors, each direction and each metal edge refined alone. Launcher, 75 GHz: -16.63 dB published, -16.53 dB finest. Microstrip pair: 0.002 to 0.003 in abs(S) measured, 0.005 stated. Dipole: at most 0.7 ohm.
  - Browser, one frequency: dipole 7 s and 1.1 GB, launcher 16 s and 1.05 GB, microstrip pair 14 s and 1.04 GB.
  - Complete suite: 1478 tests, one failure (the Mie test above, from the change of the design reflection, taken back; passes). Not repeated as a whole after that. Daily regression 11 of 11 the same, both cavity models the same bytes.
- 2026-12-27 17:12 PST: frozen comparison runs of the launcher and the microstrip pair are complete. Finest against first mesh: launcher 60 to 110 GHz at most 0.007 dB in the transmission and 0.063 dB in the reflection; microstrip pair 0.008 dB and 0.06 dB up to 95 GHz, 0.12 dB in the transmission at 110 GHz, where it is -6.7 dB.
- 2026-12-27 17:13 PST: level map of a layer stack built as proposed below, without the ball (left out by decision). Volumes and plate areas of a pyramid and a wedge exact to 1e-12, names and cells unchanged, a map that moves nothing changes no byte. A metal plate of tilted walls scatters like the level plate in the turned wave: cross-sections 1.1e-3 and 7e-4, forward 2.3e-3, back 7e-3. The curled horn turned out to be a flat pattern on a board and needs no map; its first user is the car.
- 2026-12-27 17:54 PST: third audit, findings and what was done.
  - Port in or on the outer end of a matched layer: refused by the readiness check and by the solver, with the names of both. A port across a layer beside the line is refused too, at both ports. Tried first: modes of the port section with the stretched medium. They mix with many modes of the layer, and abs(S21) stayed uncertain by 0.01 to 0.02 at every mesh, so it was not kept.
  - Port that ends at a layer: warning from the share of the mode field along that edge. Open microstrip with the layer 0.15 or 0.25 mm beside the strip is warned about, with 0.5 and 1 mm not; a dielectric rod that guides well is silent at 0.1, 0.3 and 0.6 mm.
  - One-cell layer: the warning now says up to about 0.1, and 0.01 with two cells.
  - Direct solver: residual checked and reported.
  - Memory of a whole sweep in the page: every point in a new worker. Dipole 1.95 to 1.15 GB, microstrip pair 1.98 to 1.20 GB, launcher 1.21 GB.
  - Plots: dB on the axis, labels in the legends.
  - Launcher, microstrip pair and dipole: fields and scalar values the same bytes as before.
- 2026-12-27 18:11 PST: main merged. `pnpm check` without errors, daily regression 11 of 11 the same. Complete suite: 1491 tests, one failure, the record of the library pictures after the change of labels in the three models; pictures made again, same images.
- 2026-12-27 18:36 PST: main with the new interface merged. The three models looked at in it at 1440 and 390 px (fields; for the dipole also gain pattern and reflection): labels, dB axis and colour bars in place. Web tests 344, all pass; quick smoke 4 of 4; pictures of the three models made again.
- 2026-12-27 19:03 PST: recheck, five findings.
  - The warning about a line cut off by a layer looked only at edges that touch the layer; a thin gap hid it. Now every open edge of a computed port counts. The energy of the mode beyond the edge gives the addition to the reflection. Open microstrips, 60 GHz, true S11 = 0: gap 0.03 / 0.10 / 0.20 mm gave 0.104 / 0.081 / 0.084 without a word, now told as 0.1 / 0.09 / 0.09. Over 65 cases (30, 60, 90 GHz, 1 and 2 mm, two meshes) silent ones reach 0.009; one at 90 GHz with 0.012 is the coarse mesh (0.005 with finer cells).
  - The same line with the layer 0.15 mm beside the strip: S11 0.029 at 3 mm length, 0.084 at 1 mm, because the two ports add up or cancel.
  - Lumped port beside a layer: harmless, no warning. It assumes no mode. Plates, layer at 0 to 4 mm: S11 the same within 0.001; open strip end: within 0.015, as between two far positions.
  - A sweep of large 3D waves ends the worker of the single run first.
  - Long labels: shortened in the legend, whole on hover.
- 2026-12-27 19:46 PST: 0.2.9 merged. Accuracy of the three models. Dipole: case LIB-26, compared without a limit with an own integral equation (Hallen, tube, even field over the gap; `validation/a/gen_em.py`), 77.07 + j4.36 ohm, directivity 1.6388. The model gives 78.80 + j8.48 ohm and 1.6404: resistance 2.3 %, reactance 95 % (4 ohm near the resonance), directivity 0.10 % off. The same model with an open tube instead of the closed wire: 78.26 + j7.49 ohm, with cells of half the size at the wire 77.46 + j6.47 ohm. So the ends and the cells explain about half of the 4 ohm; the rest is not separated (open space, layer). The solver test with a finer mesh has 77.4 + j4.5 against 76.8 + j4.0. Launcher and microstrip pair: no published value and no formula for these dimensions, stated as the reason.
- 2026-12-27 20:02 PST: main with the transducers (03c07e4) merged. Memory estimate: both routes, the symbolic analysis and the factor of the transducers, name the solver that runs. Complete suites of all packages without a failure after two corrections in the web app (example type of the dipole, counts in the README); `pnpm check` without errors; daily regression 11 of 11 the same.
- 2026-12-27 20:15 PST: main with the models from scratch (092ed12) merged.
  - The three models open on the study of one frequency and its field plot (`drivenWave3d` in state/study-results.ts, the same rule as for models with measured data); a sweep opens on its curve. Seen in a fresh page with one click on Compute: dipole 7 s, launcher 16 s, pair 12 s; sweeps 76 s (11 points) and 89 s (8 points). The labels of the studies state the time.
  - Forms: a new 3D model offers the wave physics with a frequency study, and every condition; all descriptions begin in plain words, every box has one.
  - Dipole against the integral equation: resonance 2.942 against 2.969 GHz (0.9 %), resistance there 73.6 against 74.2 ohm (0.9 %). The harness solves 2.9, 3.0 and 3.1 GHz; the zero of the reactance comes from the parabola through them (checked on the integral equation: 0.02 MHz).
  - The 4 ohm of the reactance at 3 GHz, each part alone. Open space 60 or 80 mm in place of 45: -0.6 and +0.1 ohm. Layer 40 in place of 25 mm: -0.1. Air cells 9 in place of 15 mm: -0.1. Wire cells 0.5 and 0.3 mm in place of 1: -0.7 and -0.8. Open tube in place of the closed wire: -1.0 with cells of 1 mm, -1.3 with 0.5 mm, -1.7 with 0.3 mm; its values 7.5, 6.5, 6.0 ohm still fall with the cell size (4.4 ohm for the integral equation). So it is the closed ends and the cells at the edges, not the open space or the layer.
- 2026-12-27 20:23 PST: slot antenna and star coupler (branch em3d-next).
  - Slot antenna (1.5 mm board, microstrip feed, one half solved, lumped port of 100 ohm for the half). Page: 1.5 GB for one frequency, 1.6 GB with the sweep of 13 points. Each direction and each metal edge refined alone at 1.5, 2, 3, 4 GHz: abs(change of S11) at most 0.014 up to 2 GHz, 0.025 at 3 GHz, 0.054 at 4 GHz, nearly all of it phase; 0.2 dB in the reflection, 0.1 dB in directivity, 0.2 dB in realized gain.
  - Star coupler (silicon, 100 GHz, one quarter solved). Page: 1.7 GB, 63 s. Each direction alone: shares of the guides 0.02, abs(S11) 0.004, its phase 8 deg, effective index 0.002.
- 2026-12-27 21:07 PST: main (release 0.2.10) merged into em3d-next; bow-tie antenna.
  - Bow-tie (two sectors of 60 degrees on opposite faces of a gap of 2 mm, pair of strips, lumped port of 50 ohm, whole antenna solved). Open space 150 mm wide, ended by the simple absorbing boundary: the matched layer needs more memory than a page may use here. Page: 1.7 GB, 15 s for one frequency.
  - Each direction refined alone at 0.5, 1 and 1.5 GHz: abs(change of S11) at most 0.022, 0.014 and 0.013. At 0.5 GHz the cells at the sectors count most, at 1 GHz the width of the open space, at 1.5 GHz the height of the outer cells. Finest cells next to the metal against the published mesh: 0.002, 0.009, 0.003. In dB 0.7 at 0.5 GHz (reflection near -14 dB) and 0.2 at 1 GHz; gain 0.2 and 0.1 dB.
  - The rounded corners have a radius 0.2 % larger than drawn: with the exact one the arc touches the edge of the sector and leaves an edge of 28 nm in the mesh.
- 2026-12-27 22:26 PST: second versions of the slot antenna and the star coupler, sloping port, two warnings. The first versions had been compared with other solutions of the same models before these changes, so the second ones are not blind; their frozen files stand beside the first ones, which are unchanged.
  - Star coupler: its guides ended inside the absorbing layer, so the waves came back from their ends (reflection -12.9 dB). They now run through it (-25.0 dB). The shares of the power are read from E on each side of an interface and H inside each cell instead of from means over the cells at a node, which mixed silicon and air. Sums of the five single changes: shares 0.04, 0.03, 0.01, complex reflection 0.027, index 0.004. All directions together passed 3.2 GB twice.
  - Star coupler, absorbing layer: 1.5 times and half the strength change nothing (below 0.0003 in the reflection). 1.5 and 2 times the thickness and a start behind the bends change the complex reflection by up to 0.008 and the shares by up to 0.04, without a trend; the total of the shares runs from 0.97 to 1.04. The layer stays as it was, the changes are part of the stated error.
  - Slot antenna: cells beside the board 3.5 mm high instead of 4; frequencies around the reflection minimum added. Sums of the five single changes at 2.2, 2.4, 2.6 GHz: 0.030, 0.042, 0.043 in the complex reflection. All directions together passed 3.2 GB above 1 GHz.
  - The errors stated in the models are now sums of the separate changes, not the largest one.
  - The yaml files of the first versions differ from the frozen ones in the error text, the labels, the order of the plots and the ranges; those of the star coupler also in the default cell sizes (0.3 and 0.9 mm at the freeze, 0.25 and 0.8 mm since). Undoing these edits gives the frozen hashes.
  - Lumped port with `outline`: a sheet with sloping sides had been built from steps. In each step the current turns sideways in the sheet, so its resistance was too high (86 ohm in place of 64 ohm with one step, 71 with six). The sheet integrals now run over the exact part of each face inside a flat convex outline. Reference: a plane solution of the sheet alone, 0.6435 of the sheet value for 6 mm to 2 mm over 2 mm. With one, two and four cells across the gap: 10 %, 4 % and 1 to 2 % low, where the slope crosses the cells.
  - Warnings: a material that goes into the absorbing layer but ends inside; cells of neighbouring layers in the same medium that differ in height by more than a factor of 5. None of the models published before shows either.
  - Pictures of the three models published before, with E on each side of an interface in place of the mean at the nodes: dipole and launcher the same (one medium). Microstrip pair: 2 % and 18 % of the points of its two slices change by more than 1 % of the largest value, single points by up to 45 %. No evaluated value changes: all of them are global.
- 2026-12-27 23:09 Plane-wave models: total field at one moment first, then scattered, then size. Maps (surfaces, slices, bodies) leave out the absorbing layer; the inner face keeps the value read from inside. Evaluations, tables, points and line graphs read as before (`solvedCells(..., 'values')`), because an integral over the whole model would otherwise stop with an error. No printed value of a model moves. Test in `solved-domains.test.ts`.
- 2026-12-27 23:09 Both readings of E at the pair of strips beside each other: every point that changes by more than 1 % lies in a cell with a node between two materials, at most 0.17 mm from it. The new picture is rougher under the strips: nodes there are averaged over the cells of the board only, no longer mixed with the air above, so the error of the mesh shows.
- 2026-12-27 23:09 Bow-tie antenna, repeated after the comparison (not blind) with the port on its true outline: error as sum of the single changes at 0.5, 0.8, 0.9, 1 and 1.5 GHz. Far-field power up to 8 % above the power through the open boundary between 0.55 and 0.8 GHz, up to 5 % below it above 1 GHz. A run with 330 mm of open space ran out of the memory limit.
- 2026-12-27 23:27 The 2D view of a run without a chosen study did not know which physics owns the field, so it drew the absorbing layer of the metal post and the nanowire. It now takes the first study of the model, as the settings do. Pictures of the seven changed models renewed.
- 2026-12-27 23:28 Slot antenna with 3 mm cells at the slot and strip: peak of 2.05 GB in the page, above the limit of 2 GB, so the published model keeps 4 mm (the change to 3 mm is at most 0.017 in the reflection). Error of the gain stated per frequency.
- 2026-12-28 00:24 Pickup truck, first set of runs, not published. Range 100 to 200 MHz. Two reasons to repeat it: the absorbing layer (450 mm) was only one cell thick in places after the far cells had been made larger, and the solver had said so in a warning that was not read before the freeze; and at 100 MHz the echo back is close to a minimum. Its numbers, echo back / forward / scattering cross section in m^2: 0.466 / 71.6 / 14.64 at 100 MHz, 6.608 / 110.1 / 10.88 at 160 MHz, 12.32 / 154.7 / 10.36 at 200 MHz; sums of the eight single changes: 115 / 4.8 / 5.4 %, 5.2 / 1.8 / 1.4 %, 5.2 / 2.4 / 1.4 %. The range for the second set was first moved to 140 to 200 MHz with a layer of 550 mm; five solves in the page then peaked at 1.33 to 2.06 GB, above the limit of 2 GB. Now 140 to 180 MHz, cells of 275 mm near the body (6 per wavelength at 180 MHz), layer 600 mm, no warning about the layer, 1.83 to 1.88 GB in four solves.
- 2026-12-28 00:24 Star coupler, third set, recorded as a miss: total of the shares 0.974 against 0.993 through the open boundary, limit 0.01. The script had read the mean over the cells at a node; the page reads each cell's own field for driven 3D waves. The set is repeated with the reading of the page, because that is what visitors get, not because its total is closer.
- 2026-12-28 00:24 The frozen scripts now stop when the published mesh gives a warning that the script does not name.
- 2026-12-28 00:32 Inputs file of the filter also held results, seen by accident, filter handed over.
- 2026-12-28 00:43 Curled horn, third set (after the comparison, not blind): the published mesh converged at all nine frequencies from 2 to 6 GHz, so the range stays. Sum of the seven single changes in the complex reflection 0.104, 0.122, 0.143, 0.096, 0.083 at 2, 3, 4, 5, 6 GHz; largest single parts are the cells beside the board (0.027 to 0.047) and the board (0.009 to 0.035). Better mesh to 5 GHz: difference 0.015 to 0.054. Both sets of numbers stand in the model. The minima of the reflection are not settled and are not claimed.
- 2026-12-28 01:00 Pickup truck, second set, published. The range moved from 100 to 200 MHz to 140 to 180 MHz: at 100 MHz the echo back is close to a minimum (its error there was larger than the value), and at 200 MHz the page went over its memory. The absorbing layer is 600 mm thick, two cells, and the published mesh gives no warning. Echo back / forward / scattering cross section in m^2: 13.85 / 94.7 / 11.52 at 140 MHz, 6.58 / 110.1 / 10.90 at 160 MHz, 8.59 / 128.6 / 10.49 at 180 MHz; sums of the eight single changes 3.3 / 1.2 / 0.8 %, 8.0 / 1.4 / 0.9 %, 12.6 / 2.4 / 1.2 %. Page peaks at 180 MHz 1.83 to 1.88 GB in four runs.
- 2026-12-28 01:00 Star coupler: the new check stopped the repeated set at the mesh warnings of the published model. Read: guides 1 and 2 leave a gap of 9 um between them on the rim of the disk, 1/100 of the wavelength in silicon, and the cells there are narrow and tall. The gap belongs to the design; the runs with finer layers halve the height of these cells and change the reflection by 0.005 or less. Named in the script and started again.
- 2026-12-28 01:20 Star coupler, repeated set (after the comparison, not blind): shares 0.572, 0.308 and 0.076, total 0.989 against 0.993 through the open boundary, difference 0.004, inside the limit of 0.01, also in all seven other runs (0.003 to 0.004). It counts because it is the reading of the page, not because its total is closer; the third set with means at the nodes gave 0.974 and stays recorded as a miss. Sum of the five mesh changes and the larger of the two changes of the layer: 0.009, 0.012, 0.006 in the shares, 0.006 in the total, 0.038 in the complex reflection (-24.6 dB), 0.005 in the index. Not scaled to the total.
- 2026-12-28 01:29 Mesh warnings that stay on the published horn and bow-tie, read: flat or narrow cells in the board and in the outer layers beside fine details. Each of these layers was refined alone, so their influence is part of the stated error. Page peaks for one frequency today: truck 1.80, horn 1.71, star coupler 1.54, bow-tie 1.66 GB. Main (0.2.12) merged.
- 2026-12-28 01:39 Full suite: one failure, the schema of a port had grown over the 8000 bytes of one answer to an agent (8776) with the outline of lumped ports. The answer held the part asked for twice, at the top and in the list of definitions; it now holds it once (limit and descriptions unchanged).
- 2026-12-28 01:47 Error texts of the horn and the star coupler: both say that the error is the change under own refinements, not a distance to an outside result. Horn: the depth of the dips is not reliable. Star coupler: size of the reflection 0.018 (sum), its phase apart, 30 degrees in sum. Both models stay listed as not graded.

- 2026-12-29 19:16 PST, branch antennas-0225, after the comparisons, not blind. Levels only are published; values stay in the local comparison notes.
  - Star coupler, cause of the different shares: at 100 GHz the input face carries three waves, the wave of the guide (index 2.36) and two weak ones of the metal box (0.79, 0.47). Our port takes up all three. The other calculation lets only the first one through, its input face is a metal wall for the rest, and its damped ends send box waves back. With both conditions set as there in a test copy of the engine, the shares follow it. The app cannot set them, so the levels stay and the cause is stated. Excluded: cells, a tiny metal piece at the tip between the two middle guides (changes the shares by 0.002). The model is not changed.
  - Bow-tie antenna: its open space (150 mm) and its cells. 210 instead of 150 mm of space moves the complex reflection by 0.050, 0.034, 0.034, 0.023, 0.023 at 0.5, 0.8, 0.9, 1, 1.5 GHz. Cells of 4 mm at the strips, 18 mm at the sectors and 1.5 mm beside the metal replace 8, 22 and 3 mm; the layers above grow by a factor of 4. Cells of 3 and 16 mm took 1951 MB in the page at 1.5 GHz, too close to the limit; 4 and 18 mm take 1536 MB for all 11 frequencies in 269 s and differ from them by 0.002 to 0.014.
  - Way to read the open boundary without a second run: split the field outside the antenna into outgoing and regular spherical waves; the reaction of the two parts gives the change of the reflection. It agrees with direct runs within 0.02 at 0.8 GHz and above and reads too low at 0.5 GHz.
  - Horn on the finer mesh: compared again, reflection further off at eight of nine frequencies, gain within 10 % at eight of nine; cause not known.

## Proposal: one map of the nodes of a layer stack (horn, car body, ball). Built 2026-12-27 without the ball
Need: walls that are neither vertical nor horizontal. A horn opens along its axis, a car body is made of tilted flat plates, a ball around an antenna saves cells against a box.

What it is: the stack is meshed as now, then its nodes are moved. New setting of `extrude`, with an entry for each level z between two layers that needs one:

    map:
      - {at: roof, x: [[-3, -3], [-1.2, -0.4], [1.0, 0.3], [3, 3]], y: [[-1, -0.8], [1, 0.8]], z: 0}

- `x`, `y`: pairs [drawn position, position at this level], linear in between, unchanged beyond the ends. Within a layer the positions run linearly from the level below to the one above. A vertical wall drawn at x = 1.0 so becomes a plate that leans to 0.3 at the roof; all names of domains and faces stay.
- Horn: pairs [-a/2, -A/2], [a/2, A/2] at the mouth. Straight sides are exact. Pyramids and tapered guides come with it.
- Car: body as three or four layers (sill, belt line, roof), hood, windscreen and tail as leaning plates; the air around it follows because the pairs end at the outer box, whose ends stay fixed.
- `z`: optional shift of the level, linear in x by pairs in the same form: a roof with a ridge (folded plate).

Rules, each checked with a sentence that names the layer:
- the pairs must rise (no folding), and every moved cell must keep a positive volume and its smallest angle above the present limit;
- a wall is flat only if its two ends move by straight lines: plates that would twist are named;
- kinks of the map (the drawn positions of the pairs) must lie on sketch lines, otherwise cells cross them: named, not repaired;
- periodic sides, ports and matched layers must lie where nothing moves (ports may be scaled, not leaned).
Meshes of models without `map` do not change: the step is skipped.

Ball: I propose not to build it. Turning the outside of a cylinder into a sphere flattens the cells along its rim (90 degrees between wall and lid become 180), so it needs its own cell pattern there. The matched layer around a vertical cylinder, added with the audit fixes, already saves 21 % of the region of a box; a ball would save another third of the cylinder. If it is needed later, the outer shell should be meshed as its own part.

Not covered: undercuts, curved leaning walls (they become facets between levels; more levels approximate them), parts that touch along a line only.

Work: map and checks about 150 lines in the stack mesher, one setting, tests (volume of a pyramid and a leaning prism exact, cavity frequency of a tapered guide against a fine reference, plate area and names of a car shape, unchanged bytes without `map`). Two questions: is `x` / `y` / `z` by pairs enough for the car you have in mind, and may the ball be left out?

## Notes for whoever builds the next driven 3D model
Memory and time
- The number of unknowns decides both: order 2 has two per edge and two per face of the mesh, about 6 per cell. Small models use a direct factor. Above 150 000 unknowns, or a factor of 0.75 GB, `solver: auto` changes to the iterative solver. Measured in Node: 187 000 unknowns 24 s and 1.5 GB, 304 000 about 35 s and 2.6 GB. The page may use 2 GB; the peak of the same model varies by up to 0.3 GB between repeats, so aim at 1.7 GB.
- In the iterative solver the matched layer and all flat cells (height below a tenth of the longest edge) go into the direct part. A thin board with wide cells and a thick matched layer are therefore expensive; the simple open boundary (`type: scattering`) is cheaper but needs more open space. Neither is right by default: move it and look at the change.
- Cells: at least 6 per wavelength in the material, finer at metal edges. The far cells may be larger, but heights of neighbouring layers in the same material should grow in steps of 3 at most.
- Use symmetry first (`pec`, `pmc`): half the unknowns. Each frequency of a sweep runs in a new worker, so a sweep costs time, not memory. If the iterative solver stops without converging, its message names the cells that are too large for the wave, if there are any; seen here with long outer cells on the horn at 6 GHz. Use smaller cells there; do not loosen the tolerance.
- Error: refine every direction and every metal edge alone, then state the sum of the changes. Refining all together does not fit.

Ports
- `lumped` and `uniform` ports are small against the wavelength and span the whole gap: both ends of the voltage lie on metal over their full width, all faces in one plane, current along one direction. Give `outline` when cells do not follow the true shape. The strip behind the port must be metal, and no port face may lie in the matched layer. With a symmetry plane through the port give the impedance of the part that is solved (100 ohm for half of 50 ohm).
- The cells at the port count: two or more across the gap and the width. The power in the uneven part of the field is reported as P_rest; if it is not small, S11 describes the port more than the device.
- Mode ports lie on the outer boundary, wide enough that the field has decayed at the edges without a wall, and away from the next change of the section.

Warnings that mean a wrong result, not a remark
- Matched layer one cell thick in places: S wrong by up to 0.1.
- Material that ends inside the matched layer: the guided wave comes back. Run it through to the outer side.
- Port cuts off the field of the line, or power passes a port outside the reported modes: S wrong by about the stated amount.
- Too few cells per wavelength; jump of the layer heights: a few hundredths in S.
- Far-field power differs from the power through the open boundary: gain is uncertain by that much. State it when it cannot be removed.
- Shares of power from a cut through several materials: read each cell's own field (`derived: 'element'`, as the page does). Means over the cells at a node mix the materials.
Read the warnings of the published mesh before freezing; the frozen script should stop at one that nobody has named.

## Correction: order of the values per cell (2026-12-28 04:49 PST)
The edge-element mesh sorts the four corners of every tetrahedron. The driven solver wrote `elementNodal` in that sorted order, while readers expect the order of `mesh.cells.conn`. Values were therefore attached to the wrong corner of the right cell. Since 0.2.13. Found while building the periodic cell.
- Fix: `inCellOrder` in `em3d/base.ts`, used by the driven solver and by the modes of the periodic cell. Test `em3d-cell-values.test.ts` (tet4, tet10) fails on the old code.
- Measured on all eight driven 3D models, old against new code, full mesh, default study. Field plots changed in four:

| Model, plot | Points that move by more than 1 % of the largest value | Largest move | Largest value before, after |
|---|---|---|---|
| microstrip-pair-to-wr10, Ey between the strips | 8.6 % | 85 % | 1.95e5, 1.37e5 V/m |
| microstrip-pair-to-wr10, Ey in the board | 17.7 % | 36 % | 1.764e5, 1.774e5 V/m |
| slot-antenna-board, E | 15.5 % | 24 % | 7169, 8613 V/m |
| curled-horn-on-board, Ey | 4.2 % | 39 % | 19683, 19725 V/m |
| star-coupler-100ghz, Ey | 2.4 % | 28 % | N/A |
| star-coupler-100ghz, E | 1.5 % | 21 % | 1.414e5, 1.512e5 V/m |

- The same plots of coax-to-wr10-launcher, half-wave-dipole, bow-tie-antenna and car-radar-echo are bit for bit equal. H per cell was wrong wherever it exists (6 to 34 % of the points in the seven models sampled); no saved plot shows it.
- Compared entry by entry, ports, impedances, gain patterns, radar cross sections and nodal fields are equal in all eight. Shares of power read from cuts moved only in the star coupler, by less than 1e-6 (total 0.98893500 to 0.98893481).
- Fixed color ranges still fit. Three previews redrawn; that of the slot antenna shows the gain pattern and did not change.
