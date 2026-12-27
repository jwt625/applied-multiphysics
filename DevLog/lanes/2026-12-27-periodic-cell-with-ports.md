# Lane: periodic cell with plane-wave ports (2D driven waves)

Started 2026-12-27 11:42 PST.

## Plan
- [x] `emw-2d`, frequency study: one pair of periodic sides plus one or two `port` conditions on the open ends of the cell.
- [x] Reflectance and transmittance per diffraction order, sums, absorption from the field.
- [x] Refusals and notes: grazing orders, mixed media on a port line, lossy medium of incidence, open boundaries.
- [x] Tests against theory; independent grating reference by coupled waves (`validation/bloch/`).
- [x] Model of an anti-reflection surface (quarter-wave layer and glass wedges) over angle and frequency, map of a two-parameter sweep.

## Method: order expansion on the port line, not a source with an absorbing layer
On a straight port line in one medium the field of a cell with period L is a sum of plane waves with
k_m = k sin(theta) + 2 pi m / L along the line and beta_m = sqrt(k^2 - k_m^2) across it. Each leaves the cell alone, so
a dn u = -j a beta_m c_m is exact for every order and every angle. Reasons:
1. Two media: the plane-wave source works with the scattered field of one background medium; glass behind an air side
   would need a layered background. The port condition reads the medium next to each port.
2. Angle: an absorbing layer damps with the wavenumber across it, which goes to zero for an order near grazing: the layer
   must then become very thick. The order expansion has no such length.
3. Size: no absorbing layers in the mesh; the power of each order is read from the same projection that closes the cell.
4. The periodic solver already uses a general (not symmetric) LU, so the dense block of a port line costs little.
Orders above the resolution of the port line are left out (natural condition there); they decay within a fraction of
the period.
What the balance R + T + A = 1 shows: that projection, source and losses are consistent. It holds to rounding on any
mesh, so it says nothing about the discretisation error; the comparisons with theory do.

## Progress
- 2026-12-27 12:04 PST (entry written at the end of the work, for all of it): solver, tests, reference, two models, map plot and previews done.

| Check | Result |
|---|---|
| bare interface against Fresnel, 0 to 85 deg, both polarisations | error of R at most 4.5e-6 |
| Brewster angle / total reflection | R 3e-13 / R = 1 to 1e-15, T = 0 |
| quarter-wave layer | R 1e-12 at the design point, error 4e-8 beside it |
| multilayer with loss, 40 deg, against the transfer matrix | 1.1e-6 (E out of plane), 2.5e-6 (H out of plane) |
| lamellar grating, ten orders, against coupled waves | worst order 5.2e-5 / 2.0e-4 |
| the same with an order near grazing | 3.7e-6 / 2.6e-4 |
| reciprocity of order 0 | 1e-15 |
| shipped layer model against the film formula | within 2.2e-6 |
| shipped wedge model against staircase coupled waves, extrapolated (24 and 60 deg, 800 THz) | within 1e-4 |

- Grazing: refused below |beta^2|/k^2 = 1e-6, note below 1e-2. A series towards grazing showed no growth of the error down to 2e-6.
- The wedge cell sends 82 % of the power into order -1 in the glass at 800 THz and 60 deg. With this glass the order propagates from about 24 deg on at 800 THz and from about 42 deg on at 700 THz (19 of the 105 points). T is the sum over every propagating order on that side, checked at seven points of the sweep; a calculation with order 0 only misses the rest.
- Reference script: the eigenvectors of numpy were wrong for 161 orders and more on this machine (lossy, H out of plane). The script checks the residual and stops.
- Sweeps in the workbench: a fast sweep (105 points in 3 s) lost the values of about a quarter of its points, because at most eight points wait for their evaluation and the oldest was dropped. Solving now waits while the queue is full. All 105 points have values.
- Map over two swept parameters: table graph with `as: map`, and a "map" switch in the sweep panel. One cell per solved point, no interpolation. The colour bar leaves out labels that would collide in a low panel. Previews show the map when it is the first plot.

## Not covered
- Sources other than order 0 of one port; both ports excited at once; three dimensions (cones); anisotropic media.
- Tried by hand, not kept as tests (50 deg, both polarisations): a magnetic medium below (eps_r 2.5, mu_r 1.8) agrees with theory to 2.4e-6, a medium with negative permittivity reflects 1 to 1e-14.
- Sweep limit of the editor: 200 points. Only a few points keep their field. No switch of the polarisation inside a sweep. No click from a map cell to its field.

## After the audit, 2026-12-27 12:41 PST
- A sweep could hang: solving waited for the evaluation queue, and an evaluation worker that ended never answered. Now `post/client.ts` notices the end: by the error event, or, when there is none, by a lock the worker holds for its whole life (the browser frees it when the worker ends). No time limit, so a slow evaluation is not taken for a dead worker. Pending calls fail with the reason, the next call starts a new worker with the mesh and fields of the old one. Where the end could not be noticed (no locks: a page not served over https; or the worker is just starting) solving does not wait, and dropped points are gaps.
- Tests: `apps/web/test/post-worker-death.test.ts`; four of its five tests fail without the notice, the next sweep after a cancel included.
- Tried in Chromium with the layer model (105 points), worker ended after about ten: silent end: all points solved, 103 with values, one failed with the reason, one skipped; error event: 105 with values; silent end, cancel, next sweep: 105 with values.
- Layer model: transmittance into order -1 removed (zero for a uniform film).
- First plot after a solve: only models checked against measured data open their first plot; the model format has no field that names one. Left as it is.
- Grating test: 0.87 s to about 0.2 s: the lossless grating is left out (the lossy one has the same ten orders), meshes 0.08 and 0.05 instead of 0.06 and 0.04, same tolerance 4e-4. The table above is for the finer meshes.
